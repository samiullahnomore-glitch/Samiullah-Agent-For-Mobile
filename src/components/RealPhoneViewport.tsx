import React, { useRef } from 'react';
import {
  ChevronLeft,
  Circle,
  Download,
  RefreshCw,
  Smartphone,
  Square,
  Unplug,
  Usb,
  Wifi,
} from 'lucide-react';
import type { RealDeviceInfo, RealUiNode } from '../types/agent';
import { WIRELESS_BRIDGE_SCRIPT } from '../services/realPhoneBridge';

interface RealPhoneViewportProps {
  deviceInfo: RealDeviceInfo | null;
  screenshotUrl: string | null;
  uiNodes: RealUiNode[];
  showUiOverlay: boolean;
  isBusy: boolean;
  connectionStatus: string | null;
  activeAgentBanner: string | null;
  onConnectWebUsb: () => void;
  onConnectWireless: () => void;
  onDisconnect: () => void;
  onRefreshScreen: () => void;
  onManualTap: (x: number, y: number) => void;
  onKeyEvent: (keycode: number) => void;
}

export const RealPhoneViewport: React.FC<RealPhoneViewportProps> = ({
  deviceInfo,
  screenshotUrl,
  uiNodes,
  showUiOverlay,
  isBusy,
  connectionStatus,
  activeAgentBanner,
  onConnectWebUsb,
  onConnectWireless,
  onDisconnect,
  onRefreshScreen,
  onManualTap,
  onKeyEvent,
}) => {
  const imgRef = useRef<HTMLImageElement | null>(null);

  const handleImageClick = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!deviceInfo || !imgRef.current || isBusy) return;
    const rect = imgRef.current.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    const x = Math.round(relX * deviceInfo.screenWidth);
    const y = Math.round(relY * deviceInfo.screenHeight);
    onManualTap(x, y);
  };

  const downloadBridgeScript = () => {
    const blob = new Blob([WIRELESS_BRIDGE_SCRIPT], { type: 'text/javascript' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mobilis-adb-bridge.mjs';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (!deviceInfo) {
    return (
      <div className="mx-auto w-full max-w-[380px] rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
            <Smartphone size={22} />
          </div>
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Connect Your Real Android Phone
            </h3>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              No fake simulator. Connect your physical Android phone via USB cable or Wireless ADB
              so Gemini sees and controls your actual screen.
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onConnectWebUsb}
            disabled={isBusy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            <Usb size={16} />
            Connect Real Phone (USB Cable)
          </button>

          <button
            type="button"
            onClick={onConnectWireless}
            disabled={isBusy}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 transition-colors"
          >
            <Wifi size={15} />
            Connect via Wireless ADB Bridge
          </button>
        </div>

        {connectionStatus && (
          <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
            {connectionStatus}
          </div>
        )}

        <div className="border-t border-slate-100 pt-4 space-y-2 text-xs text-slate-600">
          <div className="font-semibold text-slate-800">Phone Setup (30 seconds):</div>
          <ol className="list-decimal pl-4 space-y-1 leading-relaxed">
            <li>Open Settings → About Phone → tap Build Number 7 times.</li>
            <li>Open Developer Options → turn ON <strong>USB Debugging</strong>.</li>
            <li>Plug USB cable into laptop & click Connect above, then tap <strong>Allow</strong> on phone.</li>
          </ol>
          <button
            type="button"
            onClick={downloadBridgeScript}
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline"
          >
            <Download size={13} />
            Download Wireless Bridge Script (mobilis-adb-bridge.mjs)
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-[340px] sm:w-[360px] space-y-3">
      {/* Device Header Strip */}
      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 truncate">{deviceInfo.model}</div>
          <div className="font-mono text-[10px] text-slate-500 truncate tabular-nums">
            Android {deviceInfo.androidVersion} · {deviceInfo.screenWidth}x{deviceInfo.screenHeight}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onRefreshScreen}
            disabled={isBusy}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            title="Refresh real phone screen"
          >
            <RefreshCw size={14} className={isBusy ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={onDisconnect}
            className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100"
            title="Disconnect device"
          >
            <Unplug size={14} />
          </button>
        </div>
      </div>

      {/* Live Physical Device Mirror Frame */}
      <div className="relative rounded-[36px] bg-slate-950 p-2.5 shadow-xl ring-1 ring-slate-800">
        {activeAgentBanner && (
          <div className="mb-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-medium text-white flex items-center justify-between">
            <span className="truncate">{activeAgentBanner}</span>
            <span className="font-mono text-[10px] opacity-85 ml-2 shrink-0">LIVE ADB</span>
          </div>
        )}

        <div className="relative overflow-hidden rounded-[26px] bg-black">
          {screenshotUrl ? (
            <div className="relative">
              <img
                ref={imgRef}
                src={screenshotUrl}
                alt={`Live screen of ${deviceInfo.model}`}
                onClick={handleImageClick}
                className="block w-full h-auto cursor-crosshair select-none"
              />

              {showUiOverlay && (
                <div className="pointer-events-none absolute inset-0">
                  {uiNodes.map((node) => {
                    const left = (node.bounds.x1 / deviceInfo.screenWidth) * 100;
                    const top = (node.bounds.y1 / deviceInfo.screenHeight) * 100;
                    const width =
                      ((node.bounds.x2 - node.bounds.x1) / deviceInfo.screenWidth) * 100;
                    const height =
                      ((node.bounds.y2 - node.bounds.y1) / deviceInfo.screenHeight) * 100;
                    return (
                      <div
                        key={node.index}
                        className="absolute border border-blue-500/80 bg-blue-500/10"
                        style={{
                          left: `${left}%`,
                          top: `${top}%`,
                          width: `${width}%`,
                          height: `${height}%`,
                        }}
                      >
                        <span className="inline-block bg-blue-600 px-1 font-mono text-[8px] text-white">
                          {node.index}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="flex h-[560px] items-center justify-center text-xs text-slate-400">
              Capturing live screen from {deviceInfo.model}...
            </div>
          )}
        </div>

        {/* Real Hardware Navigation Keys */}
        <div className="mt-2 flex h-10 items-center justify-around text-slate-400">
          <button
            type="button"
            onClick={() => onKeyEvent(4)}
            disabled={isBusy}
            className="flex h-8 w-12 items-center justify-center rounded-lg hover:bg-white/10 hover:text-white"
            title="Android Back (KEYCODE_BACK)"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            onClick={() => onKeyEvent(3)}
            disabled={isBusy}
            className="flex h-8 w-12 items-center justify-center rounded-lg hover:bg-white/10 hover:text-white"
            title="Android Home (KEYCODE_HOME)"
          >
            <Circle size={14} />
          </button>
          <button
            type="button"
            onClick={() => onKeyEvent(187)}
            disabled={isBusy}
            className="flex h-8 w-12 items-center justify-center rounded-lg hover:bg-white/10 hover:text-white"
            title="Android Recents (KEYCODE_APP_SWITCH)"
          >
            <Square size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};
