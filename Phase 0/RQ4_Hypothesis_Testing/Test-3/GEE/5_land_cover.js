// ============================================================
// Test 3, script 5 of 6: yearly MODIS land cover, as the share of each class in every 1 km cell.
// Run in the Earth Engine Code Editor, then click RUN on every task in the Tasks tab.
// Drive folder: GEE Exports, inside Thesis/Phase-0/RQ4 Hypothesis Testing/Test-3/ (it must exist before the run,
// and it must be the only folder with that name in the Drive).
//
// Source: MODIS MCD12Q1.061, yearly, 500 m, band LC_Type1 (IGBP classes 1 to 17).
//
//   t3_land_cover_<years>.tif   1 km grid, EPSG:3005, whole numbers 0 to 100, one file per five years
//        lcCC_YYYY                    : percent of the 1 km cell in IGBP class CC, map year YYYY
//   IGBP classes: 01 to 05 forests, 06 and 07 shrublands, 08 and 09 savannas, 10 grasslands,
//   11 permanent wetlands, 12 croplands, 13 urban, 14 cropland mosaic, 15 snow and ice,
//   16 barren, 17 water.
//
// Map years 2001 to 2023 are exported. A forecast year uses the map of the year before
// (the 2001 map for 2000 and 2001), which is chosen later in Python. Class 17 also gives the
// water share used to leave out cells that are more than half water.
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
var FIRST_MAP_YEAR = 2001, LAST_MAP_YEAR = 2023;
var mcd = ee.ImageCollection('MODIS/061/MCD12Q1');

function landCover(y) {
  var lc = mcd.filter(ee.Filter.calendarRange(y, y, 'year')).first().select('LC_Type1');
  var shares = [];
  for (var c = 1; c <= 17; c++) {
    shares.push(lc.eq(c).unmask(0).rename('lc' + (c < 10 ? '0' : '') + c + '_' + y).toFloat());
  }
  // mean of the 500 m class flags in each 1 km cell = share of the cell, stored as a percent
  return ee.Image.cat(shares)
      .reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 64})
      .multiply(100).round().toUint8();
}

// Map years in groups of five. In TEST mode only the map of the year before the test year.
var groups = [];
if (TEST) { groups = [[TEST_YEAR - 1]]; }
else {
  for (var y0 = FIRST_MAP_YEAR; y0 <= LAST_MAP_YEAR; y0 += 5) {
    var g0 = [];
    for (var k = y0; k < y0 + 5 && k <= LAST_MAP_YEAR; k++) { g0.push(k); }
    groups.push(g0);
  }
}

groups.forEach(function(g) {
  var name = groupName('t3_land_cover_', g);
  Export.image.toDrive({
    image: ee.Image.cat(g.map(landCover)).toUint8(), description: name, folder: DRIVE_FOLDER,
    region: GRID_REGION, crs: CRS, crsTransform: GRID_TRANSFORM,
    maxPixels: 1e9, fileFormat: 'GeoTIFF'
  });
  created.push(name);
});
print('Export tasks created:', created.length, created);
