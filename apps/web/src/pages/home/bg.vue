<template>
  <div class="cwStageBg" aria-hidden="true">
    <div class="cwGlowAmber" :style="{ transform: `translate3d(0, ${-scrollTop * 0.08}px, 0)` }" />
    <div class="cwGlowSteel" :style="{ transform: `translate3d(0, ${-scrollTop * 0.04}px, 0)` }" />
    <div class="cwCinemaGrid" />
    <svg class="cwViewfinder" viewBox="0 0 1440 900" preserveAspectRatio="none">
      <line x1="0" y1="120" x2="1440" y2="120" stroke="currentColor" stroke-opacity="0.045" stroke-width="1" />
      <line x1="0" y1="780" x2="1440" y2="780" stroke="currentColor" stroke-opacity="0.045" stroke-width="1" />
      <path d="M 44 76 L 44 44 L 76 44 M 1396 76 L 1396 44 L 1364 44 M 44 824 L 44 856 L 76 856 M 1396 824 L 1396 856 L 1364 856"
            fill="none" stroke="currentColor" stroke-opacity="0.14" stroke-width="1.2" />
    </svg>
  </div>
</template>

<script setup lang="ts">
defineProps<{ scrollTop: number }>();
</script>

<style lang="scss" scoped>
.cwStageBg {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  background: var(--el-bg-color-page);
}

.cwGlowAmber {
  position: absolute;
  top: -18%;
  right: -8%;
  width: 680px;
  height: 540px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(245, 158, 11, 0.14) 0%, rgba(245, 158, 11, 0.04) 42%, transparent 72%);
  filter: blur(28px);
  will-change: transform;

  :root:not(.dark) & {
    background: radial-gradient(circle, rgba(217, 119, 6, 0.1) 0%, rgba(217, 119, 6, 0.02) 45%, transparent 72%);
  }
}

.cwGlowSteel {
  position: absolute;
  bottom: -24%;
  left: -10%;
  width: 620px;
  height: 480px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(56, 189, 248, 0.08) 0%, rgba(99, 102, 241, 0.03) 45%, transparent 72%);
  filter: blur(32px);
  will-change: transform;
}

.cwCinemaGrid {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(to right, rgba(255, 255, 255, 0.024) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(255, 255, 255, 0.024) 1px, transparent 1px);
  background-size: 64px 64px;
  mask-image: radial-gradient(ellipse 80% 70% at 50% 35%, #000 30%, transparent 100%);

  :root:not(.dark) & {
    background-image:
      linear-gradient(to right, rgba(15, 23, 42, 0.035) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(15, 23, 42, 0.035) 1px, transparent 1px);
  }
}

.cwViewfinder {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  color: var(--el-text-color-primary);
}
</style>
