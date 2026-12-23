import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../core/theme/app_theme.dart';
import '../core/utils/ui_feedback.dart';
import '../services/app_state.dart';

Future<void> showAssignActivitySheet(BuildContext context, {bool authorityMode = false}) async {
  final app = context.read<AppState>();
  final titleCtrl = TextEditingController();
  final locationCtrl = TextEditingController();
  final assignToCtrl = TextEditingController(text: authorityMode ? 'Floor Steward Team A' : '');
  final notesCtrl = TextEditingController();
  var category = authorityMode ? 'patrol' : 'dining';
  var durationMin = 30;
  var preferredPeriod = 'mid_break';
  var selectedZoneId = app.zones.isNotEmpty ? app.zones.first.id : '';
  var saving = false;

  final presets = authorityMode
      ? [
          (label: 'Steward Dispersal Patrol', cat: 'patrol', dur: 25),
          (label: 'Stepwell Humidity & Ventilation Check', cat: 'maintenance', dur: 20),
          (label: 'Photography Queue Clearing', cat: 'crowd', dur: 15),
          (label: 'Signage / Plaque Inspection', cat: 'maintenance', dur: 30),
        ]
      : [
          (label: 'Nearby Visiting Place Tour', cat: 'tourist', dur: 55),
          (label: 'Hotel Check-in / Freshen Up', cat: 'hotel', dur: 45),
          (label: 'Local Shops & Craft Market', cat: 'shop', dur: 35),
          (label: 'Lunch / Regional Dining', cat: 'dining', dur: 40),
          (label: 'Hydration & Rest Break', cat: 'rest', dur: 20),
        ];

  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: authorityMode ? HeritagePalette.opsSurface : HeritagePalette.ytSurface,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setModalState) => Padding(
        padding: EdgeInsets.fromLTRB(20, 18, 20, MediaQuery.of(ctx).viewInsets.bottom + 20),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Text(
                      authorityMode ? 'Assign Field Activity / Crew Task' : 'Assign Activity to On-the-Spot Plan',
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: AppTheme.serifTitle(ctx, size: 18, color: authorityMode ? HeritagePalette.opsText : HeritagePalette.ytText),
                    ),
                  ),
                  IconButton(onPressed: () => Navigator.pop(ctx), icon: const Icon(Icons.close, color: HeritagePalette.ytMuted)),
                ],
              ),
              const Text(
                'Quick presets or type your own activity — our decision engine slots it around live crowd & heat windows:',
                style: TextStyle(fontSize: 12, color: HeritagePalette.stoneGrey),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: presets.map((p) {
                  return ActionChip(
                    label: Text('${p.label} (${p.dur}m)', style: const TextStyle(fontSize: 11.5)),
                    onPressed: () => setModalState(() {
                      titleCtrl.text = p.label;
                      category = p.cat;
                      durationMin = p.dur;
                    }),
                  );
                }).toList(),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: titleCtrl,
                decoration: const InputDecoration(labelText: 'Activity Title', hintText: 'e.g., Lunch near West Gate, Cab return, Artisan stop'),
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<int>(
                      isExpanded: true,
                      initialValue: durationMin,
                      decoration: const InputDecoration(labelText: 'Time'),
                      items: const [
                        DropdownMenuItem(value: 15, child: Text('15 mins', maxLines: 1, overflow: TextOverflow.ellipsis)),
                        DropdownMenuItem(value: 20, child: Text('20 mins', maxLines: 1, overflow: TextOverflow.ellipsis)),
                        DropdownMenuItem(value: 25, child: Text('25 mins', maxLines: 1, overflow: TextOverflow.ellipsis)),
                        DropdownMenuItem(value: 30, child: Text('30 mins', maxLines: 1, overflow: TextOverflow.ellipsis)),
                        DropdownMenuItem(value: 40, child: Text('40 mins', maxLines: 1, overflow: TextOverflow.ellipsis)),
                        DropdownMenuItem(value: 45, child: Text('45 mins', maxLines: 1, overflow: TextOverflow.ellipsis)),
                        DropdownMenuItem(value: 60, child: Text('1 hour', maxLines: 1, overflow: TextOverflow.ellipsis)),
                        DropdownMenuItem(value: 90, child: Text('1.5 hours', maxLines: 1, overflow: TextOverflow.ellipsis)),
                      ],
                      onChanged: (v) => setModalState(() => durationMin = v ?? 30),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      isExpanded: true,
                      initialValue: preferredPeriod,
                      decoration: const InputDecoration(labelText: 'When'),
                      items: const [
                        DropdownMenuItem(value: 'before_visit', child: Text('Before Visit', maxLines: 1, overflow: TextOverflow.ellipsis)),
                        DropdownMenuItem(value: 'mid_break', child: Text('Break Time', maxLines: 1, overflow: TextOverflow.ellipsis)),
                        DropdownMenuItem(value: 'after_visit', child: Text('After Visit', maxLines: 1, overflow: TextOverflow.ellipsis)),
                      ],
                      onChanged: (v) => setModalState(() => preferredPeriod = v ?? 'mid_break'),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              if (authorityMode && app.zones.isNotEmpty) ...[
                DropdownButtonFormField<String>(
                  isExpanded: true,
                  initialValue: selectedZoneId,
                  decoration: const InputDecoration(labelText: 'Area / Zone'),
                  items: app.zones
                      .map((z) => DropdownMenuItem(value: z.id, child: Text(z.name, maxLines: 1, overflow: TextOverflow.ellipsis)))
                      .toList(),
                  onChanged: (v) => setModalState(() => selectedZoneId = v ?? selectedZoneId),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: assignToCtrl,
                  decoration: const InputDecoration(labelText: 'Staff / Team Name'),
                ),
                const SizedBox(height: 10),
              ] else ...[
                TextField(
                  controller: locationCtrl,
                  decoration: const InputDecoration(labelText: 'Place Name (optional)', hintText: 'e.g., West Gate, Tea Shop'),
                ),
                const SizedBox(height: 10),
              ],
              TextField(
                controller: notesCtrl,
                decoration: const InputDecoration(labelText: 'Notes (optional)', hintText: 'Gate number or short reminder'),
              ),
              const SizedBox(height: 14),
              FilledButton.icon(
                style: FilledButton.styleFrom(
                  backgroundColor: authorityMode ? HeritagePalette.opsAccent : HeritagePalette.tealSafety,
                  padding: const EdgeInsets.symmetric(vertical: 13),
                ),
                onPressed: saving
                    ? null
                    : () async {
                        if (titleCtrl.text.trim().length < 2) return;
                        setModalState(() => saving = true);
                        try {
                          await app.addActivity(
                            title: titleCtrl.text,
                            category: category,
                            durationMin: durationMin,
                            preferredPeriod: preferredPeriod,
                            locationName: locationCtrl.text,
                            zoneId: authorityMode ? selectedZoneId : null,
                            assignedTo: authorityMode ? assignToCtrl.text : null,
                            notes: notesCtrl.text,
                          );
                          if (ctx.mounted) Navigator.pop(ctx);
                          if (context.mounted) {
                            UiFeedback.showSnack(context, 'Added to your plan!', key: 'act_added');
                          }
                        } finally {
                          if (ctx.mounted) setModalState(() => saving = false);
                        }
                      },
                icon: const Icon(Icons.add_task, size: 18),
                label: Text(saving ? 'Saving...' : 'Add to Plan'),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

Future<void> showPhoneLocationAndTimeSheet(
  BuildContext context, {
  VoidCallback? onEnableMapPickMode,
}) async {
  final app = context.read<AppState>();
  final searchCtrl = TextEditingController();
  final customLatCtrl = TextEditingController(text: app.phoneLat != null ? app.phoneLat!.toStringAsFixed(5) : '');
  final customLngCtrl = TextEditingController(text: app.phoneLng != null ? app.phoneLng!.toStringAsFixed(5) : '');
  final customLabelCtrl = TextEditingController(text: app.phoneLocationLabel);
  String? gpsFeedback;
  var gpsBusy = false;
  var searchBusy = false;
  var searchHits = <dynamic>[];

  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: HeritagePalette.ytSurface,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setModalState) => Padding(
        padding: EdgeInsets.fromLTRB(20, 18, 20, MediaQuery.of(ctx).viewInsets.bottom + 20),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text('My Phone Location & Time', style: AppTheme.serifTitle(ctx, size: 19)),
                  IconButton(onPressed: () => Navigator.pop(ctx), icon: const Icon(Icons.close)),
                ],
              ),
              Row(
                children: [
                  Expanded(
                    child: FilledButton.icon(
                      style: FilledButton.styleFrom(backgroundColor: HeritagePalette.gmapBlue, padding: const EdgeInsets.symmetric(vertical: 11)),
                      onPressed: gpsBusy
                          ? null
                          : () async {
                              setModalState(() {
                                gpsBusy = true;
                                gpsFeedback = 'Reading phone GPS sensor...';
                              });
                              final res = await app.detectRealPhoneLocation();
                              setModalState(() {
                                gpsBusy = false;
                                gpsFeedback = res.message;
                                if (res.ok && app.phoneLat != null && app.phoneLng != null) {
                                  customLatCtrl.text = app.phoneLat!.toStringAsFixed(5);
                                  customLngCtrl.text = app.phoneLng!.toStringAsFixed(5);
                                  customLabelCtrl.text = app.phoneLocationLabel;
                                }
                              });
                            },
                      icon: gpsBusy
                          ? const SizedBox(width: 15, height: 15, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                          : const Icon(Icons.my_location, size: 17),
                      label: const Text('Use Live Phone GPS'),
                    ),
                  ),
                  if (onEnableMapPickMode != null) ...[
                    const SizedBox(width: 8),
                    OutlinedButton.icon(
                      onPressed: () {
                        Navigator.pop(ctx);
                        onEnableMapPickMode();
                      },
                      icon: const Icon(Icons.touch_app, size: 17),
                      label: const Text('Tap Map'),
                    ),
                  ],
                ],
              ),
              if (gpsFeedback != null) ...[
                const SizedBox(height: 6),
                Text(gpsFeedback!, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: HeritagePalette.ytLavender)),
              ],
              const SizedBox(height: 12),
              const Text('Search Any Real City, Street or Landmark:', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
              const SizedBox(height: 6),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: searchCtrl,
                      decoration: const InputDecoration(
                        hintText: 'e.g., Anna Nagar Chennai, MG Road...',
                        isDense: true,
                        prefixIcon: Icon(Icons.search, size: 18),
                      ),
                      onSubmitted: (_) async {
                        setModalState(() => searchBusy = true);
                        searchHits = await app.searchRealLocations(searchCtrl.text);
                        if (ctx.mounted) setModalState(() => searchBusy = false);
                      },
                    ),
                  ),
                  const SizedBox(width: 8),
                  FilledButton(
                    style: FilledButton.styleFrom(backgroundColor: HeritagePalette.gmapBlue),
                    onPressed: searchBusy
                        ? null
                        : () async {
                            setModalState(() => searchBusy = true);
                            searchHits = await app.searchRealLocations(searchCtrl.text);
                            if (ctx.mounted) setModalState(() => searchBusy = false);
                          },
                    child: searchBusy
                        ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                        : const Text('Find'),
                  ),
                ],
              ),
              if (searchHits.isNotEmpty) ...[
                const SizedBox(height: 6),
                ...searchHits.take(4).map((p) => ListTile(
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                      leading: const Icon(Icons.place, size: 18, color: HeritagePalette.gmapRed),
                      title: Text(p.name.toString(), style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600)),
                      subtitle: Text(p.address.toString(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11)),
                      onTap: () async {
                        final lbl = p.address.toString().isNotEmpty ? '${p.name}, ${p.address}' : p.name.toString();
                        await app.setChosenPhoneLocation(p.lat as double, p.lng as double, lbl, source: 'search');
                        if (ctx.mounted) Navigator.pop(ctx);
                      },
                    )),
              ],
              const SizedBox(height: 12),
              const Text('Available Time Window & Reference Clock:', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
              const SizedBox(height: 6),
              Wrap(
                spacing: 6,
                children: [30, 60, 120, 240, 480].map((mins) {
                  final sel = app.availableMinutes == mins;
                  return ChoiceChip(
                    label: Text(mins >= 60 ? '${mins ~/ 60}h' : '${mins}m', style: const TextStyle(fontSize: 11.5)),
                    selected: sel,
                    onSelected: (_) async {
                      await app.setDecisionTimeAndWindow(windowMinutes: mins);
                      setModalState(() {});
                    },
                  );
                }).toList(),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () async {
                        final picked = await showTimePicker(
                          context: ctx,
                          initialTime: TimeOfDay(hour: app.effectiveHour, minute: app.effectiveMinute),
                        );
                        if (picked != null) {
                          await app.setDecisionTimeAndWindow(hour: picked.hour, minute: picked.minute);
                          setModalState(() {});
                        }
                      },
                      icon: const Icon(Icons.schedule, size: 16),
                      label: Text(
                        'Time: ${app.effectiveHour.toString().padLeft(2, '0')}:${app.effectiveMinute.toString().padLeft(2, '0')}',
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  TextButton(
                    onPressed: () async {
                      await app.setDecisionTimeAndWindow(useCurrentClock: true);
                      setModalState(() {});
                    },
                    child: const Text('Use Live Clock'),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: customLatCtrl,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true, signed: true),
                      decoration: const InputDecoration(labelText: 'Latitude', isDense: true),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: TextField(
                      controller: customLngCtrl,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true, signed: true),
                      decoration: const InputDecoration(labelText: 'Longitude', isDense: true),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              FilledButton(
                style: FilledButton.styleFrom(backgroundColor: HeritagePalette.ytPurpleDeep),
                onPressed: () async {
                  final lat = double.tryParse(customLatCtrl.text.trim());
                  final lng = double.tryParse(customLngCtrl.text.trim());
                  if (lat != null && lng != null) {
                    await app.setChosenPhoneLocation(lat, lng, customLabelCtrl.text.trim().isEmpty ? 'Custom Location' : customLabelCtrl.text.trim());
                  }
                  if (ctx.mounted) Navigator.pop(ctx);
                },
                child: const Text('Apply Location & Analyze Now', style: TextStyle(color: Colors.white)),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}
