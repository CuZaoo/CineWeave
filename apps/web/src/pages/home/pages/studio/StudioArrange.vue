<template>
  <section class="cwStudioPage">
    <header class="cwPageHeader">
      <div class="cwTitleBlock">
        <span class="cwEyebrow">PRE-PRODUCTION · SHOT ARRANGEMENT</span>
        <h2>素材编排台</h2>
        <p class="cwSubtitle">将图片、正脸参考与对白音频分组配对，一键套用模板生成可编辑画布。</p>
      </div>
      <div class="cwToolbar">
        <el-select v-model="currentListId" class="cwListSelect" placeholder="选择编排清单" @change="persistState">
          <el-option v-for="l in state.lists" :key="l.id" :label="l.name" :value="l.id" />
        </el-select>
        <el-button :icon="IconFolderPlus" @click="createList">新建清单</el-button>
        <el-select v-model="defaultMode" class="cwModeSelect">
          <el-option :value="0" label="单人说话" />
          <el-option :value="1" label="首尾帧运镜台" />
          <el-option :value="2" label="多图参考" />
        </el-select>
        <el-button type="primary" :icon="IconPlus" @click="addGroup">新增镜头组</el-button>
      </div>
    </header>

    <div v-if="loading" class="cwEmptyState">正在读取编排清单…</div>
    <div v-else-if="!currentGroups.length" class="cwEmptyCard">
      <div class="cwEmptyIcon"><icon-layout-grid :size="32" /></div>
      <h3>当前清单还没有镜头分组</h3>
      <p>点击右上角「新增镜头组」，为每个镜头配置参考图片与音频，即可一键生成 H3 视频画布。</p>
      <el-button type="primary" :icon="IconPlus" @click="addGroup">创建第一个镜头组</el-button>
    </div>

    <div v-else class="cwGroupGrid">
      <article v-for="(g, idx) in currentGroups" :key="g.id" class="cwGroupCard">
        <div class="cwCardTop">
          <span class="cwShotIndex">{{ String(idx + 1).padStart(3, "0") }}</span>
          <el-input v-model="g.title" size="small" class="cwTitleInput" placeholder="镜头名称（可选）" @blur="persistState" />
          <el-select v-model="g.mode" size="small" class="cwCardMode" @change="persistState">
            <el-option :value="0" label="单人说话" />
            <el-option :value="1" label="首尾帧" />
            <el-option :value="2" label="多图参考" />
          </el-select>
          <div class="cwMiniActions">
            <el-button text size="small" :disabled="idx === 0" title="前移" @click="moveGroup(idx, -1)"><icon-arrow-left :size="15" /></el-button>
            <el-button text size="small" :disabled="idx === currentGroups.length - 1" title="后移" @click="moveGroup(idx, 1)"><icon-arrow-right :size="15" /></el-button>
            <el-button text size="small" type="danger" title="删除组" @click="removeGroup(idx)"><icon-trash :size="15" /></el-button>
          </div>
        </div>

        <div class="cwSlots">
          <!-- Primary / Start Image -->
          <div class="cwSlot">
            <div class="cwSlotLabel">{{ g.mode === 1 ? "首帧图" : "主参考图" }}</div>
            <div class="cwMediaBox" @click="openPicker(g, 'image', 'image')">
              <img v-if="g.image" :src="mediaUrl(g.image)" alt="" />
              <span v-else class="cwSlotPlaceholder">+ 选择图片</span>
            </div>
            <div v-if="g.image" class="cwSlotFoot">
              <span class="cwFileName" :title="g.image">{{ baseName(g.image) }}</span>
              <button type="button" class="cwClearBtn" @click="clearField(g, 'image')">清除</button>
            </div>
          </div>

          <!-- Second slot: Face (mode 0) / End frame (mode 1) / Extra image (mode 2) -->
          <div v-if="g.mode === 0" class="cwSlot">
            <div class="cwSlotLabel">高清正脸（可选）</div>
            <div class="cwMediaBox" @click="openPicker(g, 'face', 'image')">
              <img v-if="g.face" :src="mediaUrl(g.face)" alt="" />
              <span v-else class="cwSlotPlaceholder">+ 选择正脸</span>
            </div>
            <div v-if="g.face" class="cwSlotFoot">
              <span class="cwFileName" :title="g.face">{{ baseName(g.face) }}</span>
              <button type="button" class="cwClearBtn" @click="clearField(g, 'face')">清除</button>
            </div>
          </div>

          <div v-else-if="g.mode === 1" class="cwSlot">
            <div class="cwSlotLabel">尾帧图</div>
            <div class="cwMediaBox" @click="openPicker(g, 'end', 'image')">
              <img v-if="g.end" :src="mediaUrl(g.end)" alt="" />
              <span v-else class="cwSlotPlaceholder">+ 选择尾帧</span>
            </div>
            <div v-if="g.end" class="cwSlotFoot">
              <span class="cwFileName" :title="g.end">{{ baseName(g.end) }}</span>
              <button type="button" class="cwClearBtn" @click="clearField(g, 'end')">清除</button>
            </div>
          </div>

          <div v-else class="cwSlot">
            <div class="cwSlotLabel">附加参考图（最多 3 张）</div>
            <div class="cwMultiList">
              <div v-for="(ex, ei) in (g.extras || [])" :key="ei" class="cwMiniThumb">
                <img :src="mediaUrl(ex)" alt="" />
                <button type="button" class="cwMiniDel" @click="removeExtra(g, ei)">×</button>
              </div>
              <button v-if="(g.extras || []).length < 3" type="button" class="cwAddMini" @click="openPicker(g, 'extras', 'image')">+</button>
            </div>
          </div>

          <!-- Audio slot for mode 0 & mode 2 -->
          <div v-if="g.mode !== 1" class="cwSlot cwAudioSlot">
            <div class="cwSlotLabel">对白 / 引导音频</div>
            <div class="cwAudioBox">
              <audio v-if="g.audio" :ref="el => setAudioRef(g.id, el as HTMLAudioElement | null)" :src="mediaUrl(g.audio)" controls preload="metadata" />
              <el-button v-else size="small" plain @click="openPicker(g, 'audio', 'audio')">选择音频文件</el-button>
            </div>
            <div v-if="g.audio" class="cwSlotFoot">
              <span class="cwFileName" :title="g.audio">{{ baseName(g.audio) }}</span>
              <button type="button" class="cwClearBtn" @click="clearField(g, 'audio')">清除</button>
            </div>
          </div>
        </div>

        <footer class="cwCardFoot">
          <span v-if="g.path" class="cwCanvasTag" :title="g.path">已关联：{{ baseName(g.path) }}</span>
          <span v-else class="cwCanvasTag muted">尚未生成画布</span>
          <div class="cwFootBtns">
            <el-button v-if="g.path" size="small" @click="openCanvas(g.path)">打开画布</el-button>
            <el-button size="small" type="primary" :loading="creatingId === g.id" :disabled="!canCreate(g) || !!creatingId" @click="createCanvas(g)">
              {{ g.path ? "重新生成画布" : "一键生成画布" }}
            </el-button>
          </div>
        </footer>
      </article>
    </div>

    <el-dialog v-model="pickerVisible" :title="pickerKind === 'audio' ? '选择工作区音频素材' : '选择工作区图片素材'" width="min(760px, 92vw)" alignCenter appendToBody>
      <div class="cwPickerToolbar">
        <el-input v-model="pickerQuery" placeholder="按文件名筛选素材…" clearable />
        <el-button :loading="loadingAssets" @click="loadAssetChoices">刷新素材列表</el-button>
      </div>
      <div v-if="!filteredAssets.length" class="cwEmptyState">未找到匹配素材，请先在「素材库」中上传文件。</div>
      <div v-else class="cwAssetGrid">
        <button v-for="a in filteredAssets" :key="a.path" type="button" class="cwAssetTile" @click="selectAsset(a.path)">
          <img v-if="pickerKind === 'image'" :src="mediaUrl(a.path)" alt="" loading="lazy" />
          <div v-else class="cwAudioBadge">♪</div>
          <span class="cwAssetName" :title="a.path">{{ baseName(a.path) }}</span>
        </button>
      </div>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { IconArrowLeft, IconArrowRight, IconFolderPlus, IconLayoutGrid, IconPlus, IconTrash } from "@tabler/icons-vue";
import { useWorkspaceStore } from "@/stores/workspace";

type ArrangeGroup = {
  id: string;
  title?: string;
  mode: 0 | 1 | 2;
  image?: string;
  face?: string;
  end?: string;
  extras?: string[];
  audio?: string;
  path?: string;
};

type ArrangeList = {
  id: string;
  name: string;
  items: ArrangeGroup[];
  clips?: any[];
};

type ArrangeDoc = {
  current: string;
  lists: ArrangeList[];
};

const emit = defineEmits<{ openProject: [directory: string] }>();
const workspaceStore = useWorkspaceStore();
const directory = computed(() => workspaceStore.project?.directory || workspaceStore.projectList[0]?.directory || "/app/data/workspaces/Demo");

const loading = ref(true);
const creatingId = ref("");
const defaultMode = ref<0 | 1 | 2>(0);
const state = ref<ArrangeDoc>({ current: "", lists: [] });
const audioEls = new Map<string, HTMLAudioElement>();

const currentListId = computed({
  get: () => state.value.current,
  set: (v: string) => { state.value.current = v; },
});
const currentList = computed(() => state.value.lists.find(l => l.id === state.value.current) || state.value.lists[0]);
const currentGroups = computed(() => currentList.value?.items || []);

const pickerVisible = ref(false);
const pickerKind = ref<"image" | "audio">("image");
const pickerTarget = ref<{ group: ArrangeGroup; field: "image" | "face" | "end" | "audio" | "extras" } | null>(null);
const pickerQuery = ref("");
const loadingAssets = ref(false);
const assetChoices = ref<{ path: string; kind: "image" | "audio" }[]>([]);

const filteredAssets = computed(() => {
  const q = pickerQuery.value.trim().toLowerCase();
  return assetChoices.value.filter(a => a.kind === pickerKind.value && (!q || a.path.toLowerCase().includes(q)));
});

function setAudioRef(id: string, el: HTMLAudioElement | null) {
  if (el) audioEls.set(id, el);
  else audioEls.delete(id);
}

function uid() {
  return crypto.randomUUID?.() || `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function baseName(p: string) {
  return String(p || "").split("/").filter(Boolean).pop() || p;
}

function mediaUrl(rel: string) {
  const clean = String(rel || "").replace(/^\/+/, "");
  if (clean.startsWith("成片库/")) return "/hud_lib/" + clean.slice(4).split("/").map(encodeURIComponent).join("/");
  return "/hud_media/" + clean.split("/").map(encodeURIComponent).join("/");
}

async function loadState() {
  loading.value = true;
  try {
    const q = new URLSearchParams({ directory: directory.value, path: "assets/arrangement-v1.json" });
    const res = await fetch(`/api/workspaces/files/read?${q}`, { headers: { "x-toonflow-workspace": "1" } });
    if (res.ok) {
      const parsed = await res.json();
      const doc: ArrangeDoc = typeof parsed?.data === "string" ? JSON.parse(parsed.data) : (parsed?.data ?? parsed);
      if (doc && Array.isArray(doc.lists) && doc.lists.length) {
        state.value = doc;
        if (!state.value.lists.some(l => l.id === state.value.current)) state.value.current = state.value.lists[0]!.id;
        return;
      }
    }
  } catch {} finally {
    loading.value = false;
  }
  const id = uid();
  state.value = { current: id, lists: [{ id, name: "默认编排清单", items: [], clips: [] }] };
}

async function persistState() {
  try {
    const q = new URLSearchParams({ directory: directory.value, path: "assets/arrangement-v1.json" });
    await fetch(`/api/workspaces/files/write?${q}`, {
      method: "PUT",
      headers: { "x-toonflow-workspace": "1", "Content-Type": "application/octet-stream" },
      body: JSON.stringify(state.value),
    });
  } catch (e) {
    console.warn("保存编排清单失败", e);
  }
}

async function createList() {
  try {
    const { value } = await ElMessageBox.prompt("请输入新编排清单名称", "新建清单", {
      confirmButtonText: "创建", cancelButtonText: "取消", inputValue: `清单 ${state.value.lists.length + 1}`,
    });
    const name = value.trim();
    if (!name) return;
    const id = uid();
    state.value.lists.push({ id, name, items: [], clips: [] });
    state.value.current = id;
    await persistState();
  } catch {}
}

function addGroup() {
  if (!currentList.value) return;
  currentList.value.items.push({ id: uid(), title: "", mode: defaultMode.value, extras: [] });
  void persistState();
}

function moveGroup(idx: number, delta: number) {
  const list = currentList.value?.items;
  if (!list) return;
  const next = idx + delta;
  if (next < 0 || next >= list.length) return;
  const [item] = list.splice(idx, 1);
  list.splice(next, 0, item!);
  void persistState();
}

function removeGroup(idx: number) {
  currentList.value?.items.splice(idx, 1);
  void persistState();
}

function clearField(g: ArrangeGroup, field: "image" | "face" | "end" | "audio") {
  g[field] = "";
  void persistState();
}

function removeExtra(g: ArrangeGroup, idx: number) {
  g.extras?.splice(idx, 1);
  void persistState();
}

async function loadAssetChoices() {
  loadingAssets.value = true;
  const found: { path: string; kind: "image" | "audio" }[] = [];
  const imgRe = /\.(png|jpe?g|webp|gif|bmp)$/i;
  const audRe = /\.(wav|mp3|flac|m4a|ogg|aac)$/i;
  async function walk(relDir: string, depth: number) {
    if (depth > 3) return;
    try {
      const q = new URLSearchParams({ path: relDir });
      const r = await fetch(`/api/assets/list?${q}`, { headers: { "x-toonflow-workspace": "1" } });
      if (!r.ok) return;
      const j = await r.json();
      const entries = Array.isArray(j?.data?.entries) ? j.data.entries : (Array.isArray(j?.data) ? j.data : []);
      for (const e of entries) {
        const p = String(e.path || e.name || "");
        if (!p || p.startsWith("_comfy_hud")) continue;
        if (e.type === "directory") {
          await walk(p, depth + 1);
        } else if (imgRe.test(p)) {
          found.push({ path: p, kind: "image" });
        } else if (audRe.test(p)) {
          found.push({ path: p, kind: "audio" });
        }
      }
    } catch {}
  }
  await walk("", 0);
  assetChoices.value = found;
  loadingAssets.value = false;
}

function openPicker(group: ArrangeGroup, field: "image" | "face" | "end" | "audio" | "extras", kind: "image" | "audio") {
  pickerTarget.value = { group, field };
  pickerKind.value = kind;
  pickerQuery.value = "";
  pickerVisible.value = true;
  if (!assetChoices.value.length) void loadAssetChoices();
}

function selectAsset(path: string) {
  if (!pickerTarget.value) return;
  const { group, field } = pickerTarget.value;
  if (field === "extras") {
    if (!Array.isArray(group.extras)) group.extras = [];
    if (!group.extras.includes(path) && group.extras.length < 3) group.extras.push(path);
  } else {
    group[field] = path;
  }
  pickerVisible.value = false;
  void persistState();
}

function canCreate(g: ArrangeGroup) {
  if (g.mode === 1) return Boolean(g.image && g.end);
  if (g.mode === 2) return Boolean(g.image);
  return Boolean(g.image);
}

async function openCanvas(_canvasPath: string) {
  emit("openProject", directory.value);
}

async function createCanvas(g: ArrangeGroup) {
  creatingId.value = g.id;
  try {
    const requestId = "arr_" + uid();
    const pictures = [g.image, ...(g.extras || [])].filter(Boolean) as string[];
    const media = g.mode === 2 ? [...pictures, g.audio || ""] : [g.image || "", g.mode ? (g.end || "") : (g.audio || "")];
    const audioEl = audioEls.get(g.id);
    const seconds = Number.isFinite(audioEl?.duration) && (audioEl?.duration || 0) > 0 ? audioEl!.duration : 0;
    const title = g.title?.trim() || baseName(g.mode ? media[0]! : (media[1] || media[0] || "shot")).replace(/\.[^.]+$/, "");

    const r = await fetch("/api/assets/save?path=_comfy_hud_cmd.json", {
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream" },
      body: JSON.stringify({
        action: "history_arrange",
        requestId,
        mode: g.mode,
        face: g.mode === 0 ? g.face : undefined,
        title,
        media,
        seconds,
        ts: Date.now(),
      }),
    });
    if (!r.ok) throw new Error("画布创建指令提交失败");

    for (let i = 0; i < 40; i++) {
      await new Promise(res => setTimeout(res, 500));
      const sj = await fetch(`/comfy_status.json?t=${Date.now()}`, { cache: "no-store" }).then(x => x.json()).catch(() => null);
      const result = sj?.quickAdjustResults?.[requestId];
      if (!result) continue;
      if (!result.ok) throw new Error(result.message || "创建画布失败");
      g.path = result.canvasPath;
      await persistState();
      ElMessage.success(`已生成画布：${baseName(result.canvasPath)}`);
      emit("openProject", directory.value);
      return;
    }
    throw new Error("等待后台创建画布超时，请检查编排画布目录");
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e));
  } finally {
    creatingId.value = "";
  }
}

onMounted(() => {
  void loadState();
});
</script>

<style lang="scss" scoped>
.cwStudioPage {
  max-width: 1360px;
  margin-inline: auto;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.cwPageHeader {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--cw-border-hairline);

  .cwEyebrow {
    display: inline-block;
    margin-bottom: 6px;
    color: var(--el-color-primary);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.14em;
  }

  h2 {
    margin: 0 0 4px;
    font-size: 26px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }

  .cwSubtitle {
    margin: 0;
    color: var(--el-text-color-secondary);
    font-size: 13px;
  }

  .cwToolbar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
  }

  .cwListSelect { width: 180px; }
  .cwModeSelect { width: 136px; }
}

.cwEmptyState {
  padding: 48px 16px;
  text-align: center;
  color: var(--el-text-color-secondary);
  font-size: 14px;
}

.cwEmptyCard {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 64px 24px;
  border: 1px dashed var(--el-border-color);
  border-radius: 16px;
  background: var(--cw-surface);
  text-align: center;

  .cwEmptyIcon {
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    border-radius: 14px;
    background: var(--el-color-primary-light-9);
    color: var(--el-color-primary);
  }
  h3 { margin: 4px 0 0; font-size: 17px; }
  p { margin: 0 0 8px; max-width: 440px; color: var(--el-text-color-secondary); font-size: 13px; line-height: 1.6; }
}

.cwGroupGrid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(420px, 1fr));
  gap: 18px;
}

.cwGroupCard {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px;
  border: 1px solid var(--cw-border-hairline);
  border-radius: 14px;
  background: var(--cw-surface);
  box-shadow: var(--cw-shadow-card);
}

.cwCardTop {
  display: flex;
  align-items: center;
  gap: 8px;

  .cwShotIndex {
    padding: 3px 8px;
    border-radius: 6px;
    background: var(--el-color-primary-light-9);
    color: var(--el-color-primary);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    font-weight: 700;
  }
  .cwTitleInput { flex: 1; min-width: 100px; }
  .cwCardMode { width: 104px; }
  .cwMiniActions { display: flex; align-items: center; }
}

.cwSlots {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;

  .cwAudioSlot { grid-column: 1 / -1; }
}

.cwSlot {
  display: flex;
  flex-direction: column;
  gap: 6px;

  .cwSlotLabel {
    color: var(--el-text-color-secondary);
    font-size: 12px;
    font-weight: 500;
  }

  .cwMediaBox {
    position: relative;
    display: grid;
    place-items: center;
    aspect-ratio: 16 / 9;
    border: 1px dashed var(--el-border-color);
    border-radius: 10px;
    background: var(--el-fill-color-lighter);
    overflow: hidden;
    cursor: pointer;
    transition: border-color 0.2s;

    &:hover { border-color: var(--el-color-primary); }
    img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .cwSlotPlaceholder { color: var(--el-text-color-secondary); font-size: 12px; }
  }

  .cwAudioBox {
    display: flex;
    align-items: center;
    padding: 8px 10px;
    border: 1px solid var(--cw-border-hairline);
    border-radius: 10px;
    background: var(--el-fill-color-lighter);
    audio { width: 100%; height: 34px; }
  }

  .cwSlotFoot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 11px;
    color: var(--el-text-color-secondary);

    .cwFileName { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .cwClearBtn {
      border: 0;
      background: transparent;
      color: var(--el-color-danger);
      font-size: 11px;
      cursor: pointer;
    }
  }
}

.cwMultiList {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-height: 76px;
  padding: 8px;
  border: 1px dashed var(--el-border-color);
  border-radius: 10px;
  background: var(--el-fill-color-lighter);

  .cwMiniThumb {
    position: relative;
    width: 64px;
    height: 48px;
    border-radius: 6px;
    overflow: hidden;
    img { width: 100%; height: 100%; object-fit: cover; }
    .cwMiniDel {
      position: absolute; top: 2px; right: 2px;
      width: 16px; height: 16px; border: 0; border-radius: 99px;
      background: rgba(0, 0, 0, 0.7); color: #fff; font-size: 11px; line-height: 1; cursor: pointer;
    }
  }
  .cwAddMini {
    width: 48px; height: 48px; border: 1px dashed var(--el-border-color); border-radius: 6px;
    background: transparent; color: var(--el-text-color-secondary); font-size: 18px; cursor: pointer;
    &:hover { border-color: var(--el-color-primary); color: var(--el-color-primary); }
  }
}

.cwCardFoot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--cw-border-hairline);

  .cwCanvasTag {
    font-size: 12px;
    color: var(--el-color-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    &.muted { color: var(--el-text-color-secondary); }
  }
  .cwFootBtns { display: flex; gap: 8px; flex-shrink: 0; }
}

.cwPickerToolbar {
  display: flex;
  gap: 10px;
  margin-bottom: 14px;
}

.cwAssetGrid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(128px, 1fr));
  gap: 10px;
  max-height: 55vh;
  overflow-y: auto;
}

.cwAssetTile {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 6px;
  border: 1px solid var(--cw-border-hairline);
  border-radius: 10px;
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-primary);
  cursor: pointer;
  text-align: left;

  &:hover { border-color: var(--el-color-primary); }
  img { width: 100%; aspect-ratio: 16 / 10; object-fit: cover; border-radius: 6px; }
  .cwAudioBadge {
    display: grid; place-items: center; aspect-ratio: 16 / 10; border-radius: 6px;
    background: var(--el-color-primary-light-9); color: var(--el-color-primary); font-size: 24px;
  }
  .cwAssetName { font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
}
</style>
