<template>
  <section class="cwStudioPage">
    <header class="cwPageHeader">
      <div class="cwTitleBlock">
        <span class="cwEyebrow">POST-PRODUCTION · FILM ASSEMBLY</span>
        <h2>成片编排台</h2>
        <p class="cwSubtitle">混排已生成视频、静帧与待补镜头占位，按场次顺序整理并导出交付清单。</p>
      </div>
      <div class="cwToolbar">
        <el-select v-model="currentListId" class="cwListSelect" placeholder="选择成片序列" @change="persistState">
          <el-option v-for="l in state.lists" :key="l.id" :label="l.name" :value="l.id" />
        </el-select>
        <el-button :icon="IconPlus" @click="addPlaceholder">新增占位镜头</el-button>
        <el-button :icon="IconDownload" :disabled="!clips.length" @click="exportManifest">导出镜头清单 JSON</el-button>
        <el-button type="primary" :icon="IconRefresh" @click="loadState">刷新序列</el-button>
      </div>
    </header>

    <div v-if="loading" class="cwEmptyState">正在加载成片序列…</div>
    <div v-else-if="!clips.length" class="cwEmptyCard">
      <div class="cwEmptyIcon"><icon-movie :size="32" /></div>
      <h3>当前成片序列为空</h3>
      <p>你可以从「历史生成」将满意的视频一键加入成片序列，或先添加待补镜头占位。</p>
      <el-button type="primary" :icon="IconPlus" @click="addPlaceholder">添加第一个占位镜头</el-button>
    </div>

    <div v-else class="cwClipGrid">
      <article v-for="(c, idx) in clips" :key="c.id" class="cwClipCard" :class="{ placeholder: !c.path && !c.historyRel }">
        <div class="cwClipHead">
          <span class="cwClipNum">{{ String(idx + 1).padStart(3, "0") }}</span>
          <el-tag size="small" :type="clipKind(c) === 'video' ? 'warning' : clipKind(c) === 'image' ? 'success' : 'info'" effect="plain">
            {{ clipKind(c) === "video" ? "视频" : clipKind(c) === "image" ? "静帧" : "占位" }}
          </el-tag>
          <div class="cwClipActions">
            <el-button text size="small" :disabled="idx === 0" @click="moveClip(idx, -1)"><icon-arrow-left :size="15" /></el-button>
            <el-button text size="small" :disabled="idx === clips.length - 1" @click="moveClip(idx, 1)"><icon-arrow-right :size="15" /></el-button>
            <el-button text size="small" type="danger" @click="removeClip(idx)"><icon-trash :size="15" /></el-button>
          </div>
        </div>

        <div class="cwClipPreview">
          <video v-if="clipKind(c) === 'video'" :src="clipUrl(c)" controls preload="metadata" />
          <img v-else-if="clipKind(c) === 'image'" :src="clipUrl(c)" alt="" />
          <div v-else class="cwPlaceholderBox">
            <icon-movie :size="26" />
            <span>{{ c.shot || "待补镜头" }}</span>
          </div>
        </div>

        <div class="cwClipBody">
          <el-input v-if="clipKind(c) === 'placeholder'" v-model="c.shot" size="small" placeholder="占位说明（如：特写·推镜）" @blur="persistState" />
          <el-input v-else v-model="c.base" size="small" placeholder="镜头命名" @blur="persistState" />
          <span class="cwClipPath" :title="c.historyRel || c.path">{{ c.historyRel || c.path || "未绑定媒体文件" }}</span>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { ElMessage } from "element-plus";
import { IconArrowLeft, IconArrowRight, IconDownload, IconMovie, IconPlus, IconRefresh, IconTrash } from "@tabler/icons-vue";
import { useWorkspaceStore } from "@/stores/workspace";

type ClipItem = {
  id: string;
  historyRel?: string;
  path?: string;
  base?: string;
  shot?: string;
};

type ArrangeDoc = {
  current: string;
  lists: { id: string; name: string; items: any[]; clips?: ClipItem[] }[];
};

const workspaceStore = useWorkspaceStore();
const directory = computed(() => workspaceStore.project?.directory || workspaceStore.projectList[0]?.directory || "/app/data/workspaces/Demo");
const loading = ref(true);
const state = ref<ArrangeDoc>({ current: "", lists: [] });

const currentListId = computed({
  get: () => state.value.current,
  set: (v: string) => { state.value.current = v; },
});
const currentList = computed(() => state.value.lists.find(l => l.id === state.value.current) || state.value.lists[0]);
const clips = computed(() => {
  if (!currentList.value) return [];
  if (!Array.isArray(currentList.value.clips)) currentList.value.clips = [];
  return currentList.value.clips;
});

function clipKind(c: ClipItem): "video" | "image" | "placeholder" {
  const refPath = c.historyRel || c.path || "";
  if (!refPath) return "placeholder";
  if (/\.(mp4|mov|webm|mkv)$/i.test(refPath)) return "video";
  return "image";
}

function clipUrl(c: ClipItem) {
  const raw = (c.historyRel || c.path || "").replace(/^\/+/, "");
  if (raw.startsWith("成片库/")) return "/hud_lib/" + raw.slice(4).split("/").map(encodeURIComponent).join("/");
  return "/hud_media/" + raw.split("/").map(encodeURIComponent).join("/");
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
  const id = crypto.randomUUID?.() || String(Date.now());
  state.value = { current: id, lists: [{ id, name: "默认成片序列", items: [], clips: [] }] };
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
    console.warn("保存成片序列失败", e);
  }
}

function addPlaceholder() {
  clips.value.push({ id: crypto.randomUUID?.() || String(Date.now()), path: "", shot: `待补镜头 ${clips.value.length + 1}` });
  void persistState();
}

function moveClip(idx: number, delta: number) {
  const next = idx + delta;
  if (next < 0 || next >= clips.value.length) return;
  const [item] = clips.value.splice(idx, 1);
  clips.value.splice(next, 0, item!);
  void persistState();
}

function removeClip(idx: number) {
  clips.value.splice(idx, 1);
  void persistState();
}

function exportManifest() {
  const payload = {
    studio: "CineWeave",
    listName: currentList.value?.name || "sequence",
    exportedAt: new Date().toISOString(),
    shots: clips.value.map((c, i) => ({
      order: String(i + 1).padStart(3, "0"),
      kind: clipKind(c),
      label: c.base || c.shot || "",
      source: c.historyRel || c.path || "",
    })),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `cineweave-assembly-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  ElMessage.success("已导出成片序列清单 JSON");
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
  h2 { margin: 0 0 4px; font-size: 26px; font-weight: 700; letter-spacing: -0.02em; }
  .cwSubtitle { margin: 0; color: var(--el-text-color-secondary); font-size: 13px; }
  .cwToolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
  .cwListSelect { width: 180px; }
}

.cwEmptyState { padding: 48px 16px; text-align: center; color: var(--el-text-color-secondary); }

.cwEmptyCard {
  display: flex; flex-direction: column; align-items: center; gap: 12px;
  padding: 64px 24px; border: 1px dashed var(--el-border-color); border-radius: 16px; background: var(--cw-surface); text-align: center;
  .cwEmptyIcon { display: grid; place-items: center; width: 56px; height: 56px; border-radius: 14px; background: var(--el-color-primary-light-9); color: var(--el-color-primary); }
  h3 { margin: 4px 0 0; font-size: 17px; }
  p { margin: 0 0 8px; max-width: 440px; color: var(--el-text-color-secondary); font-size: 13px; }
}

.cwClipGrid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 16px;
}

.cwClipCard {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--cw-border-hairline);
  border-radius: 14px;
  background: var(--cw-surface);
  box-shadow: var(--cw-shadow-card);

  &.placeholder { border-style: dashed; }
}

.cwClipHead {
  display: flex;
  align-items: center;
  gap: 8px;
  .cwClipNum {
    padding: 2px 7px; border-radius: 6px; background: var(--el-color-primary-light-9); color: var(--el-color-primary);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; font-weight: 700;
  }
  .cwClipActions { margin-left: auto; display: flex; }
}

.cwClipPreview {
  aspect-ratio: 16 / 9;
  border-radius: 10px;
  overflow: hidden;
  background: #07080b;
  video, img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .cwPlaceholderBox {
    height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px;
    color: var(--el-text-color-secondary); font-size: 13px;
  }
}

.cwClipBody {
  display: flex;
  flex-direction: column;
  gap: 6px;
  .cwClipPath { font-size: 11px; color: var(--el-text-color-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
}
</style>
