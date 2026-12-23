/*
 * HeritagePulse - ESP32 Micro-Zone Sensor & Safety Node Firmware (Protocol hp-hw/1.0)
 * Hardware Team (ECE): Harshith M S, Anneshya A, Apoorva N
 *
 * Implements full hp-hw/1.0 protocol:
 *  - Boot registration (POST /api/nodes/register)
 *  - Sequenced telemetry packets (POST /api/telemetry) with VL53L1X, DHT22, acoustic dB, vibration
 *  - Downlink directive parsing (recoveryLocked, alertLed, lockLed, telemetryIntervalMs)
 *  - Offline RAM ring buffer (up to 16 frames) flushed automatically when Wi-Fi reconnects
 *  - USB Serial JSON bridge (@HP_JSON:...) for Web Serial / local COM relay without Wi-Fi
 *  - Physical SOS emergency button with Wi-Fi + offline retry
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <DHT.h>
#include <Adafruit_VL53L1X.h>

// ----------- USER CONFIGURATION -----------
const char* WIFI_SSID          = "HERITAGE_OPS_MESH";
const char* WIFI_PASSWORD      = "change_me_site_mesh";
const char* SERVER_BASE_URL    = "http://192.168.1.100:4000";
const char* NODE_SHARED_SECRET = ""; // Optional: match NODE_SHARED_SECRET in backend .env
const char* SITE_ID            = "brihad-heritage-01";
const char* ZONE_ID            = "inner-sanctum";
const char* NODE_ID            = "ESP32-NODE-03";
const int   ZONE_BLE_MINOR     = 3;
const char* FIRMWARE_VERSION   = "1.2.0";
// ------------------------------------------

// Pin Definitions (ESP32 DevKit v1)
constexpr int PIN_SDA         = 21;
constexpr int PIN_SCL         = 22;
constexpr int PIN_DHT         = 4;
constexpr int PIN_MIC_ADC     = 34;
constexpr int PIN_VIB_ADC     = 35;
constexpr int PIN_SOS_BTN     = 13;
constexpr int PIN_ALERT_LED   = 2;
constexpr int PIN_LOCK_LED    = 15; // Lights up when zone enters Conservation Recovery Lock

#define DHTTYPE DHT22
DHT dht(PIN_DHT, DHTTYPE);
Adafruit_VL53L1X vl53 = Adafruit_VL53L1X();

unsigned long lastTelemetryMs = 0;
unsigned long telemetryIntervalMs = 3000;
unsigned long packetSeq = 0;
unsigned long lastSosMs = 0;

int currentOccupancy = 12;
int deltaInSinceLast = 0;
int deltaOutSinceLast = 0;
bool personInBeam = false;
bool vl53Ok = false;
bool dhtOk = true;
bool recoveryLockActive = false;
bool alertLedActive = false;
bool pendingOfflineSos = false;
bool nodeRegistered = false;

// Offline Telemetry Ring Buffer (16 frames)
struct BufferedTelemetry {
  unsigned long seq;
  unsigned long timestampMs;
  int occupancy;
  int deltaIn;
  int deltaOut;
  float tempC;
  float humidity;
  int co2Ppm;
  float noiseDb;
  float vibrationG;
  bool valid;
};

constexpr int RING_CAP = 16;
BufferedTelemetry ringBuf[RING_CAP];
int ringHead = 0;
int ringCount = 0;

void enqueueOffline(const BufferedTelemetry& item) {
  int idx = (ringHead + ringCount) % RING_CAP;
  if (ringCount == RING_CAP) {
    ringHead = (ringHead + 1) % RING_CAP;
  } else {
    ringCount++;
  }
  ringBuf[idx] = item;
}

bool extractJsonBool(const String& body, const char* key, bool fallback) {
  String pattern = String("\"") + key + "\":";
  int idx = body.indexOf(pattern);
  if (idx < 0) return fallback;
  int valStart = idx + pattern.length();
  while (valStart < (int)body.length() && body[valStart] == ' ') valStart++;
  if (body.startsWith("true", valStart)) return true;
  if (body.startsWith("false", valStart)) return false;
  return fallback;
}

long extractJsonLong(const String& body, const char* key, long fallback) {
  String pattern = String("\"") + key + "\":";
  int idx = body.indexOf(pattern);
  if (idx < 0) return fallback;
  int valStart = idx + pattern.length();
  while (valStart < (int)body.length() && body[valStart] == ' ') valStart++;
  int valEnd = valStart;
  while (valEnd < (int)body.length() && (isDigit(body[valEnd]) || body[valEnd] == '-')) valEnd++;
  if (valEnd == valStart) return fallback;
  return body.substring(valStart, valEnd).toInt();
}

void applyDirectivesFromResponse(const String& body) {
  recoveryLockActive = extractJsonBool(body, "recoveryLocked", recoveryLockActive);
  alertLedActive = extractJsonBool(body, "alertLed", alertLedActive);
  long nextInterval = extractJsonLong(body, "telemetryIntervalMs", (long)telemetryIntervalMs);
  if (nextInterval >= 1000 && nextInterval <= 60000) {
    telemetryIntervalMs = (unsigned long)nextInterval;
  }
  digitalWrite(PIN_LOCK_LED, recoveryLockActive ? HIGH : LOW);
  digitalWrite(PIN_ALERT_LED, alertLedActive ? HIGH : LOW);
}

void addAuthHeaders(HTTPClient& http) {
  if (strlen(NODE_SHARED_SECRET) > 0) {
    http.addHeader("X-HP-Node-Key", NODE_SHARED_SECRET);
  }
}

float sampleAcousticDb() {
  int signalMax = 0;
  int signalMin = 4095;
  unsigned long startMs = millis();

  while (millis() - startMs < 40) {
    int sample = analogRead(PIN_MIC_ADC);
    if (sample > signalMax) signalMax = sample;
    if (sample < signalMin) signalMin = sample;
  }
  int peakToPeak = signalMax - signalMin;
  float db = 40.0f + (peakToPeak / 4095.0f) * 65.0f;
  return constrain(db, 38.0f, 110.0f);
}

float sampleVibrationG() {
  int baseline = 2048;
  int maxDelta = 0;
  for (int i = 0; i < 32; i++) {
    int delta = abs(analogRead(PIN_VIB_ADC) - baseline);
    if (delta > maxDelta) maxDelta = delta;
    delayMicroseconds(250);
  }
  return (maxDelta / 2048.0f) * 1.5f;
}

String buildTelemetryJson(const BufferedTelemetry& t) {
  String json = "{";
  json += "\"protocol\":\"hp-hw/1.0\",";
  json += "\"nodeId\":\"" + String(NODE_ID) + "\",";
  json += "\"zoneId\":\"" + String(ZONE_ID) + "\",";
  json += "\"seq\":" + String(t.seq) + ",";
  json += "\"timestampMs\":" + String(t.timestampMs) + ",";
  json += "\"sensors\":{";
  json += "\"occupancy\":" + String(t.occupancy) + ",";
  json += "\"deltaIn\":" + String(t.deltaIn) + ",";
  json += "\"deltaOut\":" + String(t.deltaOut) + ",";
  json += "\"temperatureC\":" + String(t.tempC, 1) + ",";
  json += "\"humidityPct\":" + String(t.humidity, 1) + ",";
  json += "\"co2Ppm\":" + String(t.co2Ppm) + ",";
  json += "\"noiseDb\":" + String(t.noiseDb, 1) + ",";
  json += "\"vibrationG\":" + String(t.vibrationG, 3);
  json += "},";
  json += "\"health\":{";
  json += "\"wifiRssiDbm\":" + String(WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : -127) + ",";
  json += "\"freeHeapBytes\":" + String(ESP.getFreeHeap()) + ",";
  json += "\"uptimeSec\":" + String(millis() / 1000UL) + ",";
  json += "\"vl53Ok\":" + String(vl53Ok ? "true" : "false") + ",";
  json += "\"dhtOk\":" + String(dhtOk ? "true" : "false") + ",";
  json += "\"firmwareVersion\":\"" + String(FIRMWARE_VERSION) + "\"";
  json += "}}";
  return json;
}

bool registerNode() {
  if (WiFi.status() != WL_CONNECTED) return false;
  HTTPClient http;
  http.begin(String(SERVER_BASE_URL) + "/api/nodes/register");
  http.addHeader("Content-Type", "application/json");
  addAuthHeaders(http);

  String payload = "{";
  payload += "\"protocol\":\"hp-hw/1.0\",";
  payload += "\"nodeId\":\"" + String(NODE_ID) + "\",";
  payload += "\"zoneId\":\"" + String(ZONE_ID) + "\",";
  payload += "\"firmwareVersion\":\"" + String(FIRMWARE_VERSION) + "\",";
  payload += "\"bleMinor\":" + String(ZONE_BLE_MINOR) + ",";
  payload += "\"ipAddress\":\"" + WiFi.localIP().toString() + "\",";
  payload += "\"capabilities\":[\"vl53l1x\",\"dht22\",\"mic_adc\",\"piezo_adc\",\"sos_btn\"]";
  payload += "}";

  int code = http.POST(payload);
  if (code == 200) {
    applyDirectivesFromResponse(http.getString());
    nodeRegistered = true;
    Serial.printf("[REG] Node %s registered with %s\n", NODE_ID, SERVER_BASE_URL);
  } else {
    Serial.printf("[REG] Registration failed HTTP %d\n", code);
  }
  http.end();
  return code == 200;
}

bool postTelemetryPacket(const BufferedTelemetry& t) {
  String json = buildTelemetryJson(t);
  Serial.println(String("@HP_JSON:") + json);

  if (WiFi.status() != WL_CONNECTED) return false;

  HTTPClient http;
  http.begin(String(SERVER_BASE_URL) + "/api/telemetry");
  http.addHeader("Content-Type", "application/json");
  addAuthHeaders(http);

  int httpCode = http.POST(json);
  if (httpCode == 200) {
    applyDirectivesFromResponse(http.getString());
  }
  Serial.printf("[TELEMETRY] seq=%lu HTTP=%d occ=%d lock=%d\n",
                t.seq, httpCode, t.occupancy, recoveryLockActive ? 1 : 0);
  http.end();
  return httpCode == 200;
}

void sendSosAlert() {
  String sosJson = "{";
  sosJson += "\"protocol\":\"hp-hw/1.0\",";
  sosJson += "\"zoneId\":\"" + String(ZONE_ID) + "\",";
  sosJson += "\"source\":\"hardware_pillar\",";
  sosJson += "\"nodeId\":\"" + String(NODE_ID) + "\",";
  sosJson += "\"rawSms\":\"HP1|SOS|" + String(SITE_ID) + "|" + String(ZONE_ID) + "|M" + String(ZONE_BLE_MINOR) + "|hardware_pillar||PillarBtn\",";
  sosJson += "\"message\":\"Physical SOS button pressed at heritage pillar\"";
  sosJson += "}";

  Serial.println(String("@HP_SOS:") + sosJson);

  if (WiFi.status() != WL_CONNECTED) {
    pendingOfflineSos = true;
    Serial.println("[SOS] Wi-Fi offline; queued SOS for immediate retry");
  } else {
    HTTPClient http;
    http.begin(String(SERVER_BASE_URL) + "/api/sos");
    http.addHeader("Content-Type", "application/json");
    addAuthHeaders(http);
    int code = http.POST(sosJson);
    Serial.printf("[SOS] Sent alert -> HTTP %d\n", code);
    if (code >= 200 && code < 300) pendingOfflineSos = false;
    http.end();
  }

  for (int i = 0; i < 6; i++) {
    digitalWrite(PIN_ALERT_LED, HIGH);
    delay(120);
    digitalWrite(PIN_ALERT_LED, LOW);
    delay(120);
  }
  digitalWrite(PIN_ALERT_LED, alertLedActive ? HIGH : LOW);
}

void flushOfflineBuffers() {
  if (WiFi.status() != WL_CONNECTED) return;
  if (!nodeRegistered) registerNode();
  if (pendingOfflineSos) sendSosAlert();

  while (ringCount > 0) {
    BufferedTelemetry item = ringBuf[ringHead];
    if (!postTelemetryPacket(item)) break;
    ringHead = (ringHead + 1) % RING_CAP;
    ringCount--;
  }
}

void handleSerialCommands() {
  if (!Serial.available()) return;
  String cmd = Serial.readStringUntil('\n');
  cmd.trim();
  if (cmd == "LOCK:1") {
    recoveryLockActive = true;
    digitalWrite(PIN_LOCK_LED, HIGH);
  } else if (cmd == "LOCK:0") {
    recoveryLockActive = false;
    digitalWrite(PIN_LOCK_LED, LOW);
  } else if (cmd == "RESET_OCC") {
    currentOccupancy = 0;
  } else if (cmd == "SOS") {
    sendSosAlert();
  } else if (cmd == "PING") {
    Serial.printf("@HP_PONG:%s:%s\n", NODE_ID, ZONE_ID);
  }
}

void setup() {
  Serial.begin(115200);
  Wire.begin(PIN_SDA, PIN_SCL);

  pinMode(PIN_SOS_BTN, INPUT_PULLUP);
  pinMode(PIN_ALERT_LED, OUTPUT);
  pinMode(PIN_LOCK_LED, OUTPUT);
  digitalWrite(PIN_ALERT_LED, LOW);
  digitalWrite(PIN_LOCK_LED, LOW);

  dht.begin();
  vl53Ok = vl53.begin(0x29, &Wire);
  if (!vl53Ok) {
    Serial.println("[WARN] VL53L1X not found; falling back to simulated/manual doorway pulse.");
  } else {
    vl53.startRanging();
  }

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("[WIFI] Connecting");
  int retries = 0;
  while (WiFi.status() != WL_CONNECTED && retries < 25) {
    delay(400);
    Serial.print(".");
    retries++;
  }
  Serial.println(WiFi.status() == WL_CONNECTED ? " connected!" : " offline serial/buffer mode.");
  registerNode();
}

void loop() {
  handleSerialCommands();

  // 1. Check physical SOS pillar button (active LOW with debounce)
  if (digitalRead(PIN_SOS_BTN) == LOW && (millis() - lastSosMs > 5000)) {
    lastSosMs = millis();
    sendSosAlert();
  }

  // 2. Non-invasive doorway threshold detection via VL53L1X ToF
  if (vl53Ok && vl53.dataReady()) {
    int16_t distMm = vl53.distance();
    vl53.clearInterrupt();
    if (distMm > 100 && distMm < 1200 && !personInBeam) {
      personInBeam = true;
      currentOccupancy++;
      deltaInSinceLast++;
    } else if (distMm >= 1200 || distMm < 0) {
      personInBeam = false;
    }
  }

  // 3. Push zone telemetry on server-configured cadence (default 3000ms)
  if (millis() - lastTelemetryMs >= telemetryIntervalMs) {
    lastTelemetryMs = millis();
    packetSeq++;

    float tempC = dht.readTemperature();
    float humidity = dht.readHumidity();
    dhtOk = !(isnan(tempC) || isnan(humidity));
    if (!dhtOk) {
      tempC = 29.5f;
      humidity = 62.0f;
    }

    float noiseDb = sampleAcousticDb();
    float vibrationG = sampleVibrationG();
    int estimatedCo2 = 420 + (currentOccupancy * 14);

    BufferedTelemetry pkt;
    pkt.seq = packetSeq;
    pkt.timestampMs = millis();
    pkt.occupancy = currentOccupancy;
    pkt.deltaIn = deltaInSinceLast;
    pkt.deltaOut = deltaOutSinceLast;
    pkt.tempC = tempC;
    pkt.humidity = humidity;
    pkt.co2Ppm = estimatedCo2;
    pkt.noiseDb = noiseDb;
    pkt.vibrationG = vibrationG;
    pkt.valid = true;

    deltaInSinceLast = 0;
    deltaOutSinceLast = 0;

    flushOfflineBuffers();
    if (!postTelemetryPacket(pkt)) {
      enqueueOffline(pkt);
      Serial.printf("[BUFFER] Stored packet seq=%lu offline (buffered=%d)\n", pkt.seq, ringCount);
    }
  }
}
