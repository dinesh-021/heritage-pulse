import 'package:flutter/material.dart';
import '../core/theme/app_theme.dart';
import '../models/models.dart';

class HeritageCrest extends StatelessWidget {
  final double size;
  final bool darkSurface;

  const HeritageCrest({super.key, this.size = 44, this.darkSurface = true});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: darkSurface ? HeritagePalette.royalNavy : HeritagePalette.ivorySurface,
        borderRadius: BorderRadius.circular(size * 0.26),
        border: Border.all(
          color: darkSurface ? HeritagePalette.ytPurple.withValues(alpha: 0.7) : HeritagePalette.stoneBorder,
          width: 1.4,
        ),
      ),
      child: CustomPaint(
        painter: _CrestPainter(
          accent: HeritagePalette.ytPurple,
          glyphColor: HeritagePalette.ytText,
        ),
      ),
    );
  }
}

class _CrestPainter extends CustomPainter {
  final Color accent;
  final Color glyphColor;
  const _CrestPainter({required this.accent, required this.glyphColor});

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final stroke = Paint()
      ..color = accent
      ..style = PaintingStyle.stroke
      ..strokeWidth = w * 0.045;
    canvas.drawCircle(Offset(w / 2, h / 2), w * 0.36, stroke);

    final gopuram = Path()
      ..moveTo(w * 0.33, h * 0.72)
      ..lineTo(w * 0.39, h * 0.36)
      ..lineTo(w * 0.50, h * 0.24)
      ..lineTo(w * 0.61, h * 0.36)
      ..lineTo(w * 0.67, h * 0.72)
      ..close();
    canvas.drawPath(gopuram, Paint()..color = accent.withValues(alpha: 0.22));

    final tp = TextPainter(
      text: TextSpan(
        text: 'H',
        style: TextStyle(
          fontFamily: 'serif',
          fontWeight: FontWeight.w700,
          fontSize: w * 0.38,
          color: glyphColor,
        ),
      ),
      textDirection: TextDirection.ltr,
    )..layout();
    tp.paint(canvas, Offset((w - tp.width) / 2, (h - tp.height) / 2));
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Resolves a guaranteed bundled real heritage photograph path in assets/monuments/.
String resolveMonumentAssetPath({String? imageKey, String? recordId, String? title}) {
  final raw = '${imageKey ?? ''} ${recordId ?? ''} ${title ?? ''}'.toLowerCase();
  if (raw.contains('meenakshi') || raw.contains('madurai')) {
    return 'assets/monuments/meenakshi.jpg';
  }
  if (raw.contains('shore') || raw.contains('mahabalipuram') || raw.contains('mamallapuram')) {
    return 'assets/monuments/shore_temple.jpg';
  }
  if (raw.contains('hampi') || raw.contains('chariot') || raw.contains('vittala')) {
    return 'assets/monuments/hampi_chariot.jpg';
  }
  if (raw.contains('rameswaram') || raw.contains('ramanathaswamy') || raw.contains('corridor')) {
    return 'assets/monuments/rameswaram.jpg';
  }
  if (raw.contains('gangaikonda') || raw.contains('gangai') || raw.contains('cholapuram')) {
    return 'assets/monuments/gangaikonda.jpg';
  }
  return 'assets/monuments/brihadisvara.jpg';
}

/// Real tourist monument photograph widget backed by local bundled assets (100% reliable offline & online)
/// with painted illustration fallback.
class MonumentAssetImage extends StatelessWidget {
  final String? imageKey;
  final String? recordId;
  final String? title;
  final double height;
  final double? width;
  final BoxFit fit;

  const MonumentAssetImage({
    super.key,
    this.imageKey,
    this.recordId,
    this.title,
    this.height = 170,
    this.width = double.infinity,
    this.fit = BoxFit.cover,
  });

  @override
  Widget build(BuildContext context) {
    final assetPath = resolveMonumentAssetPath(imageKey: imageKey, recordId: recordId, title: title);
    return Image.asset(
      assetPath,
      height: height,
      width: width,
      fit: fit,
      errorBuilder: (_, __, ___) => MonumentIllustration(imageKey: imageKey ?? 'brihadisvara', height: height),
    );
  }
}

class MonumentIllustration extends StatelessWidget {
  final String imageKey;
  final double height;

  const MonumentIllustration({super.key, required this.imageKey, this.height = 170});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: height,
      width: double.infinity,
      child: CustomPaint(painter: _MonumentScenePainter(imageKey)),
    );
  }
}

class _MonumentScenePainter extends CustomPainter {
  final String imageKey;
  const _MonumentScenePainter(this.imageKey);

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;

    final skyColors = switch (imageKey) {
      'shore_temple' => [const Color(0xFF1D3557), const Color(0xFF457B9D), const Color(0xFFE6D5B8)],
      'hampi_chariot' => [const Color(0xFF4A2511), const Color(0xFFB5653B), const Color(0xFFF3DEC0)],
      _ => [const Color(0xFF14213D), const Color(0xFF3E4E68), const Color(0xFFEAD9BA)],
    };

    final skyPaint = Paint()
      ..shader = LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: skyColors,
      ).createShader(Rect.fromLTWH(0, 0, w, h));
    canvas.drawRect(Rect.fromLTWH(0, 0, w, h), skyPaint);

    // Sun disc
    canvas.drawCircle(
      Offset(w * 0.78, h * 0.28),
      h * 0.14,
      Paint()..color = const Color(0xFFF7D08A).withValues(alpha: 0.72),
    );

    // Ground terrace
    canvas.drawRect(
      Rect.fromLTWH(0, h * 0.78, w, h * 0.22),
      Paint()..color = const Color(0xFF2B2520),
    );

    // Stepped Dravidian / Vijayanagara stone silhouette
    final stonePaint = Paint()..color = const Color(0xFF1E1B18);
    final highlightPaint = Paint()
      ..color = const Color(0xFFD4B483).withValues(alpha: 0.28)
      ..strokeWidth = 1.1;

    final cx = w * 0.50;
    final baseY = h * 0.78;
    for (int tier = 0; tier < 5; tier++) {
      final tierW = w * (0.34 - tier * 0.048);
      final tierH = h * 0.095;
      final topY = baseY - (tier + 1) * tierH;
      canvas.drawRect(Rect.fromLTWH(cx - tierW / 2, topY, tierW, tierH), stonePaint);
      canvas.drawLine(Offset(cx - tierW / 2, topY), Offset(cx + tierW / 2, topY), highlightPaint);
    }

    // Sanctum spire finial
    final finial = Path()
      ..moveTo(cx - w * 0.05, baseY - h * 0.475)
      ..lineTo(cx, baseY - h * 0.62)
      ..lineTo(cx + w * 0.05, baseY - h * 0.475)
      ..close();
    canvas.drawPath(finial, stonePaint);

    // Side mandapa colonnade
    canvas.drawRect(Rect.fromLTWH(cx - w * 0.28, baseY - h * 0.18, w * 0.12, h * 0.18), stonePaint);
    canvas.drawRect(Rect.fromLTWH(cx + w * 0.16, baseY - h * 0.16, w * 0.14, h * 0.16), stonePaint);
  }

  @override
  bool shouldRepaint(covariant _MonumentScenePainter oldDelegate) => oldDelegate.imageKey != imageKey;
}

class MonumentTopologyMap extends StatelessWidget {
  final List<ZoneModel> zones;
  final String? selectedZoneId;
  final String? blePinnedZoneId;
  final ValueChanged<String> onSelectZone;
  final bool darkMode;

  const MonumentTopologyMap({
    super.key,
    required this.zones,
    required this.selectedZoneId,
    this.blePinnedZoneId,
    required this.onSelectZone,
    this.darkMode = false,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 245,
      decoration: BoxDecoration(
        color: darkMode ? HeritagePalette.opsBg : const Color(0xFFF6F1E7),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: darkMode ? HeritagePalette.opsBorder : HeritagePalette.stoneBorder,
        ),
      ),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final w = constraints.maxWidth;
          final h = constraints.maxHeight;
          return GestureDetector(
            onTapUp: (details) {
              if (zones.isEmpty) return;
              final tapX = (details.localPosition.dx / w) * 100;
              final tapY = (details.localPosition.dy / h) * 100;
              ZoneModel nearest = zones.first;
              double bestDist = 1e9;
              for (final z in zones) {
                final dx = z.coordX - tapX;
                final dy = z.coordY - tapY;
                final d = dx * dx + dy * dy;
                if (d < bestDist) {
                  bestDist = d;
                  nearest = z;
                }
              }
              if (bestDist < 220) {
                onSelectZone(nearest.id);
              }
            },
            child: CustomPaint(
              size: Size(w, h),
              painter: _TopologyPainter(
                zones: zones,
                selectedZoneId: selectedZoneId,
                blePinnedZoneId: blePinnedZoneId,
                darkMode: darkMode,
              ),
            ),
          );
        },
      ),
    );
  }
}

class _TopologyPainter extends CustomPainter {
  final List<ZoneModel> zones;
  final String? selectedZoneId;
  final String? blePinnedZoneId;
  final bool darkMode;

  const _TopologyPainter({
    required this.zones,
    required this.selectedZoneId,
    required this.blePinnedZoneId,
    required this.darkMode,
  });

  Color _zoneColor(ZoneModel z) {
    if (z.recoveryLocked || z.stressScore >= z.criticalThreshold) return HeritagePalette.crimson;
    if (z.stressScore >= 60) return HeritagePalette.amberWarn;
    return darkMode ? HeritagePalette.opsGreen : HeritagePalette.forestGreen;
  }

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;

    final gridPaint = Paint()
      ..color = (darkMode ? Colors.white : HeritagePalette.heritageNavy).withValues(alpha: 0.05)
      ..strokeWidth = 1;
    for (double x = 0; x < w; x += w / 10) {
      canvas.drawLine(Offset(x, 0), Offset(x, h), gridPaint);
    }
    for (double y = 0; y < h; y += h / 8) {
      canvas.drawLine(Offset(0, y), Offset(w, y), gridPaint);
    }

    // Perimeter enclosure
    final wallPaint = Paint()
      ..color = (darkMode ? Colors.white : HeritagePalette.stoneGrey).withValues(alpha: 0.25)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.2;
    canvas.drawRRect(
      RRect.fromRectAndRadius(Rect.fromLTWH(w * 0.07, h * 0.12, w * 0.86, h * 0.78), const Radius.circular(6)),
      wallPaint,
    );

    // Corridors
    final linkPaint = Paint()
      ..color = darkMode ? HeritagePalette.opsAccent.withValues(alpha: 0.55) : HeritagePalette.stoneGrey.withValues(alpha: 0.45)
      ..strokeWidth = 2.0;

    Offset pt(double xPct, double yPct) => Offset(w * (xPct / 100), h * (yPct / 100));
    final byId = {for (final z in zones) z.id: z};
    void drawLink(String a, String b) {
      final za = byId[a];
      final zb = byId[b];
      if (za != null && zb != null) {
        canvas.drawLine(pt(za.coordX, za.coordY), pt(zb.coordX, zb.coordY), linkPaint);
      }
    }

    drawLink('main-gopuram', 'nandi-courtyard');
    drawLink('nandi-courtyard', 'inner-sanctum');
    drawLink('nandi-courtyard', 'fresco-hall');
    drawLink('nandi-courtyard', 'stepwell-pavilion');
    drawLink('fresco-hall', 'stepwell-pavilion');

    for (final z in zones) {
      final c = pt(z.coordX, z.coordY);
      final color = _zoneColor(z);
      final selected = z.id == selectedZoneId;
      final pinned = z.id == blePinnedZoneId;

      if (selected) {
        canvas.drawCircle(
          c,
          23,
          Paint()
            ..color = (darkMode ? HeritagePalette.opsAccent : HeritagePalette.heritageNavy).withValues(alpha: 0.24)
            ..style = PaintingStyle.fill,
        );
      }

      canvas.drawCircle(
        c,
        17,
        Paint()..color = selected ? (darkMode ? HeritagePalette.opsAccent : HeritagePalette.heritageNavy) : (darkMode ? HeritagePalette.opsSurface : Colors.white),
      );
      canvas.drawCircle(
        c,
        17,
        Paint()
          ..color = color
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2.6,
      );

      final pctText = TextPainter(
        text: TextSpan(
          text: '${z.stressScore}%',
          style: TextStyle(
            fontFamily: 'monospace',
            fontSize: 10.5,
            fontWeight: FontWeight.w700,
            color: selected ? Colors.white : color,
          ),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      pctText.paint(canvas, Offset(c.dx - pctText.width / 2, c.dy - pctText.height / 2));

      final label = TextPainter(
        text: TextSpan(
          text: z.name.split(' ').take(2).join(' '),
          style: TextStyle(
            fontSize: 10,
            fontWeight: FontWeight.w600,
            color: darkMode ? HeritagePalette.opsText : HeritagePalette.heritageNavy,
          ),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      label.paint(canvas, Offset(c.dx - label.width / 2, c.dy - 31));

      if (pinned) {
        canvas.drawCircle(Offset(c.dx + 14, c.dy - 14), 5, Paint()..color = Colors.lightBlueAccent);
      }
    }
  }

  @override
  bool shouldRepaint(covariant _TopologyPainter oldDelegate) => true;
}

class StressHistoryChart extends StatelessWidget {
  final List<double> values;
  final List<String> labels;
  final Color barColor;
  final bool darkMode;

  const StressHistoryChart({
    super.key,
    required this.values,
    required this.labels,
    required this.barColor,
    this.darkMode = true,
  });

  @override
  Widget build(BuildContext context) {
    if (values.isEmpty) {
      return const SizedBox(height: 110, child: Center(child: Text('No analytics points yet')));
    }
    return SizedBox(
      height: 130,
      width: double.infinity,
      child: CustomPaint(
        painter: _BarChartPainter(values: values, labels: labels, barColor: barColor, darkMode: darkMode),
      ),
    );
  }
}

class _BarChartPainter extends CustomPainter {
  final List<double> values;
  final List<String> labels;
  final Color barColor;
  final bool darkMode;

  const _BarChartPainter({
    required this.values,
    required this.labels,
    required this.barColor,
    required this.darkMode,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height - 22;
    final maxVal = values.fold<double>(100, (m, v) => v > m ? v : m);
    final slotW = w / values.length;

    // 85% critical line
    final critY = h * (1 - 85 / maxVal);
    canvas.drawLine(
      Offset(0, critY),
      Offset(w, critY),
      Paint()
        ..color = HeritagePalette.crimson.withValues(alpha: 0.45)
        ..strokeWidth = 1,
    );

    for (int i = 0; i < values.length; i++) {
      final v = values[i].clamp(0, maxVal);
      final barH = (v / maxVal) * (h - 10);
      final rect = RRect.fromRectAndRadius(
        Rect.fromLTWH(i * slotW + slotW * 0.2, h - barH, slotW * 0.6, barH),
        const Radius.circular(4),
      );
      final col = v >= 85 ? HeritagePalette.crimson : barColor;
      canvas.drawRRect(rect, Paint()..color = col);

      if (i < labels.length) {
        final tp = TextPainter(
          text: TextSpan(
            text: labels[i],
            style: TextStyle(
              fontSize: 9.5,
              fontFamily: 'monospace',
              color: darkMode ? HeritagePalette.opsMuted : HeritagePalette.stoneGrey,
            ),
          ),
          textDirection: TextDirection.ltr,
        )..layout();
        tp.paint(canvas, Offset(i * slotW + (slotW - tp.width) / 2, h + 6));
      }
    }
  }

  @override
  bool shouldRepaint(covariant _BarChartPainter oldDelegate) => true;
}
