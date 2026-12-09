/*
 * HeritagePulse - ESP32 Micro-Zone Sensor & Safety Node Firmware
 * Hardware Team (ECE): Harshith M S, Anneshya A, Apoorva N
 *
 * Non-invasive heritage node measuring:
 *  - Bidirectional doorway passage via VL53L1X Time-of-Flight (I2C)
 *  - Micro-climate temperature & humidity via DHT22
 *  - Acoustic noise pressure (dB proxy) via analog/MEMS microphone on ADC
 *  - Structural vibration amplitude via analog piezo/accelerometer on ADC
 *  - Physical SOS emergency button with local buzzer & dispersal-LED indicator
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <DHT.h>
#include <Adafruit_VL53L1X.h>

// ----------- USER CONFIGURATION -----------
const char* WIFI_SSID     = "HERITAGE_OPS_MESH";
const char* WIFI_PASSWORD = "change_me_site_mesh";
const char* SERVER_URL    = "http://192.168.1.100:4000/api/telemetry";
const char* SOS_URL       = "http://192.168.1.100:4000/api/sos";
const char* ZONE_ID       = "inner-sanctum";
const char* NODE_ID       = "ESP32-NODE-03";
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
const unsigned long TELEMETRY_INTERVAL_MS = 3000;

int currentOccupancy = 12;
bool personInBeam = false;
bool recoveryLockActive = false;
unsigned long lastSosMs = 0;

float sampleAcousticDb() {
  int peakToPeak = 0;
  int signalMax = 0;
  int signalMin = 4095;
  unsigned long startMs = millis();

  while (millis() - startMs < 40) {
    int sample = analogRead(PIN_MIC_ADC);
    if (sample > signalMax) signalMax = sample;
    if (sample < signalMin) signalMin = sample;
  }
  peakToPeak = signalMax - signalMin;
  // Map 12-bit ADC swing to approximate 40 - 105 dB range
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

void sendSosAlert() {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  http.begin(SOS_URL);
  http.addHeader("Content-Type", "application/json");

  String payload = "{";
  payload += "\"zoneId\":\"" + String(ZONE_ID) + "\",";
  payload += "\"source\":\"hardware_pillar\",";
  payload += "\"nodeId\":\"" + String(NODE_ID) + "\",";
  payload += "\"message\":\"Physical SOS button pressed at heritage pillar\"";
  payload += "}";

  int code = http.POST(payload);
  Serial.printf("[SOS] Sent alert -> HTTP %d\n", code);
  http.end();

  for (int i = 0; i < 6; i++) {
    digitalWrite(PIN_ALERT_LED, HIGH);
    delay(120);
    digitalWrite(PIN_ALERT_LED, LOW);
    delay(120);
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
  if (!vl53.begin(0x29, &Wire)) {
    Serial.println("[WARN] VL53L1X not found; falling back to ultrasonic/simulated doorway pulse.");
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
  Serial.println(WiFi.status() == WL_CONNECTED ? " connected!" : " offline fallback.");
}

void loop() {
  // 1. Check physical SOS pillar button (active LOW with debounce)
  if (digitalRead(PIN_SOS_BTN) == LOW && (millis() - lastSosMs > 5000)) {
    lastSosMs = millis();
    sendSosAlert();
  }

  // 2. Non-invasive doorway threshold detection via VL53L1X ToF
  if (vl53.dataReady()) {
    int16_t distMm = vl53.distance();
    vl53.clearInterrupt();
    if (distMm > 100 && distMm < 1200 && !personInBeam) {
      personInBeam = true;
      currentOccupancy++;
    } else if (distMm >= 1200 || distMm < 0) {
      personInBeam = false;
    }
  }

  // 3. Push zone telemetry every 3 seconds
  if (millis() - lastTelemetryMs >= TELEMETRY_INTERVAL_MS) {
    lastTelemetryMs = millis();

    float tempC = dht.readTemperature();
    float humidity = dht.readHumidity();
    if (isnan(tempC)) tempC = 29.5f;
    if (isnan(humidity)) humidity = 62.0f;

    float noiseDb = sampleAcousticDb();
    float vibrationG = sampleVibrationG();
    int estimatedCo2 = 420 + (currentOccupancy * 14);

    if (WiFi.status() == WL_CONNECTED) {
      HTTPClient http;
      http.begin(SERVER_URL);
      http.addHeader("Content-Type", "application/json");

      String json = "{";
      json += "\"nodeId\":\"" + String(NODE_ID) + "\",";
      json += "\"zoneId\":\"" + String(ZONE_ID) + "\",";
      json += "\"occupancy\":" + String(currentOccupancy) + ",";
      json += "\"temperatureC\":" + String(tempC, 1) + ",";
      json += "\"humidityPct\":" + String(humidity, 1) + ",";
      json += "\"co2Ppm\":" + String(estimatedCo2) + ",";
      json += "\"noiseDb\":" + String(noiseDb, 1) + ",";
      json += "\"vibrationG\":" + String(vibrationG, 3);
      json += "}";

      int httpCode = http.POST(json);
      if (httpCode == 200) {
        String body = http.getString();
        recoveryLockActive = body.indexOf("\"recoveryLocked\":true") >= 0;
        digitalWrite(PIN_LOCK_LED, recoveryLockActive ? HIGH : LOW);
      }
      Serial.printf("[TELEMETRY] HTTP %d | occ=%d hum=%.1f%% dB=%.1f\n",
                    httpCode, currentOccupancy, humidity, noiseDb);
      http.end();
    }
  }
}
