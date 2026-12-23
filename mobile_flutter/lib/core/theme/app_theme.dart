import 'package:flutter/material.dart';

class HeritagePalette {
  // Minimal Classic Heritage Light Theme (Clean, Airy, Child-Friendly)
  static const Color ytBlack = Color(0xFFF8F7F4); // Classic warm ivory canvas
  static const Color ytSurface = Color(0xFFFFFFFF); // Crisp pure white card
  static const Color ytSurfaceAlt = Color(0xFFF1EFEA); // Soft classic stone input/pill
  static const Color ytBorder = Color(0xFFE4DFD5); // Fine parchment hairline border
  static const Color ytPurple = Color(0xFF1A2B4C); // Classic Heritage Royal Navy
  static const Color ytPurpleDeep = Color(0xFF13203B); // Deeper pressed Navy
  static const Color ytPurpleGlow = Color(0xFFB8862D); // Classic Antique Gold accent
  static const Color ytLavender = Color(0xFF7D5A18); // Readable bronze-gold on white surfaces
  static const Color ytText = Color(0xFF172133); // Classic ink charcoal-navy
  static const Color ytMuted = Color(0xFF5D6677); // Balanced slate secondary text

  // Core Shared Classic Heritage Brand Tokens
  static const Color ivoryBg = ytBlack;
  static const Color ivorySurface = ytSurface;
  static const Color ivoryMuted = ytSurfaceAlt;
  static const Color heritageNavy = Color(0xFF1A2B4C);
  static const Color royalNavy = Color(0xFF1A2B4C);
  static const Color royalNavyDark = Color(0xFF111D35);
  static const Color antiqueGold = Color(0xFFB8862D);
  static const Color antiqueGoldLight = Color(0xFFF6EFE0);
  static const Color terracotta = Color(0xFFC86442);
  static const Color forestGreen = Color(0xFF1E7A4C);
  static const Color stoneGrey = ytMuted;
  static const Color stoneBorder = ytBorder;
  static const Color crimson = Color(0xFFC93B3B);
  static const Color amberWarn = Color(0xFFC47F17);

  // Soft Classic Pastel Washes (clean readability under dark classic ink)
  static const Color pastelHeroPeach = Color(0xFFFCF3EC);
  static const Color pastelHeroCream = Color(0xFFF8F1E2);
  static const Color pastelLilac = Color(0xFFF3F1FA);
  static const Color pastelSky = Color(0xFFEDF4FB);
  static const Color pastelButter = Color(0xFFFBF4DF);
  static const Color pastelSage = Color(0xFFECF6F0);
  static const Color pastelMint = Color(0xFFEDF6F5);
  static const Color tealSafety = Color(0xFF1F6E5C);
  static const Color calendarCoral = Color(0xFFC85D3B);

  // Google Maps Semantic Palette
  static const Color gmapBlue = Color(0xFF1A73E8);
  static const Color gmapGreen = Color(0xFF1E7A4C);
  static const Color gmapAmber = Color(0xFFD98218);
  static const Color gmapRed = Color(0xFFC93B3B);

  // Admin Authority Minimal Classic Light Theme (No Dark Mode)
  static const Color opsBg = Color(0xFFF5F6F8);
  static const Color opsSurface = Color(0xFFFFFFFF);
  static const Color opsSurfaceAlt = Color(0xFFF0F2F5);
  static const Color opsBorder = Color(0xFFDCE1EA);
  static const Color opsText = Color(0xFF172133);
  static const Color opsMuted = Color(0xFF5D6677);
  static const Color opsAccent = Color(0xFF1A2B4C);
  static const Color opsGold = Color(0xFFA87620);
  static const Color opsGreen = Color(0xFF1E7A4C);
}

class AppTheme {
  static ThemeData visitorTheme() {
    final base = ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      scaffoldBackgroundColor: HeritagePalette.ivoryBg,
      colorScheme: const ColorScheme.light(
        primary: HeritagePalette.royalNavy,
        onPrimary: Colors.white,
        secondary: HeritagePalette.antiqueGold,
        onSecondary: Colors.white,
        tertiary: HeritagePalette.forestGreen,
        surface: HeritagePalette.ivorySurface,
        onSurface: HeritagePalette.ytText,
        surfaceContainerHighest: HeritagePalette.ivoryMuted,
        outline: HeritagePalette.stoneBorder,
      ),
    );
    return base.copyWith(
      appBarTheme: const AppBarTheme(
        backgroundColor: Colors.white,
        foregroundColor: HeritagePalette.ytText,
        elevation: 0,
        scrolledUnderElevation: 0,
      ),
      cardTheme: CardThemeData(
        color: HeritagePalette.ivorySurface,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: const BorderSide(color: HeritagePalette.stoneBorder, width: 1),
        ),
        margin: EdgeInsets.zero,
      ),
      chipTheme: ChipThemeData(
        backgroundColor: HeritagePalette.ivoryMuted,
        selectedColor: HeritagePalette.royalNavy,
        labelStyle: const TextStyle(color: HeritagePalette.ytText, fontSize: 12, fontWeight: FontWeight.w600),
        side: const BorderSide(color: HeritagePalette.stoneBorder),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: HeritagePalette.ivorySurface,
        surfaceTintColor: Colors.transparent,
      ),
      dialogTheme: const DialogThemeData(
        backgroundColor: HeritagePalette.ivorySurface,
        surfaceTintColor: Colors.transparent,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: HeritagePalette.ivoryMuted,
        hintStyle: const TextStyle(color: HeritagePalette.stoneGrey),
        labelStyle: const TextStyle(color: HeritagePalette.royalNavy),
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: HeritagePalette.stoneBorder),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: HeritagePalette.stoneBorder),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: HeritagePalette.royalNavy, width: 1.6),
        ),
      ),
    );
  }

  static ThemeData authorityTheme() {
    final base = ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      scaffoldBackgroundColor: HeritagePalette.opsBg,
      colorScheme: const ColorScheme.light(
        primary: HeritagePalette.opsAccent,
        onPrimary: Colors.white,
        secondary: HeritagePalette.antiqueGold,
        onSecondary: Colors.white,
        surface: HeritagePalette.opsSurface,
        onSurface: HeritagePalette.opsText,
        outline: HeritagePalette.opsBorder,
      ),
    );
    return base.copyWith(
      appBarTheme: const AppBarTheme(
        backgroundColor: HeritagePalette.opsSurface,
        foregroundColor: HeritagePalette.opsText,
        elevation: 0,
        scrolledUnderElevation: 0,
      ),
      cardTheme: CardThemeData(
        color: HeritagePalette.opsSurface,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: const BorderSide(color: HeritagePalette.opsBorder, width: 1),
        ),
        margin: EdgeInsets.zero,
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: HeritagePalette.opsSurface,
        surfaceTintColor: Colors.transparent,
      ),
      dialogTheme: const DialogThemeData(
        backgroundColor: HeritagePalette.opsSurface,
        surfaceTintColor: Colors.transparent,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: HeritagePalette.opsSurfaceAlt,
        hintStyle: const TextStyle(color: HeritagePalette.opsMuted),
        labelStyle: const TextStyle(color: HeritagePalette.opsAccent),
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: HeritagePalette.opsBorder),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: HeritagePalette.opsBorder),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: HeritagePalette.opsAccent, width: 1.5),
        ),
      ),
    );
  }

  static TextStyle serifTitle(BuildContext context, {double size = 21, Color? color}) {
    return TextStyle(
      fontSize: size,
      fontWeight: FontWeight.w700,
      letterSpacing: -0.4,
      color: color ?? Theme.of(context).colorScheme.onSurface,
    );
  }

  static TextStyle monoMetric(BuildContext context, {double size = 18, Color? color}) {
    return TextStyle(
      fontFamily: 'monospace',
      fontSize: size,
      fontWeight: FontWeight.w700,
      fontFeatures: const [FontFeature.tabularFigures()],
      color: color ?? Theme.of(context).colorScheme.onSurface,
    );
  }
}
