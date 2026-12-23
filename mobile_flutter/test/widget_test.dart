import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart' show LatLng;
import 'package:provider/provider.dart';
import 'package:heritage_pulse_mobile/features/admin/admin_qr_multilingual_screen.dart';
import 'package:heritage_pulse_mobile/features/admin/admin_shell.dart';
import 'package:heritage_pulse_mobile/features/auth/login_screen.dart';
import 'package:heritage_pulse_mobile/features/auth/onboarding_screen.dart';
import 'package:heritage_pulse_mobile/features/visitor/visitor_shell.dart';
import 'package:heritage_pulse_mobile/models/models.dart';
import 'package:heritage_pulse_mobile/services/app_state.dart';
import 'package:heritage_pulse_mobile/widgets/google_style_map.dart';
import 'package:heritage_pulse_mobile/widgets/heritage_3d_viewer.dart';
import 'package:heritage_pulse_mobile/widgets/location_preferences_sheet.dart';

void main() {
  testWidgets('Onboarding advances with simple words and triggers completion', (tester) async {
    final state = AppState();
    var done = false;
    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: state,
        child: MaterialApp(home: OnboardingScreen(onComplete: () => done = true)),
      ),
    );
    expect(find.text('Works Offline Anytime'), findsOneWidget);
    await tester.tap(find.text('Skip'));
    await tester.pump();
    expect(done, isTrue);
  });

  testWidgets('RBAC blocks Visitor role from AdminShell', (tester) async {
    final state = AppState()
      ..currentUser = const UserAccount(
        id: 'u1',
        name: 'Test Visitor',
        role: 'visitor',
      );

    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: state,
        child: const MaterialApp(home: AdminShell()),
      ),
    );
    expect(find.text('Staff login required'), findsOneWidget);
  });

  testWidgets('VisitorShell shows first-time guide, offline banner, and simple tabs', (tester) async {
    final state = AppState();
    await state.enterOfflineDemoMode(asAdmin: false);
    state.hasSeenHomeGuide = false;

    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: state,
        child: const MaterialApp(home: VisitorShell()),
      ),
    );
    await tester.pump(const Duration(milliseconds: 150));

    // First-time guide popup opens automatically for new users
    expect(find.text('How to Use This App'), findsOneWidget);
    await tester.tap(find.text('Got It, Let Us Start'));
    await tester.pump(const Duration(milliseconds: 150));

    expect(state.hasSeenHomeGuide, isTrue);
    expect(find.textContaining('Offline Mode Ready'), findsOneWidget);
    expect(find.text('Home'), findsOneWidget);
    expect(find.text('Map'), findsOneWidget);
    expect(find.text('Safety'), findsOneWidget);
  });

  testWidgets('Changing language translates full Visitor UI into Tamil immediately', (tester) async {
    final state = AppState();
    await state.enterOfflineDemoMode(asAdmin: false);
    state.hasSeenHomeGuide = true;
    await state.setLanguage('ta', markChosen: true);

    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: state,
        child: const MaterialApp(home: VisitorShell()),
      ),
    );
    await tester.pump(const Duration(milliseconds: 150));

    expect(find.text('முகப்பு'), findsOneWidget);
    expect(find.text('வரைபடம்'), findsOneWidget);
    expect(find.text('பாதுகாப்பு'), findsOneWidget);
  });

  testWidgets('LoginScreen highlights Offline Mode and separates Visitor & Staff portals', (tester) async {
    final state = AppState();
    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: state,
        child: const MaterialApp(home: LoginScreen()),
      ),
    );
    expect(find.text('Start Offline (No Login)'), findsOneWidget);
    expect(find.text('Use Visitor Mode (Offline)'), findsWidgets);
    expect(find.text('Staff / Admin Mode'), findsWidgets);
    expect(find.text('Sign in with Google'), findsOneWidget);
  });

  testWidgets('Preferences Around You fits 360px phone width with zero overflow', (tester) async {
    tester.view.physicalSize = const Size(360, 700);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final state = AppState();
    await state.enterOfflineDemoMode(asAdmin: false);

    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: state,
        child: MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (ctx) => Center(
                child: ElevatedButton(
                  onPressed: () => showLocationPreferencesSheet(ctx),
                  child: const Text('Open Prefs'),
                ),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Open Prefs'));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('Places Around You'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Offline Vector Map, Offline SOS, Damage Report, Guide Chat & Admin QR Creation work offline', (tester) async {
    final state = AppState();
    await state.enterOfflineDemoMode(asAdmin: true);

    // 1. Offline SOS
    final sos = await state.triggerQuickSos(zoneId: 'inner-sanctum');
    expect(sos.smsWire, contains('HP1|SOS'));
    expect(sos.safeExit, isNotEmpty);
    expect(state.sosAlerts.isNotEmpty, isTrue);

    // 2. Offline Scan & Report
    final dmg = await state.submitDamageReportOfflineAware(
      zoneId: 'main-gopuram',
      category: 'safety_hazard',
      severity: 'high',
      description: 'Broken railing near north stairs',
      qrCode: 'HP-QR-BRIHAD-01',
    );
    expect(dmg.savedOffline, isTrue);
    expect(state.damageReports.first['description'].toString(), contains('HP-QR-BRIHAD-01'));

    // 3. Offline Guide Chat
    final ans = await state.askChatbotOfflineAware('quietest spot');
    expect(ans.toLowerCase(), contains('quietest'));

    // 4. Offline Admin QR Creation & Preview
    final created = await state.createHeritageQrOfflineAware({
      'title': 'South Gate Stepwell',
      'city': 'Thanjavur',
      'qrCode': 'HP-QR-SOUTH-99',
    });
    expect(created.savedOffline, isTrue);
    expect(created.record.qrCode, 'HP-QR-SOUTH-99');

    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: state,
        child: MaterialApp(
          home: Column(
            children: [
              SizedBox(
                height: 220,
                child: GoogleStyleMonumentMap(
                  places: state.nearbyPlaces,
                  zones: state.zones,
                  userLocation: LatLng(state.effectiveLat, state.effectiveLng),
                  offlineMode: true,
                  height: 220,
                ),
              ),
              const Expanded(child: AdminQrMultilingualScreen()),
            ],
          ),
        ),
      ),
    );
    await tester.pump(const Duration(milliseconds: 200));
    expect(find.text('Offline Map'), findsOneWidget);
    expect(find.text('Create & Save QR Code'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Interactive3DMonumentWidget renders interactive 3D twin and zone selection', (tester) async {
    final state = AppState();
    await state.enterOfflineDemoMode(asAdmin: false);
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Interactive3DMonumentWidget(
            zones: state.zones,
            selectedZoneId: 'inner-sanctum',
            onSelectZone: (_) {},
          ),
        ),
      ),
    );
    expect(find.textContaining('3D Digital Twin'), findsOneWidget);
    expect(find.text('Inner Sanctum Chamber'), findsOneWidget);
  });
}
