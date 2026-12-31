<template>
  <div class="cwHelloBg" aria-hidden="true">
    <div class="cwRibbonA" />
    <div class="cwRibbonB" />
    <div class="cwFrameGrid" />
    <div class="cwMetaTag">2.39:1 ANAMORPHIC · 24FPS · MULTI-GPU ORCHESTRATION</div>
  </div>
</template>

<script setup lang="ts">
// Pure CSS/SVG CineWeave Director Stage backdrop — zero legacy ToonFlow assets.
</script>

<style lang="scss" scoped>
.cwHelloBg {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  background: radial-gradient(ellipse 90% 80% at 75% 25%, #1c1915 0%, #0d0f15 55%, #07080c 100%);
}

.cwRibbonA {
  position: absolute;
  top: -12%;
  right: -18%;
  width: 560px;
  height: 560px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(245, 158, 11, 0.28) 0%, rgba(245, 158, 11, 0.05) 52%, transparent 74%);
  filter: blur(26px);
}

.cwRibbonB {
  position: absolute;
  bottom: -18%;
  left: -14%;
  width: 520px;
  height: 520px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(56, 189, 248, 0.16) 0%, rgba(99, 102, 241, 0.05) 50%, transparent 74%);
  filter: blur(30px);
}

.cwFrameGrid {
  position: absolute;
  inset: 28px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  background-image:
    linear-gradient(to right, rgba(255, 255, 255, 0.03) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(255, 255, 255, 0.03) 1px, transparent 1px);
  background-size: 48px 48px;
}

.cwMetaTag {
  position: absolute;
  left: 44px;
  bottom: 40px;
  color: rgba(245, 158, 11, 0.7);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  letter-spacing: 0.16em;
}
</style>
