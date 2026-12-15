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
        versionCode = 1
        versionName = "1.0"

        val apiKey = System.getenv("GEMINI_API_KEY") ?: localProps.getProperty("GEMINI_API_KEY", "")
        buildConfigField("String", "GEMINI_API_KEY", "\\"$apiKey\\"")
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
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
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
    path: 'app/src/main/AndroidManifest.xml',
    language: 'xml',
    content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.REQUEST_DELETE_PACKAGES" />
    <uses-permission android:name="android.permission.QUERY_ALL_PACKAGES" />
    <uses-permission android:name="android.permission.CALL_PHONE" />

    <application
        android:allowBackup="true"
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
            return PlannedAndroidStep("error", "", "GEMINI_API_KEY not configured in local.properties")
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
            Installed Apps: \${installedApps.take(40)}
            UI Nodes: \${uiNodes.take(40)}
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
}`,
  },
  {
    path: 'app/src/main/java/com/mobilis/agent/MobilisActionExecutor.kt',
    language: 'kotlin',
    content: `package com.mobilis.agent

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
}`,
  },
  {
    path: 'app/src/main/java/com/mobilis/agent/MainActivity.kt',
    language: 'kotlin',
    content: `package com.mobilis.agent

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
                statusLabel.text = "Executed: \${step.action} -> \${step.target}"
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
}`,
  },
  {
    path: '.github/workflows/build-apk.yml',
    language: 'yaml',
    content: `name: Build Android APK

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
      - name: Build Debug APK
        env:
          GEMINI_API_KEY: \${{ secrets.GEMINI_API_KEY }}
        run: gradle assembleDebug
      - name: Upload APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: mobilis-agent-debug-apk
          path: app/build/outputs/apk/debug/app-debug.apk`,
  },
  {
    path: 'README.md',
    language: 'markdown',
    content: `# Mobilis Real Android Agent (APK Build Guide)

Note: This cloud web environment runs Node.js without the Android SDK, so binary \`.apk\` compilation happens either in Android Studio or automatically via the included GitHub Actions workflow.

## Option 1: Control Your Real Phone Right Now (No APK Needed)
Open the **Control Studio** tab in the web app, plug your Android phone into your laptop via USB (with USB Debugging enabled), and click **Connect Real Phone (USB Cable)**. Gemini directly reads your real phone screen and executes real ADB commands.

## Option 2: Build the Installable APK Without Android Studio (GitHub Actions)
1. Create a new GitHub repository and push these extracted files.
2. Add your \`GEMINI_API_KEY\` in GitHub Repo Settings → Secrets → Actions.
3. Open the **Actions** tab → download \`mobilis-agent-debug-apk\` (\`app-debug.apk\`) in ~90 seconds.
4. Install \`app-debug.apk\` on your phone and turn ON **Settings > Accessibility > Mobilis Agent**.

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
