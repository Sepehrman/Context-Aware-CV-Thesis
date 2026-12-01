// ============================================================
// Test 3, script 6 of 6: terrain. This is the heaviest export. Run it last.
// Run in the Earth Engine Code Editor, then click RUN on every task in the Tasks tab.
// Drive folder: GEE Exports, inside Thesis/Phase-0/RQ4 Hypothesis Testing/Test-3/ (it must exist before the run,
// and it must be the only folder with that name in the Drive).
//
// Source: Canadian Digital Elevation Model (CDEM). Same method as the Test 2 static layers:
// slope and aspect are computed on the CDEM grid and then averaged over each 1 km cell.
//
//   t3_terrain_r<row>_c<col>.tif   1 km grid, EPSG:3005, six tiles of 550 by 700 cells
//        elev                         : mean elevation (m)
//        slope                        : mean slope (degrees)
//        northness, eastness          : mean cos and sin of aspect
//   The six tiles join into the full grid (row 0 is the north half, column 0 is the west third).
//   Earth Engine saved the four full-size tiles in two files each, split at row 576
//   (names ending in -0000000000-0000000000 and -0000000576-0000000000). That gives ten files.
//   Cells outside BC are empty.
//
// TEST mode exports only the Kamloops_1 square of Tests 1 and 2 (100 by 100 cells). Its values
// can be compared with rq4_static_Kamloops_1.tif from Test 2, which used the same method.
// No fire data are read.
// ============================================================

// ---------- SETTINGS (the same block is in all six Test 3 scripts) ----------
var TEST = false;  // false = full run (the setting used for the exports)
                   // true  = small test export only (see the last lines of this script)
var CRS = 'EPSG:3005';                       // BC Albers, as in Tests 1 and 2
// 1 km grid over all of BC: 1,650 by 1,400 cells. The corners are multiples of 50 km, so the
// 5, 10, 25 and 50 km cells nest exactly. The Test 1 and 2 squares lie on the same 1 km lines.
var GRID = {xmin: 250000, ymin: 350000, xmax: 1900000, ymax: 1750000};
var GRID_REGION = ee.Geometry.Rectangle([GRID.xmin, GRID.ymin, GRID.xmax, GRID.ymax], CRS, false);
var GRID_TRANSFORM = [1000, 0, GRID.xmin, 0, -1000, GRID.ymax];
// The same area as a longitude and latitude box, for the coarse weather grids
var LL_REGION = ee.Geometry.Rectangle([-141, 47, -109, 61.5], null, false);
var FIRST_YEAR = 2000, LAST_YEAR = 2024, TEST_YEAR = 2023;
var ISSUE_MONTHS = [5, 6, 7, 8];             // forecasts are issued on 1 May, 1 June, 1 July and 1 August

// British Columbia outline (FAO GAUL 2015, simplified to 500 m).
// Picked by location (the province that contains Prince George), not by name.
var bc = ee.FeatureCollection('FAO/GAUL_SIMPLIFIED_500m/2015/level1')
    .filterBounds(ee.Geometry.Point([-122.75, 53.92]));

// Band tag: year and ISSUE month. Example: fwi_2023_06 belongs to the forecast issued on 1 June 2023.
function tag(y, m) { return y + '_' + (m < 10 ? '0' : '') + m; }
// Fully masked placeholder, so that a missing image gives "no data" instead of an error
function empty(names) {
  return ee.Image.constant(names.map(function() { return 0; })).rename(names)
      .toFloat().updateMask(ee.Image(0));
}
// Years in groups of five (one export file per group)
function yearGroups() {
  if (TEST) { return [[TEST_YEAR]]; }
  var groups = [];
  for (var y = FIRST_YEAR; y <= LAST_YEAR; y += 5) {
    var g = [];
    for (var k = y; k < y + 5 && k <= LAST_YEAR; k++) { g.push(k); }
    groups.push(g);
  }
  return groups;
}
function groupName(prefix, g) {
  return prefix + (TEST ? 'TEST_' + g[0] : g[0] + '_' + g[g.length - 1]);
}
var created = [];

var DRIVE_FOLDER = 'GEE Exports';   // the folder Thesis/Phase-0/RQ4 Hypothesis Testing/Test-3/GEE Exports/ in Google Drive

var cdemCol = ee.ImageCollection('NRCan/CDEM');
var dem = cdemCol.select('elevation').mosaic().setDefaultProjection(cdemCol.first().projection());
var terr = ee.Terrain.products(dem);
var aspectRad = terr.select('aspect').multiply(Math.PI / 180);
var terrain = ee.Image.cat([
      terr.select('elevation').rename('elev'),
      terr.select('slope').rename('slope'),
      aspectRad.cos().rename('northness'),
      aspectRad.sin().rename('eastness')]).toFloat()
    .clip(bc.geometry())
    .reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 65535});

function exportTile(name, xmin, ymin, xmax, ymax) {
  Export.image.toDrive({
    image: terrain.toFloat(), description: name, folder: DRIVE_FOLDER,
    region: ee.Geometry.Rectangle([xmin, ymin, xmax, ymax], CRS, false),
    crs: CRS, crsTransform: GRID_TRANSFORM,
    maxPixels: 1e9, shardSize: 32, fileDimensions: [576, 704],   // small shards keep memory low
    fileFormat: 'GeoTIFF'
  });
  created.push(name);
}

if (TEST) {
  // Kamloops_1 square of Tests 1 and 2
  exportTile('t3_terrain_TEST_Kamloops_1', 1362000, 546000, 1462000, 646000);
} else {
  var TILE_W = 550000, TILE_H = 700000;      // 3 columns by 2 rows cover the 1,650 by 1,400 km grid
  for (var r = 0; r < 2; r++) {
    for (var c = 0; c < 3; c++) {
      var xmin = GRID.xmin + c * TILE_W;
      var ymax = GRID.ymax - r * TILE_H;
      exportTile('t3_terrain_r' + r + '_c' + c, xmin, ymax - TILE_H, xmin + TILE_W, ymax);
    }
  }
}
print('Export tasks created:', created.length, created);
