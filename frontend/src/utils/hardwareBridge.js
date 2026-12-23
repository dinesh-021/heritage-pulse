/**
 * HeritagePulse Hardware & Native Device Integration Bridge (PWA + Capacitor Android)
 * Combines:
 *  - Native Android BLE (@capacitor-community/bluetooth-le) + Browser Web Bluetooth (HP-BLE/1.0)
 *  - Native Android Camera (@capacitor/camera) + file upload fallback
 *  - Native Android GPS (@capacitor/geolocation) + browser geolocation fallback
 *  - Native Android Network status (@capacitor/network) + browser navigator.onLine
 *  - Browser Web Serial (HP-HW/1.0 USB ESP32 bridge)
 */

import { Capacitor } from "@capacitor/core";
import { Camera, CameraResultType, CameraSource } from "@capacitor/camera";
import { Geolocation } from "@capacitor/geolocation";
import { Network } from "@capacitor/network";
import { BleClient } from "@capacitor-community/bluetooth-le";
import { BLE_CONSTANTS, parseBleGattKv } from "../../../shared/protocol.js";

export function getHardwareCapabilities() {
  const isNative = Capacitor.isNativePlatform();
  const hasBluetooth = isNative || (typeof navigator !== "undefined" && "bluetooth" in navigator);
  const hasSerial = !isNative && typeof navigator !== "undefined" && "serial" in navigator;
  const hasCamera = isNative || (typeof navigator !== "undefined" && Boolean(navigator.mediaDevices));
  return { isNative, hasBluetooth, hasSerial, hasCamera };
}

function decodeText(dataView) {
  return new TextDecoder("utf-8").decode(dataView.buffer);
}

/**
 * Queries native/browser network status.
 */
export async function getNetworkOnlineStatus() {
  try {
    const status = await Network.getStatus();
    return Boolean(status.connected);
  } catch {
    return typeof navigator !== "undefined" ? navigator.onLine : true;
  }
}

export async function subscribeNetworkChanges(onChange) {
  try {
    const handle = await Network.addListener("networkStatusChange", (status) => {
      onChange?.(Boolean(status.connected), status.connectionType);
    });
    return () => handle.remove();
  } catch {
    const onOnline = () => onChange?.(true, "unknown");
    const onOffline = () => onChange?.(false, "none");
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }
}

/**
 * Captures a monument photo via native Android Camera (or browser file/camera prompt).
 */
export async function captureMonumentPhoto() {
  const photo = await Camera.getPhoto({
    quality: 75,
    width: 1024,
    allowEditing: false,
    resultType: CameraResultType.DataUrl,
    source: CameraSource.Prompt,
  });
  return photo.dataUrl;
}

/**
 * Reads current GPS coordinates via native Android Geolocation or browser Geolocation.
 */
export async function getCurrentCoords() {
  try {
    const pos = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true,
      timeout: 6000,
    });
    return {
      lat: Number(pos.coords.latitude.toFixed(5)),
      lng: Number(pos.coords.longitude.toFixed(5)),
      accuracyM: Math.round(pos.coords.accuracy || 0),
    };
  } catch {
    return null;
  }
}

/**
 * Connects to a physical HeritagePulse ESP32 BLE Beacon / Zone Node.
 * Uses native Android BLE (@capacitor-community/bluetooth-le) inside APK and Web Bluetooth in browser.
 */
export async function connectHeritageBleBeacon({ onZoneMeta, onLiveTelemetry, onDisconnect, onLog } = {}) {
  if (Capacitor.isNativePlatform()) {
    onLog?.("Initializing native Android BLE...");
    await BleClient.initialize();
    const device = await BleClient.requestDevice({
      services: [BLE_CONSTANTS.gattServiceUuid],
      optionalServices: [BLE_CONSTANTS.gattServiceUuid],
    });

    await BleClient.connect(device.deviceId, () => {
      onDisconnect?.();
    });

    const metaView = await BleClient.read(
      device.deviceId,
      BLE_CONSTANTS.gattServiceUuid,
      BLE_CONSTANTS.gattZoneMetaCharUuid
    );
    const metaRaw = decodeText(metaView);
    const meta = parseBleGattKv(metaRaw);
    onZoneMeta?.(meta, metaRaw);

    let telemetry = null;
    try {
      const telView = await BleClient.read(
        device.deviceId,
        BLE_CONSTANTS.gattServiceUuid,
        BLE_CONSTANTS.gattTelemetryCharUuid
      );
      const telRaw = decodeText(telView);
      telemetry = parseBleGattKv(telRaw);
      onLiveTelemetry?.(telemetry, telRaw);

      await BleClient.startNotifications(
        device.deviceId,
        BLE_CONSTANTS.gattServiceUuid,
        BLE_CONSTANTS.gattTelemetryCharUuid,
        (valView) => {
          const nextRaw = decodeText(valView);
          onLiveTelemetry?.(parseBleGattKv(nextRaw), nextRaw);
        }
      );
    } catch (err) {
      onLog?.(`Telemetry notify skipped: ${err.message}`);
    }

    return {
      deviceName: device.name || "HeritagePulse BLE Beacon",
      meta,
      telemetry,
      async sendBleSos(smsWirePayload) {
        const bytes = new TextEncoder().encode(smsWirePayload);
        await BleClient.write(
          device.deviceId,
          BLE_CONSTANTS.gattServiceUuid,
          BLE_CONSTANTS.gattSosWriteCharUuid,
          new DataView(bytes.buffer)
        );
      },
      disconnect() {
        BleClient.disconnect(device.deviceId).catch(() => {});
      },
    };
  }

  if (!navigator?.bluetooth) {
    throw new Error("Web Bluetooth is unavailable here. Use Chrome/Edge or the Android APK.");
  }

  onLog?.("Opening Web Bluetooth chooser for HeritagePulse beacons...");
  const device = await navigator.bluetooth.requestDevice({
    filters: [
      { services: [BLE_CONSTANTS.gattServiceUuid] },
      { namePrefix: "HeritagePulse-" },
    ],
    optionalServices: [BLE_CONSTANTS.gattServiceUuid],
  });

  if (onDisconnect) {
    device.addEventListener("gattserverdisconnected", onDisconnect);
  }

  const server = await device.gatt.connect();
  const service = await server.getPrimaryService(BLE_CONSTANTS.gattServiceUuid);

  const metaChar = await service.getCharacteristic(BLE_CONSTANTS.gattZoneMetaCharUuid);
  const metaRaw = decodeText(await metaChar.readValue());
  const meta = parseBleGattKv(metaRaw);
  onZoneMeta?.(meta, metaRaw);

  let telemetry = null;
  try {
    const telChar = await service.getCharacteristic(BLE_CONSTANTS.gattTelemetryCharUuid);
    const telRaw = decodeText(await telChar.readValue());
    telemetry = parseBleGattKv(telRaw);
    onLiveTelemetry?.(telemetry, telRaw);

    await telChar.startNotifications();
    telChar.addEventListener("characteristicvaluechanged", (evt) => {
      const nextRaw = decodeText(evt.target.value);
      onLiveTelemetry?.(parseBleGattKv(nextRaw), nextRaw);
    });
  } catch (err) {
    onLog?.(`Telemetry characteristic notify skipped: ${err.message}`);
  }

  let sosChar = null;
  try {
    sosChar = await service.getCharacteristic(BLE_CONSTANTS.gattSosWriteCharUuid);
  } catch {
    // Optional SOS write characteristic
  }

  return {
    deviceName: device.name || "HeritagePulse Beacon",
    meta,
    telemetry,
    async sendBleSos(smsWirePayload) {
      if (!sosChar) {
        throw new Error("Connected beacon does not expose the BLE SOS write characteristic");
      }
      const encoded = new TextEncoder().encode(smsWirePayload);
      if (typeof sosChar.writeValueWithoutResponse === "function") {
        await sosChar.writeValueWithoutResponse(encoded);
      } else {
        await sosChar.writeValue(encoded);
      }
    },
    disconnect() {
      if (device.gatt?.connected) {
        device.gatt.disconnect();
      }
    },
  };
}

/**
 * Scans nearby BLE advertisements on native Android to gather RSSI readings for zone localization.
 */
export async function scanNativeBleReadings(durationMs = 2500) {
  if (!Capacitor.isNativePlatform()) {
    throw new Error("Background BLE RSSI sweep requires the Android APK.");
  }
  await BleClient.initialize();
  const hits = new Map();
  await BleClient.requestLEScan({ services: [BLE_CONSTANTS.gattServiceUuid] }, (result) => {
    const name = result.device?.name || result.localName || "";
    const match = name.match(/Z(\d+)/i);
    if (match) {
      hits.set(Number(match[1]), result.rssi ?? -75);
    }
  });
  await new Promise((resolve) => setTimeout(resolve, durationMs));
  await BleClient.stopLEScan();
  return Array.from(hits.entries()).map(([minor, rssi]) => ({ minor, rssi }));
}

/**
 * Connects directly to a USB-plugged ESP32 Zone Node (zone_node_esp32.ino) via Web Serial API.
 */
export async function connectEsp32Serial({ onTelemetry, onSos, onLog, baudRate = 115200 } = {}) {
  if (!navigator?.serial) {
    throw new Error("Web Serial is unavailable in this browser. Use Chrome or Edge desktop.");
  }

  const port = await navigator.serial.requestPort();
  await port.open({ baudRate });
  onLog?.(`USB Serial connected @ ${baudRate} baud`);

  let active = true;
  const encoder = new TextEncoder();
  const writer = port.writable ? port.writable.getWriter() : null;

  async function writeCommand(cmd) {
    if (!writer) return;
    await writer.write(encoder.encode(`${cmd.trim()}\n`));
  }

  const decoder = new TextDecoderStream();
  const readableClosed = port.readable.pipeTo(decoder.writable);
  const reader = decoder.readable.getReader();

  (async () => {
    let buffer = "";
    try {
      while (active) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || "";

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;
          if (line.startsWith("@HP_JSON:")) {
            try {
              const pkt = JSON.parse(line.slice(9));
              await onTelemetry?.(pkt, writeCommand);
            } catch (err) {
              onLog?.(`Malformed serial JSON: ${err.message}`);
            }
          } else if (line.startsWith("@HP_SOS:")) {
            try {
              const sos = JSON.parse(line.slice(8));
              await onSos?.(sos);
            } catch (err) {
              onLog?.(`Malformed serial SOS: ${err.message}`);
            }
          } else if (line.startsWith("@HP_BLE_SOS:")) {
            await onSos?.({ rawSms: line.slice(12).trim() });
          } else {
            onLog?.(line);
          }
        }
      }
    } catch (err) {
      if (active) onLog?.(`Serial read stopped: ${err.message}`);
    }
  })();

  return {
    writeCommand,
    async disconnect() {
      active = false;
      try {
        await reader.cancel();
      } catch {
        // ignore
      }
      try {
        await readableClosed;
      } catch {
        // ignore
      }
      try {
        writer?.releaseLock();
      } catch {
        // ignore
      }
      await port.close();
    },
  };
}
