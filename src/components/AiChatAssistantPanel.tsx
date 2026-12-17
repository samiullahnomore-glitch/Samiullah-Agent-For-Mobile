import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Headphones,
  Menu,
  MessageSquarePlus,
  Mic,
  MicOff,
  Send,
  Smartphone,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { PreferredLanguage } from '../types/userProfile';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
}

interface ChatThread {
  id: string;
  title: string;
  updatedAt: number;
  messages: ChatMessage[];
}

interface AiChatAssistantPanelProps {
  uid: string;
  displayName: string;
  preferredLanguage: PreferredLanguage;
  onSwitchToAgent: () => void;
}

const STARTER_PROMPTS = [
  {
    title: 'Explain a complex topic',
    prompt: 'Explain how artificial intelligence learns from data in simple, everyday language.',
  },
  {
    title: 'Write a message or email',
    prompt: 'Write a polite, professional email requesting a project update and next steps.',
  },
  {
    title: 'Practice speaking & Q&A',
    prompt: 'Let us have a friendly conversation—ask me 3 interesting questions one by one.',
  },
  {
    title: 'Plan my productive day',
    prompt: 'Help me build a focused 6-hour daily schedule with deep work and short breaks.',
  },
];

function pickRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function renderFormattedText(text: string): React.ReactNode {
  const segments = text.split(/(```[\s\S]*?```)/g);
  return segments.map((seg, idx) => {
    if (seg.startsWith('```') && seg.endsWith('```')) {
      const inner = seg.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, '');
      return (
        <pre
          key={idx}
          className="my-2.5 overflow-x-auto rounded-xl bg-slate-900 p-3.5 font-mono text-xs text-slate-100 leading-relaxed"
        >
          <code>{inner}</code>
        </pre>
      );
    }

    const lines = seg.split('\n');
    return (
      <div key={idx} className="space-y-1.5">
        {lines.map((line, lIdx) => {
          const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
          const renderedLine = parts.map((part, pIdx) => {
            if (part.startsWith('**') && part.endsWith('**')) {
              return (
                <strong key={pIdx} className="font-semibold text-slate-950">
                  {part.slice(2, -2)}
                </strong>
              );
            }
            if (part.startsWith('`') && part.endsWith('`')) {
              return (
                <code
                  key={pIdx}
                  className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[12px] text-slate-900"
                >
                  {part.slice(1, -1)}
                </code>
              );
            }
            return <React.Fragment key={pIdx}>{part}</React.Fragment>;
          });
          return (
            <p key={lIdx} className={line.trim() === '' ? 'h-1.5' : 'leading-relaxed'}>
              {renderedLine}
            </p>
          );
        })}
      </div>
    );
  });
}

function cleanTextForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[#>*_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const AiChatAssistantPanel: React.FC<AiChatAssistantPanelProps> = ({
  uid,
  displayName,
  preferredLanguage,
  onSwitchToAgent,
}) => {
  const storageKey = `mobilis_ai_chats_${uid}`;

  const [threads, setThreads] = useState<ChatThread[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatThread[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [
      {
        id: `chat_${Date.now()}`,
        title: 'New Chat',
        updatedAt: Date.now(),
        messages: [],
      },
    ];
  });

  const [activeThreadId, setActiveThreadId] = useState<string>(() => threads[0]?.id || '');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Voice Assistant / Live Audio state
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [dictating, setDictating] = useState(false);
  const [voiceCallOpen, setVoiceCallOpen] = useState(false);
  const [voicePhase, setVoicePhase] = useState<
    'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking'
  >('idle');
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceLastReply, setVoiceLastReply] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceQuickText, setVoiceQuickText] = useState('');
  const [micLevel, setMicLevel] = useState(0);

  const abortControllerRef = useRef<AbortController | null>(null);
  const voiceCallOpenRef = useRef(false);
  const scrollBottomRef = useRef<HTMLDivElement | null>(null);

  // Persistent Audio / Mic refs
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const dictationRecorderRef = useRef<MediaRecorder | null>(null);
  const dictationStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const vadTimerRef = useRef<number | null>(null);
  const cancelTurnRecordingRef = useRef(false);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || threads[0],
    [threads, activeThreadId]
  );
  const activeThreadRef = useRef(activeThread);
  useEffect(() => {
    activeThreadRef.current = activeThread;
  }, [activeThread]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(threads.slice(0, 25)));
    } catch {
      // ignore storage quota errors
    }
  }, [threads, storageKey]);

  useEffect(() => {
    scrollBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages.length, isStreaming]);

  const clearVadMonitor = () => {
    if (vadTimerRef.current !== null) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    setMicLevel(0);
  };

  const stopSpeaking = () => {
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;

    if (audioElRef.current) {
      audioElRef.current.onended = null;
      audioElRef.current.onerror = null;
      audioElRef.current.pause();
      audioElRef.current.removeAttribute('src');
    }
    if (audioObjectUrlRef.current) {
      URL.revokeObjectURL(audioObjectUrlRef.current);
      audioObjectUrlRef.current = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    utteranceRef.current = null;
    setSpeakingMessageId(null);
  };

  const releaseMicrophone = () => {
    clearVadMonitor();
    cancelTurnRecordingRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }

    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => undefined);
      audioContextRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      voiceCallOpenRef.current = false;
      abortControllerRef.current?.abort();
      releaseMicrophone();
      if (dictationRecorderRef.current && dictationRecorderRef.current.state !== 'inactive') {
        try {
          dictationRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      dictationStreamRef.current?.getTracks().forEach((t) => t.stop());
      stopSpeaking();
    };
  }, []);

  const fallbackBrowserSpeak = (cleaned: string, messageId?: string, onFinished?: () => void) => {
    if (!('speechSynthesis' in window)) {
      onFinished?.();
      return;
    }
    window.speechSynthesis.cancel();
    window.speechSynthesis.resume();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.rate = 1.02;
    utterance.pitch = 1.0;
    utterance.lang = 'en-US';
    utteranceRef.current = utterance;

    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      setSpeakingMessageId(null);
      utteranceRef.current = null;
      onFinished?.();
    };

    if (messageId) setSpeakingMessageId(messageId);
    utterance.onend = done;
    utterance.onerror = done;
    window.speechSynthesis.speak(utterance);

    // Chrome safety timer in case speechSynthesis silently drops onend
    const estimatedMs = Math.max(4000, cleaned.length * 75);
    window.setTimeout(() => {
      if (!finished && !window.speechSynthesis.speaking) {
        done();
      }
    }, estimatedMs);
  };

  const speakText = async (text: string, messageId?: string, onFinished?: () => void) => {
    stopSpeaking();
    const cleaned = cleanTextForSpeech(text);
    if (!cleaned) {
      onFinished?.();
      return;
    }

    if (messageId) setSpeakingMessageId(messageId);

    const ttsAbort = new AbortController();
    ttsAbortRef.current = ttsAbort;

    try {
      const resp = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ttsAbort.signal,
        body: JSON.stringify({
          text: cleaned.slice(0, 1100),
          voice: 'Kore',
        }),
      });

      if (!resp.ok) {
        throw new Error('TTS request failed');
      }

      const data = (await resp.json()) as { audioBase64?: string; mimeType?: string };
      if (!data.audioBase64 || ttsAbort.signal.aborted) {
        if (!ttsAbort.signal.aborted) throw new Error('Empty audio payload');
        return;
      }

      const blob = base64ToBlob(data.audioBase64, data.mimeType || 'audio/wav');
      const url = URL.createObjectURL(blob);
      audioObjectUrlRef.current = url;

      const audioEl = audioElRef.current || new Audio();
      audioElRef.current = audioEl;
      audioEl.src = url;

      audioEl.onended = () => {
        setSpeakingMessageId(null);
        if (audioObjectUrlRef.current === url) {
          URL.revokeObjectURL(url);
          audioObjectUrlRef.current = null;
        }
        onFinished?.();
      };
      audioEl.onerror = () => {
        setSpeakingMessageId(null);
        if (audioObjectUrlRef.current === url) {
          URL.revokeObjectURL(url);
          audioObjectUrlRef.current = null;
        }
        fallbackBrowserSpeak(cleaned, messageId, onFinished);
      };

      await audioEl.play();
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      fallbackBrowserSpeak(cleaned, messageId, onFinished);
    }
  };

  const createNewThread = () => {
    const fresh: ChatThread = {
      id: `chat_${Date.now()}`,
      title: 'New Chat',
      updatedAt: Date.now(),
      messages: [],
    };
    setThreads((prev) => [fresh, ...prev]);
    setActiveThreadId(fresh.id);
    setSidebarOpen(false);
    setErrorMsg(null);
  };

  const deleteThread = (id: string) => {
    setThreads((prev) => {
      const remaining = prev.filter((t) => t.id !== id);
      if (remaining.length === 0) {
        const fresh: ChatThread = {
          id: `chat_${Date.now()}`,
          title: 'New Chat',
          updatedAt: Date.now(),
          messages: [],
        };
        setActiveThreadId(fresh.id);
        return [fresh];
      }
      if (activeThreadId === id) {
        setActiveThreadId(remaining[0].id);
      }
      return remaining;
    });
  };

  const sendMessage = async (rawText: string, fromVoiceCall = false) => {
    const trimmed = rawText.trim();
    const thread = activeThreadRef.current;
    if (!trimmed || isStreaming || !thread) return;

    setErrorMsg(null);
    setVoiceError(null);
    stopSpeaking();

    const targetThreadId = thread.id;
    const userMsg: ChatMessage = {
      id: `msg_u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      createdAt: Date.now(),
    };
    const assistantMsgId = `msg_a_${Date.now() + 1}`;
    const assistantPlaceholder: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      text: '',
      createdAt: Date.now() + 1,
    };

    const nextHistory = [...thread.messages, userMsg];

    setThreads((prev) =>
      prev.map((t) =>
        t.id === targetThreadId
          ? {
              ...t,
              title: t.messages.length === 0 ? trimmed.slice(0, 42) : t.title,
              updatedAt: Date.now(),
              messages: [...t.messages, userMsg, assistantPlaceholder],
            }
          : t
      )
    );

    if (!fromVoiceCall) {
      setInputText('');
    }
    setIsStreaming(true);
    if (fromVoiceCall) {
      setVoicePhase('thinking');
      setVoiceLastReply('');
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    let accumulated = '';

    try {
      const resp = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          userName: displayName,
          preferredLanguage,
          voiceMode: fromVoiceCall || autoSpeak,
        }),
      });

      if (!resp.ok) {
        const errBody = await resp.json().catch(() => ({}));
        throw new Error(errBody.error || `Request failed (${resp.status})`);
      }

      const reader = resp.body?.getReader();
      if (!reader) throw new Error('Streaming response is unavailable.');

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const evt of events) {
          const line = evt.trim();
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          const payload = JSON.parse(jsonStr) as {
            delta?: string;
            done?: boolean;
            error?: string;
          };
          if (payload.error) {
            throw new Error(payload.error);
          }
          if (payload.delta) {
            accumulated += payload.delta;
            setThreads((prev) =>
              prev.map((t) =>
                t.id === targetThreadId
                  ? {
                      ...t,
                      messages: t.messages.map((m) =>
                        m.id === assistantMsgId ? { ...m, text: accumulated } : m
                      ),
                    }
                  : t
              )
            );
          }
        }
      }

      const finalReply = accumulated.trim();
      if (!finalReply) {
        throw new Error('No response received from AI. Please try again.');
      }

      if (fromVoiceCall) {
        setVoiceLastReply(finalReply);
        setVoicePhase('speaking');
        void speakText(finalReply, assistantMsgId, () => {
          if (voiceCallOpenRef.current) {
            void startVoiceTurnRecording();
          } else {
            setVoicePhase('idle');
          }
        });
      } else if (autoSpeak) {
        void speakText(finalReply, assistantMsgId);
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return;
      }
      const message = err instanceof Error ? err.message : 'Unable to reach Mobilis AI.';
      setErrorMsg(message);
      setThreads((prev) =>
        prev.map((t) =>
          t.id === targetThreadId
            ? {
                ...t,
                messages: t.messages.filter((m) => m.id !== assistantMsgId || m.text.trim() !== ''),
              }
            : t
        )
      );
      if (fromVoiceCall) {
        setVoiceError(message);
        setVoicePhase('idle');
      }
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  const handleStopGenerating = () => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
  };

  const ensureMicAndAnalyser = async (): Promise<MediaStream> => {
    if (micStreamRef.current && micStreamRef.current.getAudioTracks().some((t) => t.readyState === 'live')) {
      return micStreamRef.current;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone recording is not supported in this browser.');
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    micStreamRef.current = stream;
    return stream;
  };

  const startVoiceTurnRecording = async () => {
    if (!voiceCallOpenRef.current) return;

    stopSpeaking();
    clearVadMonitor();
    setVoiceError(null);

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      cancelTurnRecordingRef.current = true;
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }

    try {
      const stream = await ensureMicAndAnalyser();
      if (!voiceCallOpenRef.current) return;

      const mimeType = pickRecorderMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      const chunks: Blob[] = [];
      cancelTurnRecordingRef.current = false;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunks.push(e.data);
        }
      };

      recorder.onstop = async () => {
        clearVadMonitor();
        mediaRecorderRef.current = null;

        if (cancelTurnRecordingRef.current || !voiceCallOpenRef.current) {
          return;
        }

        const recordedType = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunks, { type: recordedType });
        if (blob.size < 800) {
          setVoiceError('No audio captured. Tap the circle and speak clearly.');
          setVoicePhase('idle');
          return;
        }

        setVoicePhase('transcribing');
        try {
          const audioBase64 = await blobToBase64(blob);
          const trResp = await fetch('/api/ai/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64, mimeType: recordedType }),
          });

          const trData = (await trResp.json().catch(() => ({}))) as {
            transcript?: string;
            error?: string;
          };

          if (!trResp.ok) {
            throw new Error(trData.error || 'Could not transcribe voice.');
          }

          const transcript = (trData.transcript || '').trim();
          if (!transcript) {
            setVoiceError('I did not hear speech. Listening again...');
            if (voiceCallOpenRef.current) {
              void startVoiceTurnRecording();
            }
            return;
          }

          setVoiceTranscript(transcript);
          await sendMessage(transcript, true);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Voice processing failed.';
          setVoiceError(msg);
          setVoicePhase('idle');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setVoicePhase('listening');
      setVoiceTranscript('');

      // Live mic meter + automatic end-of-speech (VAD)
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = audioContextRef.current || new AudioCtx();
          audioContextRef.current = ctx;
          if (ctx.state === 'suspended') {
            await ctx.resume();
          }
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          source.connect(analyser);

          const dataArr = new Uint8Array(analyser.fftSize);
          let speechStartedAt: number | null = null;
          let lastVoiceAt = Date.now();
          const startedRecordingAt = Date.now();

          vadTimerRef.current = window.setInterval(() => {
            if (!mediaRecorderRef.current || mediaRecorderRef.current.state !== 'recording') {
              return;
            }
            analyser.getByteTimeDomainData(dataArr);
            let sumSquares = 0;
            for (let i = 0; i < dataArr.length; i++) {
              const norm = (dataArr[i] - 128) / 128;
              sumSquares += norm * norm;
            }
            const rms = Math.sqrt(sumSquares / dataArr.length);
            const level = Math.min(100, Math.round(rms * 420));
            setMicLevel(level);

            const now = Date.now();
            if (rms > 0.024) {
              if (!speechStartedAt) speechStartedAt = now;
              lastVoiceAt = now;
            } else if (
              speechStartedAt &&
              now - speechStartedAt > 300 &&
              now - lastVoiceAt > 1350
            ) {
              // User finished speaking
              if (mediaRecorderRef.current.state === 'recording') {
                mediaRecorderRef.current.stop();
              }
            } else if (now - startedRecordingAt > 18000 && !speechStartedAt) {
              // Timeout if silent for 18s
              if (mediaRecorderRef.current.state === 'recording') {
                cancelTurnRecordingRef.current = true;
                mediaRecorderRef.current.stop();
                setVoiceError('Waiting for your voice — tap the circle when ready to speak.');
                setVoicePhase('idle');
              }
            }
          }, 100);
        }
      } catch {
        // VAD/analyser optional; user can always tap Send Voice Now
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Microphone access failed. Please allow mic permissions in your browser.';
      setVoiceError(msg);
      setVoicePhase('idle');
    }
  };

  const finishVoiceTurnNow = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      cancelTurnRecordingRef.current = false;
      mediaRecorderRef.current.stop();
    }
  };

  const openVoiceCall = () => {
    voiceCallOpenRef.current = true;
    setVoiceCallOpen(true);
    setVoiceLastReply('');
    setVoiceTranscript('');
    setVoiceError(null);

    // Unlock audio playback directly inside user click gesture
    if (!audioElRef.current) {
      audioElRef.current = new Audio();
    }
    try {
      audioElRef.current.play().catch(() => undefined);
    } catch {
      // ignore empty src unlock error
    }

    void startVoiceTurnRecording();
  };

  const closeVoiceCall = () => {
    voiceCallOpenRef.current = false;
    setVoiceCallOpen(false);
    setVoicePhase('idle');
    setVoiceError(null);
    releaseMicrophone();
    stopSpeaking();
  };

  const startDictation = async () => {
    if (dictating) {
      if (dictationRecorderRef.current && dictationRecorderRef.current.state !== 'inactive') {
        dictationRecorderRef.current.stop();
      }
      setDictating(false);
      return;
    }

    setErrorMsg(null);
    stopSpeaking();

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMsg('Microphone recording is not supported in this browser.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      dictationStreamRef.current = stream;

      const mimeType = pickRecorderMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      const chunks: Blob[] = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = async () => {
        dictationStreamRef.current?.getTracks().forEach((t) => t.stop());
        dictationStreamRef.current = null;
        dictationRecorderRef.current = null;
        setDictating(false);

        const recordedType = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunks, { type: recordedType });
        if (blob.size < 600) return;

        try {
          const audioBase64 = await blobToBase64(blob);
          const resp = await fetch('/api/ai/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64, mimeType: recordedType }),
          });
          const data = (await resp.json().catch(() => ({}))) as {
            transcript?: string;
            error?: string;
          };
          if (!resp.ok) throw new Error(data.error || 'Voice transcription failed.');
          const text = (data.transcript || '').trim();
          if (text) {
            void sendMessage(text);
          }
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Voice input failed.');
        }
      };

      dictationRecorderRef.current = recorder;
      setDictating(true);
      recorder.start(250);
    } catch (err) {
      setDictating(false);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Microphone access denied. Please allow microphone permission.'
      );
    }
  };

  const copyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="relative flex h-[calc(100vh-61px)] w-full overflow-hidden bg-white text-slate-900">
      {/* Left Conversation Sidebar */}
      <aside
        className={`${
          sidebarOpen ? 'flex absolute inset-y-0 left-0 z-30 shadow-xl' : 'hidden'
        } md:static md:flex w-64 shrink-0 flex-col border-r border-slate-200 bg-slate-50`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-3">
          <button
            type="button"
            onClick={createNewThread}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
          >
            <MessageSquarePlus size={14} />
            New Chat
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="ml-2 rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 md:hidden"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Recent Chats
          </div>
          {threads.map((thread) => (
            <div
              key={thread.id}
              className={`group flex items-center justify-between rounded-xl px-2.5 py-2 text-xs transition-colors ${
                thread.id === activeThread?.id
                  ? 'bg-white text-slate-900 font-medium shadow-xs border border-slate-200'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setActiveThreadId(thread.id);
                  setSidebarOpen(false);
                }}
                className="flex-1 truncate text-left pr-2"
              >
                {thread.title}
              </button>
              <button
                type="button"
                onClick={() => deleteThread(thread.id)}
                className="opacity-60 hover:opacity-100 text-slate-400 hover:text-rose-600 p-1"
                title="Delete chat"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>

        <div className="border-t border-slate-200 p-3">
          <button
            type="button"
            onClick={onSwitchToAgent}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <Smartphone size={14} className="text-blue-600" />
            Switch to Mobile Agent
          </button>
        </div>
      </aside>

      {/* Main Gemini / ChatGPT Chat Area */}
      <div className="flex flex-1 flex-col min-w-0 bg-white">
        {/* Top Sub-Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 sm:px-6 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 md:hidden"
            >
              <Menu size={16} />
            </button>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shrink-0">
              <Bot size={17} />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 truncate">
                Mobilis AI Assistant
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                Chat &amp; Live Voice · Gemini Audio
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (!audioElRef.current) audioElRef.current = new Audio();
                if (autoSpeak) stopSpeaking();
                setAutoSpeak((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                autoSpeak
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
              title="Automatically read AI replies aloud"
            >
              {autoSpeak ? <Volume2 size={14} /> : <VolumeX size={14} />}
              <span className="hidden sm:inline">{autoSpeak ? 'Voice Output On' : 'Voice Output Off'}</span>
            </button>

            <button
              type="button"
              onClick={openVoiceCall}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
            >
              <Headphones size={14} />
              Talk Live
            </button>
          </div>
        </div>

        {/* Message Feed */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
          {!activeThread || activeThread.messages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center text-center space-y-8">
              <div className="space-y-2">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
                  <Bot size={24} />
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                  Hello, {displayName || 'there'}
                </h1>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  Ask anything, chat by text, or tap <strong>Talk Live</strong> for a hands-free
                  voice conversation just like Gemini and ChatGPT.
                </p>
              </div>

              <div className="grid w-full grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => void sendMessage(item.prompt)}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 hover:bg-slate-100 hover:border-slate-300 transition-colors"
                  >
                    <div className="text-xs font-semibold text-slate-900">{item.title}</div>
                    <div className="mt-1 text-[11px] text-slate-500 line-clamp-2">{item.prompt}</div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6">
              {activeThread.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {msg.role === 'assistant' && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white mt-0.5">
                      <Bot size={16} />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                      msg.role === 'user'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-50 border border-slate-200 text-slate-800'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                    ) : (
                      <div className="space-y-2">
                        {msg.text ? (
                          renderFormattedText(msg.text)
                        ) : (
                          <div className="flex items-center gap-1.5 py-1 text-xs text-slate-400">
                            <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-bounce" />
                            <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-bounce [animation-delay:0.15s]" />
                            <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-bounce [animation-delay:0.3s]" />
                          </div>
                        )}

                        {msg.text && !isStreaming && (
                          <div className="flex items-center gap-3 pt-1 text-[11px] text-slate-400">
                            <button
                              type="button"
                              onClick={() => void copyMessage(msg.id, msg.text)}
                              className="inline-flex items-center gap-1 hover:text-slate-700"
                            >
                              {copiedId === msg.id ? <Check size={12} /> : <Copy size={12} />}
                              {copiedId === msg.id ? 'Copied' : 'Copy'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                speakingMessageId === msg.id
                                  ? stopSpeaking()
                                  : void speakText(msg.text, msg.id)
                              }
                              className="inline-flex items-center gap-1 hover:text-slate-700"
                            >
                              {speakingMessageId === msg.id ? (
                                <>
                                  <Square size={11} /> Stop
                                </>
                              ) : (
                                <>
                                  <Volume2 size={12} /> Listen
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              <div ref={scrollBottomRef} />
            </div>
          )}
        </div>

        {/* Bottom Composer */}
        <div className="border-t border-slate-200 bg-white px-4 sm:px-6 py-3">
          <div className="mx-auto max-w-3xl space-y-2">
            {errorMsg && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700">
                {errorMsg}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(inputText);
              }}
              className="flex items-end gap-2 rounded-2xl border border-slate-300 bg-slate-50 p-2 focus-within:border-blue-500 focus-within:bg-white transition-colors"
            >
              <button
                type="button"
                onClick={() => void startDictation()}
                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-2.5 text-xs font-medium transition-colors shrink-0 ${
                  dictating
                    ? 'bg-rose-600 text-white'
                    : 'text-slate-500 hover:bg-slate-200 hover:text-slate-900'
                }`}
                title={dictating ? 'Tap to stop and send voice' : 'Tap to speak'}
              >
                {dictating ? <MicOff size={17} /> : <Mic size={17} />}
                {dictating && <span className="text-[11px] font-semibold">Stop &amp; Send</span>}
              </button>

              <textarea
                rows={1}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage(inputText);
                  }
                }}
                placeholder={
                  dictating
                    ? 'Listening to your voice... tap Stop & Send when finished'
                    : 'Ask Mobilis AI anything... (or tap mic / Talk Live)'
                }
                className="flex-1 resize-none bg-transparent py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none max-h-36"
              />

              {isStreaming ? (
                <button
                  type="button"
                  onClick={handleStopGenerating}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 shrink-0"
                >
                  <Square size={13} />
                  Stop
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!inputText.trim()}
                  className="inline-flex items-center justify-center rounded-xl bg-blue-600 p-2.5 text-white hover:bg-blue-700 disabled:opacity-40 transition-colors shrink-0"
                  title="Send message"
                >
                  <Send size={16} />
                </button>
              )}
            </form>
          </div>
        </div>
      </div>

      {/* Live Voice Conversation Modal (Gemini Live / ChatGPT Voice style) */}
      {voiceCallOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 backdrop-blur-md p-6 text-white">
          <div className="flex w-full max-w-md flex-col items-center text-center space-y-6">
            <div className="flex w-full items-center justify-between">
              <div className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                Mobilis Live Voice
              </div>
              <button
                type="button"
                onClick={closeVoiceCall}
                className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
              >
                Close
              </button>
            </div>

            <div className="relative flex h-44 w-44 items-center justify-center">
              <div
                style={{
                  transform:
                    voicePhase === 'listening'
                      ? `scale(${1 + Math.min(0.45, micLevel / 180)})`
                      : undefined,
                }}
                className={`absolute inset-0 rounded-full transition-transform duration-150 ${
                  voicePhase === 'listening'
                    ? 'bg-blue-500/25'
                    : voicePhase === 'speaking'
                    ? 'bg-emerald-500/25 animate-pulse scale-110'
                    : voicePhase === 'thinking' || voicePhase === 'transcribing'
                    ? 'bg-amber-500/25 animate-pulse'
                    : 'bg-slate-700/30'
                }`}
              />
              <button
                type="button"
                onClick={() =>
                  voicePhase === 'listening'
                    ? finishVoiceTurnNow()
                    : void startVoiceTurnRecording()
                }
                className={`relative flex h-32 w-32 items-center justify-center rounded-full shadow-2xl transition-colors ${
                  voicePhase === 'listening'
                    ? 'bg-blue-600 hover:bg-blue-500'
                    : voicePhase === 'speaking'
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : voicePhase === 'thinking' || voicePhase === 'transcribing'
                    ? 'bg-amber-600'
                    : 'bg-slate-800 hover:bg-slate-700'
                }`}
              >
                {voicePhase === 'speaking' ? (
                  <Volume2 size={40} />
                ) : voicePhase === 'thinking' || voicePhase === 'transcribing' ? (
                  <Bot size={40} className="animate-pulse" />
                ) : (
                  <Mic size={40} />
                )}
              </button>
            </div>

            <div className="space-y-2 min-h-[84px]">
              <div className="text-lg font-semibold">
                {voicePhase === 'listening'
                  ? 'Listening... Speak naturally'
                  : voicePhase === 'transcribing'
                  ? 'Understanding your voice...'
                  : voicePhase === 'thinking'
                  ? 'Thinking...'
                  : voicePhase === 'speaking'
                  ? 'Speaking...'
                  : 'Tap the circle to speak'}
              </div>
              {voicePhase === 'listening' && (
                <p className="text-[11px] text-slate-400">
                  Auto-sends when you pause, or tap the circle to send immediately.
                </p>
              )}
              {voiceTranscript && (
                <p className="text-xs text-blue-300 max-w-sm mx-auto">
                  You: &ldquo;{voiceTranscript}&rdquo;
                </p>
              )}
              {voiceLastReply && voicePhase === 'speaking' && (
                <p className="text-xs text-slate-300 max-w-sm mx-auto line-clamp-3">
                  {voiceLastReply}
                </p>
              )}
              {voiceError && (
                <p className="rounded-lg border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200 max-w-sm mx-auto">
                  {voiceError}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              {voicePhase === 'listening' ? (
                <button
                  type="button"
                  onClick={finishVoiceTurnNow}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  <Send size={14} />
                  Send Voice Now
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startVoiceTurnRecording()}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <Mic size={14} />
                  {voicePhase === 'speaking' ? 'Interrupt & Speak' : 'Start Listening'}
                </button>
              )}

              <button
                type="button"
                onClick={closeVoiceCall}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                <X size={14} />
                End Voice Chat
              </button>
            </div>

            {/* Quick text fallback inside Voice Modal */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!voiceQuickText.trim()) return;
                const txt = voiceQuickText.trim();
                setVoiceQuickText('');
                cancelTurnRecordingRef.current = true;
                if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
                  try {
                    mediaRecorderRef.current.stop();
                  } catch {
                    // ignore
                  }
                }
                setVoiceTranscript(txt);
                void sendMessage(txt, true);
              }}
              className="flex w-full items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5"
            >
              <input
                type="text"
                value={voiceQuickText}
                onChange={(e) => setVoiceQuickText(e.target.value)}
                placeholder="Or type here and AI will speak back..."
                className="flex-1 bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none py-1.5"
              />
              <button
                type="submit"
                disabled={!voiceQuickText.trim()}
                className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40"
              >
                Send
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
