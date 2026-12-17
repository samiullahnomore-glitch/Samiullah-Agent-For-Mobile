export interface RealDeviceInfo {
  serial: string;
  model: string;
  androidVersion: string;
  screenWidth: number;
  screenHeight: number;
  connectionType: 'webusb' | 'wireless_bridge';
}

export interface RealUiNode {
  index: number;
  className: string;
  text: string;
  contentDesc: string;
  resourceId: string;
  clickable: boolean;
  editable: boolean;
  bounds: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    cx: number;
    cy: number;
  };
}

export type RealToolActionName =
  | 'tap_coordinates'
  | 'long_press'
  | 'swipe_gesture'
  | 'type_text'
  | 'launch_package'
  | 'uninstall_package'
  | 'toggle_system_setting'
  | 'press_keyevent'
  | 'open_whatsapp_chat'
  | 'task_completed';

export interface PlannedRealAction {
  id: string;
  toolName: RealToolActionName;
  args: Record<string, unknown>;
  adbCommand: string;
  riskLevel: 'safe' | 'confirm_recommended';
  humanLabel: string;
}

export interface AgentStepResponse {
  reply: string;
  detectedLanguage: string;
  reasoningSummary: string;
  actions: PlannedRealAction[];
  completed: boolean;
  latencyMs: number;
}

export interface ExecutionLogEntry {
  id: string;
  timestamp: string;
  command: string;
  phase: 'observe' | 'reason' | 'act' | 'confirm' | 'done' | 'error';
  title: string;
  detail: string;
  adbCommand?: string;
  durationMs?: number;
}

export interface AdbStatusResponse {
  adbAvailable: boolean;
  devices: Array<{ serial: string; state: string; model?: string }>;
  message: string;
}

// Virtual Mobile Simulator Types
export type VirtualScreenId =
  | 'home'
  | 'app_drawer'
  | 'whatsapp'
  | 'whatsapp_chat'
  | 'settings'
  | 'app_manager'
  | 'play_store'
  | 'phone'
  | 'chrome'
  | 'clock'
  | 'camera';

export interface VirtualInstalledApp {
  id: string;
  name: string;
  packageName: string;
  category: string;
  sizeMb: number;
  version: string;
  systemApp?: boolean;
  accentColor: string;
  iconKey: string;
}

export interface VirtualWhatsAppMessage {
  id: string;
  sender: 'me' | 'contact';
  type: 'text' | 'voice';
  text: string;
  voiceDurationSec?: number;
  timestamp: string;
  status: 'sent' | 'delivered' | 'read';
}

export interface VirtualWhatsAppContact {
  id: string;
  name: string;
  phone: string;
  statusText: string;
  lastSeen: string;
  avatarColor: string;
  messages: VirtualWhatsAppMessage[];
}

export interface VirtualDeviceSettings {
  wifi: boolean;
  bluetooth: boolean;
  mobileData: boolean;
  airplaneMode: boolean;
  dnd: boolean;
  flashlight: boolean;
  brightness: number;
  volume: number;
}

export interface VirtualAlarmItem {
  id: string;
  label: string;
  time: string;
  enabled: boolean;
}

export type VirtualOsType = 'ios' | 'android';

export interface VirtualDeviceProfile {
  id: string;
  os: VirtualOsType;
  osVersion: string;
  deviceName: string;
  resolutionLabel: string;
  bezelStyle: 'iphone_titanium' | 'galaxy_ultra' | 'pixel_pro';
}

export interface VirtualLabConfig {
  deviceId: string;
  os: VirtualOsType;
  osVersion: string;
  deviceName: string;
  zoomToFit: boolean;
  zoomScale: number;
  fullScreen: boolean;
  speed: 0.5 | 1 | 2;
  orientation: 'portrait' | 'landscape';
  isLocked: boolean;
  networkProfile: '5G / Wi-Fi' | '4G LTE' | 'Slow 3G' | 'Offline';
  gpsLocation: string;
}

export interface VirtualDeviceState {
  currentScreen: VirtualScreenId;
  activeChatContactId: string | null;
  browserUrl: string;
  playStoreQuery: string;
  lastDialedNumber: string | null;
  lastDialedName: string | null;
  callActive: boolean;
  installedApps: VirtualInstalledApp[];
  contacts: VirtualWhatsAppContact[];
  settings: VirtualDeviceSettings;
  alarms: VirtualAlarmItem[];
  lastToast: string | null;
}

export interface VirtualUiNode {
  nodeId: string;
  className: string;
  text: string;
  resourceId: string;
  clickable: boolean;
  bounds: { x: number; y: number; w: number; h: number };
}

export type VirtualToolName =
  | 'open_app'
  | 'send_whatsapp_message'
  | 'uninstall_app'
  | 'install_app'
  | 'toggle_device_setting'
  | 'make_phone_call'
  | 'open_url'
  | 'search_play_store'
  | 'navigate_system'
  | 'create_alarm_or_timer'
  | 'capture_screenshot';

export interface PlannedVirtualAction {
  id: string;
  toolName: VirtualToolName;
  args: Record<string, unknown>;
  adbEquivalent: string;
  accessibilityStep: string;
  riskLevel: 'safe' | 'confirm_recommended';
  humanLabel: string;
}

export interface VirtualPlanResponse {
  reply: string;
  detectedLanguage: string;
  reasoningSummary: string;
  actions: PlannedVirtualAction[];
  latencyMs: number;
}
