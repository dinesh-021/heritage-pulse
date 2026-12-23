import 'dart:collection';
import 'dart:convert';
import 'dart:typed_data';
import 'package:path/path.dart' as p;
import 'package:sqflite/sqflite.dart';

class OfflineDatabase {
  static Database? _db;
  static final LinkedHashMap<String, Uint8List> _tileMemCache = LinkedHashMap<String, Uint8List>();
  static const int _maxMemTiles = 180;

  static Future<Database?> _tryInstance() async {
    try {
      return await instance();
    } catch (_) {
      return null;
    }
  }

  static Future<Database> instance() async {
    if (_db != null) return _db!;
    final dbDir = await getDatabasesPath();
    final path = p.join(dbDir, 'heritagepulse_offline.db');
    _db = await openDatabase(
      path,
      version: 5,
      onCreate: (db, version) async {
        await db.execute('''
          CREATE TABLE offline_packs (
            site_id TEXT PRIMARY KEY,
            version TEXT NOT NULL,
            payload_json TEXT NOT NULL,
            downloaded_at TEXT NOT NULL
          )
        ''');
        await db.execute('''
          CREATE TABLE offline_sos_outbox (
            id TEXT PRIMARY KEY,
            payload_json TEXT NOT NULL,
            created_at TEXT NOT NULL,
            synced INTEGER NOT NULL DEFAULT 0
          )
        ''');
        await db.execute('''
          CREATE TABLE saved_monuments (
            monument_id TEXT PRIMARY KEY,
            saved_at TEXT NOT NULL
          )
        ''');
        await db.execute('''
          CREATE TABLE local_activities (
            id TEXT PRIMARY KEY,
            payload_json TEXT NOT NULL,
            updated_at TEXT NOT NULL
          )
        ''');
        await db.execute('''
          CREATE TABLE cached_heritage_qr (
            qr_code TEXT PRIMARY KEY,
            record_id TEXT NOT NULL,
            payload_json TEXT NOT NULL,
            saved_at TEXT NOT NULL
          )
        ''');
        await db.execute('''
          CREATE TABLE bookmarked_heritage_qr (
            record_id TEXT PRIMARY KEY,
            saved_at TEXT NOT NULL
          )
        ''');
        await _createV4Tables(db);
        await _createV5Tables(db);
      },
      onUpgrade: (db, oldVersion, newVersion) async {
        if (oldVersion < 2) {
          await db.execute('''
            CREATE TABLE IF NOT EXISTS local_activities (
              id TEXT PRIMARY KEY,
              payload_json TEXT NOT NULL,
              updated_at TEXT NOT NULL
            )
          ''');
        }
        if (oldVersion < 3) {
          await db.execute('''
            CREATE TABLE IF NOT EXISTS cached_heritage_qr (
              qr_code TEXT PRIMARY KEY,
              record_id TEXT NOT NULL,
              payload_json TEXT NOT NULL,
              saved_at TEXT NOT NULL
            )
          ''');
          await db.execute('''
            CREATE TABLE IF NOT EXISTS bookmarked_heritage_qr (
              record_id TEXT PRIMARY KEY,
              saved_at TEXT NOT NULL
            )
          ''');
        }
        if (oldVersion < 4) {
          await _createV4Tables(db);
        }
        if (oldVersion < 5) {
          await _createV5Tables(db);
        }
      },
    );
    return _db!;
  }

  static Future<void> _createV5Tables(Database db) async {
    await db.execute('''
      CREATE TABLE IF NOT EXISTS offline_map_regions (
        region_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        center_lat REAL NOT NULL,
        center_lng REAL NOT NULL,
        radius_km REAL NOT NULL,
        zoom_min INTEGER NOT NULL,
        zoom_max INTEGER NOT NULL,
        tile_count INTEGER NOT NULL,
        byte_size INTEGER NOT NULL,
        nearby_json TEXT NOT NULL,
        ai_plan_json TEXT,
        saved_at TEXT NOT NULL
      )
    ''');
    await db.execute('''
      CREATE TABLE IF NOT EXISTS offline_map_tiles (
        tile_key TEXT PRIMARY KEY,
        region_id TEXT NOT NULL,
        z INTEGER NOT NULL,
        x INTEGER NOT NULL,
        y INTEGER NOT NULL,
        bytes BLOB NOT NULL,
        cached_at TEXT NOT NULL
      )
    ''');
    await db.execute('CREATE INDEX IF NOT EXISTS idx_offline_tiles_region ON offline_map_tiles (region_id)');
    await db.execute('CREATE INDEX IF NOT EXISTS idx_offline_tiles_zxy ON offline_map_tiles (z, x, y)');
  }

  static Future<void> _createV4Tables(Database db) async {
    await db.execute('''
      CREATE TABLE IF NOT EXISTS offline_damage_outbox (
        id TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        synced INTEGER NOT NULL DEFAULT 0
      )
    ''');
    await db.execute('''
      CREATE TABLE IF NOT EXISTS offline_qr_outbox (
        id TEXT PRIMARY KEY,
        qr_code TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        synced INTEGER NOT NULL DEFAULT 0
      )
    ''');
    await db.execute('''
      CREATE TABLE IF NOT EXISTS offline_tickets (
        id TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      )
    ''');
    await db.execute('''
      CREATE TABLE IF NOT EXISTS app_prefs (
        k TEXT PRIMARY KEY,
        v TEXT NOT NULL
      )
    ''');
  }

  static Future<void> setPref(String key, String value) async {
    final db = await _tryInstance();
    if (db == null) return;
    await db.insert('app_prefs', {'k': key, 'v': value}, conflictAlgorithm: ConflictAlgorithm.replace);
  }

  static Future<String?> getPref(String key) async {
    final db = await _tryInstance();
    if (db == null) return null;
    final rows = await db.query('app_prefs', where: 'k = ?', whereArgs: [key], limit: 1);
    if (rows.isEmpty) return null;
    return rows.first['v'] as String?;
  }

  static Future<void> saveOfflinePack(String siteId, String version, Map<String, dynamic> pack) async {
    final db = await _tryInstance();
    if (db == null) return;
    await db.insert(
      'offline_packs',
      {
        'site_id': siteId,
        'version': version,
        'payload_json': jsonEncode(pack),
        'downloaded_at': DateTime.now().toIso8601String(),
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  static Future<Map<String, dynamic>?> loadOfflinePack() async {
    final db = await _tryInstance();
    if (db == null) return null;
    final rows = await db.query('offline_packs', orderBy: 'downloaded_at DESC', limit: 1);
    if (rows.isEmpty) return null;
    return jsonDecode(rows.first['payload_json'] as String) as Map<String, dynamic>;
  }

  static Future<void> enqueueOfflineSos(String id, Map<String, dynamic> payload) async {
    final db = await _tryInstance();
    if (db == null) return;
    await db.insert(
      'offline_sos_outbox',
      {
        'id': id,
        'payload_json': jsonEncode(payload),
        'created_at': DateTime.now().toIso8601String(),
        'synced': 0,
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  static Future<List<Map<String, dynamic>>> pendingSosQueue() async {
    final db = await _tryInstance();
    if (db == null) return [];
    final rows = await db.query('offline_sos_outbox', where: 'synced = 0', orderBy: 'created_at ASC');
    return rows
        .map((r) => {
              'id': r['id'] as String,
              'payload': jsonDecode(r['payload_json'] as String) as Map<String, dynamic>,
              'createdAt': r['created_at'] as String,
            })
        .toList();
  }

  static Future<void> markSosSynced(String id) async {
    final db = await _tryInstance();
    if (db == null) return;
    await db.delete('offline_sos_outbox', where: 'id = ?', whereArgs: [id]);
  }

  static Future<void> enqueueOfflineDamageReport(String id, Map<String, dynamic> payload) async {
    final db = await _tryInstance();
    if (db == null) return;
    await db.insert(
      'offline_damage_outbox',
      {
        'id': id,
        'payload_json': jsonEncode(payload),
        'created_at': DateTime.now().toIso8601String(),
        'synced': 0,
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  static Future<List<Map<String, dynamic>>> pendingDamageQueue() async {
    final db = await _tryInstance();
    if (db == null) return [];
    final rows = await db.query('offline_damage_outbox', where: 'synced = 0', orderBy: 'created_at ASC');
    return rows
        .map((r) => {
              'id': r['id'] as String,
              'payload': jsonDecode(r['payload_json'] as String) as Map<String, dynamic>,
              'createdAt': r['created_at'] as String,
            })
        .toList();
  }

  static Future<void> markDamageSynced(String id) async {
    final db = await _tryInstance();
    if (db == null) return;
    await db.delete('offline_damage_outbox', where: 'id = ?', whereArgs: [id]);
  }

  static Future<void> enqueueOfflineQr(String id, String qrCode, Map<String, dynamic> payload) async {
    final db = await _tryInstance();
    if (db == null) return;
    await db.insert(
      'offline_qr_outbox',
      {
        'id': id,
        'qr_code': qrCode,
        'payload_json': jsonEncode(payload),
        'created_at': DateTime.now().toIso8601String(),
        'synced': 0,
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  static Future<List<Map<String, dynamic>>> pendingQrQueue() async {
    final db = await _tryInstance();
    if (db == null) return [];
    final rows = await db.query('offline_qr_outbox', where: 'synced = 0', orderBy: 'created_at ASC');
    return rows
        .map((r) => {
              'id': r['id'] as String,
              'qrCode': r['qr_code'] as String,
              'payload': jsonDecode(r['payload_json'] as String) as Map<String, dynamic>,
              'createdAt': r['created_at'] as String,
            })
        .toList();
  }

  static Future<void> markQrSynced(String id) async {
    final db = await _tryInstance();
    if (db == null) return;
    await db.delete('offline_qr_outbox', where: 'id = ?', whereArgs: [id]);
  }

  static Future<void> saveOfflineTicket(Map<String, dynamic> ticketJson) async {
    final db = await _tryInstance();
    if (db == null) return;
    await db.insert(
      'offline_tickets',
      {
        'id': ticketJson['id']?.toString() ?? '',
        'payload_json': jsonEncode(ticketJson),
        'created_at': DateTime.now().toIso8601String(),
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  static Future<List<Map<String, dynamic>>> loadOfflineTickets() async {
    final db = await _tryInstance();
    if (db == null) return [];
    final rows = await db.query('offline_tickets', orderBy: 'created_at DESC');
    return rows.map((r) => jsonDecode(r['payload_json'] as String) as Map<String, dynamic>).toList();
  }

  static Future<List<String>> getSavedMonumentIds() async {
    final db = await _tryInstance();
    if (db == null) return [];
    final rows = await db.query('saved_monuments', orderBy: 'saved_at DESC');
    return rows.map((r) => r['monument_id'] as String).toList();
  }

  static Future<void> toggleSavedMonument(String monumentId) async {
    final db = await _tryInstance();
    if (db == null) return;
    final existing = await db.query('saved_monuments', where: 'monument_id = ?', whereArgs: [monumentId]);
    if (existing.isEmpty) {
      await db.insert('saved_monuments', {
        'monument_id': monumentId,
        'saved_at': DateTime.now().toIso8601String(),
      });
    } else {
      await db.delete('saved_monuments', where: 'monument_id = ?', whereArgs: [monumentId]);
    }
  }

  static Future<List<Map<String, dynamic>>> loadLocalActivities() async {
    final db = await _tryInstance();
    if (db == null) return [];
    final rows = await db.query('local_activities', orderBy: 'updated_at DESC');
    return rows.map((r) => jsonDecode(r['payload_json'] as String) as Map<String, dynamic>).toList();
  }

  static Future<void> upsertLocalActivity(Map<String, dynamic> act) async {
    final db = await _tryInstance();
    if (db == null) return;
    await db.insert(
      'local_activities',
      {
        'id': act['id']?.toString() ?? '',
        'payload_json': jsonEncode(act),
        'updated_at': DateTime.now().toIso8601String(),
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  static Future<void> deleteLocalActivity(String id) async {
    final db = await _tryInstance();
    if (db == null) return;
    await db.delete('local_activities', where: 'id = ?', whereArgs: [id]);
  }

  static Future<void> cacheHeritageQrRecord(Map<String, dynamic> rec) async {
    final db = await _tryInstance();
    if (db == null) return;
    final qr = rec['qrCode']?.toString().toUpperCase() ?? '';
    final rid = rec['id']?.toString() ?? '';
    if (qr.isEmpty && rid.isEmpty) return;
    await db.insert(
      'cached_heritage_qr',
      {
        'qr_code': qr.isNotEmpty ? qr : rid,
        'record_id': rid,
        'payload_json': jsonEncode(rec),
        'saved_at': DateTime.now().toIso8601String(),
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  static Future<Map<String, dynamic>?> findCachedHeritageQr(String codeOrId) async {
    final db = await _tryInstance();
    if (db == null) return null;
    final norm = codeOrId.trim().toUpperCase();
    final rows = await db.query(
      'cached_heritage_qr',
      where: 'UPPER(qr_code) = ? OR UPPER(record_id) = ?',
      whereArgs: [norm, norm],
      limit: 1,
    );
    if (rows.isEmpty) return null;
    return jsonDecode(rows.first['payload_json'] as String) as Map<String, dynamic>;
  }

  static Future<List<Map<String, dynamic>>> listCachedHeritageQr() async {
    final db = await _tryInstance();
    if (db == null) return [];
    final rows = await db.query('cached_heritage_qr', orderBy: 'saved_at DESC');
    return rows.map((r) => jsonDecode(r['payload_json'] as String) as Map<String, dynamic>).toList();
  }

  static Future<List<String>> getBookmarkedQrIds() async {
    final db = await _tryInstance();
    if (db == null) return [];
    final rows = await db.query('bookmarked_heritage_qr', orderBy: 'saved_at DESC');
    return rows.map((r) => r['record_id'] as String).toList();
  }

  static Future<void> toggleBookmarkedQr(String recordId) async {
    final db = await _tryInstance();
    if (db == null) return;
    final existing = await db.query('bookmarked_heritage_qr', where: 'record_id = ?', whereArgs: [recordId]);
    if (existing.isEmpty) {
      await db.insert('bookmarked_heritage_qr', {'record_id': recordId, 'saved_at': DateTime.now().toIso8601String()});
    } else {
      await db.delete('bookmarked_heritage_qr', where: 'record_id = ?', whereArgs: [recordId]);
    }
  }

  static void _putMemTile(String key, Uint8List bytes) {
    _tileMemCache.remove(key);
    _tileMemCache[key] = bytes;
    while (_tileMemCache.length > _maxMemTiles) {
      _tileMemCache.remove(_tileMemCache.keys.first);
    }
  }

  static Future<void> upsertMapTile({
    required String regionId,
    required int z,
    required int x,
    required int y,
    required Uint8List bytes,
  }) async {
    final tileKey = '$z/$x/$y';
    _putMemTile(tileKey, bytes);
    final db = await _tryInstance();
    if (db == null) return;
    await db.insert(
      'offline_map_tiles',
      {
        'tile_key': tileKey,
        'region_id': regionId,
        'z': z,
        'x': x,
        'y': y,
        'bytes': bytes,
        'cached_at': DateTime.now().toIso8601String(),
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  static Future<Uint8List?> getMapTileBytes(int z, int x, int y) async {
    final tileKey = '$z/$x/$y';
    final mem = _tileMemCache[tileKey];
    if (mem != null) {
      _putMemTile(tileKey, mem);
      return mem;
    }
    final db = await _tryInstance();
    if (db == null) return null;
    final rows = await db.query(
      'offline_map_tiles',
      columns: ['bytes'],
      where: 'tile_key = ?',
      whereArgs: [tileKey],
      limit: 1,
    );
    if (rows.isEmpty) return null;
    final raw = rows.first['bytes'];
    if (raw is Uint8List) {
      _putMemTile(tileKey, raw);
      return raw;
    }
    return null;
  }

  static Future<void> claimPassiveTileForRegion(int z, int x, int y, String regionId) async {
    final db = await _tryInstance();
    if (db == null) return;
    await db.update(
      'offline_map_tiles',
      {'region_id': regionId},
      where: 'tile_key = ? AND region_id = ?',
      whereArgs: ['$z/$x/$y', 'passive'],
    );
  }

  static Future<void> saveOfflineMapRegion({
    required String regionId,
    required String name,
    required double centerLat,
    required double centerLng,
    required double radiusKm,
    required int zoomMin,
    required int zoomMax,
    required int tileCount,
    required int byteSize,
    required List<Map<String, dynamic>> nearbyPlaces,
    Map<String, dynamic>? aiPlan,
  }) async {
    final db = await _tryInstance();
    if (db == null) return;
    await db.insert(
      'offline_map_regions',
      {
        'region_id': regionId,
        'name': name,
        'center_lat': centerLat,
        'center_lng': centerLng,
        'radius_km': radiusKm,
        'zoom_min': zoomMin,
        'zoom_max': zoomMax,
        'tile_count': tileCount,
        'byte_size': byteSize,
        'nearby_json': jsonEncode(nearbyPlaces),
        'ai_plan_json': aiPlan == null ? null : jsonEncode(aiPlan),
        'saved_at': DateTime.now().toIso8601String(),
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  static Future<List<Map<String, dynamic>>> listOfflineMapRegions() async {
    final db = await _tryInstance();
    if (db == null) return [];
    final rows = await db.query('offline_map_regions', orderBy: 'saved_at DESC');
    return rows.map((r) {
      List<dynamic> places = [];
      Map<String, dynamic>? aiPlan;
      try {
        places = jsonDecode(r['nearby_json'] as String) as List<dynamic>;
      } catch (_) {}
      try {
        final rawAi = r['ai_plan_json'] as String?;
        if (rawAi != null && rawAi.isNotEmpty) {
          aiPlan = jsonDecode(rawAi) as Map<String, dynamic>;
        }
      } catch (_) {}
      return {
        'regionId': r['region_id'] as String,
        'name': r['name'] as String,
        'centerLat': (r['center_lat'] as num).toDouble(),
        'centerLng': (r['center_lng'] as num).toDouble(),
        'radiusKm': (r['radius_km'] as num).toDouble(),
        'zoomMin': (r['zoom_min'] as num).toInt(),
        'zoomMax': (r['zoom_max'] as num).toInt(),
        'tileCount': (r['tile_count'] as num).toInt(),
        'byteSize': (r['byte_size'] as num).toInt(),
        'nearbyPlaces': places,
        'aiPlan': aiPlan,
        'savedAt': r['saved_at'] as String,
      };
    }).toList();
  }

  static Future<void> deleteOfflineMapRegion(String regionId) async {
    _tileMemCache.clear();
    final db = await _tryInstance();
    if (db == null) return;
    await db.delete('offline_map_regions', where: 'region_id = ?', whereArgs: [regionId]);
    final remaining = await db.query('offline_map_regions', columns: ['region_id'], limit: 1);
    if (remaining.isNotEmpty) {
      await db.update(
        'offline_map_tiles',
        {'region_id': 'passive'},
        where: 'region_id = ? AND z <= 13',
        whereArgs: [regionId],
      );
      await db.delete('offline_map_tiles', where: 'region_id = ?', whereArgs: [regionId]);
    } else {
      await db.delete('offline_map_tiles', where: 'region_id = ? OR region_id = ?', whereArgs: [regionId, 'passive']);
    }
  }
}
