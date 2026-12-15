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
            return PlannedAndroidStep("error", "", "GEMINI_API_KEY not configured in GitHub Secrets / local.properties")
        }

        return try {
            val endpoint = URL("https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key=$apiKey")
            val conn = (endpoint.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 15000
                readTimeout = 25000
                setRequestProperty("Content-Type", "application/json")
                doOutput = true
            }

            val prompt = """
                You are Mobilis, an Android phone automation agent supporting English, Roman Urdu, and Hinglish commands.
                Return ONLY valid JSON with no markdown fences:
                {"action":"open_app|uninstall|whatsapp_text|whatsapp_voice|system_setting|call|tap|done","target":"package name, contact name, setting name (wifi|bluetooth|sound|display|settings), or phone number","value":"text message or status","x":0,"y":0}
                Command: $userCommand
                Installed Apps: ${installedApps.take(50)}
                UI Nodes: ${uiNodes.take(40)}
            """.trimIndent()

            val payload = JSONObject().apply {
                put("contents", JSONArray().put(
                    JSONObject().put("parts", JSONArray().put(JSONObject().put("text", prompt)))
                ))
                put("generationConfig", JSONObject().put("responseMimeType", "application/json"))
            }

            OutputStreamWriter(conn.outputStream).use { it.write(payload.toString()) }

            val statusCode = conn.responseCode
            val stream = if (statusCode >= 400) conn.errorStream else conn.inputStream
            val raw = stream?.bufferedReader()?.use { it.readText() } ?: ""

            if (statusCode >= 400) {
                val errMsg = try {
                    JSONObject(raw).optJSONObject("error")?.optString("message") ?: raw
                } catch (_: Exception) {
                    raw
                }
                return PlannedAndroidStep("error", "", "Gemini HTTP $statusCode: $errMsg")
            }

            val text = JSONObject(raw)
                .getJSONArray("candidates")
                .getJSONObject(0)
                .getJSONObject("content")
                .getJSONArray("parts")
                .getJSONObject(0)
                .getString("text")
                .trim()
                .removePrefix("```json")
                .removePrefix("```")
                .removeSuffix("```")
                .trim()

            val step = JSONObject(text)
            PlannedAndroidStep(
                action = step.optString("action", "done"),
                target = step.optString("target", ""),
                value = step.optString("value", ""),
                x = step.optDouble("x", 0.0).toFloat(),
                y = step.optDouble("y", 0.0).toFloat()
            )
        } catch (e: Exception) {
            PlannedAndroidStep("error", "", e.message ?: "Request failed")
        }
    }
}
