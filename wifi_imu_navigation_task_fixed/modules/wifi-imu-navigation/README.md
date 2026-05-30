# wifi-imu-navigation 定位組模組

本模組完成定位組任務：以 Wi-Fi 指紋為主要定位依據，搭配手機步數與方向資料做 IMU 輔助修正，最後輸出目前位置、方向與可信度。

## 功能

- Wi-Fi RSSI 指紋比對：使用 KNN 找出最接近的後端指紋點。
- IMU 步數 / 方向推估：依照上一個位置、步數、步長與 heading 推估短距離位移。
- 位置融合：將 Wi-Fi 與 IMU 結果依可信度加權融合。
- QR Code / 地標校正：支援 `landmarkFix` 作為人工或 QR Code 校正位置。
- 隱私設計：輸入只需要掃描結果與感測器摘要，模組不保存原始 Wi-Fi 掃描紀錄。

## 輸入範例

```json
{
  "floorId": "tku-tamsui-main",
  "wifiScan": [
    { "bssid": "AP-TKU-01", "rssi": -55 },
    { "bssid": "AP-TKU-02", "rssi": -45 },
    { "bssid": "AP-TKU-03", "rssi": -70 }
  ],
  "previousPosition": { "floorId": "tku-tamsui-main", "x": 390, "y": 292 },
  "imu": { "steps": 8, "headingDeg": 90, "stepLengthMeters": 0.72 }
}
```

## 輸出範例

```json
{
  "floorId": "tku-tamsui-main",
  "x": 445.2,
  "y": 305.1,
  "headingDeg": 90,
  "confidence": 0.79,
  "method": "wifi-imu-fused"
}
```

## 執行

在專案根目錄：

```powershell
npm run check
npm run demo:wifi-imu
```

## 檔案說明

| 檔案 | 用途 |
| --- | --- |
| `src/index.js` | 核心定位演算法 |
| `data/fingerprints.json` | Demo 用後端 Wi-Fi 指紋資料 |
| `test/run-tests.js` | 基本測試 |
| `../../integration/gateway/routes/wifiImuNavigationRoute.js` | Gateway 串接範例 |
| `../../contracts/wifi-imu-positioning.schema.json` | API 輸入契約 |
