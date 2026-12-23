import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';
import '../../widgets/heritage_art.dart';

class SplashScreen extends StatelessWidget {
  const SplashScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: HeritagePalette.ivoryBg,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 26, vertical: 24),
          child: Center(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const HeritageCrest(size: 72, darkSurface: false),
                const SizedBox(height: 16),
                Text(
                  'Heritage Pulse',
                  style: AppTheme.serifTitle(context, size: 30, color: HeritagePalette.royalNavy),
                ),
                const SizedBox(height: 6),
                const Text(
                  'Explore Living Monuments & Stay Safe',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: HeritagePalette.antiqueGold,
                  ),
                ),
                const SizedBox(height: 20),
                Container(
                  constraints: const BoxConstraints(maxWidth: 320),
                  clipBehavior: Clip.antiAlias,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: HeritagePalette.stoneBorder, width: 1.4),
                    boxShadow: [
                      BoxShadow(
                        color: Colors.black.withValues(alpha: 0.08),
                        blurRadius: 16,
                        offset: const Offset(0, 6),
                      ),
                    ],
                  ),
                  child: Stack(
                    alignment: Alignment.bottomLeft,
                    children: [
                      const MonumentAssetImage(imageKey: 'brihadisvara', height: 175),
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                            colors: [Colors.transparent, Colors.black.withValues(alpha: 0.78)],
                          ),
                        ),
                        child: const Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              'AI Guide · Geo Camera · Live SOS',
                              style: TextStyle(color: Colors.white, fontSize: 12.5, fontWeight: FontWeight.w800),
                            ),
                            SizedBox(height: 2),
                            Text(
                              'Multilingual heritage stories & real-time safety companion',
                              style: TextStyle(color: Colors.white70, fontSize: 11),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 24),
                const SizedBox(
                  width: 24,
                  height: 24,
                  child: CircularProgressIndicator(
                    strokeWidth: 2.4,
                    color: HeritagePalette.royalNavy,
                  ),
                ),
                const SizedBox(height: 10),
                const Text(
                  'Opening workspace...',
                  style: TextStyle(fontSize: 12, color: HeritagePalette.stoneGrey, fontWeight: FontWeight.w600),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
