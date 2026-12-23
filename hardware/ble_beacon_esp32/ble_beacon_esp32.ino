/*
 * HeritagePulse - Dead-Zone Indoor BLE Beacon & GATT Firmware (ESP32, Protocol hp-ble/1.0)
 * Hardware Team (ECE): Harshith M S, Anneshya A, Apoorva N
 *
 * Dual-mode BLE inside thick stone forts, stepwells, and sanctums:
 *  1. Broadcasts Apple iBeacon frame (UUID 7A91D4B0-2026-4E11-8B02-7376251EC177, Major=101, Minor=1..5)
 *  2. Exposes Web-Bluetooth compatible GATT Service (7A91D4B1-2026-4E11-8B02-7376251EC177):
 *      - 7A91D4B2 (READ): Zone metadata KV string
 *      - 7A91D4B3 (READ | NOTIFY): Live conservation stress & climate summary
 *      - 7A91D4B4 (WRITE | WRITE_NR): Offline BLE SOS trigger (HP1|SOS|...)
 */

#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLEBeacon.h>
#include <BLEAdvertising.h>
#include <BLE2902.h>

// ----------- USER CONFIGURATION -----------
#define SITE_ID             "brihad-heritage-01"
#define ZONE_ID             "inner-sanctum"
#define ZONE_NAME           "Inner Sanctum Chamber"
#define EXIT_GATE_ID        "EXIT-SOUTH"
#define BEACON_UUID         "7A91D4B0-2026-4E11-8B02-7376251EC177"
#define GATT_SERVICE_UUID   "7A91D4B1-2026-4E11-8B02-7376251EC177"
#define CHAR_ZONE_META_UUID "7A91D4B2-2026-4E11-8B02-7376251EC177"
#define CHAR_TELEMETRY_UUID "7A91D4B3-2026-4E11-8B02-7376251EC177"
#define CHAR_SOS_WRITE_UUID "7A91D4B4-2026-4E11-8B02-7376251EC177"
#define ZONE_MAJOR          101   // Site ID
#define ZONE_MINOR          3     // 1=Main Gate, 2=Courtyard, 3=Inner Sanctum, 4=Fresco Hall, 5=Stepwell
constexpr int PIN_BLE_SOS_LED = 2;
// ------------------------------------------

BLEAdvertising* pAdvertising = nullptr;
BLECharacteristic* pTelemetryChar = nullptr;
bool bleClientConnected = false;
unsigned long lastNotifyMs = 0;

class BeaconServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer* pServer) override {
    bleClientConnected = true;
    Serial.println("[BLE] Visitor Web Bluetooth / mobile client connected");
  }
  void onDisconnect(BLEServer* pServer) override {
    bleClientConnected = false;
    BLEDevice::startAdvertising();
    Serial.println("[BLE] Client disconnected; resumed advertising");
  }
};

class SosWriteCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* pCharacteristic) override {
    String rxValue = pCharacteristic->getValue();
    if (rxValue.length() > 0) {
      Serial.print("@HP_BLE_SOS:");
      Serial.println(rxValue);
      for (int i = 0; i < 6; i++) {
        digitalWrite(PIN_BLE_SOS_LED, HIGH);
        delay(100);
        digitalWrite(PIN_BLE_SOS_LED, LOW);
        delay(100);
      }
    }
  }
};

void setBeaconAdvertising() {
  BLEBeacon beacon;
  beacon.setManufacturerId(0x4C00); // Apple iBeacon ID
  beacon.setProximityUUID(BLEUUID(BEACON_UUID));
  beacon.setMajor(ZONE_MAJOR);
  beacon.setMinor(ZONE_MINOR);
  beacon.setSignalPower(-59); // Calibrated RSSI at 1m

  BLEAdvertisementData advData;
  BLEAdvertisementData scanResp;
  advData.setFlags(0x04);

  std::string serviceData = "";
  serviceData += (char)26;
  serviceData += (char)0xFF;
  serviceData += beacon.getData();

  advData.addData(serviceData);
  scanResp.setCompleteServices(BLEUUID(GATT_SERVICE_UUID));
  scanResp.setName("HeritagePulse-Beacon-Z3");

  pAdvertising->setAdvertisementData(advData);
  pAdvertising->setScanResponseData(scanResp);
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_BLE_SOS_LED, OUTPUT);
  digitalWrite(PIN_BLE_SOS_LED, LOW);

  BLEDevice::init("HeritagePulse-Beacon-Z3");
  BLEServer* pServer = BLEDevice::createServer();
  pServer->setCallbacks(new BeaconServerCallbacks());

  BLEService* pService = pServer->createService(GATT_SERVICE_UUID);

  // 1. Zone Metadata Characteristic (Read)
  BLECharacteristic* pMetaChar = pService->createCharacteristic(
    CHAR_ZONE_META_UUID,
    BLECharacteristic::PROPERTY_READ
  );
  String metaVal = String("site=") + SITE_ID + ";zone=" + ZONE_ID + ";minor=" + String(ZONE_MINOR) +
                   ";exit=" + EXIT_GATE_ID + ";name=" + ZONE_NAME;
  pMetaChar->setValue(metaVal.c_str());

  // 2. Live Zone Telemetry & Recovery Lock Characteristic (Read + Notify)
  pTelemetryChar = pService->createCharacteristic(
    CHAR_TELEMETRY_UUID,
    BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY
  );
  pTelemetryChar->addDescriptor(new BLE2902());
  pTelemetryChar->setValue("occ=28;stress=76;lock=0;temp=29.1;hum=74.0;co2=940;db=59.0");

  // 3. Offline BLE SOS Trigger Characteristic (Write)
  BLECharacteristic* pSosChar = pService->createCharacteristic(
    CHAR_SOS_WRITE_UUID,
    BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR
  );
  pSosChar->setCallbacks(new SosWriteCallbacks());

  pService->start();

  pAdvertising = BLEDevice::getAdvertising();
  pAdvertising->addServiceUUID(GATT_SERVICE_UUID);
  setBeaconAdvertising();
  pAdvertising->start();

  Serial.println("[BLE] HeritagePulse hp-ble/1.0 iBeacon + GATT active (Minor=3)");
}

void loop() {
  if (bleClientConnected && millis() - lastNotifyMs >= 3000) {
    lastNotifyMs = millis();
    pTelemetryChar->notify();
  }
  delay(250);
}
