#!/usr/bin/env node
/**
 * Downloads the Natural Earth 10m admin-1 GeoJSON to public/ for fast local loading.
 * Run: node scripts/fetch-provinces.js  (or: npm run fetch-provinces)
 * The ~14MB file enables provincial borders for all countries.
 */
const https = require('https');
const fs = require('fs');
const path = require('path');

const URL = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson';
const OUT = path.join(__dirname, '..', 'public', 'ne_10m_admin_1_states_provinces.geojson');

console.log('Downloading provincial borders (~14MB)...');
const file = fs.createWriteStream(OUT);
const opts = {
  timeout: 120000,
  headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NexusDominion/1.0)' },
};
https.get(URL, opts, (res) => {
  if (res.statusCode !== 200) {
    console.error('Download failed:', res.statusCode);
    process.exit(1);
  }
  res.pipe(file);
  file.on('finish', () => {
    file.close();
    console.log('Saved to', OUT);
  });
}).on('error', (err) => {
  fs.unlink(OUT, () => {});
  console.error('Download error:', err.message);
  process.exit(1);
});
