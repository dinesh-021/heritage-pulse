import 'dart:convert';
import 'package:flutter_blue_plus/flutter_blue_plus.dart';
import '../core/constants/api_constants.dart';

class BleReadingResult {
  final int minor;
  final int rssi;
  final String deviceName;
  final BluetoothDevice device;

  const BleReadingResult({
    required this.minor,
    required this.rssi,
    required this.deviceName,
    required this.device,
  });
}

class BleService {
  static Future<List<BleReadingResult>> scanNearbyBeacons({Duration timeout = const Duration(seconds: 4)}) async {
    final supported = await FlutterBluePlus.isSupported;
    if (!supported) {
      throw Exception('Bluetooth LE hardware is not supported on this device.');
    }

    final state = await FlutterBluePlus.adapterState.first;
    if (state != BluetoothAdapterState.on) {
      throw Exception('Bluetooth is turned off. Enable Bluetooth and Location permissions.');
    }

    final Map<int, BleReadingResult> found = {};
    final sub = FlutterBluePlus.scanResults.listen((results) {
      for (final r in results) {
        final name = r.device.platformName;
        if (name.startsWith('HeritagePulse-')) {
          final match = RegExp(r'Z(\d+)').firstMatch(name);
          final minor = match != null ? int.tryParse(match.group(1) ?? '') ?? 1 : 1;
          found[minor] = BleReadingResult(
            minor: minor,
            rssi: r.rssi,
            deviceName: name,
            device: r.device,
          );
        }
      }
    });

    try {
      await FlutterBluePlus.startScan(timeout: timeout);
      await Future.delayed(timeout);
    } finally {
      await FlutterBluePlus.stopScan();
      await sub.cancel();
    }

    return found.values.toList()..sort((a, b) => b.rssi.compareTo(a.rssi));
  }

  static Future<Map<String, String>> readGattTelemetry(BluetoothDevice device) async {
    await device.connect(timeout: const Duration(seconds: 6));
    try {
      final services = await device.discoverServices();
      final targetService = services.firstWhere(
        (s) => s.uuid.toString().toLowerCase() == ApiConstants.bleGattServiceUuid,
        orElse: () => throw Exception('HeritagePulse GATT service not exposed by beacon'),
      );
      final Map<String, String> parsed = {};
      for (final ch in targetService.characteristics) {
        final id = ch.uuid.toString().toLowerCase();
        if (id == ApiConstants.bleZoneMetaCharUuid || id == ApiConstants.bleTelemetryCharUuid) {
          final bytes = await ch.read();
          final text = utf8.decode(bytes);
          for (final part in text.split(';')) {
            final idx = part.indexOf('=');
            if (idx > 0) {
              parsed[part.substring(0, idx).trim()] = part.substring(idx + 1).trim();
            }
          }
        }
      }
      return parsed;
    } finally {
      await device.disconnect();
    }
  }

  static Future<void> writeSosToBeacon(BluetoothDevice device, String hp1WirePayload) async {
    await device.connect(timeout: const Duration(seconds: 6));
    try {
      final services = await device.discoverServices();
      final svc = services.firstWhere(
        (s) => s.uuid.toString().toLowerCase() == ApiConstants.bleGattServiceUuid,
      );
      final sosChar = svc.characteristics.firstWhere(
        (c) => c.uuid.toString().toLowerCase() == ApiConstants.bleSosWriteCharUuid,
      );
      await sosChar.write(utf8.encode(hp1WirePayload), withoutResponse: false);
    } finally {
      await device.disconnect();
    }
  }
}
