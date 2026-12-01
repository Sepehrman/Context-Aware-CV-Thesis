// ============================================================
// Test 3, script 2 of 6: fire weather on the day before each issue date.
// Run in the Earth Engine Code Editor, then click RUN on the task in the Tasks tab.
// Drive folder: GEE Exports, inside Thesis/Phase-0/RQ4 Hypothesis Testing/Test-3/ (it must exist before the run,
// and it must be the only folder with that name in the Drive).
//
// Source: CEMS fire danger indices (Copernicus Emergency Management Service), daily, about 25 km,
// from the Earth Engine community catalogue.
//
//   t3_fire_weather_2000_2024.tif   on the dataset's own grid (not the 1 km grid)
//        fwi_YYYY_MM                  : Fire Weather Index on the day before the issue date
//        dc_YYYY_MM                   : Drought Code on the day before the issue date
//        bui_YYYY_MM                  : Buildup Index on the day before the issue date
//   YYYY_MM is the year and the ISSUE month (05, 06, 07 or 08).
//
// The file is kept on its own coarse grid to stay small. Each 1 km cell later takes the value
// of the coarse cell that contains its centre (done in Python).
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
var cems = ee.ImageCollection('projects/climate-engine-pro/assets/ce-cems-fire-daily-4-1');
var SRC = ['fire_weather_index', 'drought_code', 'build_up_index'];

// Print what the dataset looks like (band names, date and grid of the first image)
print('CEMS first image:', cems.first());
var proj = cems.first().select('fire_weather_index').projection().getInfo();
// Some datasets describe their grid with a WKT text and not an EPSG code. Either one works for the export.
var EXPORT_CRS = proj.crs || proj.wkt || 'EPSG:4326';
print('CEMS grid used for the export:', proj);
print('CRS passed to the export:', EXPORT_CRS);

function fireWeather(y, m) {
  var issue = ee.Date.fromYMD(y, m, 1);
  var names = ['fwi_' + tag(y, m), 'dc_' + tag(y, m), 'bui_' + tag(y, m)];
  // the single daily image dated the day before the issue date
  return cems.filterDate(issue.advance(-1, 'day'), issue)
      .map(function(img) { return img.select(SRC).rename(names).toFloat(); })
      .merge(ee.ImageCollection([empty(names)])).mean();
}

var years = [];
if (TEST) { years = [TEST_YEAR]; }
else { for (var y = FIRST_YEAR; y <= LAST_YEAR; y++) { years.push(y); } }

var bands = [];
years.forEach(function(y) {
  ISSUE_MONTHS.forEach(function(m) { bands.push(fireWeather(y, m)); });
});

var name = TEST ? 't3_fire_weather_TEST_' + TEST_YEAR : 't3_fire_weather_' + FIRST_YEAR + '_' + LAST_YEAR;
Export.image.toDrive({
  image: ee.Image.cat(bands).toFloat(), description: name, folder: DRIVE_FOLDER,
  region: LL_REGION, crs: EXPORT_CRS, crsTransform: proj.transform,
  maxPixels: 1e9, fileFormat: 'GeoTIFF'
});
created.push(name);
print('Export tasks created:', created.length, created);
