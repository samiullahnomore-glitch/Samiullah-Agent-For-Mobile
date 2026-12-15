import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { createServer as createViteServer } from 'vite';
import {
  GoogleGenAI,
  Type,
  ThinkingLevel,
  type FunctionDeclaration,
  type Part,
} from '@google/genai';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '15mb' }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const realPhoneDeclarations: FunctionDeclaration[] = [
  {
    name: 'tap_coordinates',
    description:
      'Tap an exact pixel coordinate (x, y) on the connected Android phone screen based on the UI XML node bounds or screenshot.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        x: { type: Type.NUMBER, description: 'X coordinate in device pixels' },
        y: { type: Type.NUMBER, description: 'Y coordinate in device pixels' },
        label: { type: Type.STRING, description: 'Human label of the UI element being tapped' },
      },
      required: ['x', 'y', 'label'],
    },
  },
  {
    name: 'long_press',
    description:
      'Press and hold an exact pixel coordinate (x, y) for durationMs milliseconds (useful for holding WhatsApp voice note mic button).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        x: { type: Type.NUMBER, description: 'X coordinate in pixels' },
        y: { type: Type.NUMBER, description: 'Y coordinate in pixels' },
        durationMs: { type: Type.NUMBER, description: 'Hold duration in milliseconds (e.g., 4500)' },
        label: { type: Type.STRING, description: 'Human label of target element' },
      },
      required: ['x', 'y', 'durationMs', 'label'],
    },
  },
  {
    name: 'swipe_gesture',
    description: 'Swipe across the Android phone screen from (x1, y1) to (x2, y2).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        x1: { type: Type.NUMBER },
        y1: { type: Type.NUMBER },
        x2: { type: Type.NUMBER },
        y2: { type: Type.NUMBER },
        durationMs: { type: Type.NUMBER },
        label: { type: Type.STRING },
      },
      required: ['x1', 'y1', 'x2', 'y2', 'label'],
    },
  },
  {
    name: 'type_text',
    description:
      'Type text into the currently focused input field on the phone (tap the EditText coordinate first if not focused).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        text: { type: Type.STRING, description: 'Text to type into the focused field' },
        submitEnter: {
          type: Type.BOOLEAN,
          description: 'True to press Enter/Search key after typing',
        },
      },
      required: ['text'],
    },
  },
  {
    name: 'launch_package',
    description:
      'Launch an installed Android app on the phone by package name (e.g. com.whatsapp, com.android.settings, com.zhiliaoapp.musically).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        packageName: { type: Type.STRING, description: 'Android package ID' },
        appName: { type: Type.STRING, description: 'Display name' },
      },
      required: ['packageName', 'appName'],
    },
  },
  {
    name: 'uninstall_package',
    description:
      'Immediately uninstall/delete a third-party app from the connected physical Android phone via pm uninstall.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        packageName: { type: Type.STRING, description: 'Exact Android package ID to uninstall' },
        appName: { type: Type.STRING, description: 'App display name' },
      },
      required: ['packageName', 'appName'],
    },
  },
  {
    name: 'toggle_system_setting',
    description:
      'Toggle a physical Android system setting (wifi, bluetooth, mobiledata, brightness, airplane).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        setting: {
          type: Type.STRING,
          description: 'One of: wifi, bluetooth, mobiledata, brightness, airplane',
        },
        enabled: { type: Type.BOOLEAN },
        numericValue: { type: Type.NUMBER, description: '0-100 for brightness' },
      },
      required: ['setting'],
    },
  },
  {
    name: 'press_keyevent',
    description:
      'Press an Android hardware/system keycode (3=HOME, 4=BACK, 187=RECENTS, 24=VOL_UP, 25=VOL_DOWN, 66=ENTER).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        keycode: { type: Type.NUMBER },
        label: { type: Type.STRING },
      },
      required: ['keycode', 'label'],
    },
  },
  {
    name: 'task_completed',
    description:
      'Call this ONLY when the user task has been completely fulfilled on the phone screen.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING, description: 'Concise confirmation of what was completed' },
      },
      required: ['summary'],
    },
  },
];

function buildRealAdbMeta(name: string, args: Record<string, unknown>) {
  switch (name) {
    case 'tap_coordinates':
      return {
        adbCommand: `adb shell input tap ${Math.round(Number(args.x || 0))} ${Math.round(Number(args.y || 0))}`,
        riskLevel: 'safe' as const,
        humanLabel: `Tap ${String(args.label || 'element')} (${Math.round(Number(args.x || 0))}, ${Math.round(Number(args.y || 0))})`,
      };
    case 'long_press':
      return {
        adbCommand: `adb shell input swipe ${Math.round(Number(args.x || 0))} ${Math.round(Number(args.y || 0))} ${Math.round(Number(args.x || 0))} ${Math.round(Number(args.y || 0))} ${Math.round(Number(args.durationMs || 4000))}`,
        riskLevel: 'confirm_recommended' as const,
        humanLabel: `Hold ${String(args.label || 'mic')} for ${Math.round(Number(args.durationMs || 4000) / 1000)}s`,
      };
    case 'swipe_gesture':
      return {
        adbCommand: `adb shell input swipe ${Math.round(Number(args.x1 || 0))} ${Math.round(Number(args.y1 || 0))} ${Math.round(Number(args.x2 || 0))} ${Math.round(Number(args.y2 || 0))} ${Math.round(Number(args.durationMs || 350))}`,
        riskLevel: 'safe' as const,
        humanLabel: `Swipe: ${String(args.label || 'screen')}`,
      };
    case 'type_text':
      return {
        adbCommand: `adb shell input text "${String(args.text || '')}"`,
        riskLevel: 'safe' as const,
        humanLabel: `Type "${String(args.text || '')}"`,
      };
    case 'launch_package':
      return {
        adbCommand: `adb shell monkey -p ${String(args.packageName || '')} -c android.intent.category.LAUNCHER 1`,
        riskLevel: 'safe' as const,
        humanLabel: `Open ${String(args.appName || args.packageName)}`,
      };
    case 'uninstall_package':
      return {
        adbCommand: `adb shell pm uninstall --user 0 ${String(args.packageName || '')}`,
        riskLevel: 'confirm_recommended' as const,
        humanLabel: `Uninstall ${String(args.appName || args.packageName)}`,
      };
    case 'toggle_system_setting': {
      const s = String(args.setting || 'wifi');
      const v =
        args.numericValue !== undefined ? `${args.numericValue}%` : args.enabled ? 'ON' : 'OFF';
      return {
        adbCommand:
          s === 'wifi'
            ? `adb shell svc wifi ${args.enabled ? 'enable' : 'disable'}`
            : s === 'bluetooth'
              ? `adb shell svc bluetooth ${args.enabled ? 'enable' : 'disable'}`
              : `adb shell settings put system ${s} ${v}`,
        riskLevel: 'safe' as const,
        humanLabel: `Set ${s} → ${v}`,
      };
    }
    case 'press_keyevent':
      return {
        adbCommand: `adb shell input keyevent ${Number(args.keycode || 3)}`,
        riskLevel: 'safe' as const,
        humanLabel: `Press ${String(args.label || `Key ${args.keycode}`)}`,
      };
    default:
      return {
        adbCommand: '# task_completed',
        riskLevel: 'safe' as const,
        humanLabel: String(args.summary || 'Task completed'),
      };
  }
}

app.post('/api/agent/command', async (req, res) => {
  const startTime = Date.now();
  try {
    const {
      command,
      screenshotBase64,
      uiNodes,
      installedPackages,
      deviceInfo,
      stepIndex,
      history,
    } = req.body as {
      command?: string;
      screenshotBase64?: string;
      uiNodes?: unknown[];
      installedPackages?: string[];
      deviceInfo?: Record<string, unknown>;
      stepIndex?: number;
      history?: string[];
    };

    if (!command || typeof command !== 'string' || !command.trim()) {
      res.status(400).json({ error: 'Command text is required.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is missing. Please configure it in Settings > Secrets.',
      });
      return;
    }

    const systemInstruction = `You are Mobilis, an autonomous real-device Android UI agent (AppAgent + DroidRun architecture).
You control a REAL physical Android phone over ADB. You understand Roman Urdu (Hinglish), Urdu, and English fluently.

How you work in this multi-step loop:
1. You receive the REAL current screenshot of the phone, the parsed UI XML nodes with exact pixel center coordinates (cx, cy), and the list of installed 3rd-party packages.
2. Choose the next immediate action(s) needed to accomplish the user's goal on this real screen.
   - To open an app like WhatsApp, check installedPackages (e.g., com.whatsapp) and call launch_package.
   - To uninstall an app (e.g., "TikTok delete kardo"), find its package in installedPackages (e.g., com.zhiliaoapp.musically) and call uninstall_package immediately.
   - Inside WhatsApp or any open app, inspect the UI XML nodes AND screenshot:
     * To message someone: tap the Search icon or contact row's exact (cx, cy), then tap the message EditText, then call type_text, then tap the Send button.
     * To send a voice note: once inside the contact's chat, locate the mic/voice note button (often com.whatsapp:id/voice_note_btn or bottom-right mic icon) and call long_press(x, y, durationMs=4500).
   - Once the requested action is visibly completed on the phone screen (or after executing a direct single-shot command like uninstall_package or toggle_system_setting), call task_completed.
3. Never invent fake coordinates—always pick (cx, cy) from the provided UI XML nodes or clearly visible elements in the screenshot.`;

    const promptText = `User Command: "${command.trim()}"
Step Index: ${stepIndex ?? 1}
Device Info: ${JSON.stringify(deviceInfo ?? {})}
Previous Steps Taken: ${JSON.stringify(history ?? [])}
Installed 3rd-Party Packages: ${JSON.stringify(installedPackages ?? [])}
Current UI XML Nodes:
${JSON.stringify(uiNodes ?? [], null, 2)}`;

    const parts: Part[] = [];
    if (screenshotBase64 && screenshotBase64.length > 50) {
      parts.push({
        inlineData: {
          mimeType: 'image/png',
          data: screenshotBase64,
        },
      });
    }
    parts.push({ text: promptText });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        tools: [{ functionDeclarations: realPhoneDeclarations }],
      },
    });

    const functionCalls = response.functionCalls ?? [];
    const actions = functionCalls.map((fc, idx) => {
      const name = fc.name ?? 'task_completed';
      const args = (fc.args ?? {}) as Record<string, unknown>;
      const meta = buildRealAdbMeta(name, args);
      return {
        id: fc.id || `act_${Date.now()}_${idx}`,
        toolName: name,
        args,
        ...meta,
      };
    });

    const completed =
      actions.some((a) => a.toolName === 'task_completed') || actions.length === 0;

    const latencyMs = Date.now() - startTime;
    const reply =
      response.text?.trim() ||
      (actions.length > 0
        ? actions.map((a) => a.humanLabel).join(' → ')
        : 'Waiting for next screen state.');

    res.json({
      reply,
      detectedLanguage: /(kro|krdo|bhejo|me|ko|hai|kaho|bolun|delete|sarf|kara)/i.test(command)
        ? 'Roman Urdu / Hinglish'
        : 'English',
      reasoningSummary: `Step ${stepIndex ?? 1}: ${actions.length} real ADB action(s) planned`,
      actions,
      completed,
      latencyMs,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to plan real-device action';
    console.error('Gemini agent error:', err);
    res.status(500).json({ error: message });
  }
});

// Safe ADB bridge status check
app.get('/api/adb/status', async (_req, res) => {
  try {
    const { stdout } = await execFileAsync('adb', ['devices', '-l'], { timeout: 3000 });
    const lines = stdout
      .split('\n')
      .slice(1)
      .map((l) => l.trim())
      .filter(Boolean);

    const devices = lines.map((line) => {
      const parts = line.split(/\s+/);
      const serial = parts[0] || 'unknown';
      const state = parts[1] || 'unknown';
      const modelMatch = line.match(/model:([^\s]+)/);
      return {
        serial,
        state,
        model: modelMatch ? modelMatch[1].replace(/_/g, ' ') : undefined,
      };
    });

    res.json({
      adbAvailable: true,
      devices,
      message:
        devices.length > 0
          ? `${devices.length} Android device(s) connected via local ADB.`
          : 'ADB binary ready. Plug in phone or run adb connect.',
    });
  } catch {
    res.json({
      adbAvailable: false,
      devices: [],
      message:
        'Use direct USB connection (WebUSB) in Control Studio or run mobilis-adb-bridge.mjs locally for Wireless Wi-Fi ADB.',
    });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Mobilis server running on http://0.0.0.0:${port}`);
  });
}

startServer();
