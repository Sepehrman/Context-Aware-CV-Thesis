// ============================================================
// Test 3, script 4 of 6: the latest MODIS NDVI before each issue date.
// Run in the Earth Engine Code Editor, then click RUN on every task in the Tasks tab.
// Drive folder: GEE Exports, inside Thesis/Phase-0/RQ4 Hypothesis Testing/Test-3/ (it must exist before the run,
// and it must be the only folder with that name in the Drive).
//
// Source: MODIS MOD13A2.061, 16-day NDVI, 1 km.
//
//   t3_ndvi_<years>.tif   1 km grid, EPSG:3005, one file per five years
//        ndvi_YYYY_MM                 : NDVI of the latest 16-day composite that ENDS before the issue date,
//                                       mean of the MODIS pixels in each 1 km cell
//   YYYY_MM is the year and the ISSUE month (05, 06, 07 or 08).
//
// A composite covers 16 days from its start date. It ends before the issue date when it starts
// at least 16 days earlier. Pixels are kept when SummaryQA is 0 (good) or 1 (marginal), the same
// quality rule as Test 1. Cells outside BC are empty.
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
var NDVI_QA_MAX = 1;   // SummaryQA: 0 good, 1 marginal, 2 snow or ice, 3 cloudy. Keep 0 and 1.
var mod = ee.ImageCollection('MODIS/061/MOD13A2');
var modisProj = mod.first().select('NDVI').projection();

function ndvi(y, m) {
  var issue = ee.Date.fromYMD(y, m, 1);
  var name = 'ndvi_' + tag(y, m);
  // composites that start 16 to 32 days before the issue date, latest one only
  var col = mod.filterDate(issue.advance(-32, 'day'), issue.advance(-15, 'day'))
      .limit(1, 'system:time_start', false)
      .map(function(img) {
        return img.select('NDVI').multiply(0.0001)
            .updateMask(img.select('SummaryQA').lte(NDVI_QA_MAX))
            .rename(name).toFloat();
      })
      .merge(ee.ImageCollection([empty([name])]));
  return col.mean().setDefaultProjection(modisProj).clip(bc.geometry())
      .reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024});
}

yearGroups().forEach(function(g) {
  var bands = [];
  g.forEach(function(y) {
    ISSUE_MONTHS.forEach(function(m) { bands.push(ndvi(y, m)); });
  });
  var name = groupName('t3_ndvi_', g);
  Export.image.toDrive({
    image: ee.Image.cat(bands).toFloat(), description: name, folder: DRIVE_FOLDER,
    region: GRID_REGION, crs: CRS, crsTransform: GRID_TRANSFORM,
    maxPixels: 1e9, fileFormat: 'GeoTIFF'
  });
  created.push(name);
});
print('Export tasks created:', created.length, created);
