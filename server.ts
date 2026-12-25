import express, { type Request, type Response } from 'express';
import dotenv from 'dotenv';
import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';
import os from 'os';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  bytesPerSecToMbps,
  bytesPerSecToMbs,
  computeCpuUtilizationPct,
  redactCommandLineSecrets,
} from './src/core/liveMetrics.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// --- Server-side Superuser Admin Auth (in-memory scrypt + bearer sessions) ---
interface ClaimedAdmin {
  username: string;
  saltHex: string;
  hashHex: string;
}

interface AdminSession {
  username: string;
  expiresAt: number;
}

let claimedAdmin: ClaimedAdmin | null = null;
const activeSessions = new Map<string, AdminSession>();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const SESSION_TTL_MS = 4 * 60 * 60 * 1000;

function hasEnvAdmin(): boolean {
  return Boolean(process.env.ADMIN_USERNAME?.trim() && process.env.ADMIN_PASSWORD?.trim());
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashPasswordScrypt(password: string, saltHex?: string): { saltHex: string; hashHex: string } {
  const salt = saltHex ? Buffer.from(saltHex, 'hex') : crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64);
  return { saltHex: salt.toString('hex'), hashHex: derived.toString('hex') };
}

function getBearerSession(req: Request): AdminSession | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  const session = activeSessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    activeSessions.delete(token);
    return null;
  }
  return session;
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 8) return false;
  entry.count += 1;
  return true;
}

function createSessionToken(username: string): { token: string; expiresAt: number } {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  activeSessions.set(token, { username, expiresAt });
  return { token, expiresAt };
}

// Shared Gemini client for standard Interactions API calls (v1beta/default).
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta client for gemini-3.5-transcribe audio transcription.
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const ARCHITECT_SYSTEM_INSTRUCTION = [
  'You are the Principal Windows 11 Systems Architect for "WinPulse Monitor & Configurator" (Watermark="RazifApps@Nasadef").',
  'You specialize in C# (.NET 8), WinUI 3 (Windows App SDK), modern WPF upgrades, MVVM (CommunityToolkit.Mvvm), ETW/PDH telemetry, Native Win32 P/Invoke (NtQuerySystemInformation, SetProcessInformation EcoQoS, ProcessPowerThrottlingState, DXGI VRAM, Registry rollback snapshots), System Restore Points, and PowerShell build automation.',
  'Provide concise, technically accurate, production-ready engineering answers.',
  'Respond in the same language the user uses (Malay or English).',
  'When suggesting code or config changes, explicitly note UAC elevation / AccessDenied handling and rollback safety.',
].join('\n');

const ALLOWED_TEXT_MODELS = new Set(['gemini-helium', 'gemini-3.5-flash-lite']);

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'text/xml',
  'application/json',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/ogg',
  'audio/m4a',
  'audio/mp4',
  'audio/flac',
]);

function getGeminiErrorResponse(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; message?: string; code?: string } | undefined;
  const rawMessage = e?.message || 'Unexpected Gemini API error.';
  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 503,
      message: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable the AI Architect.',
    };
  }
  if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED') || e?.status === 403) {
    return {
      status: 403,
      message: 'Gemini API key is invalid or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || e?.status === 429) {
    return {
      status: 429,
      message: 'Gemini API quota exceeded. Please try again later or switch to a billing-enabled key in Settings > Secrets.',
    };
  }
  return {
    status: typeof e?.status === 'number' && e.status >= 400 && e.status < 600 ? e.status : 500,
    message: rawMessage,
  };
}

interface ChatTurnInput {
  role: 'user' | 'assistant';
  text: string;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '18mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    watermark: 'RazifApps@Nasadef',
    aiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
});

app.get('/api/auth/status', (req: Request, res: Response) => {
  const session = getBearerSession(req);
  const envConfigured = hasEnvAdmin();
  res.json({
    envConfigured,
    claimed: envConfigured || claimedAdmin !== null,
    authenticated: Boolean(session),
    username: session?.username ?? null,
    watermark: 'RazifApps@Nasadef',
  });
});

app.post('/api/auth/setup', (req: Request, res: Response) => {
  if (hasEnvAdmin()) {
    res.status(409).json({ error: 'Administrator credentials are already configured via environment secrets.' });
    return;
  }
  if (claimedAdmin !== null) {
    res.status(409).json({ error: 'Administrator account has already been claimed. Please sign in.' });
    return;
  }
  const body = req.body as { username?: unknown; password?: unknown };
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (username.length < 3 || username.length > 48 || !/^[a-zA-Z0-9._@-]+$/.test(username)) {
    res.status(400).json({ error: 'Username must be 3–48 characters (letters, digits, ., _, @, -).' });
    return;
  }
  if (password.length < 3 || password.length > 128) {
    res.status(400).json({ error: 'Password must be between 3 and 128 characters.' });
    return;
  }

  const { saltHex, hashHex } = hashPasswordScrypt(password);
  claimedAdmin = { username, saltHex, hashHex };
  const session = createSessionToken(username);
  res.status(201).json({
    ok: true,
    username,
    token: session.token,
    expiresAt: session.expiresAt,
  });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const ip = req.ip || 'unknown';
  if (!checkRateLimit(ip)) {
    res.status(429).json({ error: 'Too many sign-in attempts. Wait one minute and try again.' });
    return;
  }

  const body = req.body as { username?: unknown; password?: unknown };
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!username || !password) {
    res.status(400).json({ error: 'Enter both Administrator ID and password.' });
    return;
  }

  if (hasEnvAdmin()) {
    const envUser = process.env.ADMIN_USERNAME!.trim();
    const envPass = process.env.ADMIN_PASSWORD!.trim();
    const userOk = timingSafeEqualStr(username, envUser);
    const passOk = timingSafeEqualStr(password, envPass);
    if (!userOk || !passOk) {
      res.status(401).json({ error: 'Invalid Administrator ID or password.' });
      return;
    }
    const session = createSessionToken(envUser);
    res.json({ ok: true, username: envUser, token: session.token, expiresAt: session.expiresAt });
    return;
  }

  if (!claimedAdmin) {
    res.status(409).json({ error: 'No administrator account configured yet. Complete first-run setup first.' });
    return;
  }

  const userOk = timingSafeEqualStr(username, claimedAdmin.username);
  const { hashHex } = hashPasswordScrypt(password, claimedAdmin.saltHex);
  const passOk = timingSafeEqualStr(hashHex, claimedAdmin.hashHex);
  if (!userOk || !passOk) {
    res.status(401).json({ error: 'Invalid Administrator ID or password.' });
    return;
  }

  const session = createSessionToken(claimedAdmin.username);
  res.json({ ok: true, username: claimedAdmin.username, token: session.token, expiresAt: session.expiresAt });
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    activeSessions.delete(auth.slice(7).trim());
  }
  res.json({ ok: true });
});

app.post('/api/ai/chat', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      prompt?: unknown;
      history?: unknown;
      model?: unknown;
      contextSummary?: unknown;
    };

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt) {
      res.status(400).json({ error: 'Prompt cannot be empty.' });
      return;
    }
    if (prompt.length > 16000) {
      res.status(400).json({ error: 'Prompt is too long (max 16,000 characters).' });
      return;
    }

    const requestedModel = typeof body.model === 'string' ? body.model : 'gemini-helium';
    const model = ALLOWED_TEXT_MODELS.has(requestedModel) ? requestedModel : 'gemini-helium';

    const historyArr: ChatTurnInput[] = Array.isArray(body.history)
      ? body.history
          .slice(-12)
          .filter(
            (item): item is ChatTurnInput =>
              Boolean(item) &&
              typeof item === 'object' &&
              ((item as ChatTurnInput).role === 'user' || (item as ChatTurnInput).role === 'assistant') &&
              typeof (item as ChatTurnInput).text === 'string' &&
              (item as ChatTurnInput).text.trim().length > 0
          )
      : [];

    const contextSummary =
      typeof body.contextSummary === 'string' && body.contextSummary.trim().length > 0
        ? `\n\nCurrent WinPulse Live Snapshot Context:\n${body.contextSummary.slice(0, 4000)}`
        : '';

    const systemInstruction = `${ARCHITECT_SYSTEM_INSTRUCTION}${contextSummary}`;

    const stepsInput = historyArr.map((turn) => ({
      type: turn.role === 'user' ? ('user_input' as const) : ('model_output' as const),
      content: [{ type: 'text' as const, text: turn.text.slice(0, 8000) }],
    }));

    const input =
      stepsInput.length > 0
        ? [...stepsInput, { type: 'user_input' as const, content: [{ type: 'text' as const, text: prompt }] }]
        : prompt;

    const generationConfig =
      model === 'gemini-3.5-flash-lite'
        ? { thinking_level: 'minimal' as const }
        : { thinking_level: 'medium' as const };

    const interaction = await ai.interactions.create({
      model,
      input,
      system_instruction: systemInstruction,
      generation_config: generationConfig,
      store: false,
    });

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({ error: 'Model returned an empty response.' });
      return;
    }

    res.json({
      text,
      model,
      watermark: 'RazifApps@Nasadef',
    });
  } catch (err) {
    const mapped = getGeminiErrorResponse(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/ai/analyze-file', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      fileName?: unknown;
      mimeType?: unknown;
      base64Data?: unknown;
      question?: unknown;
    };

    const fileName = typeof body.fileName === 'string' ? body.fileName.trim().slice(0, 200) : 'attachment';
    const rawMime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
    const base64Data = typeof body.base64Data === 'string' ? body.base64Data.trim() : '';
    const question =
      typeof body.question === 'string' && body.question.trim().length > 0
        ? body.question.trim().slice(0, 4000)
        : 'Summarize the key points, extract structured telemetry/configuration findings, and suggest Windows 11 architectural improvements.';

    if (!base64Data) {
      res.status(400).json({ error: 'Missing file data.' });
      return;
    }

    // Approximate decoded size cap ~12 MB
    if (base64Data.length > 16 * 1024 * 1024) {
      res.status(413).json({ error: 'File exceeds the 12 MB analysis limit.' });
      return;
    }

    let effectiveMime = rawMime;
    if (!effectiveMime) {
      const lower = fileName.toLowerCase();
      if (lower.endsWith('.pdf')) effectiveMime = 'application/pdf';
      else if (lower.endsWith('.docx')) effectiveMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      else if (lower.endsWith('.xlsx')) effectiveMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      else if (lower.endsWith('.pptx')) effectiveMime = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
      else if (lower.endsWith('.json')) effectiveMime = 'application/json';
      else if (lower.endsWith('.csv')) effectiveMime = 'text/csv';
      else effectiveMime = 'text/plain';
    }

    // Treat code/log/reg/csproj/sln/ps1 files as text/plain when needed.
    const isCodeOrText = /\.(cs|xaml|csproj|sln|ps1|reg|log|md|manifest|txt|xml|json|csv)$/i.test(fileName);
    const mimeToSend = isCodeOrText && !ALLOWED_DOC_MIMES.has(effectiveMime) ? 'text/plain' : effectiveMime;

    if (!ALLOWED_DOC_MIMES.has(mimeToSend)) {
      res.status(400).json({
        error: `Unsupported file type (${effectiveMime || 'unknown'}). Allowed: PDF, DOCX, XLSX, PPTX, TXT, CSV, JSON, PNG, JPEG, WEBP, and source code files.`,
      });
      return;
    }

    const isImage = mimeToSend.startsWith('image/');
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: ARCHITECT_SYSTEM_INSTRUCTION,
      input: [
        isImage
          ? {
              type: 'image' as const,
              mime_type: mimeToSend,
              data: base64Data,
            }
          : {
              type: 'document' as const,
              mime_type: mimeToSend,
              data: base64Data,
            },
        {
          type: 'text' as const,
          text: `Attached file: ${fileName}\n\nUser request:\n${question}`,
        },
      ],
      store: false,
    });

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({ error: 'Model returned an empty analysis.' });
      return;
    }

    res.json({
      text,
      fileName,
      model: 'gemini-helium',
      watermark: 'RazifApps@Nasadef',
    });
  } catch (err) {
    const mapped = getGeminiErrorResponse(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/ai/transcribe', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      base64Data?: unknown;
      mimeType?: unknown;
      fileName?: unknown;
    };

    const base64Data = typeof body.base64Data === 'string' ? body.base64Data.trim() : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : 'audio/webm';
    const fileName = typeof body.fileName === 'string' ? body.fileName.trim().slice(0, 200) : 'audio-note';

    if (!base64Data) {
      res.status(400).json({ error: 'Missing audio data.' });
      return;
    }
    if (base64Data.length > 16 * 1024 * 1024) {
      res.status(413).json({ error: 'Audio file exceeds the 12 MB limit.' });
      return;
    }

    const safeMime = ALLOWED_AUDIO_MIMES.has(mimeType) ? mimeType : 'audio/webm';

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio' as const,
          data: base64Data,
          mime_type: safeMime,
        },
        {
          type: 'text' as const,
          text: 'Transcribe this audio accurately in its original language.',
        },
      ],
      store: false,
    });

    const transcript = interaction.output_text?.trim();
    if (!transcript) {
      res.status(502).json({ error: 'Transcription returned no text.' });
      return;
    }

    res.json({
      transcript,
      fileName,
      model: 'gemini-3.5-transcribe',
      watermark: 'RazifApps@Nasadef',
    });
  } catch (err) {
    const mapped = getGeminiErrorResponse(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// --- Real Live Host Telemetry Collector (/proc + Node os/fs) ---
interface CpuSample {
  idle: number;
  total: number;
}

interface NetSample {
  rxBytes: number;
  txBytes: number;
}

interface ProcPrevSample {
  ticks: number;
  readBytes: number;
  writeBytes: number;
}

let prevCpuTotal: CpuSample | null = null;
let prevCpuCores: CpuSample[] = [];
let prevNetByIface = new Map<string, NetSample>();
let prevProcMap = new Map<number, ProcPrevSample>();
let prevSampleTs = 0;

function readTextSafe(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

function getCpuTimes(): { total: CpuSample; cores: CpuSample[] } {
  const cpus = os.cpus();
  let totalIdle = 0;
  let totalAll = 0;
  const cores: CpuSample[] = cpus.map((cpu) => {
    const t = cpu.times;
    const sum = t.user + t.nice + t.sys + t.idle + t.irq;
    totalIdle += t.idle;
    totalAll += sum;
    return { idle: t.idle, total: sum };
  });
  return { total: { idle: totalIdle, total: totalAll }, cores };
}

function readCpuInfoMeta(): { vendor: string; model: string; mhz: number; cacheKb: number } {
  const raw = readTextSafe('/proc/cpuinfo') || '';
  const vendor = raw.match(/^vendor_id\s*:\s*(.+)$/m)?.[1]?.trim() || os.arch();
  const rawModel = raw.match(/^model name\s*:\s*(.+)$/m)?.[1]?.trim() || '';
  const mhz = Number(raw.match(/^cpu MHz\s*:\s*([\d.]+)/m)?.[1] || os.cpus()[0]?.speed || 0);
  const cacheKb = Number(raw.match(/^cache size\s*:\s*(\d+)/m)?.[1] || 0);
  const osModel = os.cpus()[0]?.model || '';
  const model =
    rawModel && rawModel.toLowerCase() !== 'unknown'
      ? rawModel
      : osModel && osModel.toLowerCase() !== 'unknown'
      ? osModel
      : `${vendor} ${os.cpus().length}-Core (${os.arch()})`;
  return { vendor, model, mhz: Math.round(mhz), cacheKb };
}

function readThermalCelsius(): number | null {
  const thermalDir = '/sys/class/thermal';
  try {
    if (!fs.existsSync(thermalDir)) return null;
    const entries = fs.readdirSync(thermalDir).filter((e) => e.startsWith('thermal_zone'));
    for (const entry of entries) {
      const tempRaw = readTextSafe(path.join(thermalDir, entry, 'temp'));
      if (tempRaw) {
        const val = Number(tempRaw.trim());
        if (Number.isFinite(val) && val > 0) {
          return Math.round((val > 200 ? val / 1000 : val) * 10) / 10;
        }
      }
    }
  } catch {
    return null;
  }
  return null;
}

function readMemInfo() {
  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  const raw = readTextSafe('/proc/meminfo');
  const parseKb = (key: string): number | null => {
    if (!raw) return null;
    const m = raw.match(new RegExp(`^${key}:\\s*(\\d+)`, 'm'));
    return m ? Number(m[1]) * 1024 : null;
  };
  const total = parseKb('MemTotal') ?? totalBytes;
  const free = parseKb('MemFree') ?? freeBytes;
  const available = parseKb('MemAvailable') ?? free;
  const cached = (parseKb('Cached') ?? 0) + (parseKb('Buffers') ?? 0);
  const used = Math.max(0, total - available);
  const committed = (parseKb('Active') ?? used) + (parseKb('Inactive') ?? 0);
  const toGb = (b: number) => Math.round((b / 1073741824) * 100) / 100;
  return {
    totalGb: toGb(total),
    usedGb: toGb(used),
    availableGb: toGb(available),
    cachedGb: toGb(cached),
    committedGb: toGb(Math.min(total, committed)),
  };
}

function readStorageInfo() {
  try {
    const stat = fs.statfsSync('/');
    const total = Number(stat.blocks) * Number(stat.bsize);
    const available = Number(stat.bavail) * Number(stat.bsize);
    const free = Number(stat.bfree) * Number(stat.bsize);
    const used = Math.max(0, total - free);
    const toGb = (b: number) => Math.round((b / 1073741824) * 100) / 100;
    return {
      mount: '/',
      totalGb: toGb(total),
      usedGb: toGb(used),
      availableGb: toGb(available),
      usedPercent: total > 0 ? Math.round((used / total) * 1000) / 10 : 0,
    };
  } catch {
    return null;
  }
}

function readNetworkInterfaces(elapsedSeconds: number) {
  const osIfaces = os.networkInterfaces();
  const netDevRaw = readTextSafe('/proc/net/dev') || '';
  const nextPrev = new Map<string, NetSample>();
  const results: Array<{
    name: string;
    rxBytes: number;
    txBytes: number;
    rxPackets: number;
    txPackets: number;
    rxErrs: number;
    txErrs: number;
    rxDrop: number;
    txDrop: number;
    rxMbps: number;
    txMbps: number;
    addresses: string[];
    internal: boolean;
  }> = [];

  for (const line of netDevRaw.split('\n').slice(2)) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const name = line.slice(0, colonIdx).trim();
    const parts = line.slice(colonIdx + 1).trim().split(/\s+/).map(Number);
    if (parts.length < 12) continue;

    const rxBytes = parts[0] || 0;
    const rxPackets = parts[1] || 0;
    const rxErrs = parts[2] || 0;
    const rxDrop = parts[3] || 0;
    const txBytes = parts[8] || 0;
    const txPackets = parts[9] || 0;
    const txErrs = parts[10] || 0;
    const txDrop = parts[11] || 0;

    const prev = prevNetByIface.get(name);
    const rxMbps = prev ? bytesPerSecToMbps(rxBytes - prev.rxBytes, elapsedSeconds) : 0;
    const txMbps = prev ? bytesPerSecToMbps(txBytes - prev.txBytes, elapsedSeconds) : 0;
    nextPrev.set(name, { rxBytes, txBytes });

    const ifaceInfos = osIfaces[name] || [];
    const addresses = ifaceInfos.map((a) => `${a.address}/${a.family}`);
    const internal = ifaceInfos.length > 0 ? ifaceInfos.every((a) => a.internal) : name === 'lo';

    results.push({
      name,
      rxBytes,
      txBytes,
      rxPackets,
      txPackets,
      rxErrs,
      txErrs,
      rxDrop,
      txDrop,
      rxMbps,
      txMbps,
      addresses,
      internal,
    });
  }

  prevNetByIface = nextPrev;
  return results;
}

function readAudioHardwareCards(): string[] {
  const cardsRaw = readTextSafe('/proc/asound/cards');
  if (!cardsRaw) return [];
  return cardsRaw
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^\d+\s+\[/.test(l));
}

function readLiveProcesses(elapsedSeconds: number, cpuCount: number) {
  const processes: Array<{
    pid: number;
    ppid: number;
    name: string;
    description: string;
    category: 'Apps' | 'Background' | 'Windows';
    status: 'Running' | 'Suspended' | 'Not Responding';
    cpuPercent: number;
    workingSetMb: number;
    privateBytesMb: number;
    diskReadMbs: number;
    diskWriteMbs: number;
    netSendMbps: number;
    netRecvMbps: number;
    gpuPercent: number;
    vramMb: number;
    powerMw: number;
    ecoQoS: boolean;
    priority: 'Realtime' | 'High' | 'Above Normal' | 'Normal' | 'Below Normal' | 'Low';
    threads: number;
    handles: number;
    user: string;
    elevated: boolean;
    protected: boolean;
    exePath: string;
    commandLine: string;
    startTime: string;
  }> = [];

  const nextProcMap = new Map<number, ProcPrevSample>();
  let totalThreads = 0;
  let totalHandles = 0;
  let totalDiskReadMbs = 0;
  let totalDiskWriteMbs = 0;
  const clkTck = 100;

  let entries: string[] = [];
  try {
    entries = fs.readdirSync('/proc').filter((x) => /^\d+$/.test(x));
  } catch {
    return { processes, totalThreads, totalHandles, totalDiskReadMbs, totalDiskWriteMbs };
  }

  for (const pidStr of entries) {
    const pid = Number(pidStr);
    const statRaw = readTextSafe(`/proc/${pidStr}/stat`);
    if (!statRaw) continue;
    const statusRaw = readTextSafe(`/proc/${pidStr}/status`) || '';

    const openParen = statRaw.indexOf('(');
    const closeParen = statRaw.lastIndexOf(')');
    if (openParen === -1 || closeParen === -1) continue;
    const comm = statRaw.slice(openParen + 1, closeParen);
    const rest = statRaw.slice(closeParen + 2).trim().split(/\s+/);
    const stateChar = rest[0] || 'S';
    const ppid = Number(rest[1]) || 0;
    const utime = Number(rest[11]) || 0;
    const stime = Number(rest[12]) || 0;
    const nice = Number(rest[16]) || 0;
    const threads = Number(rest[17]) || 1;
    const totalTicks = utime + stime;

    const rssKb = Number(statusRaw.match(/^VmRSS:\s*(\d+)/m)?.[1] || 0);
    const dataKb = Number(statusRaw.match(/^VmData:\s*(\d+)/m)?.[1] || 0);
    const uid = Number(statusRaw.match(/^Uid:\s*(\d+)/m)?.[1] || 0);

    let handles = 0;
    try {
      handles = fs.readdirSync(`/proc/${pidStr}/fd`).length;
    } catch {
      handles = 0;
    }

    let readBytes = 0;
    let writeBytes = 0;
    const ioRaw = readTextSafe(`/proc/${pidStr}/io`);
    if (ioRaw) {
      readBytes = Number(ioRaw.match(/^read_bytes:\s*(\d+)/m)?.[1] || 0);
      writeBytes = Number(ioRaw.match(/^write_bytes:\s*(\d+)/m)?.[1] || 0);
    }

    const prev = prevProcMap.get(pid);
    let cpuPercent = 0;
    let diskReadMbs = 0;
    let diskWriteMbs = 0;
    if (prev && elapsedSeconds > 0.05) {
      const deltaTicks = Math.max(0, totalTicks - prev.ticks);
      cpuPercent = Math.min(
        100,
        Math.round(((deltaTicks / clkTck) / elapsedSeconds / Math.max(1, cpuCount)) * 1000) / 10
      );
      diskReadMbs = bytesPerSecToMbs(readBytes - prev.readBytes, elapsedSeconds);
      diskWriteMbs = bytesPerSecToMbs(writeBytes - prev.writeBytes, elapsedSeconds);
    }

    nextProcMap.set(pid, { ticks: totalTicks, readBytes, writeBytes });

    let exePath = '';
    try {
      exePath = fs.readlinkSync(`/proc/${pidStr}/exe`);
    } catch {
      exePath = comm;
    }

    let rawCmd = '';
    try {
      const buf = fs.readFileSync(`/proc/${pidStr}/cmdline`);
      rawCmd = buf.toString('utf8').replace(/\0+/g, ' ').trim();
    } catch {
      rawCmd = '';
    }
    const commandLine = redactCommandLineSecrets(rawCmd || exePath || comm);

    const status: 'Running' | 'Suspended' | 'Not Responding' =
      stateChar === 'T' || stateChar === 't'
        ? 'Suspended'
        : stateChar === 'Z' || stateChar === 'D'
        ? 'Not Responding'
        : 'Running';

    const priority: 'Realtime' | 'High' | 'Above Normal' | 'Normal' | 'Below Normal' | 'Low' =
      nice <= -15
        ? 'Realtime'
        : nice <= -8
        ? 'High'
        : nice < 0
        ? 'Above Normal'
        : nice === 0
        ? 'Normal'
        : nice <= 10
        ? 'Below Normal'
        : 'Low';

    const isKernelOrInit = pid <= 2 || ppid === 0;
    const isApp = /node|tsx|vite|esbuild|chrome|chromium|playwright|python/i.test(comm + ' ' + commandLine);
    const category: 'Apps' | 'Background' | 'Windows' = isKernelOrInit
      ? 'Windows'
      : isApp
      ? 'Apps'
      : 'Background';

    totalThreads += threads;
    totalHandles += handles;
    totalDiskReadMbs += diskReadMbs;
    totalDiskWriteMbs += diskWriteMbs;

    processes.push({
      pid,
      ppid,
      name: comm,
      description:
        pid === process.pid
          ? 'WinPulse Live Host Server'
          : isKernelOrInit
          ? 'Host Init / Root Process'
          : category === 'Apps'
          ? 'Application Process'
          : 'Background Service / Shell',
      category,
      status,
      cpuPercent,
      workingSetMb: Math.round((rssKb / 1024) * 10) / 10,
      privateBytesMb: Math.round((dataKb / 1024) * 10) / 10,
      diskReadMbs,
      diskWriteMbs,
      netSendMbps: 0,
      netRecvMbps: 0,
      gpuPercent: 0,
      vramMb: 0,
      powerMw: 0,
      ecoQoS: nice >= 5,
      priority,
      threads,
      handles,
      user: uid === 0 ? 'root' : `uid:${uid}`,
      elevated: uid === 0,
      protected: pid <= 1 || pid === process.pid,
      exePath,
      commandLine,
      startTime: status === 'Running' ? 'Live' : status,
    });
  }

  prevProcMap = nextProcMap;
  processes.sort((a, b) => b.cpuPercent - a.cpuPercent || b.workingSetMb - a.workingSetMb);
  return {
    processes,
    totalThreads,
    totalHandles,
    totalDiskReadMbs: Math.round(totalDiskReadMbs * 100) / 100,
    totalDiskWriteMbs: Math.round(totalDiskWriteMbs * 100) / 100,
  };
}

// Prime CPU baseline at server boot
{
  const initCpu = getCpuTimes();
  prevCpuTotal = initCpu.total;
  prevCpuCores = initCpu.cores;
  prevSampleTs = Date.now();
  readNetworkInterfaces(1);
  readLiveProcesses(1, os.cpus().length);
}

app.get('/api/live/snapshot', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const now = Date.now();
  const elapsedSeconds = Math.max(0.2, (now - prevSampleTs) / 1000);
  prevSampleTs = now;

  const cpuNow = getCpuTimes();
  const cpuTotal = prevCpuTotal
    ? computeCpuUtilizationPct(prevCpuTotal.idle, prevCpuTotal.total, cpuNow.total.idle, cpuNow.total.total)
    : 0;
  const cpuMeta = readCpuInfoMeta();
  const cpuCores = cpuNow.cores.map((core, idx) => {
    const prev = prevCpuCores[idx];
    const utilization = prev
      ? computeCpuUtilizationPct(prev.idle, prev.total, core.idle, core.total)
      : 0;
    const freqGhz = Math.round(((os.cpus()[idx]?.speed || cpuMeta.mhz || 0) / 1000) * 100) / 100;
    return {
      id: idx,
      label: `Core ${idx}`,
      kind: 'P-Core' as const,
      utilization,
      freqGhz,
    };
  });
  prevCpuTotal = cpuNow.total;
  prevCpuCores = cpuNow.cores;

  const mem = readMemInfo();
  const storage = readStorageInfo();
  const netIfaces = readNetworkInterfaces(elapsedSeconds);
  const externalIfaces = netIfaces.filter((i) => !i.internal);
  const netRecvMbps = Math.round(externalIfaces.reduce((s, i) => s + i.rxMbps, 0) * 100) / 100;
  const netSendMbps = Math.round(externalIfaces.reduce((s, i) => s + i.txMbps, 0) * 100) / 100;

  const procData = readLiveProcesses(elapsedSeconds, cpuCores.length);
  const tempC = readThermalCelsius();
  const audioCards = readAudioHardwareCards();
  const load = os.loadavg() as [number, number, number];
  const kernelVersion = (readTextSafe('/proc/version') || '').split(' ').slice(0, 3).join(' ');

  res.json({
    timestamp: now,
    elapsedSeconds: Math.round(elapsedSeconds * 100) / 100,
    host: {
      hostname: os.hostname(),
      platform: os.platform(),
      arch: os.arch(),
      release: os.release(),
      kernelVersion: kernelVersion || `${os.platform()} ${os.release()}`,
      cpuVendor: cpuMeta.vendor,
      cpuModel: cpuMeta.model,
      cpuCount: cpuCores.length,
      cpuMhz: cpuMeta.mhz,
      cacheKb: cpuMeta.cacheKb,
      loadAvg: load.map((v) => Math.round(v * 100) / 100) as [number, number, number],
      nodeVersion: process.version,
    },
    storage,
    networkInterfaces: netIfaces,
    processes: procData.processes,
    capabilities: {
      gpuAvailable: false,
      npuAvailable: false,
      thermalAvailable: tempC !== null,
      diskIoAvailable: procData.totalDiskReadMbs > 0 || procData.totalDiskWriteMbs > 0 || fs.existsSync('/proc/diskstats'),
      audioDeviceCount: audioCards.length,
      sourceLabel: `Live Host (${os.platform()} ${os.arch()})`,
    },
    frame: {
      timestamp: now,
      cpuTotal,
      cpuCores,
      memUsedGb: mem.usedGb,
      memTotalGb: mem.totalGb,
      memCachedGb: mem.cachedGb,
      memCommittedGb: mem.committedGb,
      memAvailableGb: mem.availableGb,
      diskReadMbs: procData.totalDiskReadMbs,
      diskWriteMbs: procData.totalDiskWriteMbs,
      diskActivePercent: storage ? storage.usedPercent : 0,
      netSendMbps,
      netRecvMbps,
      gpuPercent: 0,
      gpuTempC: 0,
      vramUsedGb: 0,
      vramTotalGb: 0,
      npuPercent: 0,
      cpuTempC: tempC ?? 0,
      packagePowerW: 0,
      uptimeSeconds: Math.floor(os.uptime()),
      totalThreads: procData.totalThreads,
      totalHandles: procData.totalHandles,
      powerState: `Load ${load[0].toFixed(2)}`,
    },
    watermark: 'RazifApps@Nasadef',
  });
});

app.get('/api/live/devices', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const cpuMeta = readCpuInfoMeta();
  const mem = readMemInfo();
  const storage = readStorageInfo();
  const tempC = readThermalCelsius();
  const audioCards = readAudioHardwareCards();
  const osIfaces = os.networkInterfaces();
  const kernelRaw = (readTextSafe('/proc/version') || `${os.platform()} ${os.release()}`).trim();

  const components: Array<{
    id: string;
    deviceName: string;
    category: string;
    provider: string;
    version: string;
    detail: string;
    status: 'Active' | 'Available' | 'Not Exposed' | 'Warning';
    source: string;
  }> = [
    {
      id: 'dev-cpu',
      deviceName: cpuMeta.model,
      category: 'Processor',
      provider: cpuMeta.vendor,
      version: `${os.cpus().length} cores @ ${cpuMeta.mhz} MHz`,
      detail: `L2/L3 cache: ${cpuMeta.cacheKb > 0 ? `${cpuMeta.cacheKb} KB` : 'Not reported'} · Arch: ${os.arch()}`,
      status: 'Active',
      source: '/proc/cpuinfo',
    },
    {
      id: 'dev-mem',
      deviceName: 'System Memory Controller',
      category: 'Memory',
      provider: os.platform(),
      version: `${mem.totalGb.toFixed(2)} GB total`,
      detail: `Used ${mem.usedGb.toFixed(2)} GB · Available ${mem.availableGb.toFixed(2)} GB · Cached ${mem.cachedGb.toFixed(2)} GB`,
      status: 'Active',
      source: '/proc/meminfo',
    },
    {
      id: 'dev-kernel',
      deviceName: `Host OS Kernel (${os.platform()} ${os.release()})`,
      category: 'Kernel',
      provider: 'Runtime Host',
      version: process.version,
      detail: kernelRaw.slice(0, 120),
      status: 'Active',
      source: '/proc/version',
    },
  ];

  if (storage) {
    components.push({
      id: 'dev-storage',
      deviceName: `Root Filesystem (${storage.mount})`,
      category: 'Filesystem',
      provider: 'OS VFS',
      version: `${storage.usedPercent}% used`,
      detail: `${storage.usedGb.toFixed(2)} GB used of ${storage.totalGb.toFixed(2)} GB (${storage.availableGb.toFixed(2)} GB free)`,
      status: storage.usedPercent > 90 ? 'Warning' : 'Active',
      source: 'fs.statfsSync("/")',
    });
  }

  for (const [name, list] of Object.entries(osIfaces)) {
    const addrs = (list || []).map((a) => `${a.address}`).join(', ');
    const mac = list?.[0]?.mac || '00:00:00:00:00:00';
    components.push({
      id: `dev-net-${name}`,
      deviceName: `Network Adapter: ${name}`,
      category: 'Network',
      provider: list?.[0]?.internal ? 'Loopback' : 'Virtual/NIC',
      version: mac,
      detail: addrs || 'No IP assigned',
      status: 'Active',
      source: 'os.networkInterfaces()',
    });
  }

  components.push({
    id: 'dev-thermal',
    deviceName: 'Thermal Zone Sensors',
    category: 'Firmware',
    provider: 'sysfs',
    version: tempC !== null ? `${tempC}°C` : 'N/A',
    detail: tempC !== null ? 'Live sensor exposed under /sys/class/thermal' : 'Container host does not expose physical thermal sensors.',
    status: tempC !== null ? 'Active' : 'Not Exposed',
    source: '/sys/class/thermal',
  });

  components.push({
    id: 'dev-audio',
    deviceName: 'Audio Hardware Subsystem (ALSA)',
    category: 'Audio',
    provider: 'OS Audio',
    version: audioCards.length > 0 ? `${audioCards.length} card(s)` : '0 cards',
    detail:
      audioCards.length > 0
        ? audioCards.join('; ')
        : 'Headless server host has no hardware sound card. Use browser Live Audio Input in Audio Monitor.',
    status: audioCards.length > 0 ? 'Active' : 'Not Exposed',
    source: '/proc/asound/cards',
  });

  res.json({
    scannedAt: new Date().toISOString(),
    hostKernel: os.release(),
    hostname: os.hostname(),
    components,
    watermark: 'RazifApps@Nasadef',
  });
});

app.get('/api/live/audio', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const cards = readAudioHardwareCards();
  res.json({
    checkedAt: new Date().toISOString(),
    platform: `${os.platform()} ${os.arch()}`,
    osAudioAvailable: cards.length > 0,
    cards,
    note:
      cards.length > 0
        ? `Detected ${cards.length} OS audio device(s).`
        : 'No physical ALSA sound card detected on this host server. Enable Live Browser Audio Input or the Test Oscillator below for real-time Web Audio API metering.',
    watermark: 'RazifApps@Nasadef',
  });
});

// Real wire-speed test endpoints (no fake throughput numbers)
app.get('/api/live/speed/ping', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ts: Date.now(), host: os.hostname() });
});

app.get('/api/live/speed/download', (req: Request, res: Response) => {
  const requested = Number(req.query.bytes);
  const totalBytes = Number.isFinite(requested)
    ? Math.max(65536, Math.min(8 * 1024 * 1024, Math.floor(requested)))
    : 2 * 1024 * 1024;
  res.setHeader('Cache-Control', 'no-store, no-transform');
  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Length', String(totalBytes));

  const chunkSize = 65536;
  const chunk = crypto.randomBytes(chunkSize);
  let remaining = totalBytes;

  const push = () => {
    while (remaining > 0) {
      const toSend = Math.min(remaining, chunkSize);
      const ok = res.write(toSend === chunkSize ? chunk : chunk.subarray(0, toSend));
      remaining -= toSend;
      if (!ok) {
        res.once('drain', push);
        return;
      }
    }
    res.end();
  };
  push();
});

app.post(
  '/api/live/speed/upload',
  express.raw({ type: 'application/octet-stream', limit: '6mb' }),
  (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const started = Date.now();
    const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    res.json({
      bytesReceived: buf.length,
      durationMs: Math.max(1, Date.now() - started),
    });
  }
);

function tcpProbe(host: string, port: number, timeoutMs = 2500): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  return new Promise((resolve) => {
    const start = Date.now();
    const socket = new net.Socket();
    let settled = false;
    const finish = (ok: boolean, error?: string) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({ ok, latencyMs: Date.now() - start, error });
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false, 'Connection timed out'));
    socket.once('error', (err) => finish(false, err.message));
    socket.connect(port, host);
  });
}

app.get('/api/live/network/diagnostics', async (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const ifaces = readNetworkInterfaces(1);
  const external = ifaces.filter((i) => !i.internal);
  const totalErrs = ifaces.reduce((s, i) => s + i.rxErrs + i.txErrs + i.rxDrop + i.txDrop, 0);

  const dnsStart = Date.now();
  let dnsDetail = '';
  let dnsOk = false;
  let dnsMs = 0;
  try {
    const resolved = await dns.lookup('dns.google');
    dnsMs = Date.now() - dnsStart;
    dnsOk = true;
    dnsDetail = `Resolved dns.google → ${resolved.address} in ${dnsMs} ms`;
  } catch (err) {
    dnsMs = Date.now() - dnsStart;
    dnsDetail = `DNS lookup failed: ${(err as Error).message}`;
  }

  const cfProbe = await tcpProbe('1.1.1.1', 443, 2500);
  const ggProbe = await tcpProbe('8.8.8.8', 443, 2500);

  res.json({
    checkedAt: new Date().toISOString(),
    interfaces: ifaces,
    steps: [
      {
        id: 'diag-iface',
        label: 'Host Network Interfaces',
        command: 'os.networkInterfaces()',
        status: external.length > 0 ? 'ok' : 'warning',
        detail:
          external.length > 0
            ? `${external.length} active non-loopback interface(s): ${external.map((i) => i.name).join(', ')}`
            : 'Only loopback interface detected.',
      },
      {
        id: 'diag-dns',
        label: 'Live DNS Resolution Test',
        command: 'dns.lookup("dns.google")',
        status: dnsOk ? 'ok' : 'warning',
        detail: dnsDetail,
        latencyMs: dnsMs,
      },
      {
        id: 'diag-tcp-cf',
        label: 'HTTPS Reachability (1.1.1.1:443)',
        command: 'TCP connect 1.1.1.1:443',
        status: cfProbe.ok ? 'ok' : 'warning',
        detail: cfProbe.ok
          ? `Connected in ${cfProbe.latencyMs} ms`
          : `Unreachable (${cfProbe.error || 'blocked by egress policy'})`,
        latencyMs: cfProbe.latencyMs,
      },
      {
        id: 'diag-tcp-gg',
        label: 'HTTPS Reachability (8.8.8.8:443)',
        command: 'TCP connect 8.8.8.8:443',
        status: ggProbe.ok ? 'ok' : 'warning',
        detail: ggProbe.ok
          ? `Connected in ${ggProbe.latencyMs} ms`
          : `Unreachable (${ggProbe.error || 'blocked by egress policy'})`,
        latencyMs: ggProbe.latencyMs,
      },
      {
        id: 'diag-errs',
        label: 'Packet Error & Drop Counter Audit',
        command: 'cat /proc/net/dev',
        status: totalErrs === 0 ? 'ok' : 'warning',
        detail:
          totalErrs === 0
            ? '0 RX/TX errors and 0 dropped packets across all adapters.'
            : `${totalErrs} cumulative error/drop events detected.`,
      },
    ],
    watermark: 'RazifApps@Nasadef',
  });
});

// Superuser-gated real OS process signal endpoint (strictly validated)
app.post('/api/live/process/signal', (req: Request, res: Response) => {
  const session = getBearerSession(req);
  if (!session) {
    res.status(401).json({ error: 'Superuser Administrator authentication required.' });
    return;
  }

  const body = req.body as { pid?: unknown; signal?: unknown };
  const pid = Number(body.pid);
  const signal = typeof body.signal === 'string' ? body.signal : '';
  const allowedSignals = new Set(['SIGTERM', 'SIGSTOP', 'SIGCONT']);

  if (!Number.isInteger(pid) || pid <= 1) {
    res.status(400).json({ error: 'Invalid or protected PID (PID 0/1 cannot be signaled).' });
    return;
  }
  if (pid === process.pid || pid === process.ppid) {
    res.status(403).json({ error: 'Cannot signal the active WinPulse server process or its parent.' });
    return;
  }
  if (!allowedSignals.has(signal)) {
    res.status(400).json({ error: 'Unsupported signal. Allowed: SIGTERM, SIGSTOP, SIGCONT.' });
    return;
  }

  try {
    process.kill(pid, signal as NodeJS.Signals);
    res.json({ ok: true, pid, signal, by: session.username });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    res.status(code === 'EPERM' ? 403 : code === 'ESRCH' ? 404 : 500).json({
      error:
        code === 'EPERM'
          ? `AccessDenied (EPERM) sending ${signal} to PID ${pid}.`
          : code === 'ESRCH'
          ? `Process PID ${pid} no longer exists.`
          : `Failed to signal PID ${pid}: ${(err as Error).message}`,
    });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WinPulse Monitor & Configurator server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
