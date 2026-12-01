// ============================================================
// Test 3, script 1 of 6: BC outline and population density (static layers).
// Run in the Earth Engine Code Editor, then click RUN on the task in the Tasks tab.
// Drive folder: GEE Exports, inside Thesis/Phase-0/RQ4 Hypothesis Testing/Test-3/ (it must exist before the run,
// and it must be the only folder with that name in the Drive).
//
//   t3_static.tif   1 km grid, EPSG:3005, 1,650 by 1,400 cells
//        bc_frac                      : share of the 1 km cell inside British Columbia (0 to 1)
//        pop_2000 ... pop_2020        : population density (persons per km2), GPW v4.11,
//                                       mean of the 30 arc-second pixels in the cell
//
// This script also prints the bounding box of BC in EPSG:3005. Check that it lies
// inside the grid (x 250000 to 1900000, y 350000 to 1750000) before running the other scripts.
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

// ---------- grid check ----------
print('BC bounding box in EPSG:3005 (must lie inside the grid):', bc.geometry().bounds(100, CRS));
print('Number of BC features found (expected 1):', bc.size());
print('Name of the feature found (expected British Columbia, Canada):',
      bc.first().get('ADM1_NAME'), bc.first().get('ADM0_NAME'));

// ---------- share of each 1 km cell inside BC ----------
var bcFrac = ee.Image.constant(0).toFloat().paint(bc, 1).rename('bc_frac').toFloat()
    .setDefaultProjection({crs: CRS, scale: 100})
    .reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 256});

// ---------- population density, one band per GPW year ----------
var gpw = ee.ImageCollection('CIESIN/GPWv411/GPW_Population_Density');
var gpwProj = gpw.first().select('population_density').projection();
var popBands = [2000, 2005, 2010, 2015, 2020].map(function(y) {
  var name = 'pop_' + y;
  var col = gpw.filterDate(ee.Date.fromYMD(y, 1, 1), ee.Date.fromYMD(y + 1, 1, 1))
      .map(function(img) { return img.select('population_density').rename(name).toFloat(); })
      .merge(ee.ImageCollection([empty([name])]));
  return col.mean().setDefaultProjection(gpwProj)
      .reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 64});
});

var staticImg = ee.Image.cat([bcFrac].concat(popBands)).toFloat();

// ---------- export (this file is small, so TEST and the full run are the same) ----------
Export.image.toDrive({
  image: staticImg, description: 't3_static', folder: DRIVE_FOLDER,
  region: GRID_REGION, crs: CRS, crsTransform: GRID_TRANSFORM,
  maxPixels: 1e9, fileFormat: 'GeoTIFF'
});
created.push('t3_static');
print('Export tasks created:', created.length, created);
