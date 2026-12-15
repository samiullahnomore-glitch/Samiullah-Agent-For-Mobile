package com.mobilis.agent

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.speech.RecognizerIntent
import android.text.TextUtils
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity : AppCompatActivity() {

    private lateinit var executor: MobilisActionExecutor
    private val planner = GeminiPlannerClient()
    private lateinit var inputField: EditText
    private lateinit var statusLabel: TextView
    private lateinit var accessibilityBadge: TextView

    private val speechLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == RESULT_OK) {
            val spoken = result.data
                ?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
                ?.firstOrNull()
            if (!spoken.isNullOrBlank()) {
                inputField.setText(spoken)
                runCommand(spoken)
            }
        }
    }

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        executor = MobilisActionExecutor(this)
        supportActionBar?.title = "Mobilis Agent"

        permissionLauncher.launch(
            arrayOf(Manifest.permission.RECORD_AUDIO, Manifest.permission.CALL_PHONE)
        )

        val rootScroll = ScrollView(this).apply {
            setBackgroundColor(Color.parseColor("#0F172A"))
            isFillViewport = true
        }

        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(24), dp(20), dp(24))
        }

        val titleText = TextView(this).apply {
            text = "Mobilis Real-Device Agent"
            textSize = 22f
            setTypeface(null, Typeface.BOLD)
            setTextColor(Color.WHITE)
        }

        val subtitleText = TextView(this).apply {
            text = "Roman Urdu, Hinglish & English commands for WhatsApp, Calls, Settings, and Apps."
            textSize = 13f
            setTextColor(Color.parseColor("#94A3B8"))
            setPadding(0, dp(4), 0, dp(16))
        }

        accessibilityBadge = TextView(this).apply {
            textSize = 13f
            setTypeface(null, Typeface.BOLD)
            setPadding(dp(14), dp(12), dp(14), dp(12))
        }

        val helperText = TextView(this).apply {
            text = "Android 13-15 tip: If Accessibility shows 'Restricted setting', tap 'Open App Info' below -> tap 3 dots (top-right) -> 'Allow restricted settings'."
            textSize = 12f
            setTextColor(Color.parseColor("#CBD5E1"))
            setPadding(0, dp(10), 0, dp(12))
        }

        inputField = EditText(this).apply {
            hint = "Command (e.g., WhatsApp Sara Assalam o Alaikum)"
            setTextColor(Color.WHITE)
            setHintTextColor(Color.parseColor("#64748B"))
            background = cardDrawable("#1E293B", "#334155")
            setPadding(dp(14), dp(14), dp(14), dp(14))
        }

        val runBtn = styledButton("Run Command", "#2563EB", Color.WHITE) {
            runCommand(inputField.text.toString())
        }

        val voiceBtn = styledButton("Voice Command (Mic)", "#1E293B", Color.WHITE) {
            launchVoiceInput()
        }

        val enableBtn = styledButton("Enable Accessibility Service", "#059669", Color.WHITE) {
            startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
        }

        val appInfoBtn = styledButton("Open App Info (Unlock Restricted Settings)", "#334155", Color.WHITE) {
            val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.parse("package:$packageName")
            }
            startActivity(intent)
        }

        statusLabel = TextView(this).apply {
            text = "Ready. Type or speak a command."
            textSize = 13f
            setTextColor(Color.parseColor("#E2E8F0"))
            background = cardDrawable("#1E293B", "#334155")
            setPadding(dp(14), dp(14), dp(14), dp(14))
        }

        layout.addView(titleText)
        layout.addView(subtitleText)
        layout.addView(accessibilityBadge)
        layout.addView(helperText)
        layout.addView(inputField, spaceParams(bottom = 12))
        layout.addView(runBtn, spaceParams(bottom = 10))
        layout.addView(voiceBtn, spaceParams(bottom = 16))
        layout.addView(enableBtn, spaceParams(bottom = 10))
        layout.addView(appInfoBtn, spaceParams(bottom = 16))
        layout.addView(statusLabel)

        rootScroll.addView(layout)
        setContentView(rootScroll)
        refreshAccessibilityStatus()
    }

    override fun onResume() {
        super.onResume()
        refreshAccessibilityStatus()
    }

    private fun isAccessibilityEnabled(): Boolean {
        if (MobilisAccessibilityService.instance != null) return true
        val expected = ComponentName(this, MobilisAccessibilityService::class.java).flattenToString()
        val enabledServices = Settings.Secure.getString(
            contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        ) ?: return false
        val splitter = TextUtils.SimpleStringSplitter(':')
        splitter.setString(enabledServices)
        while (splitter.hasNext()) {
            if (splitter.next().equals(expected, ignoreCase = true)) return true
        }
        return false
    }

    private fun refreshAccessibilityStatus() {
        val active = isAccessibilityEnabled()
        if (active) {
            accessibilityBadge.text = "Accessibility Service: ACTIVE (Ready to automate)"
            accessibilityBadge.setTextColor(Color.parseColor("#6EE7B7"))
            accessibilityBadge.background = cardDrawable("#064E3B", "#059669")
        } else {
            accessibilityBadge.text = "Accessibility Service: NOT ENABLED (Tap below to turn ON)"
            accessibilityBadge.setTextColor(Color.parseColor("#FDE68A"))
            accessibilityBadge.background = cardDrawable("#451A03", "#D97706")
        }
    }

    private fun launchVoiceInput() {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_PROMPT, "Speak your command for Mobilis")
        }
        try {
            speechLauncher.launch(intent)
        } catch (_: ActivityNotFoundException) {
            statusLabel.text = "Speech recognizer unavailable on this device. Please type your command."
        }
    }

    private fun runCommand(command: String) {
        if (command.isBlank()) return
        statusLabel.text = "Planning: $command"
        CoroutineScope(Dispatchers.IO).launch {
            val nodes = MobilisAccessibilityService.instance?.dumpInteractiveNodes() ?: emptyList()
            val pkgs = executor.listInstalledPackages()
            val step = planner.planNextStep(command, nodes, pkgs)
            withContext(Dispatchers.Main) {
                val resultMsg = executor.execute(step)
                statusLabel.text = "Result (${step.action}): $resultMsg"
            }
        }
    }

    private fun styledButton(label: String, bgHex: String, textColor: Int, onClick: () -> Unit): Button {
        return Button(this).apply {
            text = label
            isAllCaps = false
            textSize = 14f
            setTextColor(textColor)
            background = cardDrawable(bgHex, bgHex)
            setPadding(dp(16), dp(14), dp(16), dp(14))
            setOnClickListener { onClick() }
        }
    }

    private fun cardDrawable(fillHex: String, strokeHex: String): GradientDrawable {
        return GradientDrawable().apply {
            cornerRadius = dp(10).toFloat()
            setColor(Color.parseColor(fillHex))
            setStroke(dp(1), Color.parseColor(strokeHex))
        }
    }

    private fun spaceParams(bottom: Int): LinearLayout.LayoutParams {
        return LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply {
            bottomMargin = dp(bottom)
        }
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()
}
