class ApiConstants {
  // Permanent Cloudflare Workers + D1 + Durable Objects edge gateway (override via --dart-define=HP_API_URL=https://...)
  static const String defaultPublicUrl = String.fromEnvironment(
    'HP_API_URL',
    defaultValue: 'https://heritagepulse-api.heritagepulse-ad08.workers.dev',
  );
  static const String googleServerClientId = String.fromEnvironment(
    'HP_GOOGLE_CLIENT_ID',
    defaultValue: '',
  );
  static const String defaultAndroidEmulatorUrl = 'http://10.0.2.2:4000';
  static const String defaultLanTemplateUrl = 'http://10.10.69.17:4000';

  // BLE Protocol Constants matching hardware/ble_beacon_esp32/ble_beacon_esp32.ino
  static const String bleSiteUuid = '7a91d4b0-2026-4e11-8b02-7376251ec177';
  static const String bleGattServiceUuid = '7a91d4b1-2026-4e11-8b02-7376251ec177';
  static const String bleZoneMetaCharUuid = '7a91d4b2-2026-4e11-8b02-7376251ec177';
  static const String bleTelemetryCharUuid = '7a91d4b3-2026-4e11-8b02-7376251ec177';
  static const String bleSosWriteCharUuid = '7a91d4b4-2026-4e11-8b02-7376251ec177';

  static const int stressWarningThreshold = 75;
  static const int stressCriticalThreshold = 85;
}
