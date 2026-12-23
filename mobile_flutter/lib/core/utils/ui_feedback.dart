import 'package:flutter/material.dart';
import '../theme/app_theme.dart';

/// Deduplicates SnackBars so the same error or status popup never spams repeatedly.
class UiFeedback {
  static String? _lastMessage;
  static DateTime? _lastShownAt;

  static void showSnack(
    BuildContext context,
    String message, {
    String? key,
    bool isError = false,
    Duration cooldown = const Duration(seconds: 4),
  }) {
    final clean = message.trim();
    if (clean.isEmpty) return;

    final dedupeId = key ?? clean;
    final now = DateTime.now();
    if (_lastMessage == dedupeId &&
        _lastShownAt != null &&
        now.difference(_lastShownAt!) < cooldown) {
      return;
    }

    _lastMessage = dedupeId;
    _lastShownAt = now;

    final messenger = ScaffoldMessenger.maybeOf(context);
    if (messenger == null) return;
    messenger.clearSnackBars();
    messenger.showSnackBar(
      SnackBar(
        content: Text(clean, maxLines: 3, overflow: TextOverflow.ellipsis),
        backgroundColor: isError ? HeritagePalette.crimson : HeritagePalette.royalNavy,
        behavior: SnackBarBehavior.floating,
        duration: const Duration(seconds: 3),
      ),
    );
  }
}
