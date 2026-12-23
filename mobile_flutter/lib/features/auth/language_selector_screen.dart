import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/theme/app_theme.dart';
import '../../services/app_state.dart';
import '../../services/localization_service.dart';
import '../../widgets/heritage_art.dart';

class LanguageSelectorScreen extends StatefulWidget {
  final VoidCallback? onDone;
  final bool showBack;

  const LanguageSelectorScreen({super.key, this.onDone, this.showBack = false});

  @override
  State<LanguageSelectorScreen> createState() => _LanguageSelectorScreenState();
}

class _LanguageSelectorScreenState extends State<LanguageSelectorScreen> {
  String _selected = 'en';

  @override
  void initState() {
    super.initState();
    _selected = context.read<AppState>().language;
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    final langs = app.supportedLanguages;

    return Directionality(
      textDirection: HpLocalization.direction(_selected),
      child: Scaffold(
        backgroundColor: HeritagePalette.ivoryBg,
        appBar: widget.showBack
            ? AppBar(
                backgroundColor: Colors.white,
                foregroundColor: HeritagePalette.ytText,
                title: Text(HpLocalization.t(_selected, 'language_settings'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
              )
            : null,
        body: SafeArea(
          child: Column(
            children: [
              Container(
                width: double.infinity,
                padding: const EdgeInsets.fromLTRB(20, 18, 20, 16),
                decoration: const BoxDecoration(
                  color: HeritagePalette.pastelHeroCream,
                  border: Border(bottom: BorderSide(color: HeritagePalette.stoneBorder)),
                  borderRadius: BorderRadius.vertical(bottom: Radius.circular(24)),
                ),
                child: Column(
                  children: [
                    const HeritageCrest(size: 48, darkSurface: false),
                    const SizedBox(height: 10),
                    Text(
                      HpLocalization.t(_selected, 'app_title'),
                      style: const TextStyle(
                        fontFamily: 'serif',
                        color: HeritagePalette.royalNavy,
                        fontSize: 20,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 1.4,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      HpLocalization.t(_selected, 'choose_language'),
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: HeritagePalette.ytText, fontSize: 15, fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      HpLocalization.t(_selected, 'choose_lang_sub'),
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: HeritagePalette.ytMuted, fontSize: 12),
                    ),
                    const SizedBox(height: 10),
                    OutlinedButton.icon(
                      style: OutlinedButton.styleFrom(
                        foregroundColor: HeritagePalette.royalNavy,
                        side: const BorderSide(color: HeritagePalette.antiqueGold),
                        backgroundColor: Colors.white,
                      ),
                      onPressed: () {
                        final sysCode = WidgetsBinding.instance.platformDispatcher.locale.languageCode;
                        setState(() => _selected = HpLocalization.meta(sysCode).code);
                      },
                      icon: const Icon(Icons.translate, size: 16),
                      label: Text('${HpLocalization.t(_selected, 'auto_detect')} (${HpLocalization.meta(WidgetsBinding.instance.platformDispatcher.locale.languageCode).nativeName})'),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: GridView.builder(
                  padding: const EdgeInsets.all(16),
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: 2,
                    mainAxisSpacing: 10,
                    crossAxisSpacing: 10,
                    childAspectRatio: 2.15,
                  ),
                  itemCount: langs.length,
                  itemBuilder: (_, i) {
                    final l = langs[i];
                    final active = _selected == l.code;
                    return InkWell(
                      onTap: () => setState(() => _selected = l.code),
                      borderRadius: BorderRadius.circular(14),
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 180),
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                        decoration: BoxDecoration(
                          color: active ? HeritagePalette.ytPurpleDeep : HeritagePalette.ytSurface,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(
                            color: active ? HeritagePalette.ytPurple : HeritagePalette.ytBorder,
                            width: active ? 2 : 1,
                          ),
                        ),
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Text(
                                    l.nativeName,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 15,
                                      fontWeight: FontWeight.w700,
                                      color: active ? Colors.white : HeritagePalette.ytText,
                                    ),
                                  ),
                                  Text(
                                    '${l.name}${l.isRtl ? ' · RTL' : ''}',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 11,
                                      color: active ? HeritagePalette.antiqueGoldLight : HeritagePalette.ytMuted,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            if (active) const Icon(Icons.check_circle, color: HeritagePalette.antiqueGold, size: 18),
                          ],
                        ),
                      ),
                    );
                  },
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
                child: SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    style: FilledButton.styleFrom(
                      backgroundColor: HeritagePalette.ytPurpleDeep,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 15),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    ),
                    onPressed: () async {
                      await app.setLanguage(_selected, markChosen: true);
                      if (widget.onDone != null) {
                        widget.onDone!();
                      } else if (context.mounted) {
                        Navigator.of(context).pop();
                      }
                    },
                    child: Text(
                      HpLocalization.t(_selected, 'continue_btn'),
                      style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
                    ),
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
