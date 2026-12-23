/**
 * HeritagePulse Shared QR Heritage Registry, Multilingual Localization & Live Weather Helper
 * Used identically by Node/SQLite backend and Cloudflare Worker/D1 edge API.
 */

export const SUPPORTED_LANGUAGES = [
  { code: "ta", name: "Tamil", nativeName: "தமிழ்", script: "Tamil", dir: "ltr", region: "Tamil Nadu", bcp47: "ta-IN" },
  { code: "en", name: "English", nativeName: "English", script: "Latin", dir: "ltr", region: "Global", bcp47: "en-IN" },
  { code: "hi", name: "Hindi", nativeName: "हिन्दी", script: "Devanagari", dir: "ltr", region: "India", bcp47: "hi-IN" },
  { code: "te", name: "Telugu", nativeName: "తెలుగు", script: "Telugu", dir: "ltr", region: "Andhra & Telangana", bcp47: "te-IN" },
  { code: "ml", name: "Malayalam", nativeName: "മലയാളം", script: "Malayalam", dir: "ltr", region: "Kerala", bcp47: "ml-IN" },
  { code: "kn", name: "Kannada", nativeName: "ಕನ್ನಡ", script: "Kannada", dir: "ltr", region: "Karnataka", bcp47: "kn-IN" },
  { code: "bn", name: "Bengali", nativeName: "বাংলা", script: "Bengali", dir: "ltr", region: "West Bengal", bcp47: "bn-IN" },
  { code: "mr", name: "Marathi", nativeName: "मराठी", script: "Devanagari", dir: "ltr", region: "Maharashtra", bcp47: "mr-IN" },
  { code: "gu", name: "Gujarati", nativeName: "ગુજરાતી", script: "Gujarati", dir: "ltr", region: "Gujarat", bcp47: "gu-IN" },
  { code: "pa", name: "Punjabi", nativeName: "ਪੰਜਾਬੀ", script: "Gurmukhi", dir: "ltr", region: "Punjab", bcp47: "pa-IN" },
  { code: "or", name: "Odia", nativeName: "ଓଡ଼ିଆ", script: "Odia", dir: "ltr", region: "Odisha", bcp47: "or-IN" },
  { code: "as", name: "Assamese", nativeName: "অসমীয়া", script: "Assamese", dir: "ltr", region: "Assam", bcp47: "as-IN" },
  { code: "ur", name: "Urdu", nativeName: "اردو", script: "Arabic (Nastaliq)", dir: "rtl", region: "South Asia", bcp47: "ur-PK" },
  { code: "sa", name: "Sanskrit", nativeName: "संस्कृतम्", script: "Devanagari", dir: "ltr", region: "Classical Heritage", bcp47: "sa-IN" },
  { code: "fr", name: "French", nativeName: "Français", script: "Latin", dir: "ltr", region: "International", bcp47: "fr-FR" },
  { code: "ja", name: "Japanese", nativeName: "日本語", script: "Kanji / Kana", dir: "ltr", region: "International", bcp47: "ja-JP" },
  { code: "es", name: "Spanish", nativeName: "Español", script: "Latin", dir: "ltr", region: "International", bcp47: "es-ES" },
];

export const SEED_HERITAGE_QR_RECORDS = [
  {
    id: "HQ-BRIHAD-01",
    qrCode: "HP-QR-BRIHAD-01",
    siteId: "brihad-heritage-01",
    category: "temples",
    city: "Thanjavur",
    region: "Tamil Nadu",
    era: "c. 1010 CE · Imperial Chola Dynasty",
    lat: 10.7828,
    lng: 79.1318,
    imageUrls: [
      "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3e/Brihadeeswarar_Temple_Thanjavur_02.jpg/1024px-Brihadeeswarar_Temple_Thanjavur_02.jpg",
      "https://upload.wikimedia.org/wikipedia/commons/thumb/7/75/Thanjavur_Brihadeeshwara_Temple_Nandi.jpg/1024px-Thanjavur_Brihadeeshwara_Temple_Nandi.jpg",
    ],
    videoUrls: [
      { title: "Chola Dry-Stone Vimana Engineering Walkthrough", url: "https://heritagepulse-api.heritagepulse-ad08.workers.dev/api/heritage-qr/HQ-BRIHAD-01" },
    ],
    audioUrls: [],
    relatedIds: ["HQ-GANGAI-06", "HQ-SHORE-03", "HQ-MEENAKSHI-02"],
    scanCount: 428,
    active: true,
  },
  {
    id: "HQ-MEENAKSHI-02",
    qrCode: "HP-QR-MEENAKSHI-02",
    siteId: "brihad-heritage-01",
    category: "temples",
    city: "Madurai",
    region: "Tamil Nadu",
    era: "6th c. BCE – 17th c. CE · Pandya & Madurai Nayak",
    lat: 9.9195,
    lng: 78.1193,
    imageUrls: [
      "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a3/Madurai_Meenakshi_Amman_Temple_West_Gopuram.jpg/1024px-Madurai_Meenakshi_Amman_Temple_West_Gopuram.jpg",
    ],
    videoUrls: [],
    audioUrls: [],
    relatedIds: ["HQ-BRIHAD-01", "HQ-RAMESWARAM-05"],
    scanCount: 389,
    active: true,
  },
  {
    id: "HQ-SHORE-03",
    qrCode: "HP-QR-SHORE-03",
    siteId: "mahabalipuram-shore-02",
    category: "heritage_sites",
    city: "Mamallapuram",
    region: "Tamil Nadu",
    era: "c. 700–728 CE · Pallava Dynasty",
    lat: 12.6165,
    lng: 80.1993,
    imageUrls: [
      "https://upload.wikimedia.org/wikipedia/commons/thumb/6/64/Shore_Temple_Mamallapuram.jpg/1024px-Shore_Temple_Mamallapuram.jpg",
    ],
    videoUrls: [],
    audioUrls: [],
    relatedIds: ["HQ-BRIHAD-01", "HQ-HAMPI-04"],
    scanCount: 276,
    active: true,
  },
  {
    id: "HQ-HAMPI-04",
    qrCode: "HP-QR-HAMPI-04",
    siteId: "hampi-chariot-03",
    category: "ancient_cities",
    city: "Hampi",
    region: "Karnataka",
    era: "c. 1513–1565 CE · Vijayanagara Empire",
    lat: 15.3422,
    lng: 76.4748,
    imageUrls: [
      "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3c/Stone_Chariot_Vittala_Temple_Hampi.jpg/1024px-Stone_Chariot_Vittala_Temple_Hampi.jpg",
    ],
    videoUrls: [],
    audioUrls: [],
    relatedIds: ["HQ-BRIHAD-01", "HQ-SHORE-03"],
    scanCount: 312,
    active: true,
  },
  {
    id: "HQ-RAMESWARAM-05",
    qrCode: "HP-QR-RAMESWARAM-05",
    siteId: "brihad-heritage-01",
    category: "temples",
    city: "Rameswaram",
    region: "Tamil Nadu",
    era: "12th–17th c. CE · Pandya, Jaffna & Sethupathi",
    lat: 9.2881,
    lng: 79.3174,
    imageUrls: [
      "https://upload.wikimedia.org/wikipedia/commons/thumb/d/d3/Rameswaram_Temple_Corridor.jpg/1024px-Rameswaram_Temple_Corridor.jpg",
    ],
    videoUrls: [],
    audioUrls: [],
    relatedIds: ["HQ-MEENAKSHI-02", "HQ-BRIHAD-01"],
    scanCount: 245,
    active: true,
  },
  {
    id: "HQ-GANGAI-06",
    qrCode: "HP-QR-GANGAI-06",
    siteId: "brihad-heritage-01",
    category: "artifacts",
    city: "Gangaikonda Cholapuram",
    region: "Tamil Nadu",
    era: "c. 1035 CE · Rajendra Chola I",
    lat: 11.2057,
    lng: 79.4488,
    imageUrls: [
      "https://upload.wikimedia.org/wikipedia/commons/thumb/2/26/Gangaikonda_Cholapuram_Temple.jpg/1024px-Gangaikonda_Cholapuram_Temple.jpg",
    ],
    videoUrls: [],
    audioUrls: [],
    relatedIds: ["HQ-BRIHAD-01", "HQ-SHORE-03"],
    scanCount: 198,
    active: true,
  },
];

export const SEED_HERITAGE_TRANSLATIONS = [
  // 1. Brihadisvara Great Temple (HQ-BRIHAD-01)
  {
    id: "HQ-BRIHAD-01:en",
    recordId: "HQ-BRIHAD-01",
    lang: "en",
    title: "Brihadisvara Great Temple (Peruvudaiyar Kovil)",
    subtitle: "UNESCO World Heritage Chola Granite Masterpiece · Thanjavur",
    originHistory:
      "Consecrated in 1010 CE by Emperor Rajaraja Chola I, Rajarajesvaram — revered in Tamil as Peruvudaiyar Kovil — stands as the crowning civic, epigraphic, and engineering achievement of the Imperial Chola Empire along the Kaveri delta.",
    timeline: [
      { year: "1003–1010 CE", event: "Built under Rajaraja Chola I with master architect Kunjara Mallan Rajaraja Perunthachan." },
      { year: "1010 CE", event: "Gold-plated Kalasam finial raised atop the 66-meter Srī Vimana; hundreds of Tamil stone inscriptions carved." },
      { year: "11th–18th c.", event: "Chola frescoes later overpainted by Nayak murals; Nandi Mandapam expanded in Nayak period." },
      { year: "1987 CE", event: "Inscribed by UNESCO as a Great Living Chola Temple World Heritage monument." },
    ],
    architecturalSignificance:
      "Carved from over 130,000 tons of interlocking mortarless Chola granite featuring a hollow double-walled Karbagraham (inner sanctum) for structural lightness, cooling chimneys, and seismic stability.",
    culturalImportance:
      "More than a royal temple, Peruvudaiyar Kovil functioned as a treasury, dance conservatory (with 400 recorded Talicheri Pendugal dancers), and living archive of Tamil music, bronze casting, and civic governance.",
    interestingFacts: [
      "Detailed Chola inscriptions record the exact names, salaries, and village land grants of craftsmen, musicians, and temple guards.",
      "The Nandi Mandapam houses one of India's largest monolithic Nandi sculptures seated along the solar axis.",
      "The outer ambulatory corridor conceals rare 11th-century Chola mineral frescoes preserved beneath delicate lime plaster.",
    ],
    audioScript:
      "Welcome to Peruvudaiyar Kovil, the Brihadisvara Great Temple of Thanjavur, completed by Rajaraja Chola I in 1010 CE. Notice how the interlocking granite courses rise 66 meters without mortar, balancing a hollow inner Vimana chamber.",
    preservedTerms: ["Peruvudaiyar Kovil", "Rajaraja Chola I", "Vimana", "Karbagraham", "Nandi Mandapam", "Kalasam", "Prakaram"],
    status: "approved",
  },
  {
    id: "HQ-BRIHAD-01:ta",
    recordId: "HQ-BRIHAD-01",
    lang: "ta",
    title: "பெருவுடையார் திருக்கோயில் (பிரகதீஸ்வரர் ஆலயம்)",
    subtitle: "யுனெஸ்கோ உலகப் பாரம்பரியச் சோழர் பெருங்கோயில் · தஞ்சாவூர்",
    originHistory:
      "கி.பி. 1010-ஆம் ஆண்டு மாமன்னர் முதலாம் இராஜராஜ சோழனால் காவிரி டெல்டா பகுதியில் எழுப்பப்பட்ட இராஜராஜேஸ்வரம், தமிழ்நாட்டின் கட்டிடக்கலை, கல்வெட்டியல் மற்றும் குடிமைப் பொறியியலின் சிகரமாக விளங்குகிறது.",
    timeline: [
      { year: "கி.பி. 1003–1010", event: "தலைமைச் சிற்பி குஞ்சர மல்லன் இராஜராஜப் பெருந்தச்சன் மேற்பார்வையில் கருங்கல் கட்டுமானம்." },
      { year: "கி.பி. 1010", event: "66 மீட்டர் ஸ்ரீ விமானத்தின் உச்சியில் பொன் கலசம் நிறுவப்பட்டு, விரிவான தமிழ்க் கல்வெட்டுகள் செதுக்கப்பட்டன." },
      { year: "16–18ஆம் நூற்றாண்டு", event: "நாயக்கர் கால ஓவியங்களும் பெரிய நந்தி மண்டபமும் சேர்க்கப்பட்டன." },
      { year: "1987", event: "யுனெஸ்கோ உலகப் பாரம்பரியச் சின்னமாக அறிவிக்கப்பட்டது." },
    ],
    architecturalSignificance:
      "1.3 இலட்சம் டன் எடையுள்ள கருங்கற்களால் காரை இன்றி (interlocking dry-stone) கட்டப்பட்டது. உள்ளீடு காலியான இரட்டைச் சுவர் கருவறை (Karbagraham) எடையைக் குறைத்து நிலநடுக்கத்தையும் தாங்குகிறது.",
    culturalImportance:
      "இக்கோயில் தமிழ் இசை, நாட்டியம், செப்புத் திருமேனிகள் மற்றும் கிராம நிர்வாகத்தின் வாழும் ஆவணக் களஞ்சியமாகச் செயல்பட்டது.",
    interestingFacts: [
      "கல்வெட்டுகளில் கலைஞர்கள், இசைக்கலைஞர்கள் மற்றும் பணியாளர்களின் பெயர்களும் ஊதியமும் துல்லியமாகப் பொறிக்கப்பட்டுள்ளன.",
      "ஒற்றைக் கருங்கல்லால் செதுக்கப்பட்ட பிரம்மாண்ட நந்தி சிலை சூரிய அச்சில் அமைந்துள்ளது.",
      "உள் திருச்சுற்றுச் சுவர்களில் 11-ஆம் நூற்றாண்டு சோழர் கால அரிய சுண்ணாம்பு-கனிம ஓவியங்கள் பாதுகாக்கப்படுகின்றன.",
    ],
    audioScript:
      "தஞ்சாவூர் பெருவுடையார் திருக்கோயிலுக்கு நல்வரவு. கி.பி. 1010-இல் முதலாம் இராஜராஜ சோழனால் கட்டப்பட்ட இவ்வாலயம், காரை இன்றி ஒன்றோடு ஒன்று பூட்டப்பட்ட கருங்கற்களால் 66 மீட்டர் உயர விமானத்துடன் கம்பீரமாக நிற்கிறது.",
    preservedTerms: ["Peruvudaiyar Kovil", "Rajaraja Chola I", "Vimana", "Karbagraham", "Nandi Mandapam", "Kalasam", "Prakaram"],
    status: "approved",
  },
  {
    id: "HQ-BRIHAD-01:hi",
    recordId: "HQ-BRIHAD-01",
    lang: "hi",
    title: "बृहदेश्वर महामंदिर (पेरुवुडैयार कोविल)",
    subtitle: "यूनेस्को विश्व धरोहर चोल ग्रेनाइट वास्तुकला · तंजावुर",
    originHistory:
      "1010 ईस्वी में सम्राट राजराज चोल प्रथम द्वारा निर्मित पेरुवुडैयार कोविल (राजराजेश्वरम) शाही चोल साम्राज्य की स्थापत्य, अभिलेखीय और नागरिक इंजीनियरिंग की सर्वोच्च उपलब्धि है।",
    timeline: [
      { year: "1003–1010 ईस्वी", event: "प्रमुख वास्तुकार कुंजर मल्लन राजराज पेरुंतच्चन के निर्देशन में निर्माण।" },
      { year: "1010 ईस्वी", event: "66 मीटर ऊँचे श्री विमान (Vimana) पर स्वर्ण कलश स्थापित हुआ और तमिल शिलालेख उत्कीर्ण हुए।" },
      { year: "1987 ईस्वी", event: "यूनेस्को विश्व धरोहर स्थल के रूप में मान्यता प्राप्त।" },
    ],
    architecturalSignificance:
      "1.3 लाख टन से अधिक ग्रेनाइट पत्थरों को बिना चूने या गारे के इंटरलॉकिंग तकनीक से जोड़ा गया है। खोखला दोहरी दीवार वाला गर्भगृह (Karbagraham) भूकंप-रोधी संतुलन प्रदान करता है।",
    culturalImportance:
      "यह मंदिर तमिल संगीत, नृत्य, कांस्य शिल्प और चोल प्रशासन का जीवंत केंद्र था।",
    interestingFacts: [
      "दीवारों पर कलाकारों और संगीतकारों के नाम व वेतन आज भी तमिल में अंकित हैं।",
      "एक ही विशाल चट्टान से तराशी गई नंदी प्रतिमा नंदी मंडपम की शोभा बढ़ाती है।",
    ],
    audioScript:
      "तंजावुर के पेरुवुडैयार कोविल में आपका स्वागत है। 1010 ईस्वी में राजराज चोल प्रथम द्वारा निर्मित इसका 66 मीटर ऊँचा विमान बिना गारे के ग्रेनाइट पत्थरों को आपस में लॉक करके बनाया गया है।",
    preservedTerms: ["Peruvudaiyar Kovil", "Rajaraja Chola I", "Vimana", "Karbagraham", "Nandi Mandapam"],
    status: "approved",
  },
  {
    id: "HQ-BRIHAD-01:te",
    recordId: "HQ-BRIHAD-01",
    lang: "te",
    title: "బృహదీశ్వర మహా ఆలయం (పెరువుడైయార్ కోవిల్)",
    subtitle: "యునెస్కో ప్రపంచ వారసత్వ చోళ గ్రానైట్ అద్భుతం · తంజావూరు",
    originHistory:
      "క్రీ.శ. 1010లో రాజరాజ చోళుడు I నిర్మించిన పెరువుడైయార్ కోవిల్ దక్షిణ భారతదేశపు అత్యంత వైభవమైన చోళ వాస్తుకళా నిదర్శనం.",
    timeline: [
      { year: "1003–1010 CE", event: "ప్రధాన శిల్పి రాజరాజ పెరుంతచ్చన్ ఆధ్వర్యంలో గ్రానైట్ నిర్మాణం." },
      { year: "1987 CE", event: "యునెస్కో ప్రపంచ వారసత్వ సంపదగా గుర్తింపు." },
    ],
    architecturalSignificance: "గార లేకుండా ఇంటర్‌లాకింగ్ గ్రానైట్ రాళ్లతో నిర్మించిన 66 మీటర్ల విమానం (Vimana) మరియు డబుల్-వాల్ గర్భగృహం (Karbagraham).",
    culturalImportance: "తమిళ సంగీతం, నాట్యం, కాంస్య విగ్రహ కళకు ప్రధాన కేంద్రం.",
    interestingFacts: ["గోడలపై వందలాది తమిళ శాసనాలు కళాకారుల వివరాలను నమోదు చేశాయి."],
    audioScript: "తంజావూరు పెరువుడైయార్ కోవిల్‌కు స్వాగతం. 1010లో రాజరాజ చోళుడు I నిర్మించిన ఈ 66 మీటర్ల గ్రానైట్ విమానం అద్భుత ఇంజనీరింగ్ నైపుణ్యానికి ప్రతీక.",
    preservedTerms: ["Peruvudaiyar Kovil", "Rajaraja Chola I", "Vimana", "Karbagraham"],
    status: "approved",
  },
  {
    id: "HQ-BRIHAD-01:ml",
    recordId: "HQ-BRIHAD-01",
    lang: "ml",
    title: "ബൃഹദീശ്വര മഹാക്ഷേത്രം (പെരുവുടയാർ കോവിൽ)",
    subtitle: "യുനെസ്കോ ലോക പൈതൃക ചോള ഗ്രാനൈറ്റ് വിസ്മയം · തഞ്ചാവൂർ",
    originHistory: "ക്രി.വ. 1010-ൽ രാജരാജ ചോളൻ ഒന്നാമൻ നിർമ്മിച്ച പെരുവുടയാർ കോവിൽ ചോള വാസ്തുവിദ്യയുടെ മകുടോദാഹരണമാണ്.",
    timeline: [
      { year: "1010 CE", event: "66 മീറ്റർ ഉയരമുള്ള വിമാനം (Vimana) കല്ലുകൾ ചേർത്തുവച്ച് പൂർത്തിയാക്കി." },
      { year: "1987 CE", event: "യുനെസ്കോ ലോക പൈതൃക പട്ടികയിൽ ഇടംപിടിച്ചു." },
    ],
    architecturalSignificance: "കുമ്മായമില്ലാതെ ഗ്രാനൈറ്റ് കല്ലുകൾ പരസ്പരം കൊളുത്തിവച്ച നിർമ്മാണശൈലിയും ഇരട്ടഭിത്തിയുള്ള ഗർഭഗൃഹവും (Karbagraham).",
    culturalImportance: "തമിഴ് സംഗീതത്തിന്റെയും ശില്പകലയുടെയും ജീവിക്കുന്ന ചരിത്രരേഖ.",
    interestingFacts: ["ചുവരുകളിലെ തമിഴ് ലിഖിതങ്ങൾ ശില്പികളുടെ പേരും വേതനവും രേഖപ്പെടുത്തുന്നു."],
    audioScript: "തഞ്ചാവൂർ പെരുവുടയാർ കോവിലിലേക്ക് സ്വാഗതം. 1010-ൽ രാജരാജ ചോളൻ പണികഴിപ്പിച്ച ഈ ക്ഷേത്രത്തിലെ 66 മീറ്റർ വിമാനം അദ്ഭുതകരമായ കൽനിർമ്മിതിയാണ്.",
    preservedTerms: ["Peruvudaiyar Kovil", "Rajaraja Chola I", "Vimana", "Karbagraham"],
    status: "approved",
  },
  {
    id: "HQ-BRIHAD-01:kn",
    recordId: "HQ-BRIHAD-01",
    lang: "kn",
    title: "ಬೃಹದೀಶ್ವರ ಮಹಾ ದೇವಾಲಯ (ಪೆರುವುಡೈಯಾರ್ ಕೋವಿಲ್)",
    subtitle: "ಯುನೆಸ್ಕೋ ವಿಶ್ವ ಪರಂಪರೆಯ ಚೋಳ ಗ್ರಾನೈಟ್ ಅದ್ಭುತ · ತಂಜಾವೂರು",
    originHistory: "ಕ್ರಿ.ಶ. 1010 ರಲ್ಲಿ ರಾಜರಾಜ ಚೋಳ I ನಿರ್ಮಿಸಿದ ಪೆರುವುಡೈಯಾರ್ ಕೋವಿಲ್ ಚೋಳ ವಾಸ್ತುಶಿಲ್ಪದ ಶಿಖರವಾಗಿದೆ.",
    timeline: [{ year: "1010 CE", event: "66 ಮೀಟರ್ ವಿಮಾನ (Vimana) ಮತ್ತು ತಮಿಳು ಶಾಸನಗಳ ಪೂರ್ಣಗೊಳಿಸುವಿಕೆ." }],
    architecturalSignificance: "ಗಾರೆ ಇಲ್ಲದೆ ಜೋಡಿಸಲಾದ ಗ್ರಾನೈಟ್ ಕಲ್ಲುಗಳು ಮತ್ತು ಭೂಕಂಪ ನಿರೋಧಕ ವಿನ್ಯಾಸ.",
    culturalImportance: "ತಮಿಳು ಸಂಗೀತ, ನೃತ್ಯ ಮತ್ತು ಕಂಚಿನ ಶಿಲ್ಪಕಲೆಯ ಕೇಂದ್ರ.",
    interestingFacts: ["ನಂದಿ ಮಂಟಪದಲ್ಲಿ ಬೃಹತ್ ಏಕಶಿಲಾ ನಂದಿ ವಿಗ್ರಹವಿದೆ."],
    audioScript: "ತಂಜಾವೂರಿನ ಪೆರುವುಡೈಯಾರ್ ಕೋವಿಲ್‌ಗೆ ಸ್ವಾಗತ. 1010 ರಲ್ಲಿ ರಾಜರಾಜ ಚೋಳರು ಕಟ್ಟಿಸಿದ 66 ಮೀಟರ್ ಗ್ರಾನೈಟ್ ವಿಮಾನವು ಅಪೂರ್ವ ವಾಸ್ತುಕಲೆಯಾಗಿದೆ.",
    preservedTerms: ["Peruvudaiyar Kovil", "Rajaraja Chola I", "Vimana"],
    status: "approved",
  },
  {
    id: "HQ-BRIHAD-01:ur",
    recordId: "HQ-BRIHAD-01",
    lang: "ur",
    title: "برہدیسوارا عظیم مندر (پیرووڈیار کوول)",
    subtitle: "یونیسکو عالمی ثقافتی ورثہ چولا گرینائٹ شاہکار · تنجاور",
    originHistory:
      "1010 عیسوی میں شہنشاہ راج راجا چولا اول کے عہد میں مکمل ہونے والا پیرووڈیار کوول (Peruvudaiyar Kovil) جنوبی ہند کی چولا سلطنت کے فنِ تعمیر اور انجینئرنگ کا عظیم شاہکار ہے۔",
    timeline: [
      { year: "1003–1010 عیسوی", event: "شاہی معمار کنجرا ملن کی نگرانی میں بغیر گارے کے پتھروں کی تعمیر۔" },
      { year: "1010 عیسوی", event: "66 میٹر بلند ومانا (Vimana) کی تکمیل اور تمل کتبوں کا نقش۔" },
      { year: "1987 عیسوی", event: "یونیسکو عالمی ثقافتی ورثے میں شمولیت۔" },
    ],
    architecturalSignificance:
      "ایک لاکھ تیس ہزار ٹن سے زائد گرینائٹ پتھروں کو بغیر کسی مسالے کے انٹرلاکنگ اصول پر جوڑا گیا ہے اور دوہری دیواروں والا گربھ گرہا (Karbagraham) زلزلوں سے محفوظ رکھتا ہے۔",
    culturalImportance:
      "یہ کمپلیکس تمل موسیقی، رقص، کانسے کی مجسمہ سازی اور شہری نظم و نسق کا اہم مرکز رہا ہے۔",
    interestingFacts: [
      "دیواروں پر کندہ تمل کتبوں میں کاریگروں اور موسیقاروں کے نام و مشاہرے محفوظ ہیں۔",
      "نندی منڈپم میں یک سنگی نندی کا مجسمہ سورج کے محور پر واقع ہے۔",
    ],
    audioScript:
      "تنجاور کے پیرووڈیار کوول میں خوش آمدید۔ 1010 عیسوی میں راج راجا چولا اول کا تعمیر کردہ یہ 66 میٹر بلند ومانا بغیر گارے کے پتھروں کی جڑت سے بنایا گیا ہے۔",
    preservedTerms: ["Peruvudaiyar Kovil", "Rajaraja Chola I", "Vimana", "Karbagraham"],
    status: "approved",
  },
  {
    id: "HQ-BRIHAD-01:sa",
    recordId: "HQ-BRIHAD-01",
    lang: "sa",
    title: "बृहदीश्वरमहामन्दिरम् (पेरुवुडैयार् कोविल्)",
    subtitle: "युनेस्को विश्वपरम्परास्थानम् · तञ्जावूर्",
    originHistory: "१०१० ईसवीयाब्दे राजराजचोलप्रथमेन निर्मितम् इदं राजराजेश्वरमन्दिरं चोलशिल्पकलायाः शिखरम् अस्ति।",
    timeline: [{ year: "१०१० ई.", event: "६६ मीटर-उन्नतस्य विमानस्य (Vimana) कलशप्रतिष्ठा।" }],
    architecturalSignificance: "चूर्णलेपनं विना प्रस्तरबन्धनेन निर्मितं द्विभित्तिकं गर्भगृहम् (Karbagraham)।",
    culturalImportance: "तमिळ्सङ्गीत-नाट्य-ताम्रमूर्तिकलानां प्रमुखं केन्द्रम्।",
    interestingFacts: ["शिलालेखेषु शिल्पिनां वेतनानि सविस्तरं लिखितानि सन्ति।"],
    audioScript: "तञ्जावूरस्थे पेरुवुडैयार् कोविल् मध्ये स्वागतम्। १०१० तमे वर्षे राजराजचोलेन निर्मितम् इदं शिलामन्दिरं अद्वितीयम् अस्ति।",
    preservedTerms: ["Peruvudaiyar Kovil", "Rajaraja Chola I", "Vimana", "Karbagraham"],
    status: "approved",
  },

  // 2. Meenakshi Amman Temple (HQ-MEENAKSHI-02)
  {
    id: "HQ-MEENAKSHI-02:en",
    recordId: "HQ-MEENAKSHI-02",
    lang: "en",
    title: "Meenakshi Amman Temple & Thousand Pillar Hall",
    subtitle: "Historic Temple City Core · Madurai, Tamil Nadu",
    originHistory:
      "Referenced in Sangam Tamil literature over two millennia ago, the present granite concentric citadel was expanded by Pandya rulers and 16th–17th century Madurai Nayak kings around Goddess Meenakshi and Sundareswarar.",
    timeline: [
      { year: "Sangam Era", event: "Earliest literary mentions of Kadamba forest shrine in ancient Madurai (Koodal)." },
      { year: "12th–14th c.", event: "Pandya kings construct the towering eastern outer Gopuram gates." },
      { year: "1560–1650 CE", event: "Viswanatha Nayak & Thirumalai Nayak build concentric streets, Ayirakkal Mandapam (Thousand Pillar Hall), and Pudu Mandapam." },
    ],
    architecturalSignificance:
      "Twelve polychrome tiered Gopurams (gateway towers, up to 52m high), Golden Lotus Tank (Potramarai Kulam), and the 985-pillar Ayirakkal Mandapam containing carved musical stone columns.",
    culturalImportance:
      "Madurai itself grew radiating outward from Potramarai Kulam; Chithirai Thiruvizha unites millions across urban Tamil society each spring.",
    interestingFacts: [
      "Gentle tapping on the 22 granite musical pillars inside Ayirakkal Mandapam produces distinct Carnatic swara notes.",
      "Every cardinal street around the temple reflects classic Silpa Shastra mandala city planning.",
    ],
    audioScript:
      "Welcome to the Madurai Meenakshi Amman Temple. Rising around the Sacred Golden Lotus Tank, Potramarai Kulam, its towering polychrome Gopurams anchor Madurai's living Silpa Shastra street grid.",
    preservedTerms: ["Meenakshi Amman", "Gopuram", "Potramarai Kulam", "Ayirakkal Mandapam", "Chithirai Thiruvizha", "Sangam"],
    status: "approved",
  },
  {
    id: "HQ-MEENAKSHI-02:ta",
    recordId: "HQ-MEENAKSHI-02",
    lang: "ta",
    title: "அருள்மிகு மீனாட்சி சுந்தரேசுவரர் திருக்கோயில்",
    subtitle: "ஆயிரங்கால் மண்டபம் மற்றும் பொற்றாமரைக் குளம் · மதுரை",
    originHistory:
      "சங்க இலக்கியங்களில் 'கூடல்' எனப் போற்றப்படும் பழம்பெரும் மதுரையின் மையமாக, பாண்டியர் மற்றும் மதுரை நாயக்க மன்னர்களால் விரிவாக்கப்பட்ட மாபெரும் கோயில் நகரமாகும்.",
    timeline: [
      { year: "சங்க காலம்", event: "கடம்பவனத்தில் அமைந்த ஆதி வழிபாட்டுத் தலம் குறித்த தமிழ் இலக்கியப் பதிவுகள்." },
      { year: "12–14ஆம் நூற்றாண்டு", event: "பாண்டிய மன்னர்களின் இராஜகோபுரக் கட்டுமானம்." },
      { year: "1560–1650", event: "விசுவநாத நாயக்கர், திருமலை நாயக்கர் காலத்தில் ஆயிரங்கால் மண்டபம் மற்றும் புது மண்டபம் அமைக்கப்பட்டது." },
    ],
    architecturalSignificance:
      "12 பிரம்மாண்ட வண்ணக் கோபுரங்கள் (Gopuram), பொற்றாமரைக் குளம் (Potramarai Kulam), மற்றும் 985 சிற்பத் தூண்களுடன் கூடிய ஆயிரங்கால் மண்டபம் (Ayirakkal Mandapam).",
    culturalImportance:
      "சித்திரைத் திருவிழா (Chithirai Thiruvizha) மதுரையின் நகர்ப்புற சமூக ஒற்றுமையையும் பண்டைய தமிழ் வழிபாட்டு மரபையும் வெளிப்படுத்துகிறது.",
    interestingFacts: [
      "ஆயிரங்கால் மண்டபத்தின் இசைத் தூண்களைத் தட்டினால் கர்நாடக சங்கீத ஸ்வரங்கள் ஒலிக்கும்.",
      "மதுரையின் ஆடி, சித்திரை, மாசி வீதிகள் சிற்ப சாஸ்திர மண்டல அமைப்பில் அமைந்துள்ளன.",
    ],
    audioScript:
      "மதுரை மீனாட்சி அம்மன் திருக்கோயிலுக்கு நல்வரவு. பொற்றாமரைக் குளத்தைச் சுற்றி வானுயர நிற்கும் கோபுரங்களும் ஆயிரங்கால் மண்டப இசைத் தூண்களும் மதுரையின் ஈராயிரம் ஆண்டு பாரம்பரியத்தைப் பேசுகின்றன.",
    preservedTerms: ["Potramarai Kulam", "Ayirakkal Mandapam", "Gopuram", "Chithirai Thiruvizha"],
    status: "approved",
  },
  {
    id: "HQ-MEENAKSHI-02:hi",
    recordId: "HQ-MEENAKSHI-02",
    lang: "hi",
    title: "मीनाक्षी अम्मन मंदिर एवं सहस्र स्तंभ मंडप",
    subtitle: "ऐतिहासिक मंदिर नगरी · मदुरै, तमिलनाडु",
    originHistory: "संगम तमिल साहित्य में वर्णित प्राचीन मदुरै के केंद्र में पांड्य और मदुरै नायक शासकों द्वारा विस्तारित भव्य मंदिर परिसर।",
    timeline: [
      { year: "संगम युग", event: "प्राचीन कूडल नगर के साहित्यिक उल्लेख।" },
      { year: "16वीं–17वीं सदी", event: "आइराक्कल मंडपम (सहस्र स्तंभ कक्ष) और विशाल गोपुरम का विस्तार।" },
    ],
    architecturalSignificance: "12 रंगीन गोपुरम (Gopuram), पोत्रामराई कुलम (स्वर्ण कमल सरोवर) और संगीतमय ग्रेनाइट स्तंभ।",
    culturalImportance: "मदुरै शहर के चित्तराई उत्सव और जीवंत तमिल भक्ति परंपरा का केंद्र।",
    interestingFacts: ["मंदिर परिसर में बने संगीतमय स्तंभों से अलग-अलग स्वर निकलते हैं।"],
    audioScript: "मदुरै के मीनाक्षी अम्मन मंदिर में आपका स्वागत है। इसके भव्य गोपुरम और पोत्रामराई कुलम सरोवर दक्षिण भारतीय वास्तुकला के अनुपम उदाहरण हैं।",
    preservedTerms: ["Gopuram", "Potramarai Kulam", "Ayirakkal Mandapam"],
    status: "approved",
  },

  // 3. Shore Temple (HQ-SHORE-03)
  {
    id: "HQ-SHORE-03:en",
    recordId: "HQ-SHORE-03",
    lang: "en",
    title: "Shore Temple & Pancha Rathas",
    subtitle: "8th-Century Pallava Coastal Complex · Mamallapuram",
    originHistory:
      "Commissioned by Pallava ruler Narasimhavarman II (Rajasimha, c. 700–728 CE) overlooking the Bay of Bengal, this is among South India's earliest structural stone temples rather than rock-cut caves.",
    timeline: [
      { year: "630–668 CE", event: "Mahendravarman & Narasimhavarman I carve Pancha Rathas monoliths." },
      { year: "700–728 CE", event: "Rajasimha builds the twin-spired Shore Temple facing sea winds." },
      { year: "2004 CE", event: "Post-tsunami excavation reveals sunken Pallava stepways and granite breakwaters." },
    ],
    architecturalSignificance:
      "Twin stepped Charnockite granite Vimanas sheltering both Vishnu (Anantasayana) and Shiva shrines, cushioned from ocean waves by semi-submerged boulder groyne walls.",
    culturalImportance:
      "Served as an ancient maritime landmark ('Seven Pagodas') guiding Pallava merchant fleets across Southeast Asia.",
    interestingFacts: [
      "During coastal erosion storms, surviving outer stone walls trapped wind-blown sand that sheltered the inner carvings for centuries.",
    ],
    audioScript:
      "You are scanning the Shore Temple at Mamallapuram, built around 700 CE by Rajasimha Pallava. Look eastward toward the Bay of Bengal where submerged rock breakwaters still soften ocean waves.",
    preservedTerms: ["Rajasimha Pallava", "Mamallapuram", "Pancha Rathas", "Vimana", "Charnockite"],
    status: "approved",
  },
  {
    id: "HQ-SHORE-03:ta",
    recordId: "HQ-SHORE-03",
    lang: "ta",
    title: "கடற்கரைக் கோயில் மற்றும் பஞ்ச ரதங்கள்",
    subtitle: "8-ஆம் நூற்றாண்டு பல்லவர் துறைமுகக் கலைத்தளம் · மாமல்லபுரம்",
    originHistory:
      "கி.பி. 700–728 வாக்கில் இராஜசிம்ம பல்லவனால் வங்காள விரிகுடாக் கரையில் கட்டப்பட்ட பழமையான கட்டுமானக் கருங்கல் கோயிலாகும்.",
    timeline: [
      { year: "கி.பி. 700–728", event: "இராஜசிம்ம பல்லவன் இரட்டை விமானக் கடற்கரைக் கோயிலை எழுப்பினான்." },
      { year: "2004", event: "கடல்கோளுக்குப் பின் பழைய பல்லவர் படிகளும் அலைதடுப்புக் கற்களும் கண்டறியப்பட்டன." },
    ],
    architecturalSignificance: "கடல் உப்புக் காற்றைத் தாங்கும் சார்னோக்கைட் கருங்கல் கட்டுமானமும் இரட்டை விமானங்களும்.",
    culturalImportance: "பல்லவர் காலக் கடல் வணிகர்களுக்கும் தென்கிழக்காசியத் தொடர்புகளுக்கும் வழிகாட்டும் கலங்கரை அடையாளமாக இருந்தது.",
    interestingFacts: ["பஞ்ச ரதங்கள் ஒரே மலையைக் குடைந்து செதுக்கப்பட்ட ஒற்றைக்கல் தேர்கள் ஆகும்."],
    audioScript: "மாமல்லபுரம் கடற்கரைக் கோயிலுக்கு நல்வரவு. கி.பி. 700-இல் இராஜசிம்ம பல்லவனால் கட்டப்பட்ட இவ்வாலயம் கடல் அலைகளைத் தாங்கி நிற்கிறது.",
    preservedTerms: ["Rajasimha", "Mamallapuram", "Pancha Rathas", "Vimana"],
    status: "approved",
  },

  // 4. Hampi Stone Chariot (HQ-HAMPI-04)
  {
    id: "HQ-HAMPI-04:en",
    recordId: "HQ-HAMPI-04",
    lang: "en",
    title: "Vittala Stone Chariot & Ranga Mandapa",
    subtitle: "Vijayanagara Imperial Precinct · Hampi, Karnataka",
    originHistory:
      "Constructed during the golden reign of Krishnadevaraya (c. 1513–1529 CE), this Garuda shrine sculpted as a temple chariot represents Vijayanagara sculptural mastery.",
    timeline: [
      { year: "c. 1513–1529 CE", event: "Commissioned by Emperor Krishnadevaraya near the Tungabhadra Bazaar." },
      { year: "1565 CE", event: "Partially damaged after the Battle of Talikota; conservation led by ASI." },
    ],
    architecturalSignificance:
      "Built of fitted granite blocks artfully joints-hidden to resemble a monolithic chariot, accompanied by the 56 Saregama musical colonnade inside Ranga Mandapa.",
    culturalImportance: "Immortalized as an emblem of Indian heritage stonework on the Rs. 50 banknote.",
    interestingFacts: [
      "The carved granite chariot wheels could originally turn slowly on central rock axles before historic stabilization.",
    ],
    audioScript: "Standing before the Stone Chariot of Hampi's Vittala Temple, built under Krishnadevaraya. Although it looks carved from a single boulder, master builders interlocked precision granite slabs.",
    preservedTerms: ["Krishnadevaraya", "Vittala", "Ranga Mandapa", "Vijayanagara", "Hampi"],
    status: "approved",
  },
  {
    id: "HQ-HAMPI-04:ta",
    recordId: "HQ-HAMPI-04",
    lang: "ta",
    title: "ஹம்பி விட்டலர் கல் தேர் மற்றும் இசைத் தூண்கள்",
    subtitle: "விஜயநகரப் பேரரசு வளாகம் · ஹம்பி, கர்நாடகா",
    originHistory: "கி.பி. 16-ஆம் நூற்றாண்டில் பேரரசர் கிருஷ்ணதேவராயர் காலத்தில் துங்கபத்ரா நதிக்கரையில் கட்டப்பட்ட கருட சந்நிதியாகும்.",
    timeline: [{ year: "கி.பி. 1513–1529", event: "கிருஷ்ணதேவராயர் காலத்தில் இரங்க மண்டபமும் கல் தேரும் அமைக்கப்பட்டன." }],
    architecturalSignificance: "ஒற்றைக் கல்லால் ஆனது போலத் தோன்றும் துல்லியமான கற்பலகை இணைப்பும் 56 இசைத் தூண்களும்.",
    culturalImportance: "இந்தியக் கற்சிற்பக் கலையின் பெருமையைப் பறைசாற்றும் சின்னமாக திகழ்கிறது.",
    interestingFacts: ["பழங்காலத்தில் இக்கல் தேரின் சக்கரங்கள் சுழலக்கூடிய அச்சுகளில் அமைக்கப்பட்டிருந்தன."],
    audioScript: "ஹம்பி விட்டலர் கல் தேருக்கு நல்வரவு. கிருஷ்ணதேவராயர் காலத்தில் செதுக்கப்பட்ட இக்கல் தேர் நுட்பமான கற்கள் இணைப்புக் கலையாகும்.",
    preservedTerms: ["Krishnadevaraya", "Vittala", "Hampi"],
    status: "approved",
  },

  // 5. Ramanathaswamy Corridor (HQ-RAMESWARAM-05)
  {
    id: "HQ-RAMESWARAM-05:en",
    recordId: "HQ-RAMESWARAM-05",
    lang: "en",
    title: "Ramanathaswamy Temple Pillared Corridor",
    subtitle: "World's Longest Ornate Temple Prakaram · Rameswaram",
    originHistory:
      "Celebrated in Tevaram hymns by Tamil Nayanmar saints, the sweeping 1,212-pillar outer corridor was completed under Muthuramalinga Sethupathi and Ramanathapuram patrons.",
    timeline: [
      { year: "7th–9th c. CE", event: "Appar and Sambandar compose classical Tamil Tevaram hymns here." },
      { year: "1740–1770 CE", event: "Massive Third Prakaram pillared colonnades completed in island sandstone." },
    ],
    architecturalSignificance:
      "Running 197m east-west and 133m north-south, 1,212 carved granite columns align in vanishing-point perspective with passive sea-breeze cross-ventilation.",
    culturalImportance: "Housing 22 sacred Theertham sweet-water wells inside a saline coral island geology.",
    interestingFacts: [
      "Looking down the Third Prakaram shows unbroken alignment across nearly two hundred meters of carved lintels.",
    ],
    audioScript: "Explore Rameswaram's Third Prakaram corridor — 1,212 carved pillars engineered to funnel cooling Gulf of Mannar sea breezes.",
    preservedTerms: ["Prakaram", "Tevaram", "Ramanathaswamy", "Theertham", "Sethupathi"],
    status: "approved",
  },
  {
    id: "HQ-RAMESWARAM-05:ta",
    recordId: "HQ-RAMESWARAM-05",
    lang: "ta",
    title: "இராமநாதசுவாமி திருக்கோயில் மூன்றாம் பிரகாரம்",
    subtitle: "1,212 தூண்கள் கொண்ட உலகப் புகழ் நடைபாதை · இராமேஸ்வரம்",
    originHistory: "தேவாரப் பாடல் பெற்ற திருத்தலமான இராமேஸ்வரத்தில் சேதுபதி மன்னர்களால் அமைக்கப்பட்ட நீளமான கல் மண்டபப் பிரகாரமாகும்.",
    timeline: [{ year: "கி.பி. 1740–1770", event: "முத்துராமலிங்க சேதுபதி காலத்தில் மூன்றாம் பிரகாரத் தூண்கள் அமைக்கப்பட்டன." }],
    architecturalSignificance: "1,212 சிற்பத் தூண்கள் நேர்க்கோட்டுக் காட்சி அமைப்பிலும் கடற்காற்றைக் கடத்தும் முறையிலும் கட்டப்பட்டுள்ளன.",
    culturalImportance: "உப்புக் கடல் நடுவே 22 நன்னீர் தீர்த்தக் கிணறுகளைக் கொண்ட அற்புதத் திருத்தலம்.",
    interestingFacts: ["197 மீட்டர் நீளத்திற்கு ஒரே நேர்க்கோட்டில் தூண்கள் அமைக்கப்பட்டுள்ளன."],
    audioScript: "இராமேஸ்வரம் இராமநாதசுவாமி கோயில் மூன்றாம் பிரகாரத்திற்கு நல்வரவு. 1,212 தூண்கள் வரிசையாக நேர்க்கோட்டில் காட்சியளிக்கின்றன.",
    preservedTerms: ["Prakaram", "Tevaram", "Sethupathi"],
    status: "approved",
  },

  // 6. Gangaikonda Cholapuram (HQ-GANGAI-06)
  {
    id: "HQ-GANGAI-06:en",
    recordId: "HQ-GANGAI-06",
    lang: "en",
    title: "Gangaikonda Cholapuram & Royal Chola Ruins",
    subtitle: "Rajendra Chola I's Capital Temple · Ariyalur, Tamil Nadu",
    originHistory:
      "Built by Rajendra Chola I around 1035 CE to commemorate his expedition to the Ganges delta and establish a new Chola imperial capital.",
    timeline: [
      { year: "1025–1035 CE", event: "Rajendra Chola I consecrates the curved nine-tier Vimana and Cholaganga irrigation tank." },
      { year: "2004 CE", event: "Added to the UNESCO Great Living Chola Temples serial inscription." },
    ],
    architecturalSignificance:
      "Unlike Thanjavur's pyramidal silhouette, its 55m Vimana curves gently inward in concave parabolic poise, casting cooling shadow along the Dwarapala entrance and Chandesanugraha panel.",
    culturalImportance: "Chola metal sculpture reached expressive perfection here; nearby Maligaimedu excavations reveal Chola palace foundations.",
    interestingFacts: [
      "Air drifting through the narrow stone entrance cools rapidly before entering the thick granite sanctum.",
    ],
    audioScript: "Welcome to Gangaikonda Cholapuram, founded by Rajendra Chola I in 1035 CE. Notice the graceful inward curve of its 55-meter Vimana.",
    preservedTerms: ["Gangaikonda Cholapuram", "Rajendra Chola I", "Vimana", "Chandesanugraha"],
    status: "approved",
  },
  {
    id: "HQ-GANGAI-06:ta",
    recordId: "HQ-GANGAI-06",
    lang: "ta",
    title: "கங்கைகொண்ட சோழபுரம் பெருவுடையார் கோயில்",
    subtitle: "முதலாம் இராஜேந்திர சோழன் தலைநகரக் கோயில் · அரியலூர்",
    originHistory: "கி.பி. 1035-இல் முதலாம் இராஜேந்திர சோழன் கங்கைப் படையெடுப்பின் வெற்றியைக் கொண்டாடி உருவாக்கிய புதிய சோழர் தலைநகரக் கோயிலாகும்.",
    timeline: [{ year: "1035 CE", event: "வளைவான 55 மீட்டர் விமானம் மற்றும் சோழகங்கம் ஏரி உருவாக்கம்." }],
    architecturalSignificance: "தஞ்சாவூரின் நேர்கோண விமானத்திற்கு மாறாக மென்மையாக வளைந்த (concave) எழில்மிகு ஸ்ரீ விமானம் கொண்டது.",
    culturalImportance: "சோழர் காலச் செப்புத் திருமேனிகளுக்கும் மாளிகைமேடு அரண்மனை அகழ்வாராய்ச்சிக்கும் புகழ்பெற்றது.",
    interestingFacts: ["சந்தேச அனுக்கிரக மூர்த்தி சிற்பம் உலகப் புகழ் பெற்றது."],
    audioScript: "கங்கைகொண்ட சோழபுரத்திற்கு நல்வரவு. 1035-இல் இராஜேந்திர சோழனால் கட்டப்பட்ட இக்கோயிலின் வளைவான விமானம் தனித்துவம் மிக்கது.",
    preservedTerms: ["Gangaikonda Cholapuram", "Rajendra Chola I", "Vimana"],
    status: "approved",
  },
];

export function normalizeQrCodeInput(rawInput) {
  let raw = String(rawInput || "").trim();
  if (!raw) return "";
  // JSON QR payload: {"qrCode": "HP-QR-..."} or {"id": "HQ-..."}
  if (raw.startsWith("{")) {
    try {
      const obj = JSON.parse(raw);
      raw = String(obj.qrCode || obj.code || obj.heritageId || obj.id || "").trim();
    } catch (_) {}
  }
  // URI or deep-link formats: heritagepulse://qr/HP-QR-..., https://.../qr?code=HP-QR-...
  if (raw.includes("://") || raw.includes("/")) {
    try {
      const u = new URL(raw.startsWith("http") || raw.startsWith("heritagepulse") ? raw : `https://hp.local/${raw}`);
      const qCode = u.searchParams.get("code") || u.searchParams.get("qr") || u.searchParams.get("id");
      if (qCode) return qCode.trim().toUpperCase();
      const parts = u.pathname.split("/").filter(Boolean);
      if (parts.length) return parts[parts.length - 1].trim().toUpperCase();
    } catch (_) {
      const parts = raw.split("/").filter(Boolean);
      if (parts.length) return parts[parts.length - 1].trim().toUpperCase();
    }
  }
  return raw.toUpperCase();
}

export function getLanguageMeta(code) {
  const clean = String(code || "en").toLowerCase().split("-")[0];
  return SUPPORTED_LANGUAGES.find((l) => l.code === clean) || SUPPORTED_LANGUAGES[1];
}

export function formatHeritageRecordRow(row) {
  return {
    id: row.id,
    qrCode: row.qr_code,
    siteId: row.site_id || null,
    category: row.category,
    city: row.city,
    region: row.region,
    era: row.era,
    lat: row.lat != null ? Number(row.lat) : null,
    lng: row.lng != null ? Number(row.lng) : null,
    imageUrls: JSON.parse(row.image_urls_json || "[]"),
    videoUrls: JSON.parse(row.video_urls_json || "[]"),
    audioUrls: JSON.parse(row.audio_urls_json || "[]"),
    relatedIds: JSON.parse(row.related_ids_json || "[]"),
    scanCount: Number(row.scan_count || 0),
    active: Boolean(row.active ?? 1),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function formatHeritageTranslationRow(row) {
  return {
    id: row.id,
    recordId: row.record_id,
    lang: row.lang,
    title: row.title,
    subtitle: row.subtitle,
    originHistory: row.origin_history,
    timeline: JSON.parse(row.timeline_json || "[]"),
    architecturalSignificance: row.architectural_significance,
    culturalImportance: row.cultural_importance,
    interestingFacts: JSON.parse(row.interesting_facts_json || "[]"),
    audioScript: row.audio_script,
    preservedTerms: JSON.parse(row.preserved_terms_json || "[]"),
    status: row.status || "approved",
    reviewerId: row.reviewer_id || null,
    updatedAt: row.updated_at,
  };
}

/**
 * Translates a source Heritage translation row into any target language via Cloudflare Workers AI
 * while strictly preserving Tamil / historical proper nouns in preservedTerms.
 */
export async function translateHeritageWithAi({ env, sourceTranslation, targetLang }) {
  const langMeta = getLanguageMeta(targetLang);
  if (!sourceTranslation) throw new Error("Source translation missing");
  if (langMeta.code === sourceTranslation.lang) return { ...sourceTranslation, translatedByAi: false };

  const preserved = Array.isArray(sourceTranslation.preservedTerms) ? sourceTranslation.preservedTerms : [];
  let result = null;
  let translatedByAi = false;

  if (env?.AI) {
    try {
      const sysPrompt =
        `You are a museum curator & expert historical translator. Translate the provided JSON into ${langMeta.name} (${langMeta.nativeName}, ${langMeta.script} script). ` +
        `CRITICAL RULE: Preserve authentic Tamil/Sanskrit/historical proper nouns verbatim or in brackets where natural: ${preserved.join(", ")}. ` +
        `Output ONLY valid strict JSON with exact keys: title, subtitle, originHistory, architecturalSignificance, culturalImportance, interestingFacts (array of strings), audioScript (concise 2-sentence narration), timeline (array of {year, event}).`;

      const aiResp = await Promise.race([
        env.AI.run("@cf/meta/llama-3.1-8b-instruct-fast", {
          messages: [
            { role: "system", content: sysPrompt },
            {
              role: "user",
              content: JSON.stringify({
                title: sourceTranslation.title,
                subtitle: sourceTranslation.subtitle,
                originHistory: sourceTranslation.originHistory,
                architecturalSignificance: sourceTranslation.architecturalSignificance,
                culturalImportance: sourceTranslation.culturalImportance,
                interestingFacts: sourceTranslation.interestingFacts,
                audioScript: sourceTranslation.audioScript,
                timeline: sourceTranslation.timeline,
              }),
            },
          ],
          max_tokens: 720,
          temperature: 0.2,
        }),
        new Promise((_, rej) => setTimeout(() => rej(new Error("AI_TRANSLATE_TIMEOUT")), 12000)),
      ]);

      let parsed = null;
      if (aiResp?.response && typeof aiResp.response === "object" && !Array.isArray(aiResp.response)) {
        parsed = aiResp.response;
      }
      const rawText = String(aiResp?.choices?.[0]?.message?.content ?? (typeof aiResp?.response === "string" ? aiResp.response : "")).trim();
      if (!parsed && rawText) {
        const cleaned = rawText.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
        try {
          parsed = JSON.parse(cleaned);
        } catch (_) {
          const i = cleaned.indexOf("{");
          const j = cleaned.lastIndexOf("}");
          if (i >= 0 && j > i) parsed = JSON.parse(cleaned.slice(i, j + 1));
        }
      }
      if (parsed && typeof parsed === "object" && parsed.title) {
        result = {
          recordId: sourceTranslation.recordId,
          lang: langMeta.code,
          title: String(parsed.title || sourceTranslation.title),
          subtitle: String(parsed.subtitle || sourceTranslation.subtitle),
          originHistory: String(parsed.originHistory || sourceTranslation.originHistory),
          timeline: Array.isArray(parsed.timeline) ? parsed.timeline : sourceTranslation.timeline,
          architecturalSignificance: String(parsed.architecturalSignificance || sourceTranslation.architecturalSignificance),
          culturalImportance: String(parsed.culturalImportance || sourceTranslation.culturalImportance),
          interestingFacts: Array.isArray(parsed.interestingFacts) ? parsed.interestingFacts.map(String) : sourceTranslation.interestingFacts,
          audioScript: String(parsed.audioScript || sourceTranslation.audioScript),
          preservedTerms: preserved,
          status: "ai_generated",
        };
        translatedByAi = true;
      }
    } catch (_) {}
  }

  // Honest deterministic glossary fallback when no cloud AI binding is available
  if (!result) {
    result = {
      recordId: sourceTranslation.recordId,
      lang: langMeta.code,
      title: `${sourceTranslation.title} [${langMeta.nativeName}]`,
      subtitle: `${sourceTranslation.subtitle} · ${langMeta.name} Draft`,
      originHistory: sourceTranslation.originHistory,
      timeline: sourceTranslation.timeline,
      architecturalSignificance: sourceTranslation.architecturalSignificance,
      culturalImportance: sourceTranslation.culturalImportance,
      interestingFacts: sourceTranslation.interestingFacts,
      audioScript: sourceTranslation.audioScript,
      preservedTerms: preserved,
      status: "pending_review",
    };
  }

  return { ...result, translatedByAi };
}

/**
 * Live External Weather Forecast from Open-Meteo (explicitly labeled as external_weather_forecast).
 */
export async function fetchLiveOpenMeteoWeather(lat, lng) {
  const cleanLat = Number.isFinite(Number(lat)) ? Number(lat) : 10.7828;
  const cleanLng = Number.isFinite(Number(lng)) ? Number(lng) : 79.1318;
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${cleanLat}&longitude=${cleanLng}` +
    `&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_direction_10m,surface_pressure,weather_code` +
    `&hourly=temperature_2m,precipitation_probability,precipitation,relative_humidity_2m&forecast_days=1&timezone=auto`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" }, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const cur = data.current || {};
    const hourlyTimes = data.hourly?.time || [];
    const hourlyTemp = data.hourly?.temperature_2m || [];
    const hourlyRainProb = data.hourly?.precipitation_probability || [];
    const hourlyRain = data.hourly?.precipitation || [];
    const hourlyHum = data.hourly?.relative_humidity_2m || [];
    const forecast = hourlyTimes.slice(0, 12).map((time, idx) => ({
      time: String(time).slice(11, 16),
      tempC: hourlyTemp[idx] ?? null,
      rainProbPct: hourlyRainProb[idx] ?? 0,
      rainMm: hourlyRain[idx] ?? 0,
      humidityPct: hourlyHum[idx] ?? null,
    }));
    const warnings = [];
    if (Number(cur.temperature_2m) >= 35) warnings.push({ level: "warning", title: "High Stone Thermal Stress Risk", detail: `Ambient forecast ${cur.temperature_2m}°C may raise granite deck heat.` });
    if (forecast.some((f) => Number(f.rainProbPct) >= 55 || Number(f.rainMm) >= 2)) warnings.push({ level: "advisory", title: "Monsoon / Slippery Corridor Advisory", detail: "Prepare sheltered stepwell/fresco diversion signage." });
    return {
      ok: true,
      source: "open-meteo",
      sourceLabel: "External Weather Forecast (Open-Meteo)",
      fetchedAt: new Date().toISOString(),
      coords: { lat: cleanLat, lng: cleanLng },
      current: {
        temperatureC: cur.temperature_2m ?? null,
        humidityPct: cur.relative_humidity_2m ?? null,
        rainfallMm: cur.precipitation ?? 0,
        windSpeedKmh: cur.wind_speed_10m ?? null,
        windDirectionDeg: cur.wind_direction_10m ?? null,
        pressureHpa: cur.surface_pressure ?? null,
        weatherCode: cur.weather_code ?? 0,
      },
      warnings,
      hourlyForecast: forecast,
    };
  } catch (err) {
    return {
      ok: false,
      source: "open-meteo",
      sourceLabel: "External Weather Forecast Unavailable",
      error: err?.message || "Weather feed unavailable",
      fetchedAt: new Date().toISOString(),
      coords: { lat: cleanLat, lng: cleanLng },
      current: null,
      warnings: [],
      hourlyForecast: [],
    };
  } finally {
    clearTimeout(t);
  }
}
