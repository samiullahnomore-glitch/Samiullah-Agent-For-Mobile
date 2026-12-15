package com.mobilis.agent

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.speech.RecognizerIntent
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity : Activity() {

    private lateinit var executor: MobilisActionExecutor
    private val planner = GeminiPlannerClient()
    private lateinit var inputField: EditText
    private lateinit var statusLabel: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        executor = MobilisActionExecutor(this)

        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 64, 48, 48)
        }

        statusLabel = TextView(this).apply {
            text = "Mobilis Real-Device Agent"
            textSize = 18f
        }
        inputField = EditText(this).apply {
            hint = "Command (e.g., WhatsApp Abdullah)"
        }

        val runBtn = Button(this).apply {
            text = "Run Command"
            setOnClickListener { runCommand(inputField.text.toString()) }
        }

        val voiceBtn = Button(this).apply {
            text = "Voice Command"
            setOnClickListener {
                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                }
                startActivityForResult(intent, 1001)
            }
        }

        val enableBtn = Button(this).apply {
            text = "Enable Accessibility Service"
            setOnClickListener {
                startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
            }
        }

        layout.addView(statusLabel)
        layout.addView(inputField)
        layout.addView(runBtn)
        layout.addView(voiceBtn)
        layout.addView(enableBtn)
        setContentView(layout)
    }

    private fun runCommand(command: String) {
        if (command.isBlank()) return
        statusLabel.text = "Planning: $command"
        CoroutineScope(Dispatchers.IO).launch {
            val nodes = MobilisAccessibilityService.instance?.dumpInteractiveNodes() ?: emptyList()
            val pkgs = executor.listInstalledPackages()
            val step = planner.planNextStep(command, nodes, pkgs)
            withContext(Dispatchers.Main) {
                executor.execute(step)
                statusLabel.text = "Executed: ${step.action} -> ${step.target}"
            }
        }
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == 1001 && resultCode == RESULT_OK) {
            val spoken = data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()
            if (!spoken.isNullOrBlank()) {
                inputField.setText(spoken)
                runCommand(spoken)
            }
        }
    }
}
