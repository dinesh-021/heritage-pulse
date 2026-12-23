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

  // Pure-Software Offline Wi-Fi Router LAN Relay Gateways (zero IoT hardware needed)
  static const String defaultWifiRouterUrl = 'http://192.168.1.100:4000';
  static const List<String> commonWifiRouterUrls = [
    'http://192.168.1.100:4000',
    'http://192.168.0.100:4000',
    'http://192.168.43.1:4000',
    'http://192.168.1.1:4000',
    'http://10.0.2.2:4000',
  ];

  static const int stressWarningThreshold = 75;
  static const int stressCriticalThreshold = 85;
}
