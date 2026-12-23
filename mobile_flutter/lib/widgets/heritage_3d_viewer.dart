import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../core/theme/app_theme.dart';
import '../models/models.dart';

/// Real 3D software-projected interactive monument & micro-zone digital twin.
/// Supports 360-degree touch drag rotation, pitch tilt, zoom, solar ray toggle,
/// and clickable extruded 3D micro-zone stress pillars loaded strictly on demand.
class Interactive3DMonumentWidget extends StatefulWidget {
  final List<ZoneModel> zones;
  final String? selectedZoneId;
  final ValueChanged<String>? onSelectZone;
  final bool darkMode;
  final double height;

  const Interactive3DMonumentWidget({
    super.key,
    required this.zones,
    this.selectedZoneId,
    this.onSelectZone,
    this.darkMode = false,
    this.height = 300,
  });

  @override
  State<Interactive3DMonumentWidget> createState() => _Interactive3DMonumentWidgetState();
}

class _Interactive3DMonumentWidgetState extends State<Interactive3DMonumentWidget>
    with SingleTickerProviderStateMixin {
  late final AnimationController _anim;
  double _yaw = -0.58;
  double _pitch = 0.46;
  double _zoom = 1.05;
  bool _autoOrbit = true;
  bool _xrayMode = false;
  bool _solarBeam = true;
  List<_ZoneScreenHit> _hitTargets = [];

  @override
  void initState() {
    super.initState();
    _anim = AnimationController(vsync: this, duration: const Duration(seconds: 18))
      ..addListener(() {
        if (_autoOrbit && mounted) {
          setState(() {
            _yaw = (_yaw + 0.0045) % (math.pi * 2);
          });
        } else if (mounted) {
          setState(() {});
        }
      })
      ..repeat();
  }

  @override
  void dispose() {
    _anim.dispose();
    super.dispose();
  }

  ZoneModel? get _activeZone {
    if (widget.zones.isEmpty) return null;
    return widget.zones.firstWhere(
      (z) => z.id == widget.selectedZoneId,
      orElse: () => widget.zones.first,
    );
  }

  void _handleTap(TapUpDetails details) {
    final pos = details.localPosition;
    for (final hit in _hitTargets.reversed) {
      final dx = pos.dx - hit.dx;
      final dy = pos.dy - hit.dy;
      if (dx * dx + dy * dy <= 28 * 28) {
        setState(() => _autoOrbit = false);
        widget.onSelectZone?.call(hit.zoneId);
        return;
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final active = _activeZone;
    final bgTop = widget.darkMode ? const Color(0xFF0E131A) : const Color(0xFFF6EFE6);
    final bgBot = widget.darkMode ? const Color(0xFF1A222E) : const Color(0xFFEBDCCB);

    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(20),
        border: Border.all(
          color: widget.darkMode ? HeritagePalette.opsBorder : HeritagePalette.stoneBorder,
        ),
        gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [bgTop, bgBot]),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
          SizedBox(
            height: widget.height,
            child: Stack(
              children: [
                GestureDetector(
                  onPanStart: (_) => setState(() => _autoOrbit = false),
                  onPanUpdate: (d) {
                    setState(() {
                      _yaw += d.delta.dx * 0.011;
                      _pitch = (_pitch + d.delta.dy * 0.008).clamp(0.16, 1.15);
                    });
                  },
                  onTapUp: _handleTap,
                  child: CustomPaint(
                    size: Size.infinite,
                    painter: _Monument3DPainter(
                      zones: widget.zones,
                      selectedZoneId: active?.id,
                      yaw: _yaw,
                      pitch: _pitch,
                      zoom: _zoom,
                      pulsePhase: _anim.value,
                      xrayMode: _xrayMode,
                      solarBeam: _solarBeam,
                      darkMode: widget.darkMode,
                      onHitsComputed: (hits) => _hitTargets = hits,
                    ),
                  ),
                ),

                // Top Left Badge
                Positioned(
                  left: 12,
                  top: 12,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                    decoration: BoxDecoration(
                      color: (widget.darkMode ? HeritagePalette.opsSurface : Colors.white).withValues(alpha: 0.9),
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(
                        color: widget.darkMode ? HeritagePalette.opsBorder : HeritagePalette.stoneBorder,
                      ),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(Icons.view_in_ar, size: 14, color: widget.darkMode ? HeritagePalette.opsAccent : HeritagePalette.terracotta),
                        const SizedBox(width: 5),
                        Text(
                          '3D Digital Twin · Drag to Orbit',
                          style: TextStyle(
                            fontSize: 10.5,
                            fontWeight: FontWeight.w700,
                            color: widget.darkMode ? HeritagePalette.opsText : HeritagePalette.heritageNavy,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),

                // Right Interactive 3D Controls
                Positioned(
                  right: 10,
                  top: 10,
                  child: Column(
                    children: [
                      _ToolBtn(
                        icon: _autoOrbit ? Icons.pause_circle_outline : Icons.rotate_right,
                        tooltip: _autoOrbit ? 'Pause Orbit' : 'Auto Orbit',
                        dark: widget.darkMode,
                        active: _autoOrbit,
                        onTap: () => setState(() => _autoOrbit = !_autoOrbit),
                      ),
                      const SizedBox(height: 6),
                      _ToolBtn(
                        icon: Icons.wb_sunny_outlined,
                        tooltip: 'Solar Alignment Ray',
                        dark: widget.darkMode,
                        active: _solarBeam,
                        onTap: () => setState(() => _solarBeam = !_solarBeam),
                      ),
                      const SizedBox(height: 6),
                      _ToolBtn(
                        icon: Icons.layers_outlined,
                        tooltip: 'Structural Wireframe',
                        dark: widget.darkMode,
                        active: _xrayMode,
                        onTap: () => setState(() => _xrayMode = !_xrayMode),
                      ),
                      const SizedBox(height: 6),
                      _ToolBtn(
                        icon: Icons.zoom_in,
                        tooltip: 'Zoom In',
                        dark: widget.darkMode,
                        onTap: () => setState(() => _zoom = (_zoom + 0.14).clamp(0.7, 1.6)),
                      ),
                      const SizedBox(height: 6),
                      _ToolBtn(
                        icon: Icons.zoom_out,
                        tooltip: 'Zoom Out',
                        dark: widget.darkMode,
                        onTap: () => setState(() => _zoom = (_zoom - 0.14).clamp(0.7, 1.6)),
                      ),
                    ],
                  ),
                ),

                // Bottom Camera Preset Bar
                Positioned(
                  left: 12,
                  bottom: 10,
                  child: Row(
                    children: [
                      _PresetPill(
                        label: 'Isometric',
                        dark: widget.darkMode,
                        onTap: () => setState(() {
                          _autoOrbit = false;
                          _yaw = -0.58;
                          _pitch = 0.46;
                          _zoom = 1.05;
                        }),
                      ),
                      const SizedBox(width: 6),
                      _PresetPill(
                        label: 'Top Plan',
                        dark: widget.darkMode,
                        onTap: () => setState(() {
                          _autoOrbit = false;
                          _yaw = 0;
                          _pitch = 1.12;
                          _zoom = 1.1;
                        }),
                      ),
                      const SizedBox(width: 6),
                      _PresetPill(
                        label: 'Sanctum View',
                        dark: widget.darkMode,
                        onTap: () => setState(() {
                          _autoOrbit = false;
                          _yaw = 1.15;
                          _pitch = 0.34;
                          _zoom = 1.25;
                        }),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),

          // Live Selected Zone Readout Bar
          if (active != null)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              decoration: BoxDecoration(
                color: widget.darkMode ? HeritagePalette.opsSurface : Colors.white.withValues(alpha: 0.92),
                border: Border(
                  top: BorderSide(color: widget.darkMode ? HeritagePalette.opsBorder : HeritagePalette.stoneBorder),
                ),
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          active.name,
                          style: TextStyle(
                            fontWeight: FontWeight.w700,
                            fontSize: 13,
                            color: widget.darkMode ? HeritagePalette.opsText : HeritagePalette.heritageNavy,
                          ),
                        ),
                        Text(
                          '${active.ancientScience['title'] ?? 'Chola Masonry'} · ${active.occupancy}/${active.capacity} inside',
                          style: TextStyle(
                            fontSize: 11,
                            color: widget.darkMode ? HeritagePalette.opsMuted : HeritagePalette.stoneGrey,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(
                      color: (active.stressScore >= 80 ? HeritagePalette.crimson : HeritagePalette.gmapGreen).withValues(alpha: 0.14),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Text(
                      active.recoveryLocked ? 'LOCKED ${active.stressScore}%' : '${active.stressScore}% Stress',
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: active.stressScore >= 80 ? HeritagePalette.crimson : HeritagePalette.gmapGreen,
                      ),
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _ToolBtn extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final bool dark;
  final bool active;
  final VoidCallback onTap;

  const _ToolBtn({
    required this.icon,
    required this.tooltip,
    required this.dark,
    this.active = false,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: Material(
        color: active
            ? (dark ? HeritagePalette.opsAccent : HeritagePalette.heritageNavy)
            : (dark ? HeritagePalette.opsSurface : Colors.white).withValues(alpha: 0.92),
        shape: const CircleBorder(),
        elevation: 1.5,
        child: InkWell(
          customBorder: const CircleBorder(),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(6.5),
            child: Icon(
              icon,
              size: 16,
              color: active ? Colors.white : (dark ? HeritagePalette.opsText : HeritagePalette.heritageNavy),
            ),
          ),
        ),
      ),
    );
  }
}

class _PresetPill extends StatelessWidget {
  final String label;
  final bool dark;
  final VoidCallback onTap;
  const _PresetPill({required this.label, required this.dark, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
        decoration: BoxDecoration(
          color: (dark ? HeritagePalette.opsSurface : Colors.white).withValues(alpha: 0.9),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: dark ? HeritagePalette.opsBorder : HeritagePalette.stoneBorder),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 10.5,
            fontWeight: FontWeight.w600,
            color: dark ? HeritagePalette.opsText : HeritagePalette.heritageNavy,
          ),
        ),
      ),
    );
  }
}

class _Vec3 {
  final double x, y, z;
  const _Vec3(this.x, this.y, this.z);
}

class _FacePoly {
  final List<Offset> pts;
  final double depth;
  final Color fill;
  final Color stroke;
  const _FacePoly({required this.pts, required this.depth, required this.fill, required this.stroke});
}

class _ZoneScreenHit {
  final String zoneId;
  final double dx;
  final double dy;
  const _ZoneScreenHit(this.zoneId, this.dx, this.dy);
}

class _Monument3DPainter extends CustomPainter {
  final List<ZoneModel> zones;
  final String? selectedZoneId;
  final double yaw;
  final double pitch;
  final double zoom;
  final double pulsePhase;
  final bool xrayMode;
  final bool solarBeam;
  final bool darkMode;
  final ValueChanged<List<_ZoneScreenHit>> onHitsComputed;

  _Monument3DPainter({
    required this.zones,
    required this.selectedZoneId,
    required this.yaw,
    required this.pitch,
    required this.zoom,
    required this.pulsePhase,
    required this.xrayMode,
    required this.solarBeam,
    required this.darkMode,
    required this.onHitsComputed,
  });

  ({Offset screen, double depth}) _project(_Vec3 v, Size size) {
    final cy = math.cos(yaw);
    final sy = math.sin(yaw);
    final cp = math.cos(pitch);
    final sp = math.sin(pitch);

    // Yaw around vertical Y axis
    final rx = v.x * cy - v.z * sy;
    final rz1 = v.x * sy + v.z * cy;
    // Pitch around horizontal X axis
    final ry = v.y * cp - rz1 * sp;
    final rz = v.y * sp + rz1 * cp;

    const camDist = 6.2;
    final factor = (math.min(size.width, size.height) * 0.42 * zoom) / (camDist - rz);
    final sx = size.width * 0.5 + rx * factor;
    final syScreen = size.height * 0.56 - ry * factor;
    return (screen: Offset(sx, syScreen), depth: rz);
  }

  void _addBox(
    List<_FacePoly> faces,
    Size size, {
    required double cx,
    required double cy,
    required double cz,
    required double w,
    required double h,
    required double d,
    required Color baseColor,
  }) {
    final hw = w / 2;
    final hd = d / 2;
    final verts = [
      _Vec3(cx - hw, cy, cz - hd),
      _Vec3(cx + hw, cy, cz - hd),
      _Vec3(cx + hw, cy, cz + hd),
      _Vec3(cx - hw, cy, cz + hd),
      _Vec3(cx - hw, cy + h, cz - hd),
      _Vec3(cx + hw, cy + h, cz - hd),
      _Vec3(cx + hw, cy + h, cz + hd),
      _Vec3(cx - hw, cy + h, cz + hd),
    ];
    final proj = verts.map((v) => _project(v, size)).toList();

    final quads = [
      ([4, 5, 6, 7], 1.12), // Top
      ([0, 1, 5, 4], 0.86), // Front
      ([1, 2, 6, 5], 0.74), // Right
      ([2, 3, 7, 6], 0.82), // Back
      ([3, 0, 4, 7], 0.94), // Left
    ];

    for (final (idx, shade) in quads) {
      final pts = idx.map((i) => proj[i].screen).toList();
      final avgDepth = idx.fold<double>(0, (s, i) => s + proj[i].depth) / 4.0;
      final r = (baseColor.r * 255 * shade).clamp(0, 255).round();
      final g = (baseColor.g * 255 * shade).clamp(0, 255).round();
      final b = (baseColor.b * 255 * shade).clamp(0, 255).round();
      final fillColor = xrayMode
          ? Color.fromARGB(55, r, g, b)
          : Color.fromARGB(255, r, g, b);
      final strokeColor = xrayMode
          ? (darkMode ? HeritagePalette.opsAccent : HeritagePalette.heritageNavy).withValues(alpha: 0.7)
          : Colors.black.withValues(alpha: 0.14);
      faces.add(_FacePoly(pts: pts, depth: avgDepth, fill: fillColor, stroke: strokeColor));
    }
  }

  @override
  void paint(Canvas canvas, Size size) {
    final faces = <_FacePoly>[];

    // 1. Stone Courtyard Base Slab & Perimeter Prakaram Enclosure
    _addBox(
      faces,
      size,
      cx: 0,
      cy: -0.18,
      cz: 0,
      w: 3.6,
      h: 0.18,
      d: 2.8,
      baseColor: darkMode ? const Color(0xFF313946) : const Color(0xFFD6C2A3),
    );

    // Recessed Stepwell Cistern Pool (South West courtyard)
    _addBox(
      faces,
      size,
      cx: -0.2,
      cy: -0.01,
      cz: 0.88,
      w: 1.0,
      h: 0.04,
      d: 0.65,
      baseColor: const Color(0xFF2B939D),
    );

    // 2. Stepped Brihadisvara Vimana Tower (4 tiered granite courses)
    final stoneColor = darkMode ? const Color(0xFF8C7154) : const Color(0xFFC29B6D);
    final domeColor = darkMode ? const Color(0xFFC8A055) : const Color(0xFFD9AE5F);
    _addBox(faces, size, cx: 0.85, cy: 0, cz: -0.1, w: 0.95, h: 0.35, d: 0.95, baseColor: stoneColor);
    _addBox(faces, size, cx: 0.85, cy: 0.35, cz: -0.1, w: 0.74, h: 0.32, d: 0.74, baseColor: stoneColor);
    _addBox(faces, size, cx: 0.85, cy: 0.67, cz: -0.1, w: 0.52, h: 0.28, d: 0.52, baseColor: stoneColor);
    _addBox(faces, size, cx: 0.85, cy: 0.95, cz: -0.1, w: 0.32, h: 0.24, d: 0.32, baseColor: domeColor);
    _addBox(faces, size, cx: 0.85, cy: 1.19, cz: -0.1, w: 0.14, h: 0.20, d: 0.14, baseColor: const Color(0xFFE7BA52));

    // 3. Fresco Gallery Hall (South-East sheltered hall)
    _addBox(
      faces,
      size,
      cx: 0.72,
      cy: 0,
      cz: 0.75,
      w: 0.88,
      h: 0.28,
      d: 0.54,
      baseColor: darkMode ? const Color(0xFF705D50) : const Color(0xFFBA8C6F),
    );

    // 4. Central Nandi Pavilion Plinth
    _addBox(
      faces,
      size,
      cx: -0.15,
      cy: 0,
      cz: -0.05,
      w: 0.55,
      h: 0.24,
      d: 0.48,
      baseColor: darkMode ? const Color(0xFF6B7280) : const Color(0xFFA79C8C),
    );

    // 5. East / West Main Gopuram Entrance Tower
    _addBox(faces, size, cx: -1.32, cy: 0, cz: -0.05, w: 0.45, h: 0.42, d: 0.68, baseColor: stoneColor);
    _addBox(faces, size, cx: -1.32, cy: 0.42, cz: -0.05, w: 0.32, h: 0.28, d: 0.48, baseColor: domeColor);

    // Sort back-to-front by Z depth (painter's algorithm)
    faces.sort((a, b) => a.depth.compareTo(b.depth));
    for (final f in faces) {
      final path = Path()..addPolygon(f.pts, true);
      canvas.drawPath(path, Paint()..color = f.fill);
      canvas.drawPath(
        path,
        Paint()
          ..color = f.stroke
          ..style = PaintingStyle.stroke
          ..strokeWidth = xrayMode ? 1.1 : 0.7,
      );
    }

    // 6. Axial Solar Alignment Ray (illuminates inner sanctum)
    if (solarBeam) {
      final s1 = _project(const _Vec3(-1.32, 0.58, -0.05), size).screen;
      final s2 = _project(const _Vec3(0.85, 0.22, -0.1), size).screen;
      final rayAlpha = 0.22 + 0.18 * math.sin(pulsePhase * math.pi * 2);
      canvas.drawLine(
        s1,
        s2,
        Paint()
          ..color = const Color(0xFFF59E0B).withValues(alpha: rayAlpha)
          ..strokeWidth = 6
          ..strokeCap = StrokeCap.round,
      );
      canvas.drawLine(
        s1,
        s2,
        Paint()
          ..color = const Color(0xFFFEF08A).withValues(alpha: 0.75)
          ..strokeWidth = 1.6,
      );
    }

    // 7. Interactive 3D Floating Micro-Zone Telemetry Beacons
    final hits = <_ZoneScreenHit>[];
    final zoneCoords = <String, _Vec3>{
      'main-gopuram': const _Vec3(-1.32, 0.78, -0.05),
      'nandi-courtyard': const _Vec3(-0.15, 0.34, -0.05),
      'inner-sanctum': const _Vec3(0.85, 1.44, -0.1),
      'fresco-hall': const _Vec3(0.72, 0.36, 0.75),
      'stepwell-pavilion': const _Vec3(-0.2, 0.18, 0.88),
    };

    for (final z in zones) {
      final vec = zoneCoords[z.id] ?? _Vec3((z.coordX - 50) * 0.03, 0.25, (z.coordY - 50) * 0.025);
      final base = _project(_Vec3(vec.x, 0.02, vec.z), size).screen;
      final tip = _project(vec, size).screen;
      final sel = z.id == selectedZoneId;
      final col = z.recoveryLocked || z.stressScore >= z.criticalThreshold
          ? HeritagePalette.crimson
          : z.stressScore >= 60
              ? HeritagePalette.gmapAmber
              : HeritagePalette.gmapGreen;

      // Stem line from 3D structure to beacon orb
      canvas.drawLine(
        base,
        tip,
        Paint()
          ..color = col.withValues(alpha: sel ? 0.9 : 0.45)
          ..strokeWidth = sel ? 2.2 : 1.3,
      );

      if (sel) {
        final r = 10 + 7 * pulsePhase;
        canvas.drawCircle(
          tip,
          r,
          Paint()
            ..color = col.withValues(alpha: (1 - pulsePhase) * 0.45)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 2.0,
        );
      }

      canvas.drawCircle(tip, sel ? 10 : 7.5, Paint()..color = Colors.white);
      canvas.drawCircle(tip, sel ? 7.5 : 5.5, Paint()..color = col);

      final tp = TextPainter(
        text: TextSpan(
          text: '${z.stressScore}%',
          style: TextStyle(
            fontSize: sel ? 10 : 8.5,
            fontWeight: FontWeight.w800,
            color: darkMode ? Colors.white : HeritagePalette.heritageNavy,
          ),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      tp.paint(canvas, Offset(tip.dx - tp.width / 2, tip.dy - (sel ? 24 : 20)));

      hits.add(_ZoneScreenHit(z.id, tip.dx, tip.dy));
    }

    onHitsComputed(hits);
  }

  @override
  bool shouldRepaint(covariant _Monument3DPainter oldDelegate) => true;
}
