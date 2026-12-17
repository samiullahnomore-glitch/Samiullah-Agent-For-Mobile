import JSZip from 'jszip';

export interface KotlinSourceFile {
  path: string;
  language: 'kotlin' | 'xml' | 'yaml' | 'gradle' | 'markdown';
  content: string;
}

export const ANDROID_AGENT_FILES: KotlinSourceFile[] = [
  {
    path: 'settings.gradle.kts',
    language: 'gradle',
    content: `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "MobilisAgent"
include(":app")`,
  },
  {
    path: 'build.gradle.kts',
    language: 'gradle',
    content: `plugins {
    id("com.android.application") version "8.7.2" apply false
    id("org.jetbrains.kotlin.android") version "2.0.21" apply false
}`,
  },
  {
    path: 'gradle.properties',
    language: 'gradle',
    content: `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official`,
  },
  {
    path: 'app/build.gradle.kts',
    language: 'gradle',
    content: `import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val localProps = Properties().apply {
    val f = rootProject.file("local.properties")
    if (f.exists()) load(f.inputStream())
}

android {
    namespace = "com.mobilis.agent"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.mobilis.agent"
        minSdk = 26
        targetSdk = 35
        versionCode = 2
        versionName = "1.1"

        val apiKey = System.getenv("GEMINI_API_KEY") ?: localProps.getProperty("GEMINI_API_KEY", "")
        buildConfigField("String", "GEMINI_API_KEY", "\\"$apiKey\\"")
    }

    val ksPath = System.getenv("KEYSTORE_PATH")
    val ksFile = if (!ksPath.isNullOrBlank()) file(ksPath) else null

    signingConfigs {
        if (ksFile != null && ksFile.exists()) {
            create("release") {
                storeFile = ksFile
                storePassword = System.getenv("KEYSTORE_PASSWORD") ?: "mobilis2026"
                keyAlias = System.getenv("KEY_ALIAS") ?: "mobilis"
                keyPassword = System.getenv("KEY_PASSWORD") ?: "mobilis2026"
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            isDebuggable = false
            if (ksFile != null && ksFile.exists()) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}`,
  },
  {
    path: 'app/src/main/res/values/strings.xml',
    language: 'xml',
    content: `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">Mobilis Agent</string>
    <string name="accessibility_service_description">Allows Mobilis to observe on-screen UI elements and perform taps, text input, voice note gestures, and app actions on your behalf.</string>
</resources>`,
  },
  {
    path: 'app/src/main/res/drawable/ic_launcher_background.xml',
    language: 'xml',
    content: `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#0F172A"
        android:pathData="M0,0h108v108h-108z" />
    <path
        android:fillColor="#1E293B"
        android:pathData="M54,54m-44,0a44,44 0,1 1,88 0a44,44 0,1 1,-88 0" />
</vector>`,
  },
  {
    path: 'app/src/main/res/drawable/ic_launcher_foreground.xml',
    language: 'xml',
    content: `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#00000000"
        android:strokeColor="#FFFFFF"
        android:strokeWidth="4.5"
        android:pathData="M38,24 L70,24 Q76,24 76,30 L76,78 Q76,84 70,84 L38,84 Q32,84 32,78 L32,30 Q32,24 38,24 Z" />
    <path
        android:fillColor="#3B82F6"
        android:pathData="M57,36 L44,56 L53,56 L51,72 L64,52 L55,52 Z" />
</vector>`,
  },
  {
    path: 'app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
    language: 'xml',
    content: `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>`,
  },
  {
    path: 'app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml',
    language: 'xml',
    content: `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>`,
  },
  {
    path: 'app/src/main/AndroidManifest.xml',
    language: 'xml',
    content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.REQUEST_DELETE_PACKAGES" />
    <uses-permission android:name="android.permission.CALL_PHONE" />

    <queries>
        <intent>
            <action android:name="android.intent.action.MAIN" />
            <category android:name="android.intent.category.LAUNCHER" />
        </intent>
        <package android:name="com.whatsapp" />
    </queries>

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/Theme.AppCompat.Light.DarkActionBar">

        <activity
            android:name=".MainActivity"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <service
            android:name=".MobilisAccessibilityService"
            android:exported="true"
            android:label="@string/app_name"
            android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE">
            <intent-filter>
                <action android:name="android.accessibilityservice.AccessibilityService" />
            </intent-filter>
            <meta-data
                android:name="android.accessibilityservice"
                android:resource="@xml/accessibility_service_config" />
        </service>
    </application>
</manifest>`,
  },
  {
    path: 'app/src/main/res/xml/accessibility_service_config.xml',
    language: 'xml',
    content: `<?xml version="1.0" encoding="utf-8"?>
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
    android:accessibilityEventTypes="typeWindowStateChanged|typeWindowContentChanged"
    android:accessibilityFeedbackType="feedbackGeneric"
    android:accessibilityFlags="flagReportViewIds|flagRetrieveInteractiveWindows"
    android:canPerformGestures="true"
    android:canRetrieveWindowContent="true"
    android:description="@string/accessibility_service_description"
    android:notificationTimeout="80" />`,
  },
  {
    path: 'app/src/main/java/com/mobilis/agent/MobilisAccessibilityService.kt',
    language: 'kotlin',
    content: `package com.mobilis.agent

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Path
import android.graphics.Rect
import android.os.Bundle
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

class MobilisAccessibilityService : AccessibilityService() {

    companion object {
        var instance: MobilisAccessibilityService? = null
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {}

    override fun onInterrupt() {}

    override fun onDestroy() {
        super.onDestroy()
        instance = null
    }

    fun dumpInteractiveNodes(): List<String> {
        val root = rootInActiveWindow ?: return emptyList()
        val items = mutableListOf<String>()
        collectNodes(root, items)
        return items.take(80)
    }

    private fun collectNodes(node: AccessibilityNodeInfo, out: MutableList<String>) {
        if (node.isClickable || node.isEditable || !node.text.isNullOrBlank()) {
            val rect = Rect()
            node.getBoundsInScreen(rect)
            out.add(
                "\${node.viewIdResourceName ?: "view"}|\${node.text ?: ""}|(\${rect.centerX()},\${rect.centerY()})"
            )
        }
        for (i in 0 until node.childCount) {
            node.getChild(i)?.let { collectNodes(it, out) }
        }
    }

    fun tapAt(x: Float, y: Float): Boolean {
        val path = Path().apply { moveTo(x, y) }
        val stroke = GestureDescription.StrokeDescription(path, 0L, 60L)
        return dispatchGesture(GestureDescription.Builder().addStroke(stroke).build(), null, null)
    }

    fun clickByText(label: String): Boolean {
        val root = rootInActiveWindow ?: return false
        val matches = root.findAccessibilityNodeInfosByText(label)
        for (node in matches) {
            var target: AccessibilityNodeInfo? = node
            while (target != null && !target.isClickable) {
                target = target.parent
            }
            if (target != null && target.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                return true
            }
        }
        return false
    }

    fun setTextByViewId(viewId: String, value: String): Boolean {
        val root = rootInActiveWindow ?: return false
        val input = root.findAccessibilityNodeInfosByViewId(viewId).firstOrNull() ?: return false
        val args = Bundle().apply {
            putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, value)
        }
        return input.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
    }

    fun clickByViewId(viewId: String): Boolean {
        val root = rootInActiveWindow ?: return false
        val target = root.findAccessibilityNodeInfosByViewId(viewId).firstOrNull() ?: return false
        return target.performAction(AccessibilityNodeInfo.ACTION_CLICK)
    }

    fun holdViewForVoiceNote(viewId: String, durationMs: Long = 5000L): Boolean {
        val root = rootInActiveWindow ?: return false
        val target = root.findAccessibilityNodeInfosByViewId(viewId).firstOrNull() ?: return false
        val bounds = Rect()
        target.getBoundsInScreen(bounds)
        val path = Path().apply { moveTo(bounds.centerX().toFloat(), bounds.centerY().toFloat()) }
        val stroke = GestureDescription.StrokeDescription(path, 0L, durationMs)
        return dispatchGesture(GestureDescription.Builder().addStroke(stroke).build(), null, null)
    }
}`,
  },
  {
    path: 'app/src/main/java/com/mobilis/agent/GeminiPlannerClient.kt',
    language: 'kotlin',
    content: `package com.mobilis.agent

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
                Installed Apps: \${installedApps.take(50)}
                UI Nodes: \${uiNodes.take(40)}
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
                .removePrefix("\`\`\`json")
                .removePrefix("\`\`\`")
                .removeSuffix("\`\`\`")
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
}`,
  },
  {
    path: 'app/src/main/java/com/mobilis/agent/MobilisActionExecutor.kt',
    language: 'kotlin',
    content: `package com.mobilis.agent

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
            "error" -> "Error: \${step.value}"
            "open_app" -> {
                if (openApp(step.target)) "Opened \${step.target}"
                else "App not found: \${step.target}"
            }
            "uninstall" -> {
                requestUninstall(step.target)
                "Uninstall dialog opened for \${step.target}"
            }
            "whatsapp_text" -> {
                if (svc == null) {
                    "Enable Accessibility Service first so Mobilis can tap & send WhatsApp messages."
                } else {
                    sendWhatsAppMessage(step.target, step.value, isVoiceNote = false)
                    "Sending WhatsApp message to \${step.target}"
                }
            }
            "whatsapp_voice" -> {
                if (svc == null) {
                    "Enable Accessibility Service first so Mobilis can record WhatsApp voice notes."
                } else {
                    sendWhatsAppMessage(step.target, step.value, isVoiceNote = true)
                    "Recording WhatsApp voice note for \${step.target}"
                }
            }
            "system_setting" -> openSystemSetting(step.target)
            "call" -> placeCall(step.target)
            "tap" -> {
                if (svc == null) "Enable Accessibility Service to tap screen."
                else {
                    svc.tapAt(step.x, step.y)
                    "Tapped (\${step.x.toInt()}, \${step.y.toInt()})"
                }
            }
            "done" -> step.value.ifBlank { "Task completed." }
            else -> "Executed \${step.action}: \${step.target}"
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
            "Call failed: \${e.message}"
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
}`,
  },
  {
    path: 'app/src/main/java/com/mobilis/agent/MainActivity.kt',
    language: 'kotlin',
    content: `package com.mobilis.agent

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
                text = "Security Question: \${prefs.getString("security_question", "")}"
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
                statusLabel?.text = "Result (\${step.action}): $resultMsg"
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
}`,
  },
  {
    path: '.github/workflows/build-apk.yml',
    language: 'yaml',
    content: `name: Build Mobilis Android APK

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          java-version: '17'
          distribution: 'temurin'
      - name: Setup Gradle
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.9'
      - name: Generate Release Signing Keystore
        run: |
          rm -f app/mobilis-release.jks
          keytool -genkeypair -v \\
            -keystore app/mobilis-release.jks \\
            -alias mobilis \\
            -keyalg RSA \\
            -keysize 2048 \\
            -validity 10000 \\
            -storepass mobilis2026 \\
            -keypass mobilis2026 \\
            -dname "CN=Mobilis Agent, OU=Mobile, O=Mobilis, L=Karachi, S=Sindh, C=PK"
      - name: Build Signed Release APK
        env:
          GEMINI_API_KEY: \${{ secrets.GEMINI_API_KEY }}
          KEYSTORE_PATH: mobilis-release.jks
          KEYSTORE_PASSWORD: mobilis2026
          KEY_ALIAS: mobilis
          KEY_PASSWORD: mobilis2026
        run: gradle assembleRelease
      - name: Upload Signed Release APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: mobilis-agent-release-apk
          path: app/build/outputs/apk/release/app-release.apk`,
  },
  {
    path: 'README.md',
    language: 'markdown',
    content: `# Mobilis Real Android Agent (Signed Release APK Guide)

Note: This cloud web environment runs Node.js without the Android SDK, so binary \`.apk\` compilation happens either in Android Studio or automatically via the included GitHub Actions workflow.

## Option 1: Control Your Real Phone Right Now (No APK Needed)
Open the **Control Studio** tab in the web app, plug your Android phone into your laptop via USB (with USB Debugging enabled), and click **Connect Real Phone (USB Cable)**. Gemini directly reads your real phone screen and executes real ADB commands.

## Option 2: Build the Signed Release APK Without Android Studio (GitHub Actions)
1. Push these files to GitHub and add your \`GEMINI_API_KEY\` in Repo Settings -> Secrets -> Actions.
2. Open the **Actions** tab -> download \`mobilis-agent-release-apk\` (\`app-release.apk\`) in ~90 seconds.
3. Install \`app-release.apk\` on your phone (if Play Protect prompts, tap **More details -> Install anyway**).
4. On Android 13-15, if Accessibility shows *Restricted setting*, tap **Open App Info** inside Mobilis -> tap \`⋮\` -> **Allow restricted settings**, then turn ON **Mobilis Agent**.

## Option 3: Build Locally in Android Studio
1. Open this folder in Android Studio.
2. Add \`GEMINI_API_KEY=your_key\` to \`local.properties\`.
3. Click **Build > Build Bundle(s) / APK(s) > Build APK(s)**.`,
  },
];

export async function downloadAndroidAgentZip(): Promise<void> {
  const zip = new JSZip();
  for (const file of ANDROID_AGENT_FILES) {
    zip.file(file.path, file.content);
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'MobilisAndroidProject.zip';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
