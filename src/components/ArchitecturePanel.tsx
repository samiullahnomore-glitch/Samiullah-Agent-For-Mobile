import React from 'react';
import { ExternalLink, Layers, ShieldCheck, Zap } from 'lucide-react';

const INDUSTRY_REPOS = [
  {
    name: 'AppAgent (TencentQQGYLab)',
    focus: 'Multimodal UI Grounding & Set-of-Mark',
    pattern:
      'Annotates interactive screen elements with deterministic node IDs so the LLM taps exact UI bounds instead of guessing raw pixel coordinates.',
    url: 'https://github.com/TencentQQGYLab/AppAgent',
  },
  {
    name: 'MobileRun / DroidRun',
    focus: 'ADB + Accessibility Hybrid Action Layer',
    pattern:
      'Exposes fast primitives (tap, swipe, input text, launch package, uninstall) over a unified phone-layer API for multi-step agent loops.',
    url: 'https://github.com/droidrun/mobilerun',
  },
  {
    name: 'Andee & Pinky',
    focus: 'On-Device Accessibility + Safety Gate',
    pattern:
      'Runs rootless via Android AccessibilityService with human-in-the-loop confirmation before irreversible actions like deleting apps or sending messages.',
    url: 'https://github.com/DIYgod/pinky',
  },
];

export const ArchitecturePanel: React.FC = () => {
  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="border-b border-slate-200 pb-5">
        <h2 className="font-display text-2xl font-semibold text-slate-900">
          Mobile Automation Architecture & Research Blueprint
        </h2>
        <p className="mt-1 text-sm text-slate-600 max-w-3xl">
          Mobilis adapts proven open-source smartphone agent architectures into a low-latency
          Observe → Reason → Act pipeline powered by Gemini function calling.
        </p>
      </div>

      {/* 3-Stage Loop */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
          <div className="flex items-center gap-2 text-blue-600">
            <Layers size={18} />
            <span className="text-xs font-semibold">01. Observe (UI Tree + State)</span>
          </div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            Accessibility Hierarchy Extraction
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Captures active screen package, clickable node IDs, edit fields, and installed packages
            without expensive full-frame OCR delays.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
          <div className="flex items-center gap-2 text-blue-600">
            <Zap size={18} />
            <span className="text-xs font-semibold">02. Reason (Fast Function Calling)</span>
          </div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            Bilingual Command Planning
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Understands Roman Urdu, Hinglish, and English commands simultaneously and emits ordered
            tool calls in a single low-latency pass.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
          <div className="flex items-center gap-2 text-blue-600">
            <ShieldCheck size={18} />
            <span className="text-xs font-semibold">03. Act (Safe Native Execution)</span>
          </div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            Confirm Gate or Instant Mode
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Dispatches native Android Accessibility actions and ADB commands, with optional
            confirmation before uninstalling apps or sending WhatsApp messages.
          </p>
        </div>
      </div>

      {/* Open-Source Repository Patterns */}
      <div className="space-y-4">
        <h3 className="font-display text-lg font-semibold text-slate-900">
          Integrated Open-Source Mobile Agent Patterns
        </h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {INDUSTRY_REPOS.map((repo) => (
            <div
              key={repo.name}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
            >
              <div>
                <div className="text-xs font-medium text-slate-500">{repo.focus}</div>
                <h4 className="mt-1 font-display text-base font-semibold text-slate-900">
                  {repo.name}
                </h4>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{repo.pattern}</p>
              </div>
              <a
                href={repo.url}
                target="_blank"
                rel="noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline"
              >
                View Repository <ExternalLink size={12} />
              </a>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
