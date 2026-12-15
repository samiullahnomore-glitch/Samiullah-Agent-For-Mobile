package com.mobilis.agent

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.core.content.ContextCompat

class MobilisActionExecutor(private val context: Context) {

    private val mainHandler = Handler(Looper.getMainLooper())

    fun listInstalledPackages(): List<String> {
        val pm = context.packageManager
        val mainIntent = Intent(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_LAUNCHER)
        }
        val resolved = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.queryIntentActivities(mainIntent, PackageManager.ResolveInfoFlags.of(0L))
        } else {
            @Suppress("DEPRECATION")
            pm.queryIntentActivities(mainIntent, 0)
        }
        return resolved
            .map { info ->
                val label = info.loadLabel(pm).toString()
                val pkg = info.activityInfo.packageName
                "$label ($pkg)"
            }
            .distinct()
            .sorted()
    }

    fun execute(step: PlannedAndroidStep): String {
        val svc = MobilisAccessibilityService.instance
        return when (step.action) {
            "error" -> "Error: ${step.value}"
            "open_app" -> {
                if (openApp(step.target)) "Opened ${step.target}"
                else "App not found: ${step.target}"
            }
            "uninstall" -> {
                requestUninstall(step.target)
                "Uninstall dialog opened for ${step.target}"
            }
            "whatsapp_text" -> {
                if (svc == null) {
                    "Enable Accessibility Service first so Mobilis can tap & send WhatsApp messages."
                } else {
                    sendWhatsAppMessage(step.target, step.value, isVoiceNote = false)
                    "Sending WhatsApp message to ${step.target}"
                }
            }
            "whatsapp_voice" -> {
                if (svc == null) {
                    "Enable Accessibility Service first so Mobilis can record WhatsApp voice notes."
                } else {
                    sendWhatsAppMessage(step.target, step.value, isVoiceNote = true)
                    "Recording WhatsApp voice note for ${step.target}"
                }
            }
            "system_setting" -> openSystemSetting(step.target)
            "call" -> placeCall(step.target)
            "tap" -> {
                if (svc == null) "Enable Accessibility Service to tap screen."
                else {
                    svc.tapAt(step.x, step.y)
                    "Tapped (${step.x.toInt()}, ${step.y.toInt()})"
                }
            }
            "done" -> step.value.ifBlank { "Task completed." }
            else -> "Executed ${step.action}: ${step.target}"
        }
    }

    fun openApp(packageName: String): Boolean {
        return try {
            val intent = context.packageManager.getLaunchIntentForPackage(packageName) ?: return false
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            true
        } catch (_: Exception) {
            false
        }
    }

    fun requestUninstall(packageName: String) {
        try {
            val intent = Intent(Intent.ACTION_DELETE).apply {
                data = Uri.parse("package:$packageName")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            mainHandler.postDelayed({
                val svc = MobilisAccessibilityService.instance ?: return@postDelayed
                if (!svc.clickByText("OK")) {
                    svc.clickByText("Uninstall")
                }
            }, 900)
        } catch (_: Exception) {
        }
    }

    fun openSystemSetting(settingName: String): String {
        val action = when (settingName.lowercase()) {
            "wifi", "wi-fi" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                Settings.Panel.ACTION_WIFI
            } else {
                Settings.ACTION_WIFI_SETTINGS
            }
            "bluetooth" -> Settings.ACTION_BLUETOOTH_SETTINGS
            "sound", "volume" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                Settings.Panel.ACTION_VOLUME
            } else {
                Settings.ACTION_SOUND_SETTINGS
            }
            "display", "brightness" -> Settings.ACTION_DISPLAY_SETTINGS
            else -> Settings.ACTION_SETTINGS
        }
        return try {
            val intent = Intent(action).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
            context.startActivity(intent)
            "Opened $settingName settings"
        } catch (_: Exception) {
            val fallback = Intent(Settings.ACTION_SETTINGS).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
            context.startActivity(fallback)
            "Opened device settings"
        }
    }

    fun placeCall(phoneNumber: String): String {
        val cleaned = phoneNumber.replace(Regex("[^+0-9*#]"), "")
        if (cleaned.isBlank()) return "No phone number specified."
        val hasCallPerm = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.CALL_PHONE
        ) == PackageManager.PERMISSION_GRANTED
        val intentAction = if (hasCallPerm) Intent.ACTION_CALL else Intent.ACTION_DIAL
        return try {
            val intent = Intent(intentAction, Uri.parse("tel:$cleaned")).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            if (hasCallPerm) "Calling $cleaned" else "Dialer opened for $cleaned"
        } catch (e: Exception) {
            "Call failed: ${e.message}"
        }
    }

    fun sendWhatsAppMessage(contactName: String, message: String, isVoiceNote: Boolean) {
        if (!openApp("com.whatsapp")) return
        mainHandler.postDelayed({
            val svc = MobilisAccessibilityService.instance ?: return@postDelayed
            svc.clickByText(contactName)
            mainHandler.postDelayed({
                if (isVoiceNote) {
                    svc.holdViewForVoiceNote("com.whatsapp:id/voice_note_btn", 5000L)
                } else {
                    svc.setTextByViewId("com.whatsapp:id/entry", message)
                    svc.clickByViewId("com.whatsapp:id/send")
                }
            }, 900)
        }, 1200)
    }
}
