import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Radio, RefreshCw, Square, Volume2 } from 'lucide-react';
import { computeAudioLevelsFromTimeDomain } from '../core/liveMetrics';
import type { LiveAudioStatusResponse } from '../core/types';

interface AudioMonitorViewProps {
  onNotify: (msg: string) => void;
}

export function AudioMonitorView({ onNotify }: AudioMonitorViewProps) {
  const [osStatus, setOsStatus] = useState<LiveAudioStatusResponse | null>(null);
  const [checkingOs, setCheckingOs] = useState(false);

  const [sourceMode, setSourceMode] = useState<'idle' | 'mic' | 'oscillator'>('idle');
  const [peakPct, setPeakPct] = useState(0);
  const [rmsPct, setRmsPct] = useState(0);
  const [dbFs, setDbFs] = useState(-96);
  const [sampleRate, setSampleRate] = useState<number | null>(null);
  const [spectrum, setSpectrum] = useState<number[]>(() => Array(24).fill(0));
  const [audioError, setAudioError] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);
  const rafRef = useRef<number | null>(null);

  const checkOsAudio = useCallback(async () => {
    setCheckingOs(true);
    try {
      const res = await fetch('/api/live/audio', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as LiveAudioStatusResponse;
      setOsStatus(data);
    } catch {
      setOsStatus(null);
    } finally {
      setCheckingOs(false);
    }
  }, []);

  const stopAudio = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (oscRef.current) {
      try {
        oscRef.current.stop();
        oscRef.current.disconnect();
      } catch {
        // Ignore already-stopped oscillator
      }
      oscRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    setSourceMode('idle');
    setPeakPct(0);
    setRmsPct(0);
    setDbFs(-96);
    setSampleRate(null);
    setSpectrum(Array(24).fill(0));
  }, []);

  useEffect(() => {
    void checkOsAudio();
    return () => {
      stopAudio();
    };
  }, [checkOsAudio, stopAudio]);

  const startMeterLoop = (ctx: AudioContext, analyser: AnalyserNode) => {
    const timeData = new Uint8Array(analyser.fftSize);
    const freqData = new Uint8Array(analyser.frequencyBinCount);
    setSampleRate(ctx.sampleRate);

    const tick = () => {
      analyser.getByteTimeDomainData(timeData);
      analyser.getByteFrequencyData(freqData);
      const levels = computeAudioLevelsFromTimeDomain(timeData);
      setPeakPct(levels.peakPercent);
      setRmsPct(levels.rmsPercent);
      setDbFs(levels.dbFs);

      const bars: number[] = [];
      const binsPerBar = Math.max(1, Math.floor(freqData.length / 24));
      for (let i = 0; i < 24; i += 1) {
        let sum = 0;
        for (let j = 0; j < binsPerBar; j += 1) {
          sum += freqData[i * binsPerBar + j] || 0;
        }
        bars.push(Math.round((sum / binsPerBar / 255) * 100));
      }
      setSpectrum(bars);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const handleEnableMic = async () => {
    stopAudio();
    setAudioError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setAudioError('Browser does not expose getUserMedia audio capture in this context.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      streamRef.current = stream;
      audioCtxRef.current = ctx;
      setSourceMode('mic');
      startMeterLoop(ctx, analyser);
      onNotify('Live browser microphone metering active (local only — never uploaded).');
    } catch (err) {
      setAudioError(`Microphone access unavailable: ${(err as Error).message}`);
    }
  };

  const handleStartTestTone = async () => {
    stopAudio();
    setAudioError(null);
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;

      osc.type = 'triangle';
      osc.frequency.value = 440;
      gain.gain.value = 0.08;

      osc.connect(gain);
      gain.connect(analyser);
      analyser.connect(ctx.destination);
      osc.start();

      audioCtxRef.current = ctx;
      oscRef.current = osc;
      setSourceMode('oscillator');
      startMeterLoop(ctx, analyser);
      onNotify('Live Web Audio API 440 Hz test signal active.');
    } catch (err) {
      setAudioError(`Could not initialize Web Audio API: ${(err as Error).message}`);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Real Live Web Audio Meter */}
      <div className="mica-surface rounded-lg border border-[var(--wp-border)] p-5 flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display font-semibold text-base text-[var(--wp-ink)] flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-[var(--wp-accent)]" aria-hidden="true" />
              Real-Time Web Audio Signal Analyzer
            </h2>
            <p className="text-xs text-[var(--wp-ink-muted)] mt-0.5">
              Measures real microphone/line-in audio or a live Web Audio API 440 Hz test tone directly in your browser (zero fake metering).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {sourceMode === 'idle' ? (
              <>
                <button
                  type="button"
                  onClick={() => void handleEnableMic()}
                  className="h-9 px-3.5 text-xs font-medium rounded-md bg-[var(--wp-accent)] text-[var(--wp-accent-ink)] hover:bg-[var(--wp-accent-hover)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                  Enable Live Mic Input
                </button>
                <button
                  type="button"
                  onClick={() => void handleStartTestTone()}
                  className="h-9 px-3 text-xs font-medium rounded-md border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                  Test 440 Hz Tone
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={stopAudio}
                className="h-9 px-3.5 text-xs font-medium rounded-md bg-[var(--wp-alert)] text-white hover:opacity-90 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5" aria-hidden="true" />
                Stop Live Audio ({sourceMode === 'mic' ? 'Mic' : 'Tone'})
              </button>
            )}
          </div>
        </div>

        {audioError && (
          <div className="text-xs text-[var(--wp-alert)] border border-[var(--wp-alert)]/40 rounded-md px-3 py-2 bg-[var(--wp-surface-solid)]">
            {audioError}
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-[var(--wp-surface-solid)] border border-[var(--wp-border)] rounded-md p-3">
            <div className="text-xs text-[var(--wp-ink-subtle)]">Peak Level</div>
            <div className="font-mono text-2xl font-semibold tabular-nums text-[var(--wp-ink)] mt-0.5">
              {peakPct}%
            </div>
          </div>
          <div className="bg-[var(--wp-surface-solid)] border border-[var(--wp-border)] rounded-md p-3">
            <div className="text-xs text-[var(--wp-ink-subtle)]">RMS Energy</div>
            <div className="font-mono text-2xl font-semibold tabular-nums text-[var(--wp-ink)] mt-0.5">
              {rmsPct}%
            </div>
          </div>
          <div className="bg-[var(--wp-surface-solid)] border border-[var(--wp-border)] rounded-md p-3">
            <div className="text-xs text-[var(--wp-ink-subtle)]">Level (dBFS)</div>
            <div className="font-mono text-2xl font-semibold tabular-nums text-[var(--wp-ink)] mt-0.5">
              {dbFs.toFixed(1)} <span className="text-xs text-[var(--wp-ink-subtle)]">dB</span>
            </div>
          </div>
          <div className="bg-[var(--wp-surface-solid)] border border-[var(--wp-border)] rounded-md p-3">
            <div className="text-xs text-[var(--wp-ink-subtle)]">Sample Rate</div>
            <div className="font-mono text-2xl font-semibold tabular-nums text-[var(--wp-ink)] mt-0.5">
              {sampleRate ? `${(sampleRate / 1000).toFixed(1)} kHz` : 'Idle'}
            </div>
          </div>
        </div>

        {/* Live FFT Spectrum Bars */}
        <div className="bg-[var(--wp-surface-solid)] border border-[var(--wp-border)] rounded-md p-4">
          <div className="flex items-center justify-between text-[11px] font-mono text-[var(--wp-ink-subtle)] mb-3">
            <span>FFT Spectrum (24 bands · Web Audio AnalyserNode)</span>
            <span>{sourceMode === 'idle' ? 'Waiting for live audio source' : `LIVE · ${sourceMode.toUpperCase()}`}</span>
          </div>
          <div className="h-28 flex items-end gap-1.5" aria-label="Real-time audio frequency spectrum">
            {spectrum.map((val, idx) => (
              <div key={idx} className="flex-1 h-full flex items-end bg-[var(--wp-surface-hover)] rounded-sm overflow-hidden">
                <div
                  className="w-full rounded-sm transition-all duration-75"
                  style={{
                    height: `${Math.max(val, sourceMode === 'idle' ? 2 : 3)}%`,
                    backgroundColor: val > 80 ? 'var(--wp-alert)' : val > 55 ? 'var(--wp-warning)' : 'var(--wp-accent)',
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Real Host OS Audio Hardware Status */}
      <div className="mica-surface rounded-lg border border-[var(--wp-border)] p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-semibold text-sm text-[var(--wp-ink)] flex items-center gap-2">
              {osStatus?.osAudioAvailable ? (
                <Mic className="w-4 h-4 text-[var(--wp-nominal)]" aria-hidden="true" />
              ) : (
                <MicOff className="w-4 h-4 text-[var(--wp-ink-subtle)]" aria-hidden="true" />
              )}
              Host OS Audio Subsystem Probe (<code className="font-mono text-xs font-normal text-[var(--wp-ink-muted)]">/api/live/audio</code>)
            </h3>
            <p className="text-xs text-[var(--wp-ink-muted)] mt-0.5">
              {osStatus ? osStatus.note : 'Checking host OS audio cards...'}
            </p>
          </div>
          <button
            type="button"
            disabled={checkingOs}
            onClick={() => void checkOsAudio()}
            className="h-8 px-3 text-xs font-medium rounded-md border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingOs ? 'animate-spin' : ''}`} aria-hidden="true" />
            Re-check Host
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-1">
          <div className="bg-[var(--wp-surface-solid)] border border-[var(--wp-border)] rounded-md p-3">
            <div className="text-[var(--wp-ink-subtle)]">Server Host Platform</div>
            <div className="font-mono font-semibold text-[var(--wp-ink)] mt-0.5">
              {osStatus?.platform || '—'}
            </div>
          </div>
          <div className="bg-[var(--wp-surface-solid)] border border-[var(--wp-border)] rounded-md p-3">
            <div className="text-[var(--wp-ink-subtle)]">ALSA Sound Cards</div>
            <div className="font-mono font-semibold text-[var(--wp-ink)] mt-0.5">
              {osStatus ? osStatus.cards.length : '—'}
            </div>
          </div>
          <div className="bg-[var(--wp-surface-solid)] border border-[var(--wp-border)] rounded-md p-3">
            <div className="text-[var(--wp-ink-subtle)]">Last Checked</div>
            <div className="font-mono font-semibold text-[var(--wp-ink)] mt-0.5">
              {osStatus ? new Date(osStatus.checkedAt).toLocaleTimeString() : '—'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
