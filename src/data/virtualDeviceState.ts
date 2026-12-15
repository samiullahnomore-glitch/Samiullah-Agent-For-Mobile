import type {
  VirtualDeviceState,
  VirtualInstalledApp,
  VirtualUiNode,
  VirtualWhatsAppContact,
} from '../types/agent';

export const PLAY_STORE_CATALOG: VirtualInstalledApp[] = [
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    packageName: 'com.whatsapp',
    category: 'Communication',
    sizeMb: 142,
    version: '2.26.4.18',
    accentColor: '#16A34A',
    iconKey: 'whatsapp',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    packageName: 'com.zhiliaoapp.musically',
    category: 'Entertainment',
    sizeMb: 284,
    version: '38.2.1',
    accentColor: '#0F172A',
    iconKey: 'tiktok',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    packageName: 'com.instagram.android',
    category: 'Social',
    sizeMb: 196,
    version: '364.0.0',
    accentColor: '#E11D48',
    iconKey: 'instagram',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    packageName: 'com.google.android.youtube',
    category: 'Video',
    sizeMb: 168,
    version: '20.04.35',
    accentColor: '#DC2626',
    iconKey: 'youtube',
  },
  {
    id: 'spotify',
    name: 'Spotify',
    packageName: 'com.spotify.music',
    category: 'Music',
    sizeMb: 118,
    version: '9.0.12',
    accentColor: '#15803D',
    iconKey: 'spotify',
  },
  {
    id: 'chrome',
    name: 'Chrome',
    packageName: 'com.android.chrome',
    category: 'Browser',
    sizeMb: 154,
    version: '134.0.6998',
    accentColor: '#2563EB',
    iconKey: 'chrome',
  },
  {
    id: 'clock',
    name: 'Clock',
    packageName: 'com.google.android.deskclock',
    category: 'Utilities',
    sizeMb: 28,
    version: '7.9',
    systemApp: true,
    accentColor: '#0284C7',
    iconKey: 'clock',
  },
  {
    id: 'camera',
    name: 'Camera',
    packageName: 'com.android.camera2',
    category: 'Photography',
    sizeMb: 64,
    version: '9.4',
    systemApp: true,
    accentColor: '#334155',
    iconKey: 'camera',
  },
  {
    id: 'phone',
    name: 'Phone',
    packageName: 'com.google.android.dialer',
    category: 'System',
    sizeMb: 42,
    version: '15.0',
    systemApp: true,
    accentColor: '#2563EB',
    iconKey: 'phone',
  },
  {
    id: 'settings',
    name: 'Settings',
    packageName: 'com.android.settings',
    category: 'System',
    sizeMb: 36,
    version: '15.0',
    systemApp: true,
    accentColor: '#475569',
    iconKey: 'settings',
  },
  {
    id: 'play_store',
    name: 'Play Store',
    packageName: 'com.android.vending',
    category: 'System',
    sizeMb: 78,
    version: '44.5.12',
    systemApp: true,
    accentColor: '#0EA5E9',
    iconKey: 'play_store',
  },
];

export const INITIAL_CONTACTS: VirtualWhatsAppContact[] = [
  {
    id: 'abdullah',
    name: 'Abdullah',
    phone: '+92 300 4128901',
    statusText: 'Online',
    lastSeen: 'Today, 06:15',
    avatarColor: '#2563EB',
    messages: [
      {
        id: 'm_1',
        sender: 'contact',
        type: 'text',
        text: 'Assalam o Alaikum bhai, aaj office kis time aoge?',
        timestamp: '09:12',
        status: 'read',
      },
      {
        id: 'm_2',
        sender: 'me',
        type: 'text',
        text: 'Walaikum Assalam, bas thori der me nikal raha hun.',
        timestamp: '09:14',
        status: 'read',
      },
    ],
  },
  {
    id: 'ali',
    name: 'Ali',
    phone: '+92 321 9845112',
    statusText: 'Last seen today at 05:40',
    lastSeen: 'Today, 05:40',
    avatarColor: '#0D9488',
    messages: [
      {
        id: 'm_3',
        sender: 'contact',
        type: 'text',
        text: 'Project files drive pe upload kardi hain.',
        timestamp: 'Yesterday',
        status: 'read',
      },
    ],
  },
  {
    id: 'ammi',
    name: 'Ammi',
    phone: '+92 333 5510293',
    statusText: 'Online',
    lastSeen: 'Today, 06:02',
    avatarColor: '#7C3AED',
    messages: [
      {
        id: 'm_4',
        sender: 'contact',
        type: 'text',
        text: 'Ghar wapsi pe doodh lete aana beta.',
        timestamp: '10:05',
        status: 'read',
      },
    ],
  },
  {
    id: 'sara',
    name: 'Sara',
    phone: '+92 345 7721890',
    statusText: 'Last seen today at 04:18',
    lastSeen: 'Today, 04:18',
    avatarColor: '#DB2777',
    messages: [
      {
        id: 'm_5',
        sender: 'contact',
        type: 'text',
        text: 'Design review kal 11 baje rakh lein?',
        timestamp: '14:20',
        status: 'read',
      },
    ],
  },
  {
    id: 'hamza',
    name: 'Hamza',
    phone: '+92 312 6640199',
    statusText: 'Online',
    lastSeen: 'Today, 06:10',
    avatarColor: '#D97706',
    messages: [
      {
        id: 'm_6',
        sender: 'contact',
        type: 'voice',
        text: 'Yar evening me cricket ka plan bana hai, ready rehna!',
        voiceDurationSec: 6,
        timestamp: '16:45',
        status: 'read',
      },
    ],
  },
];

export const INITIAL_VIRTUAL_DEVICE_STATE: VirtualDeviceState = {
  currentScreen: 'home',
  activeChatContactId: null,
  browserUrl: 'https://developer.android.com/guide/topics/ui/accessibility/service',
  playStoreQuery: '',
  lastDialedNumber: null,
  lastDialedName: null,
  callActive: false,
  installedApps: PLAY_STORE_CATALOG,
  contacts: INITIAL_CONTACTS,
  settings: {
    wifi: true,
    bluetooth: false,
    mobileData: true,
    airplaneMode: false,
    dnd: false,
    flashlight: false,
    brightness: 88,
    volume: 70,
  },
  alarms: [
    { id: 'a1', label: 'Fajr Prayer', time: '05:15 AM', enabled: true },
    { id: 'a2', label: 'Standup Sync', time: '09:30 AM', enabled: true },
  ],
  lastToast: null,
};

export function buildVirtualUiTree(state: VirtualDeviceState): VirtualUiNode[] {
  const nodes: VirtualUiNode[] = [];
  if (state.currentScreen === 'home') {
    state.installedApps.slice(0, 8).forEach((app, idx) => {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      nodes.push({
        nodeId: `node_${idx + 1}`,
        className: 'android.widget.TextView',
        text: app.name,
        resourceId: `com.android.launcher3:id/icon_${app.id}`,
        clickable: true,
        bounds: { x: 8 + col * 22, y: 34 + row * 16, w: 18, h: 12 },
      });
    });
  } else if (state.currentScreen === 'whatsapp') {
    state.contacts.forEach((contact, idx) => {
      nodes.push({
        nodeId: `node_chat_${contact.id}`,
        className: 'android.widget.RelativeLayout',
        text: contact.name,
        resourceId: `com.whatsapp:id/contact_row_${contact.id}`,
        clickable: true,
        bounds: { x: 4, y: 20 + idx * 12, w: 92, h: 11 },
      });
    });
  } else if (state.currentScreen === 'whatsapp_chat') {
    nodes.push(
      {
        nodeId: 'node_entry',
        className: 'android.widget.EditText',
        text: 'Message',
        resourceId: 'com.whatsapp:id/entry',
        clickable: true,
        bounds: { x: 6, y: 86, w: 72, h: 7 },
      },
      {
        nodeId: 'node_voice',
        className: 'android.widget.ImageButton',
        text: 'Voice note',
        resourceId: 'com.whatsapp:id/voice_note_btn',
        clickable: true,
        bounds: { x: 81, y: 86, w: 14, h: 7 },
      }
    );
  } else if (state.currentScreen === 'settings' || state.currentScreen === 'app_manager') {
    nodes.push({
      nodeId: 'node_wifi',
      className: 'android.widget.Switch',
      text: `Wi-Fi: ${state.settings.wifi ? 'ON' : 'OFF'}`,
      resourceId: 'com.android.settings:id/switch_wifi',
      clickable: true,
      bounds: { x: 6, y: 18, w: 88, h: 8 },
    });
  }
  return nodes;
}
