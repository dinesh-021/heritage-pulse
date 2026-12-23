import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'core/theme/app_theme.dart';
import 'features/admin/admin_shell.dart';
import 'features/auth/language_selector_screen.dart';
import 'features/auth/login_screen.dart';
import 'features/auth/onboarding_screen.dart';
import 'features/auth/splash_screen.dart';
import 'features/visitor/visitor_shell.dart';
import 'services/app_state.dart';
import 'services/localization_service.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(
    ChangeNotifierProvider(
      create: (_) => AppState()..bootstrap(),
      child: const HeritagePulseApp(),
    ),
  );
}

class HeritagePulseApp extends StatelessWidget {
  const HeritagePulseApp({super.key});

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();

    Widget home;
    if (!app.initialized) {
      home = const SplashScreen();
    } else if (!app.languageChosen) {
      home = LanguageSelectorScreen(onDone: () {});
    } else if (app.currentUser != null) {
      home = app.currentUser!.isAuthority ? const AdminShell() : const VisitorShell();
    } else if (!app.hasCompletedOnboarding) {
      home = OnboardingScreen(onComplete: () => app.markOnboardingComplete());
    } else {
      home = const LoginScreen();
    }

    return Directionality(
      textDirection: HpLocalization.direction(app.language),
      child: MaterialApp(
        title: app.tr('app_title'),
        debugShowCheckedModeBanner: false,
        theme: AppTheme.visitorTheme(),
        home: home,
      ),
    );
  }
}
