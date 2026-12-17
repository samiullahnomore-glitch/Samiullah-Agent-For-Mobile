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

// Audio transcription and TTS require v1beta (SDK 3.0+ defaults to v1).
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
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
        x: { type: Type.NUMBER },
        y: { type: Type.NUMBER },
        label: { type: Type.STRING },
      },
      required: ['x', 'y', 'label'],
    },
  },
  {
    name: 'long_press',
    description:
      'Press and hold an exact pixel coordinate (x, y) for durationMs milliseconds (e.g., holding WhatsApp voice note mic button).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        x: { type: Type.NUMBER },
        y: { type: Type.NUMBER },
        durationMs: { type: Type.NUMBER },
        label: { type: Type.STRING },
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
    description: 'Type text into the currently focused input field on the phone.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        text: { type: Type.STRING },
        submitEnter: { type: Type.BOOLEAN },
      },
      required: ['text'],
    },
  },
  {
    name: 'launch_package',
    description: 'Launch an installed Android app on the phone by package name.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        packageName: { type: Type.STRING },
        appName: { type: Type.STRING },
      },
      required: ['packageName', 'appName'],
    },
  },
  {
    name: 'uninstall_package',
    description: 'Immediately uninstall/delete a third-party app from the physical Android phone.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        packageName: { type: Type.STRING },
        appName: { type: Type.STRING },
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
        setting: { type: Type.STRING },
        enabled: { type: Type.BOOLEAN },
        numericValue: { type: Type.NUMBER },
      },
      required: ['setting'],
    },
  },
  {
    name: 'press_keyevent',
    description: 'Press an Android hardware/system keycode (3=HOME, 4=BACK, 187=RECENTS).',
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
    description: 'Call ONLY when the user task is completely fulfilled on the phone screen.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING },
      },
      required: ['summary'],
    },
  },
];

const virtualPhoneDeclarations: FunctionDeclaration[] = [
  {
    name: 'open_app',
    description: 'Launch an installed Android application on the virtual phone.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        packageName: { type: Type.STRING },
        appName: { type: Type.STRING },
      },
      required: ['packageName', 'appName'],
    },
  },
  {
    name: 'send_whatsapp_message',
    description:
      'Open WhatsApp on the virtual phone, go to a contact chat, and send either a text message or a voice note.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        contactName: { type: Type.STRING },
        messageText: { type: Type.STRING },
        isVoiceNote: { type: Type.BOOLEAN },
        voiceDurationSec: { type: Type.NUMBER },
      },
      required: ['contactName', 'messageText', 'isVoiceNote'],
    },
  },
  {
    name: 'uninstall_app',
    description: 'Uninstall/delete a non-system app from the virtual phone immediately.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        packageName: { type: Type.STRING },
        appName: { type: Type.STRING },
      },
      required: ['packageName', 'appName'],
    },
  },
  {
    name: 'install_app',
    description: 'Install an app from Google Play Store on the virtual phone.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        packageName: { type: Type.STRING },
        appName: { type: Type.STRING },
      },
      required: ['packageName', 'appName'],
    },
  },
  {
    name: 'toggle_device_setting',
    description:
      'Toggle virtual phone settings: wifi, bluetooth, mobileData, airplaneMode, dnd, flashlight, brightness, volume.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        setting: { type: Type.STRING },
        enabled: { type: Type.BOOLEAN },
        numericValue: { type: Type.NUMBER },
      },
      required: ['setting'],
    },
  },
  {
    name: 'make_phone_call',
    description: 'Place an outgoing voice call on the virtual phone.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        contactName: { type: Type.STRING },
        phoneNumber: { type: Type.STRING },
      },
      required: ['contactName'],
    },
  },
  {
    name: 'open_url',
    description: 'Open a URL in Chrome on the virtual phone.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        url: { type: Type.STRING },
      },
      required: ['url'],
    },
  },
  {
    name: 'search_play_store',
    description: 'Search Play Store on the virtual phone.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING },
      },
      required: ['query'],
    },
  },
  {
    name: 'navigate_system',
    description: 'Navigate virtual phone globally: home, back, recents, app_drawer.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: { type: Type.STRING },
      },
      required: ['action'],
    },
  },
  {
    name: 'create_alarm_or_timer',
    description: 'Create an alarm in Clock app.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        label: { type: Type.STRING },
        timeString: { type: Type.STRING },
      },
      required: ['label', 'timeString'],
    },
  },
  {
    name: 'capture_screenshot',
    description: 'Inspect current virtual phone screen UI hierarchy.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        note: { type: Type.STRING },
      },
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

function buildVirtualActionMeta(name: string, args: Record<string, unknown>) {
  switch (name) {
    case 'open_app': {
      const pkg = String(args.packageName || 'com.whatsapp');
      const appName = String(args.appName || pkg);
      return {
        adbEquivalent: `adb shell monkey -p ${pkg} -c android.intent.category.LAUNCHER 1`,
        accessibilityStep: `Launch intent for ${appName} (${pkg})`,
        riskLevel: 'safe' as const,
        humanLabel: `Open ${appName}`,
      };
    }
    case 'send_whatsapp_message': {
      const contact = String(args.contactName || 'Contact');
      const isVoice = Boolean(args.isVoiceNote);
      const text = String(args.messageText || '');
      const dur = Number(args.voiceDurationSec || 5);
      return {
        adbEquivalent: isVoice
          ? `adb shell am start -n com.whatsapp/.Conversation && input swipe 980 2140 980 2140 ${dur * 1000}`
          : `adb shell am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT "${text.replace(/"/g, '\\"')}"`,
        accessibilityStep: isVoice
          ? `Find "${contact}" -> Hold com.whatsapp:id/voice_note_btn (${dur}s)`
          : `Find "${contact}" -> Set com.whatsapp:id/entry -> Click com.whatsapp:id/send`,
        riskLevel: 'confirm_recommended' as const,
        humanLabel: isVoice
          ? `Send WhatsApp voice note (${dur}s) to ${contact}`
          : `Send WhatsApp message to ${contact}`,
      };
    }
    case 'uninstall_app': {
      const pkg = String(args.packageName || '');
      const appName = String(args.appName || pkg);
      return {
        adbEquivalent: `adb uninstall ${pkg}`,
        accessibilityStep: `Dispatch ACTION_DELETE(${pkg}) -> Click "OK"`,
        riskLevel: 'confirm_recommended' as const,
        humanLabel: `Uninstall ${appName}`,
      };
    }
    case 'install_app': {
      const pkg = String(args.packageName || '');
      const appName = String(args.appName || pkg);
      return {
        adbEquivalent: `adb shell am start -a android.intent.action.VIEW -d "market://details?id=${pkg}"`,
        accessibilityStep: `Play Store -> Install ${appName}`,
        riskLevel: 'safe' as const,
        humanLabel: `Install ${appName}`,
      };
    }
    case 'toggle_device_setting': {
      const setting = String(args.setting || 'wifi');
      const val =
        args.numericValue !== undefined ? `${args.numericValue}%` : args.enabled ? 'ON' : 'OFF';
      return {
        adbEquivalent:
          setting === 'wifi'
            ? `adb shell svc wifi ${args.enabled ? 'enable' : 'disable'}`
            : `adb shell settings put global ${setting} ${args.enabled ? 1 : 0}`,
        accessibilityStep: `Update setting ${setting} -> ${val}`,
        riskLevel: 'safe' as const,
        humanLabel: `Set ${setting} to ${val}`,
      };
    }
    case 'make_phone_call': {
      const contact = String(args.contactName || args.phoneNumber || 'Contact');
      return {
        adbEquivalent: `adb shell am start -a android.intent.action.CALL -d tel:${String(args.phoneNumber || '03001234567')}`,
        accessibilityStep: `Open Dialer -> Call ${contact}`,
        riskLevel: 'confirm_recommended' as const,
        humanLabel: `Call ${contact}`,
      };
    }
    case 'open_url': {
      const url = String(args.url || 'https://google.com');
      return {
        adbEquivalent: `adb shell am start -a android.intent.action.VIEW -d "${url}"`,
        accessibilityStep: `Open Chrome -> ${url}`,
        riskLevel: 'safe' as const,
        humanLabel: `Open ${url}`,
      };
    }
    case 'search_play_store':
      return {
        adbEquivalent: `adb shell am start -a android.intent.action.VIEW -d "market://search?q=${encodeURIComponent(String(args.query || ''))}"`,
        accessibilityStep: `Play Store search "${String(args.query || '')}"`,
        riskLevel: 'safe' as const,
        humanLabel: `Search Play Store for "${String(args.query || '')}"`,
      };
    case 'navigate_system':
      return {
        adbEquivalent: `adb shell input keyevent 3`,
        accessibilityStep: `Global Action ${String(args.action || 'home').toUpperCase()}`,
        riskLevel: 'safe' as const,
        humanLabel: `Navigate ${String(args.action || 'home')}`,
      };
    case 'create_alarm_or_timer':
      return {
        adbEquivalent: `adb shell am start -a android.intent.action.SET_ALARM`,
        accessibilityStep: `Clock -> Set "${String(args.label || 'Alarm')}" at ${String(args.timeString || '07:00 AM')}`,
        riskLevel: 'safe' as const,
        humanLabel: `Set alarm "${String(args.label || 'Alarm')}" at ${String(args.timeString || '07:00 AM')}`,
      };
    default:
      return {
        adbEquivalent: `adb exec-out screencap -p > screen.png`,
        accessibilityStep: `Inspect virtual UI tree`,
        riskLevel: 'safe' as const,
        humanLabel: `Inspect screen`,
      };
  }
}

app.post('/api/agent/command', async (req, res) => {
  const startTime = Date.now();
  try {
    const body = req.body as {
      mode?: 'real' | 'virtual';
      command?: string;
      screenshotBase64?: string;
      uiNodes?: unknown[];
      installedPackages?: string[];
      deviceInfo?: Record<string, unknown>;
      stepIndex?: number;
      history?: string[];
      deviceState?: Record<string, unknown>;
      uiTree?: unknown[];
    };

    const command = body.command?.trim();
    if (!command) {
      res.status(400).json({ error: 'Command text is required.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is missing. Please configure it in Settings > Secrets.',
      });
      return;
    }

    const detectedLanguage = /(kro|krdo|bhejo|me|ko|hai|kaho|bolun|delete|sarf|kara)/i.test(
      command
    )
      ? 'Roman Urdu / Hinglish'
      : 'English';

    // VIRTUAL MOBILE MODE
    if (body.mode === 'virtual') {
      const systemInstruction = `You are Mobilis, an ultra-fast autonomous Android mobile control AI operating a virtual Android 15 smartphone.
You understand Roman Urdu (Hinglish), Urdu, and English fluently.
Translate the user's request immediately into concrete mobile tool calls:
- For WhatsApp text: call send_whatsapp_message with isVoiceNote=false.
- For WhatsApp voice note: call send_whatsapp_message with isVoiceNote=true and voiceDurationSec=5.
- For deleting/uninstalling an app: find it in installedApps and call uninstall_app immediately.
- Keep your text reply concise and in the user's language style.`;

      const contextPrompt = `Current Virtual Device State:
${JSON.stringify(body.deviceState ?? {}, null, 2)}

Visible Accessibility UI Tree:
${JSON.stringify(body.uiTree ?? [], null, 2)}

User Command: "${command}"`;

      const runVirtualPlan = (modelName: string) =>
        ai.models.generateContent({
          model: modelName,
          contents: contextPrompt,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            tools: [{ functionDeclarations: virtualPhoneDeclarations }],
          },
        });

      let response;
      try {
        response = await runVirtualPlan('gemini-4-hydrogen');
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        if (/503|UNAVAILABLE|overloaded|high demand/i.test(msg)) {
          response = await runVirtualPlan('gemini-3.5-flash-lite');
        } else {
          throw primaryErr;
        }
      }

      const functionCalls = response.functionCalls ?? [];
      const actions = functionCalls.map((fc, idx) => {
        const name = fc.name ?? 'capture_screenshot';
        const args = (fc.args ?? {}) as Record<string, unknown>;
        return {
          id: fc.id || `vact_${Date.now()}_${idx}`,
          toolName: name,
          args,
          ...buildVirtualActionMeta(name, args),
        };
      });

      const latencyMs = Date.now() - startTime;
      const reply =
        response.text?.trim() ||
        (actions.length > 0
          ? `Executed ${actions.map((a) => a.humanLabel).join(' → ')}.`
          : 'Command processed.');

      res.json({
        reply,
        detectedLanguage,
        reasoningSummary: `Planned ${actions.length} virtual Android action(s)`,
        actions,
        latencyMs,
      });
      return;
    }

    // REAL PHYSICAL PHONE ADB MODE
    const systemInstruction = `You are Mobilis, an autonomous real-device Android UI agent (AppAgent + DroidRun architecture).
You control a REAL physical Android phone over ADB. You understand Roman Urdu (Hinglish), Urdu, and English fluently.
Choose the next immediate action(s) needed on the real screen using exact (cx, cy) coordinates from the UI XML nodes or screenshot, or launch_package / uninstall_package / toggle_system_setting. Call task_completed when finished.`;

    const promptText = `User Command: "${command}"
Step Index: ${body.stepIndex ?? 1}
Device Info: ${JSON.stringify(body.deviceInfo ?? {})}
Previous Steps Taken: ${JSON.stringify(body.history ?? [])}
Installed 3rd-Party Packages: ${JSON.stringify(body.installedPackages ?? [])}
Current UI XML Nodes:
${JSON.stringify(body.uiNodes ?? [], null, 2)}`;

    const parts: Part[] = [];
    if (body.screenshotBase64 && body.screenshotBase64.length > 50) {
      parts.push({
        inlineData: {
          mimeType: 'image/png',
          data: body.screenshotBase64,
        },
      });
    }
    parts.push({ text: promptText });

    const runRealPlan = (modelName: string) =>
      ai.models.generateContent({
        model: modelName,
        contents: { parts },
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          tools: [{ functionDeclarations: realPhoneDeclarations }],
        },
      });

    let response;
    try {
      response = await runRealPlan('gemini-4-hydrogen');
    } catch (primaryErr) {
      const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
      if (/503|UNAVAILABLE|overloaded|high demand/i.test(msg)) {
        response = await runRealPlan('gemini-3.5-flash-lite');
      } else {
        throw primaryErr;
      }
    }

    const functionCalls = response.functionCalls ?? [];
    const actions = functionCalls.map((fc, idx) => {
      const name = fc.name ?? 'task_completed';
      const args = (fc.args ?? {}) as Record<string, unknown>;
      return {
        id: fc.id || `act_${Date.now()}_${idx}`,
        toolName: name,
        args,
        ...buildRealAdbMeta(name, args),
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
      detectedLanguage,
      reasoningSummary: `Step ${body.stepIndex ?? 1}: ${actions.length} real ADB action(s) planned`,
      actions,
      completed,
      latencyMs,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to plan mobile action';
    console.error('Gemini agent error:', err);
    res.status(500).json({ error: message });
  }
});

app.post('/api/whatsapp/reply', async (req, res) => {
  try {
    const { contactName, recentMessages, incomingMessage, isVoiceNote } = req.body as {
      contactName?: string;
      recentMessages?: Array<{ sender: string; text: string; type: string }>;
      incomingMessage?: string;
      isVoiceNote?: boolean;
    };

    if (!contactName || !incomingMessage) {
      res.status(400).json({ error: 'contactName and incomingMessage are required.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is missing. Please configure it in Settings > Secrets.' });
      return;
    }

    const personaHints: Record<string, string> = {
      Abdullah: 'Helpful office colleague and close friend. Speaks natural Roman Urdu or English.',
      Ali: 'Tech-savvy friend working on projects together. Speaks casual Roman Urdu or English.',
      Ammi: 'Warm caring mother. Speaks affectionate Roman Urdu (e.g., beta, khana khaya, khayal rakhna).',
      Sara: 'Friendly coworker/designer. Responds naturally like "Ji kya baat hai?", "Boliye?", or directly answers questions.',
      Hamza: 'Energetic best friend who loves cricket and hangouts. Speaks casual Roman Urdu.',
    };

    const persona =
      personaHints[contactName] ||
      'Real person chatting naturally on WhatsApp in Roman Urdu or English.';

    const systemInstruction = `You are "${contactName}" chatting live on WhatsApp.
Persona: ${persona}

Strict Rules:
1. Read the user's latest message carefully and reply DIRECTLY to what they just said or asked.
2. NEVER say generic robotic phrases like "message mil gaya", "message received", "got your message", or "I understand".
3. If the user sends a short greeting or calls your attention (like "Hi", "Salam", "Suno", "Sara", "Kese ho"), reply naturally like a real human (e.g., "Ji kya baat hai?", "Walaikum Assalam, sab theek! Tum sunao?", "Ji boliye?").
4. If the user states a plan or asks a question (e.g., "10 min me a raha hun", "meeting start ho rahi hai", "kal free ho?"), respond specifically to that exact topic (e.g., "Theek hai bhai jaldi aao, me wait kar raha hun", "Okay me abhi join kar rahi hun").
5. Keep it concise (1-2 natural WhatsApp sentences) in the SAME language style as the user's message (Roman Urdu if Roman Urdu, English if English).`;

    const runWhatsappReply = (modelName: string) =>
      ai.models.generateContent({
        model: modelName,
        contents: `Recent chat history:
${JSON.stringify(recentMessages ?? [], null, 2)}

User just sent (${isVoiceNote ? 'Voice Note' : 'Text Message'}): "${incomingMessage}"

Respond directly as ${contactName}.`,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              replyText: { type: Type.STRING, description: 'Direct, natural WhatsApp reply to the user message' },
              replyType: { type: Type.STRING, description: 'text or voice' },
              voiceDurationSec: { type: Type.INTEGER, description: 'Duration 3-7 if voice' },
            },
            required: ['replyText', 'replyType'],
          },
        },
      });

    let response;
    try {
      response = await runWhatsappReply('gemini-4-hydrogen');
    } catch (primaryErr) {
      const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
      if (/503|UNAVAILABLE|overloaded|high demand/i.test(msg)) {
        response = await runWhatsappReply('gemini-3.5-flash-lite');
      } else {
        throw primaryErr;
      }
    }

    const rawText = (response.text ?? '').trim();
    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    let parsed: { replyText?: string; replyType?: string; voiceDurationSec?: number } = {};
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      if (cleaned) {
        parsed = { replyText: cleaned, replyType: 'text' };
      }
    }

    if (!parsed.replyText || !parsed.replyText.trim()) {
      res.status(502).json({ error: 'Empty reply returned from Gemini.' });
      return;
    }

    res.json({
      replyText: parsed.replyText.trim(),
      replyType: isVoiceNote && parsed.replyType === 'voice' ? 'voice' : 'text',
      voiceDurationSec: parsed.voiceDurationSec || 4,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to generate reply';
    console.error('WhatsApp reply error:', err);
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/chat', async (req, res) => {
  try {
    const { messages, userName, preferredLanguage, voiceMode } = req.body as {
      messages?: Array<{ role: 'user' | 'assistant'; text: string }>;
      userName?: string;
      preferredLanguage?: string;
      voiceMode?: boolean;
    };

    const cleanMessages = (messages ?? [])
      .filter((m) => m && typeof m.text === 'string' && m.text.trim().length > 0)
      .slice(-16);

    if (cleanMessages.length === 0) {
      res.status(400).json({ error: 'At least one message is required.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is missing. Please configure it in Settings > Secrets.',
      });
      return;
    }

    const latestUserMsg = cleanMessages[cleanMessages.length - 1];
    const historyBlock = cleanMessages
      .slice(0, -1)
      .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
      .join('\n\n');

    const inputPrompt = historyBlock
      ? `Conversation history:\n${historyBlock}\n\nLatest user message:\n${latestUserMsg.text}`
      : latestUserMsg.text;

    const systemInstruction = `You are Mobilis AI, a friendly, fast, highly capable conversational AI assistant (like Gemini and ChatGPT).
User's name: ${userName || 'Friend'}.
Preferred language setting: ${preferredLanguage || 'english'} (always reply naturally in the same language the user writes or speaks in—English, Urdu, or Roman Urdu).
${
  voiceMode
    ? 'Voice conversation mode is ACTIVE: keep your answer clear, conversational, warm, and concise (2 to 5 short sentences without markdown symbols or code blocks unless asked) so it sounds natural when spoken aloud.'
    : 'You can provide clear explanations, step-by-step answers, writing help, and clean code blocks when helpful.'
}`;

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const createChatStream = (modelName: string) =>
      ai.interactions.create({
        model: modelName,
        input: inputPrompt,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: modelName === 'gemini-3.5-flash-lite' ? 'minimal' : 'low',
        },
        stream: true,
        store: false,
      });

    let stream;
    try {
      stream = await createChatStream('gemini-3.5-flash-lite');
    } catch {
      stream = await createChatStream('gemini-4-hydrogen');
    }

    for await (const event of stream) {
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        res.write(`data: ${JSON.stringify({ delta: event.delta.text })}\n\n`);
      }
    }

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to generate AI response';
    console.error('AI chat error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: message });
    } else {
      res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
      res.end();
    }
  }
});

app.post('/api/ai/transcribe', async (req, res) => {
  try {
    const { audioBase64, mimeType } = req.body as {
      audioBase64?: string;
      mimeType?: string;
    };

    if (!audioBase64 || audioBase64.length < 32) {
      res.status(400).json({ error: 'Recorded audio is empty.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is missing. Please configure it in Settings > Secrets.',
      });
      return;
    }

    const cleanMime = (mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: audioBase64,
          mime_type: cleanMime,
        },
        {
          type: 'text',
          text: 'Transcribe the spoken words accurately in the speaker language (English, Urdu, or Roman Urdu). If there is only silence or background noise, return an empty string. Output only the transcript text.',
        },
      ],
      store: false,
    });

    res.json({
      transcript: (interaction.output_text || '').trim(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Audio transcription failed';
    console.error('Audio transcribe error:', err);
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/tts', async (req, res) => {
  try {
    const { text, voice } = req.body as {
      text?: string;
      voice?: string;
    };

    const cleanText = text?.trim().slice(0, 1200);
    if (!cleanText) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is missing. Please configure it in Settings > Secrets.',
      });
      return;
    }

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: cleanText,
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'en-US',
            voice: voice || 'Kore',
          },
        ],
      },
      store: false,
    });

    const audioBase64 = interaction.output_audio?.data;
    if (!audioBase64) {
      res.status(502).json({ error: 'TTS model returned no audio data.' });
      return;
    }

    res.json({
      audioBase64,
      mimeType: 'audio/wav',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Speech generation failed';
    console.error('TTS error:', err);
    res.status(500).json({ error: message });
  }
});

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
