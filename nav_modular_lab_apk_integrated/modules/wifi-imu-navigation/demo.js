import { estimatePosition, summarizeFingerprints, loadFingerprints } from './src/index.js';

const fingerprints = loadFingerprints();
console.log('Fingerprint summary:');
console.log(JSON.stringify(summarizeFingerprints(fingerprints), null, 2));

// Sample scan from the bundled app-debug.apk fingerprint assets.
const request = {
  floorId: 'F1_M1-F1',
  wifiScan: [
    { bssid: 'c0:c7:0a:56:e1:68', rssi: -38 },
    { bssid: 'c0:c7:0a:96:e1:68', rssi: -38 },
    { bssid: 'c0:c7:0a:96:e1:69', rssi: -39 },
    { bssid: 'c0:c7:0a:16:e1:68', rssi: -39 },
    { bssid: 'c0:c7:0a:d6:e1:68', rssi: -39 }
  ],
  previousPosition: { floorId: 'F1_M1-F1', x: 210, y: 150 },
  imu: { steps: 6, headingDeg: 90, stepLengthMeters: 0.72 }
};

console.log('\nEstimated position:');
console.log(JSON.stringify(estimatePosition(request, { fingerprints }), null, 2));
