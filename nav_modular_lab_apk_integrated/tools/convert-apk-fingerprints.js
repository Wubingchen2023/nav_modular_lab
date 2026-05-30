import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const inputCsv = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(projectRoot, 'android', 'apk-assets', 'wifi_fingerprint_records.csv');
const outputJson = process.argv[3]
  ? path.resolve(process.argv[3])
  : path.join(projectRoot, 'modules', 'wifi-imu-navigation', 'data', 'fingerprints.json');

function parseCsv(text) {
  const rows = [];
  let row = [];
  let value = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (char === '"' && next === '"') {
        value += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        value += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(value);
      value = '';
    } else if (char === '\n') {
      row.push(value.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      value = '';
    } else {
      value += char;
    }
  }
  if (value.length > 0 || row.length > 0) {
    row.push(value.replace(/\r$/, ''));
    rows.push(row);
  }
  return rows.filter(r => r.some(cell => cell.length > 0));
}

function toRecords(rows) {
  if (rows.length === 0) return [];
  const headers = rows[0].map((header, index) => index === 0 ? header.replace(/^\uFEFF/, '') : header);
  return rows.slice(1).map(row => Object.fromEntries(headers.map((h, i) => [h, row[i] ?? ''])));
}

function average(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function convert(records) {
  const points = new Map();
  for (const row of records) {
    const pointId = String(row.pointId || row.sampleId || '').trim();
    const bssid = String(row.bssid || '').trim().toLowerCase();
    const rssi = Number(row.rssi);
    const x = Number(row.x);
    const y = Number(row.y);
    const floor = String(row.floor || '1').trim();
    const mapId = String(row.mapId || 'default-map').trim();
    if (!pointId || !bssid || !Number.isFinite(rssi) || !Number.isFinite(x) || !Number.isFinite(y)) continue;

    const key = `${mapId}|${floor}|${pointId}`;
    if (!points.has(key)) {
      points.set(key, {
        id: `fp-${mapId}-F${floor}-${pointId}`,
        labelZh: `${mapId} ${floor}樓 ${pointId}`,
        floorId: `${mapId}-F${floor}`,
        xValues: [],
        yValues: [],
        samples: new Map(),
        metadata: { mapId, floor, pointId, source: 'app-debug.apk/assets/wifi_fingerprint_records.csv' }
      });
    }
    const point = points.get(key);
    point.xValues.push(x);
    point.yValues.push(y);
    if (!point.samples.has(bssid)) point.samples.set(bssid, []);
    point.samples.get(bssid).push(rssi);
  }

  return [...points.values()]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map(point => {
      const sampleObject = {};
      for (const [bssid, values] of [...point.samples.entries()].sort()) {
        sampleObject[bssid] = Math.round(average(values) * 10) / 10;
      }
      return {
        id: point.id,
        labelZh: point.labelZh,
        floorId: point.floorId,
        x: Math.round(average(point.xValues) * 100) / 100,
        y: Math.round(average(point.yValues) * 100) / 100,
        samples: sampleObject,
        metadata: {
          ...point.metadata,
          recordCount: point.xValues.length,
          apCount: Object.keys(sampleObject).length
        }
      };
    });
}

const csvText = fs.readFileSync(inputCsv, 'utf8');
const records = toRecords(parseCsv(csvText));
const fingerprints = convert(records);
fs.mkdirSync(path.dirname(outputJson), { recursive: true });
fs.writeFileSync(outputJson, JSON.stringify(fingerprints, null, 2), 'utf8');
console.log(`Converted ${records.length} APK CSV rows into ${fingerprints.length} fingerprint points.`);
console.log(`Output: ${outputJson}`);
