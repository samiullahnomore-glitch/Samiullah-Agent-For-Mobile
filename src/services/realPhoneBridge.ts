import { Adb, AdbDaemonTransport } from '@yume-chan/adb';
import { AdbDaemonWebUsbDeviceManager } from '@yume-chan/adb-daemon-webusb';
import AdbWebCredentialStore from '@yume-chan/adb-credential-web';
import type { PlannedRealAction, RealDeviceInfo, RealUiNode } from '../types/agent';

export interface CapturedScreen {
  screenshotBase64: string;
  screenshotUrl: string;
  uiNodes: RealUiNode[];
  rawXml: string;
}

export interface RealPhoneController {
  info: RealDeviceInfo;
  captureScreen: () => Promise<CapturedScreen>;
  listPackages: () => Promise<string[]>;
  executeAction: (action: PlannedRealAction) => Promise<string>;
  runShell: (cmd: string) => Promise<string>;
  disconnect: () => Promise<void>;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function parseUiAutomatorXml(xml: string): RealUiNode[] {
  if (!xml || !xml.includes('<node')) return [];
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  const rawNodes = Array.from(doc.querySelectorAll('node'));
  const parsed: RealUiNode[] = [];

  for (const el of rawNodes) {
    const boundsStr = el.getAttribute('bounds') || '';
    const match = boundsStr.match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
    if (!match) continue;

    const x1 = Number(match[1]);
    const y1 = Number(match[2]);
    const x2 = Number(match[3]);
    const y2 = Number(match[4]);
    if (x2 <= x1 || y2 <= y1) continue;

    const text = (el.getAttribute('text') || '').trim();
    const contentDesc = (el.getAttribute('content-desc') || '').trim();
    const resourceId = (el.getAttribute('resource-id') || '').trim();
    const className = (el.getAttribute('class') || '').trim();
    const clickable = el.getAttribute('clickable') === 'true';
    const editable =
      className.includes('EditText') || el.getAttribute('focusable') === 'true';

    // Keep meaningful interactive or readable nodes
    if (!clickable && !text && !contentDesc && !className.includes('EditText')) continue;

    parsed.push({
      index: parsed.length + 1,
      className: className.split('.').pop() || className,
      text,
      contentDesc,
      resourceId,
      clickable,
      editable,
      bounds: {
        x1,
        y1,
        x2,
        y2,
        cx: Math.round((x1 + x2) / 2),
        cy: Math.round((y1 + y2) / 2),
      },
    });
  }

  return parsed.slice(0, 90);
}

function escapeAdbInputText(input: string): string {
  return input
    .replace(/\\/g, '\\\\')
    .replace(/ /g, '%s')
    .replace(/([&|;<>()$`"'])/g, '\\$1');
}

async function runActionOverShell(
  runShell: (cmd: string) => Promise<string>,
  action: PlannedRealAction
): Promise<string> {
  const { toolName, args } = action;

  switch (toolName) {
    case 'tap_coordinates': {
      const x = Math.round(Number(args.x || 0));
      const y = Math.round(Number(args.y || 0));
      return await runShell(`input tap ${x} ${y}`);
    }
    case 'long_press': {
      const x = Math.round(Number(args.x || 0));
      const y = Math.round(Number(args.y || 0));
      const dur = Math.max(800, Math.round(Number(args.durationMs || 4000)));
      return await runShell(`input swipe ${x} ${y} ${x} ${y} ${dur}`);
    }
    case 'swipe_gesture': {
      const x1 = Math.round(Number(args.x1 || 500));
      const y1 = Math.round(Number(args.y1 || 1400));
      const x2 = Math.round(Number(args.x2 || 500));
      const y2 = Math.round(Number(args.y2 || 500));
      const dur = Math.max(150, Math.round(Number(args.durationMs || 350)));
      return await runShell(`input swipe ${x1} ${y1} ${x2} ${y2} ${dur}`);
    }
    case 'type_text': {
      const text = String(args.text || '');
      const submitEnter = Boolean(args.submitEnter);
      const escaped = escapeAdbInputText(text);
      const out = await runShell(`input text "${escaped}"`);
      if (submitEnter) {
        await runShell('input keyevent 66');
      }
      return out || 'Typed text';
    }
    case 'launch_package': {
      const pkg = String(args.packageName || '').replace(/[^a-zA-Z0-9._]/g, '');
      if (!pkg) return 'Missing packageName';
      return await runShell(`monkey -p ${pkg} -c android.intent.category.LAUNCHER 1`);
    }
    case 'uninstall_package': {
      const pkg = String(args.packageName || '').replace(/[^a-zA-Z0-9._]/g, '');
      if (!pkg) return 'Missing packageName';
      // Try user-0 uninstall first (works without root on modern Android)
      const res = await runShell(`pm uninstall --user 0 ${pkg}`);
      if (res.toLowerCase().includes('failure')) {
        return await runShell(`pm uninstall ${pkg}`);
      }
      return res || `Uninstalled ${pkg}`;
    }
    case 'toggle_system_setting': {
      const setting = String(args.setting || '').toLowerCase();
      const enabled = Boolean(args.enabled);
      if (setting === 'wifi') {
        return await runShell(`svc wifi ${enabled ? 'enable' : 'disable'}`);
      }
      if (setting === 'bluetooth') {
        return await runShell(`svc bluetooth ${enabled ? 'enable' : 'disable'}`);
      }
      if (setting === 'mobiledata' || setting === 'data') {
        return await runShell(`svc data ${enabled ? 'enable' : 'disable'}`);
      }
      if (setting === 'brightness' && args.numericValue !== undefined) {
        const val = Math.round((Math.min(100, Math.max(5, Number(args.numericValue))) / 100) * 255);
        await runShell('settings put system screen_brightness_mode 0');
        return await runShell(`settings put system screen_brightness ${val}`);
      }
      if (setting === 'airplane') {
        return await runShell(`settings put global airplane_mode_on ${enabled ? 1 : 0}`);
      }
      return `Unsupported setting: ${setting}`;
    }
    case 'press_keyevent': {
      const code = Number(args.keycode || 3);
      return await runShell(`input keyevent ${code}`);
    }
    case 'open_whatsapp_chat': {
      const phone = String(args.phoneNumber || '').replace(/[^0-9+]/g, '');
      const text = String(args.messageText || '');
      if (phone) {
        const encoded = encodeURIComponent(text);
        return await runShell(
          `am start -a android.intent.action.VIEW -d "https://api.whatsapp.com/send?phone=${phone}&text=${encoded}" com.whatsapp`
        );
      }
      return await runShell('monkey -p com.whatsapp -c android.intent.category.LAUNCHER 1');
    }
    case 'task_completed':
      return String(args.summary || 'Task completed');
    default:
      return 'No action executed';
  }
}

export async function connectViaWebUsb(
  onStatus?: (msg: string) => void
): Promise<RealPhoneController> {
  const manager = AdbDaemonWebUsbDeviceManager.BROWSER;
  if (!manager) {
    throw new Error(
      'WebUSB is not supported in this browser. Please use Google Chrome or Microsoft Edge on desktop/Android.'
    );
  }

  onStatus?.('Select your Android phone in the browser USB popup...');
  let device;
  try {
    device = await manager.requestDevice();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('permissions policy') || msg.toLowerCase().includes('disallowed')) {
      throw new Error(
        'USB is blocked inside this preview frame. Open the app in a full Chrome tab, or use Wireless Wi-Fi ADB / GitHub APK on your phone.'
      );
    }
    throw err;
  }
  if (!device) {
    throw new Error('No Android USB device selected.');
  }

  onStatus?.('Connecting to USB ADB daemon...');
  let connection;
  try {
    connection = await device.connect();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('claim') || msg.toLowerCase().includes('access')) {
      throw new Error(
        'USB port is busy (another ADB/phone tool is using it). Run "adb kill-server" on your PC or use Wireless ADB.'
      );
    }
    throw err;
  }

  onStatus?.('Check your phone screen and tap "Allow USB debugging"...');
  const credentialStore = new AdbWebCredentialStore('MobilisAgent');
  const transport = await AdbDaemonTransport.authenticate({
    serial: device.serial,
    connection,
    credentialStore,
  });

  const adb = new Adb(transport);

  onStatus?.('Reading device profile...');
  const model = (await adb.getProp('ro.product.model')).trim() || device.name || 'Android Device';
  const androidVersion = (await adb.getProp('ro.build.version.release')).trim() || 'Android';
  const wmSizeOut = await adb.subprocess.noneProtocol.spawnWaitText('wm size');
  const sizeMatch = wmSizeOut.match(/(\d+)x(\d+)/);
  const screenWidth = sizeMatch ? Number(sizeMatch[1]) : 1080;
  const screenHeight = sizeMatch ? Number(sizeMatch[2]) : 2400;

  const runShell = async (cmd: string) => {
    return await adb.subprocess.noneProtocol.spawnWaitText(cmd);
  };

  return {
    info: {
      serial: device.serial,
      model,
      androidVersion,
      screenWidth,
      screenHeight,
      connectionType: 'webusb',
    },
    runShell,
    listPackages: async () => {
      const out = await runShell('pm list packages -3');
      return out
        .split('\n')
        .map((l) => l.replace(/^package:/, '').trim())
        .filter(Boolean)
        .sort();
    },
    captureScreen: async () => {
      const pngBytes = await adb.subprocess.noneProtocol.spawnWait(['screencap', '-p']);
      const screenshotBase64 = uint8ToBase64(pngBytes);
      const blob = new Blob([new Uint8Array(pngBytes)], { type: 'image/png' });
      const screenshotUrl = URL.createObjectURL(blob);

      await runShell('uiautomator dump /sdcard/mobilis_ui.xml');
      const rawXml = await runShell('cat /sdcard/mobilis_ui.xml');
      const uiNodes = parseUiAutomatorXml(rawXml);

      return { screenshotBase64, screenshotUrl, uiNodes, rawXml };
    },
    executeAction: async (action) => runActionOverShell(runShell, action),
    disconnect: async () => {
      await adb.close();
    },
  };
}

export async function connectViaWirelessBridge(
  wsUrl = 'ws://127.0.0.1:8765'
): Promise<RealPhoneController> {
  const ws = new WebSocket(wsUrl);

  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Wireless bridge connection timed out.')), 4000);
    ws.onopen = () => {
      clearTimeout(timeout);
      resolve();
    };
    ws.onerror = () => {
      clearTimeout(timeout);
      reject(
        new Error(
          'Could not connect to ws://127.0.0.1:8765. Start mobilis-adb-bridge.mjs on your PC first.'
        )
      );
    };
  });

  let reqCounter = 1;
  const pending = new Map<
    number,
    { resolve: (data: unknown) => void; reject: (err: Error) => void }
  >();

  ws.onmessage = (ev) => {
    try {
      const msg = JSON.parse(String(ev.data)) as {
        id: number;
        result?: unknown;
        error?: string;
      };
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      if (msg.error) entry.reject(new Error(msg.error));
      else entry.resolve(msg.result);
    } catch {
      // ignore malformed messages
    }
  };

  const rpc = <T>(method: string, params?: Record<string, unknown>): Promise<T> => {
    const id = reqCounter++;
    return new Promise<T>((resolve, reject) => {
      pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
      });
      ws.send(JSON.stringify({ id, method, params }));
    });
  };

  const deviceInfo = await rpc<Omit<RealDeviceInfo, 'connectionType'>>('getDeviceInfo');
  const runShell = async (cmd: string) => rpc<string>('shell', { command: cmd });

  return {
    info: {
      ...deviceInfo,
      connectionType: 'wireless_bridge',
    },
    runShell,
    listPackages: async () => {
      const out = await runShell('pm list packages -3');
      return out
        .split('\n')
        .map((l) => l.replace(/^package:/, '').trim())
        .filter(Boolean)
        .sort();
    },
    captureScreen: async () => {
      const data = await rpc<{ screenshotBase64: string; rawXml: string }>('capture');
      const binary = atob(data.screenshotBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const screenshotUrl = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
      const uiNodes = parseUiAutomatorXml(data.rawXml);
      return {
        screenshotBase64: data.screenshotBase64,
        screenshotUrl,
        uiNodes,
        rawXml: data.rawXml,
      };
    },
    executeAction: async (action) => runActionOverShell(runShell, action),
    disconnect: async () => {
      ws.close();
    },
  };
}

export const WIRELESS_BRIDGE_SCRIPT = `#!/usr/bin/env node
// mobilis-adb-bridge.mjs — Local Wireless & USB ADB Relay for Mobilis Web Console
// Run on your computer: npm install ws && node mobilis-adb-bridge.mjs
import { WebSocketServer } from 'ws';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);
const wss = new WebSocketServer({ host: '127.0.0.1', port: 8765 });

async function adb(args, encoding = 'utf8') {
  const { stdout } = await execFileAsync('adb', args, { encoding, maxBuffer: 25 * 1024 * 1024 });
  return stdout;
}

console.log('Mobilis Wireless ADB Bridge listening on ws://127.0.0.1:8765');

wss.on('connection', (ws) => {
  ws.on('message', async (raw) => {
    const { id, method, params } = JSON.parse(raw.toString());
    try {
      if (method === 'getDeviceInfo') {
        const serial = (await adb(['get-serialno'])).trim();
        const model = (await adb(['shell', 'getprop', 'ro.product.model'])).trim();
        const androidVersion = (await adb(['shell', 'getprop', 'ro.build.version.release'])).trim();
        const wm = await adb(['shell', 'wm', 'size']);
        const m = wm.match(/(\\d+)x(\\d+)/);
        ws.send(JSON.stringify({
          id,
          result: {
            serial,
            model: model || 'Android Device',
            androidVersion: androidVersion || 'Android',
            screenWidth: m ? Number(m[1]) : 1080,
            screenHeight: m ? Number(m[2]) : 2400,
          },
        }));
      } else if (method === 'shell') {
        const out = await adb(['shell', params.command]);
        ws.send(JSON.stringify({ id, result: out }));
      } else if (method === 'capture') {
        const pngBuf = await adb(['exec-out', 'screencap', '-p'], 'buffer');
        await adb(['shell', 'uiautomator', 'dump', '/sdcard/mobilis_ui.xml']);
        const rawXml = await adb(['shell', 'cat', '/sdcard/mobilis_ui.xml']);
        ws.send(JSON.stringify({
          id,
          result: {
            screenshotBase64: pngBuf.toString('base64'),
            rawXml,
          },
        }));
      }
    } catch (err) {
      ws.send(JSON.stringify({ id, error: err.message || 'ADB error' }));
    }
  });
});
`;
