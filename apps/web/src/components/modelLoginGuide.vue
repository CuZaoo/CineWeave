<template>
  <div class="modelLoginGuide">
    <span>登录账号后即可使用云端模型，或直接配置本地 GPU 供应商，无需手动配置 API Key。</span>
    <el-button type="primary" size="small" @click.stop="openLogin">前往登录</el-button>
  </div>
</template>

<script setup lang="ts">
import { inject } from "vue";

const emit = defineEmits<{ login: [] }>();
const openSettingsPanel = inject<(id: string) => void>("openSettingsPanel");

function openLogin() {
  emit("login");
  openSettingsPanel?.("account");
}
</script>

<style lang="scss" scoped>
.modelLoginGuide {
  display: grid;
  justify-items: center;
  gap: 12px;
  padding: 16px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  line-height: 1.5;
  text-align: center;
  white-space: normal;
}
</style>
