import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../core/theme/app_theme.dart';
import '../services/app_state.dart';

/// Secondary 2FA Clearance Gate before executing critical conservation locks,
/// gate diversions, threshold changes, or user role changes.
Future<bool> ensureAdminStepUpClearance(BuildContext context) async {
  final app = context.read<AppState>();
  if (app.adminStepUpVerified) return true;

  final pinCtrl = TextEditingController();
  final otpCtrl = TextEditingController();
  String? challengeHint;
  String? err;
  bool busy = false;

  final verified = await showDialog<bool>(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setStateDialog) => AlertDialog(
        backgroundColor: HeritagePalette.opsSurface,
        title: const Row(
          children: [
            Icon(Icons.verified_user, color: HeritagePalette.opsAccent),
            SizedBox(width: 8),
            Expanded(
              child: Text(
                'Officer Security Clearance',
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: HeritagePalette.opsText),
              ),
            ),
          ],
        ),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'Critical conservation locks, gate diversions, and role modifications require 2nd-factor Authority verification.',
                style: TextStyle(fontSize: 12.5, color: HeritagePalette.opsMuted, height: 1.4),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: pinCtrl,
                obscureText: true,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(
                  labelText: 'Officer Security PIN',
                  hintText: 'Enter your 4-digit clearance PIN',
                ),
              ),
              const SizedBox(height: 10),
              OutlinedButton.icon(
                onPressed: busy
                    ? null
                    : () async {
                        setStateDialog(() {
                          busy = true;
                          err = null;
                        });
                        try {
                          final res = await app.api.requestAdminChallenge();
                          setStateDialog(() {
                            challengeHint = res['demoOtpCode'] != null
                                ? 'OTP issued (Demo code: ${res['demoOtpCode']})'
                                : 'OTP challenge sent to registered officer device.';
                          });
                        } catch (e) {
                          setStateDialog(() => err = e.toString());
                        } finally {
                          setStateDialog(() => busy = false);
                        }
                      },
                icon: const Icon(Icons.sms_outlined, size: 16),
                label: const Text('Or Request 6-Digit Step-Up OTP'),
              ),
              if (challengeHint != null) ...[
                const SizedBox(height: 8),
                Text(challengeHint!, style: const TextStyle(fontSize: 11.5, color: HeritagePalette.opsGreen)),
                const SizedBox(height: 6),
                TextField(
                  controller: otpCtrl,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: '6-Digit Challenge OTP'),
                ),
              ],
              if (err != null) ...[
                const SizedBox(height: 8),
                Text(err!, style: const TextStyle(fontSize: 11.5, color: HeritagePalette.crimson)),
              ],
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: HeritagePalette.opsAccent),
            onPressed: busy
                ? null
                : () async {
                    setStateDialog(() {
                      busy = true;
                      err = null;
                    });
                    try {
                      await app.verifyAdminClearance(
                        otpCode: otpCtrl.text.trim(),
                        securityPin: pinCtrl.text.trim(),
                      );
                      if (ctx.mounted) Navigator.pop(ctx, true);
                    } catch (e) {
                      setStateDialog(() => err = e.toString());
                    } finally {
                      setStateDialog(() => busy = false);
                    }
                  },
            child: Text(busy ? 'Verifying...' : 'Authorize Clearance'),
          ),
        ],
      ),
    ),
  );

  pinCtrl.dispose();
  otpCtrl.dispose();
  return verified == true;
}
