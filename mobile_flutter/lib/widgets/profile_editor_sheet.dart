import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../core/theme/app_theme.dart';
import '../core/utils/ui_feedback.dart';
import '../services/app_state.dart';

Future<void> showProfileEditorSheet(BuildContext context, {bool darkMode = false}) async {
  final app = context.read<AppState>();
  final user = app.currentUser;
  if (user == null) return;

  final nameCtrl = TextEditingController(text: user.name);
  final phoneCtrl = TextEditingController(text: user.phone ?? '');
  final cityCtrl = TextEditingController(text: user.homeCity ?? '');
  final emergencyCtrl = TextEditingController(text: user.emergencyContact ?? '');
  var lang = app.language;
  var publicPassport = user.privacyPublicPassport;
  var accessibility = user.accessibilityNeeds;
  var saving = false;
  String? errorMsg;

  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: darkMode ? HeritagePalette.opsSurface : HeritagePalette.ytSurface,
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
                      'Edit My Profile',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: AppTheme.serifTitle(ctx, size: 20, color: darkMode ? HeritagePalette.opsText : HeritagePalette.ytText),
                    ),
                  ),
                  IconButton(onPressed: () => Navigator.pop(ctx), icon: const Icon(Icons.close, color: HeritagePalette.ytMuted)),
                ],
              ),
              Text(
                '${user.email ?? user.phone ?? 'Local Session'} · ${user.role.toUpperCase()}',
                style: TextStyle(fontSize: 12, color: darkMode ? HeritagePalette.opsMuted : HeritagePalette.stoneGrey),
              ),
              const SizedBox(height: 14),
              TextField(
                controller: nameCtrl,
                decoration: const InputDecoration(labelText: 'Full Name', prefixIcon: Icon(Icons.person_outline, size: 19)),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: phoneCtrl,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(labelText: 'Phone Number', hintText: '+91 98400 11001', prefixIcon: Icon(Icons.phone_outlined, size: 19)),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: cityCtrl,
                decoration: const InputDecoration(labelText: 'Home City / Starting Hub', hintText: 'e.g., Thanjavur, Chennai', prefixIcon: Icon(Icons.location_city_outlined, size: 19)),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: emergencyCtrl,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(labelText: 'Emergency Contact (SOS Backup)', hintText: '+91 98400 22002', prefixIcon: Icon(Icons.health_and_safety_outlined, size: 19)),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                isExpanded: true,
                initialValue: ['none', 'wheelchair', 'senior', 'family'].contains(accessibility) ? accessibility : 'none',
                decoration: const InputDecoration(labelText: 'Walk & Access Need', prefixIcon: Icon(Icons.accessible_forward, size: 19)),
                items: const [
                  DropdownMenuItem(value: 'none', child: Text('Normal Route', maxLines: 1, overflow: TextOverflow.ellipsis)),
                  DropdownMenuItem(value: 'wheelchair', child: Text('Wheelchair / Ramp Only', maxLines: 1, overflow: TextOverflow.ellipsis)),
                  DropdownMenuItem(value: 'senior', child: Text('Easy Walk (Fewer Stairs)', maxLines: 1, overflow: TextOverflow.ellipsis)),
                  DropdownMenuItem(value: 'family', child: Text('Family with Kids', maxLines: 1, overflow: TextOverflow.ellipsis)),
                ],
                onChanged: (v) => setModalState(() => accessibility = v ?? 'none'),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                isExpanded: true,
                initialValue: app.supportedLanguages.any((l) => l.code == lang) ? lang : 'en',
                decoration: InputDecoration(labelText: app.tr('language_settings'), prefixIcon: const Icon(Icons.translate, size: 19)),
                items: app.supportedLanguages
                    .map((l) => DropdownMenuItem(
                          value: l.code,
                          child: Text('${l.nativeName} (${l.name})', maxLines: 1, overflow: TextOverflow.ellipsis),
                        ))
                    .toList(),
                onChanged: (v) => setModalState(() => lang = v ?? lang),
              ),
              if (!user.isAuthority)
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Show Public Visit Card', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                  subtitle: const Text('Show your QR stamps on shared profile', style: TextStyle(fontSize: 11.5)),
                  value: publicPassport,
                  onChanged: (v) => setModalState(() => publicPassport = v),
                ),
              if (errorMsg != null) ...[
                const SizedBox(height: 6),
                Text(errorMsg!, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: HeritagePalette.crimson)),
              ],
              const SizedBox(height: 14),
              FilledButton.icon(
                style: FilledButton.styleFrom(
                  backgroundColor: darkMode ? HeritagePalette.opsAccent : HeritagePalette.ytPurpleDeep,
                  padding: const EdgeInsets.symmetric(vertical: 13),
                ),
                onPressed: saving
                    ? null
                    : () async {
                        setModalState(() {
                          saving = true;
                          errorMsg = null;
                        });
                        try {
                          final msg = await app.updateProfile(
                            name: nameCtrl.text,
                            phone: phoneCtrl.text,
                            preferredLanguage: lang,
                            privacyPublicPassport: publicPassport,
                            emergencyContact: emergencyCtrl.text,
                            homeCity: cityCtrl.text,
                            accessibilityNeeds: accessibility,
                          );
                          if (ctx.mounted) Navigator.pop(ctx);
                          if (context.mounted) {
                            UiFeedback.showSnack(context, msg, key: 'profile_saved');
                          }
                        } catch (e) {
                          setModalState(() {
                            saving = false;
                            errorMsg = e.toString();
                          });
                        }
                      },
                icon: saving
                    ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : const Icon(Icons.check_circle_outline, size: 18),
                label: Text(saving ? 'Saving...' : 'Save Changes'),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}
