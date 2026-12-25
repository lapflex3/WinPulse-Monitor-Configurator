import { useRef, useState } from 'react';
import { FileUp, Mic, Send, Sparkles, Trash2 } from 'lucide-react';
import type { ChatMessage, ProcessEntry, TelemetryFrame } from '../core/types';

interface AiArchitectViewProps {
  messages: ChatMessage[];
  onAddMessage: (msg: ChatMessage) => void;
  onClearMessages: () => void;
  processes: ProcessEntry[];
  latestFrame: TelemetryFrame | null;
}

const SUGGESTED_PROMPTS = [
  'Cadangkan cara mengoptimumkan ETW & PDH polling dalam WinUI 3 supaya penggunaan CPU kekal bawah 1%.',
  'Write a C# helper using SafeHandle to query DXGI per-process VRAM safely.',
  'How should I migrate a legacy WPF DataGrid to support 60 FPS virtualization with FluentWindow?',
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function AiArchitectView({
  messages,
  onAddMessage,
  onClearMessages,
  processes,
  latestFrame,
}: AiArchitectViewProps) {
  const [input, setInput] = useState('');
  const [modelMode, setModelMode] = useState<'gemini-helium' | 'gemini-3.5-flash-lite'>('gemini-helium');
  const [attachContext, setAttachContext] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const docInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const threadEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    setTimeout(() => {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 40);
  };

  const buildContextSummary = (): string => {
    if (!attachContext) return '';
    const top = [...processes]
      .sort((a, b) => b.cpuPercent - a.cpuPercent)
      .slice(0, 6)
      .map((p) => `${p.name} (PID ${p.pid}): CPU ${p.cpuPercent}%, WS ${p.workingSetMb}MB, EcoQoS=${p.ecoQoS}`)
      .join('\n');
    return `CPU Total: ${latestFrame?.cpuTotal ?? 0}% | RAM: ${latestFrame?.memUsedGb ?? 0}/${latestFrame?.memTotalGb ?? 32} GB | GPU: ${latestFrame?.gpuPercent ?? 0}%\nTop Processes:\n${top}`;
  };

  const handleSend = async (promptOverride?: string) => {
    const prompt = (promptOverride ?? input).trim();
    if (!prompt || loading) return;

    setErrorMsg(null);
    setInput('');
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: prompt,
      timestamp: new Date().toISOString(),
    };
    onAddMessage(userMsg);
    scrollToBottom();
    setLoading(true);

    try {
      const historyPayload = messages
        .filter((m) => !m.isError)
        .slice(-10)
        .map((m) => ({ role: m.role, text: m.text }));

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          history: historyPayload,
          model: modelMode,
          contextSummary: buildContextSummary(),
        }),
      });
      const data = (await res.json()) as { text?: string; model?: string; error?: string };
      if (!res.ok || !data.text) {
        const message = data.error || `Request failed (${res.status}).`;
        setErrorMsg(message);
        onAddMessage({
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: message,
          timestamp: new Date().toISOString(),
          isError: true,
        });
      } else {
        onAddMessage({
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.text,
          timestamp: new Date().toISOString(),
          model: data.model,
        });
      }
    } catch {
      const message = 'Network error reaching the WinPulse AI Architect server endpoint.';
      setErrorMsg(message);
      onAddMessage({
        id: `e-${Date.now()}`,
        role: 'assistant',
        text: message,
        timestamp: new Date().toISOString(),
        isError: true,
      });
    } finally {
      setLoading(false);
      scrollToBottom();
    }
  };

  const handleFileUpload = async (file: File | undefined) => {
    if (!file || loading) return;
    setErrorMsg(null);
    setLoading(true);
    const question = input.trim() || 'Analyze this file for Windows 11 architecture, telemetry bottlenecks, or safe configuration improvements.';
    setInput('');

    onAddMessage({
      id: `u-file-${Date.now()}`,
      role: 'user',
      text: `${question}`,
      attachmentName: file.name,
      timestamp: new Date().toISOString(),
    });
    scrollToBottom();

    try {
      const base64Data = await fileToBase64(file);
      const res = await fetch('/api/ai/analyze-file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          base64Data,
          question,
        }),
      });
      const data = (await res.json()) as { text?: string; model?: string; error?: string };
      if (!res.ok || !data.text) {
        const msg = data.error || `File analysis failed (${res.status}).`;
        setErrorMsg(msg);
        onAddMessage({
          id: `e-file-${Date.now()}`,
          role: 'assistant',
          text: msg,
          timestamp: new Date().toISOString(),
          isError: true,
        });
      } else {
        onAddMessage({
          id: `a-file-${Date.now()}`,
          role: 'assistant',
          text: data.text,
          model: data.model,
          timestamp: new Date().toISOString(),
        });
      }
    } catch {
      const msg = 'Failed to upload or analyze the attached file.';
      setErrorMsg(msg);
      onAddMessage({
        id: `e-file-${Date.now()}`,
        role: 'assistant',
        text: msg,
        timestamp: new Date().toISOString(),
        isError: true,
      });
    } finally {
      setLoading(false);
      if (docInputRef.current) docInputRef.current.value = '';
      scrollToBottom();
    }
  };

  const handleAudioUpload = async (file: File | undefined) => {
    if (!file || loading) return;
    setErrorMsg(null);
    setLoading(true);
    onAddMessage({
      id: `u-aud-${Date.now()}`,
      role: 'user',
      text: 'Transcribe attached audio note.',
      attachmentName: file.name,
      timestamp: new Date().toISOString(),
    });
    scrollToBottom();

    try {
      const base64Data = await fileToBase64(file);
      const res = await fetch('/api/ai/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || 'audio/webm',
          base64Data,
        }),
      });
      const data = (await res.json()) as { transcript?: string; model?: string; error?: string };
      if (!res.ok || !data.transcript) {
        const msg = data.error || `Audio transcription failed (${res.status}).`;
        setErrorMsg(msg);
        onAddMessage({
          id: `e-aud-${Date.now()}`,
          role: 'assistant',
          text: msg,
          timestamp: new Date().toISOString(),
          isError: true,
        });
      } else {
        onAddMessage({
          id: `a-aud-${Date.now()}`,
          role: 'assistant',
          text: data.transcript,
          model: data.model,
          timestamp: new Date().toISOString(),
        });
      }
    } catch {
      const msg = 'Failed to transcribe the uploaded audio file.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
      if (audioInputRef.current) audioInputRef.current.value = '';
      scrollToBottom();
    }
  };

  return (
    <div className="flex flex-col gap-4 h-full min-h-0">
      {/* Toolbar */}
      <div className="mica-surface rounded-lg border border-[var(--wp-border)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 rounded-md bg-[var(--wp-surface-hover)]" role="group" aria-label="Architect response mode">
            <button
              type="button"
              onClick={() => setModelMode('gemini-helium')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                modelMode === 'gemini-helium'
                  ? 'bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] shadow-sm'
                  : 'text-[var(--wp-ink-muted)] hover:text-[var(--wp-ink)]'
              }`}
            >
              Standard
            </button>
            <button
              type="button"
              onClick={() => setModelMode('gemini-3.5-flash-lite')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                modelMode === 'gemini-3.5-flash-lite'
                  ? 'bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] shadow-sm'
                  : 'text-[var(--wp-ink-muted)] hover:text-[var(--wp-ink)]'
              }`}
            >
              Fast
            </button>
          </div>
          <label className="flex items-center gap-2 text-xs text-[var(--wp-ink-muted)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={attachContext}
              onChange={(e) => setAttachContext(e.target.checked)}
              className="accent-[var(--wp-accent)]"
            />
            Include live process snapshot context
          </label>
        </div>

        <button
          type="button"
          onClick={() => {
            onClearMessages();
            setErrorMsg(null);
          }}
          className="h-8 px-3 text-xs font-medium rounded-md border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink-muted)] hover:text-[var(--wp-ink)] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          Clear Thread
        </button>
      </div>

      {/* Chat Thread */}
      <div className="mica-surface rounded-lg border border-[var(--wp-border)] flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto py-8">
              <Sparkles className="w-6 h-6 text-[var(--wp-accent)] mb-3" aria-hidden="true" />
              <h3 className="font-display font-semibold text-base text-[var(--wp-ink)]">
                Windows 11 Systems &amp; Telemetry Architect
              </h3>
              <p className="text-xs text-[var(--wp-ink-muted)] mt-1.5 leading-relaxed">
                Ask about C# (.NET 8), WinUI 3, modern WPF upgrades, P/Invoke EcoQoS, ETW/PDH telemetry, or upload documents (PDF, DOCX, XLSX, PPTX, .cs, .xaml, .ps1, .reg) and audio notes for analysis.
              </p>
              <div className="flex flex-col gap-2 mt-5 w-full">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleSend(prompt)}
                    className="text-left px-3.5 py-2.5 text-xs rounded-md border border-[var(--wp-border)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:border-[var(--wp-accent)] transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[82%] rounded-lg px-4 py-3 text-sm leading-relaxed border ${
                    msg.role === 'user'
                      ? 'bg-[var(--wp-accent)] text-[var(--wp-accent-ink)] border-transparent'
                      : msg.isError
                      ? 'bg-[var(--wp-surface-solid)] border-[var(--wp-alert)] text-[var(--wp-alert)]'
                      : 'bg-[var(--wp-surface-solid)] border-[var(--wp-border)] text-[var(--wp-ink)]'
                  }`}
                >
                  {msg.attachmentName && (
                    <div className="text-[11px] font-mono opacity-80 mb-1">
                      Attachment: {msg.attachmentName}
                    </div>
                  )}
                  <div className="whitespace-pre-wrap break-words text-[13px]">{msg.text}</div>
                  <div className="text-[10px] opacity-65 mt-1.5 font-mono">
                    {new Date(msg.timestamp).toLocaleTimeString()}
                    {msg.model ? ` · ${msg.model}` : ''}
                  </div>
                </div>
              </div>
            ))
          )}
          {loading && (
            <div className="text-xs text-[var(--wp-ink-muted)] px-1">
              Analyzing request...
            </div>
          )}
          <div ref={threadEndRef} />
        </div>

        {errorMsg && (
          <div className="px-4 py-2 text-xs text-[var(--wp-alert)] border-t border-[var(--wp-border)] bg-[var(--wp-surface-solid)]">
            {errorMsg}
          </div>
        )}

        {/* Composer */}
        <div className="p-3 border-t border-[var(--wp-border)] solid-surface flex flex-col gap-2">
          <div className="flex items-end gap-2">
            <input
              ref={docInputRef}
              type="file"
              accept=".pdf,.docx,.xlsx,.pptx,.txt,.csv,.json,.xml,.cs,.xaml,.csproj,.sln,.ps1,.reg,.log,.md,.png,.jpg,.jpeg,.webp"
              className="hidden"
              onChange={(e) => handleFileUpload(e.target.files?.[0])}
            />
            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => handleAudioUpload(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={loading}
              aria-label="Upload document or code file for analysis"
              onClick={() => docInputRef.current?.click()}
              className="h-10 w-10 shrink-0 rounded-md border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink-muted)] hover:text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] flex items-center justify-center disabled:opacity-45 cursor-pointer"
              title="Analyze PDF, DOCX, XLSX, PPTX, code, or image"
            >
              <FileUp className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={loading}
              aria-label="Upload audio note for transcription"
              onClick={() => audioInputRef.current?.click()}
              className="h-10 w-10 shrink-0 rounded-md border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink-muted)] hover:text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] flex items-center justify-center disabled:opacity-45 cursor-pointer"
              title="Transcribe audio recording"
            >
              <Mic className="w-4 h-4" aria-hidden="true" />
            </button>
            <textarea
              rows={1}
              aria-label="Ask the Windows 11 AI Architect"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder="Ask about WinUI 3, WPF Fluent upgrade, P/Invoke, or safe tweaks..."
              className="flex-1 min-h-10 max-h-32 px-3 py-2.5 text-sm rounded-md border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] placeholder:text-[var(--wp-ink-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--wp-accent)] resize-none"
            />
            <button
              type="button"
              disabled={loading || !input.trim()}
              aria-label="Send message"
              onClick={() => void handleSend()}
              className="h-10 px-4 shrink-0 rounded-md bg-[var(--wp-accent)] text-[var(--wp-accent-ink)] hover:bg-[var(--wp-accent-hover)] disabled:opacity-45 inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              Send
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
