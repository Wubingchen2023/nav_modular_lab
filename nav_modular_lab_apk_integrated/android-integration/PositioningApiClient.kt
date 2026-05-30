package com.example.wififingerprintcollector.integration

import org.json.JSONArray
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

/**
 * Android source project bridge example.
 *
 * This file is meant for the APK source project, not for direct binary APK patching.
 * Emulator baseUrl: http://10.0.2.2:4100
 * Physical phone baseUrl: http://<your-computer-LAN-IP>:4100
 */
class PositioningApiClient(private val baseUrl: String) {
    fun estimatePosition(
        floorId: String,
        wifiScan: List<Pair<String, Int>>,
        previousX: Double? = null,
        previousY: Double? = null,
        headingDeg: Double? = null,
        steps: Int? = null
    ): JSONObject {
        val body = JSONObject()
            .put("floorId", floorId)
            .put("wifiScan", JSONArray(wifiScan.map { (bssid, rssi) ->
                JSONObject().put("bssid", bssid).put("rssi", rssi)
            }))

        if (previousX != null && previousY != null) {
            body.put("previousPosition", JSONObject()
                .put("floorId", floorId)
                .put("x", previousX)
                .put("y", previousY))
        }
        if (headingDeg != null && steps != null) {
            body.put("imu", JSONObject()
                .put("steps", steps)
                .put("headingDeg", headingDeg)
                .put("stepLengthMeters", 0.72))
        }

        val url = URL("$baseUrl/api/modules/wifi-imu-navigation/estimate")
        val connection = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            doOutput = true
        }
        OutputStreamWriter(connection.outputStream, Charsets.UTF_8).use { it.write(body.toString()) }
        val responseText = connection.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        return JSONObject(responseText)
    }
}
