import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Eye,
  EyeOff,
  Mic,
  MicOff,
  Send,
  ShieldAlert,
  Square,
  Terminal,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  AgentStepResponse,
  ExecutionLogEntry,
  PlannedRealAction,
  RealDeviceInfo,
  RealUiNode,
} from './types/agent';
import {
  connectViaWebUsb,
  connectViaWirelessBridge,
  type RealPhoneController,
} from './services/realPhoneBridge';
import { downloadAndroidAgentZip } from './utils/kotlinProjectExporter';
import { RealPhoneViewport } from './components/RealPhoneViewport';
import { AndroidSourcePanel } from './components/AndroidSourcePanel';
import { DeviceBridgePanel } from './components/DeviceBridgePanel';
import { ArchitecturePanel } from './components/ArchitecturePanel';

type WorkspaceTab = 'studio' | 'bridge' | 'source' | 'architecture';

interface PendingConfirmation {
  command: string;
  action: PlannedRealAction;
  resolve: (approved: boolean) => void;
}

const PRESET_COMMANDS = [
  {
    label: 'WhatsApp Abdullah (Text)',
    command: 'WhatsApp open kro aur Abdullah ko message bhejo ke me 10 min me a raha hun',
  },
  {
    label: 'WhatsApp Abdullah (Voice)',
    command: 'WhatsApp me Abdullah ko 5 sec ka voice note send kro',
  },
  {
    label: 'Delete TikTok',
    command: 'TikTok app ko phone se uninstall/delete kardo',
  },
  {
    label: 'Wi-Fi Off',
    command: 'Phone ka Wi-Fi band kardo',
  },
  {
    label: 'Open Settings',
    command: 'Mobile ki Settings open kro',
  },
];

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('studio');
  const controllerRef = useRef<RealPhoneController | null>(null);
  const stopLoopRef = useRef(false);

  const [deviceInfo, setDeviceInfo] = useState<RealDeviceInfo | null>(null);
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [screenshotBase64, setScreenshotBase64] = useState<string>('');
  const [uiNodes, setUiNodes] = useState<RealUiNode[]>([]);
  const [installedPackages, setInstalledPackages] = useState<string[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<string | null>(null);

  const [commandInput, setCommandInput] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [isRunningAgent, setIsRunningAgent] = useState(false);
  const [fastAutoExecute, setFastAutoExecute] = useState(true);
  const [showUiOverlay, setShowUiOverlay] = useState(false);
  const [activeAgentBanner, setActiveAgentBanner] = useState<string | null>(null);

  const [agentReply, setAgentReply] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(null);
  const [logs, setLogs] = useState<ExecutionLogEntry[]>([]);

  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    return () => {
      if (screenshotUrl) URL.revokeObjectURL(screenshotUrl);
    };
  }, [screenshotUrl]);

  const appendLog = (entry: Omit<ExecutionLogEntry, 'id' | 'timestamp'>) => {
    const now = new Date().toLocaleTimeString([], {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setLogs((prev) => [
      {
        id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: now,
        ...entry,
      },
      ...prev.slice(0, 49),
    ]);
  };

  const refreshRealPhoneState = async (ctrl?: RealPhoneController) => {
    const active = ctrl || controllerRef.current;
    if (!active) return null;
    const captured = await active.captureScreen();
    setScreenshotBase64(captured.screenshotBase64);
    setScreenshotUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return captured.screenshotUrl;
    });
    setUiNodes(captured.uiNodes);
    return captured;
  };

  const handleConnectWebUsb = async () => {
    setErrorMessage(null);
    setIsBusy(true);
    setActiveTab('studio');
    try {
      const ctrl = await connectViaWebUsb((msg) => setConnectionStatus(msg));
      controllerRef.current = ctrl;
      setDeviceInfo(ctrl.info);
      setConnectionStatus('Reading installed packages & capturing live screen...');
      const pkgs = await ctrl.listPackages();
      setInstalledPackages(pkgs);
      await refreshRealPhoneState(ctrl);
      setConnectionStatus(null);
      appendLog({
        command: 'USB Connect',
        phase: 'done',
        title: `Connected to ${ctrl.info.model}`,
        detail: `Serial: ${ctrl.info.serial} · ${pkgs.length} 3rd-party packages detected`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'USB connection failed';
      setErrorMessage(msg);
      setConnectionStatus(null);
    } finally {
      setIsBusy(false);
    }
  };

  const handleConnectWireless = async () => {
    setErrorMessage(null);
    setIsBusy(true);
    setActiveTab('studio');
    setConnectionStatus('Connecting to local Wireless ADB Bridge (ws://127.0.0.1:8765)...');
    try {
      const ctrl = await connectViaWirelessBridge();
      controllerRef.current = ctrl;
      setDeviceInfo(ctrl.info);
      const pkgs = await ctrl.listPackages();
      setInstalledPackages(pkgs);
      await refreshRealPhoneState(ctrl);
      setConnectionStatus(null);
      appendLog({
        command: 'Wireless Connect',
        phase: 'done',
        title: `Connected wirelessly to ${ctrl.info.model}`,
        detail: `${pkgs.length} 3rd-party packages detected`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Wireless bridge connection failed';
      setErrorMessage(msg);
      setConnectionStatus(null);
    } finally {
      setIsBusy(false);
    }
  };

  const handleDisconnect = async () => {
    stopLoopRef.current = true;
    await controllerRef.current?.disconnect().catch(() => {});
    controllerRef.current = null;
    setDeviceInfo(null);
    setScreenshotUrl(null);
    setScreenshotBase64('');
    setUiNodes([]);
    setInstalledPackages([]);
    setConnectionStatus(null);
  };

  const handleManualTap = async (x: number, y: number) => {
    const ctrl = controllerRef.current;
    if (!ctrl || isBusy) return;
    setIsBusy(true);
    try {
      const action: PlannedRealAction = {
        id: `tap_${Date.now()}`,
        toolName: 'tap_coordinates',
        args: { x, y, label: 'Manual screen tap' },
        adbCommand: `adb shell input tap ${x} ${y}`,
        riskLevel: 'safe',
        humanLabel: `Tap (${x}, ${y})`,
      };
      await ctrl.executeAction(action);
      await sleep(450);
      await refreshRealPhoneState(ctrl);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Tap failed');
    } finally {
      setIsBusy(false);
    }
  };

  const handleKeyEvent = async (keycode: number) => {
    const ctrl = controllerRef.current;
    if (!ctrl || isBusy) return;
    setIsBusy(true);
    try {
      await ctrl.executeAction({
        id: `key_${Date.now()}`,
        toolName: 'press_keyevent',
        args: { keycode, label: `Key ${keycode}` },
        adbCommand: `adb shell input keyevent ${keycode}`,
        riskLevel: 'safe',
        humanLabel: `Key ${keycode}`,
      });
      await sleep(500);
      await refreshRealPhoneState(ctrl);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Keyevent failed');
    } finally {
      setIsBusy(false);
    }
  };

  const askConfirmation = (command: string, action: PlannedRealAction): Promise<boolean> => {
    return new Promise((resolve) => {
      setPendingConfirmation({ command, action, resolve });
    });
  };

  const handleRunCommand = async (rawCommand?: string) => {
    const cmd = (rawCommand ?? commandInput).trim();
    if (!cmd || isRunningAgent) return;

    const ctrl = controllerRef.current;
    if (!ctrl || !deviceInfo) {
      setErrorMessage(
        'Pehle apna real Android phone USB cable ya Wireless ADB Bridge se connect karein (right side par Connect button dabayein).'
      );
      return;
    }

    setErrorMessage(null);
    setAgentReply(null);
    setIsRunningAgent(true);
    setIsBusy(true);
    stopLoopRef.current = false;
    if (!rawCommand) setCommandInput('');

    const history: string[] = [];
    const MAX_STEPS = 8;

    try {
      for (let step = 1; step <= MAX_STEPS; step++) {
        if (stopLoopRef.current) break;

        setActiveAgentBanner(`Step ${step}: Observing real phone screen...`);
        const captured = await refreshRealPhoneState(ctrl);
        if (!captured) break;

        appendLog({
          command: cmd,
          phase: 'observe',
          title: `Step ${step}: Captured real screen & UI XML`,
          detail: `${captured.uiNodes.length} interactive elements on ${deviceInfo.model}`,
        });

        setActiveAgentBanner(`Step ${step}: Planning next real action...`);
        const res = await fetch('/api/agent/command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            command: cmd,
            screenshotBase64: captured.screenshotBase64,
            uiNodes: captured.uiNodes,
            installedPackages,
            deviceInfo,
            stepIndex: step,
            history,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Agent planning error');
        }

        const plan = data as AgentStepResponse;
        setAgentReply(plan.reply);

        appendLog({
          command: cmd,
          phase: 'reason',
          title: `Step ${step}: ${plan.reasoningSummary}`,
          detail: `${plan.detectedLanguage} · ${plan.reply}`,
          durationMs: plan.latencyMs,
        });

        if (plan.actions.length === 0) break;

        let finished = false;
        for (const action of plan.actions) {
          if (stopLoopRef.current) break;

          if (action.toolName === 'task_completed') {
            finished = true;
            appendLog({
              command: cmd,
              phase: 'done',
              title: 'Task Completed on Real Device',
              detail: action.humanLabel,
            });
            break;
          }

          if (!fastAutoExecute && action.riskLevel === 'confirm_recommended') {
            setActiveAgentBanner(`Waiting for confirmation: ${action.humanLabel}`);
            const approved = await askConfirmation(cmd, action);
            setPendingConfirmation(null);
            if (!approved) {
              appendLog({
                command: cmd,
                phase: 'confirm',
                title: 'Cancelled by user',
                detail: action.humanLabel,
              });
              finished = true;
              break;
            }
          }

          setActiveAgentBanner(`Executing: ${action.humanLabel}`);
          const shellOut = await ctrl.executeAction(action);
          history.push(action.humanLabel);

          appendLog({
            command: cmd,
            phase: 'act',
            title: action.humanLabel,
            detail: shellOut ? `Output: ${shellOut.trim()}` : 'Executed via ADB',
            adbCommand: action.adbCommand,
          });

          if (action.toolName === 'uninstall_package') {
            const updatedPkgs = await ctrl.listPackages();
            setInstalledPackages(updatedPkgs);
            finished = true;
          }

          await sleep(650);
        }

        await refreshRealPhoneState(ctrl);
        if (finished || plan.completed) break;
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Execution failed';
      setErrorMessage(msg);
      appendLog({
        command: cmd,
        phase: 'error',
        title: 'Real-device execution error',
        detail: msg,
      });
    } finally {
      setActiveAgentBanner(null);
      setIsRunningAgent(false);
      setIsBusy(false);
      setPendingConfirmation(null);
    }
  };

  const toggleVoiceInput = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecognitionCtor) {
      setErrorMessage('Speech recognition is not supported in this browser.');
      return;
    }

    const recognition = new RecognitionCtor();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript) {
        setCommandInput(transcript);
        handleRunCommand(transcript);
      }
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar: Clean 3-zone contract */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 py-3.5">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('studio');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Mobilis
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            {[
              { id: 'studio', label: 'Control Studio' },
              { id: 'bridge', label: 'Device Bridge' },
              { id: 'source', label: 'Android APK Project' },
              { id: 'architecture', label: 'Architecture' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id as WorkspaceTab)}
                className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 ${
                  activeTab === item.id
                    ? 'text-slate-900 border-b-2 border-blue-600'
                    : 'hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => downloadAndroidAgentZip()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Download APK Project
              <ArrowUpRight size={14} />
            </button>
          </div>
        </div>

        <div className="flex md:hidden border-t border-slate-100 px-4 py-2 gap-2 overflow-x-auto">
          {[
            { id: 'studio', label: 'Studio' },
            { id: 'bridge', label: 'Bridge' },
            { id: 'source', label: 'APK Project' },
            { id: 'architecture', label: 'Architecture' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id as WorkspaceTab)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                activeTab === item.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-4 sm:px-6 py-6 sm:py-8">
        {activeTab === 'studio' && (
          <div className="mx-auto max-w-7xl grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
            {/* Left Workspace: Real Phone Command Console */}
            <div className="lg:col-span-7 space-y-6">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 text-balance">
                  Real Android Device Control Agent
                </h1>
                <p className="mt-1.5 text-sm text-slate-600 max-w-2xl leading-relaxed">
                  Connect your physical Android phone via USB or Wireless ADB. Mobilis captures your
                  real screen and UI XML hierarchy at every step and executes real taps, WhatsApp
                  messages/voice notes, app deletions, and system controls.
                </p>
              </div>

              {/* Execution Mode & Inspector Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
                <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setFastAutoExecute(true)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      fastAutoExecute
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Zap size={13} className="text-blue-600" />
                    Fast Auto-Execute
                  </button>
                  <button
                    type="button"
                    onClick={() => setFastAutoExecute(false)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      !fastAutoExecute
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <ShieldAlert size={13} className="text-amber-600" />
                    Confirm Sensitive
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowUiOverlay((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      showUiOverlay
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {showUiOverlay ? <Eye size={13} /> : <EyeOff size={13} />}
                    UI XML Overlay
                  </button>
                  {isRunningAgent && (
                    <button
                      type="button"
                      onClick={() => {
                        stopLoopRef.current = true;
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
                    >
                      <Square size={12} />
                      Stop Agent
                    </button>
                  )}
                </div>
              </div>

              {/* Command Input */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleRunCommand();
                  }}
                  className="flex items-center gap-2"
                >
                  <button
                    type="button"
                    onClick={toggleVoiceInput}
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                      isListening
                        ? 'border-red-600 bg-red-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                    title={isListening ? 'Stop voice input' : 'Speak command'}
                  >
                    {isListening ? <MicOff size={18} /> : <Mic size={18} />}
                  </button>
                  <input
                    type="text"
                    value={commandInput}
                    onChange={(e) => setCommandInput(e.target.value)}
                    placeholder='e.g. "WhatsApp me Abdullah ko msg kro" or "TikTok delete kardo"'
                    className="h-11 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isRunningAgent || !commandInput.trim()}
                    className="inline-flex h-11 items-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Send size={15} />
                    {isRunningAgent ? 'Running...' : 'Run'}
                  </button>
                </form>

                {/* Quick Command Presets */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-500">Quick Real-Device Commands</div>
                  <div className="flex flex-wrap gap-2">
                    {PRESET_COMMANDS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        disabled={isRunningAgent}
                        onClick={() => handleRunCommand(preset.command)}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {errorMessage && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                    {errorMessage}
                  </div>
                )}

                {pendingConfirmation && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-3">
                    <div>
                      <div className="text-xs font-semibold text-amber-900">
                        Confirm Action on Physical Phone
                      </div>
                      <p className="mt-1 text-xs text-amber-800">
                        {pendingConfirmation.action.humanLabel}
                      </p>
                      <div className="mt-1.5 rounded bg-slate-950 px-2.5 py-1 font-mono text-[11px] text-slate-200">
                        {pendingConfirmation.action.adbCommand}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => pendingConfirmation.resolve(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        <Check size={13} />
                        Approve & Execute
                      </button>
                      <button
                        type="button"
                        onClick={() => pendingConfirmation.resolve(false)}
                        className="rounded-lg border border-amber-300 bg-white px-3.5 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {agentReply && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800">
                    {agentReply}
                  </div>
                )}
              </div>

              {/* Execution Trace */}
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Terminal size={15} className="text-slate-500" />
                    <h2 className="font-display text-sm font-semibold text-slate-900">
                      Real-Device Execution Trace
                    </h2>
                  </div>
                  {logs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setLogs([])}
                      className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800"
                    >
                      <Trash2 size={12} />
                      Clear
                    </button>
                  )}
                </div>

                {logs.length === 0 ? (
                  <div className="px-4 py-8 text-center text-xs text-slate-500">
                    Connect your physical Android phone on the right and run a command to see real
                    screen observations and ADB commands execute live.
                  </div>
                ) : (
                  <div className="max-h-[340px] divide-y divide-slate-100 overflow-y-auto thin-scrollbar">
                    {logs.map((log) => (
                      <div key={log.id} className="px-4 py-3 space-y-1">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-xs font-semibold text-slate-900">{log.title}</span>
                          <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono tabular-nums shrink-0">
                            <span>{log.phase}</span>
                            {log.durationMs !== undefined && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{log.durationMs}ms</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>{log.timestamp}</span>
                          </div>
                        </div>
                        <p className="text-xs text-slate-600">{log.detail}</p>
                        {log.adbCommand && (
                          <div className="mt-1 rounded bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-slate-200 overflow-x-auto">
                            {log.adbCommand}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Live Real Connected Phone Mirror */}
            <div className="lg:col-span-5 flex flex-col items-center">
              <RealPhoneViewport
                deviceInfo={deviceInfo}
                screenshotUrl={screenshotUrl}
                uiNodes={uiNodes}
                showUiOverlay={showUiOverlay}
                isBusy={isBusy}
                connectionStatus={connectionStatus}
                activeAgentBanner={activeAgentBanner}
                onConnectWebUsb={handleConnectWebUsb}
                onConnectWireless={handleConnectWireless}
                onDisconnect={handleDisconnect}
                onRefreshScreen={() => {
                  setIsBusy(true);
                  refreshRealPhoneState().finally(() => setIsBusy(false));
                }}
                onManualTap={handleManualTap}
                onKeyEvent={handleKeyEvent}
              />
              {deviceInfo && (
                <div className="mt-3 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                  <span>{deviceInfo.connectionType === 'webusb' ? 'USB ADB' : 'Wireless ADB'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{installedPackages.length} 3rd-party apps</span>
                  <span aria-hidden="true">·</span>
                  <span>{uiNodes.length} UI nodes</span>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'bridge' && (
          <DeviceBridgePanel
            onConnectWebUsb={handleConnectWebUsb}
            onConnectWireless={handleConnectWireless}
          />
        )}
        {activeTab === 'source' && <AndroidSourcePanel />}
        {activeTab === 'architecture' && <ArchitecturePanel />}
      </main>
    </div>
  );
}
