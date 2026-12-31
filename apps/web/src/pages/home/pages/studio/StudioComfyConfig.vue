<template>
  <section class="cwComputePage">
    <header class="cwPageHeader">
      <div class="cwTitleBlock">
        <span class="cwEyebrow">COMPUTE &amp; COMFYUI</span>
        <h2>算力集群与 ComfyUI</h2>
      </div>
      <div class="cwHeaderRight">
        <div class="cwTabBar" role="tablist" aria-label="算力管理分区">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            role="tab"
            class="cwTabBtn"
            :class="{ active: activeTab === tab.id }"
            :aria-selected="activeTab === tab.id"
            @click="activeTab = tab.id">
            {{ tab.label }}
            <span v-if="tab.id === 'monitor' && nodes.length" class="cwTabCount">{{ onlineCount }}/{{ nodes.length }}</span>
            <span v-else-if="tab.id === 'nodes'" class="cwTabCount">{{ configuredNodes.length }}</span>
            <span v-else-if="tab.id === 'presets'" class="cwTabCount">{{ presets.length }}</span>
          </button>
        </div>
      </div>
    </header>

    <!-- TAB 1: LIVE CLUSTER MONITOR -->
    <div v-if="activeTab === 'monitor'" class="cwTabPane">
      <div class="cwPaneBar">
        <div class="cwStatStrip">
          <div class="cwStatItem">
            <span>在线</span>
            <strong>{{ onlineCount }} / {{ nodes.length }}</strong>
          </div>
          <div class="cwStatDivider" />
          <div class="cwStatItem">
            <span>空闲</span>
            <strong class="ok">{{ summary.idle }}</strong>
          </div>
          <div class="cwStatDivider" />
          <div class="cwStatItem">
            <span>渲染中</span>
            <strong class="warn">{{ summary.running }}</strong>
          </div>
          <div class="cwStatDivider" />
          <div class="cwStatItem">
            <span>排队</span>
            <strong>{{ totalPending }}</strong>
          </div>
          <div class="cwStatDivider" />
          <div class="cwStatItem">
            <span>空闲显存</span>
            <strong>{{ totalFreeVram.toFixed(1) }} GB</strong>
          </div>
        </div>
        <div class="cwPaneActions">
          <el-radio-group v-model="viewMode" size="small">
            <el-radio-button value="cards">卡片</el-radio-button>
            <el-radio-button value="table">列表</el-radio-button>
          </el-radio-group>
          <el-button size="small" :loading="refreshing" :icon="IconRefresh" @click="fetchCluster">刷新</el-button>
        </div>
      </div>

      <div v-if="!nodes.length" class="cwEmptyCard">
        <h3>暂未检测到在线 ComfyUI 节点</h3>
        <p>请先在「节点与算力池」中添加你的 ComfyUI 服务地址，或确认后台轮询服务已启动。</p>
        <el-button type="primary" @click="activeTab = 'nodes'">前往配置节点</el-button>
      </div>

      <!-- Adaptive Cards View (works smoothly for 1, 2, 5, or 20+ nodes) -->
      <div v-else-if="viewMode === 'cards'" class="cwNodeGrid">
        <article v-for="n in nodes" :key="n.id" class="cwNodeCard" :class="n.status">
          <div class="cwNodeTop">
            <span class="cwDot" :class="n.status" />
            <div class="cwNodeIdentity">
              <strong :title="n.label">{{ n.label }}</strong>
              <span :title="n.role">{{ n.role || n.id }}</span>
            </div>
            <el-tag size="small" :type="statusTagType(n.status)" effect="plain">{{ statusLabel(n.status) }}</el-tag>
          </div>
          <div class="cwNodeMetrics">
            <span class="cwGpuModel" :title="n.gpuName">{{ n.gpuName || "未知设备" }}</span>
            <span class="cwVramNum">{{ formatVram(n) }}</span>
          </div>
          <el-progress :percentage="vramUsedPct(n)" :strokeWidth="5" :showText="false" :color="n.status === 'running' ? '#f59e0b' : '#22c55e'" />
          <div class="cwNodeFoot">
            <span>WS {{ n.wsConnected ? "已连" : "断开" }} · 运行 {{ n.runningCount || 0 }} / 排队 {{ n.pendingCount || 0 }}</span>
            <div class="cwInlineBtns">
              <el-button v-if="(n.runningCount || 0) > 0" size="small" type="danger" text @click="sendNodeCmd('interrupt', n.id, n.promptId)">中断</el-button>
              <el-button v-if="(n.pendingCount || 0) > 0" size="small" type="warning" text @click="sendNodeCmd('clear_pending', n.id)">清排队</el-button>
            </div>
          </div>
        </article>
      </div>

      <!-- Compact Table View (scales cleanly to large clusters) -->
      <el-table v-else :data="nodes" class="cwNodeTable" size="small">
        <el-table-column label="节点" min-width="160">
          <template #default="{ row }">
            <div class="cwTableNode">
              <span class="cwDot" :class="row.status" />
              <strong>{{ row.label }}</strong>
              <span class="cwMuted">{{ row.role }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90">
          <template #default="{ row }">
            <el-tag size="small" :type="statusTagType(row.status)" effect="plain">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="显卡" min-width="160" prop="gpuName" showOverflowTooltip />
        <el-table-column label="空闲 / 总显存" width="140">
          <template #default="{ row }"><span class="cwMono">{{ formatVram(row) }}</span></template>
        </el-table-column>
        <el-table-column label="任务 (运行/排队)" width="130">
          <template #default="{ row }"><span class="cwMono">{{ row.runningCount || 0 }} / {{ row.pendingCount || 0 }}</span></template>
        </el-table-column>
        <el-table-column label="操作" width="130" align="right">
          <template #default="{ row }">
            <el-button v-if="(row.runningCount || 0) > 0" size="small" type="danger" text @click="sendNodeCmd('interrupt', row.id, row.promptId)">中断</el-button>
            <el-button v-if="(row.pendingCount || 0) > 0" size="small" type="warning" text @click="sendNodeCmd('clear_pending', row.id)">清排队</el-button>
            <span v-if="!(row.runningCount || 0) && !(row.pendingCount || 0)" class="cwMuted">—</span>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <!-- TAB 2: DYNAMIC NODE POOL CONFIGURATION -->
    <div v-else-if="activeTab === 'nodes'" class="cwTabPane">
      <div class="cwPaneBar">
        <span class="cwPaneDesc">按需添加任意数量的 ComfyUI 节点，系统会自动按队列负载与共享预占均衡派发任务。</span>
        <div class="cwPaneActions">
          <el-button size="small" :icon="IconUpload" @click="openImportDialog">导入 JSON</el-button>
          <el-button size="small" :icon="IconCopy" @click="copySanitizedConfig">导出脱敏模板</el-button>
          <el-button size="small" :icon="IconPlus" @click="addNodeRow">添加节点</el-button>
          <el-button size="small" type="primary" :loading="savingConfig" @click="saveClusterConfig">保存配置</el-button>
        </div>
      </div>

      <div class="cwConfigList">
        <div v-if="!configuredNodes.length" class="cwEmptyCard">
          <h3>尚未配置任何 ComfyUI 节点</h3>
          <p>点击「添加节点」填入 ComfyUI HTTP 地址（例如 <code>http://127.0.0.1:8188</code>）。</p>
          <el-button type="primary" :icon="IconPlus" @click="addNodeRow">添加第一个节点</el-button>
        </div>

        <div v-for="(item, idx) in configuredNodes" :key="item.id" class="cwNodeRow">
          <el-switch v-model="item.enabled" size="small" title="启用/停用该节点" />
          <el-input v-model="item.name" size="small" class="cwFieldName" placeholder="节点名称（如 GPU-1）" />
          <el-input v-model="item.url" size="small" class="cwFieldUrl" placeholder="http://host:8188" />
          <el-checkbox v-model="item.primary" size="small" title="主节点（支持预处理/ControlNet 等完整插件）">主节点</el-checkbox>
          <el-button text size="small" type="danger" :icon="IconTrash" title="移除节点" @click="removeNodeRow(idx)" />
        </div>
      </div>

      <el-collapse class="cwAdvancedBox">
        <el-collapse-item title="高级调度与辅助服务（多实例共享预占 / 人声分离）" name="adv">
          <div class="cwAdvGrid">
            <div class="cwAdvField">
              <label>共享 GPU 预占协调器地址（可选）</label>
              <el-input v-model="advanced.leaseUrl" size="small" placeholder="http://127.0.0.1:19437/leases" />
              <small>多平台共用同一批显卡时填写，留空则使用本实例本地预占。</small>
            </div>
            <div class="cwAdvField">
              <label>当前实例标识（leaseOwner）</label>
              <el-input v-model="advanced.leaseOwner" size="small" placeholder="cineweave" />
              <small>用于共享调度器区分不同实例的预占记录。</small>
            </div>
            <div class="cwAdvField">
              <label>人声分离服务地址（可选）</label>
              <el-input v-model="advanced.vocalsUrl" size="small" placeholder="http://127.0.0.1:19449/vocals" />
              <small>启用「去 BGM 保人声」音频模式时调用。</small>
            </div>
          </div>
        </el-collapse-item>
      </el-collapse>
    </div>

    <!-- TAB 3: EDITABLE & SHAREABLE WORKFLOW PRESETS -->
    <div v-else class="cwTabPane">
      <div class="cwPaneBar">
        <span class="cwPaneDesc">管理可复用的生成参数预设，支持自由新增、修改并导出 JSON 与团队共享。</span>
        <div class="cwPaneActions">
          <el-button size="small" @click="restoreDefaultPresets">恢复默认预设</el-button>
          <el-button size="small" type="primary" :icon="IconPlus" @click="openPresetEditor()">新建预设</el-button>
        </div>
      </div>

      <div class="cwPresetGrid">
        <article v-for="p in presets" :key="p.id" class="cwPresetCard">
          <div class="cwPresetHead">
            <strong>{{ p.name }}</strong>
            <el-tag size="small" effect="plain">{{ p.model }}</el-tag>
          </div>
          <p v-if="p.notes" class="cwPresetNotes">{{ p.notes }}</p>
          <dl class="cwParamGrid">
            <div><dt>分辨率</dt><dd>{{ p.resolution }}</dd></div>
            <div><dt>采样步数</dt><dd>{{ p.steps }} 步</dd></div>
            <div><dt>帧率</dt><dd>{{ p.fps }} fps</dd></div>
            <div><dt>音频模式</dt><dd>{{ p.audioMode }}</dd></div>
          </dl>
          <footer class="cwPresetFoot">
            <el-button size="small" text :icon="IconCopy" @click="copyText(JSON.stringify(p, null, 2), p.name)">复制 JSON</el-button>
            <el-button size="small" text :icon="IconEdit" @click="openPresetEditor(p)">编辑</el-button>
            <el-button size="small" text type="danger" :icon="IconTrash" @click="deletePreset(p.id)">删除</el-button>
          </footer>
        </article>
      </div>
    </div>

    <!-- Import Config Dialog -->
    <el-dialog v-model="importVisible" title="从 JSON 导入节点配置" width="min(560px, 92vw)" alignCenter appendToBody>
      <el-input v-model="importText" type="textarea" :rows="8" placeholder="粘贴 CineWeave 节点配置 JSON…" />
      <template #footer>
        <el-button @click="importVisible = false">取消</el-button>
        <el-button type="primary" @click="applyImportedConfig">解析并填入</el-button>
      </template>
    </el-dialog>

    <!-- Preset Editor Dialog -->
    <el-dialog v-model="presetDialogVisible" :title="editingPresetId ? '编辑参数预设' : '新建参数预设'" width="min(520px, 92vw)" alignCenter appendToBody>
      <el-form labelPosition="top" size="small">
        <el-form-item label="预设名称">
          <el-input v-model="presetDraft.name" placeholder="例如：角色对白 · 高清" />
        </el-form-item>
        <div class="cwFormTwoCol">
          <el-form-item label="模型 ID">
            <el-input v-model="presetDraft.model" placeholder="h3-r2v" />
          </el-form-item>
          <el-form-item label="分辨率">
            <el-input v-model="presetDraft.resolution" placeholder="1344x768" />
          </el-form-item>
          <el-form-item label="采样步数">
            <el-input-number v-model="presetDraft.steps" :min="1" :max="100" />
          </el-form-item>
          <el-form-item label="帧率 (FPS)">
            <el-input-number v-model="presetDraft.fps" :min="8" :max="60" />
          </el-form-item>
        </div>
        <el-form-item label="音频模式">
          <el-select v-model="presetDraft.audioMode">
            <el-option value="guide" label="guide（引导口型）" />
            <el-option value="vocals" label="vocals（去 BGM 保人声）" />
            <el-option value="dub_only" label="dub_only（后配人声不驱动口型）" />
            <el-option value="original" label="original（保留原声）" />
            <el-option value="none" label="none（无音频）" />
          </el-select>
        </el-form-item>
        <el-form-item label="适用说明">
          <el-input v-model="presetDraft.notes" type="textarea" :rows="2" placeholder="简述适用镜头类型或注意事项" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="presetDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="savingPresets" @click="savePresetDraft">保存预设</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import { ElMessage } from "element-plus";
import { IconCopy, IconEdit, IconPlus, IconRefresh, IconTrash, IconUpload } from "@tabler/icons-vue";
import { saveSettings, settings } from "@/stores/settings";

type ClusterNode = {
  id: string;
  label: string;
  role: string;
  status: string;
  wsConnected?: boolean;
  runningCount?: number;
  pendingCount?: number;
  promptId?: string;
  vramFreeGB?: number;
  vramTotalGB?: number;
  gpuName?: string;
};

type ConfiguredNode = {
  id: string;
  name: string;
  url: string;
  primary: boolean;
  enabled: boolean;
};

type WorkflowPreset = {
  id: string;
  name: string;
  model: string;
  resolution: string;
  steps: number;
  fps: number;
  audioMode: string;
  notes: string;
};

const tabs = [
  { id: "monitor" as const, label: "集群监控" },
  { id: "nodes" as const, label: "节点与算力池" },
  { id: "presets" as const, label: "参数预设" },
];

const DEFAULT_PRESETS: WorkflowPreset[] = [
  { id: "dialogue-hq", name: "角色对白 · 口型同步", model: "h3-r2v", resolution: "1344x768", steps: 20, fps: 24, audioMode: "vocals", notes: "人物近中景对白，分离背景音仅保留人声驱动口型。" },
  { id: "firstlast-lock", name: "首尾帧运镜 · 锁定起止", model: "h3-firstlast", resolution: "1344x768", steps: 20, fps: 24, audioMode: "none", notes: "严格锁定首帧与尾帧构图，适合镜头转场与运镜控制。" },
  { id: "turbo-preview", name: "快速抽卡预览", model: "h3-r2v", resolution: "896x512", steps: 8, fps: 24, audioMode: "guide", notes: "前期快速验证动作与构图节奏，定稿后切换高步数精渲。" },
];

const activeTab = ref<"monitor" | "nodes" | "presets">("monitor");
const viewMode = ref<"cards" | "table">("cards");
const refreshing = ref(false);
const savingConfig = ref(false);
const savingPresets = ref(false);

const nodes = ref<ClusterNode[]>([]);
const summary = ref({ running: 0, idle: 0, slow: 0, offline: 0 });
let pollTimer: ReturnType<typeof setInterval> | undefined;

const configuredNodes = ref<ConfiguredNode[]>([]);
const advanced = reactive({
  leaseUrl: "",
  leaseOwner: "cineweave",
  vocalsUrl: "",
});

const presets = ref<WorkflowPreset[]>([]);
const importVisible = ref(false);
const importText = ref("");
const presetDialogVisible = ref(false);
const editingPresetId = ref("");
const presetDraft = reactive<Omit<WorkflowPreset, "id">>({
  name: "",
  model: "h3-r2v",
  resolution: "1344x768",
  steps: 20,
  fps: 24,
  audioMode: "guide",
  notes: "",
});

const onlineCount = computed(() => nodes.value.filter(n => n.status !== "offline").length);
const totalPending = computed(() => nodes.value.reduce((acc, n) => acc + (Number(n.pendingCount) || 0), 0));
const totalFreeVram = computed(() => nodes.value.reduce((acc, n) => acc + (Number(n.vramFreeGB) || 0), 0));

function uid() {
  return crypto.randomUUID?.() || `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function statusLabel(st: string) {
  if (st === "idle") return "空闲";
  if (st === "running") return "渲染中";
  if (st === "slow") return "繁忙";
  return "离线";
}

function statusTagType(st: string) {
  if (st === "idle") return "success";
  if (st === "running") return "warning";
  return "danger";
}

function formatVram(n: ClusterNode) {
  if (n.vramFreeGB === undefined || n.vramTotalGB === undefined) return "—";
  return `${n.vramFreeGB} / ${n.vramTotalGB} GB`;
}

function vramUsedPct(n: ClusterNode) {
  const free = Number(n.vramFreeGB);
  const total = Number(n.vramTotalGB);
  if (!Number.isFinite(free) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round(((total - free) / total) * 100)));
}

function loadFromSettings() {
  const cfg = (settings.value.mediaProviderConfigs as Record<string, any> | undefined)?.cineweaveLocal;
  if (cfg && typeof cfg === "object") {
    advanced.leaseUrl = String(cfg.leaseUrl || "");
    advanced.leaseOwner = String(cfg.leaseOwner || "cineweave");
    advanced.vocalsUrl = String(cfg.vocalsUrl || "");
    if (Array.isArray(cfg.nodes) && cfg.nodes.length) {
      configuredNodes.value = cfg.nodes.map((n: any, i: number) => ({
        id: String(n.id || uid()),
        name: String(n.name || `节点 ${i + 1}`),
        url: String(n.url || ""),
        primary: Boolean(n.primary),
        enabled: n.enabled !== false,
      }));
    } else {
      const primaryUrl = String(cfg.comfyUrl || "").trim();
      const pool = String(cfg.h3MaxUrl || "").split(",").map(s => s.trim()).filter(Boolean);
      const urls = Array.from(new Set([primaryUrl, ...pool].filter(Boolean)));
      configuredNodes.value = urls.map((url, i) => ({
        id: uid(),
        name: url === primaryUrl ? "主节点" : `节点 ${i + 1}`,
        url,
        primary: url === primaryUrl || i === 0,
        enabled: true,
      }));
    }
  }
  const savedPresets = settings.value.cineweaveWorkflowPresets;
  if (Array.isArray(savedPresets) && savedPresets.length) {
    presets.value = savedPresets.map((p: any) => ({ ...p }));
  } else {
    presets.value = DEFAULT_PRESETS.map(p => ({ ...p }));
  }
}

function addNodeRow() {
  configuredNodes.value.push({
    id: uid(),
    name: `节点 ${configuredNodes.value.length + 1}`,
    url: "http://127.0.0.1:8188",
    primary: configuredNodes.value.length === 0,
    enabled: true,
  });
}

function removeNodeRow(idx: number) {
  configuredNodes.value.splice(idx, 1);
}

async function saveClusterConfig() {
  const active = configuredNodes.value.filter(n => n.enabled && n.url.trim());
  const primary = active.find(n => n.primary) || active[0];
  const comfyUrl = primary ? primary.url.trim().replace(/\/+$/, "") : "";
  const h3MaxUrl = active.map(n => n.url.trim().replace(/\/+$/, "")).join(",");

  savingConfig.value = true;
  try {
    const existing = (settings.value.mediaProviderConfigs as Record<string, any>) || {};
    await saveSettings(() => ({
      mediaProviderConfigs: {
        ...existing,
        cineweaveLocal: {
          ...(existing.cineweaveLocal || {}),
          comfyUrl,
          h3MaxUrl,
          nodes: configuredNodes.value.map(n => ({ ...n, url: n.url.trim().replace(/\/+$/, "") })),
          leaseUrl: advanced.leaseUrl.trim(),
          leaseOwner: advanced.leaseOwner.trim() || "cineweave",
          ...(advanced.vocalsUrl.trim() ? { vocalsUrl: advanced.vocalsUrl.trim() } : {}),
        },
      },
    }));
    ElMessage.success(`已保存 ${active.length} 个启用节点的算力配置`);
  } catch (e) {
    ElMessage.error("保存失败：" + String(e));
  } finally {
    savingConfig.value = false;
  }
}

function openImportDialog() {
  importText.value = "";
  importVisible.value = true;
}

function applyImportedConfig() {
  try {
    const data = JSON.parse(importText.value);
    if (Array.isArray(data?.nodes)) {
      configuredNodes.value = data.nodes.map((n: any, i: number) => ({
        id: uid(),
        name: String(n.name || `节点 ${i + 1}`),
        url: String(n.url || ""),
        primary: Boolean(n.primary),
        enabled: n.enabled !== false,
      }));
    }
    if (data?.leaseUrl !== undefined) advanced.leaseUrl = String(data.leaseUrl || "");
    if (data?.vocalsUrl !== undefined) advanced.vocalsUrl = String(data.vocalsUrl || "");
    importVisible.value = false;
    ElMessage.success("已解析配置，请核对地址后点击「保存配置」");
  } catch {
    ElMessage.error("JSON 格式无效，请检查内容");
  }
}

async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    ElMessage.success(`已复制：${label}`);
  } catch {
    ElMessage.warning("无法写入剪贴板");
  }
}

function copySanitizedConfig() {
  const sanitized = {
    schema: "cineweave-cluster-config/v1",
    nodes: configuredNodes.value.map((n, i) => ({
      name: n.name || `worker-${i + 1}`,
      url: `http://<comfyui-host-${i + 1}>:8188`,
      primary: n.primary,
      enabled: n.enabled,
    })),
    leaseUrl: "http://127.0.0.1:19437/leases",
    vocalsUrl: "http://127.0.0.1:19449/vocals",
  };
  void copyText(JSON.stringify(sanitized, null, 2), "脱敏集群配置模板");
}

function openPresetEditor(p?: WorkflowPreset) {
  if (p) {
    editingPresetId.value = p.id;
    Object.assign(presetDraft, { name: p.name, model: p.model, resolution: p.resolution, steps: p.steps, fps: p.fps, audioMode: p.audioMode, notes: p.notes });
  } else {
    editingPresetId.value = "";
    Object.assign(presetDraft, { name: "", model: "h3-r2v", resolution: "1344x768", steps: 20, fps: 24, audioMode: "guide", notes: "" });
  }
  presetDialogVisible.value = true;
}

async function persistPresets(list: WorkflowPreset[]) {
  savingPresets.value = true;
  try {
    await saveSettings(() => ({ cineweaveWorkflowPresets: list }));
    presets.value = list;
  } catch (e) {
    ElMessage.error("保存预设失败：" + String(e));
  } finally {
    savingPresets.value = false;
  }
}

async function savePresetDraft() {
  if (!presetDraft.name.trim()) return ElMessage.warning("请填写预设名称");
  const next = [...presets.value];
  const entry: WorkflowPreset = {
    id: editingPresetId.value || uid(),
    name: presetDraft.name.trim(),
    model: presetDraft.model.trim() || "h3-r2v",
    resolution: presetDraft.resolution.trim() || "1344x768",
    steps: Number(presetDraft.steps) || 20,
    fps: Number(presetDraft.fps) || 24,
    audioMode: presetDraft.audioMode || "guide",
    notes: presetDraft.notes.trim(),
  };
  const idx = next.findIndex(x => x.id === entry.id);
  if (idx >= 0) next[idx] = entry;
  else next.push(entry);
  await persistPresets(next);
  presetDialogVisible.value = false;
  ElMessage.success("预设已保存");
}

async function deletePreset(id: string) {
  await persistPresets(presets.value.filter(p => p.id !== id));
  ElMessage.success("已删除预设");
}

async function restoreDefaultPresets() {
  await persistPresets(DEFAULT_PRESETS.map(p => ({ ...p })));
  ElMessage.success("已恢复默认预设");
}

async function fetchCluster() {
  refreshing.value = true;
  try {
    const r = await fetch(`/comfy_status.json?t=${Date.now()}`, { cache: "no-store" });
    if (r.ok) {
      const j = await r.json();
      nodes.value = Array.isArray(j?.nodes) ? j.nodes : [];
      if (j?.summary) summary.value = j.summary;
      if (nodes.value.length > 8 && viewMode.value === "cards") viewMode.value = "table";
    }
  } catch {} finally {
    refreshing.value = false;
  }
}

async function sendNodeCmd(action: string, nodeId: string, promptId?: string) {
  try {
    await fetch("/api/assets/save?path=_comfy_hud_cmd.json", {
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream" },
      body: JSON.stringify({ action, nodeId, promptId, ts: Date.now() }),
    });
    ElMessage.success(action === "interrupt" ? "已发送中断指令" : "已清空排队任务");
    setTimeout(() => void fetchCluster(), 1000);
  } catch (e) {
    ElMessage.error(String(e));
  }
}

onMounted(() => {
  loadFromSettings();
  void fetchCluster();
  pollTimer = setInterval(() => void fetchCluster(), 4000);
});

onBeforeUnmount(() => {
  if (pollTimer) clearInterval(pollTimer);
});
</script>

<style lang="scss" scoped>
.cwComputePage {
  max-width: 1360px;
  margin-inline: auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.cwPageHeader {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--cw-border-hairline);

  .cwEyebrow {
    display: inline-block; margin-bottom: 4px; color: var(--el-color-primary);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; font-weight: 700; letter-spacing: 0.14em;
  }
  h2 { margin: 0; font-size: 24px; font-weight: 700; letter-spacing: -0.02em; }
}

.cwTabBar {
  display: inline-flex;
  padding: 4px;
  border-radius: 12px;
  border: 1px solid var(--cw-border-hairline);
  background: var(--el-fill-color-lighter);
  gap: 4px;
}

.cwTabBtn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--el-text-color-secondary);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;

  &:hover { color: var(--el-text-color-primary); }
  &.active {
    background: var(--cw-surface);
    color: var(--el-text-color-primary);
    font-weight: 600;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
  }
  .cwTabCount {
    padding: 1px 6px; border-radius: 99px; font-size: 11px; font-variant-numeric: tabular-nums;
    background: var(--el-fill-color); color: var(--el-text-color-secondary);
  }
  &.active .cwTabCount { background: var(--el-color-primary-light-9); color: var(--el-color-primary); }
}

.cwTabPane {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.cwPaneBar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;

  .cwPaneDesc { color: var(--el-text-color-secondary); font-size: 13px; }
  .cwPaneActions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
}

.cwStatStrip {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
  padding: 8px 16px;
  border-radius: 12px;
  border: 1px solid var(--cw-border-hairline);
  background: var(--cw-surface);

  .cwStatItem {
    display: flex; align-items: baseline; gap: 8px;
    span { font-size: 12px; color: var(--el-text-color-secondary); }
    strong { font-size: 15px; font-weight: 700; font-variant-numeric: tabular-nums; }
    strong.ok { color: #22c55e; }
    strong.warn { color: var(--el-color-primary); }
  }
  .cwStatDivider { width: 1px; height: 16px; background: var(--cw-border-hairline); }
}

.cwEmptyCard {
  padding: 52px 24px;
  border: 1px dashed var(--el-border-color);
  border-radius: 14px;
  background: var(--cw-surface);
  text-align: center;
  h3 { margin: 0 0 8px; font-size: 16px; }
  p { margin: 0 0 16px; color: var(--el-text-color-secondary); font-size: 13px; }
}

.cwNodeGrid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 14px;
}

.cwNodeCard {
  padding: 14px 16px;
  border: 1px solid var(--cw-border-hairline);
  border-radius: 14px;
  background: var(--cw-surface);
  display: flex; flex-direction: column; gap: 10px;

  &.running { border-color: rgba(245, 158, 11, 0.45); }
  &.offline { opacity: 0.62; }
}

.cwNodeTop {
  display: flex; align-items: center; gap: 10px;
  .cwNodeIdentity {
    flex: 1; min-width: 0; display: flex; flex-direction: column;
    strong { font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    span { font-size: 11px; color: var(--el-text-color-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  }
}

.cwDot {
  width: 8px; height: 8px; border-radius: 99px; flex-shrink: 0;
  &.idle { background: #22c55e; }
  &.running { background: #f59e0b; box-shadow: 0 0 8px #f59e0b; }
  &.offline { background: #ef4444; }
}

.cwNodeMetrics {
  display: flex; justify-content: space-between; gap: 8px; font-size: 11px; color: var(--el-text-color-secondary);
  .cwGpuModel { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cwVramNum { flex-shrink: 0; font-variant-numeric: tabular-nums; }
}

.cwNodeFoot {
  display: flex; align-items: center; justify-content: space-between; font-size: 11px; color: var(--el-text-color-secondary);
  .cwInlineBtns { display: flex; gap: 4px; }
}

.cwNodeTable {
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--cw-border-hairline);
}
.cwTableNode { display: flex; align-items: center; gap: 8px; }
.cwMuted { color: var(--el-text-color-secondary); font-size: 12px; }
.cwMono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }

.cwConfigList {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cwNodeRow {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--cw-border-hairline);
  border-radius: 12px;
  background: var(--cw-surface);

  .cwFieldName { width: 180px; }
  .cwFieldUrl { flex: 1; min-width: 220px; }
}

.cwAdvancedBox {
  border: 1px solid var(--cw-border-hairline);
  border-radius: 12px;
  overflow: hidden;
  background: var(--cw-surface);
  :deep(.el-collapse-item__header) { padding: 0 16px; background: transparent; font-weight: 600; font-size: 13px; }
  :deep(.el-collapse-item__wrap) { background: transparent; border-top: 1px solid var(--cw-border-hairline); }
  :deep(.el-collapse-item__content) { padding: 16px; }
}

.cwAdvGrid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 14px;

  .cwAdvField {
    display: flex; flex-direction: column; gap: 6px;
    label { font-size: 12px; font-weight: 600; color: var(--el-text-color-primary); }
    small { font-size: 11px; color: var(--el-text-color-secondary); }
  }
}

.cwPresetGrid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
}

.cwPresetCard {
  padding: 16px;
  border: 1px solid var(--cw-border-hairline);
  border-radius: 14px;
  background: var(--cw-surface);
  display: flex; flex-direction: column; gap: 10px;

  .cwPresetHead { display: flex; align-items: center; justify-content: space-between; gap: 8px; strong { font-size: 14px; } }
  .cwPresetNotes { margin: 0; font-size: 12px; color: var(--el-text-color-secondary); line-height: 1.5; }
  .cwParamGrid {
    margin: 0; padding: 10px 12px; border-radius: 10px; background: var(--el-fill-color-lighter);
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 12px; font-size: 12px; flex: 1;
    dt { color: var(--el-text-color-secondary); font-size: 11px; }
    dd { margin: 2px 0 0; font-weight: 600; }
  }
  .cwPresetFoot {
    display: flex; justify-content: flex-end; gap: 4px; padding-top: 8px; border-top: 1px solid var(--cw-border-hairline);
  }
}

.cwFormTwoCol {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
</style>
