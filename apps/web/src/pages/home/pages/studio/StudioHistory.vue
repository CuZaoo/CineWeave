<template>
  <section class="cwStudioPage">
    <header class="cwPageHeader">
      <div class="cwTitleBlock">
        <span class="cwEyebrow">DAILIES · GENERATION ARCHIVE</span>
        <h2>历史生成</h2>
        <p class="cwSubtitle">共 {{ items.length }} 条视频产物，支持回溯原画布、存入成片库与一键加入成片编排。</p>
      </div>
      <div class="cwToolbar">
        <el-radio-group v-model="filterKind" size="small">
          <el-radio-button value="all">全部 ({{ items.length }})</el-radio-button>
          <el-radio-button value="ws">画布产出</el-radio-button>
          <el-radio-button value="lib">成片库</el-radio-button>
        </el-radio-group>
        <el-input v-model="query" class="cwSearchInput" placeholder="搜索提示词 / 画布名 / 模型…" clearable />
        <el-button type="primary" :loading="loading" :icon="IconRefresh" @click="refreshHistory">刷新</el-button>
      </div>
    </header>

    <div v-if="loading && !items.length" class="cwEmptyState">正在读取历史生成记录…</div>
    <div v-else-if="!filteredItems.length" class="cwEmptyCard">
      <h3>暂无匹配的历史视频</h3>
      <p>在无限画布中运行视频生成节点后，产物会自动归档到这里。</p>
    </div>

    <div v-else class="cwHistGrid">
      <article v-for="item in filteredItems" :key="item.id" class="cwHistCard">
        <div class="cwVideoStage">
          <video v-if="playingId === item.id" :src="item.videoUrl" controls autoplay playsinline />
          <div v-else class="cwPosterWrap" @click="playingId = item.id">
            <img v-if="item.thumbUrl" :src="item.thumbUrl" alt="" loading="lazy" />
            <div class="cwPlayOverlay">▶</div>
            <span class="cwDurPill">{{ item.durationSec ? `${item.durationSec}s` : "" }} {{ item.width && item.height ? `${item.width}×${item.height}` : "" }}</span>
          </div>
        </div>
        <div class="cwHistMeta">
          <div class="cwHistRow">
            <el-tag size="small" type="warning" effect="plain">{{ item.modelId || "video" }}</el-tag>
            <el-tag v-if="item.savedToLib" size="small" type="success" effect="plain">已入库</el-tag>
            <span class="cwTime">{{ formatTime(item.mtimeMs) }}</span>
          </div>
          <div class="cwCanvasLabel" :title="item.canvasPath">{{ item.canvasPath || item.filename }}</div>
          <p v-if="item.prompt" class="cwPrompt" :title="item.prompt">{{ item.prompt }}</p>
        </div>
        <footer class="cwHistActions">
          <el-button size="small" @click="openOriginCanvas">打开工作区</el-button>
          <el-button size="small" @click="addToAssembly(item)">加入成片</el-button>
          <el-button v-if="!item.savedToLib" size="small" type="primary" plain @click="saveToLib(item)">存成片库</el-button>
        </footer>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { ElMessage } from "element-plus";
import { IconRefresh } from "@tabler/icons-vue";
import { useWorkspaceStore } from "@/stores/workspace";

type HistoryItem = {
  id: string;
  rel: string;
  filename: string;
  sourceKind: string;
  videoUrl: string;
  thumbUrl: string;
  mtimeMs: number;
  durationSec?: number;
  width?: number;
  height?: number;
  modelId?: string;
  prompt?: string;
  canvasPath?: string;
  savedToLib?: boolean;
};

const emit = defineEmits<{ openProject: [directory: string] }>();
const workspaceStore = useWorkspaceStore();
const directory = computed(() => workspaceStore.project?.directory || workspaceStore.projectList[0]?.directory || "/app/data/workspaces/Demo");

const loading = ref(false);
const items = ref<HistoryItem[]>([]);
const filterKind = ref<"all" | "ws" | "lib">("all");
const query = ref("");
const playingId = ref("");

const filteredItems = computed(() => {
  const q = query.value.trim().toLowerCase();
  return items.value.filter(it => {
    if (filterKind.value === "ws" && it.sourceKind !== "ws") return false;
    if (filterKind.value === "lib" && !it.savedToLib && it.sourceKind !== "lib") return false;
    if (!q) return true;
    return [it.prompt, it.canvasPath, it.modelId, it.filename].some(s => String(s || "").toLowerCase().includes(q));
  });
});

function formatTime(ms: number) {
  if (!ms) return "";
  const d = new Date(ms);
  return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

async function fetchHistory() {
  loading.value = true;
  try {
    const r = await fetch(`/comfy_history.json?t=${Date.now()}`, { cache: "no-store" });
    if (r.ok) {
      const j = await r.json();
      items.value = Array.isArray(j?.items) ? j.items : [];
    }
  } catch {} finally {
    loading.value = false;
  }
}

async function refreshHistory() {
  try {
    await fetch("/api/assets/save?path=_comfy_hud_cmd.json", {
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream" },
      body: JSON.stringify({ action: "history_refresh", ts: Date.now() }),
    });
  } catch {}
  await new Promise(r => setTimeout(r, 600));
  await fetchHistory();
}

function openOriginCanvas() {
  emit("openProject", directory.value);
}

async function saveToLib(item: HistoryItem) {
  try {
    await fetch("/api/assets/save?path=_comfy_hud_cmd.json", {
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream" },
      body: JSON.stringify({ action: "history_save_to_lib", id: item.id, rel: item.rel, subdir: "EP01", ts: Date.now() }),
    });
    ElMessage.success("已提交存入成片库");
    setTimeout(() => void fetchHistory(), 1200);
  } catch (e) {
    ElMessage.error(String(e));
  }
}

async function addToAssembly(item: HistoryItem) {
  try {
    const q = new URLSearchParams({ directory: directory.value, path: "assets/arrangement-v1.json" });
    const res = await fetch(`/api/workspaces/files/read?${q}`, { headers: { "x-toonflow-workspace": "1" } });
    let doc: any = null;
    if (res.ok) {
      const parsed = await res.json();
      doc = typeof parsed?.data === "string" ? JSON.parse(parsed.data) : (parsed?.data ?? parsed);
    }
    if (!doc || !Array.isArray(doc.lists) || !doc.lists.length) {
      const id = crypto.randomUUID?.() || String(Date.now());
      doc = { current: id, lists: [{ id, name: "默认序列", items: [], clips: [] }] };
    }
    const list = doc.lists.find((l: any) => l.id === doc.current) || doc.lists[0];
    if (!Array.isArray(list.clips)) list.clips = [];
    list.clips.push({
      id: crypto.randomUUID?.() || String(Date.now()),
      historyRel: item.rel,
      path: item.filename,
      base: (item.canvasPath || item.filename).split("/").pop()?.replace(/\.[^.]+$/, "") || "镜头",
    });
    await fetch(`/api/workspaces/files/write?${q}`, {
      method: "PUT",
      headers: { "x-toonflow-workspace": "1", "Content-Type": "application/octet-stream" },
      body: JSON.stringify(doc),
    });
    ElMessage.success("已加入成片编排台");
  } catch (e) {
    ElMessage.error("加入成片失败：" + String(e));
  }
}

onMounted(() => {
  void fetchHistory();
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
    display: inline-block; margin-bottom: 6px; color: var(--el-color-primary);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; font-weight: 700; letter-spacing: 0.14em;
  }
  h2 { margin: 0 0 4px; font-size: 26px; font-weight: 700; letter-spacing: -0.02em; }
  .cwSubtitle { margin: 0; color: var(--el-text-color-secondary); font-size: 13px; }
  .cwToolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
  .cwSearchInput { width: 220px; }
}

.cwEmptyState { padding: 48px 16px; text-align: center; color: var(--el-text-color-secondary); }
.cwEmptyCard {
  padding: 56px 24px; border: 1px dashed var(--el-border-color); border-radius: 16px; background: var(--cw-surface); text-align: center;
  h3 { margin: 0 0 6px; }
  p { margin: 0; color: var(--el-text-color-secondary); font-size: 13px; }
}

.cwHistGrid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 18px;
}

.cwHistCard {
  display: flex; flex-direction: column; border: 1px solid var(--cw-border-hairline);
  border-radius: 14px; background: var(--cw-surface); overflow: hidden; box-shadow: var(--cw-shadow-card);
}

.cwVideoStage {
  aspect-ratio: 16 / 9;
  background: #06070a;
  position: relative;
  video { width: 100%; height: 100%; object-fit: cover; display: block; }
  .cwPosterWrap {
    width: 100%; height: 100%; position: relative; cursor: pointer;
    img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .cwPlayOverlay {
      position: absolute; inset: 0; display: grid; place-items: center;
      background: rgba(0, 0, 0, 0.28); color: #fff; font-size: 28px; transition: background 0.2s;
    }
    &:hover .cwPlayOverlay { background: rgba(0, 0, 0, 0.45); }
    .cwDurPill {
      position: absolute; right: 8px; bottom: 8px; padding: 2px 7px; border-radius: 6px;
      background: rgba(0, 0, 0, 0.72); color: #f5f5f4; font-family: ui-monospace, monospace; font-size: 11px;
    }
  }
}

.cwHistMeta {
  padding: 12px 14px 8px;
  display: flex; flex-direction: column; gap: 6px; flex: 1;
  .cwHistRow { display: flex; align-items: center; gap: 6px; .cwTime { margin-left: auto; font-size: 11px; color: var(--el-text-color-secondary); } }
  .cwCanvasLabel { font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cwPrompt {
    margin: 0; font-size: 12px; color: var(--el-text-color-secondary); line-height: 1.45;
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
  }
}

.cwHistActions {
  display: flex; gap: 8px; padding: 10px 14px 12px; border-top: 1px solid var(--cw-border-hairline);
}
</style>
