import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Cpu,
  Eye,
  EyeOff,
  HelpCircle,
  LogOut,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldAlert,
  Smartphone,
  Square,
  Terminal,
  Trash2,
  Zap,
} from 'lucide-react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { UserAccountProfile } from './types/userProfile';
import { LoginAndQuestionsGate } from './components/LoginAndQuestionsGate';
import type {
  AgentStepResponse,
  ExecutionLogEntry,
  PlannedRealAction,
  PlannedVirtualAction,
  RealDeviceInfo,
  RealUiNode,
  VirtualDeviceState,
  VirtualInstalledApp,
  VirtualPlanResponse,
} from './types/agent';
import {
  connectViaWebUsb,
  connectViaWirelessBridge,
  type RealPhoneController,
} from './services/realPhoneBridge';
import {
  buildVirtualUiTree,
  INITIAL_VIRTUAL_DEVICE_STATE,
  PLAY_STORE_CATALOG,
} from './data/virtualDeviceState';
import { downloadAndroidAgentZip } from './utils/kotlinProjectExporter';
import { RealPhoneViewport } from './components/RealPhoneViewport';
import { VirtualPhoneViewport } from './components/VirtualPhoneViewport';
import { AndroidSourcePanel } from './components/AndroidSourcePanel';
import { DeviceBridgePanel } from './components/DeviceBridgePanel';
import { ArchitecturePanel } from './components/ArchitecturePanel';

type WorkspaceTab = 'studio' | 'bridge' | 'source' | 'architecture';
type PhoneMode = 'virtual' | 'real';

interface PendingConfirmation {
  label: string;
  adbCommand: string;
  resolve: (approved: boolean) => void;
}

const VIRTUAL_STORAGE_KEY = 'mobilis_virtual_device_v1';

const PRESET_COMMANDS = [
  {
    label: 'WhatsApp Abdullah (Text)',
    command: 'WhatsApp me Abdullah ko msg kro ke me 10 min me a raha hun',
  },
  {
    label: 'WhatsApp Abdullah (Voice)',
    command: 'WhatsApp me Abdullah ko 5 sec ka voice note bhejo ke meeting start ho rahi hai',
  },
  {
    label: 'Delete TikTok',
    command: 'TikTok app ko foran delete kardo',
  },
  {
    label: 'Wi-Fi Off & Torch On',
    command: 'Wi-Fi band kro aur flashlight on krdo',
  },
  {
    label: 'Call Ali',
    command: 'Ali ko phone call milao',
  },
  {
    label: 'Set Alarm',
    command: 'Subah 06:00 AM ka alarm set kro Workout ke naam se',
  },
];

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserAccountProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [editingQuestions, setEditingQuestions] = useState(false);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('studio');
  const [phoneMode, setPhoneMode] = useState<PhoneMode>('virtual');

  // Real Phone ADB State
  const controllerRef = useRef<RealPhoneController | null>(null);
  const stopLoopRef = useRef(false);
  const [deviceInfo, setDeviceInfo] = useState<RealDeviceInfo | null>(null);
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [uiNodes, setUiNodes] = useState<RealUiNode[]>([]);
  const [installedPackages, setInstalledPackages] = useState<string[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<string | null>(null);

  // Virtual Mobile Simulator State
  const [virtualState, setVirtualState] = useState<VirtualDeviceState>(() => {
    try {
      const saved = localStorage.getItem(VIRTUAL_STORAGE_KEY);
      if (saved) return JSON.parse(saved) as VirtualDeviceState;
    } catch {
      // ignore invalid cache
    }
    return INITIAL_VIRTUAL_DEVICE_STATE;
  });
  const [activeTapTarget, setActiveTapTarget] = useState<{
    x: number;
    y: number;
    label: string;
  } | null>(null);
  const [recordingVoiceFor, setRecordingVoiceFor] = useState<string | null>(null);
  const [typingContactId, setTypingContactId] = useState<string | null>(null);
  const virtualStateRef = useRef<VirtualDeviceState>(virtualState);

  // Shared Console State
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
    virtualStateRef.current = virtualState;
    try {
      localStorage.setItem(VIRTUAL_STORAGE_KEY, JSON.stringify(virtualState));
    } catch {
      // ignore quota
    }
  }, [virtualState]);

  useEffect(() => {
    if (!virtualState.lastToast) return;
    const timer = setTimeout(() => {
      setVirtualState((p) => ({ ...p, lastToast: null }));
    }, 2800);
    return () => clearTimeout(timer);
  }, [virtualState.lastToast]);

  useEffect(() => {
    return () => {
      if (screenshotUrl) URL.revokeObjectURL(screenshotUrl);
    };
  }, [screenshotUrl]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        setUserProfile(null);
        setEditingQuestions(false);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady || !authUser) return;
    let cancelled = false;
    const loadProfile = async () => {
      setProfileLoading(true);
      const docPath = `users/${authUser.uid}`;
      try {
        const snap = await getDoc(doc(db, 'users', authUser.uid));
        if (cancelled) return;
        if (snap.exists()) {
          const data = snap.data() as UserAccountProfile;
          setUserProfile(data);
          setFastAutoExecute(data.safetyConfirmMode === 'destructive_only');
        } else {
          setUserProfile(null);
        }
      } catch (err) {
        if (!cancelled) {
          handleFirestoreError(err, OperationType.GET, docPath);
        }
      } finally {
        if (!cancelled) setProfileLoading(false);
      }
    };
    void loadProfile();
    return () => {
      cancelled = true;
    };
  }, [authReady, authUser]);

  const virtualUiTree = useMemo(() => buildVirtualUiTree(virtualState), [virtualState]);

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

  const askConfirmation = (label: string, adbCommand: string): Promise<boolean> => {
    return new Promise((resolve) => {
      setPendingConfirmation({ label, adbCommand, resolve });
    });
  };

  // --- REAL PHONE METHODS ---
  const refreshRealPhoneState = async (ctrl?: RealPhoneController) => {
    const active = ctrl || controllerRef.current;
    if (!active) return null;
    const captured = await active.captureScreen();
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
    setPhoneMode('real');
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
      setErrorMessage(err instanceof Error ? err.message : 'USB connection failed');
      setConnectionStatus(null);
    } finally {
      setIsBusy(false);
    }
  };

  const handleConnectWireless = async () => {
    setErrorMessage(null);
    setIsBusy(true);
    setActiveTab('studio');
    setPhoneMode('real');
    setConnectionStatus('Connecting to Wireless ADB Bridge (ws://127.0.0.1:8765)...');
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
      setErrorMessage(err instanceof Error ? err.message : 'Wireless bridge connection failed');
      setConnectionStatus(null);
    } finally {
      setIsBusy(false);
    }
  };

  const handleDisconnectReal = async () => {
    stopLoopRef.current = true;
    await controllerRef.current?.disconnect().catch(() => {});
    controllerRef.current = null;
    setDeviceInfo(null);
    setScreenshotUrl(null);
    setUiNodes([]);
    setInstalledPackages([]);
    setConnectionStatus(null);
  };

  const handleManualTapReal = async (x: number, y: number) => {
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

  const handleKeyEventReal = async (keycode: number) => {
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

  // --- VIRTUAL PHONE METHODS ---
  const handleVirtualUninstall = (packageName: string, appName: string) => {
    setVirtualState((prev) => ({
      ...prev,
      installedApps: prev.installedApps.filter(
        (a) => a.packageName !== packageName || Boolean(a.systemApp)
      ),
      lastToast: `Uninstalled ${appName}`,
    }));
  };

  const handleVirtualInstall = (app: VirtualInstalledApp) => {
    setVirtualState((prev) => {
      if (prev.installedApps.some((a) => a.packageName === app.packageName)) return prev;
      return {
        ...prev,
        installedApps: [...prev.installedApps, app],
        lastToast: `Installed ${app.name}`,
      };
    });
  };

  const triggerContactReply = async (
    contactId: string,
    contactName: string,
    incomingMessage: string,
    isVoiceNote: boolean
  ) => {
    try {
      await sleep(700);
      setTypingContactId(contactId);

      const contactObj = virtualStateRef.current.contacts.find((c) => c.id === contactId);
      const recentMessages = (contactObj?.messages || []).slice(-8).map((m) => ({
        sender: m.sender,
        text: m.text,
        type: m.type,
      }));

      const res = await fetch('/api/whatsapp/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contactName,
          recentMessages,
          incomingMessage,
          isVoiceNote,
        }),
      });

      const data = (await res.json()) as {
        replyText?: string;
        replyType?: 'text' | 'voice';
        voiceDurationSec?: number;
        error?: string;
      };

      if (!res.ok || !data.replyText) {
        throw new Error(data.error || 'Could not generate WhatsApp contact reply.');
      }

      const replyText = data.replyText;
      const replyType = data.replyType === 'voice' ? 'voice' : 'text';
      const nowReplyTime = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });

      setVirtualState((prev) => ({
        ...prev,
        contacts: prev.contacts.map((c) =>
          c.id === contactId
            ? {
                ...c,
                messages: [
                  ...c.messages,
                  {
                    id: `m_reply_${Date.now()}`,
                    sender: 'contact',
                    type: replyType,
                    text: replyText,
                    voiceDurationSec:
                      replyType === 'voice' ? data.voiceDurationSec || 4 : undefined,
                    timestamp: nowReplyTime,
                    status: 'read',
                  },
                ],
              }
            : c
        ),
        lastToast: `${contactName}: ${replyText}`,
      }));

      appendLog({
        command: `Reply from ${contactName}`,
        phase: 'done',
        title: `${contactName} replied on WhatsApp`,
        detail: replyType === 'voice' ? `Voice note: "${replyText}"` : replyText,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Reply failed';
      setErrorMessage(msg);
      appendLog({
        command: `Reply from ${contactName}`,
        phase: 'error',
        title: `WhatsApp reply error (${contactName})`,
        detail: msg,
      });
    } finally {
      setTypingContactId((curr) => (curr === contactId ? null : curr));
    }
  };

  const executeVirtualSequence = async (command: string, actions: PlannedVirtualAction[]) => {
    for (const action of actions) {
      if (stopLoopRef.current) break;

      if (!fastAutoExecute && action.riskLevel === 'confirm_recommended') {
        setActiveAgentBanner(`Confirm: ${action.humanLabel}`);
        const approved = await askConfirmation(action.humanLabel, action.adbEquivalent);
        setPendingConfirmation(null);
        if (!approved) {
          appendLog({
            command,
            phase: 'confirm',
            title: 'Cancelled by user',
            detail: action.humanLabel,
          });
          continue;
        }
      }

      setActiveAgentBanner(action.humanLabel);
      appendLog({
        command,
        phase: 'act',
        title: action.humanLabel,
        detail: action.accessibilityStep,
        adbCommand: action.adbEquivalent,
      });

      const { toolName, args } = action;

      if (toolName === 'open_app') {
        const pkg = String(args.packageName || '').toLowerCase();
        const name = String(args.appName || '').toLowerCase();
        setActiveTapTarget({ x: 35, y: 40, label: String(args.appName || pkg) });
        await sleep(250);
        setVirtualState((prev) => {
          const found = prev.installedApps.find(
            (a) => a.packageName.toLowerCase() === pkg || a.name.toLowerCase().includes(name)
          );
          if (!found) return { ...prev, lastToast: `${args.appName || pkg} is not installed` };
          const map: Record<string, VirtualDeviceState['currentScreen']> = {
            whatsapp: 'whatsapp',
            settings: 'settings',
            play_store: 'play_store',
            phone: 'phone',
            chrome: 'chrome',
            clock: 'clock',
            camera: 'camera',
          };
          return {
            ...prev,
            currentScreen: map[found.id] ?? 'app_drawer',
            activeChatContactId: null,
            lastToast: `Opened ${found.name}`,
          };
        });
      } else if (toolName === 'send_whatsapp_message') {
        const contactQuery = String(args.contactName || '').trim().toLowerCase();
        const messageText = String(args.messageText || 'Assalam o Alaikum');
        const isVoice = Boolean(args.isVoiceNote);
        const duration = Number(args.voiceDurationSec || 5);

        setVirtualState((prev) => ({
          ...prev,
          currentScreen: 'whatsapp',
          activeChatContactId: null,
        }));
        setActiveTapTarget({ x: 45, y: 26, label: String(args.contactName || 'Contact') });
        await sleep(300);

        let resolvedId = '';
        let resolvedName = String(args.contactName || 'Abdullah');
        setVirtualState((prev) => {
          const matched = prev.contacts.find((c) =>
            c.name.toLowerCase().includes(contactQuery)
          );
          if (matched) {
            resolvedId = matched.id;
            resolvedName = matched.name;
            return {
              ...prev,
              currentScreen: 'whatsapp_chat',
              activeChatContactId: matched.id,
            };
          }
          const newId = contactQuery.replace(/\s+/g, '_') || `c_${Date.now()}`;
          resolvedId = newId;
          return {
            ...prev,
            currentScreen: 'whatsapp_chat',
            activeChatContactId: newId,
            contacts: [
              {
                id: newId,
                name: resolvedName,
                phone: '+92 300 0000000',
                statusText: 'Online',
                lastSeen: 'Just now',
                avatarColor: '#2563EB',
                messages: [],
              },
              ...prev.contacts,
            ],
          };
        });

        await sleep(280);
        if (isVoice) {
          setActiveTapTarget({ x: 88, y: 89, label: 'Voice Note' });
          setRecordingVoiceFor(resolvedName);
          await sleep(900);
          setRecordingVoiceFor(null);
        } else {
          setActiveTapTarget({ x: 45, y: 89, label: 'Send Text' });
          await sleep(260);
        }

        const nowTime = new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });
        setVirtualState((prev) => ({
          ...prev,
          contacts: prev.contacts.map((c) =>
            c.id === (resolvedId || prev.activeChatContactId)
              ? {
                  ...c,
                  messages: [
                    ...c.messages,
                    {
                      id: `m_${Date.now()}`,
                      sender: 'me',
                      type: isVoice ? 'voice' : 'text',
                      text: messageText,
                      voiceDurationSec: isVoice ? duration : undefined,
                      timestamp: nowTime,
                      status: 'delivered',
                    },
                  ],
                }
              : c
          ),
          lastToast: isVoice
            ? `Voice note sent to ${resolvedName}`
            : `Message sent to ${resolvedName}`,
        }));

        const targetContactId = resolvedId || virtualState.activeChatContactId || 'abdullah';
        void triggerContactReply(targetContactId, resolvedName, messageText, isVoice);
      } else if (toolName === 'uninstall_app') {
        const pkg = String(args.packageName || '').toLowerCase();
        const name = String(args.appName || '').toLowerCase();
        setVirtualState((prev) => ({ ...prev, currentScreen: 'app_manager' }));
        setActiveTapTarget({ x: 82, y: 38, label: `Delete ${args.appName}` });
        await sleep(340);
        setVirtualState((prev) => {
          const target = prev.installedApps.find(
            (a) => a.packageName.toLowerCase() === pkg || a.name.toLowerCase().includes(name)
          );
          if (!target) return { ...prev, lastToast: `${args.appName || pkg} is not installed` };
          if (target.systemApp) {
            return { ...prev, lastToast: `${target.name} is a protected system app` };
          }
          return {
            ...prev,
            installedApps: prev.installedApps.filter((a) => a.id !== target.id),
            lastToast: `Deleted ${target.name} (${target.packageName})`,
          };
        });
      } else if (toolName === 'install_app') {
        const pkg = String(args.packageName || '').toLowerCase();
        const name = String(args.appName || '').toLowerCase();
        setVirtualState((prev) => ({ ...prev, currentScreen: 'play_store' }));
        await sleep(300);
        const found = PLAY_STORE_CATALOG.find(
          (a) => a.packageName.toLowerCase() === pkg || a.name.toLowerCase().includes(name)
        );
        if (found) handleVirtualInstall(found);
      } else if (toolName === 'toggle_device_setting') {
        const setting = String(args.setting || 'wifi');
        setVirtualState((prev) => {
          const next = { ...prev.settings };
          if (setting === 'brightness' && args.numericValue !== undefined) {
            next.brightness = Math.min(100, Math.max(20, Number(args.numericValue)));
          } else if (setting === 'volume' && args.numericValue !== undefined) {
            next.volume = Math.min(100, Math.max(0, Number(args.numericValue)));
          } else if (setting in next) {
            const k = setting as keyof typeof next;
            if (typeof next[k] === 'boolean') {
              (next[k] as boolean) = args.enabled !== undefined ? Boolean(args.enabled) : !next[k];
            }
          }
          return { ...prev, settings: next, lastToast: action.humanLabel };
        });
        await sleep(220);
      } else if (toolName === 'make_phone_call') {
        const q = String(args.contactName || '').toLowerCase();
        setVirtualState((prev) => {
          const matched = prev.contacts.find((c) => c.name.toLowerCase().includes(q));
          return {
            ...prev,
            currentScreen: 'phone',
            lastDialedName: matched?.name || String(args.contactName || 'Unknown'),
            lastDialedNumber: matched?.phone || String(args.phoneNumber || '+92 300 1234567'),
            callActive: true,
          };
        });
        await sleep(250);
      } else if (toolName === 'open_url') {
        setVirtualState((prev) => ({
          ...prev,
          currentScreen: 'chrome',
          browserUrl: String(args.url || 'https://google.com'),
        }));
      } else if (toolName === 'search_play_store') {
        setVirtualState((prev) => ({
          ...prev,
          currentScreen: 'play_store',
          playStoreQuery: String(args.query || ''),
        }));
      } else if (toolName === 'navigate_system') {
        const act = String(args.action || 'home');
        setVirtualState((prev) => ({
          ...prev,
          currentScreen: act === 'app_drawer' ? 'app_drawer' : 'home',
          activeChatContactId: null,
        }));
      } else if (toolName === 'create_alarm_or_timer') {
        setVirtualState((prev) => ({
          ...prev,
          currentScreen: 'clock',
          alarms: [
            ...prev.alarms,
            {
              id: `al_${Date.now()}`,
              label: String(args.label || 'Alarm'),
              time: String(args.timeString || '07:00 AM'),
              enabled: true,
            },
          ],
          lastToast: `Alarm set: ${String(args.timeString || '07:00 AM')}`,
        }));
      } else if (toolName === 'capture_screenshot') {
        setShowUiOverlay(true);
      }

      setActiveTapTarget(null);
    }

    appendLog({
      command,
      phase: 'done',
      title: `Completed ${actions.length} step(s) on Virtual Mobile`,
      detail: actions.map((a) => a.humanLabel).join(' → '),
    });
  };

  // --- UNIFIED RUNNER ---
  const handleRunCommand = async (rawCommand?: string) => {
    const cmd = (rawCommand ?? commandInput).trim();
    if (!cmd || isRunningAgent) return;

    setErrorMessage(null);
    setAgentReply(null);
    stopLoopRef.current = false;

    // 1. VIRTUAL MOBILE EXECUTION
    if (phoneMode === 'virtual') {
      setIsRunningAgent(true);
      setIsBusy(true);
      if (!rawCommand) setCommandInput('');

      appendLog({
        command: cmd,
        phase: 'observe',
        title: 'Observed Virtual Android State',
        detail: `Screen: ${virtualState.currentScreen} · ${virtualUiTree.length} UI nodes · ${virtualState.installedApps.length} apps`,
      });

      try {
        const res = await fetch('/api/agent/command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'virtual',
            command: cmd,
            deviceState: {
              currentScreen: virtualState.currentScreen,
              activeChatContactId: virtualState.activeChatContactId,
              settings: virtualState.settings,
              installedApps: virtualState.installedApps.map((a) => ({
                name: a.name,
                packageName: a.packageName,
                systemApp: Boolean(a.systemApp),
              })),
              contacts: virtualState.contacts.map((c) => ({
                id: c.id,
                name: c.name,
                phone: c.phone,
              })),
            },
            uiTree: virtualUiTree,
          }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Agent planning error');

        const plan = data as VirtualPlanResponse;
        setAgentReply(plan.reply);

        appendLog({
          command: cmd,
          phase: 'reason',
          title: `Planned ${plan.actions.length} virtual action(s)`,
          detail: `${plan.detectedLanguage} · ${plan.reasoningSummary}`,
          durationMs: plan.latencyMs,
        });

        if (plan.actions.length > 0) {
          await executeVirtualSequence(cmd, plan.actions);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Virtual execution failed';
        setErrorMessage(msg);
        appendLog({ command: cmd, phase: 'error', title: 'Error', detail: msg });
      } finally {
        setActiveAgentBanner(null);
        setActiveTapTarget(null);
        setRecordingVoiceFor(null);
        setIsRunningAgent(false);
        setIsBusy(false);
      }
      return;
    }

    // 2. REAL PHYSICAL PHONE EXECUTION
    const ctrl = controllerRef.current;
    if (!ctrl || !deviceInfo) {
      setErrorMessage(
        'Real Phone mode selected: connect your Android phone via USB or Wireless Bridge first, or switch to Virtual Mobile.'
      );
      return;
    }

    setIsRunningAgent(true);
    setIsBusy(true);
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
            mode: 'real',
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
        if (!res.ok) throw new Error(data.error || 'Agent planning error');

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
            setActiveAgentBanner(`Confirm: ${action.humanLabel}`);
            const approved = await askConfirmation(action.humanLabel, action.adbCommand);
            setPendingConfirmation(null);
            if (!approved) {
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
      appendLog({ command: cmd, phase: 'error', title: 'Error', detail: msg });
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

  if (!authReady || (authUser && profileLoading)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-5 text-sm font-medium text-slate-700 shadow-sm">
          Loading Mobilis Account...
        </div>
      </div>
    );
  }

  if (!authUser || !userProfile?.onboardingCompleted || editingQuestions) {
    return (
      <LoginAndQuestionsGate
        user={authUser}
        existingProfile={userProfile}
        isEditing={editingQuestions}
        onCompleted={(saved) => {
          setUserProfile(saved);
          setFastAutoExecute(saved.safetyConfirmMode === 'destructive_only');
          setEditingQuestions(false);
        }}
        onCancelEdit={() => setEditingQuestions(false)}
      />
    );
  }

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

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setEditingQuestions(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              title="Review or update Important Sawal"
            >
              <HelpCircle size={14} className="text-blue-600" />
              <span className="hidden sm:inline">{userProfile.displayName} ·</span> Sawal
            </button>
            <button
              type="button"
              onClick={() => downloadAndroidAgentZip()}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Download APK Project
              <ArrowUpRight size={14} />
            </button>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
              title="Logout"
            >
              <LogOut size={14} />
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
            {/* Left Workspace */}
            <div className="lg:col-span-7 space-y-6">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 text-balance">
                  Autonomous Mobile Control Agent
                </h1>
                <p className="mt-1.5 text-sm text-slate-600 max-w-2xl leading-relaxed">
                  Switch seamlessly between <strong>Virtual Mobile</strong> (instant interactive
                  Android 15 testing) and <strong>Real Phone</strong> (USB / Wireless ADB control on
                  your physical device).
                </p>
              </div>

              {/* Controls Toolbar */}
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
                    UI Tree Overlay
                  </button>

                  {phoneMode === 'virtual' && (
                    <button
                      type="button"
                      onClick={() => {
                        setVirtualState(INITIAL_VIRTUAL_DEVICE_STATE);
                        setAgentReply('Virtual mobile reset to factory defaults.');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw size={13} />
                      Reset Virtual
                    </button>
                  )}

                  {isRunningAgent && (
                    <button
                      type="button"
                      onClick={() => {
                        stopLoopRef.current = true;
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
                    >
                      <Square size={12} />
                      Stop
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

                {/* Quick Presets */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-500">One-Tap Commands</div>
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
                        Confirm Action ({phoneMode === 'real' ? 'Real Phone' : 'Virtual Mobile'})
                      </div>
                      <p className="mt-1 text-xs text-amber-800">{pendingConfirmation.label}</p>
                      <div className="mt-1.5 rounded bg-slate-950 px-2.5 py-1 font-mono text-[11px] text-slate-200">
                        {pendingConfirmation.adbCommand}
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
                      Execution Trace & ADB Primitives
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
                    Run any voice or text command above on either Virtual Mobile or your connected
                    Real Phone.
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

            {/* Right Column: Dual Target Switcher + Phone Viewport */}
            <div className="lg:col-span-5 flex flex-col items-center space-y-4">
              {/* Target Mode Switcher */}
              <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
                <button
                  type="button"
                  onClick={() => setPhoneMode('virtual')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    phoneMode === 'virtual'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Cpu size={14} />
                  Virtual Mobile
                </button>
                <button
                  type="button"
                  onClick={() => setPhoneMode('real')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    phoneMode === 'real'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Smartphone size={14} />
                  Real Phone {deviceInfo ? '(Connected)' : '(ADB)'}
                </button>
              </div>

              {phoneMode === 'virtual' ? (
                <>
                  <VirtualPhoneViewport
                    deviceState={virtualState}
                    setDeviceState={setVirtualState}
                    uiTree={virtualUiTree}
                    showAccessibilityOverlay={showUiOverlay}
                    activeAgentBanner={activeAgentBanner}
                    activeTapTarget={activeTapTarget}
                    recordingVoiceFor={recordingVoiceFor}
                    typingContactId={typingContactId}
                    onUninstallApp={handleVirtualUninstall}
                    onInstallApp={handleVirtualInstall}
                    onWhatsAppMessageSent={(id, name, text, isVoice) => {
                      void triggerContactReply(id, name, text, isVoice);
                    }}
                  />
                  <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                    <span>Virtual Android 15</span>
                    <span aria-hidden="true">·</span>
                    <span>{virtualState.installedApps.length} installed apps</span>
                    <span aria-hidden="true">·</span>
                    <span>{virtualUiTree.length} UI nodes</span>
                  </div>
                </>
              ) : (
                <>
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
                    onDisconnect={handleDisconnectReal}
                    onRefreshScreen={() => {
                      setIsBusy(true);
                      refreshRealPhoneState().finally(() => setIsBusy(false));
                    }}
                    onManualTap={handleManualTapReal}
                    onKeyEvent={handleKeyEventReal}
                  />
                  {deviceInfo && (
                    <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                      <span>
                        {deviceInfo.connectionType === 'webusb' ? 'USB ADB' : 'Wireless ADB'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{installedPackages.length} 3rd-party apps</span>
                      <span aria-hidden="true">·</span>
                      <span>{uiNodes.length} UI nodes</span>
                    </div>
                  )}
                </>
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
