import 'dart:async';
import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/painting.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:http/http.dart' as http;

import 'offline_db.dart';

class TileCoordKey {
  final int z;
  final int x;
  final int y;

  const TileCoordKey(this.z, this.x, this.y);

  @override
  bool operator ==(Object other) =>
      identical(this, other) || (other is TileCoordKey && other.z == z && other.x == x && other.y == y);

  @override
  int get hashCode => Object.hash(z, x, y);
}

/// Offline map tile math, batch downloader (Carto Voyager + OpenStreetMap fallback),
/// and SQLite-backed flutter_map TileProvider so downloaded location maps render crisply offline.
class OfflineMapService {
  static final http.Client _sharedClient = http.Client();
  static const Map<String, String> _tileHeaders = {
    'User-Agent': 'HeritagePulse-Android/1.0 (https://heritagepulse.app)',
    'Accept': 'image/png,image/*;q=0.9,*/*;q=0.8',
  };

  static const List<String> _cartoSubdomains = ['a', 'b', 'c', 'd'];

  static String primaryTileUrl(int z, int x, int y) {
    final sub = _cartoSubdomains[(x + y).abs() % _cartoSubdomains.length];
    return 'https://$sub.basemaps.cartocdn.com/rastertiles/voyager/$z/$x/$y.png';
  }

  static String osmFallbackTileUrl(int z, int x, int y) => 'https://tile.openstreetmap.org/$z/$x/$y.png';

  /// Converts WGS84 lat/lng to Web Mercator slippy-map tile coordinates at zoom [z].
  static ({int x, int y}) latLngToTile(double lat, double lng, int z) {
    final clampedLat = lat.clamp(-85.0511, 85.0511);
    final n = 1 << z;
    final x = (((lng + 180.0) / 360.0) * n).floor().clamp(0, n - 1);
    final latRad = clampedLat * math.pi / 180.0;
    final y = ((1.0 - math.log(math.tan(latRad) + 1.0 / math.cos(latRad)) / math.pi) / 2.0 * n)
        .floor()
        .clamp(0, n - 1);
    return (x: x, y: y);
  }

  /// Enumerates a crisp, phone-friendly tile set around ([centerLat], [centerLng])
  /// spanning zoom 12..16 so both regional context and street-level POI detail work offline
  /// without exhausting mobile storage (~45-85 tiles, ~1-3 MB per saved area).
  static List<TileCoordKey> computeTilesForRegion({
    required double centerLat,
    required double centerLng,
    required double radiusKm,
  }) {
    final out = <TileCoordKey>[];
    final seen = <TileCoordKey>{};

    void addRing(int z, double kmSpan, int maxPerAxis) {
      final dLat = kmSpan / 111.0;
      final cosLat = math.cos(centerLat * math.pi / 180.0).abs().clamp(0.25, 1.0);
      final dLng = kmSpan / (111.0 * cosLat);
      final nw = latLngToTile(centerLat + dLat, centerLng - dLng, z);
      final se = latLngToTile(centerLat - dLat, centerLng + dLng, z);
      final centerTile = latLngToTile(centerLat, centerLng, z);

      var minX = math.min(nw.x, se.x);
      var maxX = math.max(nw.x, se.x);
      var minY = math.min(nw.y, se.y);
      var maxY = math.max(nw.y, se.y);

      final half = maxPerAxis ~/ 2;
      if (maxX - minX + 1 > maxPerAxis) {
        minX = math.max(0, centerTile.x - half);
        maxX = centerTile.x + half;
      }
      if (maxY - minY + 1 > maxPerAxis) {
        minY = math.max(0, centerTile.y - half);
        maxY = centerTile.y + half;
      }

      for (var x = minX; x <= maxX; x++) {
        for (var y = minY; y <= maxY; y++) {
          final n = 1 << z;
          if (x < 0 || y < 0 || x >= n || y >= n) continue;
          final k = TileCoordKey(z, x, y);
          if (seen.add(k)) out.add(k);
        }
      }
    }

    final clampedRadius = radiusKm.clamp(1.5, 15.0);
    addRing(12, math.max(clampedRadius * 1.4, 5.0), 3); // up to 9 overview tiles
    addRing(13, math.min(clampedRadius, 6.0), 3); // up to 9 district tiles
    addRing(14, math.min(clampedRadius * 0.75, 3.0), 5); // up to 25 town/arterial tiles
    addRing(15, 1.15, 5); // up to 25 street-level tiles around chosen center
    addRing(16, 0.45, 3); // 3x3 high-detail street tiles right at chosen spot
    return out;
  }

  /// Downloads map tiles for the chosen region into SQLite (`offline_map_tiles`),
  /// skipping any already cached in SQLite unless missing, in safe parallel batches.
  static Future<({int totalTiles, int savedTiles, int skippedCached, int failedTiles, int bytesAdded})>
      downloadRegionTiles({
    required String regionId,
    required double centerLat,
    required double centerLng,
    required double radiusKm,
    void Function(int done, int total)? onProgress,
  }) async {
    final tiles = computeTilesForRegion(centerLat: centerLat, centerLng: centerLng, radiusKm: radiusKm);
    final total = tiles.length;
    var done = 0;
    var savedTiles = 0;
    var skippedCached = 0;
    var failedTiles = 0;
    var bytesAdded = 0;

    final client = http.Client();
    try {
      const batchSize = 6;
      for (var i = 0; i < tiles.length; i += batchSize) {
        final batch = tiles.sublist(i, math.min(i + batchSize, tiles.length));
        await Future.wait(batch.map((tile) async {
          try {
            final existing = await OfflineDatabase.getMapTileBytes(tile.z, tile.x, tile.y);
            if (existing != null && existing.length > 100) {
              await OfflineDatabase.claimPassiveTileForRegion(tile.z, tile.x, tile.y, regionId);
              skippedCached++;
              bytesAdded += existing.length;
              return;
            }
            Uint8List? bytes = await _fetchTileBytes(client, primaryTileUrl(tile.z, tile.x, tile.y));
            bytes ??= await _fetchTileBytes(client, osmFallbackTileUrl(tile.z, tile.x, tile.y));
            if (bytes != null && bytes.length > 100) {
              await OfflineDatabase.upsertMapTile(
                regionId: regionId,
                z: tile.z,
                x: tile.x,
                y: tile.y,
                bytes: bytes,
              );
              savedTiles++;
              bytesAdded += bytes.length;
            } else {
              failedTiles++;
            }
          } catch (_) {
            failedTiles++;
          } finally {
            done++;
            onProgress?.call(done, total);
          }
        }));
      }
    } finally {
      client.close();
    }

    return (
      totalTiles: total,
      savedTiles: savedTiles,
      skippedCached: skippedCached,
      failedTiles: failedTiles,
      bytesAdded: bytesAdded,
    );
  }

  static Future<Uint8List?> _fetchTileBytes(http.Client client, String url) async {
    try {
      final resp = await client.get(Uri.parse(url), headers: _tileHeaders).timeout(const Duration(seconds: 7));
      if (resp.statusCode == 200 && resp.bodyBytes.length > 100) {
        return resp.bodyBytes;
      }
    } catch (_) {}
    return null;
  }
}

/// Custom flutter_map [TileProvider] that reads downloaded PNG tiles straight from SQLite.
/// - When [offlineOnly] is true: only reads SQLite cache and returns transparent PNG for uncached outer margins
///   so the clean vector coordinate grid behind the layer renders with zero error tiles.
/// - When [offlineOnly] is false: reads SQLite first, or fetches from the network and passively caches Carto/OSM tiles.
class OfflineCachedTileProvider extends TileProvider {
  final bool offlineOnly;
  final int cacheVersion;

  OfflineCachedTileProvider({
    required this.offlineOnly,
    this.cacheVersion = 0,
    super.headers,
  });

  @override
  ImageProvider getImage(TileCoordinates coordinates, TileLayer options) {
    final primaryUrl = OfflineMapService.primaryTileUrl(coordinates.z, coordinates.x, coordinates.y);
    final fallbackUrl = OfflineMapService.osmFallbackTileUrl(coordinates.z, coordinates.x, coordinates.y);
    return OfflineTileImageProvider(
      z: coordinates.z,
      x: coordinates.x,
      y: coordinates.y,
      offlineOnly: offlineOnly,
      cacheVersion: cacheVersion,
      primaryUrl: primaryUrl,
      fallbackUrl: fallbackUrl,
      client: OfflineMapService._sharedClient,
    );
  }
}

@immutable
class OfflineTileImageProvider extends ImageProvider<OfflineTileImageProvider> {
  final int z;
  final int x;
  final int y;
  final bool offlineOnly;
  final int cacheVersion;
  final String primaryUrl;
  final String fallbackUrl;
  final http.Client client;

  const OfflineTileImageProvider({
    required this.z,
    required this.x,
    required this.y,
    required this.offlineOnly,
    required this.cacheVersion,
    required this.primaryUrl,
    required this.fallbackUrl,
    required this.client,
  });

  @override
  SynchronousFuture<OfflineTileImageProvider> obtainKey(ImageConfiguration configuration) => SynchronousFuture(this);

  @override
  ImageStreamCompleter loadImage(OfflineTileImageProvider key, ImageDecoderCallback decode) {
    return MultiFrameImageStreamCompleter(
      codec: _load(key, decode),
      scale: 1.0,
      debugLabel: 'hp_offline_tile_$z/$x/$y',
    );
  }

  Future<ui.Codec> _load(OfflineTileImageProvider key, ImageDecoderCallback decode) async {
    try {
      final cached = await OfflineDatabase.getMapTileBytes(z, x, y);
      if (cached != null && cached.isNotEmpty) {
        final buf = await ui.ImmutableBuffer.fromUint8List(cached);
        return await decode(buf);
      }

      if (!offlineOnly) {
        final netBytes =
            await OfflineMapService._fetchTileBytes(client, primaryUrl) ??
            await OfflineMapService._fetchTileBytes(client, fallbackUrl);
        if (netBytes != null && netBytes.isNotEmpty) {
          unawaited(
            OfflineDatabase.upsertMapTile(
              regionId: 'passive',
              z: z,
              x: x,
              y: y,
              bytes: netBytes,
            ),
          );
          final buf = await ui.ImmutableBuffer.fromUint8List(netBytes);
          return await decode(buf);
        }
      }
    } catch (_) {}

    final transparent = await ui.ImmutableBuffer.fromUint8List(TileProvider.transparentImage);
    return decode(transparent);
  }

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      (other is OfflineTileImageProvider &&
          other.z == z &&
          other.x == x &&
          other.y == y &&
          other.offlineOnly == offlineOnly &&
          other.cacheVersion == cacheVersion);

  @override
  int get hashCode => Object.hash(z, x, y, offlineOnly, cacheVersion);
}
