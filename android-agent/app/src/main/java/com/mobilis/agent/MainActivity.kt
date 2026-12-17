package com.mobilis.agent

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.speech.RecognizerIntent
import android.text.InputType
import android.text.TextUtils
import android.view.ViewGroup
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.security.MessageDigest

class MainActivity : AppCompatActivity() {

    private lateinit var executor: MobilisActionExecutor
    private val planner = GeminiPlannerClient()
    private lateinit var prefs: SharedPreferences

    private var inputField: EditText? = null
    private var statusLabel: TextView? = null
    private var accessibilityBadge: TextView? = null

    private val speechLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == RESULT_OK) {
            val spoken = result.data
                ?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
                ?.firstOrNull()
            if (!spoken.isNullOrBlank()) {
                inputField?.setText(spoken)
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
        prefs = getSharedPreferences("mobilis_account_prefs", Context.MODE_PRIVATE)
        supportActionBar?.title = "Mobilis Agent"

        permissionLauncher.launch(
            arrayOf(Manifest.permission.RECORD_AUDIO, Manifest.permission.CALL_PHONE)
        )

        renderCurrentScreen()
    }

    override fun onResume() {
        super.onResume()
        refreshAccessibilityStatus()
    }

    private fun renderCurrentScreen() {
        val loggedIn = prefs.getBoolean("logged_in", false)
        val questionsDone = prefs.getBoolean("questions_done", false)
        when {
            !loggedIn -> showLoginScreen()
            !questionsDone -> showImportantQuestionsScreen(isEditing = false)
            else -> showStudioScreen()
        }
    }

    private fun hashText(raw: String): String {
        val bytes = MessageDigest.getInstance("SHA-256").digest(raw.trim().toByteArray())
        return bytes.joinToString("") { "%02x".format(it) }
    }

    private fun showLoginScreen() {
        val savedEmail = prefs.getString("account_email", "") ?: ""
        val hasAccount = savedEmail.isNotBlank()

        val root = ScrollView(this).apply {
            setBackgroundColor(Color.parseColor("#0F172A"))
            isFillViewport = true
        }
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(28), dp(20), dp(28))
        }

        val title = TextView(this).apply {
            text = if (hasAccount) "Mobilis Login" else "Create Mobilis Account"
            textSize = 24f
            setTypeface(null, Typeface.BOLD)
            setTextColor(Color.WHITE)
        }
        val subtitle = TextView(this).apply {
            text = if (hasAccount) {
                "Enter your email and PIN to sign in. Next you will access Important Questions or Agent Studio."
            } else {
                "Step 1: Create your email and PIN. In the next step, you will answer 5 Important Questions."
            }
            textSize = 13f
            setTextColor(Color.parseColor("#94A3B8"))
            setPadding(0, dp(6), 0, dp(20))
        }

        val emailInput = styledInput("Email (e.g., name@gmail.com)", InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS).apply {
            if (hasAccount) setText(savedEmail)
        }
        val phoneInput = styledInput("Mobile Number (e.g., +15551234567)", InputType.TYPE_CLASS_PHONE).apply {
            val savedPhone = prefs.getString("account_phone", "") ?: ""
            if (savedPhone.isNotBlank()) setText(savedPhone)
        }
        val pinInput = styledInput("4+ Digit PIN / Password", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD)
        val errorLabel = TextView(this).apply {
            textSize = 12f
            setTextColor(Color.parseColor("#FCA5A5"))
            setPadding(0, dp(4), 0, dp(10))
        }

        val loginBtn = styledButton(
            if (hasAccount) "Sign In" else "Create Account & Continue",
            "#2563EB",
            Color.WHITE
        ) {
            val email = emailInput.text.toString().trim().lowercase()
            val phone = phoneInput.text.toString().trim()
            val pin = pinInput.text.toString().trim()
            if (!email.contains("@") || email.length < 5) {
                errorLabel.text = "Please enter a valid email address."
                return@styledButton
            }
            if (!hasAccount && phone.length < 10) {
                errorLabel.text = "Please enter a valid mobile number (e.g., +15551234567)."
                return@styledButton
            }
            if (pin.length < 4) {
                errorLabel.text = "PIN must be at least 4 characters long."
                return@styledButton
            }

            if (hasAccount) {
                val storedHash = prefs.getString("pin_hash", "") ?: ""
                if (email != savedEmail || hashText(pin) != storedHash) {
                    errorLabel.text = "Incorrect email or PIN. Please try again."
                    return@styledButton
                }
                prefs.edit().putBoolean("logged_in", true).apply()
            } else {
                prefs.edit()
                    .putString("account_email", email)
                    .putString("account_phone", phone)
                    .putString("pin_hash", hashText(pin))
                    .putBoolean("logged_in", true)
                    .apply()
            }
            renderCurrentScreen()
        }

        layout.addView(title)
        layout.addView(subtitle)
        layout.addView(emailInput, spaceParams(bottom = 12))
        if (!hasAccount) {
            layout.addView(phoneInput, spaceParams(bottom = 12))
        }
        layout.addView(pinInput, spaceParams(bottom = 8))
        layout.addView(errorLabel)
        layout.addView(loginBtn, spaceParams(bottom = 12))

        if (hasAccount && prefs.getBoolean("questions_done", false)) {
            val resetHint = TextView(this).apply {
                text = "Security Question: ${prefs.getString("security_question", "")}"
                textSize = 12f
                setTextColor(Color.parseColor("#CBD5E1"))
                setPadding(0, dp(12), 0, dp(6))
            }
            val recoveryInput = styledInput("Security answer (if you forgot your PIN)", InputType.TYPE_CLASS_TEXT)
            val recoverBtn = styledButton("Reset PIN with Security Answer", "#334155", Color.WHITE) {
                val ans = recoveryInput.text.toString().trim().lowercase()
                val storedAnsHash = prefs.getString("security_answer_hash", "") ?: ""
                val newPin = pinInput.text.toString().trim()
                if (ans.isBlank() || hashText(ans) != storedAnsHash) {
                    errorLabel.text = "Security answer does not match."
                } else if (newPin.length < 4) {
                    errorLabel.text = "Enter a new 4+ character PIN in the PIN field above."
                } else {
                    prefs.edit()
                        .putString("pin_hash", hashText(newPin))
                        .putBoolean("logged_in", true)
                        .apply()
                    renderCurrentScreen()
                }
            }
            layout.addView(resetHint)
            layout.addView(recoveryInput, spaceParams(bottom = 10))
            layout.addView(recoverBtn, spaceParams(bottom = 12))
        }

        root.addView(layout)
        setContentView(root)
    }

    private fun showImportantQuestionsScreen(isEditing: Boolean) {
        val root = ScrollView(this).apply {
            setBackgroundColor(Color.parseColor("#0F172A"))
            isFillViewport = true
        }
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(24), dp(20), dp(28))
        }

        val title = TextView(this).apply {
            text = "Important Questions (Setup & Security)"
            textSize = 21f
            setTypeface(null, Typeface.BOLD)
            setTextColor(Color.WHITE)
        }
        val subtitle = TextView(this).apply {
            text = "These 5 required questions personalize your agent and protect account recovery."
            textSize = 13f
            setTextColor(Color.parseColor("#94A3B8"))
            setPadding(0, dp(4), 0, dp(16))
        }

        val nameInput = styledInput("1. Your Full Name or Nickname (e.g., Alex)", InputType.TYPE_CLASS_TEXT).apply {
            setText(prefs.getString("display_name", "") ?: "")
        }

        val langLabel = fieldLabel("2. Preferred command language:")
        val languages = arrayOf("English", "Roman Urdu", "Hinglish")
        val langSpinner = styledSpinner(languages).apply {
            val savedLang = prefs.getString("preferred_language", "English")
            val idx = languages.indexOf(savedLang)
            if (idx >= 0) setSelection(idx)
        }

        val secLabel = fieldLabel("3. Important Security Question & Answer:")
        val questions = arrayOf(
            "What is your childhood best friend's name?",
            "What was the model of your first mobile phone?",
            "What is the name of your favorite city?",
            "What is your family's special nickname for you?"
        )
        val secSpinner = styledSpinner(questions).apply {
            val savedQ = prefs.getString("security_question", questions[0])
            val idx = questions.indexOf(savedQ)
            if (idx >= 0) setSelection(idx)
        }
        val secAnswerInput = styledInput("Enter your security answer", InputType.TYPE_CLASS_TEXT)

        val contactInput = styledInput("4. Favorite WhatsApp / Call Contact (e.g., Abdullah)", InputType.TYPE_CLASS_TEXT).apply {
            setText(prefs.getString("favorite_contact", "Abdullah") ?: "Abdullah")
        }

        val safetyLabel = fieldLabel("5. Safety Rule (Confirmation before actions):")
        val safetyOptions = arrayOf(
            "Ask before sensitive actions (Recommended)",
            "Only ask before uninstalling apps"
        )
        val safetySpinner = styledSpinner(safetyOptions).apply {
            val savedSafety = prefs.getString("safety_mode", safetyOptions[0])
            val idx = safetyOptions.indexOf(savedSafety)
            if (idx >= 0) setSelection(idx)
        }

        val errLabel = TextView(this).apply {
            textSize = 12f
            setTextColor(Color.parseColor("#FCA5A5"))
            setPadding(0, dp(4), 0, dp(8))
        }

        val saveBtn = styledButton("Save & Open Studio", "#059669", Color.WHITE) {
            val name = nameInput.text.toString().trim()
            val answer = secAnswerInput.text.toString().trim().lowercase()
            val contact = contactInput.text.toString().trim()

            if (name.isBlank()) {
                errLabel.text = "Question 1: Please enter your name."
                return@styledButton
            }
            if (answer.isBlank() && !isEditing) {
                errLabel.text = "Question 3: Please enter a security answer."
                return@styledButton
            }
            if (contact.isBlank()) {
                errLabel.text = "Question 4: Please enter a favorite contact."
                return@styledButton
            }

            val editor = prefs.edit()
                .putString("display_name", name)
                .putString("preferred_language", langSpinner.selectedItem.toString())
                .putString("security_question", secSpinner.selectedItem.toString())
                .putString("favorite_contact", contact)
                .putString("safety_mode", safetySpinner.selectedItem.toString())
                .putBoolean("questions_done", true)

            if (answer.isNotBlank()) {
                editor.putString("security_answer_hash", hashText(answer))
            }
            editor.apply()
            showStudioScreen()
        }

        layout.addView(title)
        layout.addView(subtitle)
        layout.addView(nameInput, spaceParams(bottom = 12))
        layout.addView(langLabel)
        layout.addView(langSpinner, spaceParams(bottom = 12))
        layout.addView(secLabel)
        layout.addView(secSpinner, spaceParams(bottom = 8))
        layout.addView(secAnswerInput, spaceParams(bottom = 12))
        layout.addView(contactInput, spaceParams(bottom = 12))
        layout.addView(safetyLabel)
        layout.addView(safetySpinner, spaceParams(bottom = 12))
        layout.addView(errLabel)
        layout.addView(saveBtn, spaceParams(bottom = 10))

        if (isEditing) {
            val backBtn = styledButton("Back to Agent Studio", "#334155", Color.WHITE) {
                showStudioScreen()
            }
            layout.addView(backBtn, spaceParams(bottom = 10))
        }

        root.addView(layout)
        setContentView(root)
    }

    private fun showStudioScreen() {
        val userName = prefs.getString("display_name", "User") ?: "User"
        val favContact = prefs.getString("favorite_contact", "Sara") ?: "Sara"

        val rootScroll = ScrollView(this).apply {
            setBackgroundColor(Color.parseColor("#0F172A"))
            isFillViewport = true
        }

        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(24), dp(20), dp(24))
        }

        val titleText = TextView(this).apply {
            text = "Welcome, $userName"
            textSize = 22f
            setTypeface(null, Typeface.BOLD)
            setTextColor(Color.WHITE)
        }

        val subtitleText = TextView(this).apply {
            text = "Mobilis Real-Device Agent · Favorite contact: $favContact"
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

        inputField = styledInput(
            "Command (e.g., Send WhatsApp to $favContact saying Hello)",
            InputType.TYPE_CLASS_TEXT
        )

        val runBtn = styledButton("Run Command", "#2563EB", Color.WHITE) {
            runCommand(inputField?.text?.toString() ?: "")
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

        val editQuestionsBtn = styledButton("Edit Important Questions", "#1E293B", Color.WHITE) {
            showImportantQuestionsScreen(isEditing = true)
        }

        val logoutBtn = styledButton("Logout", "#7F1D1D", Color.WHITE) {
            prefs.edit().putBoolean("logged_in", false).apply()
            showLoginScreen()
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
        layout.addView(appInfoBtn, spaceParams(bottom = 10))
        layout.addView(editQuestionsBtn, spaceParams(bottom = 10))
        layout.addView(logoutBtn, spaceParams(bottom = 16))
        layout.addView(statusLabel)

        rootScroll.addView(layout)
        setContentView(rootScroll)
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
        val badge = accessibilityBadge ?: return
        val active = isAccessibilityEnabled()
        if (active) {
            badge.text = "Accessibility Service: ACTIVE (Ready to automate)"
            badge.setTextColor(Color.parseColor("#6EE7B7"))
            badge.background = cardDrawable("#064E3B", "#059669")
        } else {
            badge.text = "Accessibility Service: NOT ENABLED (Tap below to turn ON)"
            badge.setTextColor(Color.parseColor("#FDE68A"))
            badge.background = cardDrawable("#451A03", "#D97706")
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
            statusLabel?.text = "Speech recognizer unavailable on this device. Please type your command."
        }
    }

    private fun runCommand(command: String) {
        if (command.isBlank()) return
        statusLabel?.text = "Planning: $command"
        CoroutineScope(Dispatchers.IO).launch {
            val nodes = MobilisAccessibilityService.instance?.dumpInteractiveNodes() ?: emptyList()
            val pkgs = executor.listInstalledPackages()
            val step = planner.planNextStep(command, nodes, pkgs)
            withContext(Dispatchers.Main) {
                val resultMsg = executor.execute(step)
                statusLabel?.text = "Result (${step.action}): $resultMsg"
            }
        }
    }

    private fun styledInput(hintText: String, type: Int): EditText {
        return EditText(this).apply {
            hint = hintText
            inputType = type
            setTextColor(Color.WHITE)
            setHintTextColor(Color.parseColor("#64748B"))
            background = cardDrawable("#1E293B", "#334155")
            setPadding(dp(14), dp(14), dp(14), dp(14))
        }
    }

    private fun fieldLabel(textValue: String): TextView {
        return TextView(this).apply {
            text = textValue
            textSize = 13f
            setTypeface(null, Typeface.BOLD)
            setTextColor(Color.parseColor("#E2E8F0"))
            setPadding(0, dp(4), 0, dp(6))
        }
    }

    private fun styledSpinner(options: Array<String>): Spinner {
        return Spinner(this).apply {
            background = cardDrawable("#E2E8F0", "#94A3B8")
            setPadding(dp(8), dp(6), dp(8), dp(6))
            adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, options)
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
