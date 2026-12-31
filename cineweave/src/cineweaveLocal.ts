// 本地生产栈 · CineWeave 媒体供应商 cineweaveLocal v1.5.0（12-26）
//
// v1.5.0 升级（支持三套纯真人+保运镜方案全走 CineWeave）：
//   - 新增图像模型 flux-t2i-liveaction（Flux.1-dev-fp8 1344x768 纯真人文生图，0 动画像素污染）
//   - h3-r2v 支持可选 firstFrame / lastFrame（方案 1：纯真人双关键帧锚定）
//   - h3-r2v 原生支持 videos[0] + other.video_mode：
//       * "ref_video"  （方案 2：MiniMaxH3ReferenceToVideo ref_videos <Video 1> 动作/运镜迁移）
//       * "controlnet" （方案 3：ModelPatchLoader + MiniMaxH3FunControlNetApply 几何控制视频逐帧锁运镜）
//   - 延续 v1.3.0：跨机（主节点+辅助节点）实时队列感知调度 + 自动故障转移 + ref_image_size="match"

type MediaInput =
  | { type: "url"; url: string; mimeType?: string; name?: string }
  | { type: "base64"; data: string; mimeType?: string; name?: string }
  | { type: "binary"; data: Uint8Array; mimeType?: string; name?: string };

type MediaAsset = {
  mediaType: "image" | "video" | "audio";
  type: "binary";
  data: Uint8Array;
  mimeType: string;
};

type ToolCtx = {
  queryFetch?: any;
  config: Record<string, unknown>;
  signal?: AbortSignal;
  tool: {
    fetch: any;
    hash: any;
    errorMessage: (value: unknown) => string;
    audio: { convert: (input: Uint8Array, options: any) => Promise<{ data: Uint8Array; mimeType: string }> };
  };
};

// ===== 模型文件（ComfyUI 侧就位）=====
const REF2VA = "minimax_h3_ref2va_pruned-Q4_K.gguf";
const H3CLIP = "qwen3vl_32b_minimax_h3-Q4_K_M.gguf";
const VVAF = "minimax_h3_video_vae_fp16.safetensors";
const AVAE = "minimax_h3_audio_vae_fp32.safetensors";
const FLUX_T2I_UNET = "flux1-dev-fp8.safetensors";
const T5 = "t5xxl_fp8_e4m3fn.safetensors";
const CLIPL = "clip_l.safetensors";
const AEVAE = "ae.safetensors";
const H3_LORA = "minimax_h3_ref2v_turbo_fusion_8step_v1.0_lite_r32_pruned_comfyui.safetensors";
const H3_CONTROLNET_PATCH = "minimax_h3_fun_controlnet_union_pruned_bf16.safetensors";

// ===== 端点与常量 =====
const STUDIO_DEFAULT = "http://@@GATEWAY@@:8000";
const COMFY_DEFAULT = "http://@@GATEWAY@@:8188";
const GPU2_H3 = "http://@@GATEWAY@@:9102";
const H3_MAX_DEFAULT = "http://@@GATEWAY@@:8188,http://@@GATEWAY@@:9104,http://@@GATEWAY@@:9108,http://@@SECONDARY@@:8188,http://@@GATEWAY@@:9102";
const FLUX_T2I_STEPS = 20;
const H3_TURBO_STEPS = 8;
const H3_MAX_STEPS = 20;
const DEFAULT_SEED = 2616623748;
const MAX_H3_REFS = 9;
const W = 1344;
const H = 768;
const MAX_LEN = 362;
const MIN_LEN = 39;


// ===== helpers =====
function otherOf(request: any): Record<string, unknown> {
  const value = request?.other;
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function checkOther(other: Record<string, unknown>, allowed: string[]) {
  const unknown = Object.keys(other).filter(key => !allowed.includes(key));
  if (unknown.length) throw new Error(`不支持的自定义参数：${unknown.join("、")}`);
}

function readNumber(other: Record<string, unknown>, key: string, fallback: number) {
  const raw = other[key];
  if (raw === undefined || raw === null || raw === "") return fallback;
  const value = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(value)) throw new Error(`参数 ${key} 必须是数字`);
  return value;
}

function readBool(other: Record<string, unknown>, key: string, fallback: boolean) {
  const raw = other[key];
  if (raw === undefined || raw === null || raw === "") return fallback;
  if (typeof raw === "boolean") return raw;
  if (typeof raw === "string") return raw.toLowerCase() !== "false" && raw !== "0";
  return Boolean(raw);
}

function readSeed(other: Record<string, unknown>) {
  const value = Math.floor(readNumber(other, "seed", DEFAULT_SEED));
  if (value >= 0) {
    if (value > Number.MAX_SAFE_INTEGER) throw new Error("seed 超出允许范围");
    return value;
  }
  return 1 + Math.floor(Math.random() * 2147483646);
}

function newId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e9).toString(36)}`;
}

function combinedSignal(ctx: ToolCtx, timeoutMs: number) {
  const timeout = AbortSignal.timeout(timeoutMs);
  return ctx.signal ? AbortSignal.any([timeout, ctx.signal]) : timeout;
}

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error("请求已取消或超时"));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error("请求已取消或超时"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

async function errorBody(ctx: ToolCtx, response: any) {
  let text = "";
  try {
    text = await response.text();
  } catch {
    text = "";
  }
  if (!text) return "";
  const safe = ctx.tool.errorMessage ? ctx.tool.errorMessage(text) : text;
  return String(safe).slice(0, 1000);
}

async function downloadBytes(ctx: ToolCtx, url: string, signal: AbortSignal, fallbackMime: string) {
  signal.throwIfAborted();
  const response = await ctx.tool.fetch(url, { signal });
  if (!response.ok) {
    const detail = await errorBody(ctx, response);
    throw new Error(`下载生成结果失败（HTTP ${response.status}）${detail ? "：" + detail : ""}`);
  }
  const headerMime = String(response.headers.get("content-type") || "").split(";")[0].trim();
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.byteLength) throw new Error("生成结果为空");
  const mimeType = headerMime && headerMime !== "application/octet-stream" ? headerMime : fallbackMime;
  return { bytes, mimeType };
}

function configUrls(ctx: ToolCtx, key: string, fallback: string): string[] {
  const value = ctx.config[key];
  const raw = typeof value === "string" && value.trim() ? value : fallback;
  return raw.split(",").map(s => s.trim().replace(/\/+$/, "")).filter(Boolean);
}

async function probeQueueLoad(ctx: ToolCtx, baseUrl: string): Promise<number> {
  try {
    const timeout = AbortSignal.timeout(4000);
    const [res,stats] = await Promise.all([
      ctx.tool.fetch(`${baseUrl}/queue`, { signal: timeout }),
      baseUrl===GPU2_H3 ? ctx.tool.fetch(`${baseUrl}/system_stats`, {signal:timeout}) : null,
    ]);
    if (stats) {
      const device = stats.ok ? (await stats.json()).devices?.[0] : null;
      // ComfyUI counts unused torch pool bytes in vram_free. Account for its reusable weights once.
      const capacity = Number(device?.vram_free) + Math.max(0,Number(device?.torch_vram_total||0)-Number(device?.torch_vram_free||0));
      if (!(capacity >= 10 * 1024 ** 3)) return 9999;
    }
    if (!res.ok) return 9999;
    const q: any = await res.json();
    const running = Array.isArray(q?.queue_running) ? q.queue_running.length : 0;
    const pending = Array.isArray(q?.queue_pending) ? q.queue_pending.length : 0;
    return running + pending;
  } catch {
    return 9999;
  }
}

async function leaseRequest(ctx: ToolCtx, body: any) {
  const send = body.op === "take" ? ctx.tool.fetch : (ctx.queryFetch || ctx.tool.fetch);
  const isExec = body.op === "execution";
  const configuredLease = String((ctx.config as any)?.leaseUrl || "").trim().replace(/\/+$/, "");
  const leaseUrl = isExec
    ? "http://127.0.0.1:19437/leases"
    : (configuredLease || "http://127.0.0.1:19437/leases");
  const payload = isExec ? body : { ...body, owner: String((ctx.config as any)?.leaseOwner || "cineweave") };
  const res = await send(leaseUrl, {
    method:"POST", headers:{"content-type":"application/json"},
    body:JSON.stringify(payload), signal:AbortSignal.timeout(1500)
  });
  if (!res.ok) throw new Error("预占服务 HTTP " + res.status);
  return res.json();
}

async function runWithFailover<T>(ctx: ToolCtx, urls: string[], fn: (base: string, accepted: () => Promise<void>) => Promise<T>): Promise<T> {
  const remaining = new Set(urls);
  let lastErr: unknown = new Error("没有可用的 ComfyUI 节点");
  while (remaining.size) {
    ctx.signal?.throwIfAborted();
    let scores = await Promise.all([...remaining].map(async url => ({
      url, at: Date.now(), load: urls.length === 1 || (remaining.size===1 && url!==GPU2_H3) ? 0 : await probeQueueLoad(ctx,url)
    })));
    ctx.signal?.throwIfAborted();
    // This shared 3090 should not accumulate a local backlog during automatic dispatch.
    if (urls.length > 1 && scores.some(s=>s.url===GPU2_H3 && s.load>0)) {
      remaining.delete(GPU2_H3);
      scores=scores.filter(s=>s.url!==GPU2_H3);
      if(!scores.length)break;
    }
    const id = newId("lease");
    let base: string, reserved = false, submitted = false;
    const finish = async (op: string) => {
      try { await leaseRequest(ctx,{op,id}); } catch { /* TTL handles lost responses */ }
    };
    try {
      base = (await leaseRequest(ctx,{op:"take",id,scores})).url;
      if (!remaining.has(base)) throw new Error("无效调度结果");
      reserved = true;
    } catch (leaseErr) {
      await finish("release");
      ctx.signal?.throwIfAborted();
      const configuredLease = String((ctx.config as any)?.leaseUrl || "").trim();
      if (configuredLease && !/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/i.test(configuredLease)) {
        throw new Error("共享 GPU 预占协调器不可用，已阻止任务以避免与生产环境冲突：" + String(leaseErr));
      }
      const min = Math.min(...scores.map(s=>s.load));
      const ties = scores.filter(s=>s.load === min);
      base = ties[Math.floor(Math.random()*ties.length)].url;
    }
    remaining.delete(base);
    try {
      ctx.signal?.throwIfAborted();
      return await fn(base,async () => {
        submitted = true;
        if (reserved) await finish("commit");
      });
    } catch (err) {
      lastErr = err;
      if (ctx.signal?.aborted || String(err).includes("已取消")) throw err;
    } finally {
      if (reserved && !submitted) await finish("release");
    }
  }
  throw lastErr;
}

// ===== 实时进度文件（供 HUD 读取 X/20 步进）=====
const LIVE_PROG_FILE = "/app/data/comfy_live_progress.json";
const STAGE_LABELS: Record<string, string> = {
  LoadImage: "读取输入图片",
  LoadAudio: "读取参考音频",
  UnetLoaderGGUF: "加载 H3 视频模型",
  UnetLoaderGGUFMultiGPU: "加载 H3 视频模型(双卡)",
  CLIPLoaderGGUF: "加载语义理解模型",
  CLIPLoaderGGUFMultiGPU: "加载语义理解模型(双卡)",
  CLIPLoaderGGUFDisTorch2MultiGPU: "加载语义理解模型(双卡分片)",
  VAELoader: "加载 VAE",
  MiniMaxH3ReferenceToVideo: "编码参考图/音/文本",
  MiniMaxH3AddGuide: "绑定首尾帧/原声轨",
  SamplerCustomAdvanced: "AI 采样生成中",
  KSampler: "AI 采样生成中",
  VAEDecode: "解码视频帧",
  VAEDecodeAudio: "解码音频轨",
  CreateVideo: "封装视频流",
  SaveVideo: "保存 MP4",
};
let _lpWriteTimer: any = null;
const _lpCache: Record<string, any> = {};
function reportLiveProgress(promptId: string, patch: Record<string, any> | null) {
  try {
    if (!promptId) return;
    if (patch === null) {
      delete _lpCache[promptId];
    } else {
      const prev = _lpCache[promptId] || {};
      _lpCache[promptId] = { ...prev, ...patch, updatedAt: Date.now() };
    }
    if (_lpWriteTimer) return;
    _lpWriteTimer = setTimeout(() => {
      _lpWriteTimer = null;
      try {
        const b: any = (globalThis as any).Bun;
        if (!b?.write) return;
        const tmp = LIVE_PROG_FILE + ".tmp";
        b.write(tmp, JSON.stringify(_lpCache)).then(() => {
          import("node:fs").then((fs) => {
            try { fs.renameSync(tmp, LIVE_PROG_FILE); } catch {}
          }).catch(() => {});
        }).catch(() => {});
      } catch {}
    }, 300);
  } catch {}
}

type MultiStreamProfile = "primary" | "gpu4" | "secondary";

function adaptWorkflowForMultiStream(wf: Record<string, any>, profile: MultiStreamProfile): Record<string, any> {
  // Clone so failover to other nodes keeps the original GGUF workflow untouched
  const out = JSON.parse(JSON.stringify(wf));
  const hasLoraOrCn = Boolean(out.lora || out.cn_apply || out.cn_patch);
  if (out.unet?.class_type === "UnetLoaderGGUF" && out.clip?.class_type === "CLIPLoaderGGUF" && !hasLoraOrCn) {
    const isCu130 = profile === "primary" || profile === "gpu4";
    const isPrimaryProfile = profile === "primary";
    const isSecondaryProfile = profile === "secondary";
    const rawUnet = String(out.unet?.inputs?.unet_name ?? "");
    const unetName = (isPrimaryProfile && rawUnet.includes("fl2va"))
      ? "minimax_h3_fl2va_pruned_int8_convrot.safetensors"
      : "minimax_h3_ref2va_pruned_int8_convrot.safetensors";
    out.hms_gpus = {
      class_type: "H3MSGPUSet",
      inputs: { gpus: "0,1", exclude: "", shares: "", min_free_vram_gb: 0.0, max_gpus: 2 },
    };
    out.unet = {
      class_type: "UNETLoader",
      inputs: { unet_name: unetName, weight_dtype: "default" },
    };
    let msModelSrc: [string, number] = ["unet", 0];
    if (isCu130) {
      out.hms_bsa = {
        class_type: "BlockSparseAttention",
        inputs: {
          model: ["unet", 0],
          selection: "sol-attn",
          "selection.tau": 1.3,
          start_percent: 0.0,
          end_percent: 1.0,
          dense_blocks: "",
          min_tokens: 12288,
          extra_tokens: 256,
          sink_conditioning: "exact_kv_and_rows",
          verbose: true,
        },
      };
      msModelSrc = ["hms_bsa", 0];
    }
    const useWeightCache = isPrimaryProfile || isSecondaryProfile;
    out.hms_ms = {
      class_type: "H3MultiStream",
      inputs: {
        model: msModelSrc,
        enabled: true,
        second_gpu: -1,
        exchange: "host",
        exchange_chunks: 8,
        sparse_attention: isCu130,
        dynamic_vram: "keep",
        vram_block_cache: false,
        vram_reserve_gb: 2.0,
        sparse_vsa: false,
        weight_cache: useWeightCache,
        cache_ram_reserve_gb: isSecondaryProfile ? 24.0 : 20.0,
        gpus: ["hms_gpus", 0],
      },
    };
    out.clip = {
      class_type: "CLIPLoader",
      inputs: { clip_name: "qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors", type: "minimax", device: "default" },
    };
    if (isPrimaryProfile) {
      out.hms_te_cache = {
        class_type: "H3MSTextEncoderCache",
        inputs: {
          clip: ["clip", 0],
          enabled: true,
          weight_cache: true,
          cond_cache_entries: 64,
          cache_ram_reserve_gb: 20.0,
        },
      };
    }
    if (out.vvae?.class_type === "VAELoader") {
      out.vvae = {
        class_type: "VAELoader",
        inputs: { vae_name: "minimax_h3_video_vae_int8_convrot.safetensors" },
      };
      out.hms_vsplit = {
        class_type: "H3MSVAESplitDecode",
        inputs: { vae: ["vvae", 0], enabled: true, second_gpu: -1, gpus: ["hms_gpus", 0], max_gpus: 2 },
      };
    }
    // Re-point consumers
    for (const [k, node] of Object.entries(out) as [string, any][]) {
      if (k === "hms_bsa" || k === "hms_ms" || k === "hms_te_cache" || k === "hms_vsplit" || !node?.inputs) continue;
      for (const [ik, iv] of Object.entries(node.inputs)) {
        if (Array.isArray(iv) && iv.length === 2) {
          if (iv[0] === "unet" && iv[1] === 0) node.inputs[ik] = ["hms_ms", 0];
          else if (out.hms_te_cache && iv[0] === "clip" && iv[1] === 0) node.inputs[ik] = ["hms_te_cache", 0];
          else if (out.hms_vsplit && iv[0] === "vvae" && iv[1] === 0) node.inputs[ik] = ["hms_vsplit", 0];
        }
      }
    }
    return out;
  }
  // secondary fallback for LoRA/ControlNet workflows: DisTorch2 GGUF
  if (profile === "secondary") {
    if (out.unet?.class_type === "UnetLoaderGGUF") {
      out.unet = { class_type: "UnetLoaderGGUFMultiGPU", inputs: { ...out.unet.inputs, device: "cuda:0" } };
    }
    if (out.clip?.class_type === "CLIPLoaderGGUF") {
      out.clip = {
        class_type: "CLIPLoaderGGUFDisTorch2MultiGPU",
        inputs: { ...out.clip.inputs, device: "cuda:1", virtual_vram_gb: 6.0, donor_device: "cuda:0", eject_models: true },
      };
    }
  }
  return out;
}

async function cancelComfyPrompt(ctx: ToolCtx, baseUrl: string, promptId: string) {
  const s1 = AbortSignal.timeout(4000);
  try {
    await ctx.tool.fetch(`${baseUrl}/queue`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ delete: [promptId] }),
      signal: s1,
    });
  } catch {}
  try {
    await ctx.tool.fetch(`${baseUrl}/interrupt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt_id: promptId }),
      signal: AbortSignal.timeout(4000),
    });
  } catch {}
}

// ===== ComfyUI 交互 =====
function executionData(w:any){
  const model=w.unet?.inputs?.unet_name;
  return {model,clip:w.clip?.inputs?.clip_name,vae:w.vvae?.inputs?.vae_name,
    seed:w.noise?.inputs?.noise_seed,frames:w.r2v?.inputs?.length,steps:w.sched?.inputs?.steps,
    turbo:Object.values(w).some((n:any)=>/lora/i.test(n.class_type)&&/turbo/i.test(n.inputs?.lora_name||""))};
}

async function comfyRun(
  ctx: ToolCtx,
  baseUrl: string,
  workflow: Record<string, any>,
  outputNodeId: string,
  kind: "image" | "video" | "audio",
  timeoutMs: number,
  accepted: () => Promise<void>,
): Promise<MediaAsset[]> {
  const signal = combinedSignal(ctx, timeoutMs);
  signal.throwIfAborted();
  const isSecondary = baseUrl.includes("@@SECONDARY@@") || baseUrl.includes(":8193");
  const isPrimary = !isSecondary && (baseUrl.includes("@@GATEWAY@@:8188") || baseUrl.includes("127.0.0.1:8188") || baseUrl.includes("localhost:8188") || baseUrl.includes(":8188"));
  const isGpu4 = baseUrl.includes(":9104");
  const runWf = isPrimary ? adaptWorkflowForMultiStream(workflow, "primary") : (isGpu4 ? adaptWorkflowForMultiStream(workflow, "gpu4") : (isSecondary ? adaptWorkflowForMultiStream(workflow, "secondary") : workflow));
  const clientId = newId("cineweavelocal");

  // Open WS with the exact same clientId BEFORE submitting so we receive private X/20 progress events
  let ws: any = null;
  let promptId = "";
  const nodeTypes: Record<string, string> = {};
  for (const [k, v] of Object.entries(runWf) as [string, any][]) {
    if (v && typeof v.class_type === "string") nodeTypes[k] = v.class_type;
  }
  try {
    const wsUrl = baseUrl.replace(/^http/i, "ws") + `/ws?clientId=${encodeURIComponent(clientId)}`;
    ws = new WebSocket(wsUrl);
    ws.onmessage = (ev: any) => {
      if (typeof ev?.data !== "string") return;
      let msg: any;
      try { msg = JSON.parse(ev.data); } catch { return; }
      const d = msg?.data || {};
      const pid = String(d.prompt_id || promptId || "");
      if (!pid || (promptId && pid !== promptId)) return;
      if (msg.type === "executing") {
        const nid = d.node ? String(d.node) : "";
        if (!nid) return;
        const ct = nodeTypes[nid] || "";
        const stage = STAGE_LABELS[ct] || ct || `节点 ${nid}`;
        reportLiveProgress(pid, { stage, ...(stage.includes("采样") ? {} : { step: 0, maxStep: 0 }) });
      } else if (msg.type === "progress" && Number(d.max) > 0) {
        const nid = d.node ? String(d.node) : "";
        const ct = nodeTypes[nid] || "";
        reportLiveProgress(pid, { step: Number(d.value || 0), maxStep: Number(d.max), stage: STAGE_LABELS[ct] || "AI 采样生成中" });
      } else if (msg.type === "progress_state" && d.nodes && typeof d.nodes === "object") {
        for (const [nid, info] of Object.entries(d.nodes) as [string, any][]) {
          if (info?.state === "running") {
            const ct = nodeTypes[nid] || "";
            reportLiveProgress(pid, {
              stage: STAGE_LABELS[ct] || ct || "运行中",
              ...(Number(info.max) > 0 ? { step: Number(info.value || 0), maxStep: Number(info.max) } : {}),
            });
            break;
          }
        }
      }
    };
  } catch {}

  const submit = await ctx.tool.fetch(`${baseUrl}/prompt`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: runWf, client_id: clientId }),
    signal,
  });
  if (!submit.ok) {
    try { ws?.close(); } catch {}
    const detail = await errorBody(ctx, submit);
    throw new Error(`ComfyUI 提交工作流失败（HTTP ${submit.status}）${detail ? "：" + detail : ""}`);
  }
  const submitted: any = await submit.json();
  if (submitted?.node_errors && Object.keys(submitted.node_errors).length) {
    try { ws?.close(); } catch {}
    throw new Error("ComfyUI 工作流校验失败：" + JSON.stringify(submitted.node_errors).slice(0, 1000));
  }
  promptId = submitted?.prompt_id;
  if (typeof promptId !== "string" || !promptId) {
    try { ws?.close(); } catch {}
    throw new Error("ComfyUI 未返回 prompt_id");
  }
  await accepted();
  reportLiveProgress(promptId, { stage: "已提交到队列", step: 0, maxStep: 0 });

  // Wire true remote cancellation when user clicks Stop in CineWeave!
  let cancelledRemote = false;
  const onAbort = () => {
    if (cancelledRemote) return;
    cancelledRemote = true;
    reportLiveProgress(promptId, null);
    void cancelComfyPrompt(ctx, baseUrl, promptId);
  };
  signal.addEventListener("abort", onAbort, { once: true });

  let result: any;
  try {
    while (true) {
      signal.throwIfAborted();
      await sleep(2500, signal);
      const poll = await ctx.tool.fetch(`${baseUrl}/history/${encodeURIComponent(promptId)}`, { signal });
      if (!poll.ok) {
        const detail = await errorBody(ctx, poll);
        throw new Error(`查询 ComfyUI 任务失败（HTTP ${poll.status}）${detail ? "：" + detail : ""}`);
      }
      const history: any = await poll.json();
      const entry = history?.[promptId];
      if (!entry) continue;
      const status = String(entry?.status?.status_str || "");
      if (status === "error") {
        const messages = entry?.status?.messages ?? [];
        const interrupted = Array.isArray(messages) && messages.some((m: any) => Array.isArray(m) && m[0] === "execution_interrupted");
        if (interrupted) {
          throw new Error("任务已取消（ComfyUI execution_interrupted）");
        }
        throw new Error("ComfyUI 生成失败：" + JSON.stringify(messages).slice(0, 1200));
      }
      const outputs = entry?.outputs?.[outputNodeId];
      if (outputs) {
        result = outputs;
        break;
      }
      if (status === "success") throw new Error("ComfyUI 已完成但缺少目标输出节点 " + outputNodeId);
    }
  } finally {
    signal.removeEventListener("abort", onAbort);
    reportLiveProgress(promptId, null);
    try { ws?.close(); } catch {}
  }

  let item: any;
  if (kind === "image") item = result?.images?.[0];
  else if (kind === "video") item = result?.videos?.[0] ?? result?.images?.[0] ?? result?.gifs?.[0];
  else item = result?.audio?.[0] ?? result?.images?.[0];
  if (!item?.filename) throw new Error("ComfyUI 输出缺少文件名");

  const query = new URLSearchParams({
    filename: String(item.filename),
    subfolder: String(item.subfolder ?? ""),
    type: String(item.type ?? "output"),
  });
  const fallbackMime = kind === "image" ? "image/png" : kind === "video" ? "video/mp4" : "audio/wav";
  const downloaded = await downloadBytes(ctx, `${baseUrl}/view?${query.toString()}`, signal, fallbackMime);
  if(kind==="video" && runWf.r2v){
    try {
      const key=downloaded.bytes.length+"-"+String(ctx.tool.hash(downloaded.bytes));
      await leaseRequest(ctx,{op:"execution",id:promptId,url:baseUrl,key,details:executionData(runWf)});
    } catch { /* Metadata failure must never resubmit a completed generation. */ }
  }
  return [{ mediaType: kind, type: "binary", data: downloaded.bytes, mimeType: downloaded.mimeType }];
}

async function materializeMedia(ctx: ToolCtx, input: MediaInput, signal: AbortSignal, defaultMime: string) {
  let mimeType = input.mimeType || defaultMime;
  let bytes: any;
  if (input.type === "base64") {
    const data = String(input.data || "").replace(/^data:[^;,]+;base64,/, "");
    bytes = Buffer.from(data, "base64");
  } else if (input.type === "binary") {
    bytes = Buffer.from(input.data);
  } else if (input.type === "url") {
    signal.throwIfAborted();
    const response = await ctx.tool.fetch(input.url, { signal });
    if (!response.ok) throw new Error(`读取素材失败（HTTP ${response.status}）`);
    mimeType = input.mimeType || String(response.headers.get("content-type") || "").split(";")[0].trim() || defaultMime;
    bytes = Buffer.from(await response.arrayBuffer());
  } else {
    throw new Error("素材格式无效");
  }
  if (!bytes?.length) throw new Error("素材为空");
  return { bytes, mimeType };
}

async function uploadComfyFile(ctx: ToolCtx, baseUrl: string, input: MediaInput, signal: AbortSignal, kind: "image" | "audio" | "video") {
  const defaultMime = kind === "image" ? "image/png" : kind === "video" ? "video/mp4" : "audio/wav";
  const material = await materializeMedia(ctx, input, signal, defaultMime);
  if (kind === "audio" && material.bytes.length > 8 * 1024 * 1024) {
    throw new Error(`参考音频过大（${(material.bytes.length / 1048576).toFixed(1)} MB）！MiniMax H3 只能接 3–15 秒的单句台词（通常 <2 MB），请先用 LosslessCut 截出对应这一句再上传，否则会爆显存报错。`);
  }
  const mime = material.mimeType || defaultMime;
  let ext: string;
  if (kind === "image") ext = mime === "image/jpeg" ? "jpg" : mime === "image/webp" ? "webp" : "png";
  else if (kind === "video") ext = mime.includes("webm") ? "webm" : "mp4";
  else ext = mime.includes("mpeg") ? "mp3" : mime.includes("flac") ? "flac" : "wav";
  const filename = `${newId("cineweave_input")}.${ext}`;
  const boundary = `----ToonflowBoundary${Date.now()}${Math.floor(Math.random() * 1e6)}`;
  const head = Buffer.from(
    `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="image"; filename="${filename}"\r\n` +
      `Content-Type: ${mime}\r\n\r\n`,
    "utf8",
  );
  const mid = Buffer.from(
    `\r\n--${boundary}\r\n` +
      `Content-Disposition: form-data; name="overwrite"\r\n\r\n` +
      `true\r\n--${boundary}--\r\n`,
    "utf8",
  );
  const body = Buffer.concat([head, material.bytes, mid]);
  let response: any = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    signal.throwIfAborted();
    response = await ctx.tool.fetch(`${baseUrl}/upload/image`, {
      method: "POST",
      headers: { "Content-Type": `multipart/form-data; boundary=${boundary}` },
      body,
      signal,
    });
    if (response.ok) break;
    if (![502, 503, 504].includes(response.status) || attempt === 2) break;
    await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
  }
  if (!response.ok) {
    const detail = await errorBody(ctx, response);
    throw new Error(`上传素材失败（HTTP ${response.status}）${detail ? "：" + detail : ""}`);
  }
  const json: any = await response.json();
  return json?.name || filename;
}

// ===== 工作流构建 =====
function fluxT2iWorkflow(prompt: string, seed: number, steps: number, width: number, height: number) {
  return {
    unet: { class_type: "UNETLoader", inputs: { unet_name: FLUX_T2I_UNET, weight_dtype: "default" } },
    clip: { class_type: "DualCLIPLoader", inputs: { clip_name1: CLIPL, clip_name2: T5, type: "flux", device: "default" } },
    vae: { class_type: "VAELoader", inputs: { vae_name: AEVAE } },
    pos: { class_type: "CLIPTextEncode", inputs: { clip: ["clip", 0], text: prompt } },
    guid: { class_type: "FluxGuidance", inputs: { conditioning: ["pos", 0], guidance: 3.5 } },
    neg: { class_type: "ConditioningZeroOut", inputs: { conditioning: ["pos", 0] } },
    lat: { class_type: "EmptySD3LatentImage", inputs: { width, height, batch_size: 1 } },
    ks: {
      class_type: "KSampler",
      inputs: {
        model: ["unet", 0], positive: ["guid", 0], negative: ["neg", 0], latent_image: ["lat", 0],
        seed, steps, cfg: 1.0, sampler_name: "euler", scheduler: "simple", denoise: 1.0,
      },
    },
    dec: { class_type: "VAEDecode", inputs: { samples: ["ks", 0], vae: ["vae", 0] } },
    save: { class_type: "SaveImage", inputs: { images: ["dec", 0], filename_prefix: "cineweave/toonflow_t2i" } },
  };
}


const STYLE90_DEFAULT_REF = "cineweave/ref_style90s.png";
const STYLE90_DEFAULT_PROMPT =
  "Authentic 1990s Japanese broadcast TV drama film still photograph, strictly photorealistic live-action, NOT anime, NOT modern DSLR, NOT HDR. " +
  "Muted slightly faded low-saturation 1990s Tokyo color palette, gently lifted matte blacks, soft overcast natural light, subtle 35mm optical soft-focus, fine natural film grain, warm nostalgic analog broadcast texture.";

function style90ConvertWorkflow(
  inputName: string,
  styleRefName: string,
  mode: "grade_mild" | "grade_full" | "flux_restyle",
  prompt: string,
  seed: number,
  denoise: number,
  colorStrength: number,
  steps: number,
) {
  const wf: Record<string, any> = {
    src: { class_type: "LoadImage", inputs: { image: inputName } },
    ref: { class_type: "LoadImage", inputs: { image: styleRefName } },
  };

  let cur: [string, number] = ["src", 0];

  if (mode === "flux_restyle") {
    const fullPrompt = prompt ? `${STYLE90_DEFAULT_PROMPT} ${prompt}` : STYLE90_DEFAULT_PROMPT;
    wf["unet"] = { class_type: "UNETLoader", inputs: { unet_name: FLUX_T2I_UNET, weight_dtype: "default" } };
    wf["clip"] = { class_type: "DualCLIPLoader", inputs: { clip_name1: CLIPL, clip_name2: T5, type: "flux", device: "default" } };
    wf["vae"] = { class_type: "VAELoader", inputs: { vae_name: AEVAE } };
    wf["pos"] = { class_type: "CLIPTextEncode", inputs: { clip: ["clip", 0], text: fullPrompt } };
    wf["guid"] = { class_type: "FluxGuidance", inputs: { conditioning: ["pos", 0], guidance: 3.5 } };
    wf["neg"] = { class_type: "ConditioningZeroOut", inputs: { conditioning: ["pos", 0] } };
    wf["enc"] = { class_type: "VAEEncode", inputs: { pixels: cur, vae: ["vae", 0] } };
    wf["ks"] = {
      class_type: "KSampler",
      inputs: {
        model: ["unet", 0], positive: ["guid", 0], negative: ["neg", 0], latent_image: ["enc", 0],
        seed, steps, cfg: 1.0, sampler_name: "euler", scheduler: "simple", denoise,
      },
    };
    wf["dec"] = { class_type: "VAEDecode", inputs: { samples: ["ks", 0], vae: ["vae", 0] } };
    cur = ["dec", 0];
  }

  const isFull = mode === "grade_full";
  const cmStrength = colorStrength > 0 ? colorStrength : (isFull ? 0.78 : (mode === "flux_restyle" ? 0.45 : 0.52));
  const downScale = isFull ? 0.58 : (mode === "flux_restyle" ? 0.80 : 0.72);
  const upScale = Number((1.0 / downScale).toFixed(4));
  const blurSigma = isFull ? 0.75 : 0.45;
  const contrastFactor = isFull ? 0.90 : 0.95;
  const brightFactor = isFull ? 1.04 : 1.02;
  const grainStrength = isFull ? 0.035 : 0.02;

  wf["cm"] = {
    class_type: "ColorMatch",
    inputs: { image_ref: ["ref", 0], image_target: cur, method: "mkl", strength: cmStrength, multithread: true },
  };
  wf["down"] = { class_type: "ImageScaleBy", inputs: { image: ["cm", 0], upscale_method: "bilinear", scale_by: downScale } };
  wf["up"] = { class_type: "ImageScaleBy", inputs: { image: ["down", 0], upscale_method: "bicubic", scale_by: upScale } };
  wf["blur"] = { class_type: "ImageBlur", inputs: { image: ["up", 0], blur_radius: 1, sigma: blurSigma } };
  wf["con"] = { class_type: "AdjustContrast", inputs: { images: ["blur", 0], factor: contrastFactor } };
  wf["bri"] = { class_type: "AdjustBrightness", inputs: { images: ["con", 0], factor: brightFactor } };
  wf["grain"] = { class_type: "ImageAddNoise", inputs: { image: ["bri", 0], seed, strength: grainStrength } };
  wf["save"] = { class_type: "SaveImage", inputs: { images: ["grain", 0], filename_prefix: "cineweave/toonflow_style90" } };
  return wf;
}

function videoStyle90Workflow(
  videoName: string,
  styleRefName: string,
  mode: "grade_mild" | "grade_full",
  colorStrength: number,
  seed: number,
) {
  const isFull = mode === "grade_full";
  const cmStrength = colorStrength > 0 ? colorStrength : (isFull ? 0.78 : 0.50);
  const downScale = isFull ? 0.58 : 0.72;
  const upScale = Number((1.0 / downScale).toFixed(4));
  const blurSigma = isFull ? 0.75 : 0.45;
  const contrastFactor = isFull ? 0.90 : 0.95;
  const brightFactor = isFull ? 1.04 : 1.02;
  const grainStrength = isFull ? 0.032 : 0.018;

  return {
    vid: { class_type: "LoadVideo", inputs: { file: videoName } },
    vcomps: { class_type: "GetVideoComponents", inputs: { video: ["vid", 0] } },
    ref: { class_type: "LoadImage", inputs: { image: styleRefName } },
    cm: { class_type: "ColorMatch", inputs: { image_ref: ["ref", 0], image_target: ["vcomps", 0], method: "mkl", strength: cmStrength, multithread: true } },
    down: { class_type: "ImageScaleBy", inputs: { image: ["cm", 0], upscale_method: "bilinear", scale_by: downScale } },
    up: { class_type: "ImageScaleBy", inputs: { image: ["down", 0], upscale_method: "bicubic", scale_by: upScale } },
    blur: { class_type: "ImageBlur", inputs: { image: ["up", 0], blur_radius: 1, sigma: blurSigma } },
    con: { class_type: "AdjustContrast", inputs: { images: ["blur", 0], factor: contrastFactor } },
    bri: { class_type: "AdjustBrightness", inputs: { images: ["con", 0], factor: brightFactor } },
    grain: { class_type: "ImageAddNoise", inputs: { image: ["bri", 0], seed, strength: grainStrength } },
    cvid: { class_type: "CreateVideo", inputs: { images: ["grain", 0], audio: ["vcomps", 1], fps: 24.0 } },
    save: { class_type: "SaveVideo", inputs: { video: ["cvid", 0], filename_prefix: "cineweave/toonflow_vid_style90", format: "auto", codec: "auto" } },
  };
}

function controlnetPreviewWorkflow(
  videoName: string,
  prep: "depth" | "mlsd" | "pose" | "pose_retarget",
  resolution: number,
  refImageName?: string,
) {
  const wf: Record<string, any> = {
    vid: { class_type: "LoadVideo", inputs: { file: videoName } },
    vcomps: { class_type: "GetVideoComponents", inputs: { video: ["vid", 0] } },
  };
  if (prep === "depth") {
    wf["prep"] = { class_type: "DepthAnythingV2Preprocessor", inputs: { image: ["vcomps", 0], ckpt_name: "depth_anything_v2_vitb.pth", resolution } };
  } else if (prep === "mlsd") {
    wf["prep"] = { class_type: "M-LSDPreprocessor", inputs: { image: ["vcomps", 0], score_threshold: 0.1, dist_threshold: 0.1, resolution } };
  } else if (prep === "pose_retarget") {
    const detInputs: Record<string, any> = {
      pose_images: ["vcomps", 0],
      score_threshold: 0.3,
      stick_width: 4,
      draw_body: true,
      body_keypoint_size: 4,
      draw_feet: true,
      draw_hands: true,
      hand_keypoint_size: 4,
      colorspace: "RGB",
      handle_not_detected: "repeat",
      draw_head: true,
    };
    if (refImageName) {
      wf["ref_pose"] = { class_type: "LoadImage", inputs: { image: refImageName } };
      detInputs.reference_pose_image = ["ref_pose", 0];
    }
    wf["prep"] = { class_type: "WanVideoUniAnimateDWPoseDetector", inputs: detInputs };
  } else {
    wf["prep"] = {
      class_type: "DWPreprocessor",
      inputs: {
        image: ["vcomps", 0], detect_hand: "enable", detect_body: "enable", detect_face: "disable",
        resolution, bbox_detector: "yolox_l.onnx", pose_estimator: "dw-ll_ucoco_384_bs5.torchscript.pt", scale_stick_for_xinsr_cn: "disable",
      },
    };
  }
  wf["cvid"] = { class_type: "CreateVideo", inputs: { images: ["prep", 0], fps: 24.0 } };
  wf["save"] = { class_type: "SaveVideo", inputs: { video: ["cvid", 0], filename_prefix: `cineweave/toonflow_cn_prev_${prep}`, format: "auto", codec: "auto" } };
  return wf;
}

function ceilLengthForDuration(dur: number) {
  const frames = Math.ceil(dur * 24);
  for (let n = MIN_LEN; n <= MAX_LEN; n += 17) {
    if (n >= frames) return n;
  }
  return MAX_LEN;
}

function parseImageSizeBytes(bytes: Uint8Array): { width: number; height: number } | null {
  try {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // PNG IHDR
    if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
      const width = dv.getUint32(16, false);
      const height = dv.getUint32(20, false);
      if (width > 0 && height > 0) return { width, height };
    }
    // JPEG SOF0/SOF1/SOF2
    if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
      let off = 2;
      while (off + 4 <= bytes.length) {
        if (bytes[off] !== 0xff) { off++; continue; }
        const marker = bytes[off + 1];
        if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) { off += 2; continue; }
        if (off + 4 > bytes.length) break;
        const len = dv.getUint16(off + 2, false);
        if ((marker === 0xc0 || marker === 0xc1 || marker === 0xc2) && off + 9 <= bytes.length) {
          const height = dv.getUint16(off + 5, false);
          const width = dv.getUint16(off + 7, false);
          if (width > 0 && height > 0) return { width, height };
        }
        if (len < 2) break;
        off += 2 + len;
      }
    }
    // WebP VP8 / VP8L / VP8X
    if (bytes.length >= 30 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
        bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
      const chunk = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
      if (chunk === "VP8X") {
        const w = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
        const h = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
        if (w > 0 && h > 0) return { width: w, height: h };
      } else if (chunk === "VP8L" && bytes.length >= 25) {
        const b0 = bytes[21], b1 = bytes[22], b2 = bytes[23], b3 = bytes[24];
        const w = 1 + (((b1 & 0x3f) << 8) | b0);
        const h = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
        if (w > 0 && h > 0) return { width: w, height: h };
      } else if (chunk === "VP8 " && bytes.length >= 30) {
        const w = dv.getUint16(26, true) & 0x3fff;
        const h = dv.getUint16(28, true) & 0x3fff;
        if (w > 0 && h > 0) return { width: w, height: h };
      }
    }
  } catch {}
  return null;
}

function autoResolutionForImage(imgW: number, imgH: number): { width: number; height: number } {
  const ar = imgW / imgH;
  const presets: Array<[number, number, number]> = [
    [16 / 9, 1344, 768],
    [4 / 3, 1152, 864],
    [1, 960, 960],
    [3 / 4, 768, 1024],
    [9 / 16, 768, 1344],
  ];
  for (const [par, pw, ph] of presets) {
    if (Math.abs(ar - par) / par < 0.08) return { width: pw, height: ph };
  }
  const targetPx = 1344 * 768;
  let w = Math.round(Math.sqrt(targetPx * ar) / 32) * 32;
  let h = Math.round(Math.sqrt(targetPx / ar) / 32) * 32;
  w = Math.max(512, Math.min(1344, w));
  h = Math.max(320, Math.min(1344, h));
  return { width: w, height: h };
}

function parseAudioDurationBytes(bytes: Uint8Array, mime: string): number | null {
  try {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // 1. WAV (RIFF....WAVE)
    if (bytes.length >= 44 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
        bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45) {
      let off = 12;
      let byteRate = 0;
      let dataSize = 0;
      while (off + 8 <= bytes.length) {
        const id = String.fromCharCode(bytes[off], bytes[off + 1], bytes[off + 2], bytes[off + 3]);
        const sz = dv.getUint32(off + 4, true);
        if (id === "fmt " && off + 16 <= bytes.length) byteRate = dv.getUint32(off + 16, true);
        else if (id === "data") { dataSize = sz; break; }
        off += 8 + sz + (sz & 1);
      }
      if (byteRate > 0 && dataSize > 0) return dataSize / byteRate;
    }
    // 2. FLAC (fLaC -> STREAMINFO)
    if (bytes.length >= 42 && bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43) {
      const sr = (bytes[18] << 12) | (bytes[19] << 4) | (bytes[20] >> 4);
      const total = ((bytes[21] & 0x0f) * 4294967296) + dv.getUint32(22, false);
      if (sr > 0 && total > 0) return total / sr;
    }
    // 3. MP3 (skip ID3v2, parse MPEG1/2/2.5 Layer III frames — handles CBR & VBR)
    let pos = 0;
    if (bytes.length >= 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
      const tagSize = ((bytes[6] & 0x7f) << 21) | ((bytes[7] & 0x7f) << 14) | ((bytes[8] & 0x7f) << 7) | (bytes[9] & 0x7f);
      pos = 10 + tagSize;
    }
    const brM1L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
    const brM2L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];
    const srM1 = [44100, 48000, 32000, 0];
    const srM2 = [22050, 24000, 16000, 0];
    const srM25 = [11025, 12000, 8000, 0];
    let totalSec = 0;
    let frames = 0;
    while (pos + 4 <= bytes.length) {
      if (bytes[pos] === 0xff && (bytes[pos + 1] & 0xe0) === 0xe0) {
        const ver = (bytes[pos + 1] >> 3) & 0x03; // 3=M1, 2=M2, 0=M2.5
        const layer = (bytes[pos + 1] >> 1) & 0x03; // 1=L3
        const brIdx = (bytes[pos + 2] >> 4) & 0x0f;
        const srIdx = (bytes[pos + 2] >> 2) & 0x03;
        const pad = (bytes[pos + 2] >> 1) & 0x01;
        if (ver !== 1 && layer === 1 && brIdx > 0 && brIdx < 15 && srIdx < 3) {
          const br = (ver === 3 ? brM1L3[brIdx] : brM2L3[brIdx]) * 1000;
          const sr = ver === 3 ? srM1[srIdx] : (ver === 2 ? srM2[srIdx] : srM25[srIdx]);
          const samples = ver === 3 ? 1152 : 576;
          const frameLen = Math.floor(((ver === 3 ? 144 : 72) * br) / sr) + pad;
          if (frameLen > 4 && pos + frameLen <= bytes.length) {
            totalSec += samples / sr;
            frames++;
            pos += frameLen;
            continue;
          }
        }
      }
      if (frames > 0 && pos + 3 <= bytes.length && bytes[pos] === 0x54 && bytes[pos + 1] === 0x41 && bytes[pos + 2] === 0x47) break;
      pos++;
    }
    if (frames >= 3 && totalSec > 0.05) return totalSec;
  } catch {}
  return null;
}

function lengthForDuration(dur: number) {
  const frames = dur * 24;
  let best = MAX_LEN;
  let bestd = 1e9;
  for (let n = MIN_LEN; n <= MAX_LEN; n += 17) {
    const d = Math.abs(n - frames);
    if (d < bestd) {
      best = n;
      bestd = d;
    }
  }
  return best;
}

function h3Workflow(
  anchorName: string | undefined,
  refNames: string[],
  audioNames: string[],
  prompt: string,
  length: number,
  seed: number,
  opts: {
    width: number;
    height: number;
    lastAnchorName?: string;
    videoName?: string;
    videoMode?: "controlnet" | "last_frame";
    controlStrength?: number;
    controlPreprocess?: "depth" | "mlsd" | "pose" | "pose_retarget" | "none";
    keepTrack: boolean;
    dubOnly: boolean;
    audioMode: "guide" | "ref_voice";
    refImageSize: "match" | "max";
    useTurbo: boolean;
    steps: number;
  },
) {
  const wf: Record<string, any> = {
    unet: { class_type: "UnetLoaderGGUF", inputs: { unet_name: REF2VA } },
    clip: { class_type: "CLIPLoaderGGUF", inputs: { clip_name: H3CLIP, type: "minimax" } },
    vvae: { class_type: "VAELoader", inputs: { vae_name: VVAF } },
    avae: { class_type: "VAELoader", inputs: { vae_name: AVAE } },
  };
  let modelRef: [string, number] = ["unet", 0];
  if (opts.useTurbo) {
    wf["lora"] = {
      class_type: "LoraLoader",
      inputs: {
        model: ["unet", 0],
        clip: ["clip", 0],
        lora_name: H3_LORA,
        strength_model: 1.0,
        strength_clip: 0.0,
      },
    };
    modelRef = ["lora", 0];
  }

  // 加载输入视频（方案 2 ref_video 或 方案 3 controlnet 共用）
  if (opts.videoName) {
    wf["vid"] = { class_type: "LoadVideo", inputs: { file: opts.videoName } };
    wf["vcomps"] = { class_type: "GetVideoComponents", inputs: { video: ["vid", 0] } };
  }

  // 方案 3：MiniMax H3 Fun ControlNet（几何控制视频逐帧锁运镜，内置 Depth/MLSD/Pose 自动预处理，0 动画人脸污染）
  if (opts.videoName && opts.videoMode === "controlnet") {
    let ctrlFrames: [string, number] = ["vcomps", 0];
    const prep = opts.controlPreprocess || "depth";
    const prepRes = Math.min(opts.width, opts.height, 512);
    if (prep === "depth") {
      wf["cn_prep"] = {
        class_type: "DepthAnythingV2Preprocessor",
        inputs: { image: ctrlFrames, ckpt_name: "depth_anything_v2_vitb.pth", resolution: prepRes },
      };
      ctrlFrames = ["cn_prep", 0];
    } else if (prep === "mlsd") {
      wf["cn_prep"] = {
        class_type: "M-LSDPreprocessor",
        inputs: { image: ctrlFrames, score_threshold: 0.1, dist_threshold: 0.1, resolution: prepRes },
      };
      ctrlFrames = ["cn_prep", 0];
    } else if (prep === "pose") {
      wf["cn_prep"] = {
        class_type: "DWPreprocessor",
        inputs: {
          image: ctrlFrames,
          detect_hand: "enable",
          detect_body: "enable",
          detect_face: "disable",
          resolution: prepRes,
          bbox_detector: "yolox_l.onnx",
          pose_estimator: "dw-ll_ucoco_384_bs5.torchscript.pt",
          scale_stick_for_xinsr_cn: "disable",
        },
      };
      ctrlFrames = ["cn_prep", 0];
    } else if (prep === "pose_retarget") {
      const detInputs: Record<string, any> = {
        pose_images: ctrlFrames,
        score_threshold: 0.3,
        stick_width: 4,
        draw_body: true,
        body_keypoint_size: 4,
        draw_feet: true,
        draw_hands: true,
        hand_keypoint_size: 4,
        colorspace: "RGB",
        handle_not_detected: "repeat",
        draw_head: true,
      };
      // Automatically use firstFrame or first character ref for anime->human proportion retargeting!
      const retargetRef = anchorName || (refNames.length ? refNames[0] : undefined);
      if (retargetRef) {
        wf["cn_retarget_ref"] = { class_type: "LoadImage", inputs: { image: retargetRef } };
        detInputs.reference_pose_image = ["cn_retarget_ref", 0];
      }
      wf["cn_prep"] = { class_type: "WanVideoUniAnimateDWPoseDetector", inputs: detInputs };
      ctrlFrames = ["cn_prep", 0];
    }
    wf["cn_patch"] = { class_type: "ModelPatchLoader", inputs: { name: H3_CONTROLNET_PATCH } };
    wf["cn_apply"] = {
      class_type: "MiniMaxH3FunControlNetApply",
      inputs: {
        model: modelRef,
        model_patch: ["cn_patch", 0],
        vae: ["vvae", 0],
        strength: opts.controlStrength ?? 0.55,
        start_percent: 0.0,
        end_percent: 1.0,
        control_video: ctrlFrames,
      },
    };
    modelRef = ["cn_apply", 0];
  }

  const r2vInputs: Record<string, any> = {
    clip: ["clip", 0],
    vae: ["vvae", 0],
    audio_vae: ["avae", 0],
    prompt,
    width: opts.width,
    height: opts.height,
    length,
    ref_image_size: opts.refImageSize,
  };
  refNames.forEach((name, i) => {
    wf[`img${i + 1}`] = { class_type: "LoadImage", inputs: { image: name } };
    r2vInputs[`ref_images.ref_image_${i}`] = [`img${i + 1}`, 0];
  });

  // 多角色声线参考模式（ref_audios: <Audio 1..3>）
  if (opts.audioMode === "ref_voice" && audioNames.length) {
    audioNames.slice(0, 3).forEach((name, i) => {
      wf[`raud${i + 1}`] = { class_type: "LoadAudio", inputs: { audio: name } };
      r2vInputs[`ref_audios.ref_audio_${i}`] = [`raud${i + 1}`, 0];
    });
  }

  wf["r2v"] = { class_type: "MiniMaxH3ReferenceToVideo", inputs: r2vInputs };
  let finalCond: [string, number] = ["r2v", 0];

  // 首帧与/或原片音轨锚定（支持独立首帧图，或 video_mode="last_frame" 自动抽上一镜视频的最后一帧无缝续接！）
  const useVideoLastFrame = !anchorName && Boolean(opts.videoName && opts.videoMode === "last_frame");
  const guideAudio = opts.audioMode === "guide" && audioNames.length ? audioNames[0] : undefined;
  if (anchorName || useVideoLastFrame || guideAudio) {
    const addgInputs: Record<string, any> = {
      positive: finalCond,
      latent: ["r2v", 1],
      frame_idx: 0,
    };
    if (anchorName) {
      wf["kimg"] = { class_type: "LoadImage", inputs: { image: anchorName } };
      addgInputs.vae = ["vvae", 0];
      addgInputs.image = ["kimg", 0];
    } else if (useVideoLastFrame) {
      wf["vlast"] = { class_type: "GetImageRangeFromBatch", inputs: { images: ["vcomps", 0], start_index: -1, num_frames: 1 } };
      addgInputs.vae = ["vvae", 0];
      addgInputs.image = ["vlast", 0];
    }
    if (guideAudio) {
      const targetSec = Number((length / 24.0).toFixed(3));
      wf["aload"] = { class_type: "LoadAudio", inputs: { audio: guideAudio } };
      wf["asil"] = { class_type: "EmptyAudio", inputs: { duration: targetSec, sample_rate: 44100, channels: 2 } };
      wf["acat"] = { class_type: "AudioConcat", inputs: { audio1: ["aload", 0], audio2: ["asil", 0], direction: "after" } };
      wf["atrim"] = { class_type: "TrimAudioDuration", inputs: { audio: ["acat", 0], start_index: 0.0, duration: targetSec } };
      if (!opts.dubOnly) {
        addgInputs.audio_vae = ["avae", 0];
        addgInputs.audio = ["atrim", 0];
      }
    }
    if (anchorName || useVideoLastFrame || !opts.dubOnly) {
      wf["addg"] = { class_type: "MiniMaxH3AddGuide", inputs: addgInputs };
      finalCond = ["addg", 0];
    }
  }

  // 尾帧锚定（frame_idx=-1）
  if (opts.lastAnchorName) {
    wf["kimg_last"] = { class_type: "LoadImage", inputs: { image: opts.lastAnchorName } };
    wf["addg_last"] = {
      class_type: "MiniMaxH3AddGuide",
      inputs: {
        positive: finalCond,
        latent: ["r2v", 1],
        vae: ["vvae", 0],
        image: ["kimg_last", 0],
        frame_idx: -1,
      },
    };
    finalCond = ["addg_last", 0];
  }

  wf["noise"] = { class_type: "RandomNoise", inputs: { noise_seed: seed } };
  wf["ksel"] = { class_type: "KSamplerSelect", inputs: { sampler_name: "res_multistep" } };
  wf["sched"] = { class_type: "BasicScheduler", inputs: { model: modelRef, scheduler: "simple", steps: opts.steps, denoise: 1.0 } };
  wf["guider"] = { class_type: "BasicGuider", inputs: { model: modelRef, conditioning: finalCond } };
  wf["sampler"] = {
    class_type: "SamplerCustomAdvanced",
    inputs: {
      noise: ["noise", 0],
      guider: ["guider", 0],
      sampler: ["ksel", 0],
      sigmas: ["sched", 0],
      latent_image: ["r2v", 1],
    },
  };
  wf["dec"] = { class_type: "VAEDecode", inputs: { samples: ["sampler", 0], vae: ["vvae", 0] } };
  wf["adec"] = { class_type: "VAEDecodeAudio", inputs: { samples: ["sampler", 0], vae: ["avae", 0] } };
  wf["cvid"] = { class_type: "CreateVideo", inputs: { images: ["dec", 0], audio: opts.keepTrack ? ["atrim", 0] : ["adec", 0], fps: 24.0 } };
  wf["save"] = { class_type: "SaveVideo", inputs: { video: ["cvid", 0], filename_prefix: "cineweave/toonflow_clip", format: "auto", codec: "auto" } };
  return wf;
}

// ===== 供应商 =====
export default {
  id: "cineweaveLocal",
  label: "本地生产栈（H3+Flux+ControlNet）",
  version: "1.9.5",
  readme: "本地媒体供应商 v1.9.5：支持纯真人 Flux 文生图（flux-t2i-liveaction）、H3 双关键帧锚定（firstFrame/lastFrame）、H3 Fun ControlNet 几何视频控运镜（video_mode=controlnet），以及主节点+辅助节点+扩展无状态 H3-Max 算力池（h3MaxUrl，仅在 use_turbo=false 且无控制视频时自动参与队列感知调度与故障转移）。",
  rules: [],
  models: [
    {
      id: "style90-convert",
      label: "90年代日剧风格一键转图（传图→自动出90s胶片图）",
      type: "image",
      rules: [
        { type: "select", field: "mode", title: "转换模式", value: "grade_mild", options: [
          { label: "grade_mild（50%温和90s调色·零改脸·1秒出图·推荐）", value: "grade_mild" },
          { label: "grade_full（100%浓郁90s电视台降解·零改脸·1秒出图）", value: "grade_full" },
          { label: "flux_restyle（Flux AI 90s重绘·适合动画空景/现代图深度转实拍）", value: "flux_restyle" },
        ] },
        { type: "inputNumber", field: "color_strength", title: "90s影调匹配强度（0=自动，推荐 0.45-0.85）", value: 0 },
        { type: "inputNumber", field: "denoise", title: "AI重绘幅度（仅 flux_restyle 生效：照片0.3-0.45 / 动画空景0.65-0.8）", value: 0.38 },
        { type: "inputNumber", field: "steps", title: "采样步数（仅 flux_restyle 生效）", value: 20 },
        { type: "inputNumber", field: "seed", title: "随机种子（-1 随机）", value: 2616623748 },
      ],
    },
    {
      id: "flux-t2i-liveaction",
      label: "Flux 纯空景底图生成（仅限场景素材库无人物空景，1344x768）",
      type: "image",
      rules: [
        { type: "inputNumber", field: "seed", title: "随机种子（-1 随机）", value: 2616623748 },
        { type: "inputNumber", field: "steps", title: "步数", value: 20 },
      ],
    },
    {
      id: "h3-r2v",
      label: "MiniMax H3 全能视频生成（多关键帧 / ref_videos / ControlNet）",
      type: "video",
      audio: true,
      mode: [
        ["imageReference:9", "videoReference:1", "audioReference:3"],
        "startEndRequired",
        "endFrameOptional",
        "startFrameOptional",
        "singleImage",
        "text",
      ],
      durationResolutionMap: [
        { duration: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["1344x768"], ratio: ["16:9"] },
      ],
      rules: [
        { type: "inputNumber", field: "seed", title: "随机种子（-1 随机）", value: 2616623748 },
        { type: "select", field: "camera_mode", title: "镜头控制（图片参考模式）", value: "anchor", options: [
          { label: "图1首帧锚定（运镜由提示词决定）", value: "anchor" },
          { label: "仅参考图（兼容旧固定模式，无锚定）", value: "fixed" },
          { label: "仅参考图（无锚定）", value: "free" },
          { label: "首尾帧（图1和图2）", value: "ends" }
        ] },
        { type: "select", field: "duration_mode", title: "时长来源 · 24fps，取最近支持帧数", value: "seconds", options: [
          { label: "跟随画布秒数", value: "seconds" }, { label: "指定帧数", value: "frames" }
        ] },
        { type: "inputNumber", field: "length_frames", title: "仅指定帧数时生效（39–362，间隔17）", value: 0 },
        { type: "switch", field: "use_turbo", title: "启用 8 步 Turbo LoRA（关闭走 20 步 Max）", value: false },
        { type: "inputNumber", field: "steps", title: "自定义采样步数（0=自动）", value: 0 },
        { type: "select", field: "ref_image_size", title: "参考图缩放", value: "match", options: [{ label: "match", value: "match" }, { label: "max", value: "max" }] },
        { type: "inputNumber", field: "width", title: "宽度（默认 1344 自动按首图画幅匹配，4:3 自动 1152×864）", value: 1344 },
        { type: "inputNumber", field: "height", title: "高度（默认 768 自动按首图画幅匹配）", value: 768 },
        { type: "select", field: "audio_mode", title: "音频模式", value: "guide", options: [{ label: "引导口型 · 模型生成音轨", value: "guide" }, { label: "强制保留原声 · 含背景音", value: "original" }, { label: "只保留人声 · 去 BGM", value: "vocals" }, { label: "后配人声 · 去 BGM · 不驱动口型", value: "dub_only" }, { label: "ref_voice（<Audio 1..3> 声线克隆）", value: "ref_voice" }] },
        { type: "select", field: "target_node", title: "指定执行节点（自动调度支持长视频）", value: "auto", options: [
          { label: "auto（自动调度 · 预占均衡）", value: "auto" },
          { label: "worker-4 · 双卡 cu130 (:9104)", value: "http://@@GATEWAY@@:9104" },
          { label: "worker-8 (:9108)", value: "http://@@GATEWAY@@:9108" },
          { label: "worker-2 · H3 Max Q4_K (:9102)", value: "http://@@GATEWAY@@:9102" },
          { label: "主节点 · 双卡 cu130 (:8188)", value: "http://@@GATEWAY@@:8188" },
          { label: "辅助节点 · 双卡 wc=on (:8188)", value: "http://@@SECONDARY@@:8188" },
        ] },
        { type: "select", field: "video_mode", title: "输入视频模式（挂视频节点时生效）", value: "controlnet", options: [{ label: "controlnet（Fun ControlNet 纯几何控运镜）", value: "controlnet" }, { label: "last_frame（自动抽上一镜尾帧做本镜首帧·无缝续接）", value: "last_frame" }] },
        { type: "select", field: "control_preprocess", title: "运镜参考视频预处理（挂视频时生效）", value: "depth", options: [
          { label: "depth（深度图控运镜·推荐，不画动画脸）", value: "depth" },
          { label: "mlsd（纯建筑/街道直线，零人脸线条）", value: "mlsd" },
          { label: "pose（人体骨骼走位，已关闭动画五官）", value: "pose" },
          { label: "pose_retarget（动漫→真人骨骼比例重定向·自动对齐首帧/主角）", value: "pose_retarget" },
          { label: "none（不预处理·视频已是控制图）", value: "none" },
        ] },
        { type: "inputNumber", field: "control_strength", title: "ControlNet 强度（推荐 0.45-0.65；挂视频时宽×高建议 896×512）", value: 0.55 },
      ],
    },
    {
      id: "h3-firstlast",
      label: "MiniMax H3 首尾帧专用（物理锁定首尾帧 · 永不退回混合参考）",
      type: "video",
      audio: true,
      mode: ["startEndRequired"],
      durationResolutionMap: [
        { duration: [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15], resolution: ["1344x768"], ratio: ["16:9"] },
      ],
      rules: [
        { type: "inputNumber", field: "seed", title: "随机种子（-1 随机）", value: 2616623748 },
        { type: "select", field: "duration_mode", title: "时长来源 · 24fps，取最近支持帧数", value: "seconds", options: [
          { label: "跟随画布秒数", value: "seconds" }, { label: "指定帧数", value: "frames" }
        ] },
        { type: "inputNumber", field: "length_frames", title: "仅指定帧数时生效（39–362，间隔17）", value: 0 },
        { type: "switch", field: "use_turbo", title: "启用 8 步 Turbo LoRA（关闭走 20 步 Max）", value: false },
        { type: "inputNumber", field: "steps", title: "自定义采样步数（0=自动）", value: 0 },
        { type: "inputNumber", field: "width", title: "宽度（默认 1344）", value: 1344 },
        { type: "inputNumber", field: "height", title: "高度（默认 768）", value: 768 },
        { type: "select", field: "target_node", title: "指定执行节点（自动调度支持长视频）", value: "auto", options: [
          { label: "auto（自动调度 · 预占均衡）", value: "auto" },
          { label: "worker-4 · 双卡 cu130 (:9104)", value: "http://@@GATEWAY@@:9104" },
          { label: "worker-8 (:9108)", value: "http://@@GATEWAY@@:9108" },
          { label: "worker-2 · H3 Max Q4_K (:9102)", value: "http://@@GATEWAY@@:9102" },
          { label: "主节点 · 双卡 cu130 (:8188)", value: "http://@@GATEWAY@@:8188" },
          { label: "辅助节点 · 双卡 wc=on (:8188)", value: "http://@@SECONDARY@@:8188" },
        ] },
      ],
    },
    {
      id: "video-style90",
      label: "视频一键 90s 胶片调色（MILD90 / FULL90 · 保留原声）",
      type: "video",
      audio: true,
      durationResolutionMap: [
        { duration: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["1344x768"], ratio: ["16:9"] },
      ],
      rules: [
        { type: "select", field: "mode", title: "90s 调色档位", value: "grade_mild", options: [
          { label: "grade_mild（50% 温和 MILD90 · 导演终审推荐）", value: "grade_mild" },
          { label: "grade_full（100% 浓郁 90s 电视台降解）", value: "grade_full" },
        ] },
        { type: "inputNumber", field: "color_strength", title: "影调匹配强度（0=自动）", value: 0 },
        { type: "inputNumber", field: "seed", title: "颗粒随机种子", value: 2616623748 },
      ],
    },
    {
      id: "controlnet-preview",
      label: "运镜控制图快速预览（5秒看 Depth / M-LSD / Pose 效果）",
      type: "video",
      audio: false,
      durationResolutionMap: [
        { duration: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["896x512"], ratio: ["16:9"] },
      ],
      rules: [
        { type: "select", field: "preprocess", title: "预处理器类型", value: "depth", options: [
          { label: "depth（DepthAnythingV2 深度图）", value: "depth" },
          { label: "mlsd（M-LSD 纯建筑/街道直线·零人脸）", value: "mlsd" },
          { label: "pose（DWPose 纯人体骨骼·已关动画脸·抽动作走位）", value: "pose" },
          { label: "pose_retarget（UniAnimate DWPose·支持挂真人图做骨骼比例重定向）", value: "pose_retarget" },
        ] },
        { type: "inputNumber", field: "resolution", title: "预处理分辨率（推荐 512）", value: 512 },
      ],
    },
    {
      id: "indextts2-cineweave",
      label: "IndexTTS2 单句配音急救（8大主角预设 + 支持挂自定义WAV克隆）",
      type: "audio",
      rules: [
        { type: "select", field: "speaker", title: "预设角色声线（未挂音频节点时生效）", value: "Speaker1", options: [
          { label: "Speaker1", value: "Speaker1" },
          { label: "Speaker2", value: "Speaker2" },
          { label: "Speaker3（童声）", value: "Speaker3" },
          { label: "Speaker4", value: "Speaker4" },
          { label: "Speaker5", value: "Speaker5" },
          { label: "Speaker6", value: "Speaker6" },
          { label: "Speaker7", value: "Speaker7" },
          { label: "Speaker8", value: "Speaker8" },
        ] },
        { type: "input", field: "emo_text", title: "可选情绪提示（留空按原声平稳念）", value: "" },
        { type: "inputNumber", field: "emo_alpha", title: "情绪强度（0-1，推荐 0.4-0.7）", value: 0.5 },
      ],
    },
  ],

  async generateImage(this: ToolCtx, request: any): Promise<MediaAsset[]> {
    const other = otherOf(request);
    if (request.model === "style90-convert") {
      checkOther(other, ["mode", "color_strength", "denoise", "steps", "seed"]);
      const images: MediaInput[] = Array.isArray(request.images) ? request.images : [];
      if (!images.length) throw new Error("style90-convert 至少需要连入 1 张输入图片");
      const modeRaw = String(other.mode ?? "grade_mild").trim().toLowerCase();
      const mode: "grade_mild" | "grade_full" | "flux_restyle" =
        (modeRaw === "grade_full" || modeRaw === "flux_restyle") ? modeRaw : "grade_mild";
      const colorStrength = Math.max(0, Math.min(1.5, readNumber(other, "color_strength", 0)));
      const denoise = Math.max(0.05, Math.min(0.95, readNumber(other, "denoise", 0.38)));
      const steps = Math.max(8, Math.min(40, Math.floor(readNumber(other, "steps", FLUX_T2I_STEPS))));
      const seed = readSeed(other);
      const prompt = typeof request.prompt === "string" ? request.prompt.trim() : "";
      const urls = ["http://@@GATEWAY@@:8188"];
      return runWithFailover(this, urls, async (base, accepted) => {
        const signal = combinedSignal(this, 20 * 60 * 1000);
        const inputName = await uploadComfyFile(this, base, images[0], signal, "image");
        const styleRefName = images.length >= 2
          ? await uploadComfyFile(this, base, images[1], signal, "image")
          : STYLE90_DEFAULT_REF;
        const wf = style90ConvertWorkflow(inputName, styleRefName, mode, prompt, seed, denoise, colorStrength, steps);
        return comfyRun(this, base, wf, "save", "image", 20 * 60 * 1000, accepted);
      });
    }

    if (request.model === "flux-t2i-liveaction") {
      checkOther(other, ["seed", "steps", "width", "height"]);
      const seed = readSeed(other);
      const steps = Math.max(8, Math.min(40, Math.floor(readNumber(other, "steps", FLUX_T2I_STEPS))));
      const width = Math.floor(readNumber(other, "width", W));
      const height = Math.floor(readNumber(other, "height", H));
      const prompt = typeof request.prompt === "string" ? request.prompt.trim() : "";
      if (!prompt) throw new Error("flux-t2i-liveaction 需要纯真人场景描述提示词");
      const urls = configUrls(this, "comfyUrl", COMFY_DEFAULT);
      return runWithFailover(this, urls, async (base, accepted) => {
        const wf = fluxT2iWorkflow(prompt, seed, steps, width, height);
        return comfyRun(this, base, wf, "save", "image", 20 * 60 * 1000, accepted);
      });
    }

    if (request.model === "kontext-anchor") {
      throw new Error("kontext-anchor 已被永久禁用（请直接使用 h3-r2v 直连主要角色素材库）");
    }
    throw new Error("不支持的图片模型：" + String(request.model));
  },

  async generateVideo(this: ToolCtx, request: any): Promise<MediaAsset[]> {
    const other = otherOf(request);
    if (request.model === "video-style90") {
      checkOther(other, ["mode", "color_strength", "seed"]);
      const videos: MediaInput[] = Array.isArray(request.videos) ? request.videos : [];
      if (!videos.length) throw new Error("video-style90 需要连入 1 个视频节点");
      const images: MediaInput[] = Array.isArray(request.images) ? request.images : [];
      const mode: "grade_mild" | "grade_full" = String(other.mode ?? "grade_mild").trim().toLowerCase() === "grade_full" ? "grade_full" : "grade_mild";
      const colorStrength = Math.max(0, Math.min(1.5, readNumber(other, "color_strength", 0)));
      const seed = readSeed(other);
      const urls = ["http://@@GATEWAY@@:8188"];
      return runWithFailover(this, urls, async (base, accepted) => {
        const signal = combinedSignal(this, 20 * 60 * 1000);
        const videoName = await uploadComfyFile(this, base, videos[0], signal, "video");
        const styleRefName = images.length ? await uploadComfyFile(this, base, images[0], signal, "image") : STYLE90_DEFAULT_REF;
        const wf = videoStyle90Workflow(videoName, styleRefName, mode, colorStrength, seed);
        return comfyRun(this, base, wf, "save", "video", 20 * 60 * 1000, accepted);
      });
    }

    if (request.model === "controlnet-preview") {
      checkOther(other, ["preprocess", "resolution"]);
      const videos: MediaInput[] = Array.isArray(request.videos) ? request.videos : [];
      if (!videos.length) throw new Error("controlnet-preview 需要连入 1 个参考视频节点");
      const images: MediaInput[] = Array.isArray(request.images) ? request.images : [];
      const prRaw = String(other.preprocess ?? "depth").trim().toLowerCase();
      const prep: "depth" | "mlsd" | "pose" | "pose_retarget" =
        (prRaw === "mlsd" || prRaw === "pose" || prRaw === "pose_retarget") ? prRaw : "depth";
      const resolution = Math.max(256, Math.min(768, Math.floor(readNumber(other, "resolution", 512))));
      const urls = ["http://@@GATEWAY@@:8188"];
      return runWithFailover(this, urls, async (base, accepted) => {
        const signal = combinedSignal(this, 15 * 60 * 1000);
        const videoName = await uploadComfyFile(this, base, videos[0], signal, "video");
        const refImageName = images.length ? await uploadComfyFile(this, base, images[0], signal, "image") : undefined;
        const wf = controlnetPreviewWorkflow(videoName, prep, resolution, refImageName);
        return comfyRun(this, base, wf, "save", "video", 15 * 60 * 1000, accepted);
      });
    }

    const isFirstLastOnly = request.model === "h3-firstlast";
    if (request.model !== "h3-r2v" && !isFirstLastOnly) throw new Error("不支持的视频模型：" + String(request.model));
    checkOther(other, ["seed", "length_frames", "duration_mode", "camera_mode", "use_turbo", "steps", "ref_image_size", "video_mode", "control_preprocess", "control_strength", "width", "height", "audio_mode", "target_node"]);
    const seed = readSeed(other);
    const useTurbo = readBool(other, "use_turbo", false);
    const customSteps = Math.floor(readNumber(other, "steps", 0));
    const steps = customSteps > 0 ? customSteps : (useTurbo ? H3_TURBO_STEPS : H3_MAX_STEPS);
    const refImageSize = other.ref_image_size === "max" ? "max" : "match";
    if (other.video_mode === "ref_video") {
      throw new Error("video_mode=ref_video 已被禁用（RGB 动画视频会污染画风），请使用 video_mode=controlnet 纯几何控制视频");
    }
    const videoMode: "controlnet" | "last_frame" = String(other.video_mode ?? "controlnet").trim().toLowerCase() === "last_frame" ? "last_frame" : "controlnet";
    const controlStrength = Math.max(0.1, Math.min(1.5, readNumber(other, "control_strength", 0.55)));
    const cpRaw = String(other.control_preprocess ?? "depth").trim().toLowerCase();
    const controlPreprocess: "depth" | "mlsd" | "pose" | "pose_retarget" | "none" = (cpRaw === "mlsd" || cpRaw === "pose" || cpRaw === "pose_retarget" || cpRaw === "none") ? cpRaw : "depth";
    const audioMode: "guide" | "ref_voice" = other.audio_mode === "ref_voice" ? "ref_voice" : "guide";
    const width = Math.max(512, Math.min(1344, Math.floor(readNumber(other, "width", W) / 32) * 32));
    const height = Math.max(320, Math.min(768, Math.floor(readNumber(other, "height", H) / 32) * 32));

    const promptRaw = typeof request.prompt === "string" ? request.prompt.trim() : "";
    if (!promptRaw) throw new Error("h3-r2v 需要完整提示词（按 H3 <Picture i> 规范组装）");

    let anchor = request.firstFrame;
    let lastAnchor = request.lastFrame;
    let faces: MediaInput[] = Array.isArray(request.images) ? request.images.slice(0, MAX_H3_REFS) : [];
    if (isFirstLastOnly) {
      if (!anchor && faces.length >= 1) anchor = faces[0];
      if (!lastAnchor && faces.length >= 2) lastAnchor = faces[1];
      faces = [];
      if (!anchor || !lastAnchor) {
        throw new Error("h3-firstlast 必须恰好连接首帧与尾帧 2 张图片（请勿只连 1 张）");
      }
    }
    const videos: MediaInput[] = Array.isArray(request.videos) ? request.videos : [];
    const audios: MediaInput[] = Array.isArray(request.audios) ? request.audios : [];

    const camera = String(other.camera_mode || "anchor");
    const imageMode = !isFirstLastOnly && !anchor && !lastAnchor && !videos.length;
    if (imageMode && camera === "ends") {
      if (faces.length !== 2) throw new Error("首尾帧模式需要两张图片，图1为首帧，图2为尾帧");
      [anchor,lastAnchor] = faces;
    }
    if (imageMode && camera === "anchor" && faces.length) anchor=faces[0];
    // 优雅降级 1：即使所有图/视频都未连入，也自动挂载默认 90s 风格参考图作为视觉锚，保证流程永不报错中断
    const autoDefaultRef = !anchor && !faces.length && !videos.length;
    // 自动画幅匹配：用户保持默认 1344×768 时，自动按首张输入图真实比例匹配（4:3->1152×864 / 16:9->1344×768 / 竖图自动竖屏）
    let autoW = width;
    let autoH = height;
    const primaryImg = anchor || faces[0];
    if (primaryImg && width === 1344 && height === 768) {
      try {
        const preSigImg = combinedSignal(this, 30 * 1000);
        const im = await materializeMedia(this, primaryImg as MediaInput, preSigImg, "image/png");
        const sz = parseImageSizeBytes(im.bytes);
        if (sz) {
          const matched = autoResolutionForImage(sz.width, sz.height);
          autoW = matched.width;
          autoH = matched.height;
        }
      } catch {}
    }
    // 优雅降级 2：只要连了 ControlNet 控制视频，自动将宽×高安全钳位到 <=896×512（防止用户忘改分辨率导致 24G 显存 OOM）
    const safeWidth = (videos.length > 0 && videoMode === "controlnet") ? Math.min(autoW, 896) : autoW;
    const safeHeight = (videos.length > 0 && videoMode === "controlnet") ? Math.min(autoH, 512) : autoH;

    // guide 模式：预读音频时长，未手动覆盖帧数时自动定长为 ceil_17k+5(音频时长 + 0.5s)，并在上传前自动补静音锁死整条时间轴

    let preparedAudios: MediaInput[] = audios.slice(0, 3);
    let guideAudioSec: number | null = null;
    let guideMaterial: { bytes: Uint8Array; mimeType: string } | null = null;
    if (audioMode === "guide" && audios.length > 0) {

      try {
        const preSig = combinedSignal(this, 60 * 1000);
        const mat = await materializeMedia(this, audios[0], preSig, "audio/wav");
        guideMaterial = { bytes: mat.bytes, mimeType: mat.mimeType || "audio/wav" };
        guideAudioSec = parseAudioDurationBytes(guideMaterial.bytes, guideMaterial.mimeType);
      } catch {}
    }

    const keepTrack = other.audio_mode === "original" || other.audio_mode === "vocals" || other.audio_mode === "dub_only";
    if (keepTrack) {
      if (audios.length !== 1 || !guideMaterial) throw new Error("保留原声或去 BGM 需要连接一条可读取的音频");
      if (other.audio_mode === "vocals" || other.audio_mode === "dub_only") {
        const signal = combinedSignal(this, 180000);
        let wav;
        try {
          const res = await this.tool.fetch("http://@@GATEWAY@@:19449/vocals", {method:"POST",body:Buffer.from(guideMaterial.bytes),signal});
          if (!res.ok) throw Error("HTTP "+res.status);
          wav=Buffer.from(await res.arrayBuffer());
          if(wav.length<=44||wav.toString("ascii",0,4)!=="RIFF") throw Error("无有效人声");
        } catch(err) {throw new Error("人声分离失败，请检查音频（最长16秒）或分离服务："+String(err))}
        preparedAudios=[{type:"binary",data:wav,mimeType:"audio/wav"}];
      }
    }
    let length: number;
    const lenOverride = Math.floor(readNumber(other, "length_frames", -1));
    if (other.duration_mode === "frames") {
      if (lenOverride < MIN_LEN || lenOverride > MAX_LEN || (lenOverride-MIN_LEN)%17 || Number(other.length_frames)!==lenOverride)
        throw new Error("请指定有效帧数（39、56、73、90、107、124…362），或选择跟随画布秒数");
      length = lenOverride;
    } else if (typeof request.duration === "number" && request.duration > 0) {
      // 尊重用户自定义视频时长（前端弹窗已在 <音频 或 >音频+1.5s 时询问是否改为 音频+0.5s）
      length = lengthForDuration(request.duration);
    } else if (audioMode === "guide" && guideAudioSec !== null && guideAudioSec > 0) {
      length = ceilLengthForDuration(guideAudioSec + 0.5);
    } else {
      length = lengthForDuration(6);
    }

    // 尾部补静音已改为 ComfyUI 原生 EmptyAudio + AudioConcat + TrimAudioDuration（零沙箱依赖）

    const baseUrls = configUrls(this, "comfyUrl", COMFY_DEFAULT);
    // 扩展无状态池（h3MaxUrl）仅含最小 4 件套；带 ControlNet 预处理时仅调度到已装 aux 插件的主节点(8188/8189)
    const h3MaxUrls = (!useTurbo && videos.length === 0) ? configUrls(this, "h3MaxUrl", H3_MAX_DEFAULT) : [];
    const needAux = autoDefaultRef || (videos.length > 0 && ((videoMode === "controlnet" && controlPreprocess !== "none") || videoMode === "last_frame"));
    const targetNodeRaw = String(other.target_node ?? "auto").trim();
    const isPinned = /^https?:\/\//i.test(targetNodeRaw);
    if (isPinned && targetNodeRaw.replace(/\/+$/, "") === GPU2_H3 && (useTurbo || videos.length || needAux))
      throw new Error("GPU2 仅支持 H3 Max 图片参考和首尾帧，请关闭 Turbo 并移除控制视频，或选择自动调度");
    const autoUrls = needAux
      ? baseUrls
      : (!useTurbo && h3MaxUrls.length ? Array.from(new Set([...h3MaxUrls, ...baseUrls])) : Array.from(new Set([...baseUrls, ...h3MaxUrls])));
    const urls = isPinned ? [targetNodeRaw.replace(/\/+$/, "")] : autoUrls;
    return runWithFailover(this, urls, async (base, accepted) => {
      const signal = combinedSignal(this, 60 * 60 * 1000);
      const anchorName = anchor ? await uploadComfyFile(this, base, anchor as MediaInput, signal, "image") : undefined;
      const lastAnchorName = lastAnchor ? await uploadComfyFile(this, base, lastAnchor as MediaInput, signal, "image") : undefined;
      const faceNames: string[] = [];
      for (const face of faces) {
        faceNames.push(face === anchor && anchorName ? anchorName : face === lastAnchor && lastAnchorName ? lastAnchorName : await uploadComfyFile(this, base, face as MediaInput, signal, "image"));
      }
      if (autoDefaultRef) {
        faceNames.push(STYLE90_DEFAULT_REF);
      }
      const audioNames: string[] = [];
      for (const aud of preparedAudios.slice(0, 3)) {
        audioNames.push(await uploadComfyFile(this, base, aud as MediaInput, signal, "audio"));
      }
      const videoName = videos.length ? await uploadComfyFile(this, base, videos[0] as MediaInput, signal, "video") : undefined;
      const wf = h3Workflow(anchorName, faceNames, audioNames, promptRaw, length, seed, {
        width: safeWidth,
        height: safeHeight,
        lastAnchorName,
        videoName,
        videoMode,
        controlStrength,
        controlPreprocess,
        keepTrack, dubOnly: other.audio_mode === "dub_only", audioMode,
        refImageSize,
        useTurbo,
        steps,
      });
      return comfyRun(this, base, wf, "save", "video", 60 * 60 * 1000, accepted);
    });
  },

  async generateAudio(this: ToolCtx, request: any): Promise<MediaAsset[]> {
    if (request.model !== "indextts2-cineweave") throw new Error("不支持的音频模型：" + String(request.model));
    const other = otherOf(request);
    checkOther(other, ["speaker", "emo_text", "emo_alpha"]);
    const text = String(request.text ?? request.prompt ?? "").trim();
    if (!text) throw new Error("请输入需要合成的中文台词文本");

    const studio = typeof this.config.studioUrl === "string" && this.config.studioUrl.trim()
      ? this.config.studioUrl.trim().replace(/\/+$/, "")
      : STUDIO_DEFAULT;
    const signal = combinedSignal(this, 10 * 60 * 1000);
    const audios: MediaInput[] = Array.isArray(request.audios) ? request.audios : [];
    let speaker = String(other.speaker || request.voice || "Speaker1").trim();

    // If user wired a custom WAV audio node, dynamically upsert a temporary speaker on IndexTTS-Studio!
    if (audios.length) {
      const mat = await materializeMedia(this, audios[0], signal, "audio/wav");
      speaker = "tf_custom_" + newId("spk").slice(0, 8);
      const bnd = "----CineWeaveTts" + newId("b");
      const parts = [
        Buffer.from(`--${bnd}\r\nContent-Disposition: form-data; name="project_id"\r\n\r\n@@PROJECT@@\r\n`, "utf8"),
        Buffer.from(`--${bnd}\r\nContent-Disposition: form-data; name="name"\r\n\r\n${speaker}\r\n`, "utf8"),
        Buffer.from(`--${bnd}\r\nContent-Disposition: form-data; name="ref_audio"; filename="${speaker}.wav"\r\nContent-Type: audio/wav\r\n\r\n`, "utf8"),
        Buffer.from(mat.bytes),
        Buffer.from(`\r\n--${bnd}--\r\n`, "utf8"),
      ];
      const up = await this.tool.fetch(`${studio}/speakers`, {
        method: "POST",
        headers: { "Content-Type": `multipart/form-data; boundary=${bnd}` },
        body: Buffer.concat(parts),
        signal,
      });
      if (!up.ok) {
        const detail = await errorBody(this, up);
        throw new Error(`上传参考音频到 IndexTTS2 失败（HTTP ${up.status}）${detail ? "：" + detail : ""}`);
      }
    }

    // IndexTTS v2.5 WebUI does not expose use_emo_text (causes HTTP 500); keep override empty so synthesis always succeeds
    const override: Record<string, any> = {};
    const resp = await this.tool.fetch(`${studio}/tts/single`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        project_id: "@@PROJECT@@",
        episode_id: "ep01",
        speaker,
        text,
        output_name: "cineweave_" + newId("tts"),
        override,
        force: true,
      }),
      signal,
    });
    if (!resp.ok) {
      const detail = await errorBody(this, resp);
      throw new Error(`IndexTTS2 合成失败（HTTP ${resp.status}）${detail ? "：" + detail : ""}`);
    }
    const result: any = await resp.json();
    const data = result?.data ?? result;
    const outputPath = data?.output_path ?? data?.outputPath;
    if (typeof outputPath !== "string" || !outputPath.trim()) {
      throw new Error("IndexTTS2 未返回音频路径：" + JSON.stringify(result).slice(0, 300));
    }
    const q = new URLSearchParams({ path: outputPath });
    const downloaded = await downloadBytes(this, `${studio}/files/audio?${q.toString()}`, signal, "audio/wav");
    return [{ mediaType: "audio", type: "binary", data: downloaded.bytes, mimeType: "audio/wav" }];
  },
};
