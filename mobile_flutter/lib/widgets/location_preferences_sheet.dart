import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../core/theme/app_theme.dart';
import '../models/models.dart';
import '../services/app_state.dart';

/// Lets visitors adjust nearby place types, travel mode, distance, and comfort preferences
/// with responsive layout (no horizontal overflow on compact screens) and simple wording.
Future<void> showLocationPreferencesSheet(BuildContext context) async {
  final app = context.read<AppState>();
  final current = app.locationPrefs;
  final selectedCats = Set<String>.from(current.categories);
  var travelMode = current.travelMode;
  var budgetTier = current.budgetTier;
  var pace = current.pace;
  var radiusKm = current.radiusKm;
  var availableMinutes = current.availableMinutes;
  var groupType = current.groupType;
  final questionCtrl = TextEditingController();
  var saving = false;

  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: HeritagePalette.ytSurface,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setModalState) {
        final narrow = MediaQuery.of(ctx).size.width < 390;

        final budgetDropdown = DropdownButtonFormField<String>(
          isExpanded: true,
          initialValue: budgetTier,
          decoration: InputDecoration(labelText: app.tr('price_level'), isDense: true),
          items: [
            DropdownMenuItem(
              value: 'budget',
              child: Text(app.tr('budget_low'), maxLines: 1, overflow: TextOverflow.ellipsis),
            ),
            DropdownMenuItem(
              value: 'moderate',
              child: Text(app.tr('budget_mid'), maxLines: 1, overflow: TextOverflow.ellipsis),
            ),
            DropdownMenuItem(
              value: 'premium',
              child: Text(app.tr('budget_high'), maxLines: 1, overflow: TextOverflow.ellipsis),
            ),
          ],
          onChanged: (v) => setModalState(() => budgetTier = v ?? 'moderate'),
        );

        final groupDropdown = DropdownButtonFormField<String>(
          isExpanded: true,
          initialValue: groupType,
          decoration: InputDecoration(labelText: app.tr('who_going'), isDense: true),
          items: [
            DropdownMenuItem(
              value: 'solo',
              child: Text(app.tr('solo'), maxLines: 1, overflow: TextOverflow.ellipsis),
            ),
            DropdownMenuItem(
              value: 'family',
              child: Text(app.tr('family'), maxLines: 1, overflow: TextOverflow.ellipsis),
            ),
            DropdownMenuItem(
              value: 'senior',
              child: Text(app.tr('senior'), maxLines: 1, overflow: TextOverflow.ellipsis),
            ),
          ],
          onChanged: (v) => setModalState(() => groupType = v ?? 'solo'),
        );

        return Padding(
          padding: EdgeInsets.fromLTRB(20, 18, 20, MediaQuery.of(ctx).viewInsets.bottom + 20),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    CircleAvatar(
                      radius: 18,
                      backgroundColor: HeritagePalette.ytPurpleDeep.withValues(alpha: 0.16),
                      child: const Icon(Icons.tune, size: 19, color: HeritagePalette.ytPurpleDeep),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            app.tr('prefs_title'),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: HeritagePalette.ytText),
                          ),
                          Text(
                            app.phoneLocationLabel,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 11.5, color: HeritagePalette.ytPurple, fontWeight: FontWeight.w600),
                          ),
                        ],
                      ),
                    ),
                    IconButton(onPressed: () => Navigator.pop(ctx), icon: const Icon(Icons.close, color: HeritagePalette.ytMuted)),
                  ],
                ),
                const SizedBox(height: 12),
                Text(app.tr('show_what'), style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: HeritagePalette.ytText)),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  children: [
                    ('tourist', app.tr('cat_visiting'), Icons.temple_hindu_outlined),
                    ('hotel', app.tr('cat_stays'), Icons.hotel_outlined),
                    ('shop', app.tr('cat_shops'), Icons.shopping_bag_outlined),
                    ('food', app.tr('cat_food'), Icons.restaurant_outlined),
                  ].map((c) {
                    final active = selectedCats.contains(c.$1);
                    return FilterChip(
                      avatar: Icon(c.$3, size: 15, color: active ? Colors.white : HeritagePalette.ytPurpleDeep),
                      label: Text(c.$2, style: const TextStyle(fontSize: 12)),
                      selected: active,
                      selectedColor: HeritagePalette.ytPurpleDeep,
                      checkmarkColor: Colors.white,
                      labelStyle: TextStyle(color: active ? Colors.white : HeritagePalette.ytText, fontWeight: FontWeight.w600),
                      onSelected: (v) {
                        setModalState(() {
                          if (v) {
                            selectedCats.add(c.$1);
                          } else if (selectedCats.length > 1) {
                            selectedCats.remove(c.$1);
                          }
                        });
                      },
                    );
                  }).toList(),
                ),
                const SizedBox(height: 12),
                Text(app.tr('travel_how'), style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: HeritagePalette.ytText)),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  children: [
                    ('walk', app.tr('walk'), Icons.directions_walk),
                    ('auto', app.tr('auto'), Icons.electric_rickshaw),
                    ('car', app.tr('car'), Icons.directions_car),
                  ].map((m) {
                    final sel = travelMode == m.$1;
                    return ChoiceChip(
                      avatar: Icon(m.$3, size: 15, color: sel ? Colors.white : HeritagePalette.ytPurpleDeep),
                      label: Text(m.$2, style: const TextStyle(fontSize: 12)),
                      selected: sel,
                      selectedColor: HeritagePalette.ytPurpleDeep,
                      labelStyle: TextStyle(color: sel ? Colors.white : HeritagePalette.ytText, fontWeight: FontWeight.w600),
                      onSelected: (_) => setModalState(() => travelMode = m.$1),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 12),
                Text(app.tr('distance_km'), style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: HeritagePalette.ytText)),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [2.0, 5.0, 10.0, 20.0].map((km) {
                    final sel = radiusKm == km;
                    return ChoiceChip(
                      label: Text('${km.round()} km', style: const TextStyle(fontSize: 11.5)),
                      selected: sel,
                      onSelected: (_) => setModalState(() => radiusKm = km),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [60, 120, 180, 300, 480].map((mins) {
                    final sel = availableMinutes == mins;
                    return ChoiceChip(
                      label: Text('${mins ~/ 60}h', style: const TextStyle(fontSize: 11.5)),
                      selected: sel,
                      onSelected: (_) => setModalState(() => availableMinutes = mins),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 12),
                if (narrow) ...[
                  budgetDropdown,
                  const SizedBox(height: 10),
                  groupDropdown,
                ] else
                  Row(
                    children: [
                      Expanded(child: budgetDropdown),
                      const SizedBox(width: 8),
                      Expanded(child: groupDropdown),
                    ],
                  ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  isExpanded: true,
                  initialValue: pace,
                  decoration: const InputDecoration(labelText: 'Trip Speed', isDense: true),
                  items: const [
                    DropdownMenuItem(value: 'relaxed', child: Text('Slow & Relaxed', maxLines: 1, overflow: TextOverflow.ellipsis)),
                    DropdownMenuItem(value: 'balanced', child: Text('Normal Pace', maxLines: 1, overflow: TextOverflow.ellipsis)),
                    DropdownMenuItem(value: 'packed', child: Text('See More Places', maxLines: 1, overflow: TextOverflow.ellipsis)),
                  ],
                  onChanged: (v) => setModalState(() => pace = v ?? 'balanced'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: questionCtrl,
                  decoration: InputDecoration(
                    labelText: app.tr('ai_chatbot'),
                    hintText: app.tr('ask_hint'),
                  ),
                ),
                const SizedBox(height: 14),
                FilledButton.icon(
                  style: FilledButton.styleFrom(
                    backgroundColor: HeritagePalette.gmapBlue,
                    padding: const EdgeInsets.symmetric(vertical: 13),
                  ),
                  onPressed: saving
                      ? null
                      : () async {
                          setModalState(() => saving = true);
                          try {
                            await app.updateLocationPreferences(
                              LocationPreferences(
                                categories: selectedCats.toList(),
                                travelMode: travelMode,
                                budgetTier: budgetTier,
                                pace: pace,
                                radiusKm: radiusKm,
                                availableMinutes: availableMinutes,
                                groupType: groupType,
                              ),
                            );
                            if (questionCtrl.text.trim().isNotEmpty) {
                              await app.runAiOnMap(userQuestion: questionCtrl.text.trim());
                            }
                            if (ctx.mounted) Navigator.pop(ctx);
                          } finally {
                            if (ctx.mounted) setModalState(() => saving = false);
                          }
                        },
                  icon: saving
                      ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                      : const Icon(Icons.check_circle_outline, size: 18),
                  label: Text(saving ? '...' : app.tr('apply_save')),
                ),
              ],
            ),
          ),
        );
      },
    ),
  );
  questionCtrl.dispose();
}
