# nav_modular_lab APK 整合版：Wi‑Fi + IMU 定位組

這份資料夾把先前完成的 `modules/wifi-imu-navigation` 定位組程式，和你上傳的 `app-debug.apk` 做整合。

## 整合內容

| 位置 | 說明 |
| --- | --- |
| `android/app-debug.apk` | 原始 APK 檔，保留為手機端安裝檔。 |
| `android/apk-assets/` | 從 APK 中取出的 Wi-Fi 指紋 CSV、錨點 CSV、地圖 metadata。 |
| `modules/wifi-imu-navigation/data/fingerprints.json` | 已把 APK 內的 `wifi_fingerprint_records.csv` 轉成後端定位模組可直接使用的 JSON 指紋資料。 |
| `modules/wifi-imu-navigation/src/index.js` | Wi-Fi RSSI 指紋比對、IMU 步數方向推估、定位融合。 |
| `integration/gateway/server.js` | 不需額外套件的 Node.js API Gateway，可讓 App 或前端呼叫定位 API。 |
| `tools/convert-apk-fingerprints.js` | 之後 APK 匯出新的 CSV 後，可重新轉換成 `fingerprints.json`。 |
| `android-integration/PositioningApiClient.kt` | 若你之後有 Android 原始碼，可把這個 Kotlin 範例放進 App 中呼叫後端定位 API。 |

> 注意：目前只有 APK 二進位檔，沒有 Android Studio 原始碼，因此不能安全地把新邏輯直接寫回 APK 並重新編譯簽章。本整合版採用「APK 作為 Wi-Fi 指紋資料來源 + Node.js Gateway 作為定位後端」的方式完成串接。

## 執行方式

解壓縮後進入資料夾：

```powershell
cd C:\Users\User\Downloads\nav_modular_lab_apk_integrated
npm install
npm run check
npm run demo:wifi-imu
npm start
```

啟動後可開啟：

```text
http://localhost:4100/health
http://localhost:4100/api/modules/wifi-imu-navigation/summary
```

## 定位 API

### POST `/api/modules/wifi-imu-navigation/estimate`

輸入範例：

```json
{
  "floorId": "F1_M1-F1",
  "wifiScan": [
    { "bssid": "c0:c7:0a:56:e1:68", "rssi": -38 },
    { "bssid": "c0:c7:0a:96:e1:68", "rssi": -38 },
    { "bssid": "c0:c7:0a:96:e1:69", "rssi": -39 }
  ],
  "previousPosition": { "floorId": "F1_M1-F1", "x": 210, "y": 150 },
  "imu": { "steps": 6, "headingDeg": 90, "stepLengthMeters": 0.72 }
}
```

輸出範例會包含：

```json
{
  "floorId": "F1_M1-F1",
  "x": 220.4,
  "y": 148.8,
  "headingDeg": 90,
  "confidence": 0.86,
  "method": "wifi-imu-fused"
}
```

## 手機端連線方式

若使用 Android Emulator，App 呼叫電腦本機 Gateway 時，base URL 通常使用：

```text
http://10.0.2.2:4100
```

若使用實體手機，請讓手機和電腦連到同一個 Wi-Fi，然後使用電腦區網 IP，例如：

```text
http://192.168.1.23:4100
```

## 重新轉換 APK 匯出的 Wi-Fi 指紋

如果之後 App 收集到新的 `wifi_fingerprint_records.csv`，把它放到：

```text
android/apk-assets/wifi_fingerprint_records.csv
```

再執行：

```powershell
npm run convert:apk-fingerprints
npm run check
```

## 已完成的定位組重點

- Wi-Fi 指紋資料放在後端 JSON，不放使用者端。
- 使用者端只需要送 Wi-Fi 掃描結果與步數、方向等感測器摘要。
- 後端回傳平面圖像素座標、方向、可信度與定位方法。
- 支援 Wi-Fi-only、IMU-only、Wi-Fi + IMU 融合，以及 QR Code / 地標校正擴充欄位。
