// ============================================================
// Test 3, script 3 of 6: weather and snow before each issue date.
// Run in the Earth Engine Code Editor, then click RUN on every task in the Tasks tab.
// Drive folder: GEE Exports, inside Thesis/Phase-0/RQ4 Hypothesis Testing/Test-3/ (it must exist before the run,
// and it must be the only folder with that name in the Drive).
//
// Source: ERA5-Land daily aggregates, about 9 km (0.1 degree).
//
//   t3_weather_<years>.tif   on the ERA5-Land grid (not the 1 km grid), one file per five years
//        rain30_YYYY_MM, rain90_YYYY_MM : total precipitation (m) over the 30 and 90 days before the issue date
//        t30_YYYY_MM, t90_YYYY_MM       : mean 2 m temperature (K) over the 30 and 90 days before
//        swvl1_YYYY_MM                  : soil water, top layer (volume fraction), on the day before
//        swe_YYYY_MM                    : snow water equivalent (m of water), on the day before
//        snowc_YYYY_MM                  : snow cover (percent of the cell, 0 to 100), on the day before
//   YYYY_MM is the year and the ISSUE month (05, 06, 07 or 08).
//
// The 30 and 90 days end on the day before the issue date. The issue date itself is never used.
// Each 1 km cell later takes the value of the ERA5-Land cell that contains its centre (in Python).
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
var era = ee.ImageCollection('ECMWF/ERA5_LAND/DAILY_AGGR');
var proj = era.first().select('temperature_2m').projection().getInfo();
// Some datasets describe their grid with a WKT text and not an EPSG code. Either one works for the export.
var EXPORT_CRS = proj.crs || proj.wkt || 'EPSG:4326';
print('ERA5-Land grid used for the export:', proj);
print('CRS passed to the export:', EXPORT_CRS);

function weather(y, m) {
  var issue = ee.Date.fromYMD(y, m, 1);
  var t = tag(y, m);
  var d30 = era.filterDate(issue.advance(-30, 'day'), issue);
  var d90 = era.filterDate(issue.advance(-90, 'day'), issue);
  var dayNames = ['swvl1_' + t, 'swe_' + t, 'snowc_' + t];
  var dayBefore = era.filterDate(issue.advance(-1, 'day'), issue)
      .map(function(img) {
        return img.select(['volumetric_soil_water_layer_1', 'snow_depth_water_equivalent', 'snow_cover'])
            .rename(dayNames).toFloat();
      })
      .merge(ee.ImageCollection([empty(dayNames)])).mean();
  return ee.Image.cat([
    d30.select('total_precipitation_sum').sum().rename('rain30_' + t),
    d90.select('total_precipitation_sum').sum().rename('rain90_' + t),
    d30.select('temperature_2m').mean().rename('t30_' + t),
    d90.select('temperature_2m').mean().rename('t90_' + t),
    dayBefore
  ]).toFloat();
}

yearGroups().forEach(function(g) {
  var bands = [];
  g.forEach(function(y) {
    ISSUE_MONTHS.forEach(function(m) { bands.push(weather(y, m)); });
  });
  var name = groupName('t3_weather_', g);
  Export.image.toDrive({
    image: ee.Image.cat(bands).toFloat(), description: name, folder: DRIVE_FOLDER,
    region: LL_REGION, crs: EXPORT_CRS, crsTransform: proj.transform,
    maxPixels: 1e9, fileFormat: 'GeoTIFF'
  });
  created.push(name);
});
print('Export tasks created:', created.length, created);
