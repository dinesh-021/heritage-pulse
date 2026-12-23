import 'dart:math' as math;
import '../models/models.dart';
import 'local_decision_engine.dart';

/// Complete built-in offline dataset and on-device helper so every key feature
/// (Guide, Map, QR Scan, Damage Report, Admin QR, Chatbot, and SOS) works
/// cleanly without an internet connection.
class OfflineSeed {
  static List<Map<String, dynamic>> rawMonuments() => [
        {
          'id': 'brihad-heritage-01',
          'name': 'Brihadisvara Great Temple',
          'nameTa': 'பெருவுடையார் கோயில் (தஞ்சாவூர்)',
          'city': 'Thanjavur',
          'region': 'Tamil Nadu',
          'descriptionEn':
              '1,000-year-old Chola stone temple with cool shaded halls and a rainwater stepwell.',
          'descriptionTa':
              '1,000 ஆண்டு பழமையான சோழர் கருங்கல் கோயில் மற்றும் குளிர்ந்த படிக்கிணறு வளாகம்.',
          'historyEn':
              'Built around 1010 CE by King Rajaraja Chola I using fitted granite stones without cement.',
          'historyTa':
              'கி.பி. 1010-இல் முதலாம் இராஜராஜ சோழனால் சிமெண்ட் இன்றி கருங்கற்களைப் பூட்டி கட்டப்பட்டது.',
          'architectureEn':
              '66-meter tall stone tower, shaded inner hallway, wall paintings, and a cool water stepwell.',
          'architectureTa':
              '66 மீட்டர் கோபுரம், குளிர்ந்த உள் மண்டபம், சுவர் ஓவியங்கள் மற்றும் படிக்கிணறு.',
          'accessibilityEn':
              'Flat stone ramp at North Main Gate. Wheelchairs and drinking water are near the main gate.',
          'weather': {'tempC': 30.2, 'condition': 'Clear (Offline)', 'humidityPct': 58},
          'recommendedTimes': ['06:30 AM – 09:30 AM (Cool & Quiet)', '04:30 PM – 06:00 PM (Cool Breeze)'],
          'festivals': [
            {'name': 'Chithirai Festival', 'month': 'April', 'expectedLoad': 'Busy'},
            {'name': 'Sathaya Vizha', 'month': 'November', 'expectedLoad': 'Busy'},
          ],
          'entryFeeInr': 40,
          'lat': 10.7828,
          'lng': 79.1318,
          'imageKey': 'brihadisvara',
          'emergencyPhone': '112',
        },
        {
          'id': 'mahabalipuram-shore-02',
          'name': 'Shore Temple',
          'nameTa': 'மாமல்லபுரம் கடற்கரைக் கோயில்',
          'city': 'Mamallapuram',
          'region': 'Tamil Nadu',
          'descriptionEn': '8th-century sea-facing granite temple built by Pallava kings.',
          'descriptionTa': '8-ஆம் நூற்றாண்டு பல்லவர் கடற்கரைக் கருங்கல் கோயில்.',
          'historyEn': 'Built around 700 CE by King Rajasimha Pallava overlooking the Bay of Bengal.',
          'historyTa': 'கி.பி. 700-இல் இராஜசிம்ம பல்லவனால் கடற்கரையில் கட்டப்பட்டது.',
          'architectureEn': 'Twin stone towers built to withstand sea wind and waves.',
          'architectureTa': 'கடற்காற்றையும் அலைகளையும் தாங்கும் இரட்டைக் கருங்கல் கோபுரங்கள்.',
          'accessibilityEn': 'Paved walkway from West Gate with shaded rest benches.',
          'weather': {'tempC': 31.0, 'condition': 'Sea Breeze (Offline)', 'humidityPct': 70},
          'recommendedTimes': ['06:00 AM – 08:30 AM', '05:00 PM – 06:30 PM'],
          'festivals': [
            {'name': 'Mamallapuram Dance Festival', 'month': 'Jan–Feb', 'expectedLoad': 'Medium'},
          ],
          'entryFeeInr': 40,
          'lat': 12.6165,
          'lng': 80.1993,
          'imageKey': 'shore_temple',
          'emergencyPhone': '112',
        },
        {
          'id': 'hampi-chariot-03',
          'name': 'Hampi Stone Chariot',
          'nameTa': 'ஹம்பி கல் தேர் வளாகம்',
          'city': 'Hampi',
          'region': 'Karnataka',
          'descriptionEn': 'Famous 16th-century carved stone chariot and musical pillar hall.',
          'descriptionTa': '16-ஆம் நூற்றாண்டு கல் தேர் மற்றும் இசைத் தூண் மண்டபம்.',
          'historyEn': 'Expanded around 1513 CE under King Krishnadevaraya near the Tungabhadra river.',
          'historyTa': 'கி.பி. 1513-இல் கிருஷ்ணதேவராயர் காலத்தில் கட்டப்பட்டது.',
          'architectureEn': 'Carved stone chariot and 56 musical stone pillars that make musical notes when tapped.',
          'architectureTa': 'கல் தேர் மற்றும் தட்டினால் இசை ஒலிக்கும் 56 தூண்கள்.',
          'accessibilityEn': 'Battery cart available from Kamalapura gate; flat courtyard.',
          'weather': {'tempC': 32.5, 'condition': 'Sunny (Offline)', 'humidityPct': 40},
          'recommendedTimes': ['07:00 AM – 10:00 AM', '04:00 PM – 06:00 PM'],
          'festivals': [
            {'name': 'Hampi Utsav', 'month': 'November', 'expectedLoad': 'Busy'},
          ],
          'entryFeeInr': 40,
          'lat': 15.3422,
          'lng': 76.4748,
          'imageKey': 'hampi_chariot',
          'emergencyPhone': '112',
        },
      ];

  static List<Map<String, dynamic>> rawZones() => [
        {
          'id': 'main-gopuram',
          'monumentId': 'brihad-heritage-01',
          'name': 'Main Tower Gate',
          'nameTa': 'பிரதான கோபுர வாயில்',
          'nodeId': 'ROUTER-ZONE-01',
          'capacity': 90,
          'occupancy': 38,
          'temperatureC': 30.5,
          'humidityPct': 52,
          'co2Ppm': 560,
          'noiseDb': 64,
          'vibrationG': 0.03,
          'stressScore': 42,
          'recoveryLocked': false,
          'bleMinor': 1,
          'sheltered': true,
          'coords': {'x': 18, 'y': 50, 'lat': 10.7828, 'lng': 79.1318},
          'exitGate': {'id': 'EXIT-NORTH', 'name': 'North Main Gate'},
          'ancientScience': {
            'title': 'Cool Wind Entry',
            'solarNote': 'Morning sun lights the center pathway around 6:20 AM.',
            'hydrologyNote': 'Stone floor channels rainwater into side tanks.',
          },
        },
        {
          'id': 'nandi-courtyard',
          'monumentId': 'brihad-heritage-01',
          'name': 'Nandi Courtyard',
          'nameTa': 'நந்தி முற்றம்',
          'nodeId': 'ROUTER-ZONE-02',
          'capacity': 140,
          'occupancy': 68,
          'temperatureC': 31.8,
          'humidityPct': 55,
          'co2Ppm': 600,
          'noiseDb': 70,
          'vibrationG': 0.04,
          'stressScore': 50,
          'recoveryLocked': false,
          'bleMinor': 2,
          'sheltered': false,
          'coords': {'x': 46, 'y': 50, 'lat': 10.7829, 'lng': 79.1322},
          'exitGate': {'id': 'EXIT-NORTH', 'name': 'North Main Gate'},
          'ancientScience': {
            'title': 'Open Sun Courtyard',
            'solarNote': 'Best for photos in early morning or late afternoon.',
            'hydrologyNote': 'Sloped floor drains rain directly to storage tanks.',
          },
        },
        {
          'id': 'inner-sanctum',
          'monumentId': 'brihad-heritage-01',
          'name': 'Inner Hall',
          'nameTa': 'உள் மண்டபம் (கருவறை)',
          'nodeId': 'ROUTER-ZONE-03',
          'capacity': 45,
          'occupancy': 32,
          'temperatureC': 29.2,
          'humidityPct': 73,
          'co2Ppm': 1050,
          'noiseDb': 60,
          'vibrationG': 0.04,
          'stressScore': 76,
          'recoveryLocked': false,
          'bleMinor': 3,
          'sheltered': true,
          'coords': {'x': 76, 'y': 34, 'lat': 10.7831, 'lng': 79.1326},
          'exitGate': {'id': 'EXIT-SOUTH', 'name': 'South Stepwell Gate'},
          'ancientScience': {
            'title': 'Thick Stone Cooling',
            'solarNote': 'Double stone walls keep out harsh sun heat.',
            'hydrologyNote': 'Natural lime walls keep stone dry and safe.',
          },
        },
        {
          'id': 'fresco-hall',
          'monumentId': 'brihad-heritage-01',
          'name': 'Painting Wall Hall',
          'nameTa': 'சுவரோவிய மண்டபம்',
          'nodeId': 'ROUTER-ZONE-04',
          'capacity': 45,
          'occupancy': 18,
          'temperatureC': 27.8,
          'humidityPct': 67,
          'co2Ppm': 700,
          'noiseDb': 50,
          'vibrationG': 0.02,
          'stressScore': 52,
          'recoveryLocked': false,
          'bleMinor': 4,
          'sheltered': true,
          'coords': {'x': 74, 'y': 74, 'lat': 10.7826, 'lng': 79.1325},
          'exitGate': {'id': 'EXIT-EAST', 'name': 'East Garden Exit'},
          'ancientScience': {
            'title': 'Shaded Art Corridor',
            'solarNote': 'Deep stone roof protects ancient wall colors.',
            'hydrologyNote': 'Raised stone base blocks ground dampness.',
          },
        },
        {
          'id': 'stepwell-pavilion',
          'monumentId': 'brihad-heritage-01',
          'name': 'Cool Stepwell Hall',
          'nameTa': 'படிக்கிணறு குளிர் மண்டபம்',
          'nodeId': 'ROUTER-ZONE-05',
          'capacity': 75,
          'occupancy': 14,
          'temperatureC': 26.2,
          'humidityPct': 60,
          'co2Ppm': 510,
          'noiseDb': 46,
          'vibrationG': 0.02,
          'stressScore': 26,
          'recoveryLocked': false,
          'bleMinor': 5,
          'sheltered': true,
          'coords': {'x': 46, 'y': 82, 'lat': 10.7824, 'lng': 79.1321},
          'exitGate': {'id': 'EXIT-SOUTH', 'name': 'South Stepwell Gate'},
          'ancientScience': {
            'title': 'Natural Water Cooler',
            'solarNote': 'Stays 4°C cooler than the sunny courtyard.',
            'hydrologyNote': 'Stores rainwater to cool the nearby stone area.',
          },
        },
      ];

  static List<Map<String, dynamic>> rawArtisans() => [
        {
          'id': 'ART-01',
          'name': 'Swamimalai Bronze Craft Guild',
          'craft': 'Hand-cast Bronze Statues',
          'stall': 'South Gate Craft Stall #02',
          'village': 'Swamimalai, Thanjavur',
          'fairPriceMinInr': 3800,
          'fairPriceMaxInr': 14500,
          'signedToken': 'ART-01:GI-TN-SWM-2008:OFFLINE-VERIFIED',
          'story': 'Traditional lost-wax bronze makers certified with Government GI tag.',
        },
        {
          'id': 'ART-02',
          'name': 'Kamakshi Tanjore Art Studio',
          'craft': '22k Gold-Leaf Tanjore Paintings',
          'stall': 'East Courtyard Stall #05',
          'village': 'Thanjavur',
          'fairPriceMinInr': 4500,
          'fairPriceMaxInr': 18000,
          'signedToken': 'ART-02:GI-TN-TJP-2007:OFFLINE-VERIFIED',
          'story': 'Authentic natural-stone and gold-foil paintings made by local families.',
        },
        {
          'id': 'ART-03',
          'name': 'Annamalai Handloom Silks',
          'craft': 'Handwoven Silk Sarees',
          'stall': 'North Gate Market #11',
          'village': 'Kumbakonam',
          'fairPriceMinInr': 7200,
          'fairPriceMaxInr': 28000,
          'signedToken': 'ART-03:GI-TN-KNC-2005:OFFLINE-VERIFIED',
          'story': 'Pure handloom silk woven without powerlooms.',
        },
      ];

  static List<Map<String, dynamic>> rawPhotoSpots() => [
        {'id': 'spot-nandi-shadow', 'zoneId': 'nandi-courtyard', 'name': 'Nandi & Tall Tower View', 'queue': ['Group-A1']},
        {'id': 'spot-stepwell-arch', 'zoneId': 'stepwell-pavilion', 'name': 'Stepwell Stone Arches', 'queue': []},
      ];

  static List<Map<String, dynamic>> rawFacts() => [
        {
          'id': 'FACT-01',
          'claim': 'secret gold vault under Nandi',
          'verdict': 'RUMOR (FALSE)',
          'officialFact': 'Scans show solid stone foundation blocks under Nandi. There is no public gold vault.',
        },
        {
          'id': 'FACT-02',
          'claim': 'VIP skip-line ticket sold outside gate',
          'verdict': 'SCAM WARNING',
          'officialFact': 'Official entry tickets are Rs 40 only via the gate counter or QR pass.',
        },
      ];

  static List<Map<String, dynamic>> rawHeritageQrRecords() => [
        {
          'id': 'HQ-BRIHAD-01',
          'qrCode': 'HP-QR-BRIHAD-01',
          'siteId': 'brihad-heritage-01',
          'category': 'temples',
          'city': 'Thanjavur',
          'region': 'Tamil Nadu',
          'era': '1010 CE · Chola Period',
          'lat': 10.7828,
          'lng': 79.1318,
          'imageUrls': ['assets/monuments/brihadisvara.jpg'],
          'scanCount': 428,
          'relatedSites': [
            {'id': 'HQ-GANGAI-06', 'qrCode': 'HP-QR-GANGAI-06', 'title': 'Gangaikonda Cholapuram', 'city': 'Ariyalur'},
            {'id': 'HQ-MEENAKSHI-02', 'qrCode': 'HP-QR-MEENAKSHI-02', 'title': 'Meenakshi Amman Temple', 'city': 'Madurai'},
            {'id': 'HQ-SHORE-03', 'qrCode': 'HP-QR-SHORE-03', 'title': 'Shore Temple', 'city': 'Mamallapuram'},
          ],
          'translations': [
            {
              'id': 'HQ-BRIHAD-01:en',
              'recordId': 'HQ-BRIHAD-01',
              'lang': 'en',
              'title': 'Brihadisvara Great Temple',
              'subtitle': '1,000-Year-Old Chola Stone Temple · Thanjavur',
              'originHistory':
                  'King Rajaraja Chola I finished this grand temple in 1010 CE. Workers stacked huge granite stones together so tightly that no cement was needed.',
              'timeline': [
                {'year': '1003–1010 CE', 'event': 'Built by King Rajaraja Chola I and master builder Kunjara Mallan.'},
                {'year': '1010 CE', 'event': 'Gold top pot placed on the 66-meter tower. Tamil stone records carved on walls.'},
                {'year': '1987 CE', 'event': 'Named a UNESCO World Heritage Site.'},
              ],
              'architecturalSignificance':
                  'Over 130,000 tons of stone fit together like puzzle blocks. Inside the tall tower is a hollow space that keeps the building light, cool, and safe in earthquakes.',
              'culturalImportance':
                  'It served as a center for Tamil music, dance, bronze art, and daily town life.',
              'interestingFacts': [
                'Stone walls list the exact names and pay of musicians, dancers, and builders.',
                'The giant Nandi statue in front was carved from one single rock.',
                'Hidden wall paintings from 1,000 years ago survive inside the shaded outer hall.',
              ],
              'audioScript':
                  'Welcome to Brihadisvara Great Temple in Thanjavur, finished in 1010 CE. Look up at the 66-meter stone tower built without cement—the hollow inside keeps it cool and strong.',
              'preservedTerms': ['Peruvudaiyar Kovil', 'Rajaraja Chola I', 'Vimana', 'Nandi'],
              'status': 'approved',
            },
            {
              'id': 'HQ-BRIHAD-01:ta',
              'recordId': 'HQ-BRIHAD-01',
              'lang': 'ta',
              'title': 'பெருவுடையார் திருக்கோயில் (பிரகதீஸ்வரர் ஆலயம்)',
              'subtitle': '1,000 ஆண்டு பழமையான சோழர் கோயில் · தஞ்சாவூர்',
              'originHistory':
                  'கி.பி. 1010-இல் முதலாம் இராஜராஜ சோழனால் கட்டப்பட்ட இவ்வாலயம், சிமெண்ட் இன்றி கருங்கற்களை ஒன்றோடு ஒன்று பூட்டி கட்டப்பட்ட அதிசயக் கட்டுமானமாகும்.',
              'timeline': [
                {'year': 'கி.பி. 1003–1010', 'event': 'முதலாம் இராஜராஜ சோழன் தலைமையில் கருங்கல் கட்டுமானம்.'},
                {'year': 'கி.பி. 1010', 'event': '66 மீட்டர் கோபுரத்தின் மேல் பொன் கலசம் வைக்கப்பட்டது.'},
                {'year': '1987', 'event': 'யுனெஸ்கோ உலகப் பாரம்பரியச் சின்னமாக அறிவிக்கப்பட்டது.'},
              ],
              'architecturalSignificance':
                  '1.3 லட்சம் டன் கருங்கற்கள் காரை இன்றி கட்டப்பட்டுள்ளன. உள்ளீடு காலியான இரட்டைச் சுவர் கோயிலைக் குளிர்ச்சியாகவும் பாதுகாப்பாகவும் வைக்கிறது.',
              'culturalImportance':
                  'தமிழ் இசை, நடனம், செப்புச் சிலைகள் மற்றும் கோயில் நிர்வாகத்தின் வாழும் வரலாறாக விளங்குகிறது.',
              'interestingFacts': [
                'சுவர்களில் கலைஞர்கள் மற்றும் பணியாளர்களின் பெயர்கள் தமிழில் செதுக்கப்பட்டுள்ளன.',
                'முன்புறம் உள்ள பெரிய நந்தி ஒரே கல்லால் செதுக்கப்பட்டது.',
              ],
              'audioScript':
                  'தஞ்சாவூர் பெருவுடையார் கோயிலுக்கு நல்வரவு. கி.பி. 1010-இல் கட்டப்பட்ட இந்த 66 மீட்டர் கோபுரம் சிமெண்ட் இன்றி கற்களைப் பூட்டி கட்டப்பட்டது.',
              'preservedTerms': ['Peruvudaiyar Kovil', 'Rajaraja Chola I', 'Vimana'],
              'status': 'approved',
            },
            {
              'id': 'HQ-BRIHAD-01:hi',
              'recordId': 'HQ-BRIHAD-01',
              'lang': 'hi',
              'title': 'बृहदेश्वर मंदिर (तंजावुर)',
              'subtitle': '1,000 साल पुराना चोल पत्थर मंदिर',
              'originHistory': '1010 ईस्वी में राजा राजराज चोल प्रथम ने इसे बिना सीमेंट के पत्थरों को जोड़कर बनवाया था।',
              'timeline': [
                {'year': '1010 ईस्वी', 'event': '66 मीटर ऊँचा मुख्य शिखर और शिलालेख पूरे हुए।'},
                {'year': '1987', 'event': 'यूनेस्को विश्व धरोहर घोषित।'},
              ],
              'architecturalSignificance': 'बिना गारे के पत्थरों की मजबूत जुड़ाई और अंदर ठंडी दोहरी दीवारें।',
              'culturalImportance': 'तमिल संगीत, नृत्य और कांस्य कला का प्रमुख केंद्र।',
              'interestingFacts': ['दीवारों पर कलाकारों के नाम और वेतन आज भी लिखे हैं।'],
              'audioScript': 'तंजावुर के बृहदेश्वर मंदिर में स्वागत है। 1010 ईस्वी में बना यह 66 मीटर ऊँचा मंदिर बिना सीमेंट के पत्थरों से बना है।',
              'preservedTerms': ['Rajaraja Chola I', 'Vimana'],
              'status': 'approved',
            },
          ],
        },
        {
          'id': 'HQ-MEENAKSHI-02',
          'qrCode': 'HP-QR-MEENAKSHI-02',
          'siteId': 'brihad-heritage-01',
          'category': 'temples',
          'city': 'Madurai',
          'region': 'Tamil Nadu',
          'era': '6th c. BCE – 17th c. CE',
          'lat': 9.9195,
          'lng': 78.1193,
          'imageUrls': ['assets/monuments/meenakshi.jpg'],
          'scanCount': 389,
          'relatedSites': [
            {'id': 'HQ-BRIHAD-01', 'qrCode': 'HP-QR-BRIHAD-01', 'title': 'Brihadisvara Great Temple', 'city': 'Thanjavur'},
            {'id': 'HQ-RAMESWARAM-05', 'qrCode': 'HP-QR-RAMESWARAM-05', 'title': 'Rameswaram Corridor', 'city': 'Rameswaram'},
          ],
          'translations': [
            {
              'id': 'HQ-MEENAKSHI-02:en',
              'recordId': 'HQ-MEENAKSHI-02',
              'lang': 'en',
              'title': 'Meenakshi Amman Temple',
              'subtitle': 'Colorful Towers & Musical Hall · Madurai',
              'originHistory': 'Mentioned in ancient Tamil poems over 2,000 years ago and expanded by Pandya and Nayak rulers.',
              'timeline': [
                {'year': '12th–14th c.', 'event': 'Tall outer gateway towers built by Pandya kings.'},
                {'year': '1560–1650 CE', 'event': 'Thousand Pillar Hall and Golden Lotus Tank expanded.'},
              ],
              'architecturalSignificance': 'Features 12 colorful towers up to 52m high, the Golden Lotus Pond, and 985 carved pillars.',
              'culturalImportance': 'The city of Madurai is laid out in rings around this temple and celebrates Chithirai Festival here.',
              'interestingFacts': ['Musical stone pillars inside the hall play different notes when tapped gently.'],
              'audioScript': 'Welcome to Madurai Meenakshi Temple. Look at the colorful gateway towers, the Golden Lotus Pond, and the musical stone pillars.',
              'preservedTerms': ['Gopuram', 'Potramarai Kulam', 'Ayirakkal Mandapam'],
              'status': 'approved',
            },
            {
              'id': 'HQ-MEENAKSHI-02:ta',
              'recordId': 'HQ-MEENAKSHI-02',
              'lang': 'ta',
              'title': 'மதுரை மீனாட்சி அம்மன் திருக்கோயில்',
              'subtitle': 'ஆயிரங்கால் மண்டபம் மற்றும் பொற்றாமரைக் குளம் · மதுரை',
              'originHistory': 'சங்க காலத்திலிருந்து புகழ்பெற்ற மதுரையின் மையமாக பாண்டிய மற்றும் நாயக்க மன்னர்களால் விரிவாக்கப்பட்டது.',
              'timeline': [
                {'year': '1560–1650', 'event': 'ஆயிரங்கால் மண்டபம் மற்றும் கோபுரங்கள் அமைக்கப்பட்டன.'},
              ],
              'architecturalSignificance': '12 வண்ணக் கோபுரங்கள், பொற்றாமரைக் குளம் மற்றும் இசைத் தூண்கள்.',
              'culturalImportance': 'சித்திரைத் திருவிழா மதுரையின் பெருமையை வெளிப்படுத்துகிறது.',
              'interestingFacts': ['இசைத் தூண்களைத் தட்டினால் இசை ஸ்வரங்கள் ஒலிக்கும்.'],
              'audioScript': 'மதுரை மீனாட்சி அம்மன் கோயிலுக்கு நல்வரவு. பொற்றாமரைக் குளமும் ஆயிரங்கால் மண்டபமும் இதன் சிறப்பாகும்.',
              'preservedTerms': ['Gopuram', 'Potramarai Kulam'],
              'status': 'approved',
            },
          ],
        },
        {
          'id': 'HQ-SHORE-03',
          'qrCode': 'HP-QR-SHORE-03',
          'siteId': 'mahabalipuram-shore-02',
          'category': 'heritage_sites',
          'city': 'Mamallapuram',
          'region': 'Tamil Nadu',
          'era': '700–728 CE · Pallava Period',
          'lat': 12.6165,
          'lng': 80.1993,
          'imageUrls': ['assets/monuments/shore_temple.jpg'],
          'scanCount': 276,
          'relatedSites': [
            {'id': 'HQ-BRIHAD-01', 'qrCode': 'HP-QR-BRIHAD-01', 'title': 'Brihadisvara Great Temple', 'city': 'Thanjavur'},
          ],
          'translations': [
            {
              'id': 'HQ-SHORE-03:en',
              'recordId': 'HQ-SHORE-03',
              'lang': 'en',
              'title': 'Shore Temple & Five Chariots',
              'subtitle': 'Seaside Stone Temple · Mamallapuram',
              'originHistory': 'Built around 700 CE by King Rajasimha Pallava facing the Bay of Bengal.',
              'timeline': [
                {'year': '700–728 CE', 'event': 'Twin-tower Shore Temple built on the coast.'},
                {'year': '2004 CE', 'event': 'Old underwater rock steps and wave walls uncovered.'},
              ],
              'architecturalSignificance': 'Built with hard coastal granite and rock wave-breakers to protect against salty sea waves.',
              'culturalImportance': 'Sailors used these towers as a sea landmark along the coast.',
              'interestingFacts': ['Windblown sand buried and protected the inner stone carvings for centuries.'],
              'audioScript': 'Welcome to Shore Temple in Mamallapuram, built around 700 CE facing the sea.',
              'preservedTerms': ['Rajasimha', 'Mamallapuram', 'Pancha Rathas'],
              'status': 'approved',
            },
            {
              'id': 'HQ-SHORE-03:ta',
              'recordId': 'HQ-SHORE-03',
              'lang': 'ta',
              'title': 'மாமல்லபுரம் கடற்கரைக் கோயில்',
              'subtitle': 'பல்லவர் கடற்கரைக் கலைத்தளம்',
              'originHistory': 'கி.பி. 700 வாக்கில் இராஜசிம்ம பல்லவனால் கடற்கரையில் கட்டப்பட்டது.',
              'timeline': [{'year': 'கி.பி. 700', 'event': 'இரட்டை கோபுர கடற்கரைக் கோயில் கட்டப்பட்டது.'}],
              'architecturalSignificance': 'கடல் உப்புக் காற்றைத் தாங்கும் கற்கட்டுமானம்.',
              'culturalImportance': 'பண்டைய கடல் வணிகர்களுக்கு வழிகாட்டியாக இருந்தது.',
              'interestingFacts': ['பஞ்ச ரதங்கள் ஒரே மலையில் செதுக்கப்பட்டவை.'],
              'audioScript': 'மாமல்லபுரம் கடற்கரைக் கோயிலுக்கு நல்வரவு.',
              'preservedTerms': ['Mamallapuram', 'Pancha Rathas'],
              'status': 'approved',
            },
          ],
        },
        {
          'id': 'HQ-HAMPI-04',
          'qrCode': 'HP-QR-HAMPI-04',
          'siteId': 'hampi-chariot-03',
          'category': 'ancient_cities',
          'city': 'Hampi',
          'region': 'Karnataka',
          'era': '1513–1565 CE · Vijayanagara',
          'lat': 15.3422,
          'lng': 76.4748,
          'imageUrls': ['assets/monuments/hampi_chariot.jpg'],
          'scanCount': 312,
          'relatedSites': [
            {'id': 'HQ-BRIHAD-01', 'qrCode': 'HP-QR-BRIHAD-01', 'title': 'Brihadisvara Great Temple', 'city': 'Thanjavur'},
          ],
          'translations': [
            {
              'id': 'HQ-HAMPI-04:en',
              'recordId': 'HQ-HAMPI-04',
              'lang': 'en',
              'title': 'Hampi Stone Chariot',
              'subtitle': 'Carved Chariot & Musical Hall · Hampi',
              'originHistory': 'Built under King Krishnadevaraya around 1513 CE near the Tungabhadra river.',
              'timeline': [{'year': '1513–1529 CE', 'event': 'Stone chariot and musical hall constructed.'}],
              'architecturalSignificance': 'Fitted stone blocks look like one single rock, next to 56 musical stone pillars.',
              'culturalImportance': 'Featured on India’s 50-rupee banknote as a symbol of stone art.',
              'interestingFacts': ['Its stone wheels could originally spin slowly on stone axles.'],
              'audioScript': 'Welcome to the Stone Chariot at Vittala Temple in Hampi, built under King Krishnadevaraya.',
              'preservedTerms': ['Hampi', 'Vittala', 'Krishnadevaraya'],
              'status': 'approved',
            },
            {
              'id': 'HQ-HAMPI-04:ta',
              'recordId': 'HQ-HAMPI-04',
              'lang': 'ta',
              'title': 'ஹம்பி கல் தேர் மற்றும் இசைத் தூண்கள்',
              'subtitle': 'விஜயநகர வளாகம் · ஹம்பி',
              'originHistory': '16-ஆம் நூற்றாண்டில் கிருஷ்ணதேவராயர் காலத்தில் கட்டப்பட்டது.',
              'timeline': [{'year': '1513–1529', 'event': 'கல் தேர் மற்றும் இசைத் தூண் மண்டபம் கட்டப்பட்டது.'}],
              'architecturalSignificance': 'ஒற்றைக் கல் போன்ற கற்கள் இணைப்பும் 56 இசைத் தூண்களும்.',
              'culturalImportance': 'இந்திய 50 ரூபாய் தாளில் இச்சின்னம் உள்ளது.',
              'interestingFacts': ['முன்பு இதன் சக்கரங்கள் சுழலும் வகையில் இருந்தன.'],
              'audioScript': 'ஹம்பி கல் தேருக்கு நல்வரவு.',
              'preservedTerms': ['Hampi', 'Vittala'],
              'status': 'approved',
            },
          ],
        },
        {
          'id': 'HQ-RAMESWARAM-05',
          'qrCode': 'HP-QR-RAMESWARAM-05',
          'siteId': 'brihad-heritage-01',
          'category': 'temples',
          'city': 'Rameswaram',
          'region': 'Tamil Nadu',
          'era': '12th–17th c. CE',
          'lat': 9.2881,
          'lng': 79.3174,
          'imageUrls': ['assets/monuments/rameswaram.jpg'],
          'scanCount': 245,
          'relatedSites': [
            {'id': 'HQ-MEENAKSHI-02', 'qrCode': 'HP-QR-MEENAKSHI-02', 'title': 'Meenakshi Amman Temple', 'city': 'Madurai'},
          ],
          'translations': [
            {
              'id': 'HQ-RAMESWARAM-05:en',
              'recordId': 'HQ-RAMESWARAM-05',
              'lang': 'en',
              'title': 'Rameswaram Pillared Corridor',
              'subtitle': 'World’s Longest Temple Hallway · Rameswaram',
              'originHistory': 'Famous for its long shaded walkways lined with 1,212 carved pillars.',
              'timeline': [{'year': '1740–1770 CE', 'event': 'Long outer pillared corridor completed.'}],
              'architecturalSignificance': '197 meters long with 1,212 columns placed in a straight line to pull cool sea air inside.',
              'culturalImportance': 'Has 22 sweet-water wells inside a sea island.',
              'interestingFacts': ['Stand at one end and look down almost 200 meters of perfectly aligned stone pillars.'],
              'audioScript': 'Welcome to Rameswaram Temple’s long pillared corridor, featuring 1,212 carved stone pillars.',
              'preservedTerms': ['Rameswaram', 'Prakaram'],
              'status': 'approved',
            },
          ],
        },
        {
          'id': 'HQ-GANGAI-06',
          'qrCode': 'HP-QR-GANGAI-06',
          'siteId': 'brihad-heritage-01',
          'category': 'artifacts',
          'city': 'Gangaikonda Cholapuram',
          'region': 'Tamil Nadu',
          'era': '1035 CE · Rajendra Chola I',
          'lat': 11.2057,
          'lng': 79.4488,
          'imageUrls': ['assets/monuments/gangaikonda.jpg'],
          'scanCount': 198,
          'relatedSites': [
            {'id': 'HQ-BRIHAD-01', 'qrCode': 'HP-QR-BRIHAD-01', 'title': 'Brihadisvara Great Temple', 'city': 'Thanjavur'},
          ],
          'translations': [
            {
              'id': 'HQ-GANGAI-06:en',
              'recordId': 'HQ-GANGAI-06',
              'lang': 'en',
              'title': 'Gangaikonda Cholapuram',
              'subtitle': 'Rajendra Chola’s Royal Temple · Ariyalur',
              'originHistory': 'Built by King Rajendra Chola I around 1035 CE for his new Chola capital.',
              'timeline': [{'year': '1035 CE', 'event': '55-meter curved stone tower and giant lake completed.'}],
              'architecturalSignificance': 'Its 55-meter stone tower gently curves inward and cools air passing into the main hall.',
              'culturalImportance': 'Known for Chola bronze sculptures and nearby palace ruins.',
              'interestingFacts': ['Cool breeze drops in temperature as it passes the narrow stone entrance.'],
              'audioScript': 'Welcome to Gangaikonda Cholapuram, built by Rajendra Chola I in 1035 CE.',
              'preservedTerms': ['Gangaikonda Cholapuram', 'Rajendra Chola I'],
              'status': 'approved',
            },
          ],
        },
      ];

  static Map<String, dynamic> offlinePackMap() => {
        'site': {
          'id': 'brihad-heritage-01',
          'name': 'Brihadisvara Great Temple',
          'offlinePackVersion': '2026.3-offline',
        },
        'monuments': rawMonuments(),
        'zones': rawZones(),
        'artisans': rawArtisans(),
        'verifiedFacts': rawFacts(),
        'photoSpots': rawPhotoSpots(),
        'heritageQrRecords': rawHeritageQrRecords(),
      };

  /// Curated offline nearby points (places, stays, shops, food, first-aid, water, gates)
  /// so Offline Map & Search always give useful local stops around major hubs and user coordinates.
  static List<NearbyPlaceModel> offlineNearbyAround(double lat, double lng, double radiusKm) {
    final baseHubs = <({String id, String name, String cat, String sub, double lat, double lng, String addr, bool sheltered})>[
      // Thanjavur cluster
      (id: 'OFF-TJ-1', name: 'Brihadisvara Great Temple', cat: 'tourist', sub: 'Historic Temple', lat: 10.7828, lng: 79.1318, addr: 'Membalam, Thanjavur', sheltered: true),
      (id: 'OFF-TJ-2', name: 'Stepwell Cooling Hall & Water Point', cat: 'tourist', sub: 'Shaded Rest & Water', lat: 10.7824, lng: 79.1321, addr: 'South Gate Inside', sheltered: true),
      (id: 'OFF-TJ-3', name: 'North Gate First-Aid & Help Desk', cat: 'tourist', sub: 'Medical & SOS Post', lat: 10.7834, lng: 79.1319, addr: 'North Main Gate', sheltered: true),
      (id: 'OFF-TJ-4', name: 'Thanjavur Palace & Art Gallery', cat: 'tourist', sub: 'Museum', lat: 10.7924, lng: 79.1376, addr: 'East Main St, Thanjavur', sheltered: true),
      (id: 'OFF-TJ-5', name: 'Hotel Sangam Thanjavur', cat: 'hotel', sub: 'Hotel & Stay', lat: 10.7689, lng: 79.1235, addr: 'Trichy Rd, Thanjavur', sheltered: true),
      (id: 'OFF-TJ-6', name: 'Poompuhar Craft & Silk Market', cat: 'shop', sub: 'Handicrafts', lat: 10.7848, lng: 79.1342, addr: 'Gandhiji Rd, Thanjavur', sheltered: true),
      (id: 'OFF-TJ-7', name: 'Sathars / Vasantha Bhavan Dining', cat: 'food', sub: 'South Indian Food', lat: 10.7862, lng: 79.1354, addr: 'Membalam Rd, Thanjavur', sheltered: true),
      // Madurai cluster
      (id: 'OFF-MD-1', name: 'Meenakshi Amman Temple', cat: 'tourist', sub: 'Historic Temple', lat: 9.9195, lng: 78.1193, addr: 'Madurai Main', sheltered: true),
      (id: 'OFF-MD-2', name: 'Thirumalai Nayakkar Mahal', cat: 'tourist', sub: 'Palace', lat: 9.9151, lng: 78.1237, addr: 'Panthadi, Madurai', sheltered: true),
      (id: 'OFF-MD-3', name: 'Madurai Craft Bazaar', cat: 'shop', sub: 'Handloom & Crafts', lat: 9.9207, lng: 78.1208, addr: 'East Chitrai St', sheltered: true),
      (id: 'OFF-MD-4', name: 'Murugan Idli & Family Dining', cat: 'food', sub: 'Dining', lat: 9.9182, lng: 78.1211, addr: 'West Tower St, Madurai', sheltered: true),
      (id: 'OFF-MD-5', name: 'Heritage Residency Madurai', cat: 'hotel', sub: 'Hotel & Stay', lat: 9.9252, lng: 78.1145, addr: 'Melur Rd, Madurai', sheltered: true),
      // Mamallapuram cluster
      (id: 'OFF-MM-1', name: 'Shore Temple', cat: 'tourist', sub: 'Historic Temple', lat: 12.6165, lng: 80.1993, addr: 'Beach Rd, Mamallapuram', sheltered: false),
      (id: 'OFF-MM-2', name: 'Five Rathas Stone Chariots', cat: 'tourist', sub: 'Rock Carvings', lat: 12.6090, lng: 80.1895, addr: 'Mamallapuram', sheltered: false),
      (id: 'OFF-MM-3', name: 'Stone Carving Artisan Market', cat: 'shop', sub: 'Stone Crafts', lat: 12.6152, lng: 80.1942, addr: 'East Raja St', sheltered: true),
      (id: 'OFF-MM-4', name: 'Mamallapuram Beach Rest Stay', cat: 'hotel', sub: 'Hotel & Stay', lat: 12.6180, lng: 80.1965, addr: 'Othavadai St', sheltered: true),
      // Hampi cluster
      (id: 'OFF-HM-1', name: 'Vittala Stone Chariot', cat: 'tourist', sub: 'Historic Site', lat: 15.3422, lng: 76.4748, addr: 'Hampi, Karnataka', sheltered: false),
      (id: 'OFF-HM-2', name: 'Virupaksha Temple & Bazaar', cat: 'tourist', sub: 'Historic Temple', lat: 15.3350, lng: 76.4600, addr: 'Hampi Bazaar', sheltered: true),
      (id: 'OFF-HM-3', name: 'Hampi Riverfront Stay', cat: 'hotel', sub: 'Stay', lat: 15.3320, lng: 76.4680, addr: 'Kamalapura Rd', sheltered: true),
    ];

    final out = <NearbyPlaceModel>[];
    for (final h in baseHubs) {
      final dKm = LocalDecisionEngine.haversineKm(lat, lng, h.lat, h.lng) ?? 999.0;
      if (dKm <= math.max(radiusKm, 25.0)) {
        final tr = _travel(dKm);
        out.add(NearbyPlaceModel(
          id: h.id,
          name: h.name,
          category: h.cat,
          subcategory: h.sub,
          lat: h.lat,
          lng: h.lng,
          distanceKm: dKm,
          distanceLabel: tr.$1,
          walkMinutes: tr.$2,
          autoMinutes: tr.$3,
          carMinutes: tr.$4,
          address: h.addr,
          sheltered: h.sheltered,
          source: 'offline_cache',
        ));
      }
    }

    // If the user is outside those 4 clusters (e.g. another city offline), still generate safe local stops
    // from nearby cached zones/hubs or show nearest heritage monuments sorted by distance.
    if (out.isEmpty) {
      for (final h in baseHubs.take(6)) {
        final dKm = LocalDecisionEngine.haversineKm(lat, lng, h.lat, h.lng) ?? 0.5;
        final tr = _travel(dKm);
        out.add(NearbyPlaceModel(
          id: h.id,
          name: h.name,
          category: h.cat,
          subcategory: '${h.sub} (Saved Offline)',
          lat: h.lat,
          lng: h.lng,
          distanceKm: dKm,
          distanceLabel: tr.$1,
          walkMinutes: tr.$2,
          autoMinutes: tr.$3,
          carMinutes: tr.$4,
          address: h.addr,
          sheltered: h.sheltered,
          source: 'offline_cache',
        ));
      }
    }
    out.sort((a, b) => (a.distanceKm ?? 9999).compareTo(b.distanceKm ?? 9999));
    return out;
  }

  static (String, int, int, int) _travel(double dKm) {
    final road = dKm * 1.25;
    final label = dKm < 1 ? '${(dKm * 1000).round()} m' : '${dKm.toStringAsFixed(1)} km';
    final walk = ((road / 4.6) * 60).round().clamp(1, 300);
    final auto = (((road / 24.0) * 60).round() + 2).clamp(2, 240);
    final car = (((road / 33.0) * 60).round() + 3).clamp(3, 240);
    return (label, walk, auto, car);
  }

  /// Smart offline Q&A so chatbot works even with zero internet.
  static String answerOfflineQuestion(
    String query, {
    required String lang,
    required List<ZoneModel> zones,
    required List<MonumentModel> monuments,
    required List<HeritageQrRecordModel> qrRecords,
  }) {
    final q = query.toLowerCase().trim();
    final isTa = lang == 'ta';

    if (q.contains('sos') || q.contains('help') || q.contains('emergency') || q.contains('accident') || q.contains('உதவி')) {
      return isTa
          ? 'அவசர உதவிக்கு: கீழே உள்ள பாதுகாப்பு (Safety) பக்கத்தில் சிவப்பு SOS பொத்தானை அழுத்தவும் அல்லது 112-ஐ அழைக்கவும். அருகிலுள்ள வெளியேற்ற வாயில்: North Main Gate & South Stepwell Gate.'
          : 'For fast help: open the Safety tab and tap the red SOS button. It saves your GPS, opens SMS alert, or lets you call 112. Nearest exits: North Main Gate & South Stepwell Gate.';
    }
    if (q.contains('quiet') || q.contains('crowd') || q.contains('cool') || q.contains('busy') || q.contains('கூட்டம்')) {
      final sorted = [...zones]..sort((a, b) => a.stressScore.compareTo(b.stressScore));
      if (sorted.isNotEmpty) {
        final best = sorted.first;
        return isTa
            ? 'இப்போது மிகவும் அமைதியான & குளிர்ச்சியான இடம்: ${best.nameTa} (${best.stressScore}% கூட்டம்). வாயில்: ${best.exitGateName ?? 'South Stepwell Gate'}.'
            : 'Quietest and coolest spot right now: ${best.name} (${best.stressScore}% busy). Best exit nearby: ${best.exitGateName ?? 'South Stepwell Gate'}.';
      }
    }
    if (q.contains('ticket') || q.contains('fee') || q.contains('price') || q.contains('டிக்கெட்')) {
      return isTa
          ? 'அதிகாரப்பூர்வ நுழைவுக் கட்டணம்: ₹40 (இந்தியப் பார்வையாளர்கள்). Plan பகுதியில் ஆஃப்லைன் QR பாஸ் பெறலாம்.'
          : 'Official entry ticket fee is Rs 40. You can also create a visit pass offline inside the Plan tab.';
    }
    if (q.contains('wheelchair') || q.contains('ramp') || q.contains('elder') || q.contains('senior')) {
      return isTa
          ? 'வடக்கு பிரதான வாயிலில் (North Main Gate) சக்கர நாற்காலி சாய்வுதளம் மற்றும் குடிநீர் வசதி உள்ளது.'
          : 'Step-free wheelchair ramp and drinking water are right at the North Main Gate. Stepwell Pavilion is shaded and flat.';
    }
    if (q.contains('meenakshi') || q.contains('madurai') || q.contains('மீனாட்சி')) {
      final rec = qrRecords.where((r) => r.qrCode.contains('MEENAKSHI')).firstOrNull;
      final tr = rec?.translationFor(lang);
      if (tr != null) return '${tr.title}: ${tr.originHistory} ${tr.architecturalSignificance}';
    }
    if (q.contains('hampi') || q.contains('chariot') || q.contains('ஹம்பி')) {
      final rec = qrRecords.where((r) => r.qrCode.contains('HAMPI')).firstOrNull;
      final tr = rec?.translationFor(lang);
      if (tr != null) return '${tr.title}: ${tr.originHistory} ${tr.architecturalSignificance}';
    }
    if (q.contains('shore') || q.contains('mamallapuram') || q.contains('mahabalipuram')) {
      final rec = qrRecords.where((r) => r.qrCode.contains('SHORE')).firstOrNull;
      final tr = rec?.translationFor(lang);
      if (tr != null) return '${tr.title}: ${tr.originHistory}';
    }
    if (q.contains('chola') || q.contains('cool') || q.contains('brihad') || q.contains('thanjavur') || q.contains('தஞ்சை')) {
      final rec = qrRecords.where((r) => r.qrCode.contains('BRIHAD')).firstOrNull;
      final tr = rec?.translationFor(lang);
      if (tr != null) return '${tr.title}: ${tr.originHistory} ${tr.architecturalSignificance}';
    }

    final mon = monuments.isNotEmpty ? monuments.first : null;
    if (mon != null) {
      return isTa
          ? 'ஆஃப்லைன் வழிகாட்டி (${mon.nameTa}): நுழைவுக் கட்டணம் ₹${mon.entryFeeInr}. சிறந்த நேரம்: காலை 6:30–9:30 & மாலை 4:30–6:00. மேலும் அறிய Scan QR அல்லது Map-ஐப் பார்க்கவும்.'
          : 'Offline Guide (${mon.name}): Entry is Rs ${mon.entryFeeInr}. Best cool hours: 6:30–9:30 AM and 4:30–6:00 PM. Ask me about quiet spots, tickets, wheelchair access, temples, or SOS!';
    }
    return isTa
        ? 'ஆஃப்லைன் வழிகாட்டி தயார்! அமைதியான இடம், டிக்கெட், கோயில் வரலாறு அல்லது SOS பற்றி கேளுங்கள்.'
        : 'Offline guide is ready! Ask about quiet places, ticket prices, temple history, wheelchair ramps, or SOS help.';
  }
}
