package com.mobilis.agent

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper

class MobilisActionExecutor(private val context: Context) {

    private val mainHandler = Handler(Looper.getMainLooper())

    fun listInstalledPackages(): List<String> {
        return context.packageManager.getInstalledApplications(0).map { it.packageName }
    }

    fun execute(step: PlannedAndroidStep) {
        val svc = MobilisAccessibilityService.instance
        when (step.action) {
            "open_app" -> openApp(step.target)
            "uninstall" -> requestUninstall(step.target)
            "whatsapp_text" -> sendWhatsAppMessage(step.target, step.value, isVoiceNote = false)
            "whatsapp_voice" -> sendWhatsAppMessage(step.target, step.value, isVoiceNote = true)
            "tap" -> svc?.tapAt(step.x, step.y)
        }
    }

    fun openApp(packageName: String): Boolean {
        val intent = context.packageManager.getLaunchIntentForPackage(packageName) ?: return false
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        return true
    }

    fun requestUninstall(packageName: String) {
        val intent = Intent(Intent.ACTION_DELETE).apply {
            data = Uri.parse("package:$packageName")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        mainHandler.postDelayed({
            MobilisAccessibilityService.instance?.clickByText("OK")
        }, 900)
    }

    fun sendWhatsAppMessage(contactName: String, message: String, isVoiceNote: Boolean) {
        openApp("com.whatsapp")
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
            }, 800)
        }, 1100)
    }
}
