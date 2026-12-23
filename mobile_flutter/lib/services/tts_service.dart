import 'package:flutter/services.dart';
import 'localization_service.dart';

class NativeTtsService {
  static const _channel = MethodChannel('com.heritagepulse/tts');

  static Future<bool> speak(String text, {String langCode = 'en'}) async {
    if (text.trim().isEmpty) return false;
    final bcp47 = HpLocalization.meta(langCode).bcp47;
    try {
      final ok = await _channel.invokeMethod<bool>('speak', {
        'text': text,
        'locale': bcp47,
      });
      return ok == true;
    } catch (_) {
      return false;
    }
  }

  static Future<void> stop() async {
    try {
      await _channel.invokeMethod('stop');
    } catch (_) {}
  }
}
