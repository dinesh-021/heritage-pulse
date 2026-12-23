import 'package:flutter/material.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../core/constants/api_constants.dart';
import '../../core/theme/app_theme.dart';
import '../../services/app_state.dart';
import '../../widgets/heritage_art.dart';
import 'language_selector_screen.dart';

enum _AuthView { login, register, otp, forgot }
enum _AccessPortal { visitor, authority }

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  _AccessPortal _portal = _AccessPortal.visitor;
  _AuthView _view = _AuthView.login;
  final _nameCtrl = TextEditingController();
  final _idCtrl = TextEditingController();
  final _passCtrl = TextEditingController();
  final _otpCtrl = TextEditingController();
  final _newPassCtrl = TextEditingController();

  bool _busy = false;
  bool _isResetOtp = false;
  static bool _googleInitialized = false;
  String? _statusMsg;
  String? _errorMsg;

  @override
  void dispose() {
    _nameCtrl.dispose();
    _idCtrl.dispose();
    _passCtrl.dispose();
    _otpCtrl.dispose();
    _newPassCtrl.dispose();
    super.dispose();
  }

  Future<void> _handleLogin() async {
    setState(() {
      _busy = true;
      _errorMsg = null;
      _statusMsg = null;
    });
    try {
      await context.read<AppState>().signInWithCredentials(
            _idCtrl.text.trim(),
            _passCtrl.text,
            portal: _portal == _AccessPortal.authority ? 'authority' : 'visitor',
          );
    } catch (e) {
      setState(() => _errorMsg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _handleGoogleSignIn() async {
    final app = context.read<AppState>();
    final portal = _portal == _AccessPortal.authority ? 'authority' : 'visitor';
    setState(() {
      _busy = true;
      _errorMsg = null;
      _statusMsg = null;
    });

    try {
      final clientId = ApiConstants.googleServerClientId.isNotEmpty
          ? ApiConstants.googleServerClientId
          : app.googleClientId;

      if (!_googleInitialized) {
        await GoogleSignIn.instance.initialize(
          serverClientId: (clientId != null && clientId.isNotEmpty) ? clientId : null,
        );
        _googleInitialized = true;
      }

      final account = await GoogleSignIn.instance.authenticate(scopeHint: ['email', 'profile']);
      String? idToken = account.authentication.idToken;
      String? accessToken;
      if (idToken == null || idToken.isEmpty) {
        final authz = await account.authorizationClient.authorizationForScopes(['email', 'profile']);
        accessToken = authz?.accessToken;
      }

      await app.signInWithGoogleCredential(
        idToken: idToken,
        accessToken: accessToken,
        portal: portal,
      );
    } on GoogleSignInException catch (e) {
      if (e.code == GoogleSignInExceptionCode.canceled) {
        if (mounted) setState(() => _statusMsg = 'Google Sign-In canceled.');
      } else {
        if (mounted) {
          _showGoogleConfigDialog(
            detail: e.description ?? e.code.name,
            portal: portal,
          );
        }
      }
    } catch (e) {
      if (mounted) {
        _showGoogleConfigDialog(detail: e.toString(), portal: portal);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _showGoogleConfigDialog({required String detail, required String portal}) async {
    final app = context.read<AppState>();
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Row(
          children: [
            Icon(Icons.g_mobiledata, color: HeritagePalette.gmapBlue, size: 30),
            SizedBox(width: 6),
            Expanded(child: Text('Google OAuth Setup Status', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700))),
          ],
        ),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(detail, style: const TextStyle(fontSize: 12.5, color: HeritagePalette.crimson)),
              const SizedBox(height: 10),
              const Text(
                'To enable native Google Sign-In on this Android build, add this Android OAuth 2.0 Client in Google Cloud Console and set GOOGLE_CLIENT_ID on the server:',
                style: TextStyle(fontSize: 12, color: HeritagePalette.stoneGrey, height: 1.4),
              ),
              const SizedBox(height: 8),
              const SelectableText(
                'Package: com.heritagepulse.heritage_pulse_mobile\nDebug SHA-1: 99:CE:D4:3E:E1:3A:CF:ED:90:E0:2F:BD:00:8D:26:8C:D0:BA:51:BC',
                style: TextStyle(fontSize: 10.5, fontFamily: 'monospace'),
              ),
            ],
          ),
        ),
        actions: [
          if (app.googleWebRedirectConfigured)
            OutlinedButton(
              onPressed: () {
                Navigator.pop(ctx);
                launchUrl(
                  Uri.parse('${app.api.baseUrl}/api/auth/google/start'),
                  mode: LaunchMode.externalApplication,
                );
              },
              child: const Text('Browser Google OAuth'),
            ),
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Close')),
        ],
      ),
    );
  }

  Future<void> _handleRegister() async {
    setState(() {
      _busy = true;
      _errorMsg = null;
      _statusMsg = null;
    });
    final app = context.read<AppState>();
    try {
      final res = await app.api.register(_nameCtrl.text.trim(), _idCtrl.text.trim(), _passCtrl.text, app.language);
      await app.api.saveTokens(res['accessToken'] as String, res['refreshToken'] as String);
      setState(() {
        _isResetOtp = false;
        _view = _AuthView.otp;
        _statusMsg = res['demoOtpCode'] != null
            ? 'Verification OTP issued (Demo Mode code: ${res['demoOtpCode']})'
            : 'Enter the 6-digit OTP sent to your contact.';
      });
    } catch (e) {
      setState(() => _errorMsg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _handleVerifyOtp() async {
    setState(() {
      _busy = true;
      _errorMsg = null;
    });
    final app = context.read<AppState>();
    try {
      if (_isResetOtp) {
        await app.api.resetPassword(_idCtrl.text.trim(), _otpCtrl.text.trim(), _newPassCtrl.text);
        setState(() {
          _view = _AuthView.login;
          _statusMsg = 'Password updated. Sign in with your new password.';
        });
      } else {
        await app.api.verifyOtp(_idCtrl.text.trim(), _otpCtrl.text.trim());
        await app.signInWithCredentials(_idCtrl.text.trim(), _passCtrl.text);
      }
    } catch (e) {
      setState(() => _errorMsg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _handleForgotPassword() async {
    setState(() {
      _busy = true;
      _errorMsg = null;
    });
    final app = context.read<AppState>();
    try {
      final res = await app.api.forgotPassword(_idCtrl.text.trim());
      setState(() {
        _isResetOtp = true;
        _view = _AuthView.otp;
        _statusMsg = res['demoOtpCode'] != null
            ? 'Reset OTP issued (Demo Mode code: ${res['demoOtpCode']})'
            : res['message']?.toString();
      });
    } catch (e) {
      setState(() => _errorMsg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _openServerSettings() async {
    final app = context.read<AppState>();
    final ctrl = TextEditingController(text: app.api.baseUrl);
    String? probeMsg;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: HeritagePalette.ivorySurface,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => Padding(
          padding: EdgeInsets.fromLTRB(20, 20, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Backend Gateway URL', style: AppTheme.serifTitle(ctx, size: 20)),
              const SizedBox(height: 6),
              const Text(
                'Connect to the Public Internet HTTPS Gateway from anywhere on 4G/5G/Wi-Fi, or point to a custom Render / Cloud / LAN host.',
                style: TextStyle(fontSize: 12.5, color: HeritagePalette.stoneGrey),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: ctrl,
                decoration: const InputDecoration(labelText: 'Server URL', hintText: 'https://your-heritagepulse-api.onrender.com'),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                children: [
                  ActionChip(
                    label: const Text('Public Internet (HTTPS)'),
                    onPressed: () => ctrl.text = ApiConstants.defaultPublicUrl,
                  ),
                  ActionChip(
                    label: const Text('Wi-Fi Router IP'),
                    onPressed: () => ctrl.text = ApiConstants.defaultWifiRouterUrl,
                  ),
                  ActionChip(
                    label: const Text('Emulator (10.0.2.2)'),
                    onPressed: () => ctrl.text = ApiConstants.defaultAndroidEmulatorUrl,
                  ),
                ],
              ),
              if (probeMsg != null) ...[
                const SizedBox(height: 10),
                Text(probeMsg!, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
              ],
              const SizedBox(height: 16),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: () async {
                        await app.api.setBaseUrl(ctrl.text);
                        try {
                          final h = await app.api.health();
                          setSheet(() => probeMsg = 'Connected: ${h['site']} (${h['database']})');
                        } catch (e) {
                          setSheet(() => probeMsg = 'Unreachable: $e');
                        }
                      },
                      child: const Text('Test'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: FilledButton(
                      style: FilledButton.styleFrom(backgroundColor: HeritagePalette.heritageNavy),
                      onPressed: () async {
                        await app.api.setBaseUrl(ctrl.text);
                        await app.refreshPublicCatalog();
                        if (ctx.mounted) Navigator.pop(ctx);
                      },
                      child: const Text('Save'),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    return Scaffold(
      backgroundColor: HeritagePalette.ivoryBg,
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(22),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Minimal Classic Ivory Header & Emblem
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [HeritagePalette.pastelHeroCream, Colors.white],
                  ),
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: HeritagePalette.stoneBorder),
                ),
                child: Column(
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        InkWell(
                          onTap: () => Navigator.of(context).push(
                            MaterialPageRoute(builder: (_) => const LanguageSelectorScreen(showBack: true)),
                          ),
                          borderRadius: BorderRadius.circular(20),
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                            decoration: BoxDecoration(
                              color: HeritagePalette.royalNavy,
                              borderRadius: BorderRadius.circular(20),
                            ),
                            child: Row(
                              children: [
                                const Icon(Icons.translate, size: 13, color: Colors.white),
                                const SizedBox(width: 5),
                                Text(
                                  app.language.toUpperCase(),
                                  style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w700),
                                ),
                              ],
                            ),
                          ),
                        ),
                        Text(
                          app.backendOnline ? 'Cloud Gateway Live' : 'Offline Mode',
                          style: TextStyle(
                            fontSize: 10.5,
                            fontWeight: FontWeight.w700,
                            color: app.backendOnline ? HeritagePalette.forestGreen : HeritagePalette.terracotta,
                          ),
                        ),
                        IconButton(
                          onPressed: _openServerSettings,
                          icon: const Icon(Icons.dns_outlined, size: 18, color: HeritagePalette.royalNavy),
                          tooltip: 'Server IP Settings',
                        ),
                      ],
                    ),
                    const HeritageCrest(size: 52, darkSurface: false),
                    const SizedBox(height: 8),
                    Text(
                      app.tr('app_title'),
                      style: const TextStyle(
                        fontSize: 21,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 1.2,
                        color: HeritagePalette.royalNavy,
                      ),
                    ),
                    Text(
                      app.tr('tagline'),
                      style: const TextStyle(fontSize: 11.5, color: HeritagePalette.antiqueGold, fontWeight: FontWeight.w600),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Simple User vs Admin Switcher (manual account sign-in only)
              Row(
                children: [
                  Expanded(
                    child: GestureDetector(
                      onTap: () => setState(() {
                        _portal = _AccessPortal.visitor;
                        _errorMsg = null;
                      }),
                      child: Container(
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        decoration: BoxDecoration(
                          color: _portal == _AccessPortal.visitor ? HeritagePalette.royalNavy : Colors.white,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(
                            color: _portal == _AccessPortal.visitor ? HeritagePalette.royalNavy : HeritagePalette.stoneBorder,
                          ),
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(Icons.groups_outlined, size: 16, color: _portal == _AccessPortal.visitor ? Colors.white : HeritagePalette.royalNavy),
                            const SizedBox(width: 6),
                            Flexible(
                              child: Text(
                                app.tr('continue_user'),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: _portal == _AccessPortal.visitor ? Colors.white : HeritagePalette.ytText,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: GestureDetector(
                      onTap: () => setState(() {
                        _portal = _AccessPortal.authority;
                        _view = _AuthView.login;
                        _errorMsg = null;
                      }),
                      child: Container(
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        decoration: BoxDecoration(
                          color: _portal == _AccessPortal.authority ? HeritagePalette.antiqueGold : HeritagePalette.antiqueGoldLight,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: HeritagePalette.antiqueGold),
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(Icons.admin_panel_settings_outlined, size: 16, color: _portal == _AccessPortal.authority ? Colors.white : HeritagePalette.royalNavy),
                            const SizedBox(width: 6),
                            Flexible(
                              child: Text(
                                app.tr('admin_login'),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: _portal == _AccessPortal.authority ? Colors.white : HeritagePalette.royalNavy),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),

              Text(
                _portal == _AccessPortal.authority
                    ? app.tr('admin_login')
                    : switch (_view) {
                        _AuthView.login => app.tr('welcome_back'),
                        _AuthView.register => app.tr('create_account'),
                        _AuthView.otp => _isResetOtp ? 'Reset Password' : 'Verify Code',
                        _AuthView.forgot => 'Reset Password',
                      },
                style: AppTheme.serifTitle(context, size: 22),
              ),
              const SizedBox(height: 4),
              Text(
                _portal == _AccessPortal.authority
                    ? 'Enter your Admin ID and password to open the control console.'
                    : app.tr('login_subtitle'),
                style: const TextStyle(fontSize: 13, color: HeritagePalette.stoneGrey, height: 1.4),
              ),
              const SizedBox(height: 16),

              if (_errorMsg != null)
                Container(
                  margin: const EdgeInsets.only(bottom: 14),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFFF1F2),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: const Color(0xFFFECDD3)),
                  ),
                  child: Text(_errorMsg!, style: const TextStyle(fontSize: 12.5, color: HeritagePalette.crimson)),
                ),
              if (_statusMsg != null)
                Container(
                  margin: const EdgeInsets.only(bottom: 14),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFECFDF5),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: const Color(0xFFA7F3D0)),
                  ),
                  child: Text(_statusMsg!, style: const TextStyle(fontSize: 12.5, color: HeritagePalette.forestGreen)),
                ),

              Card(
                child: Padding(
                  padding: const EdgeInsets.all(18),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (_view == _AuthView.register) ...[
                        TextField(controller: _nameCtrl, decoration: InputDecoration(labelText: app.tr('full_name'))),
                        const SizedBox(height: 12),
                      ],
                      TextField(
                        controller: _idCtrl,
                        decoration: InputDecoration(
                          labelText: _portal == _AccessPortal.authority ? 'Admin ID or Email' : app.tr('email_phone'),
                          hintText: _portal == _AccessPortal.authority ? 'e.g. admin1' : 'e.g. user1',
                        ),
                      ),
                      if (_view == _AuthView.login || _view == _AuthView.register) ...[
                        const SizedBox(height: 12),
                        TextField(
                          controller: _passCtrl,
                          obscureText: true,
                          decoration: InputDecoration(labelText: app.tr('password')),
                        ),
                      ],
                      if (_view == _AuthView.otp) ...[
                        const SizedBox(height: 12),
                        TextField(
                          controller: _otpCtrl,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(labelText: '6-Digit Code (OTP)'),
                        ),
                        if (_isResetOtp) ...[
                          const SizedBox(height: 12),
                          TextField(
                            controller: _newPassCtrl,
                            obscureText: true,
                            decoration: const InputDecoration(labelText: 'New Password'),
                          ),
                        ],
                      ],
                      const SizedBox(height: 18),
                      FilledButton(
                        style: FilledButton.styleFrom(
                          backgroundColor: HeritagePalette.ytPurpleDeep,
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(vertical: 15),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                        ),
                        onPressed: _busy
                            ? null
                            : switch (_view) {
                                _AuthView.login => _handleLogin,
                                _AuthView.register => _handleRegister,
                                _AuthView.otp => _handleVerifyOtp,
                                _AuthView.forgot => _handleForgotPassword,
                              },
                        child: Text(_busy
                            ? 'Please wait...'
                            : switch (_view) {
                                _AuthView.login => app.tr('sign_in'),
                                _AuthView.register => app.tr('create_account'),
                                _AuthView.otp => 'Verify Code',
                                _AuthView.forgot => 'Send Code',
                              }),
                      ),
                      const SizedBox(height: 10),
                      if (_view == _AuthView.login && _portal == _AccessPortal.visitor) ...[
                        const Row(
                          children: [
                            Expanded(child: Divider(color: HeritagePalette.ytBorder)),
                            Padding(
                              padding: EdgeInsets.symmetric(horizontal: 10),
                              child: Text('OR', style: TextStyle(fontSize: 11, color: HeritagePalette.ytMuted, fontWeight: FontWeight.w600)),
                            ),
                            Expanded(child: Divider(color: HeritagePalette.ytBorder)),
                          ],
                        ),
                        const SizedBox(height: 10),
                        OutlinedButton.icon(
                          style: OutlinedButton.styleFrom(
                            padding: const EdgeInsets.symmetric(vertical: 13),
                            side: const BorderSide(color: HeritagePalette.ytBorder),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                            backgroundColor: HeritagePalette.ytSurfaceAlt,
                          ),
                          onPressed: _busy ? null : _handleGoogleSignIn,
                          icon: const CircleAvatar(
                            radius: 11,
                            backgroundColor: HeritagePalette.pastelSky,
                            child: Text('G', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: HeritagePalette.gmapBlue)),
                          ),
                          label: Text(
                            app.tr('google_sign_in'),
                            style: const TextStyle(fontWeight: FontWeight.w700, color: HeritagePalette.ytText),
                          ),
                        ),
                        const SizedBox(height: 10),
                      ],
                      if (_portal == _AccessPortal.visitor)
                        Wrap(
                          alignment: WrapAlignment.spaceBetween,
                          children: [
                            if (_view != _AuthView.register)
                              TextButton(
                                onPressed: () => setState(() => _view = _AuthView.register),
                                child: Text(app.tr('register_prompt')),
                              ),
                            if (_view != _AuthView.login)
                              TextButton(
                                onPressed: () => setState(() => _view = _AuthView.login),
                                child: Text(app.tr('back_to_login')),
                              ),
                            if (_view == _AuthView.login)
                              TextButton(
                                onPressed: () => setState(() => _view = _AuthView.forgot),
                                child: Text(app.tr('forgot_password')),
                              ),
                          ],
                        )
                      else
                        Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: HeritagePalette.pastelSky,
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: HeritagePalette.stoneBorder),
                          ),
                          child: Row(
                            children: [
                              const Icon(Icons.shield_outlined, size: 15, color: HeritagePalette.royalNavy),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  app.tr('offline_admin_hint'),
                                  style: const TextStyle(fontSize: 11.5, color: HeritagePalette.ytText),
                                ),
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
