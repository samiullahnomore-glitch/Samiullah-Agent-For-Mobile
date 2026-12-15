import React, { useEffect, useRef, useState } from 'react';
import {
  Wifi,
  Bluetooth,
  Signal,
  BatteryCharging,
  Volume2,
  Sun,
  Flashlight,
  Plane,
  Moon,
  Search,
  Send,
  Mic,
  ArrowLeft,
  Phone,
  PhoneOff,
  Trash2,
  Download,
  Play,
  Square,
  Globe,
  Clock,
  Camera,
  MessageCircle,
  Settings as SettingsIcon,
  Music2,
  Youtube,
  Instagram,
  ShoppingBag,
  Grid3X3,
  ChevronLeft,
  Circle,
  Square as SquareNav,
  Plus,
} from 'lucide-react';
import type {
  VirtualDeviceState,
  VirtualInstalledApp,
  VirtualUiNode,
  VirtualWhatsAppMessage,
} from '../types/agent';

interface VirtualPhoneViewportProps {
  deviceState: VirtualDeviceState;
  setDeviceState: React.Dispatch<React.SetStateAction<VirtualDeviceState>>;
  uiTree: VirtualUiNode[];
  showAccessibilityOverlay: boolean;
  activeAgentBanner: string | null;
  activeTapTarget: { x: number; y: number; label: string } | null;
  recordingVoiceFor: string | null;
  typingContactId: string | null;
  onUninstallApp: (pkg: string, name: string) => void;
  onInstallApp: (app: VirtualInstalledApp) => void;
  onWhatsAppMessageSent: (
    contactId: string,
    contactName: string,
    messageText: string,
    isVoiceNote: boolean
  ) => void;
}

function renderAppIcon(iconKey: string, size = 22) {
  switch (iconKey) {
    case 'whatsapp':
      return <MessageCircle size={size} className="text-white" />;
    case 'tiktok':
      return <Music2 size={size} className="text-white" />;
    case 'instagram':
      return <Instagram size={size} className="text-white" />;
    case 'youtube':
      return <Youtube size={size} className="text-white" />;
    case 'spotify':
      return <Music2 size={size} className="text-white" />;
    case 'chrome':
      return <Globe size={size} className="text-white" />;
    case 'clock':
      return <Clock size={size} className="text-white" />;
    case 'camera':
      return <Camera size={size} className="text-white" />;
    case 'phone':
      return <Phone size={size} className="text-white" />;
    case 'settings':
      return <SettingsIcon size={size} className="text-white" />;
    case 'play_store':
      return <ShoppingBag size={size} className="text-white" />;
    default:
      return <Grid3X3 size={size} className="text-white" />;
  }
}

export const VirtualPhoneViewport: React.FC<VirtualPhoneViewportProps> = ({
  deviceState,
  setDeviceState,
  uiTree,
  showAccessibilityOverlay,
  activeAgentBanner,
  activeTapTarget,
  recordingVoiceFor,
  typingContactId,
  onUninstallApp,
  onInstallApp,
  onWhatsAppMessageSent,
}) => {
  const [waDraft, setWaDraft] = useState('');
  const [waSearch, setWaSearch] = useState('');
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const openAppById = (appId: string) => {
    const screenMap: Record<string, VirtualDeviceState['currentScreen']> = {
      whatsapp: 'whatsapp',
      settings: 'settings',
      play_store: 'play_store',
      phone: 'phone',
      chrome: 'chrome',
      clock: 'clock',
      camera: 'camera',
    };
    const nextScreen = screenMap[appId];
    if (nextScreen) {
      setDeviceState((prev) => ({
        ...prev,
        currentScreen: nextScreen,
        activeChatContactId: null,
      }));
    } else {
      const appObj = deviceState.installedApps.find((a) => a.id === appId);
      setDeviceState((prev) => ({
        ...prev,
        lastToast: `${appObj?.name ?? appId} launched in foreground`,
      }));
    }
  };

  const handleManualSendWhatsApp = () => {
    if (!waDraft.trim() || !deviceState.activeChatContactId) return;
    const text = waDraft.trim();
    const targetId = deviceState.activeChatContactId;
    const targetName =
      deviceState.contacts.find((c) => c.id === targetId)?.name || 'Contact';
    setWaDraft('');
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setDeviceState((prev) => ({
      ...prev,
      contacts: prev.contacts.map((c) =>
        c.id === targetId
          ? {
              ...c,
              messages: [
                ...c.messages,
                {
                  id: `m_${Date.now()}`,
                  sender: 'me',
                  type: 'text',
                  text,
                  timestamp: now,
                  status: 'delivered',
                },
              ],
            }
          : c
      ),
    }));
    onWhatsAppMessageSent(targetId, targetName, text, false);
  };

  const playVoiceNote = (msg: VirtualWhatsAppMessage) => {
    if (playingVoiceId === msg.id) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setPlayingVoiceId(null);
      return;
    }

    setPlayingVoiceId(msg.id);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(msg.text);
      utter.rate = 1.02;
      utter.onend = () => setPlayingVoiceId(null);
      utter.onerror = () => setPlayingVoiceId(null);
      window.speechSynthesis.speak(utter);
    } else {
      setTimeout(() => setPlayingVoiceId(null), (msg.voiceDurationSec || 4) * 1000);
    }
  };

  const activeContact = deviceState.contacts.find((c) => c.id === deviceState.activeChatContactId);
  const filteredContacts = deviceState.contacts.filter((c) =>
    c.name.toLowerCase().includes(waSearch.toLowerCase())
  );

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeContact?.messages.length, typingContactId]);

  const brightnessOpacity = Math.max(0.45, deviceState.settings.brightness / 100);

  return (
    <div className="relative mx-auto w-[340px] sm:w-[360px] select-none">
      <div className="relative rounded-[44px] bg-slate-950 p-3 shadow-2xl ring-1 ring-slate-800">
        <div className="absolute -right-[3px] top-28 h-12 w-[3px] rounded-r bg-slate-700" />
        <div className="absolute -right-[3px] top-44 h-16 w-[3px] rounded-r bg-slate-700" />

        <div
          className="relative h-[660px] w-full overflow-hidden rounded-[34px] bg-slate-900 text-slate-900 flex flex-col"
          style={{ filter: `brightness(${brightnessOpacity})` }}
        >
          {/* Status Bar */}
          <div className="relative z-20 flex h-9 shrink-0 items-center justify-between bg-slate-950/90 px-5 text-[11px] font-medium text-white">
            <span className="tabular-nums">07:20</span>
            <div className="h-3.5 w-3.5 rounded-full bg-black ring-1 ring-slate-800" />
            <div className="flex items-center gap-1.5">
              {deviceState.settings.dnd && <Moon size={11} className="text-amber-400" />}
              {deviceState.settings.airplaneMode ? (
                <Plane size={11} className="text-sky-400" />
              ) : (
                <>
                  {deviceState.settings.wifi && <Wifi size={11} />}
                  {deviceState.settings.mobileData && <Signal size={11} />}
                </>
              )}
              {deviceState.settings.bluetooth && <Bluetooth size={11} className="text-blue-400" />}
              <span className="tabular-nums text-[10px]">96%</span>
              <BatteryCharging size={13} className="text-emerald-400" />
            </div>
          </div>

          {activeAgentBanner && (
            <div className="z-30 bg-blue-600 px-3 py-1.5 text-[11px] font-medium text-white flex items-center justify-between">
              <span className="truncate">{activeAgentBanner}</span>
              <span className="font-mono text-[10px] opacity-85 shrink-0 ml-2">VIRTUAL</span>
            </div>
          )}

          {recordingVoiceFor && (
            <div className="z-30 bg-emerald-600 px-3 py-2 text-xs font-medium text-white flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Mic size={14} />
                Recording voice note for {recordingVoiceFor}...
              </span>
              <span className="font-mono tabular-nums text-[11px]">00:05</span>
            </div>
          )}

          {deviceState.settings.flashlight && (
            <div className="pointer-events-none absolute inset-x-0 top-9 z-10 h-16 bg-gradient-to-b from-amber-200/35 to-transparent" />
          )}

          <div className="relative flex-1 overflow-y-auto thin-scrollbar bg-slate-950">
            {/* HOME */}
            {deviceState.currentScreen === 'home' && (
              <div className="flex h-full flex-col justify-between bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 p-4 text-white">
                <div>
                  <div className="mt-3 mb-5 px-1">
                    <div className="font-display text-4xl font-semibold tracking-tight tabular-nums">
                      07:20
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      Virtual Android 15 · Ready for Testing
                    </div>
                  </div>

                  <div className="mb-5 grid grid-cols-4 gap-2 rounded-2xl bg-white/5 p-2.5 border border-white/10">
                    <button
                      type="button"
                      onClick={() =>
                        setDeviceState((p) => ({
                          ...p,
                          settings: { ...p.settings, wifi: !p.settings.wifi },
                        }))
                      }
                      className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[10px] font-medium transition-colors ${
                        deviceState.settings.wifi
                          ? 'bg-blue-600 text-white'
                          : 'bg-white/5 text-slate-400 hover:bg-white/10'
                      }`}
                    >
                      <Wifi size={14} />
                      <span>Wi-Fi</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDeviceState((p) => ({
                          ...p,
                          settings: { ...p.settings, bluetooth: !p.settings.bluetooth },
                        }))
                      }
                      className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[10px] font-medium transition-colors ${
                        deviceState.settings.bluetooth
                          ? 'bg-blue-600 text-white'
                          : 'bg-white/5 text-slate-400 hover:bg-white/10'
                      }`}
                    >
                      <Bluetooth size={14} />
                      <span>BT</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDeviceState((p) => ({
                          ...p,
                          settings: { ...p.settings, flashlight: !p.settings.flashlight },
                        }))
                      }
                      className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[10px] font-medium transition-colors ${
                        deviceState.settings.flashlight
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-white/5 text-slate-400 hover:bg-white/10'
                      }`}
                    >
                      <Flashlight size={14} />
                      <span>Torch</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDeviceState((p) => ({
                          ...p,
                          settings: { ...p.settings, dnd: !p.settings.dnd },
                        }))
                      }
                      className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[10px] font-medium transition-colors ${
                        deviceState.settings.dnd
                          ? 'bg-indigo-600 text-white'
                          : 'bg-white/5 text-slate-400 hover:bg-white/10'
                      }`}
                    >
                      <Moon size={14} />
                      <span>DND</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-x-2 gap-y-4">
                    {deviceState.installedApps.slice(0, 8).map((app) => (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => openAppById(app.id)}
                        className="group flex flex-col items-center gap-1.5 focus:outline-none"
                      >
                        <div
                          className="flex h-12 w-12 items-center justify-center rounded-2xl shadow-sm transition-transform group-active:scale-95"
                          style={{ backgroundColor: app.accentColor }}
                        >
                          {renderAppIcon(app.iconKey, 22)}
                        </div>
                        <span className="w-full truncate text-center text-[11px] font-medium text-slate-200">
                          {app.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setDeviceState((p) => ({ ...p, currentScreen: 'app_drawer' }))}
                    className="mx-auto flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] text-slate-300 hover:bg-white/15"
                  >
                    <Grid3X3 size={12} />
                    <span>All Apps ({deviceState.installedApps.length})</span>
                  </button>
                  <div className="grid grid-cols-4 gap-2 rounded-2xl bg-white/10 p-2.5 backdrop-blur-md">
                    {['phone', 'whatsapp', 'chrome', 'settings'].map((id) => {
                      const app = deviceState.installedApps.find((a) => a.id === id);
                      if (!app) return <div key={id} />;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => openAppById(app.id)}
                          className="flex items-center justify-center"
                          title={app.name}
                        >
                          <div
                            className="flex h-11 w-11 items-center justify-center rounded-xl"
                            style={{ backgroundColor: app.accentColor }}
                          >
                            {renderAppIcon(app.iconKey, 20)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* APP DRAWER */}
            {deviceState.currentScreen === 'app_drawer' && (
              <div className="min-h-full bg-slate-900 p-4 text-white">
                <div className="mb-4 flex items-center justify-between">
                  <h4 className="font-display text-sm font-semibold">Installed Apps</h4>
                  <button
                    type="button"
                    onClick={() => setDeviceState((p) => ({ ...p, currentScreen: 'app_manager' }))}
                    className="text-xs text-blue-400 hover:underline"
                  >
                    Manage / Delete
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-x-2 gap-y-5">
                  {deviceState.installedApps.map((app) => (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => openAppById(app.id)}
                      className="flex flex-col items-center gap-1.5"
                    >
                      <div
                        className="flex h-12 w-12 items-center justify-center rounded-2xl"
                        style={{ backgroundColor: app.accentColor }}
                      >
                        {renderAppIcon(app.iconKey, 21)}
                      </div>
                      <span className="w-full truncate text-center text-[11px] text-slate-200">
                        {app.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* WHATSAPP LIST */}
            {deviceState.currentScreen === 'whatsapp' && (
              <div className="flex min-h-full flex-col bg-white text-slate-900">
                <div className="bg-emerald-700 px-4 pt-3 pb-3 text-white">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-base font-semibold">WhatsApp</span>
                    <span className="text-[11px] opacity-85 tabular-nums">
                      {deviceState.contacts.length} chats
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-center gap-2 rounded-lg bg-emerald-800/70 px-2.5 py-1.5">
                    <Search size={14} className="text-emerald-200" />
                    <input
                      type="text"
                      value={waSearch}
                      onChange={(e) => setWaSearch(e.target.value)}
                      placeholder="Search contacts..."
                      className="w-full bg-transparent text-xs text-white placeholder:text-emerald-200/80 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="divide-y divide-slate-100">
                  {filteredContacts.map((contact) => {
                    const lastMsg = contact.messages[contact.messages.length - 1];
                    return (
                      <button
                        key={contact.id}
                        type="button"
                        onClick={() =>
                          setDeviceState((p) => ({
                            ...p,
                            currentScreen: 'whatsapp_chat',
                            activeChatContactId: contact.id,
                          }))
                        }
                        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 transition-colors"
                      >
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white"
                          style={{ backgroundColor: contact.avatarColor }}
                        >
                          {contact.name[0]}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-slate-900 truncate">
                              {contact.name}
                            </span>
                            <span className="text-[10px] text-slate-400 tabular-nums">
                              {lastMsg?.timestamp || contact.lastSeen}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-slate-500">
                            {typingContactId === contact.id ? (
                              <span className="font-medium text-emerald-700">typing...</span>
                            ) : lastMsg?.type === 'voice' ? (
                              `Voice note (${lastMsg.voiceDurationSec ?? 5}s): ${lastMsg.text}`
                            ) : (
                              lastMsg?.text || 'No messages yet'
                            )}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* WHATSAPP CHAT */}
            {deviceState.currentScreen === 'whatsapp_chat' && activeContact && (
              <div className="flex h-full flex-col bg-[#EFEAE2] text-slate-900">
                <div className="flex items-center gap-2.5 bg-emerald-700 px-3 py-2.5 text-white shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setDeviceState((p) => ({
                        ...p,
                        currentScreen: 'whatsapp',
                        activeChatContactId: null,
                      }))
                    }
                    className="rounded-lg p-1 hover:bg-emerald-600"
                  >
                    <ArrowLeft size={17} />
                  </button>
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold text-white"
                    style={{ backgroundColor: activeContact.avatarColor }}
                  >
                    {activeContact.name[0]}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold leading-tight truncate">
                      {activeContact.name}
                    </div>
                    <div className="text-[10px] text-emerald-100 truncate">
                      {typingContactId === activeContact.id
                        ? 'typing...'
                        : activeContact.statusText}
                    </div>
                  </div>
                </div>

                <div className="flex-1 space-y-2.5 overflow-y-auto p-3 thin-scrollbar">
                  {activeContact.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex ${msg.sender === 'me' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-xl px-3 py-2 text-xs shadow-xs ${
                          msg.sender === 'me'
                            ? 'bg-[#D9FDD3] text-slate-900'
                            : 'bg-white text-slate-900'
                        }`}
                      >
                        {msg.type === 'voice' ? (
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => playVoiceNote(msg)}
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white"
                                title="Play voice note"
                              >
                                {playingVoiceId === msg.id ? (
                                  <Square size={11} />
                                ) : (
                                  <Play size={12} className="ml-0.5" />
                                )}
                              </button>
                              <div className="flex items-center gap-0.5">
                                {[8, 14, 10, 18, 12, 16, 9, 15, 11, 13, 7, 12].map((h, i) => (
                                  <span
                                    key={i}
                                    className={`w-1 rounded-full ${
                                      playingVoiceId === msg.id ? 'bg-emerald-600' : 'bg-slate-400'
                                    }`}
                                    style={{ height: `${h}px` }}
                                  />
                                ))}
                              </div>
                              <span className="ml-1 font-mono text-[10px] text-slate-600 tabular-nums">
                                0:0{msg.voiceDurationSec ?? 5}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 italic">“{msg.text}”</p>
                          </div>
                        ) : (
                          <p className="leading-relaxed">{msg.text}</p>
                        )}
                        <div className="mt-1 text-right text-[9px] text-slate-500 tabular-nums">
                          {msg.timestamp} {msg.sender === 'me' ? '✓✓' : ''}
                        </div>
                      </div>
                    </div>
                  ))}
                  {typingContactId === activeContact.id && (
                    <div className="flex justify-start">
                      <div className="rounded-xl bg-white px-3 py-2 text-xs text-slate-500 shadow-xs">
                        typing...
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                <div className="flex items-center gap-2 bg-[#F0F2F5] px-2.5 py-2 shrink-0">
                  <input
                    type="text"
                    value={waDraft}
                    onChange={(e) => setWaDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleManualSendWhatsApp();
                    }}
                    placeholder="Type a message"
                    className="flex-1 rounded-full bg-white px-3.5 py-2 text-xs text-slate-900 border border-slate-200 focus:outline-none"
                  />
                  {waDraft.trim() ? (
                    <button
                      type="button"
                      onClick={handleManualSendWhatsApp}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 text-white"
                    >
                      <Send size={15} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const voiceText = `Assalam o Alaikum ${activeContact.name}, quick voice update.`;
                        const now = new Date().toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        });
                        setDeviceState((prev) => ({
                          ...prev,
                          contacts: prev.contacts.map((c) =>
                            c.id === activeContact.id
                              ? {
                                  ...c,
                                  messages: [
                                    ...c.messages,
                                    {
                                      id: `m_${Date.now()}`,
                                      sender: 'me',
                                      type: 'voice',
                                      text: voiceText,
                                      voiceDurationSec: 4,
                                      timestamp: now,
                                      status: 'delivered',
                                    },
                                  ],
                                }
                              : c
                          ),
                        }));
                        onWhatsAppMessageSent(activeContact.id, activeContact.name, voiceText, true);
                      }}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 text-white"
                      title="Send quick voice note"
                    >
                      <Mic size={15} />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* SETTINGS */}
            {deviceState.currentScreen === 'settings' && (
              <div className="min-h-full bg-slate-50 p-4 text-slate-900 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-display text-lg font-semibold">Settings</h4>
                  <span className="text-[11px] text-slate-500">Virtual OS</span>
                </div>

                <div className="divide-y divide-slate-200 rounded-2xl bg-white border border-slate-200">
                  {[
                    { key: 'wifi', label: 'Wi-Fi', value: deviceState.settings.wifi },
                    { key: 'bluetooth', label: 'Bluetooth', value: deviceState.settings.bluetooth },
                    { key: 'mobileData', label: 'Mobile Data', value: deviceState.settings.mobileData },
                    { key: 'dnd', label: 'Do Not Disturb', value: deviceState.settings.dnd },
                    { key: 'flashlight', label: 'Flashlight', value: deviceState.settings.flashlight },
                    {
                      key: 'airplaneMode',
                      label: 'Airplane Mode',
                      value: deviceState.settings.airplaneMode,
                    },
                  ].map((item) => (
                    <div key={item.key} className="flex items-center justify-between px-3.5 py-2.5">
                      <span className="text-xs font-medium text-slate-800">{item.label}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setDeviceState((p) => ({
                            ...p,
                            settings: {
                              ...p.settings,
                              [item.key]: !p.settings[item.key as keyof typeof p.settings],
                            },
                          }))
                        }
                        className={`h-5 w-9 rounded-full p-0.5 transition-colors ${
                          item.value ? 'bg-blue-600' : 'bg-slate-300'
                        }`}
                      >
                        <div
                          className={`h-4 w-4 rounded-full bg-white transition-transform ${
                            item.value ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl bg-white p-3.5 border border-slate-200 space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-xs font-medium mb-1">
                      <span className="flex items-center gap-1.5">
                        <Sun size={13} /> Brightness
                      </span>
                      <span className="tabular-nums text-slate-500">
                        {deviceState.settings.brightness}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={100}
                      value={deviceState.settings.brightness}
                      onChange={(e) =>
                        setDeviceState((p) => ({
                          ...p,
                          settings: { ...p.settings, brightness: Number(e.target.value) },
                        }))
                      }
                      className="w-full accent-blue-600"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-xs font-medium mb-1">
                      <span className="flex items-center gap-1.5">
                        <Volume2 size={13} /> Media Volume
                      </span>
                      <span className="tabular-nums text-slate-500">
                        {deviceState.settings.volume}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={deviceState.settings.volume}
                      onChange={(e) =>
                        setDeviceState((p) => ({
                          ...p,
                          settings: { ...p.settings, volume: Number(e.target.value) },
                        }))
                      }
                      className="w-full accent-blue-600"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setDeviceState((p) => ({ ...p, currentScreen: 'app_manager' }))}
                  className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-medium text-white hover:bg-slate-800"
                >
                  Open App Manager ({deviceState.installedApps.length} apps)
                </button>
              </div>
            )}

            {/* APP MANAGER */}
            {deviceState.currentScreen === 'app_manager' && (
              <div className="min-h-full bg-slate-50 p-4 text-slate-900">
                <div className="mb-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDeviceState((p) => ({ ...p, currentScreen: 'settings' }))}
                    className="rounded-lg p-1 hover:bg-slate-200"
                  >
                    <ArrowLeft size={16} />
                  </button>
                  <h4 className="font-display text-base font-semibold">App Manager</h4>
                </div>
                <div className="divide-y divide-slate-200 rounded-2xl bg-white border border-slate-200">
                  {deviceState.installedApps.map((app) => (
                    <div key={app.id} className="flex items-center justify-between px-3 py-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                          style={{ backgroundColor: app.accentColor }}
                        >
                          {renderAppIcon(app.iconKey, 15)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{app.name}</div>
                          <div className="text-[10px] text-slate-500 font-mono truncate">
                            {app.packageName} · {app.sizeMb} MB
                          </div>
                        </div>
                      </div>
                      {!app.systemApp ? (
                        <button
                          type="button"
                          onClick={() => onUninstallApp(app.packageName, app.name)}
                          className="ml-2 flex items-center gap-1 rounded-lg bg-red-50 px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-100 shrink-0"
                        >
                          <Trash2 size={12} />
                          Delete
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-400 shrink-0">System</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* PLAY STORE */}
            {deviceState.currentScreen === 'play_store' && (
              <div className="min-h-full bg-white p-4 text-slate-900">
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="font-display text-base font-semibold">Google Play</h4>
                  <span className="text-[11px] text-slate-500">App Catalog</span>
                </div>
                {deviceState.playStoreQuery && (
                  <div className="mb-3 rounded-lg bg-slate-100 px-3 py-1.5 text-xs text-slate-700">
                    Results for “{deviceState.playStoreQuery}”
                  </div>
                )}
                <div className="space-y-2.5">
                  {[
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
                      id: 'youtube',
                      name: 'YouTube',
                      packageName: 'com.google.android.youtube',
                      category: 'Video',
                      sizeMb: 168,
                      version: '20.04.35',
                      accentColor: '#DC2626',
                      iconKey: 'youtube',
                    },
                  ].map((item) => {
                    const isInstalled = deviceState.installedApps.some(
                      (a) => a.packageName === item.packageName
                    );
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between rounded-xl border border-slate-200 p-2.5"
                      >
                        <div className="flex items-center gap-2.5">
                          <div
                            className="flex h-9 w-9 items-center justify-center rounded-xl"
                            style={{ backgroundColor: item.accentColor }}
                          >
                            {renderAppIcon(item.iconKey, 16)}
                          </div>
                          <div>
                            <div className="text-xs font-semibold">{item.name}</div>
                            <div className="text-[10px] text-slate-500">
                              {item.category} · {item.sizeMb} MB
                            </div>
                          </div>
                        </div>
                        {isInstalled ? (
                          <button
                            type="button"
                            onClick={() => openAppById(item.id)}
                            className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700"
                          >
                            Open
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onInstallApp(item)}
                            className="flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-700"
                          >
                            <Download size={12} />
                            Install
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* PHONE */}
            {deviceState.currentScreen === 'phone' && (
              <div className="flex min-h-full flex-col justify-between bg-slate-900 p-5 text-white">
                <div className="mt-8 text-center">
                  <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-blue-600 text-2xl font-semibold">
                    {(deviceState.lastDialedName || 'P')[0]}
                  </div>
                  <div className="font-display text-xl font-semibold">
                    {deviceState.lastDialedName || 'Phone Dialer'}
                  </div>
                  <div className="mt-1 font-mono text-xs text-slate-400">
                    {deviceState.lastDialedNumber || 'Ready to dial'}
                  </div>
                  {deviceState.callActive && (
                    <div className="mt-3 text-xs text-emerald-400">Calling via SIM 1...</div>
                  )}
                </div>

                {deviceState.callActive ? (
                  <button
                    type="button"
                    onClick={() =>
                      setDeviceState((p) => ({ ...p, callActive: false, currentScreen: 'home' }))
                    }
                    className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-full bg-red-600 text-white"
                  >
                    <PhoneOff size={22} />
                  </button>
                ) : (
                  <div className="space-y-2">
                    {deviceState.contacts.slice(0, 3).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          setDeviceState((p) => ({
                            ...p,
                            lastDialedName: c.name,
                            lastDialedNumber: c.phone,
                            callActive: true,
                          }))
                        }
                        className="flex w-full items-center justify-between rounded-xl bg-white/10 px-3.5 py-2.5 text-left hover:bg-white/15"
                      >
                        <div>
                          <div className="text-xs font-medium">{c.name}</div>
                          <div className="font-mono text-[10px] text-slate-400">{c.phone}</div>
                        </div>
                        <Phone size={14} className="text-emerald-400" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* CHROME */}
            {deviceState.currentScreen === 'chrome' && (
              <div className="flex min-h-full flex-col bg-white text-slate-900">
                <div className="border-b border-slate-200 bg-slate-100 p-2.5">
                  <div className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 border border-slate-200">
                    <Globe size={13} className="text-slate-400 shrink-0" />
                    <span className="truncate font-mono text-[11px] text-slate-700">
                      {deviceState.browserUrl}
                    </span>
                  </div>
                </div>
                <div className="p-4">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                    <div className="text-xs font-semibold text-slate-900">
                      Active Mobile Browser Session
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-blue-600 break-all">
                      {deviceState.browserUrl}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* CLOCK */}
            {deviceState.currentScreen === 'clock' && (
              <div className="min-h-full bg-slate-900 p-4 text-white space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-display text-base font-semibold">Alarms</h4>
                  <Plus size={16} className="text-blue-400" />
                </div>
                {deviceState.alarms.map((alarm) => (
                  <div
                    key={alarm.id}
                    className="flex items-center justify-between rounded-2xl bg-white/5 border border-white/10 p-3.5"
                  >
                    <div>
                      <div className="font-display text-xl font-semibold tabular-nums">
                        {alarm.time}
                      </div>
                      <div className="text-xs text-slate-400">{alarm.label}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDeviceState((p) => ({
                          ...p,
                          alarms: p.alarms.map((a) =>
                            a.id === alarm.id ? { ...a, enabled: !a.enabled } : a
                          ),
                        }))
                      }
                      className={`h-5 w-9 rounded-full p-0.5 transition-colors ${
                        alarm.enabled ? 'bg-blue-600' : 'bg-slate-600'
                      }`}
                    >
                      <div
                        className={`h-4 w-4 rounded-full bg-white transition-transform ${
                          alarm.enabled ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* CAMERA */}
            {deviceState.currentScreen === 'camera' && (
              <div className="flex min-h-full flex-col items-center justify-between bg-black p-6 text-white">
                <div className="text-xs font-mono text-slate-400">PHOTO · 12MP · HDR</div>
                <div className="h-44 w-44 rounded-2xl border border-white/20 flex items-center justify-center text-xs text-slate-400">
                  Camera Viewfinder
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDeviceState((p) => ({ ...p, lastToast: 'Photo captured to DCIM/Camera' }))
                  }
                  className="h-14 w-14 rounded-full border-4 border-white bg-white/20 active:scale-95 transition-transform"
                />
              </div>
            )}

            {showAccessibilityOverlay && (
              <div className="pointer-events-none absolute inset-0 z-20">
                {uiTree.map((node) => (
                  <div
                    key={node.nodeId}
                    className="absolute border border-blue-500/80 bg-blue-500/10"
                    style={{
                      left: `${node.bounds.x}%`,
                      top: `${node.bounds.y}%`,
                      width: `${node.bounds.w}%`,
                      height: `${node.bounds.h}%`,
                    }}
                  >
                    <span className="inline-block bg-blue-600 px-1 font-mono text-[8px] text-white">
                      {node.nodeId}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {activeTapTarget && (
              <div
                className="pointer-events-none absolute z-40 -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${activeTapTarget.x}%`, top: `${activeTapTarget.y}%` }}
              >
                <div className="h-9 w-9 rounded-full border-2 border-blue-500 bg-blue-500/30 animate-ping" />
              </div>
            )}

            {deviceState.lastToast && (
              <div className="pointer-events-none absolute inset-x-4 bottom-3 z-30 rounded-xl bg-slate-900/95 px-3 py-2 text-center text-[11px] font-medium text-white shadow-lg border border-white/10">
                {deviceState.lastToast}
              </div>
            )}
          </div>

          <div className="flex h-11 shrink-0 items-center justify-around bg-slate-950 text-slate-400 border-t border-slate-900">
            <button
              type="button"
              onClick={() =>
                setDeviceState((p) => ({
                  ...p,
                  currentScreen:
                    p.currentScreen === 'whatsapp_chat'
                      ? 'whatsapp'
                      : p.currentScreen === 'app_manager'
                        ? 'settings'
                        : 'home',
                }))
              }
              className="flex h-9 w-12 items-center justify-center rounded-lg hover:bg-white/10 hover:text-white"
              title="Back"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              onClick={() =>
                setDeviceState((p) => ({
                  ...p,
                  currentScreen: 'home',
                  activeChatContactId: null,
                }))
              }
              className="flex h-9 w-12 items-center justify-center rounded-lg hover:bg-white/10 hover:text-white"
              title="Home"
            >
              <Circle size={14} />
            </button>
            <button
              type="button"
              onClick={() => setDeviceState((p) => ({ ...p, currentScreen: 'app_drawer' }))}
              className="flex h-9 w-12 items-center justify-center rounded-lg hover:bg-white/10 hover:text-white"
              title="All Apps"
            >
              <SquareNav size={13} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
