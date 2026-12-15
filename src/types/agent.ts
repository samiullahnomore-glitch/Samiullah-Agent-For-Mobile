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
