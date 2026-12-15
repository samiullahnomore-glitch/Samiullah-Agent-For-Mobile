import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, Smartphone, Terminal, Usb, Wifi } from 'lucide-react';
import type { AdbStatusResponse } from '../types/agent';
import { WIRELESS_BRIDGE_SCRIPT } from '../services/realPhoneBridge';

interface DeviceBridgePanelProps {
  onConnectWebUsb: () => void;
  onConnectWireless: () => void;
}

export const DeviceBridgePanel: React.FC<DeviceBridgePanelProps> = ({
  onConnectWebUsb,
  onConnectWireless,
}) => {
  const [adbStatus, setAdbStatus] = useState<AdbStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const checkAdb = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/adb/status');
      const data = (await res.json()) as AdbStatusResponse;
      setAdbStatus(data);
    } catch {
      setAdbStatus({
        adbAvailable: false,
        devices: [],
        message: 'Use direct USB WebUSB connection or local Wireless ADB bridge.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkAdb();
  }, []);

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

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Real Android Phone Connection Bridge
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Connect directly from your browser via USB Cable (WebUSB) or run the local Wireless
            ADB bridge on your laptop to control your real phone over Wi-Fi.
          </p>
        </div>
        <button
          type="button"
          onClick={checkAdb}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors shrink-0"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          Refresh Status
        </button>
      </div>

      {/* Direct Connection Cards */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-blue-600">
              <Usb size={18} />
              <span className="text-xs font-semibold">Recommended · Zero Setup</span>
            </div>
            <h3 className="font-display text-lg font-semibold text-slate-900">
              01. Direct Browser USB Control (WebUSB)
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Chrome communicates directly with your Android phone over USB using the ADB protocol.
              No terminal commands or APK installation required.
            </p>
          </div>
          <button
            type="button"
            onClick={onConnectWebUsb}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
          >
            <Usb size={16} />
            Connect Phone via USB Cable
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-slate-700">
              <Wifi size={18} />
              <span className="text-xs font-semibold">No USB Cable After Pairing</span>
            </div>
            <h3 className="font-display text-lg font-semibold text-slate-900">
              02. Wireless Wi-Fi ADB Bridge
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Run our lightweight local relay script on your PC/Mac so this web app can control
              your Android device over Wi-Fi.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={downloadBridgeScript}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              <Download size={14} />
              Download mobilis-adb-bridge.mjs
            </button>
            <button
              type="button"
              onClick={onConnectWireless}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Wifi size={14} />
              Connect ws://127.0.0.1:8765
            </button>
          </div>
        </div>
      </div>

      {/* Wireless Setup Commands */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
        <div className="flex items-center gap-2 text-slate-900">
          <Terminal size={18} className="text-blue-600" />
          <h3 className="font-display text-base font-semibold">
            Wireless ADB Setup Commands (Run on Your Laptop)
          </h3>
        </div>
        <p className="text-sm text-slate-600">
          {adbStatus?.message ||
            'Pair your phone wirelessly once, then run the bridge script to control your phone from Mobilis.'}
        </p>
        <pre className="rounded-lg bg-slate-950 p-4 font-mono text-xs text-slate-200 overflow-x-auto leading-relaxed">
{`# 1. Pair phone over Wi-Fi (or plug USB once and run tcpip)
adb tcpip 5555
adb connect <YOUR_PHONE_IP>:5555

# 2. Start the local bridge script
npm install ws
node mobilis-adb-bridge.mjs`}
        </pre>

        {adbStatus?.devices && adbStatus.devices.length > 0 && (
          <div className="pt-2 space-y-2">
            {adbStatus.devices.map((dev) => (
              <div
                key={dev.serial}
                className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
              >
                <Smartphone size={16} className="text-blue-600" />
                <span className="font-semibold text-slate-900">{dev.model || 'Android Device'}</span>
                <span className="font-mono text-slate-500">
                  {dev.serial} · {dev.state}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
