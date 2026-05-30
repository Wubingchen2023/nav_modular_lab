import { estimatePosition } from './src/index.js';

const request = {
  floorId: 'tku-tamsui-main',
  wifiScan: [
    { bssid: 'AP-TKU-01', rssi: -55 },
    { bssid: 'AP-TKU-02', rssi: -45 },
    { bssid: 'AP-TKU-03', rssi: -70 }
  ],
  previousPosition: { floorId: 'tku-tamsui-main', x: 390, y: 292 },
  imu: { steps: 8, headingDeg: 90, stepLengthMeters: 0.72 }
};

console.log(JSON.stringify(estimatePosition(request), null, 2));
