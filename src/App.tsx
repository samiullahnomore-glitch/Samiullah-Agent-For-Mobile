import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Camera,
  Check,
  ChevronLeft,
  Cpu,
  Download,
  Eye,
  EyeOff,
  FileImage,
  Grid3X3,
  HelpCircle,
  Home,
  Link2,
  LogOut,
  MapPin,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Plus,
  Power,
  RotateCcw,
  RotateCw,
  Send,
  Settings,
  ShieldAlert,
  Smartphone,
  Square,
  Terminal,
  Trash2,
  Volume1,
  Volume2,
  Wifi,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { ADMIN_EMAIL, type UserAccountProfile } from './types/userProfile';
import { LoginAndQuestionsGate } from './components/LoginAndQuestionsGate';
import { BannedAccountScreen } from './components/BannedAccountScreen';
import { AdminPanel } from './components/AdminPanel';
import type {
  AgentStepResponse,
  ExecutionLogEntry,
  PlannedRealAction,
  PlannedVirtualAction,
  RealDeviceInfo,
  RealUiNode,
  VirtualDeviceState,
  VirtualInstalledApp,
  VirtualLabConfig,
  VirtualPlanResponse,
} from './types/agent';
import {
  connectViaWebUsb,
  connectViaWirelessBridge,
  type RealPhoneController,
} from './services/realPhoneBridge';
import {
  buildVirtualUiTree,
  GPS_LOCATION_PRESETS,
  INITIAL_VIRTUAL_DEVICE_STATE,
  PLAY_STORE_CATALOG,
  VIRTUAL_DEVICE_PROFILES,
} from './data/virtualDeviceState';
import { downloadAndroidAgentZip } from './utils/kotlinProjectExporter';
import { RealPhoneViewport } from './components/RealPhoneViewport';
import { VirtualPhoneViewport } from './components/VirtualPhoneViewport';
import { AndroidSourcePanel } from './components/AndroidSourcePanel';
import { DeviceBridgePanel } from './components/DeviceBridgePanel';
import { ArchitecturePanel } from './components/ArchitecturePanel';
import { AiChatAssistantPanel } from './components/AiChatAssistantPanel';

type WorkspaceTab = 'studio' | 'ai_chat' | 'bridge' | 'source' | 'architecture' | 'admin';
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
    command: 'Send a WhatsApp message to Abdullah saying I will be there in 10 minutes',
  },
  {
    label: 'WhatsApp Abdullah (Voice)',
    command: 'Send a 5 second voice note to Abdullah on WhatsApp saying the meeting is starting',
  },
  {
    label: 'Delete TikTok',
    command: 'Delete the TikTok app immediately',
  },
  {
    label: 'Wi-Fi Off & Torch On',
    command: 'Turn off Wi-Fi and turn on the flashlight',
  },
  {
    label: 'Call Ali',
    command: 'Call Ali',
  },
  {
    label: 'Set Alarm',
    command: 'Set an alarm for 06:00 AM labeled Workout',
  },
];

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getInitialLabConfig(): VirtualLabConfig {
  const defaultProfile = VIRTUAL_DEVICE_PROFILES[0]; // iPhone 16 Pro (iOS 18.0)
  const defaults: VirtualLabConfig = {
    deviceId: defaultProfile.id,
    os: defaultProfile.os,
    osVersion: defaultProfile.osVersion,
    deviceName: defaultProfile.deviceName,
    zoomToFit: true,
    zoomScale: 1,
    fullScreen: false,
    speed: 1,
    orientation: 'portrait',
    isLocked: false,
    networkProfile: '5G / Wi-Fi',
    gpsLocation: GPS_LOCATION_PRESETS[0],
  };

  if (typeof window === 'undefined') return defaults;
  const rawHash = window.location.hash.replace(/^#/, '');
  if (!rawHash || !rawHash.includes('os=')) return defaults;

  const params = new URLSearchParams(rawHash);
  const reqOs = params.get('os')?.toLowerCase();
  const reqDevice = params.get('device')?.toLowerCase();
  const reqVer = params.get('os_version');

  const matched =
    VIRTUAL_DEVICE_PROFILES.find(
      (p) => reqDevice && p.deviceName.toLowerCase() === reqDevice
    ) ||
    VIRTUAL_DEVICE_PROFILES.find(
      (p) =>
        reqOs &&
        p.os === reqOs &&
        (!reqVer || p.osVersion === reqVer)
    ) ||
    VIRTUAL_DEVICE_PROFILES.find((p) => reqOs && p.os === reqOs) ||
    defaultProfile;

  const rawSpeed = Number(params.get('speed') || '1');
  const speed: 0.5 | 1 | 2 = rawSpeed === 0.5 ? 0.5 : rawSpeed === 2 ? 2 : 1;

  return {
    deviceId: matched.id,
    os: matched.os,
    osVersion: matched.osVersion,
    deviceName: matched.deviceName,
    zoomToFit: params.get('zoom_to_fit') !== 'false',
    zoomScale: 1,
    fullScreen: params.get('full_screen') === 'true',
    speed,
    orientation: params.get('orientation') === 'landscape' ? 'landscape' : 'portrait',
    isLocked: false,
    networkProfile: '5G / Wi-Fi',
    gpsLocation: GPS_LOCATION_PRESETS[0],
  };
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authTick, setAuthTick] = useState(0);
  const [userProfile, setUserProfile] = useState<UserAccountProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [editingQuestions, setEditingQuestions] = useState(false);
  const [authDisabledBan, setAuthDisabledBan] = useState(false);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('studio');
  const [phoneMode, setPhoneMode] = useState<PhoneMode>('virtual');
  const appliedModeForUidRef = useRef<string | null>(null);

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
  const [labConfig, setLabConfig] = useState<VirtualLabConfig>(() => getInitialLabConfig());
  const [copiedLabLink, setCopiedLabLink] = useState(false);
  const [showDevTools, setShowDevTools] = useState(true);
  const [devToolsTab, setDevToolsTab] = useState<'console' | 'ui'>('console');
  const [showDevicePicker, setShowDevicePicker] = useState(false);
  const [sidebarToolPanel, setSidebarToolPanel] = useState<'none' | 'location' | 'network'>('none');
  const [compareDeviceId, setCompareDeviceId] = useState<string | null>(null);
  const [isRecordingSession, setIsRecordingSession] = useState(false);
  const virtualStateRef = useRef<VirtualDeviceState>(virtualState);
  const labSpeedRef = useRef<number>(labConfig.speed);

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

  const activeDeviceProfile = useMemo(
    () =>
      VIRTUAL_DEVICE_PROFILES.find((p) => p.id === labConfig.deviceId) ||
      VIRTUAL_DEVICE_PROFILES[0],
    [labConfig.deviceId]
  );

  const compareDeviceProfile = useMemo(
    () =>
      compareDeviceId
        ? VIRTUAL_DEVICE_PROFILES.find((p) => p.id === compareDeviceId) || null
        : null,
    [compareDeviceId]
  );

  useEffect(() => {
    labSpeedRef.current = labConfig.speed;
  }, [labConfig.speed]);

  useEffect(() => {
    if (typeof window === 'undefined' || phoneMode !== 'virtual') return;
    const params = new URLSearchParams();
    params.set('os', activeDeviceProfile.os);
    params.set('os_version', activeDeviceProfile.osVersion);
    params.set('device', activeDeviceProfile.deviceName);
    params.set('zoom_to_fit', String(labConfig.zoomToFit));
    params.set('full_screen', String(labConfig.fullScreen));
    params.set('speed', String(labConfig.speed));
    if (labConfig.orientation === 'landscape') {
      params.set('orientation', 'landscape');
    }
    const nextHash = `#${params.toString()}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', nextHash);
    }
  }, [activeDeviceProfile, labConfig, phoneMode]);

  useEffect(() => {
    if (!labConfig.fullScreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLabConfig((prev) => ({ ...prev, fullScreen: false }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [labConfig.fullScreen]);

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
      setAuthDisabledBan(false);
      if (!user) {
        setUserProfile(null);
        setEditingQuestions(false);
        appliedModeForUidRef.current = null;
      }
    });
    return unsubscribe;
  }, []);

  const currentAuthUser = auth.currentUser ?? authUser;
  const emailVerifiedNow = Boolean(currentAuthUser?.emailVerified);
  const isAdminUser = Boolean(
    currentAuthUser &&
      currentAuthUser.email === ADMIN_EMAIL &&
      currentAuthUser.emailVerified
  );

  useEffect(() => {
    if (!authReady || !currentAuthUser) return;
    const checkDisabled = () => {
      currentAuthUser.reload().catch((err: { code?: string }) => {
        if (err?.code === 'auth/user-disabled') {
          setAuthDisabledBan(true);
        }
      });
    };
    checkDisabled();
    window.addEventListener('focus', checkDisabled);
    return () => window.removeEventListener('focus', checkDisabled);
  }, [authReady, currentAuthUser]);

  useEffect(() => {
    if (!authReady || !currentAuthUser) return;
    setProfileLoading(true);
    const docPath = `users/${currentAuthUser.uid}`;
    const unsubscribe = onSnapshot(
      doc(db, 'users', currentAuthUser.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserAccountProfile;
          setUserProfile(data);
          setFastAutoExecute(data.safetyConfirmMode === 'destructive_only');
          if (data.appUseMode && appliedModeForUidRef.current !== currentAuthUser.uid) {
            appliedModeForUidRef.current = currentAuthUser.uid;
            setActiveTab(data.appUseMode === 'ai_chat' ? 'ai_chat' : 'studio');
          }
          if (data.isBanned && 'Notification' in window && Notification.permission === 'granted') {
            new Notification('Account Banned', {
              body: data.banReason || 'Your account has been banned by an administrator.',
            });
          }
        } else {
          setUserProfile(null);
        }
        setProfileLoading(false);
      },
      (err) => {
        setProfileLoading(false);
        handleFirestoreError(err, OperationType.GET, docPath);
      }
    );
    return unsubscribe;
  }, [authReady, currentAuthUser, authTick]);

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

  const selectVirtualDevice = (deviceId: string) => {
    const found = VIRTUAL_DEVICE_PROFILES.find((p) => p.id === deviceId);
    if (!found) return;
    setLabConfig((prev) => ({
      ...prev,
      deviceId: found.id,
      os: found.os,
      osVersion: found.osVersion,
      deviceName: found.deviceName,
      isLocked: false,
    }));
  };

  const selectVirtualOs = (os: 'ios' | 'android') => {
    const firstForOs = VIRTUAL_DEVICE_PROFILES.find((p) => p.os === os);
    if (firstForOs) selectVirtualDevice(firstForOs.id);
  };

  const handleCopyLabLink = () => {
    if (typeof window === 'undefined') return;
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setCopiedLabLink(true);
    setTimeout(() => setCopiedLabLink(false), 1800);
  };

  const labWait = (ms: number) => sleep(Math.max(80, Math.round(ms / labSpeedRef.current)));

  const executeVirtualSequence = async (command: string, actions: PlannedVirtualAction[]) => {
    if (labConfig.isLocked) {
      setLabConfig((prev) => ({ ...prev, isLocked: false }));
    }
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
        await labWait(250);
        setVirtualState((prev) => {
          const found = prev.installedApps.find(
            (a) =>
              a.packageName.toLowerCase() === pkg ||
              a.name.toLowerCase().includes(name) ||
              (name.includes('safari') && a.id === 'chrome') ||
              (name.includes('app store') && a.id === 'play_store')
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
        const messageText = String(args.messageText || 'Hello');
        const isVoice = Boolean(args.isVoiceNote);
        const duration = Number(args.voiceDurationSec || 5);

        setVirtualState((prev) => ({
          ...prev,
          currentScreen: 'whatsapp',
          activeChatContactId: null,
        }));
        setActiveTapTarget({ x: 45, y: 26, label: String(args.contactName || 'Contact') });
        await labWait(300);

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

        await labWait(280);
        if (isVoice) {
          setActiveTapTarget({ x: 88, y: 89, label: 'Voice Note' });
          setRecordingVoiceFor(resolvedName);
          await labWait(900);
          setRecordingVoiceFor(null);
        } else {
          setActiveTapTarget({ x: 45, y: 89, label: 'Send Text' });
          await labWait(260);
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
        await labWait(340);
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
        await labWait(300);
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
        await labWait(220);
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
        await labWait(250);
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
        title: `Observed ${activeDeviceProfile.deviceName} State`,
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

  if (!authReady || (currentAuthUser && profileLoading)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-5 text-sm font-medium text-slate-700 shadow-sm">
          Loading Mobilis Account...
        </div>
      </div>
    );
  }

  if (currentAuthUser && (authDisabledBan || userProfile?.isBanned)) {
    return (
      <BannedAccountScreen
        email={currentAuthUser.email || ''}
        banReason={
          userProfile?.banReason ||
          (authDisabledBan
            ? 'An administrator has disabled or banned your Firebase account.'
            : undefined)
        }
      />
    );
  }

  if (
    !currentAuthUser ||
    !userProfile?.onboardingCompleted ||
    !userProfile?.appUseMode ||
    editingQuestions
  ) {
    return (
      <LoginAndQuestionsGate
        user={currentAuthUser}
        existingProfile={userProfile}
        isEditing={editingQuestions}
        onAuthRefresh={() => setAuthTick((t) => t + 1)}
        onCompleted={(saved) => {
          setUserProfile(saved);
          setFastAutoExecute(saved.safetyConfirmMode === 'destructive_only');
          if (saved.appUseMode) {
            appliedModeForUidRef.current = saved.uid;
            setActiveTab(saved.appUseMode === 'ai_chat' ? 'ai_chat' : 'studio');
          }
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
              setActiveTab(userProfile.appUseMode === 'ai_chat' ? 'ai_chat' : 'studio');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Mobilis
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            {[
              { id: 'studio', label: 'Control Studio' },
              { id: 'ai_chat', label: 'AI Chat & Voice' },
              { id: 'bridge', label: 'Device Bridge' },
              { id: 'source', label: 'Android APK Project' },
              { id: 'architecture', label: 'Architecture' },
              ...(isAdminUser ? [{ id: 'admin', label: 'Admin Ban Panel' }] : []),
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
              title="Review or update Important Questions"
            >
              <HelpCircle size={14} className="text-blue-600" />
              <span className="hidden sm:inline">{userProfile.displayName} ·</span> Questions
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
            { id: 'ai_chat', label: 'AI Chat' },
            { id: 'bridge', label: 'Bridge' },
            { id: 'source', label: 'APK Project' },
            { id: 'architecture', label: 'Architecture' },
            ...(isAdminUser ? [{ id: 'admin', label: 'Admin Ban' }] : []),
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
      <main className={activeTab === 'studio' || activeTab === 'ai_chat' ? 'flex-1 flex flex-col min-h-0' : 'flex-1 px-4 sm:px-6 py-6 sm:py-8'}>
        {activeTab === 'studio' && (
          <div
            className={
              labConfig.fullScreen
                ? 'fixed inset-0 z-50 flex flex-col bg-[#D8DCE2]'
                : 'flex-1 flex flex-col min-h-[calc(100vh-64px)] bg-[#D8DCE2]'
            }
          >
            {/* BrowserStack App Live Top Action Toolbar */}
            <div className="relative z-30 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 sm:px-4 py-2">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {/* Virtual vs Real Phone mode */}
                <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => setPhoneMode('virtual')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                      phoneMode === 'virtual'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Cpu size={13} />
                    Virtual Lab
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhoneMode('real')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                      phoneMode === 'real'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Smartphone size={13} />
                    Real Phone {deviceInfo ? '(Connected)' : '(ADB)'}
                  </button>
                </div>

                {phoneMode === 'virtual' && (
                  <>
                    {/* Switch Device */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setShowDevicePicker((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        <ArrowLeftRight size={13} className="text-blue-600" />
                        Switch Device: {activeDeviceProfile.deviceName}
                      </button>
                      {showDevicePicker && (
                        <div className="absolute left-0 top-full mt-1.5 z-40 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-xl space-y-1">
                          <div className="px-2 py-1 text-[11px] font-semibold text-slate-500">
                            Select Virtual Device (Unlimited)
                          </div>
                          {VIRTUAL_DEVICE_PROFILES.map((profile) => (
                            <button
                              key={profile.id}
                              type="button"
                              onClick={() => {
                                selectVirtualDevice(profile.id);
                                setShowDevicePicker(false);
                              }}
                              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                                activeDeviceProfile.id === profile.id
                                  ? 'bg-blue-50 text-blue-800 font-semibold'
                                  : 'text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <span>{profile.deviceName}</span>
                              <span className="text-[11px] text-slate-500">
                                {profile.os === 'ios' ? 'iOS' : 'Android'} {profile.osVersion}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Zoom Controls */}
                    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
                      <button
                        type="button"
                        onClick={() =>
                          setLabConfig((p) => ({
                            ...p,
                            zoomToFit: false,
                            zoomScale: Math.max(0.75, Number((p.zoomScale - 0.1).toFixed(2))),
                          }))
                        }
                        className="px-2 py-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                        title="Zoom Out"
                      >
                        <ZoomOut size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setLabConfig((p) => ({ ...p, zoomToFit: true, zoomScale: 1 }))
                        }
                        className={`border-x border-slate-200 px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                          labConfig.zoomToFit ? 'bg-blue-50 text-blue-700' : 'text-slate-700'
                        }`}
                        title="Zoom to Fit"
                      >
                        {labConfig.zoomToFit ? 'Fit' : `${Math.round(labConfig.zoomScale * 100)}%`}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setLabConfig((p) => ({
                            ...p,
                            zoomToFit: false,
                            zoomScale: Math.min(1.25, Number((p.zoomScale + 0.1).toFixed(2))),
                          }))
                        }
                        className="px-2 py-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                        title="Zoom In"
                      >
                        <ZoomIn size={13} />
                      </button>
                    </div>

                    {/* Speed Controls */}
                    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                      {([0.5, 1, 2] as const).map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => setLabConfig((p) => ({ ...p, speed: spd }))}
                          className={`rounded-md px-2 py-1 text-[11px] font-mono tabular-nums ${
                            labConfig.speed === spd
                              ? 'bg-slate-900 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                          title={`Execution speed ${spd}x`}
                        >
                          {spd}x
                        </button>
                      ))}
                    </div>

                    {/* Record Session */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsRecordingSession((r) => !r);
                        setVirtualState((p) => ({
                          ...p,
                          lastToast: !isRecordingSession
                            ? 'Session recording started'
                            : 'Session recording saved to DevTools trace',
                        }));
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                        isRecordingSession
                          ? 'border-red-300 bg-red-50 text-red-700'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          isRecordingSession ? 'bg-red-600' : 'bg-slate-400'
                        }`}
                      />
                      {isRecordingSession ? 'Recording' : 'Record'}
                    </button>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="hidden xl:inline text-xs font-medium text-emerald-700 whitespace-nowrap">
                  Unlimited Session · No Time Limit
                </span>

                {phoneMode === 'virtual' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (compareDeviceId) {
                          setCompareDeviceId(null);
                        } else {
                          const other =
                            VIRTUAL_DEVICE_PROFILES.find((p) => p.os !== activeDeviceProfile.os) ||
                            VIRTUAL_DEVICE_PROFILES[2];
                          setCompareDeviceId(other.id);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                        compareDeviceId
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Plus size={13} />
                      {compareDeviceId ? 'Single View' : 'Compare 2 Devices'}
                    </button>

                    <button
                      type="button"
                      onClick={handleCopyLabLink}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                      title="Copy device lab URL"
                    >
                      <Link2 size={13} />
                      {copiedLabLink ? 'Copied' : 'Copy Link'}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setShowDevTools((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                    showDevTools
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Terminal size={13} />
                  DevTools
                </button>

                {phoneMode === 'virtual' && (
                  <button
                    type="button"
                    onClick={() => setLabConfig((p) => ({ ...p, fullScreen: !p.fullScreen }))}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
                  >
                    {labConfig.fullScreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                    {labConfig.fullScreen ? 'Exit Full Screen' : 'Full Screen'}
                  </button>
                )}
              </div>
            </div>

            {/* 3-Pane BrowserStack App Live Body */}
            <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
              {/* Left Vertical Action Sidebar */}
              {phoneMode === 'virtual' && (
                <aside className="w-full lg:w-[208px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white flex lg:flex-col justify-between overflow-x-auto lg:overflow-y-auto thin-scrollbar">
                  <div className="flex lg:flex-col p-2 gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setLabConfig((p) => ({ ...p, isLocked: false }));
                        setVirtualState((p) => ({
                          ...p,
                          currentScreen: 'home',
                          activeChatContactId: null,
                        }));
                      }}
                      className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      <Home size={15} className="text-blue-600 shrink-0" />
                      Show Home Screen
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setVirtualState((p) => ({ ...p, currentScreen: 'app_drawer' }))
                      }
                      className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      <Grid3X3 size={15} className="text-blue-600 shrink-0" />
                      View Open Apps
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setVirtualState((p) => ({ ...p, currentScreen: 'play_store' }))
                      }
                      className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      <Download size={15} className="text-blue-600 shrink-0" />
                      Install New App
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowUiOverlay(true);
                        setVirtualState((p) => ({
                          ...p,
                          lastToast: `Screenshot captured (${activeDeviceProfile.deviceName})`,
                        }));
                      }}
                      className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      <Camera size={15} className="text-blue-600 shrink-0" />
                      Capture Screenshot
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setVirtualState((p) => ({ ...p, currentScreen: 'app_manager' }))
                      }
                      className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      <Trash2 size={15} className="text-blue-600 shrink-0" />
                      Kill / Uninstall
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setVirtualState((p) => ({ ...p, currentScreen: 'settings' }))
                      }
                      className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      <Settings size={15} className="text-blue-600 shrink-0" />
                      Device Settings
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setLabConfig((p) => ({
                          ...p,
                          orientation: p.orientation === 'portrait' ? 'landscape' : 'portrait',
                        }))
                      }
                      className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      <RotateCw size={15} className="text-blue-600 shrink-0" />
                      Rotate Device
                    </button>

                    {/* Change Location */}
                    <button
                      type="button"
                      onClick={() =>
                        setSidebarToolPanel((p) => (p === 'location' ? 'none' : 'location'))
                      }
                      className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 ${
                        sidebarToolPanel === 'location'
                          ? 'bg-blue-50 text-blue-700'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <MapPin size={15} className="text-blue-600 shrink-0" />
                      Change Location
                    </button>
                    {sidebarToolPanel === 'location' && (
                      <div className="hidden lg:block rounded-lg border border-slate-200 bg-slate-50 p-2 space-y-1">
                        {GPS_LOCATION_PRESETS.map((loc) => (
                          <button
                            key={loc}
                            type="button"
                            onClick={() => {
                              setLabConfig((p) => ({ ...p, gpsLocation: loc }));
                              setVirtualState((p) => ({ ...p, lastToast: `GPS: ${loc.split(' (')[0]}` }));
                              setSidebarToolPanel('none');
                            }}
                            className={`block w-full truncate rounded px-2 py-1 text-left text-[11px] ${
                              labConfig.gpsLocation === loc
                                ? 'bg-blue-600 text-white'
                                : 'text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {loc.split(' (')[0]}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Throttle Network */}
                    <button
                      type="button"
                      onClick={() =>
                        setSidebarToolPanel((p) => (p === 'network' ? 'none' : 'network'))
                      }
                      className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 ${
                        sidebarToolPanel === 'network'
                          ? 'bg-blue-50 text-blue-700'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Wifi size={15} className="text-blue-600 shrink-0" />
                      Throttle Network
                    </button>
                    {sidebarToolPanel === 'network' && (
                      <div className="hidden lg:block rounded-lg border border-slate-200 bg-slate-50 p-2 space-y-1">
                        {(['5G / Wi-Fi', '4G LTE', 'Slow 3G', 'Offline'] as const).map((net) => (
                          <button
                            key={net}
                            type="button"
                            onClick={() => {
                              setLabConfig((p) => ({ ...p, networkProfile: net }));
                              setVirtualState((p) => ({
                                ...p,
                                settings: {
                                  ...p.settings,
                                  wifi: net === '5G / Wi-Fi',
                                  mobileData: net !== 'Offline',
                                  airplaneMode: net === 'Offline',
                                },
                                lastToast: `Network: ${net}`,
                              }));
                              setSidebarToolPanel('none');
                            }}
                            className={`block w-full rounded px-2 py-1 text-left text-[11px] ${
                              labConfig.networkProfile === net
                                ? 'bg-blue-600 text-white'
                                : 'text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {net}
                          </button>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setVirtualState((p) => ({
                          ...p,
                          currentScreen: 'camera',
                          lastToast: 'Opened Camera & Media',
                        }))
                      }
                      className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      <FileImage size={15} className="text-blue-600 shrink-0" />
                      Files & Media
                    </button>

                    <button
                      type="button"
                      onClick={() => setLabConfig((p) => ({ ...p, isLocked: !p.isLocked }))}
                      className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      <Power size={15} className="text-slate-600 shrink-0" />
                      {labConfig.isLocked ? 'Wake / Unlock' : 'Lock Screen'}
                    </button>
                  </div>

                  <div className="hidden lg:block border-t border-slate-200 p-3 text-[11px] text-slate-500 space-y-1">
                    <div className="font-semibold text-slate-800 truncate">
                      {activeDeviceProfile.deviceName}
                    </div>
                    <div>
                      {activeDeviceProfile.os === 'ios' ? 'iOS' : 'Android'}{' '}
                      {activeDeviceProfile.osVersion} · {labConfig.networkProfile}
                    </div>
                    <div className="text-emerald-700 font-medium">Unlimited Session</div>
                  </div>
                </aside>
              )}

              {/* Center Neutral Device Stage (Unclipped, Centered) */}
              <div className="flex-1 flex flex-col items-center justify-center overflow-auto p-3 sm:p-5 relative">
                {phoneMode === 'virtual' ? (
                  <div className="flex flex-wrap items-center justify-center gap-6">
                    {/* Primary Virtual Device */}
                    <div className="flex items-center gap-2">
                      <VirtualPhoneViewport
                        deviceProfile={activeDeviceProfile}
                        orientation={labConfig.orientation}
                        isLocked={labConfig.isLocked}
                        onUnlock={() => setLabConfig((p) => ({ ...p, isLocked: false }))}
                        zoomToFit={labConfig.zoomToFit}
                        zoomScale={labConfig.zoomScale}
                        compact={Boolean(compareDeviceProfile)}
                        fullScreen={labConfig.fullScreen}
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
                    </div>

                    {/* Side-by-Side Comparison Slot (BrowserStack Multi-Device Style) */}
                    {compareDeviceProfile ? (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setCompareDeviceId(null)}
                          className="absolute -right-2 -top-2 z-30 flex h-7 w-7 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-100"
                          title="Close comparison device"
                        >
                          <X size={14} />
                        </button>
                        <VirtualPhoneViewport
                          deviceProfile={compareDeviceProfile}
                          orientation="portrait"
                          isLocked={false}
                          onUnlock={() => {}}
                          zoomToFit={true}
                          compact={true}
                          fullScreen={labConfig.fullScreen}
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
                      </div>
                    ) : (
                      !showDevTools && (
                        <div className="hidden xl:flex flex-col items-center justify-center w-[265px] h-[510px] rounded-[42px] border-2 border-dashed border-slate-400/70 bg-white/30 p-6 text-center space-y-4">
                          <button
                            type="button"
                            onClick={() => {
                              const other =
                                VIRTUAL_DEVICE_PROFILES.find(
                                  (p) => p.os !== activeDeviceProfile.os
                                ) || VIRTUAL_DEVICE_PROFILES[2];
                              setCompareDeviceId(other.id);
                            }}
                            className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-600 text-white hover:bg-blue-700 shadow-sm"
                            title="Add second device side-by-side"
                          >
                            <Plus size={22} />
                          </button>
                          <div className="space-y-1">
                            <div className="text-sm font-semibold text-slate-800">
                              Compare iPhone & Android
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed">
                              Run your commands simultaneously on both iOS and Android side-by-side.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const other =
                                VIRTUAL_DEVICE_PROFILES.find(
                                  (p) => p.os !== activeDeviceProfile.os
                                ) || VIRTUAL_DEVICE_PROFILES[2];
                              setCompareDeviceId(other.id);
                            }}
                            className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
                          >
                            Add{' '}
                            {activeDeviceProfile.os === 'ios'
                              ? 'Galaxy S24 Ultra'
                              : 'iPhone 16 Pro'}
                          </button>
                        </div>
                      )
                    )}
                  </div>
                ) : (
                  <div className="w-full max-w-md flex flex-col items-center space-y-3">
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
                      <div className="flex items-center gap-2 text-xs text-slate-700 tabular-nums">
                        <span>
                          {deviceInfo.connectionType === 'webusb' ? 'USB ADB' : 'Wireless ADB'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{installedPackages.length} 3rd-party apps</span>
                        <span aria-hidden="true">·</span>
                        <span>{uiNodes.length} UI nodes</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right Dark DevTools - Agent Console & Logcat Drawer */}
              {showDevTools && (
                <aside className="w-full lg:w-[400px] xl:w-[430px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-800 bg-[#1A1C1E] text-slate-100 flex flex-col min-h-[360px] lg:min-h-0">
                  {/* DevTools Header */}
                  <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5 bg-[#222528]">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-semibold text-white">
                        DevTools - Agent & Logcat
                      </span>
                      <div className="inline-flex rounded-md bg-slate-900 p-0.5">
                        <button
                          type="button"
                          onClick={() => setDevToolsTab('console')}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                            devToolsTab === 'console'
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Console
                        </button>
                        <button
                          type="button"
                          onClick={() => setDevToolsTab('ui')}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                            devToolsTab === 'ui'
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          UI Tree ({phoneMode === 'virtual' ? virtualUiTree.length : uiNodes.length})
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setShowUiOverlay((v) => !v)}
                        className={`rounded p-1.5 text-xs ${
                          showUiOverlay
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                        }`}
                        title="Toggle UI Tree Overlay"
                      >
                        {showUiOverlay ? <Eye size={13} /> : <EyeOff size={13} />}
                      </button>
                      {phoneMode === 'virtual' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setVirtualState((p) => {
                                const nextVol = Math.min(100, p.settings.volume + 15);
                                return {
                                  ...p,
                                  settings: { ...p.settings, volume: nextVol },
                                  lastToast: `Volume ${nextVol}%`,
                                };
                              })
                            }
                            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                            title="Volume Up"
                          >
                            <Volume2 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setVirtualState((p) => {
                                const nextVol = Math.max(0, p.settings.volume - 15);
                                return {
                                  ...p,
                                  settings: { ...p.settings, volume: nextVol },
                                  lastToast: `Volume ${nextVol}%`,
                                };
                              })
                            }
                            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                            title="Volume Down"
                          >
                            <Volume1 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setVirtualState(INITIAL_VIRTUAL_DEVICE_STATE);
                              setAgentReply('Virtual device reset to factory defaults.');
                            }}
                            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                            title="Reset Device"
                          >
                            <RotateCcw size={13} />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowDevTools(false)}
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                        title="Close DevTools"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  </div>

                  {devToolsTab === 'console' ? (
                    <div className="flex-1 flex flex-col min-h-0">
                      {/* Command & Controls */}
                      <div className="p-3.5 space-y-3 border-b border-slate-800">
                        <div className="flex items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-1 rounded-md bg-slate-900 p-0.5">
                            <button
                              type="button"
                              onClick={() => setFastAutoExecute(true)}
                              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium ${
                                fastAutoExecute
                                  ? 'bg-blue-600 text-white'
                                  : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              <Zap size={11} />
                              Fast Auto
                            </button>
                            <button
                              type="button"
                              onClick={() => setFastAutoExecute(false)}
                              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium ${
                                !fastAutoExecute
                                  ? 'bg-amber-600 text-white'
                                  : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              <ShieldAlert size={11} />
                              Confirm Sensitive
                            </button>
                          </div>

                          {isRunningAgent && (
                            <button
                              type="button"
                              onClick={() => {
                                stopLoopRef.current = true;
                              }}
                              className="inline-flex items-center gap-1 rounded bg-red-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-red-700"
                            >
                              <Square size={10} />
                              Stop
                            </button>
                          )}
                        </div>

                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleRunCommand();
                          }}
                          className="flex items-center gap-1.5"
                        >
                          <button
                            type="button"
                            onClick={toggleVoiceInput}
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                              isListening
                                ? 'border-red-500 bg-red-600 text-white'
                                : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                            }`}
                            title={isListening ? 'Stop voice input' : 'Speak command'}
                          >
                            {isListening ? <MicOff size={15} /> : <Mic size={15} />}
                          </button>
                          <input
                            type="text"
                            value={commandInput}
                            onChange={(e) => setCommandInput(e.target.value)}
                            placeholder='e.g. "Send WhatsApp to Abdullah" or "Open Safari"'
                            className="h-9 flex-1 rounded-lg border border-slate-700 bg-[#111315] px-3 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={isRunningAgent || !commandInput.trim()}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 shrink-0"
                          >
                            <Send size={13} />
                            {isRunningAgent ? 'Running' : 'Run'}
                          </button>
                        </form>

                        <div className="flex flex-wrap gap-1.5">
                          {PRESET_COMMANDS.map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              disabled={isRunningAgent}
                              onClick={() => handleRunCommand(preset.command)}
                              className="rounded-md border border-slate-700 bg-[#24272B] px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-blue-500 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>

                        {errorMessage && (
                          <div className="rounded-lg border border-red-800 bg-red-950/60 px-3 py-2 text-xs text-red-200">
                            {errorMessage}
                          </div>
                        )}

                        {pendingConfirmation && (
                          <div className="rounded-lg border border-amber-700 bg-amber-950/60 p-3 space-y-2">
                            <div className="text-xs font-semibold text-amber-200">
                              Confirm Action ({phoneMode === 'real' ? 'Real Phone' : activeDeviceProfile.deviceName})
                            </div>
                            <p className="text-xs text-amber-100">{pendingConfirmation.label}</p>
                            <div className="rounded bg-black/60 px-2 py-1 font-mono text-[11px] text-slate-200">
                              {pendingConfirmation.adbCommand}
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => pendingConfirmation.resolve(true)}
                                className="inline-flex items-center gap-1 rounded bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700"
                              >
                                <Check size={12} />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => pendingConfirmation.resolve(false)}
                                className="rounded border border-slate-600 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        {agentReply && (
                          <div className="rounded-lg border border-slate-700 bg-[#24272B] px-3 py-2 text-xs text-slate-100">
                            {agentReply}
                          </div>
                        )}
                      </div>

                      {/* Dark Logcat / Execution Trace */}
                      <div className="flex items-center justify-between border-b border-slate-800 bg-[#141618] px-3.5 py-2">
                        <span className="font-mono text-[11px] text-slate-400">
                          {phoneMode === 'virtual'
                            ? activeDeviceProfile.os === 'ios'
                              ? 'com.apple.SpringBoard · iOS Console'
                              : 'com.mobilis.agent · Logcat'
                            : 'adb logcat · Real Device'}
                        </span>
                        {logs.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setLogs([])}
                            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white"
                          >
                            <Trash2 size={11} />
                            Clear
                          </button>
                        )}
                      </div>

                      <div className="flex-1 overflow-y-auto bg-[#111315] p-3 font-mono text-[11px] space-y-2.5 thin-scrollbar">
                        {logs.length === 0 ? (
                          <div className="py-8 text-center font-sans text-xs text-slate-500">
                            Run any command above or tap apps inside {activeDeviceProfile.deviceName} to inspect live execution logs.
                          </div>
                        ) : (
                          logs.map((log) => (
                            <div key={log.id} className="border-b border-slate-800/70 pb-2 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={
                                    log.phase === 'error'
                                      ? 'text-red-400 font-semibold'
                                      : log.phase === 'done'
                                        ? 'text-emerald-400 font-semibold'
                                        : 'text-sky-400 font-semibold'
                                  }
                                >
                                  {log.timestamp} {log.phase.toUpperCase()} · {log.title}
                                </span>
                                {log.durationMs !== undefined && (
                                  <span className="text-slate-500 tabular-nums shrink-0">
                                    {log.durationMs}ms
                                  </span>
                                )}
                              </div>
                              <div className="text-slate-300 font-sans text-xs">{log.detail}</div>
                              {log.adbCommand && (
                                <div className="rounded bg-black/60 px-2 py-1 text-amber-300 overflow-x-auto">
                                  $ {log.adbCommand}
                                </div>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 overflow-y-auto bg-[#111315] p-3 font-mono text-[11px] space-y-2 thin-scrollbar">
                      {(phoneMode === 'virtual' ? virtualUiTree : uiNodes).map((node) => {
                        const isVirtual = 'nodeId' in node;
                        return (
                          <div
                            key={isVirtual ? node.nodeId : node.index}
                            className="rounded-lg border border-slate-800 bg-[#1A1C1E] p-2.5 space-y-1"
                          >
                            <div className="flex items-center justify-between text-sky-400">
                              <span>{isVirtual ? node.nodeId : `node_${node.index}`}</span>
                              <span className="text-slate-500">{node.className}</span>
                            </div>
                            <div className="text-slate-200">{node.text || '(no text)'}</div>
                            <div className="text-slate-500 truncate">{node.resourceId}</div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </aside>
              )}
            </div>
          </div>
        )}

        {activeTab === 'ai_chat' && (
          <AiChatAssistantPanel
            uid={currentAuthUser.uid}
            displayName={userProfile.displayName}
            preferredLanguage={userProfile.preferredLanguage}
            onSwitchToAgent={() => setActiveTab('studio')}
          />
        )}

        {activeTab === 'bridge' && (
          <DeviceBridgePanel
            onConnectWebUsb={handleConnectWebUsb}
            onConnectWireless={handleConnectWireless}
          />
        )}
        {activeTab === 'source' && <AndroidSourcePanel />}
        {activeTab === 'architecture' && <ArchitecturePanel />}
        {activeTab === 'admin' && isAdminUser && (
          <AdminPanel currentAdminUid={currentAuthUser.uid} />
        )}
      </main>
    </div>
  );
}
