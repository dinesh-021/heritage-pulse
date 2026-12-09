/*
 * HeritagePulse - Dead-Zone Indoor BLE Beacon Firmware (ESP32)
 * Hardware Team (ECE): Harshith M S, Anneshya A, Apoorva N
 *
 * Broadcasts an iBeacon frame inside thick stone forts, stepwells,
 * and sanctums where GPS fails, enabling the Tourist PWA to identify
 * the nearest micro-zone corridor during SOS or Family Tether alerts.
 */

#include <BLEDevice.h>
#include <BLEUtils.h>
#include <BLEBeacon.h>
#include <BLEAdvertising.h>
#include "esp_sleep.h"

// Unique HeritagePulse Site UUID
#define BEACON_UUID   "7A91D4B0-2026-4E11-8B02-7376251EC177"
#define ZONE_MAJOR    101   // Site ID
#define ZONE_MINOR    3     // 1=Main Gate, 2=Courtyard, 3=Inner Sanctum, 4=Fresco Hall, 5=Stepwell

BLEAdvertising *pAdvertising;

void setBeacon() {
  BLEBeacon beacon;
  beacon.setManufacturerId(0x4C00); // Standard iBeacon ID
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
  pAdvertising->setAdvertisementData(advData);
  pAdvertising->setScanResponseData(scanResp);
}

void setup() {
  Serial.begin(115200);
  BLEDevice::init("HeritagePulse-Beacon-Z3");
  pAdvertising = BLEDevice::getAdvertising();
  setBeacon();
  pAdvertising->start();
  Serial.println("[BLE] Heritage dead-zone beacon active (Zone Minor=3)");
}

void loop() {
  // Low-power advertising heartbeat
  delay(2000);
}
