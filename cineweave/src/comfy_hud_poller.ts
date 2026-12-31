import { writeFileSync as _wPid } from "node:fs";
_wPid("/tmp/comfy_hud_poller.pid", String(process.pid));
import fs from "node:fs";
import path from "node:path";

type NodeDef = {
  id: string;
  label: string;
  role: string;
  url: string;
  wsUrl: string;
};

const NODES: NodeDef[] = [
  { id: "gpu4", label: "worker-4", role: "cu130 双卡 · :9104", url: "http://@@GATEWAY@@:9104", wsUrl: "ws://@@GATEWAY@@:9104/ws" },
  { id: "gpu8", label: "worker-8", role: "H3-Max · :9108", url: "http://@@GATEWAY@@:9108", wsUrl: "ws://@@GATEWAY@@:9108/ws" },
  { id: "primary", label: "主节点 · 双卡", role: "cu130 · :8188", url: "http://@@GATEWAY@@:8188", wsUrl: "ws://@@GATEWAY@@:8188/ws" },
  { id: "secondary", label: "辅助节点 · 双卡", role: "wc=on · :8188", url: "http://@@SECONDARY@@:8188", wsUrl: "ws://@@SECONDARY@@:8188/ws" },
  { id: "gpu2", label: "worker-2", role: "H3-Max · :9102", url: "http://@@GATEWAY@@:9102", wsUrl: "ws://@@GATEWAY@@:9102/ws" },
];

const OUT_PATH = "/app/data/comfy_status.json";
const TASKS_ROOT = "/app/data/mediaTasks";

const LIVE_PROG_PATH = "/app/data/comfy_live_progress.json";
function readLiveProgress(): Record<string, any> {
  try {
    if (!fs.existsSync(LIVE_PROG_PATH)) return {};
    return JSON.parse(fs.readFileSync(LIVE_PROG_PATH, "utf8")) || {};
  } catch { return {}; }
}


const STAGE_MAP: Record<string, string> = {
  LoadImage: "读取输入图片",
  VHS_LoadVideo: "读取参考视频",
  LoadAudio: "读取参考音频",
  UnetLoaderGGUF: "加载 H3 视频模型",
  UNETLoader: "加载扩散模型",
  CLIPLoaderGGUF: "加载语义理解模型",
  DualCLIPLoader: "加载文本编码器",
  VAELoader: "加载视频 VAE",
  LoraLoaderModelOnly: "挂载加速 LoRA",
  ModelPatchLoader: "挂载 ControlNet",
  MiniMaxH3ReferenceToVideo: "编码参考图/音/文本",
  MiniMaxH3AddGuide: "绑定首尾帧关键帧",
  MiniMaxH3FunControlNetApply: "应用运镜控制",
  KSampler: "AI 采样生成中",
  KSamplerAdvanced: "AI 采样生成中",
  SamplerCustomAdvanced: "AI 采样生成中",
  BasicScheduler: "计算采样时间表",
  CFGGuider: "构建引导条件",
  VAEDecode: "解码视频帧",
  VAEDecodeTiled: "分块解码视频帧",
  MiniMaxH3VideoVAEDecode: "解码视频帧",
  MiniMaxH3AudioVAEDecode: "解码音频轨",
  VHS_VideoCombine: "合成导出 MP4",
  SaveVideo: "保存 MP4",
  CreateVideo: "封装视频流",
  SaveImage: "保存图片",
  PreviewImage: "生成预览图",
};

type NodeState = {
  id: string;
  label: string;
  role: string;
  status: "idle" | "running" | "slow" | "offline";
  wsConnected: boolean;
  lastOkAt: number;
  lastErr: string;
  runningCount: number;
  pendingCount: number;
  promptId: string;
  promptPreview: string;
  lengthFrames: number;
  pendingIds: string[];
  workflowNodes: Record<string, string>;
  startedAt: number;
  currentNodeId: string;
  currentStage: string;
  step: number;
  maxStep: number;
  stepUpdatedAt: number;
  vramFreeGB: number | null;
  vramTotalGB: number | null;
  gpuName: string;
  lastEvent: string;
};

const states = new Map<string, NodeState>();
const promptFirstSeen = new Map<string, number>();

for (const n of NODES) {
  states.set(n.id, {
    id: n.id,
    label: n.label,
    role: n.role,
    status: "offline",
    wsConnected: false,
    lastOkAt: 0,
    lastErr: "",
    runningCount: 0,
    pendingCount: 0,
    promptId: "",
    promptPreview: "",
    lengthFrames: 0,
    pendingIds: [],
    workflowNodes: {},
    startedAt: 0,
    currentNodeId: "",
    currentStage: "",
    step: 0,
    maxStep: 0,
    stepUpdatedAt: 0,
    vramFreeGB: null,
    vramTotalGB: null,
    gpuName: "",
    lastEvent: "",
  });
}

function extractPromptPreview(wf: any): string {
  if (!wf || typeof wf !== "object") return "";
  for (const v of Object.values(wf) as any[]) {
    const inp = v?.inputs;
    if (inp && typeof inp === "object") {
      if (typeof inp.prompt === "string" && inp.prompt.trim()) {
        return inp.prompt.replace(/\s+/g, " ").trim().slice(0, 90);
      }
      if (typeof inp.text === "string" && inp.text.trim()) {
        return inp.text.replace(/\s+/g, " ").trim().slice(0, 90);
      }
    }
  }
  return "";
}

function extractNodeTypes(wf: any): Record<string, string> {
  const m: Record<string, string> = {};
  if (!wf || typeof wf !== "object") return m;
  for (const [k, v] of Object.entries(wf) as [string, any][]) {
    if (v && typeof v.class_type === "string") m[k] = v.class_type;
  }
  return m;
}

function friendlyStage(nodeType: string): string {
  if (!nodeType) return "";
  return STAGE_MAP[nodeType] || nodeType;
}

function connectWs(n: NodeDef) {
  const st = states.get(n.id)!;
  let closed = false;
  let ws: WebSocket | null = null;
  const reconnect = () => {
    if (closed) return;
    closed = true;
    st.wsConnected = false;
    setTimeout(() => connectWs(n), 5000);
  };
  try {
    ws = new WebSocket(`${n.wsUrl}?clientId=tf_hud_${n.id}`);
  } catch {
    reconnect();
    return;
  }
  ws.onopen = () => {
    st.wsConnected = true;
  };
  ws.onmessage = (ev) => {
    if (typeof ev.data !== "string") return;
    let msg: any;
    try { msg = JSON.parse(ev.data); } catch { return; }
    const type = msg?.type;
    const data = msg?.data || {};
    st.lastOkAt = Date.now();
    if (type === "execution_start" && data.prompt_id) {
      if (st.promptId !== data.prompt_id) {
        st.step = 0; st.maxStep = 0; st.currentNodeId = ""; st.currentStage = "启动工作流";
      }
      st.promptId = data.prompt_id;
      st.startedAt = promptFirstSeen.get(data.prompt_id) || Date.now();
      promptFirstSeen.set(data.prompt_id, st.startedAt);
      st.status = "running";
      st.lastEvent = "开始执行";
    } else if (type === "executing") {
      if (data.prompt_id) st.promptId = data.prompt_id;
      if (data.node === null || data.node === undefined) {
        st.currentNodeId = "";
        st.currentStage = "";
        st.step = 0;
        st.maxStep = 0;
        st.lastEvent = "执行完成";
      } else {
        const nid = String(data.node);
        st.currentNodeId = nid;
        const ct = st.workflowNodes[nid] || "";
        st.currentStage = friendlyStage(ct || `节点 ${nid}`);
        if (st.step > 0 && st.maxStep > 0 && !/采样|Sampler/i.test(ct)) {
          st.step = 0; st.maxStep = 0;
        }
        st.status = "running";
        st.lastEvent = st.currentStage;
      }
    } else if (type === "progress") {
      if (data.prompt_id) st.promptId = data.prompt_id;
      const val = Number(data.value ?? 0);
      const max = Number(data.max ?? 0);
      if (max > 0) {
        st.step = val;
        st.maxStep = max;
        st.stepUpdatedAt = Date.now();
      }
      if (data.node) {
        const nid = String(data.node);
        st.currentNodeId = nid;
        const ct = st.workflowNodes[nid] || "";
        if (ct) st.currentStage = friendlyStage(ct);
      }
      if (!st.currentStage) st.currentStage = "AI 采样生成中";
      st.status = "running";
    } else if (type === "progress_state" && data.nodes && typeof data.nodes === "object") {
      if (data.prompt_id) st.promptId = data.prompt_id;
      for (const [nid, info] of Object.entries(data.nodes) as [string, any][]) {
        if (info?.state === "running") {
          st.currentNodeId = nid;
          const ct = st.workflowNodes[nid] || "";
          st.currentStage = friendlyStage(ct || `节点 ${nid}`);
          if (Number(info.max) > 0) {
            st.step = Number(info.value ?? 0);
            st.maxStep = Number(info.max);
            st.stepUpdatedAt = Date.now();
          }
          st.status = "running";
          break;
        }
      }
    } else if (type === "execution_error") {
      st.lastEvent = `出错: ${String(data.exception_message || data.node_type || "").slice(0, 60)}`;
      st.currentStage = "";
      st.step = 0;
      st.maxStep = 0;
    } else if (type === "execution_interrupted") {
      st.lastEvent = "已手动停止";
      st.currentStage = "";
      st.step = 0;
      st.maxStep = 0;
    } else if (type === "execution_success") {
      st.lastEvent = "刚刚完成";
      st.currentStage = "";
      st.step = 0;
      st.maxStep = 0;
    }
  };
  ws.onerror = () => reconnect();
  ws.onclose = () => reconnect();
}

async function pollQueue(n: NodeDef) {
  const st = states.get(n.id)!;
  try {
    const res = await fetch(`${n.url}/queue`, { signal: AbortSignal.timeout(5500) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const q: any = await res.json();
    const run = Array.isArray(q?.queue_running) ? q.queue_running : [];
    const pend = Array.isArray(q?.queue_pending) ? q.queue_pending : [];
    st.lastOkAt = Date.now();
    st.lastErr = "";
    st.runningCount = run.length;
    st.pendingCount = pend.length;
    st.pendingIds = pend.slice(0, 5).map((x: any) => String(x?.[1] || "")).filter(Boolean);

    if (run.length > 0) {
      const pid = String(run[0]?.[1] || "");
      const wf = run[0]?.[2];
      if (pid && pid !== st.promptId) {
        st.step = 0;
        st.maxStep = 0;
        st.currentNodeId = "";
        st.currentStage = "运行中（等待步进）";
      }
      st.promptId = pid;
      if (!promptFirstSeen.has(pid)) promptFirstSeen.set(pid, Date.now());
      st.startedAt = promptFirstSeen.get(pid)!;
      st.workflowNodes = extractNodeTypes(wf);
      st.promptPreview = extractPromptPreview(wf);
      st.lengthFrames = Number(wf?.r2v?.inputs?.length || 0);
      if (!st.currentStage) st.currentStage = "运行中（等待步进）";
      st.status = "running";
    } else {
      st.promptId = "";
      st.promptPreview = "";
      st.lengthFrames = 0;
      st.workflowNodes = {};
      st.startedAt = 0;
      st.currentNodeId = "";
      st.currentStage = "";
      st.step = 0;
      st.maxStep = 0;
      st.status = pend.length > 0 ? "running" : "idle";
    }
  } catch (e: any) {
    st.lastErr = String(e?.message || e);
    const age = Date.now() - st.lastOkAt;
    if (st.lastOkAt > 0 && age < 25000) {
      st.status = st.runningCount > 0 ? "running" : "slow";
    } else {
      st.status = "offline";
      st.runningCount = 0;
      st.pendingCount = 0;
      st.currentStage = "";
      st.step = 0;
      st.maxStep = 0;
    }
  }
}

async function pollStats(n: NodeDef) {
  const st = states.get(n.id)!;
  try {
    const res = await fetch(`${n.url}/system_stats`, { signal: AbortSignal.timeout(4500) });
    if (!res.ok) return;
    const s: any = await res.json();
    const d = s?.devices?.[0];
    if (d) {
      st.vramFreeGB = typeof d.vram_free === "number" ? +(d.vram_free / 1e9).toFixed(1) : null;
      st.vramTotalGB = typeof d.vram_total === "number" ? +(d.vram_total / 1e9).toFixed(1) : null;
      st.gpuName = String(d.name || "").replace(/^cuda:\d+\s+/i, "").replace(/\s*:.*$/, "").trim();
    }
  } catch {}
}

function readToonflowTasks() {
  const out: any[] = [];
  try {
    if (!fs.existsSync(TASKS_ROOT)) return out;
    for (const ws of fs.readdirSync(TASKS_ROOT)) {
      const wsDir = path.join(TASKS_ROOT, ws);
      if (!fs.statSync(wsDir).isDirectory()) continue;
      for (const f of fs.readdirSync(wsDir)) {
        if (!f.endsWith(".json")) continue;
        const fp = path.join(wsDir, f);
        try {
          const mt = fs.statSync(fp).mtimeMs;
          // Only look at tasks from last 2 hours to keep it fast
          if (Date.now() - mt > 2 * 3600 * 1000) continue;
          const j = JSON.parse(fs.readFileSync(fp, "utf8"));
          out.push({
            taskId: String(j.taskId || ""),
            canvasPath: String(j.canvasPath || ""),
            nodeId: String(j.nodeId || ""),
            modelId: String(j.request?.modelId || ""),
            state: String(j.state || ""),
            duration: j.request?.duration ?? null,
            resolution: String(j.request?.resolution || ""),
            createdAt: Number(j.createdAt || mt),
            updatedAt: Number(j.updatedAt || mt),
            error: j.error ? String(j.error).slice(0, 120) : "",
          });
        } catch {}
      }
    }
  } catch {}
  out.sort((a, b) => b.updatedAt - a.updatedAt);
  const running = out.filter((x) => x.state === "running");
  const recent = out.filter((x) => x.state !== "running").slice(0, 3);
  return { running, recent };
}

function writeSnapshot() {
  const liveProg = readLiveProgress();
  const nodes = NODES.map((n) => {
    const st = states.get(n.id)!;
    const lp = st.promptId && liveProg[st.promptId] && (Date.now() - Number(liveProg[st.promptId].updatedAt || 0) < 120000) ? liveProg[st.promptId] : null;
    const step = lp && Number(lp.maxStep) > 0 ? Number(lp.step || 0) : st.step;
    const maxStep = lp && Number(lp.maxStep) > 0 ? Number(lp.maxStep || 0) : st.maxStep;
    const stage = (lp && lp.stage) ? String(lp.stage) : st.currentStage;
    const elapsedSec = st.startedAt ? Math.max(0, Math.floor((Date.now() - st.startedAt) / 1000)) : 0;
    const pct = maxStep > 0 ? Math.min(100, Math.round((step / maxStep) * 100)) : null;
    return {
      id: st.id,
      label: st.label,
      role: st.role,
      status: st.status,
      wsConnected: st.wsConnected,
      lastOkAgoSec: st.lastOkAt ? Math.max(0, Math.floor((Date.now() - st.lastOkAt) / 1000)) : null,
      lastErr: st.lastErr,
      runningCount: st.runningCount,
      pendingCount: st.pendingCount,
      promptId: st.promptId,
      promptPreview: st.promptPreview,
      lengthFrames: st.lengthFrames,
      pendingCountLabel: st.pendingIds.length,
      startedAt: st.startedAt,
      elapsedSec,
      currentStage: stage,
      step,
      maxStep,
      pct,
      vramFreeGB: st.vramFreeGB,
      vramTotalGB: st.vramTotalGB,
      gpuName: st.gpuName,
      lastEvent: st.lastEvent,
    };
  });
  const payload = {
    updatedAt: Date.now(),
    summary: {
      running: nodes.filter((x) => x.status === "running").length,
      idle: nodes.filter((x) => x.status === "idle").length,
      slow: nodes.filter((x) => x.status === "slow").length,
      offline: nodes.filter((x) => x.status === "offline").length,
    },
    nodes,
    tasks: readToonflowTasks(),
    asr: getAsrSnapshot(),
    audioDurations: getWorkspaceAudioDurations(),
    historyUnread: getHistoryUnreadSummary(),
    quickAdjustResults: getQuickAdjustResults(),
  };
  const tmp = `${OUT_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(payload), "utf8");
  fs.renameSync(tmp, OUT_PATH);
}


// ===== 🎙 语音识别自动命名（CPU whisper-cli，零显存占用） =====
const ASR_CACHE_PATH = "/app/data/asr_cache.json";
const ASR_AUDIO_DIR = "/app/data/assets/音频";
const ASR_LIB_DIR = "/app/data/assets/成片库";
const ASR_LIB_SAVE_DIR = "/app/data/assets/成片库/@@EPISODE@@";
const ASR_WS_ASSETS = "/app/data/workspaces/@@PROJECT@@/assets";
const ASR_SMALL_MODEL = "/app/data/models/whisper/ggml-small-q5_1.bin";
const ASR_BASE_MODEL = "/app/data/models/whisper/ggml-base-q5_1.bin";
const ASR_PROMPT = "@@ASR_CONTEXT@@";

type AsrCacheEntry = { text: string; shortName: string; model: string; sig: string; updatedAt: number; durationSec?: number };
let asrCache: Record<string, AsrCacheEntry> = {};
try {
  if (fs.existsSync(ASR_CACHE_PATH)) asrCache = JSON.parse(fs.readFileSync(ASR_CACHE_PATH, "utf8")) || {};
} catch { asrCache = {}; }

function saveAsrCache() {
  try {
    const tmp = `${ASR_CACHE_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(asrCache), "utf8");
    fs.renameSync(tmp, ASR_CACHE_PATH);
  } catch {}
}

function activeAsrModel(): { path: string; name: string } | null {
  try { if (fs.existsSync(ASR_SMALL_MODEL) && fs.statSync(ASR_SMALL_MODEL).size > 100_000_000) return { path: ASR_SMALL_MODEL, name: "small" }; } catch {}
  try { if (fs.existsSync(ASR_BASE_MODEL) && fs.statSync(ASR_BASE_MODEL).size > 20_000_000) return { path: ASR_BASE_MODEL, name: "base" }; } catch {}
  return null;
}

function toShortName(raw: string): string {
  const cleaned = String(raw || "")
    .replace(/\[[^\]]*\]|\([^)]*\)|（[^）]*）/g, "")
    .replace(/[\s，。？！、；：“”‘’（）()—…·,.?!;:'"`~\[\]\\/:*?<>|]+/g, "")
    .trim();
  return cleaned.slice(0, 7);
}

function sanitizeCustomName(raw: string): string {
  return String(raw || "")
    .replace(/[\\/:*?"<>|\r\n\t]+/g, "")
    .trim()
    .slice(0, 24);
}

function isAllowedLibPath(p: string): boolean {
  try {
    const rp = fs.realpathSync(p);
    return rp.startsWith(ASR_AUDIO_DIR + "/") || rp.startsWith(ASR_LIB_DIR + "/");
  } catch { return false; }
}

function isAllowedWsPath(p: string): boolean {
  try {
    const rp = fs.realpathSync(p);
    return rp.startsWith(ASR_WS_ASSETS + "/");
  } catch { return false; }
}

function uniqueDestPath(dir: string, stem: string, ext: string, selfPath?: string): string {
  const safeStem = stem || "未识别语音";
  let cand = `${dir}/${safeStem}${ext}`;
  let idx = 2;
  while (fs.existsSync(cand) && (!selfPath || cand !== selfPath)) {
    cand = `${dir}/${safeStem}_${idx}${ext}`;
    idx++;
  }
  return cand;
}

function inferExt(fullPath: string): string {
  const base = fullPath.split("/").pop() || "";
  const dot = base.lastIndexOf(".");
  if (dot > 0 && base.length - dot <= 5) return base.slice(dot).toLowerCase();
  // fallback sniff for extensionless audio files like 老头发言01
  try {
    const fd = fs.openSync(fullPath, "r");
    const buf = Buffer.alloc(12);
    fs.readSync(fd, buf, 0, 12, 0);
    fs.closeSync(fd);
    if (buf.subarray(0, 3).toString("ascii") === "ID3" || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) return ".mp3";
    if (buf.subarray(0, 4).toString("ascii") === "RIFF") return ".wav";
    if (buf.subarray(4, 8).toString("ascii") === "ftyp") return ".mp4";
  } catch {}
  return ".mp3";
}

type ScannedMedia = { path: string; name: string; kind: "audio" | "lib_video" | "ws_video"; mtimeMs: number; size: number; sig: string };
function scanAsrTargets(): ScannedMedia[] {
  const list: ScannedMedia[] = [];
  const addFile = (full: string, kind: "audio" | "lib_video" | "ws_video") => {
    try {
      const st = fs.statSync(full);
      if (!st.isFile() || st.size < 1024) return;
      const name = full.split("/").pop() || full;
      list.push({ path: full, name, kind, mtimeMs: Math.floor(st.mtimeMs), size: st.size, sig: `${st.size}_${Math.floor(st.mtimeMs)}` });
    } catch {}
  };
  // 1. 成片库 (max depth 2)
  const walkLib = (dir: string, depth: number) => {
    if (depth > 2) return;
    try {
      for (const e of fs.readdirSync(dir)) {
        const full = `${dir}/${e}`;
        const st = fs.statSync(full);
        if (st.isDirectory()) walkLib(full, depth + 1);
        else if (/\.(mp4|mov|mkv|webm)$/i.test(e)) addFile(full, "lib_video");
      }
    } catch {}
  };
  walkLib(ASR_LIB_DIR, 0);
  // 2. 画布最近生成视频 (newest 10)
  const wsVids: ScannedMedia[] = [];
  try {
    for (const sub of fs.readdirSync(ASR_WS_ASSETS)) {
      const d = `${ASR_WS_ASSETS}/${sub}`;
      let st: any;
      try { st = fs.statSync(d); } catch { continue; }
      if (!st.isDirectory()) continue;
      for (const e of fs.readdirSync(d)) {
        if (!/^video.*\.(mp4|mov|webm)$/i.test(e)) continue;
        const full = `${d}/${e}`;
        try {
          const fst = fs.statSync(full);
          if (fst.isFile() && fst.size > 10000) {
            wsVids.push({ path: full, name: `${sub}/${e}`, kind: "ws_video", mtimeMs: Math.floor(fst.mtimeMs), size: fst.size, sig: `${fst.size}_${Math.floor(fst.mtimeMs)}` });
          }
        } catch {}
      }
    }
  } catch {}
  wsVids.sort((a, b) => b.mtimeMs - a.mtimeMs);
  for (const x of wsVids.slice(0, 10)) list.push(x);
  // 3. 音频素材库
  try {
    for (const e of fs.readdirSync(ASR_AUDIO_DIR)) {
      if (e.startsWith(".") || e.startsWith("_")) continue;
      const full = `${ASR_AUDIO_DIR}/${e}`;
      addFile(full, "audio");
    }
  } catch {}
  list.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return list.slice(0, 40);
}

let asrBusyPath = "";
let asrLastMsg = "";
let asrWorkerRunning = false;

function probeMediaDuration(fullPath: string): number {
  try {
    const pr = Bun.spawnSync(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", fullPath], { stderr: "ignore" });
    if (pr.exitCode === 0) {
      const s = Number(new TextDecoder().decode(pr.stdout).trim());
      if (Number.isFinite(s) && s > 0) return Number(s.toFixed(2));
    }
  } catch {}
  return 0;
}

function autoH3Len(durSec: number): { frames: number; sec: number } {
  if (!durSec || durSec <= 0) return { frames: 0, sec: 0 };
  const target = Math.ceil((durSec + 0.5) * 24);
  for (let n = 39; n <= 362; n += 17) {
    if (n >= target) return { frames: n, sec: Number((n / 24).toFixed(2)) };
  }
  return { frames: 362, sec: Number((362 / 24).toFixed(2)) };
}

function runWhisperOnFile(fullPath: string): AsrCacheEntry | null {
  const mdl = activeAsrModel();
  if (!mdl) return null;
  const wav = `/tmp/hud_asr_${process.pid}.wav`;
  try {
    const st = fs.statSync(fullPath);
    const sig = `${st.size}_${Math.floor(st.mtimeMs)}`;
    const ff = Bun.spawnSync(["ffmpeg", "-y", "-i", fullPath, "-t", "15", "-ar", "16000", "-ac", "1", "-f", "wav", wav], { stdout: "ignore", stderr: "ignore" });
    if (ff.exitCode !== 0 || !fs.existsSync(wav)) return null;
    const wp = Bun.spawnSync([
      "/usr/local/bin/whisper-cli",
      "-m", mdl.path, "-l", "zh", "-t", "4", "-nt", "-np",
      "--prompt", ASR_PROMPT, "-f", wav,
    ], { stderr: "ignore" });
    const raw = new TextDecoder().decode(wp.stdout).trim();
    const shortName = toShortName(raw);
    const durationSec = probeMediaDuration(fullPath);
    const entry: AsrCacheEntry = { text: raw, shortName, model: mdl.name, sig, updatedAt: Date.now(), durationSec };
    asrCache[fullPath] = entry;
    saveAsrCache();
    return entry;
  } catch {
    return null;
  } finally {
    try { fs.unlinkSync(wav); } catch {}
  }
}

function asrBackgroundTick() {
  if (asrWorkerRunning) return;
  const mdl = activeAsrModel();
  if (!mdl) return;
  const items = scanAsrTargets();
  const next = items.find((it) => {
    const c = asrCache[it.path];
    return !c || c.sig !== it.sig || c.model !== mdl.name;
  });
  if (!next) { asrBusyPath = ""; return; }
  asrWorkerRunning = true;
  asrBusyPath = next.path;
  setTimeout(() => {
    try {
      runWhisperOnFile(next.path);
    } finally {
      asrBusyPath = "";
      asrWorkerRunning = false;
      writeSnapshot();
    }
  }, 50);
}
setInterval(asrBackgroundTick, 3500);


const wsDurCache: Record<string, { sig: string; dur: number }> = {};
let wsDurLastScan = 0;
let wsDurSnapshot: Record<string, number> = {};
function getWorkspaceAudioDurations(): Record<string, number> {
  const now = Date.now();
  if (now - wsDurLastScan < 5000 && Object.keys(wsDurSnapshot).length > 0) return wsDurSnapshot;
  wsDurLastScan = now;
  const out: Record<string, number> = {};
  try {
    for (const sub of fs.readdirSync(ASR_WS_ASSETS)) {
      const d = `${ASR_WS_ASSETS}/${sub}`;
      let st: any;
      try { st = fs.statSync(d); } catch { continue; }
      if (!st.isDirectory()) continue;
      for (const e of fs.readdirSync(d)) {
        if (!/\.(mp3|wav|flac|m4a|ogg|aac)$/i.test(e)) continue;
        const full = `${d}/${e}`;
        const rel = `assets/${sub}/${e}`;
        try {
          const fst = fs.statSync(full);
          if (!fst.isFile() || fst.size < 512) continue;
          const sig = `${fst.size}_${Math.floor(fst.mtimeMs)}`;
          let entry = wsDurCache[rel];
          if (!entry || entry.sig !== sig) {
            const dur = probeMediaDuration(full);
            entry = { sig, dur };
            wsDurCache[rel] = entry;
          }
          if (entry.dur > 0) out[rel] = entry.dur;
        } catch {}
      }
    }
  } catch {}
  wsDurSnapshot = out;
  return out;
}

function getAsrSnapshot() {
  const mdl = activeAsrModel();
  const scanned = scanAsrTargets();
  const items = scanned.map((it) => {
    const c = asrCache[it.path];
    const ext = inferExt(it.path);
    const stem = it.name.split("/").pop()!.replace(/\.[^.]{1,4}$/, "");
    const fresh = c && c.sig === it.sig;
    const shortName = fresh ? c.shortName : "";
    let durationSec = fresh && typeof c.durationSec === "number" ? c.durationSec : 0;
    if (!durationSec && fresh) {
      durationSec = probeMediaDuration(it.path);
      if (durationSec > 0) { c.durationSec = durationSec; saveAsrCache(); }
    }
    const autoLen = it.kind === "audio" ? autoH3Len(durationSec) : { frames: 0, sec: 0 };
    const namedOk = Boolean(shortName && (stem === shortName || stem.startsWith(shortName + "_")));
    return {
      path: it.path,
      name: it.name,
      kind: it.kind,
      ext,
      sizeMB: Number((it.size / 1048576).toFixed(2)),
      mtimeMs: it.mtimeMs,
      durationSec,
      autoLenFrames: autoLen.frames,
      autoLenSec: autoLen.sec,
      text: fresh ? c.text : "",
      shortName,
      model: fresh ? c.model : "",
      busy: asrBusyPath === it.path,
      namedOk,
    };
  });
  const pendingRename = items.filter((x) => x.kind !== "ws_video" && x.shortName && !x.namedOk).length;
  return {
    model: mdl ? mdl.name : "none",
    busy: Boolean(asrBusyPath),
    lastMsg: asrLastMsg,
    pendingRename,
    items,
  };
}

async function handleAsrCommand(cmd: any) {
  const action = String(cmd.action || "");
  const p = String(cmd.path || "");
  const customName = sanitizeCustomName(cmd.name || "");
  if (action === "asr_rescan") {
    if (p && (isAllowedLibPath(p) || isAllowedWsPath(p))) {
      delete asrCache[p];
      saveAsrCache();
      asrLastMsg = "已加入重新识别队列";
      asrBackgroundTick();
    }
  } else if (action === "asr_rename") {
    if (!p || !isAllowedLibPath(p)) { asrLastMsg = "路径不在允许目录"; writeSnapshot(); return; }
    const cached = asrCache[p];
    const stem = customName || cached?.shortName || "";
    if (!stem) { asrLastMsg = "暂无识别结果，请先识别"; writeSnapshot(); return; }
    const dir = p.slice(0, p.lastIndexOf("/"));
    const ext = inferExt(p);
    const dest = uniqueDestPath(dir, stem, ext, p);
    if (dest !== p) {
      fs.renameSync(p, dest);
      if (cached) {
        const st = fs.statSync(dest);
        asrCache[dest] = { ...cached, sig: `${st.size}_${Math.floor(st.mtimeMs)}`, updatedAt: Date.now() };
        delete asrCache[p];
        saveAsrCache();
      }
      asrLastMsg = `已改名：${dest.split("/").pop()}`;
    } else {
      asrLastMsg = "名称未变化";
    }
  } else if (action === "asr_save_copy") {
    if (!p || !isAllowedWsPath(p)) { asrLastMsg = "路径不在允许目录"; writeSnapshot(); return; }
    const cached = asrCache[p];
    const stem = customName || cached?.shortName || "";
    if (!stem) { asrLastMsg = "暂无识别结果，请先识别"; writeSnapshot(); return; }
    fs.mkdirSync(ASR_LIB_SAVE_DIR, { recursive: true });
    const ext = inferExt(p);
    const dest = uniqueDestPath(ASR_LIB_SAVE_DIR, stem, ext);
    fs.copyFileSync(p, dest);
    try {
      const st = fs.statSync(dest);
      if (cached) asrCache[dest] = { ...cached, sig: `${st.size}_${Math.floor(st.mtimeMs)}`, updatedAt: Date.now() };
      saveAsrCache();
    } catch {}
    asrLastMsg = `已存入成片库：${dest.split("/").pop()}`;
  } else if (action === "asr_rename_all") {
    let count = 0;
    for (const it of scanAsrTargets()) {
      if (it.kind === "ws_video" || !isAllowedLibPath(it.path)) continue;
      const c = asrCache[it.path];
      if (!c || c.sig !== it.sig || !c.shortName) continue;
      const dir = it.path.slice(0, it.path.lastIndexOf("/"));
      const ext = inferExt(it.path);
      const stem = it.name.replace(/\.[^.]{1,4}$/, "");
      if (stem === c.shortName || stem.startsWith(c.shortName + "_")) continue;
      const dest = uniqueDestPath(dir, c.shortName, ext, it.path);
      if (dest !== it.path) {
        fs.renameSync(it.path, dest);
        const st = fs.statSync(dest);
        asrCache[dest] = { ...c, sig: `${st.size}_${Math.floor(st.mtimeMs)}`, updatedAt: Date.now() };
        delete asrCache[it.path];
        count++;
      }
    }
    saveAsrCache();
    asrLastMsg = count ? `已批量改名 ${count} 个素材` : "没有需要改名的素材";
  }
  writeSnapshot();
}



// ===== 📜 历史生成页 + 已读/未读状态 + 缩略图 + 一键入库 =====
const runsFile="/app/data/hud_video_runs.json";
const videoRuns:Record<string,any[]>=fs.existsSync(runsFile)?JSON.parse(fs.readFileSync(runsFile,"utf8")):{};
function recordRun(id:string,url:string,key:string,details:any){
  const node=NODES.find(n=>n.url===url);
  if(!node||!/^\d+-\d+$/.test(key)||!details?.model)return;
  const server=({gpu4:"GPU4",gpu8:"GPU8",gpu2:"GPU2","primary":"Primary","secondary":"Secondary"} as any)[node.id];
  const entries=videoRuns[key]??=[];
  if(entries.some(e=>e.id===id))return;
  entries.push({...details,id,server});
  fs.writeFileSync(runsFile+".tmp",JSON.stringify(videoRuns));
  fs.renameSync(runsFile+".tmp",runsFile);
}
const HIST_OUT_PATH = "/app/data/comfy_history.json";
const HIST_SEEN_PATH = "/app/data/hud_seen.json";
const HIST_THUMBS_DIR = "/app/data/hud_thumbs";
const HIST_META_CACHE_PATH = "/app/data/hud_hist_meta.json";
const HIST_TASKS_ROOT = "/app/data/mediaTasks";
const HIST_LIB_ROOT = "/app/data/assets/成片库";

let histSeenSet = new Set<string>();
try {
  if (fs.existsSync(HIST_SEEN_PATH)) {
    const arr = JSON.parse(fs.readFileSync(HIST_SEEN_PATH, "utf8"));
    if (Array.isArray(arr)) histSeenSet = new Set(arr.map(String));
  }
} catch {}
const isFirstSeedSeen = !fs.existsSync(HIST_SEEN_PATH) || histSeenSet.size === 0;

function saveHistSeen() {
  try {
    const tmp = `${HIST_SEEN_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(Array.from(histSeenSet)), "utf8");
    fs.renameSync(tmp, HIST_SEEN_PATH);
  } catch {}
}

type HistMeta = { videoKey?:string; sig: string; durationSec: number; width: number; height: number; fps: number; thumb: string; prompt: string; modelId: string; taskDur: number; canvasPath?: string; nodeId?: string; hasTaskSnapshot?: boolean };
let histMetaCache: Record<string, HistMeta> = {};
try {
  if (fs.existsSync(HIST_META_CACHE_PATH)) histMetaCache = JSON.parse(fs.readFileSync(HIST_META_CACHE_PATH, "utf8")) || {};
} catch { histMetaCache = {}; }

function saveHistMetaCache() {
  try {
    const tmp = `${HIST_META_CACHE_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(histMetaCache), "utf8");
    fs.renameSync(tmp, HIST_META_CACHE_PATH);
  } catch {}
}

function stableHistId(fullPath: string): string {
  let h = 2166136261;
  for (let i = 0; i < fullPath.length; i++) {
    h ^= fullPath.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return "h_" + (h >>> 0).toString(16);
}

const WS_ROOT = "/app/data/workspaces/@@PROJECT@@";
let quickAdjustResults: Record<string, any> = {};
function getQuickAdjustResults() {
  const keys = Object.keys(quickAdjustResults);
  if (keys.length > 12) {
    keys.sort((a, b) => (quickAdjustResults[a]?.ts || 0) - (quickAdjustResults[b]?.ts || 0));
    for (const k of keys.slice(0, keys.length - 12)) delete quickAdjustResults[k];
  }
  return quickAdjustResults;
}

function findTaskObjForVideo(filename: string): any | null {
  const m = String(filename || "").match(/video([0-9a-f]{32})/i);
  if (!m) return null;
  const uuid = m[1].toLowerCase();
  try {
    for (const wd of fs.readdirSync(HIST_TASKS_ROOT)) {
      const tf = `${HIST_TASKS_ROOT}/${wd}/task${uuid}.json`;
      if (fs.existsSync(tf)) {
        return JSON.parse(fs.readFileSync(tf, "utf8"));
      }
    }
  } catch {}
  return null;
}

function lookupTaskMetaForVideo(filename: string): { prompt: string; modelId: string; taskDur: number; canvasPath: string; nodeId: string; hasTaskSnapshot: boolean } {
  const obj = findTaskObjForVideo(filename);
  if (!obj) return { prompt: "", modelId: "", taskDur: 0, canvasPath: "", nodeId: "", hasTaskSnapshot: false };
  const req = obj?.request || {};
  return {
    prompt: String(req.prompt || "").slice(0, 1200),
    modelId: String(req.modelId || ""),
    taskDur: Number(req.duration || 0),
    canvasPath: String(obj.canvasPath || ""),
    nodeId: String(obj.nodeId || ""),
    hasTaskSnapshot: true,
  };
}

function sanitizeCanvasStem(raw: string): string {
  return String(raw || "")
    .replace(/\.json$/i, "")
    .replace(/[\\/:*?"<>|\r\n\t.]+/g, "")
    .trim()
    .slice(0, 48);
}

function listWorkspaceCanvasRelPaths(): string[] {
  const res: string[] = [];
  const walk = (dir: string, relPrefix: string, depth: number) => {
    if (depth > 2) return;
    try {
      for (const e of fs.readdirSync(dir)) {
        if (e === "assets" || e === "cineweave" || e.startsWith(".")) continue;
        const full = `${dir}/${e}`;
        const rel = relPrefix ? `${relPrefix}/${e}` : e;
        let st: any; try { st = fs.statSync(full); } catch { continue; }
        if (st.isDirectory()) walk(full, rel, depth + 1);
        else if (/\.json$/i.test(e)) {
          try {
            const j = JSON.parse(fs.readFileSync(full, "utf8"));
            if (j && Array.isArray(j.nodes) && Array.isArray(j.edges)) res.push(rel);
          } catch {}
        }
      }
    } catch {}
  };
  walk(WS_ROOT, "", 0);
  return res;
}

function resolveSourceCanvasRel(taskCanvasPath: string, taskNodeId: string): string {
  const norm = String(taskCanvasPath || "").replace(/\\/g, "/").replace(/^\/+/, "");
  if (norm && !norm.includes("..")) {
    const abs = `${WS_ROOT}/${norm}`;
    if (fs.existsSync(abs)) return norm;
  }
  const all = listWorkspaceCanvasRelPaths();
  // Match by basename
  const bn = norm.split("/").pop() || "";
  if (bn) {
    const byBn = all.find((r) => r.split("/").pop() === bn);
    if (byBn) return byBn;
  }
  // Match by nodeId inside canvas JSON
  if (taskNodeId) {
    for (const r of all) {
      try {
        const j = JSON.parse(fs.readFileSync(`${WS_ROOT}/${r}`, "utf8"));
        if ((j.nodes || []).some((n: any) => n?.id === taskNodeId)) return r;
      } catch {}
    }
  }
  // Fallback template
  return all[0] || "";
}

function splitPromptSections(prompt: string): string[] {
  const raw = String(prompt || "").trim();
  if (!raw) return [];
  const headerRe = /(?:^|\n\n)参考\s*\d+\s*[：:]\s*\n/g;
  const matches = Array.from(raw.matchAll(headerRe));
  if (!matches.length) return [raw];
  const secs: string[] = [];
  for (let i = 0; i < matches.length; i++) {
    const start = (matches[i].index || 0) + matches[i][0].length;
    const end = i + 1 < matches.length ? (matches[i + 1].index || raw.length) : raw.length;
    const body = raw.slice(start, end).trim();
    if (body) secs.push(body);
  }
  return secs.length ? secs : [raw];
}

function handleQuickAdjustCommand(cmd: any) {
  const requestId = String(cmd.requestId || "").trim() || `qa_${Date.now()}`;
  const videoPath = String(cmd.path || "");
  const requestedName = sanitizeCanvasStem(cmd.canvasName || "");
  try {
    const filename = videoPath.split("/").pop() || "";
    const taskObj = findTaskObjForVideo(filename);
    const taskCanvasPath = String(taskObj?.canvasPath || "");
    const taskNodeId = String(taskObj?.nodeId || "");
    const req = taskObj?.request || null;

    const srcRel = resolveSourceCanvasRel(taskCanvasPath, taskNodeId);
    if (!srcRel) {
      quickAdjustResults[requestId] = { ok: false, message: "未找到可还原的原画布 JSON", ts: Date.now() };
      return;
    }
    const srcAbs = `${WS_ROOT}/${srcRel}`;
    const canvas = JSON.parse(fs.readFileSync(srcAbs, "utf8"));
    const nodes: any[] = Array.isArray(canvas.nodes) ? canvas.nodes : [];
    const edges: any[] = Array.isArray(canvas.edges) ? canvas.edges : [];
    const nodeById = new Map(nodes.map((n) => [String(n.id), n]));

    // Determine target folder & unique destination filename
    const destFolder = "历史页画布";
    const destDir = `${WS_ROOT}/${destFolder}`;
    fs.mkdirSync(destDir, { recursive: true });
    const srcStem = (srcRel.split("/").pop() || "画布").replace(/\.json$/i, "");
    const asrShort = asrCache[videoPath]?.shortName || "";
    const nowTag = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(11, 16).replace(":", "");
    const defaultStem = `${srcStem}_调整_${asrShort || nowTag}`;
    const destStem = requestedName || sanitizeCanvasStem(defaultStem) || `调整画布_${nowTag}`;
    const destAbs = uniqueDestPath(destDir, destStem, ".json");
    const destName = destAbs.split("/").pop() || `${destStem}.json`;
    const destRel = `${destFolder}/${destName}`;

    const qaSlug = "qa_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);

    // Determine video node to restore
    let targetNode = taskNodeId ? nodeById.get(taskNodeId) : undefined;
    if (!targetNode) {
      targetNode = nodes.find((n) => n?.type === "remote-videoGenerationNode" && String(n?.data?.model || "").includes("h3-r2v"))
        || nodes.find((n) => n?.type === "remote-videoGenerationNode");
    }
    const resolvedTargetId = targetNode ? String(targetNode.id) : "";

    // Helper: incoming source nodes connected to targetNodeId, ordered by referenceOrder or Y position
    const incomingEdges = resolvedTargetId
      ? edges.filter((e) => String(e?.target) === resolvedTargetId)
      : [];
    const incomingByType = (t: string) => {
      const arr: any[] = [];
      for (const e of incomingEdges) {
        const sn = nodeById.get(String(e?.source));
        if (sn && sn.type === t && !arr.includes(sn)) arr.push(sn);
      }
      if (!arr.length) {
        return nodes.filter((n) => n.type === t).sort((a, b) => (a.position?.y || 0) - (b.position?.y || 0));
      }
      return arr;
    };

    const incomingTextNodes = incomingByType("remote-textNode").filter((n) => !/^.*hdr\d*$/i.test(String(n.id || "")));
    const promptSections = req?.prompt ? splitPromptSections(req.prompt) : [];

    // 1. Make ALL remote-textNodes independent copies so editing NEVER affects original canvas!
    let restoredTextNodes = 0;
    const idRemap = new Map<string, string>();
    for (const n of nodes) {
      if (n?.type !== "remote-textNode" || !n.data) continue;
      // Toonflow requires textPath === `assets/<nodeId>/content.md`, so give the copy a NEW node id
      const oldId = String(n.id || "txt");
      const safeId = oldId.replace(/[^a-zA-Z0-9_-]/g, "_");
      const newId = `${qaSlug}_${safeId}`.slice(0, 80);
      const newRelMd = `assets/${newId}/content.md`;
      const newAbsMd = `${WS_ROOT}/${newRelMd}`;
      fs.mkdirSync(`${WS_ROOT}/assets/${newId}`, { recursive: true });
      idRemap.set(oldId, newId);
      let content = "";
      const oldTp = typeof n.data.textPath === "string" ? n.data.textPath.replace(/\\/g, "/").replace(/^\/+/, "") : "";
      if (oldTp && !oldTp.includes("..")) {
        const oldAbs = `${WS_ROOT}/${oldTp}`;
        if (fs.existsSync(oldAbs)) {
          try { content = fs.readFileSync(oldAbs, "utf8"); } catch {}
        }
      }
      // If this text node feeds the target video node and we have an exact prompt section from task snapshot, restore it!
      const secIdx = incomingTextNodes.indexOf(n);
      if (secIdx >= 0 && promptSections.length > 0 && secIdx < promptSections.length) {
        // Only override when task actually has multiple sections matching text nodes, OR single text node fed in
        if (promptSections.length >= 2 || incomingTextNodes.length === 1) {
          content = promptSections[secIdx];
          restoredTextNodes++;
        }
      }
      fs.writeFileSync(newAbsMd, content, "utf8");
      n.data.textPath = newRelMd;
    }
    for (const n of nodes) {
      const nid = idRemap.get(String(n.id));
      if (nid) n.id = nid;
      if (n.parentNode && idRemap.has(String(n.parentNode))) n.parentNode = idRemap.get(String(n.parentNode));
    }
    for (const e of edges) {
      if (idRemap.has(String(e.source))) e.source = idRemap.get(String(e.source));
      if (idRemap.has(String(e.target))) e.target = idRemap.get(String(e.target));
    }

    // 2. Restore exact images from task snapshot
    let restoredImgs = 0;
    if (req && Array.isArray(req.images) && req.images.length > 0) {
      const imgNodes = incomingByType("remote-imageNode");
      for (let i = 0; i < req.images.length; i++) {
        const img = req.images[i];
        if (!img?.path) continue;
        let nd = imgNodes[i];
        if (!nd) {
          // Clone an extra image node right below the previous one so ALL historical reference images are restored
          const tpl = imgNodes[imgNodes.length - 1] || nodes.find((x) => x.type === "remote-imageNode");
          const newId = `${qaSlug}_img_${i + 1}`;
          const basePos = tpl?.position || { x: 200, y: 300 };
          nd = tpl
            ? JSON.parse(JSON.stringify(tpl))
            : { type: "remote-imageNode", initialized: false, position: { x: basePos.x, y: basePos.y + 260 }, data: { label: `参考图 ${i + 1}`, handles: [{ id: "in", type: "target", dataType: "IMAGE", label: "来源图片" }, { id: "image", type: "source", dataType: "IMAGE", label: "图片输出" }], outputs: {} } };
          nd.id = newId;
          nd.position = { x: basePos.x, y: (basePos.y || 300) + 280 * (i - Math.max(0, imgNodes.length - 1)) };
          if (nd.data) nd.data.label = `还原参考图 ${i + 1}（<Picture ${i + 1}>）`;
          nodes.push(nd);
          imgNodes.push(nd);
          if (resolvedTargetId) {
            edges.push({
              id: `${qaSlug}_edge_img_${i + 1}`,
              type: "simplebezier",
              source: newId,
              target: resolvedTargetId,
              sourceHandle: "image",
              targetHandle: "in",
              updatable: false,
              selectable: true,
              focusable: false,
              data: {},
              label: "",
              interactionWidth: 40,
              animated: false,
            });
          }
        }
        nd.data = nd.data || {};
        nd.data.outputs = nd.data.outputs || {};
        nd.data.outputs.image = { dataType: "IMAGE", value: { url: String(img.path), mimeType: String(img.mimeType || "image/jpeg") } };
        restoredImgs++;
      }
    }

    // 3. Restore exact audios from task snapshot
    let restoredAuds = 0;
    if (req && Array.isArray(req.audios) && req.audios.length > 0) {
      const audNodes = incomingByType("remote-audioNode");
      for (let i = 0; i < req.audios.length; i++) {
        const aud = req.audios[i];
        if (!aud?.path) continue;
        const nd = audNodes[i];
        if (!nd) continue;
        nd.data = nd.data || {};
        nd.data.outputs = nd.data.outputs || {};
        nd.data.outputs.audio = { dataType: "AUDIO", value: { url: String(aud.path), mimeType: String(aud.mimeType || "audio/mpeg") } };
        restoredAuds++;
      }
    }

    // 4. Restore exact generation params on target video node & clear running mediaTask
    if (targetNode && targetNode.data) {
      if (req) {
        if (req.providerId) targetNode.data.provider = String(req.providerId);
        if (req.providerId && req.modelId) targetNode.data.model = JSON.stringify([String(req.providerId), String(req.modelId)]);
        if (req.duration !== undefined) targetNode.data.duration = req.duration;
        if (req.resolution) targetNode.data.resolution = String(req.resolution);
        if (req.ratio) targetNode.data.ratio = String(req.ratio);
        if (req.generateAudio !== undefined) targetNode.data.generateAudio = Boolean(req.generateAudio);
        if (req.mode) targetNode.data.mode = Array.isArray(req.mode) ? JSON.stringify(req.mode) : req.mode;
        if (req.other && typeof req.other === "object") {
          targetNode.data.other = JSON.parse(JSON.stringify(req.other));
        }
        // If no incoming text nodes restored the prompt, store it directly on the video node
        if (restoredTextNodes === 0 && req.prompt) {
          targetNode.data.prompt = String(req.prompt);
          targetNode.data.promptModel = [[{ type: "Write", text: String(req.prompt) }]];
        }
      }
      // Show the historical video right in the node preview if it belongs to workspace assets
      const wsPrefix = WS_ROOT + "/";
      if (videoPath.startsWith(wsPrefix)) {
        const vidRel = videoPath.slice(wsPrefix.length);
        targetNode.data.outputs = targetNode.data.outputs || {};
        targetNode.data.outputs.video = { dataType: "VIDEO", value: { url: vidRel, mimeType: "video/mp4" } };
      }
      // Important: remove stale mediaTask so Toonflow treats the copy as clean & ready to edit/run
      delete targetNode.data.mediaTask;
    }

    // Ensure no other video node carries stale mediaTask pointing at original canvas
    for (const n of nodes) {
      if (n?.data?.mediaTask) delete n.data.mediaTask;
    }

    canvas.nodes = nodes;
    canvas.edges = edges;
    fs.writeFileSync(destAbs, JSON.stringify(canvas, null, 2), "utf8");

    quickAdjustResults[requestId] = {
      ok: true,
      canvasPath: destRel,
      project: WS_ROOT.split("/").filter(Boolean).pop() || "",
      folder: destFolder,
      name: destName,
      restoredFrom: srcRel,
      hasTaskSnapshot: Boolean(req),
      restoredTextNodes,
      restoredImgs,
      restoredAuds,
      ts: Date.now(),
    };
    histLastMsg = `已新建调整画布：${destRel}`;
  } catch (e: any) {
    quickAdjustResults[requestId] = { ok: false, message: String(e?.message || e), ts: Date.now() };
  }
}

function probeVideoMeta(fullPath: string): { durationSec: number; width: number; height: number; fps: number } {
  try {
    const pr = Bun.spawnSync([
      "ffprobe", "-v", "error", "-select_streams", "v:0",
      "-show_entries", "stream=width,height,r_frame_rate:format=duration",
      "-of", "json", fullPath,
    ], { stderr: "ignore" });
    if (pr.exitCode === 0) {
      const j = JSON.parse(new TextDecoder().decode(pr.stdout));
      const s = (j.streams || [])[0] || {};
      const dur = Number(j.format?.duration || 0);
      let fps = 24;
      const fr = String(s.r_frame_rate || "");
      if (fr.includes("/")) {
        const [a, b] = fr.split("/").map(Number);
        if (a > 0 && b > 0) fps = Number((a / b).toFixed(2));
      }
      return {
        durationSec: Number.isFinite(dur) ? Number(dur.toFixed(2)) : 0,
        width: Number(s.width || 0),
        height: Number(s.height || 0),
        fps,
      };
    }
  } catch {}
  return { durationSec: 0, width: 0, height: 0, fps: 0 };
}

function ensureThumb(fullPath: string, hid: string, dur: number): string {
  const thumbFile = `${hid}.jpg`;
  const thumbPath = `${HIST_THUMBS_DIR}/${thumbFile}`;
  if (fs.existsSync(thumbPath) && fs.statSync(thumbPath).size > 500) return `/hud_thumbs/${thumbFile}`;
  try {
    fs.mkdirSync(HIST_THUMBS_DIR, { recursive: true });
    const seek = dur > 1.0 ? "0.5" : "0";
    const ff = Bun.spawnSync([
      "ffmpeg", "-y", "-ss", seek, "-i", fullPath,
      "-vframes", "1", "-vf", "scale=360:-2", "-q:v", "4", thumbPath,
    ], { stdout: "ignore", stderr: "ignore" });
    if (ff.exitCode === 0 && fs.existsSync(thumbPath)) return `/hud_thumbs/${thumbFile}`;
  } catch {}
  return "";
}

const NODE_LABEL_MAP: Record<string, string> = {};

let histLastBuild = 0;
let histItemsCache: any[] = [];
let histLastMsg = "";
let histBootSeeded = false;

function buildHistoryNow() {
  histLastBuild = Date.now();
  const rows: any[] = [];
  const metaDirty = { flag: false };
  const libBySize = new Map<number, string>();
  const walkLib = (dir: string, depth: number) => {
    if (depth > 2) return;
    try {
      for (const e of fs.readdirSync(dir)) {
        const full = `${dir}/${e}`;
        let st: any; try { st = fs.statSync(full); } catch { continue; }
        if (st.isDirectory()) walkLib(full, depth + 1);
        else if (/\.(mp4|mov|webm|mkv)$/i.test(e)) libBySize.set(st.size, full.replace(HIST_LIB_ROOT + "/", ""));
      }
    } catch {}
  };
  walkLib(HIST_LIB_ROOT, 0);

  const addVideo = (full: string, rel: string, sourceKind: "ws" | "lib", nodeLabel: string, videoUrl: string) => {
    let st: any; try { st = fs.statSync(full); } catch { return; }
    if (!st.isFile() || st.size < 10000) return;
    const hid = stableHistId(full);
    const sig = `${st.size}_${Math.floor(st.mtimeMs)}`;
    let meta = histMetaCache[hid];
    if (!meta || meta.sig !== sig) {
      const vm = probeVideoMeta(full);
      const tm = lookupTaskMetaForVideo(full.split("/").pop() || "");
      const thumb = ensureThumb(full, hid, vm.durationSec);
      meta = { sig, ...vm, thumb, ...tm };
      histMetaCache[hid] = meta;
      metaDirty.flag = true;
    } else {
      if (!meta.thumb || !fs.existsSync(`${HIST_THUMBS_DIR}/${hid}.jpg`)) {
        meta.thumb = ensureThumb(full, hid, meta.durationSec);
        if (meta.thumb) metaDirty.flag = true;
      }
      if (meta.canvasPath === undefined) {
        const tm = lookupTaskMetaForVideo(full.split("/").pop() || "");
        meta.canvasPath = tm.canvasPath;
        meta.nodeId = tm.nodeId;
        meta.hasTaskSnapshot = tm.hasTaskSnapshot;
        metaDirty.flag = true;
      }
    }
    const asr = asrCache[full];
    if(!meta.videoKey && st.size<=256*1024*1024){
      const buffer=fs.readFileSync(full);
      meta.videoKey=buffer.length+"-"+String(Bun.hash(buffer));
      metaDirty.flag=true;
    }
    const matches=videoRuns[meta.videoKey||""]||[];
    const execution=matches.length===1?matches[0]:null;
    const savedRel = sourceKind === "lib" ? rel : (libBySize.get(st.size) || "");
    rows.push({
      id: hid,
      path: full,
      rel,
      filename: full.split("/").pop() || rel,
      sourceKind,
      nodeLabel,
      videoUrl,
      thumbUrl: meta.thumb || "",
      sizeMB: Number((st.size / 1048576).toFixed(2)),
      mtimeMs: Math.floor(st.mtimeMs),
      durationSec: meta.durationSec,
      width: meta.width,
      height: meta.height,
      fps: meta.fps,
      modelId: meta.modelId || "",
      prompt: meta.prompt || "",
      execution,
      canvasPath: meta.canvasPath || "",
      nodeId: meta.nodeId || "",
      hasTaskSnapshot: Boolean(meta.hasTaskSnapshot),
      asrText: asr?.text || "",
      shortName: asr?.shortName || "",
      savedToLib: Boolean(savedRel),
      savedRel,
      seen: histSeenSet.has(hid),
    });
  };

  // 1. Workspace videos
  try {
    for (const sub of fs.readdirSync(ASR_WS_ASSETS)) {
      const d = `${ASR_WS_ASSETS}/${sub}`;
      let st: any; try { st = fs.statSync(d); } catch { continue; }
      if (!st.isDirectory()) continue;
      for (const e of fs.readdirSync(d)) {
        if (!/^video.*\.(mp4|mov|webm)$/i.test(e)) continue;
        const full = `${d}/${e}`;
        const rel = `${sub}/${e}`;
        const label = NODE_LABEL_MAP[sub] || sub.slice(0, 8);
        const encUrl = `/hud_media/${rel.split("/").map(encodeURIComponent).join("/")}`;
        addVideo(full, rel, "ws", label, encUrl);
      }
      // generated/phase3 nested
      if (sub === "generated") {
        const p3 = `${d}/phase3`;
        if (fs.existsSync(p3)) {
          for (const e of fs.readdirSync(p3)) {
            if (!/^video.*\.(mp4|mov|webm)$/i.test(e)) continue;
            const full = `${p3}/${e}`;
            const rel = `generated/phase3/${e}`;
            addVideo(full, rel, "ws", "phase3", `/hud_media/${rel.split("/").map(encodeURIComponent).join("/")}`);
          }
        }
      }
    }
  } catch {}

  // 2. Saved library videos (成片库)
  const addLib = (dir: string, depth: number) => {
    if (depth > 2) return;
    try {
      for (const e of fs.readdirSync(dir)) {
        const full = `${dir}/${e}`;
        let st: any; try { st = fs.statSync(full); } catch { continue; }
        if (st.isDirectory()) addLib(full, depth + 1);
        else if (/\.(mp4|mov|webm|mkv)$/i.test(e)) {
          const rel = full.replace(HIST_LIB_ROOT + "/", "");
          const folder = rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "成片库";
          addVideo(full, rel, "lib", `库/${folder}`, `/hud_lib/${rel.split("/").map(encodeURIComponent).join("/")}`);
        }
      }
    } catch {}
  };
  addLib(HIST_LIB_ROOT, 0);

  rows.sort((a, b) => b.mtimeMs - a.mtimeMs);
  // First-time boot seed: mark older videos (> 2h ago) seen so only brand-new completions glow!
  if (!histBootSeeded) {
    histBootSeeded = true;
    if (isFirstSeedSeen && rows.length > 0) {
      const cutoff = Date.now() - 2 * 3600 * 1000;
      let seeded = false;
      for (const r of rows) {
        if (r.mtimeMs < cutoff) { histSeenSet.add(r.id); r.seen = true; seeded = true; }
      }
      if (seeded) saveHistSeen();
    }
  }
  if (metaDirty.flag) saveHistMetaCache();
  histItemsCache = rows; // Pagination and filtering use the full history.
  try {
    const tmp = `${HIST_OUT_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ updatedAt: Date.now(), lastMsg: histLastMsg, items: histItemsCache }), "utf8");
    fs.renameSync(tmp, HIST_OUT_PATH);
  } catch {}
}

function getHistoryUnreadSummary() {
  if (!histItemsCache.length && Date.now() - histLastBuild > 5000) buildHistoryNow();
  const unread = histItemsCache.filter((x) => !x.seen && x.sourceKind === "ws");
  return {
    count: unread.length,
    latest: unread.slice(0, 5).map((x) => ({
      id: x.id,
      title: x.shortName || x.filename,
      nodeLabel: x.nodeLabel,
      durationSec: x.durationSec,
      sizeMB: x.sizeMB,
      mtimeMs: x.mtimeMs,
      thumbUrl: x.thumbUrl,
    })),
    lastMsg: histLastMsg,
  };
}

setInterval(() => {
  try { buildHistoryNow(); } catch {}
}, 4000);

const arrangeTemplates = ["单人说话","首尾帧运镜台","多图参考"];
function arrangeCopy(mode:number, source:string, dest:string, media?:string[], seconds=0, facePath="") {
  const file = (root:string,rel:string) => {
    const p=fs.realpathSync(path.resolve(root,rel));
    if(!p.startsWith(root+"/") || !fs.statSync(p).isFile()) throw Error("素材路径无效");
    return p;
  };
  const doc=JSON.parse(fs.readFileSync(file(WS_ROOT,source),"utf8"));
  const nodes:any[]=doc.nodes;
  const connected=(type:string)=>nodes.filter(n=>n.type===type && doc.edges.some((e:any)=>e.source===n.id && nodes.some(t=>t.id===e.target && t.type==="remote-videoGenerationNode")));
  const images=connected("remote-imageNode"), audio=connected("remote-audioNode");
  if(mode===2){
    const count=media!.length-1;
    if(count<2||count>9||images.length!==2||audio.length!==1)throw Error("多图参考需要 2–9 张图片，请保留模板的两个图片节点和一个音频节点");
    const link=doc.edges.find((e:any)=>e.source===images[1].id&&e.sourceHandle==="image");
    const main=nodes.find(n=>n.id===link?.target);
    if(!main||!main.data.model.includes("h3-r2v"))throw Error("请检查多图模板的 H3 连线");
    for(let i=2;i<count;i++){
      const n=structuredClone(images[1]);n.id=crypto.randomUUID();
      nodes.splice(nodes.indexOf(images[i-1])+1,0,n);
      images.push(n);
      doc.edges.splice(doc.edges.indexOf(link)+i-1,0,{...link,id:crypto.randomUUID(),source:n.id});
    }
    const rows=Math.min(3,count),offset=(Math.ceil(count/rows)-1)*500;
    for(const n of nodes)if(!images.includes(n))n.position.x+=offset;
    images.forEach((n,i)=>{
      n.position={x:Math.floor(i/rows)*500,y:(i%rows)*410};
      n.data.label="参考图 "+(i+1);
    });
    const mapping=connected("remote-textNode").find(n=>n.data.label==="✎ 动态 ① · 图片对应");
    if(mapping){
      mapping.style.height=(245+46*(count-2))+"px";
      for(const n of connected("remote-textNode"))if(n.position.y>mapping.position.y)n.position.y+=50+46*(count-2);
      if(audio[0])audio[0].position={x:0,y:rows*410};
      doc.viewport.zoom=Math.min(doc.viewport.zoom,1100/(1970+offset),660/(1500+46*(count-2)));
    }else doc.viewport.zoom=Math.min(doc.viewport.zoom,1100/(1970+offset),560/(rows*410));
  }else if(images.length!==mode+1 || (!mode && audio.length!==1)) throw Error("请检查模板图片与音频连线");
  if(mode===0 && media){
    const face=nodes.find(n=>n.type==="remote-imageNode" && n.data.label?.includes("高清正脸") && !images.includes(n));
    if(facePath){
      if(!face)throw Error("单人说话模板缺少可选高清正脸节点");
      const first=doc.edges.findIndex((e:any)=>e.source===images[0].id && e.sourceHandle==="image");
      if(first<0)throw Error("请检查单人说话主图连线");
      doc.edges.splice(first+1,0,{...doc.edges[first],id:crypto.randomUUID(),source:face.id});
      images.push(face);
      media=[media[0],facePath,media[1]];
      face.data.label="高清正脸 · <Picture 2>";
    }else if(face)face.data.outputs={};
  }
  if(mode!==1 && media && !media[media.length-1]){
      doc.edges=doc.edges.filter((e:any)=>e.source!==audio[0].id&&e.target!==audio[0].id);
      nodes.splice(nodes.indexOf(audio[0]),1);audio.length=0;
    }
  const audioId=audio[0]?.id;
  const slots=mode===1?images:[...images,...audio];
  const dir=path.dirname(WS_ROOT+"/"+dest);
  fs.mkdirSync(dir,{recursive:true});
  if(fs.realpathSync(dir)!==dir)throw Error("输出目录无效");
  const created:string[]=[];
  const ids=new Map(nodes.map(n=>[n.id,crypto.randomUUID()]));
  try {
    for(const n of nodes){
      const d=n.data, id=ids.get(n.id)!;
      function copy(root:string,rel:string,name:string){
        const target="assets/"+id+"/"+name;
        fs.mkdirSync(WS_ROOT+"/assets/"+id);
        created.push(WS_ROOT+"/assets/"+id);
        fs.copyFileSync(file(root,rel),WS_ROOT+"/"+target,fs.constants.COPYFILE_EXCL);
        return target;
      }
      if(n.type==="remote-textNode"){
        d.textPath=copy(WS_ROOT,d.textPath,"content.md");
        if(mode===2){
          const destPath=WS_ROOT+"/"+d.textPath;
          if(d.label==="✎ 动态 ① · 图片对应"){
            let body=fs.readFileSync(destPath,"utf8").trimEnd();
            for(let i=1;i<=images.length;i++)if(!body.includes("<Picture "+i+">"))
              body+="\n<Picture "+i+">：";
            fs.writeFileSync(destPath,body);
          }
        }
      }
      if(n.type==="remote-videoGenerationNode"){
        d.outputs={};delete d.mediaTask;
        if(mode!==1 && audioId && seconds>0 && doc.edges.some((e:any)=>e.source===audioId && e.target===n.id)){
          let frames=39;while(frames<362 && frames<Math.ceil((seconds+.5)*24))frames+=17;
          d.duration=Math.min(15,Math.ceil(frames/24));d.other={...d.other,duration_mode:"seconds",length_frames:0};
        }
      }
      if(["remote-imageNode","remote-audioNode"].includes(n.type)){
        const key=n.type==="remote-imageNode"?"image":"audio";
        const replacement=media && slots.includes(n);
        const rel=replacement?media![slots.indexOf(n)]:d.outputs?.[key]?.value?.url;
        if(rel || replacement){
          const ext=path.extname(String(rel)).toLowerCase();
          const mime:Record<string,string>={".jpg":"image/jpeg",".jpeg":"image/jpeg",".png":"image/png",".webp":"image/webp",".gif":"image/gif",".wav":"audio/wav",".mp3":"audio/mpeg",".m4a":"audio/mp4",".aac":"audio/aac",".flac":"audio/flac",".ogg":"audio/ogg"};
          if(!mime[ext]?.startsWith(key+"/"))throw Error("请补齐正确类型的素材");
          const url=copy(replacement?"/app/data/assets":WS_ROOT,rel,key+ext);
          d.outputs={[key]:{dataType:key.toUpperCase(),value:{url,mimeType:mime[ext]}}};
        }
      }
      n.id=id;delete n.selected; n.initialized=false;
    }
    for(const e of doc.edges){e.id=crypto.randomUUID();e.source=ids.get(e.source);e.target=ids.get(e.target);if(!e.source||!e.target)throw Error("模板连线无效")}
    if(mode===2||mode===0){
      const inputs=doc.edges.filter((e:any)=>images.some(n=>n.id===e.source)||audio.some(n=>n.id===e.source));
      const target=nodes.find(n=>n.id===inputs[0].target);
      if(!target||inputs.some((e:any)=>e.target!==target.id))throw Error("多图参考必须连接同一个视频节点");
      const ordered=[...inputs,...doc.edges.filter((e:any)=>e.target===target.id&&e.sourceHandle==="text")];
      target.data.referenceOrder={in:ordered.map(e=>encodeURIComponent(JSON.stringify([e.source,e.sourceHandle])))};
    }
    fs.writeFileSync(WS_ROOT+"/"+dest,JSON.stringify(doc,null,2),{flag:"wx"});
  } catch(err){for(const p of created)fs.rmSync(p,{recursive:true,force:true});throw err}
}
function createArrangement(cmd:any){
  const key=String(cmd.requestId);
  if(!/^arr_[a-f0-9-]{36}$/.test(key)||quickAdjustResults[key])return;
  try{
    const mode=cmd.mode===2?2:cmd.mode===1?1:0, template=arrangeTemplates[mode];
    const stem=sanitizeCanvasStem(cmd.title||"")||template;
    const dir=WS_ROOT+"/编排画布";
    fs.mkdirSync(dir,{recursive:true});
    const seq=fs.readdirSync(dir).reduce((m,f)=>Math.max(m,Number(f.match(/^(\d{1,8})_/)?.[1]||0)),0)+1;
    const canvasPath="编排画布/"+String(seq).padStart(3,"0")+"_"+template+"_"+stem+".json";
    if(!Array.isArray(cmd.media)||(mode===2?(cmd.media.length<3||cmd.media.length>10):cmd.media.length!==2))throw Error("请补齐素材");
    arrangeCopy(mode,"模板画布/"+template+".json",canvasPath,cmd.media,Number(cmd.seconds),typeof cmd.face==="string"?cmd.face:"");
    quickAdjustResults[key]={ok:true,canvasPath,ts:Date.now()};
  }catch(e:any){quickAdjustResults[key]={ok:false,message:e.code==="ENOENT"?"模板或素材已移动，请检查后重试":e.message,ts:Date.now()}}
}

async function handleHistoryCommand(cmd: any) {
  const action = String(cmd.action || "");
  if (action === "history_arrange") { createArrangement(cmd); } else if (action === "history_mark_seen") {
    const id = String(cmd.id || "");
    if (id === "all") {
      for (const x of histItemsCache) histSeenSet.add(x.id);
      histLastMsg = "已全部标为已查看";
    } else if (id) {
      histSeenSet.add(id);
    }
    saveHistSeen();
    buildHistoryNow();
  } else if (action === "history_save_to_lib") {
    const p = String(cmd.path || "");
    const folder = String(cmd.folder || "@@EPISODE@@").replace(/[\\/:*?"<>|.]+/g, "").trim() || "@@EPISODE@@";
    const stem = sanitizeCustomName(cmd.name || "") || "未命名视频";
    if (!p || !isAllowedWsPath(p)) { histLastMsg = "路径不在允许目录"; buildHistoryNow(); writeSnapshot(); return; }
    const destDir = `${HIST_LIB_ROOT}/${folder}`;
    fs.mkdirSync(destDir, { recursive: true });
    const ext = inferExt(p);
    const dest = uniqueDestPath(destDir, stem, ext);
    fs.copyFileSync(p, dest);
    try {
      const c = asrCache[p];
      if (c) {
        const st = fs.statSync(dest);
        asrCache[dest] = { ...c, sig: `${st.size}_${Math.floor(st.mtimeMs)}`, updatedAt: Date.now() };
        saveAsrCache();
      }
    } catch {}
    histLastMsg = `已存入 ${folder}/${dest.split("/").pop()}`;
    buildHistoryNow();
  } else if (action === "history_quick_adjust") {
    handleQuickAdjustCommand(cmd);
    buildHistoryNow();
  } else if (action === "history_refresh") {
    buildHistoryNow();
    histLastMsg = "已刷新历史记录";
  }
  writeSnapshot();
}

for (const n of NODES) connectWs(n);
await Promise.allSettled(NODES.flatMap((n) => [pollQueue(n), pollStats(n)]));
writeSnapshot();

let statsTick = 0;
setInterval(async () => {
  statsTick++;
  await Promise.allSettled(NODES.map((n) => pollQueue(n)));
  if (statsTick % 4 === 0) {
    await Promise.allSettled(NODES.map((n) => pollStats(n)));
  }
  writeSnapshot();
}, 2500);

console.log("[comfy_hud_poller] started, writing to", OUT_PATH);


const CMD_PATH = "/app/data/assets/_comfy_hud_cmd.json";
const NODE_BY_ID = new Map(NODES.map((n) => [n.id, n]));
async function processHudCommand() {
  try {
    if (!fs.existsSync(CMD_PATH)) return;
    const raw = fs.readFileSync(CMD_PATH, "utf8");
    try { fs.unlinkSync(CMD_PATH); } catch {}
    const cmd = JSON.parse(raw);
    if (String(cmd.action || "").startsWith("asr_")) { await handleAsrCommand(cmd); return; }
    if (String(cmd.action || "").startsWith("history_")) { await handleHistoryCommand(cmd); return; }
    const n = NODE_BY_ID.get(String(cmd.nodeId || ""));
    if (!n) return;
    const st = states.get(n.id)!;
    if (cmd.action === "interrupt") {
      const pid = String(cmd.promptId || st.promptId || "");
      if (pid) {
        try {
          await fetch(`${n.url}/queue`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ delete: [pid] }),
            signal: AbortSignal.timeout(4000),
          });
        } catch {}
      }
      try {
        await fetch(`${n.url}/interrupt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(pid ? { prompt_id: pid } : {}),
          signal: AbortSignal.timeout(4000),
        });
      } catch {}
      st.lastEvent = "已从监控点击停止";
      await pollQueue(n);
      writeSnapshot();
    } else if (cmd.action === "clear_pending") {
      try {
        await fetch(`${n.url}/queue`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ clear: true }),
          signal: AbortSignal.timeout(4000),
        });
      } catch {}
      st.lastEvent = "已清空排队";
      await pollQueue(n);
      writeSnapshot();
    }
  } catch (e: any) {
    console.error("[hud cmd err]", e?.message || e);
  }
}
setInterval(() => { void processHudCommand(); }, 600);


const leases = new Map<string, {url:string, committed:number, expires:number}>();
const lastPicked = new Map<string, number>();
let serial = 0;
function sweepLeases(now:number) {
  for (const [id,l] of leases) if (l.expires <= now) leases.delete(id);
}
setInterval(() => sweepLeases(Date.now()), 10000);
const leaseServer = Bun.serve({
  hostname:"127.0.0.1", port:19437, maxRequestBodySize:32768,
  async fetch(req) {
    if (new URL(req.url).pathname !== "/leases") return new Response(null,{status:404});
    if (req.method === "GET") return Response.json({active:[...leases.values()].filter(l=>!l.committed).length, serial});
    if (req.method !== "POST" || req.headers.get("content-type") !== "application/json") return new Response(null,{status:400});
    const {op,id,scores,key,details,url:runUrl} = await req.json().catch(()=>null) || {};
    if (!id || typeof id !== "string") return new Response(null,{status:400});
    if(op==="execution"){
      recordRun(id,runUrl,key,details);
      return Response.json({ok:true});
    }
    // No awaits between reading the shared scores and recording the winner.
    const now = Date.now();
    sweepLeases(now);
    const old = leases.get(id);
    if (op === "take" && Array.isArray(scores) && scores.length) {
      if (old) return Response.json({url:old.url});
      let winner = "", best = Infinity, tie = Infinity;
      for (const {url,load,at} of scores) {
        if (typeof url !== "string" || !Number.isFinite(load) || !Number.isFinite(at)) continue;
        let cost = load;
        for (const l of leases.values()) {
          // A probe started before /prompt returned may have missed that job.
          if (l.url === url && (!l.committed || at <= l.committed)) cost++;
        }
        const age = lastPicked.get(url) || 0;
        if (cost < best || (cost === best && age < tie)) {
          winner = url; best = cost; tie = age;
        }
      }
      if (!winner) return new Response(null,{status:400});
      leases.set(id,{url:winner,committed:0,expires:now+600000});
      lastPicked.set(winner,++serial);
      return Response.json({url:winner});
    }
    if (op === "commit" && old) {
      old.committed = now;
      old.expires = now + 10000;
    } else if (op === "release" && !old?.committed) leases.delete(id);
    return Response.json({ok:true});
  }
});
