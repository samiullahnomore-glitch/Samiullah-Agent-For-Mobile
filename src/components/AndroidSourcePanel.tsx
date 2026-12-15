import React, { useState } from 'react';
import { Check, Copy, Download, FileCode2, Info } from 'lucide-react';
import { ANDROID_AGENT_FILES, downloadAndroidAgentZip } from '../utils/kotlinProjectExporter';

export const AndroidSourcePanel: React.FC = () => {
  const [selectedPath, setSelectedPath] = useState(
    ANDROID_AGENT_FILES.find((f) => f.path.endsWith('MainActivity.kt'))?.path ??
      ANDROID_AGENT_FILES[0].path
  );
  const [copied, setCopied] = useState(false);

  const activeFile =
    ANDROID_AGENT_FILES.find((f) => f.path === selectedPath) ?? ANDROID_AGENT_FILES[0];

  const handleCopy = async () => {
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Android Gradle Project & APK Builder
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Complete Android Studio Gradle project with AccessibilityService, custom Mobilis logo,
            and a GitHub Actions workflow that compiles a signed Release APK automatically.
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadAndroidAgentZip()}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Download size={16} />
          Download Gradle Project (.zip)
        </button>
      </div>

      {/* Honest explanation regarding binary APK */}
      <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-xs text-blue-950 leading-relaxed">
        <Info size={18} className="mt-0.5 shrink-0 text-blue-600" />
        <div className="space-y-1">
          <div className="font-semibold">How to get the installable .apk file (2 options):</div>
          <p>
            This web runtime does not include the Android SDK/Java compiler, so it exports the
            complete buildable Gradle project instead of a pre-compiled binary.
          </p>
          <ul className="list-disc pl-4 space-y-0.5">
            <li>
              <strong>Without Android Studio (GitHub Actions):</strong> Push to GitHub with your
              GEMINI_API_KEY secret — the included{' '}
              <code className="font-mono">.github/workflows/build-apk.yml</code> compiles and
              uploads a signed <code className="font-mono">app-release.apk</code> in ~90 seconds.
            </li>
            <li>
              <strong>Instant Real-Phone Control (No APK needed):</strong> Open{' '}
              <strong>Control Studio</strong> and click <strong>Connect Real Phone (USB Cable)</strong>{' '}
              to control your physical phone directly from Chrome right now.
            </li>
          </ul>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* File List */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-3 text-xs font-semibold text-slate-500">
            Project Files ({ANDROID_AGENT_FILES.length})
          </div>
          <div className="max-h-[540px] divide-y divide-slate-100 overflow-y-auto thin-scrollbar">
            {ANDROID_AGENT_FILES.map((file) => {
              const isSelected = file.path === activeFile.path;
              const fileName = file.path.split('/').pop() || file.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors ${
                    isSelected ? 'bg-blue-50 text-blue-900' : 'hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <FileCode2
                    size={16}
                    className={`mt-0.5 shrink-0 ${isSelected ? 'text-blue-600' : 'text-slate-400'}`}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{fileName}</div>
                    <div className="font-mono text-[11px] text-slate-500 truncate">{file.path}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Code Viewer */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-slate-950 text-slate-100 overflow-hidden flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
            <span className="font-mono text-xs text-slate-300 truncate">{activeFile.path}</span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors shrink-0"
            >
              {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="max-h-[540px] overflow-auto p-4 font-mono text-xs leading-relaxed text-slate-200 thin-scrollbar">
            <code>{activeFile.content}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
