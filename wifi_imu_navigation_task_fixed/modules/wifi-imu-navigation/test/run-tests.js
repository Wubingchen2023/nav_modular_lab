import assert from 'node:assert/strict';
import { estimateByWifi, estimateByImu, estimatePosition } from '../src/index.js';

const fingerprints = [
  { id: 'a', labelZh: 'A', floorId: 'f1', x: 100, y: 100, samples: { AP1: -40, AP2: -70 } },
  { id: 'b', labelZh: 'B', floorId: 'f1', x: 300, y: 100, samples: { AP1: -70, AP2: -40 } },
  { id: 'c', labelZh: 'C', floorId: 'f2', x: 900, y: 900, samples: { AP1: -42, AP2: -71 } }
];

const wifi = estimateByWifi({
  floorId: 'f1',
  wifiScan: [{ bssid: 'AP1', rssi: -41 }, { bssid: 'AP2', rssi: -69 }],
  fingerprints,
  options: { k: 1 }
});
assert.equal(wifi.matchedFingerprintId, 'a');
assert.equal(wifi.floorId, 'f1');
assert.ok(wifi.confidence > 0.5);

const imu = estimateByImu({
  previousPosition: { floorId: 'f1', x: 100, y: 100 },
  imu: { steps: 10, headingDeg: 90, stepLengthMeters: 0.7 },
  pixelsPerMeter: 10
});
assert.equal(imu.x, 170);
assert.equal(imu.y, 100);

const fused = estimatePosition({
  floorId: 'f1',
  wifiScan: [{ bssid: 'AP1', rssi: -70 }, { bssid: 'AP2', rssi: -39 }],
  previousPosition: { floorId: 'f1', x: 250, y: 100 },
  imu: { steps: 5, headingDeg: 90, stepLengthMeters: 0.7 }
}, { fingerprints });
assert.equal(fused.floorId, 'f1');
assert.ok(typeof fused.x === 'number');
assert.ok(fused.method === 'wifi-imu-fused' || fused.method === 'wifi-fingerprint');
assert.equal(fused.privacy.storesRawWifiScan, false);

const corrected = estimatePosition({
  floorId: 'f1',
  wifiScan: [{ bssid: 'AP1', rssi: -70 }, { bssid: 'AP2', rssi: -39 }],
  landmarkFix: { floorId: 'f1', x: 500, y: 500, confidence: 1 }
}, { fingerprints });
assert.equal(corrected.method, 'landmark-corrected');
assert.ok(corrected.x > 450);

console.log('wifi-imu-navigation tests passed');
