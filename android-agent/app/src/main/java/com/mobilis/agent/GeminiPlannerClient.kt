package com.mobilis.agent

import org.json.JSONArray
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

data class PlannedAndroidStep(
    val action: String,
    val target: String,
    val value: String,
    val x: Float = 0f,
    val y: Float = 0f
)

class GeminiPlannerClient {

    fun planNextStep(userCommand: String, uiNodes: List<String>, installedApps: List<String>): PlannedAndroidStep {
        val apiKey = BuildConfig.GEMINI_API_KEY
        if (apiKey.isBlank()) {
            return PlannedAndroidStep("error", "", "GEMINI_API_KEY not configured in secrets")
        }

        val endpoint = URL("https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key=$apiKey")
        val conn = (endpoint.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            setRequestProperty("Content-Type", "application/json")
            doOutput = true
        }

        val prompt = """
            You control an Android phone via AccessibilityService.
            Return ONLY JSON: {"action":"open_app|uninstall|whatsapp_text|whatsapp_voice|tap|done","target":"package or contact or viewId","value":"text message","x":0,"y":0}
            Command: $userCommand
            Installed Apps: ${installedApps.take(40)}
            UI Nodes: ${uiNodes.take(40)}
        """.trimIndent()

        val payload = JSONObject().apply {
            put("contents", JSONArray().put(
                JSONObject().put("parts", JSONArray().put(JSONObject().put("text", prompt)))
            ))
            put("generationConfig", JSONObject().put("responseMimeType", "application/json"))
        }

        OutputStreamWriter(conn.outputStream).use { it.write(payload.toString()) }
        val raw = conn.inputStream.bufferedReader().readText()
        val text = JSONObject(raw)
            .getJSONArray("candidates")
            .getJSONObject(0)
            .getJSONObject("content")
            .getJSONArray("parts")
            .getJSONObject(0)
            .getString("text")

        val step = JSONObject(text)
        return PlannedAndroidStep(
            action = step.optString("action", "done"),
            target = step.optString("target", ""),
            value = step.optString("value", ""),
            x = step.optDouble("x", 0.0).toFloat(),
            y = step.optDouble("y", 0.0).toFloat()
        )
    }
}
