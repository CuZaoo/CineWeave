(() => {
  if (window.__TOONFLOW_COMFY_HUD__) return;
  window.__TOONFLOW_COMFY_HUD__ = true;

  const LS_OPEN = "tf_comfy_hud_open_v1";
  const LS_POS = "tf_comfy_hud_pos_v1";

  let isOpen = false;
  try { isOpen = localStorage.getItem(LS_OPEN) === "1"; } catch {}
  let pos = null;
  try { pos = JSON.parse(localStorage.getItem(LS_POS) || "null"); } catch {}

  const style = document.createElement("style");
  style.textContent = `
    .tf-draw-count{font:13px "Microsoft YaHei",sans-serif;color:var(--el-text-color-primary);background:var(--el-bg-color);border:1px solid var(--el-border-color);border-radius:6px;padding:4px 6px;cursor:pointer;margin:0 4px;flex:none}
    .tf-draw-count.multi{color:var(--el-color-primary);border-color:currentColor;font-weight:600}
    #tf-chud-root {
      position: fixed;
      z-index: 99990;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      color: #e5ecf6;
      user-select: none;
    }
    #tf-chud-pill {
      display: flex;
      align-items: center;
      gap: 8px;
      height: 32px;
      padding: 0 12px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.88);
      border: 1px solid rgba(148, 163, 184, 0.28);
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
      backdrop-filter: blur(10px);
      cursor: pointer;
      font-size: 12px;
      line-height: 1;
      white-space: nowrap;
      transition: border-color .15s, background .15s;
    }
    #tf-chud-pill:hover {
      border-color: rgba(56, 189, 248, 0.65);
      background: rgba(15, 23, 42, 0.96);
    }
    .tf-chud-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      flex: 0 0 auto;
    }
    .tf-chud-dot.running { background: #38bdf8; box-shadow: 0 0 8px #38bdf8; animation: tfChudPulse 1.3s infinite; }
    .tf-chud-dot.idle { background: #22c55e; }
    .tf-chud-dot.slow { background: #f59e0b; }
    .tf-chud-dot.offline { background: #ef4444; }
    @keyframes tfChudPulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: .45; transform: scale(.82); }
    }
    #tf-chud-panel {
      width: 390px;
      max-width: calc(100vw - 24px);
      max-height: min(76vh, 660px);
      display: flex;
      flex-direction: column;
      border-radius: 12px;
      background: rgba(11, 17, 30, 0.94);
      border: 1px solid rgba(148, 163, 184, 0.25);
      box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55);
      backdrop-filter: blur(12px);
      overflow: hidden;
    }
    #tf-chud-hdr {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 9px 12px;
      background: rgba(30, 41, 59, 0.72);
      border-bottom: 1px solid rgba(148, 163, 184, 0.16);
      cursor: move;
      font-size: 12.5px;
      font-weight: 600;
    }
    #tf-chud-hdr-left { display: flex; align-items: center; gap: 7px; }
    #tf-chud-hdr-btns { display: flex; align-items: center; gap: 6px; }
    .tf-chud-iconbtn {
      background: rgba(255,255,255,0.06);
      border: 1px solid rgba(148,163,184,0.2);
      color: #cbd5e1;
      border-radius: 6px;
      font-size: 11px;
      padding: 2px 7px;
      cursor: pointer;
    }
    .tf-chud-iconbtn:hover { background: rgba(56,189,248,0.2); color: #fff; }
    #tf-chud-body {
      padding: 8px 10px 10px;
      overflow-y: auto;
      overscroll-behavior: contain;
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .tf-chud-card {
      background: rgba(23, 32, 50, 0.85);
      border: 1px solid rgba(148, 163, 184, 0.14);
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 12px;
    }
    .tf-chud-card.running { border-color: rgba(56, 189, 248, 0.45); }
    .tf-chud-card.offline { opacity: 0.68; }
    .tf-chud-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .tf-chud-name { font-weight: 600; color: #f1f5f9; }
    .tf-chud-role { color: #94a3b8; font-size: 11px; margin-left: 5px; font-weight: 400; }
    .tf-chud-badge {
      font-size: 11px;
      padding: 2px 7px;
      border-radius: 999px;
      font-weight: 600;
      white-space: nowrap;
    }
    .tf-chud-badge.running { background: rgba(56,189,248,0.18); color: #7dd3fc; }
    .tf-chud-badge.idle { background: rgba(34,197,94,0.16); color: #86efac; }
    .tf-chud-badge.slow { background: rgba(245,158,11,0.2); color: #fcd34d; }

    .tf-chud-stop {
      background: rgba(239, 68, 68, 0.22);
      border: 1px solid rgba(239, 68, 68, 0.55);
      color: #fecaca;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 600;
      padding: 2px 8px;
      cursor: pointer;
      white-space: nowrap;
    }
    .tf-chud-stop:hover { background: rgba(239, 68, 68, 0.42); color: #fff; }
    .tf-chud-stop:disabled { opacity: 0.5; cursor: wait; }
    .tf-chud-clear {
      background: rgba(245, 158, 11, 0.18);
      border: 1px solid rgba(245, 158, 11, 0.45);
      color: #fde68a;
      border-radius: 6px;
      font-size: 11px;
      padding: 2px 7px;
      cursor: pointer;
      white-space: nowrap;
    }
    .tf-chud-clear:hover { background: rgba(245, 158, 11, 0.35); color: #fff; }
    .tf-chud-actions { display: flex; align-items: center; gap: 5px; }
    .tf-chud-badge.offline { background: rgba(239,68,68,0.18); color: #fca5a5; }
    .tf-chud-meta {
      margin-top: 4px;
      font-size: 11px;
      color: #94a3b8;
      display: flex;
      justify-content: space-between;
      gap: 8px;
    }
    .tf-chud-bar-wrap {
      margin-top: 6px;
      height: 6px;
      border-radius: 999px;
      background: rgba(148,163,184,0.18);
      overflow: hidden;
    }
    .tf-chud-bar {
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, #0284c7, #38bdf8);
      transition: width .35s ease;
    }
    .tf-chud-bar.indet {
      width: 35%;
      animation: tfChudSlide 1.4s ease-in-out infinite;
    }
    @keyframes tfChudSlide {
      0% { transform: translateX(-110%); }
      100% { transform: translateX(300%); }
    }
    .tf-chud-prompt {
      margin-top: 4px;
      font-size: 11px;
      color: #cbd5e1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      user-select: text;
    }
    .tf-chud-pid {
      color: #7dd3fc;
      cursor: pointer;
      text-decoration: underline dotted;
    }
    .tf-chud-sec-title {
      font-size: 11px;
      color: #94a3b8;
      font-weight: 600;
      margin: 4px 2px 0;
    }
    .tf-chud-task {
      background: rgba(15, 23, 42, 0.72);
      border: 1px dashed rgba(56, 189, 248, 0.35);
      border-radius: 7px;
      padding: 6px 8px;
      font-size: 11px;
      color: #cbd5e1;
    }
    .tf-chud-task.err { border-color: rgba(239,68,68,0.45); color: #fca5a5; }
    .tf-chud-foot {
      padding: 6px 10px;
      font-size: 10.5px;
      color: #64748b;
      border-top: 1px solid rgba(148,163,184,0.12);
      display: flex;
      justify-content: space-between;
    }

    .tf-chud-tabs { display: flex; gap: 4px; padding: 6px 10px 0; border-bottom: 1px solid rgba(148,163,184,0.14); }
    .tf-chud-tab { flex: 1; padding: 5px 8px; font-size: 11px; border: 1px solid transparent; border-bottom: none; border-radius: 6px 6px 0 0; background: transparent; color: #94a3b8; cursor: pointer; font-weight: 600; }
    .tf-chud-tab.active { background: rgba(56,189,248,0.14); color: #e0f2fe; border-color: rgba(56,189,248,0.3); }
    .tf-asr-bar { display: flex; gap: 4px; align-items: center; margin-bottom: 6px; flex-wrap: wrap; }
    .tf-asr-chip { font-size: 10px; padding: 2px 7px; border-radius: 999px; border: 1px solid rgba(148,163,184,0.25); background: rgba(30,41,59,0.7); color: #cbd5e1; cursor: pointer; }
    .tf-asr-chip.active { background: #0284c7; border-color: #38bdf8; color: #fff; }
    .tf-asr-batch { margin-left: auto; font-size: 10px; padding: 2px 8px; border-radius: 5px; border: 1px solid rgba(34,197,94,0.5); background: rgba(22,163,74,0.25); color: #bbf7d0; cursor: pointer; font-weight: 600; }
    .tf-asr-item { padding: 6px 8px; margin-bottom: 5px; border-radius: 7px; background: rgba(30,41,59,0.65); border: 1px solid rgba(148,163,184,0.16); }
    .tf-asr-top { display: flex; align-items: center; gap: 5px; font-size: 10.5px; color: #94a3b8; }
    .tf-asr-tag { font-size: 9px; padding: 1px 4px; border-radius: 4px; font-weight: 600; background: rgba(56,189,248,0.18); color: #7dd3fc; }
    .tf-asr-tag.audio { background: rgba(250,204,21,0.18); color: #fde68a; }
    .tf-asr-tag.ws { background: rgba(168,85,247,0.22); color: #e9d5ff; }
    .tf-asr-cur { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; color: #e2e8f0; }
    .tf-asr-full { font-size: 10px; color: #94a3b8; margin: 3px 0 4px; line-height: 1.3; word-break: break-all; }
    .tf-asr-edit { display: flex; gap: 4px; align-items: center; }
    .tf-asr-inp { flex: 1; min-width: 0; font-size: 11px; padding: 2px 6px; border-radius: 4px; border: 1px solid rgba(148,163,184,0.3); background: rgba(15,23,42,0.85); color: #f8fafc; font-weight: 600; }
    .tf-asr-btn { font-size: 10px; padding: 2px 6px; border-radius: 4px; border: 1px solid rgba(148,163,184,0.3); background: rgba(51,65,85,0.8); color: #e2e8f0; cursor: pointer; white-space: nowrap; }
    .tf-asr-btn.primary { border-color: rgba(34,197,94,0.5); background: rgba(22,163,74,0.3); color: #dcfce7; }
    .tf-asr-btn.copy { border-color: rgba(56,189,248,0.45); background: rgba(2,132,199,0.28); color: #e0f2fe; }
    .tf-asr-note { font-size: 10px; color: #7dd3fc; margin-bottom: 5px; }

    .tf-aud-dur-pill { display: inline-flex; align-items: center; gap: 6px; margin: 4px 0 6px; padding: 3px 9px; border-radius: 999px; font-size: 11px; font-weight: 600; background: rgba(15,23,42,0.88); color: #7dd3fc; border: 1px solid rgba(56,189,248,0.4); }
    .tf-aud-dur-pill.warn { color: #fde68a; border-color: rgba(245,158,11,0.6); background: rgba(120,53,15,0.45); }
    #tf-dur-modal-bg { position: fixed; inset: 0; z-index: 2147483000; background: rgba(2,6,23,0.65); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif; }
    #tf-dur-modal { width: 390px; max-width: 92vw; background: rgba(15,23,42,0.98); color: #f8fafc; border: 1px solid rgba(245,158,11,0.55); border-radius: 14px; padding: 18px 20px; box-shadow: 0 24px 64px rgba(0,0,0,0.65); }
    #tf-dur-modal h3 { margin: 0 0 10px; font-size: 15px; color: #fde68a; }
    #tf-dur-modal .tf-dm-row { font-size: 13px; color: #cbd5e1; margin: 5px 0; line-height: 1.5; }
    #tf-dur-modal .tf-dm-row b { color: #f8fafc; }
    #tf-dur-modal .tf-dm-rec { margin: 10px 0 14px; padding: 9px 12px; border-radius: 8px; background: rgba(14,165,233,0.14); border: 1px solid rgba(56,189,248,0.35); font-size: 13px; color: #e0f2fe; }
    #tf-dur-modal .tf-dm-btns { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
    #tf-dur-modal button { font-size: 12px; padding: 7px 12px; border-radius: 7px; border: 1px solid rgba(148,163,184,0.35); background: rgba(51,65,85,0.85); color: #f1f5f9; cursor: pointer; font-weight: 600; }
    #tf-dur-modal button.tf-dm-ok { background: #0284c7; border-color: #38bdf8; color: #fff; }
    #tf-dur-modal button.tf-dm-cancel { background: transparent; color: #94a3b8; }

    .vue-flow.tf-ctrl-panning, .vue-flow.tf-ctrl-panning * { cursor: grabbing !important; }
    .tf-img-pic-pill { position: absolute; top: 14px; left: 14px; max-width: calc(100% - 28px); box-sizing: border-box; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; z-index: 20; padding: 2px 7px; border-radius: 999px; font-size: 10.5px; font-weight: 700; background: rgba(15,23,42,0.88); color: #e0f2fe; border: 1px solid rgba(56,189,248,0.55); pointer-events: none; box-shadow: 0 2px 8px rgba(0,0,0,0.45); letter-spacing: 0.01em; }

    .tf-unread-strip { margin: 6px 0 8px; padding: 6px 8px; border-radius: 8px; background: rgba(16,185,129,0.12); border: 1px solid rgba(52,211,153,0.45); }
    .tf-unread-hdr { font-size: 10.5px; font-weight: 700; color: #6ee7b7; margin-bottom: 5px; display: flex; justify-content: space-between; align-items: center; }
    .tf-unread-row { display: flex; align-items: center; gap: 7px; padding: 4px 5px; border-radius: 6px; cursor: pointer; background: rgba(15,23,42,0.55); border: 1px solid rgba(52,211,153,0.28); margin-bottom: 4px; transition: background .15s; }
    .tf-unread-row:last-child { margin-bottom: 0; }
    .tf-unread-row:hover { background: rgba(16,185,129,0.22); }
    .tf-unread-thumb { width: 44px; height: 28px; object-fit: cover; border-radius: 4px; background: #0f172a; flex-shrink: 0; }
    .tf-unread-meta { flex: 1; min-width: 0; }
    .tf-unread-title { font-size: 11px; font-weight: 700; color: #ecfdf5; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .tf-unread-sub { font-size: 9.5px; color: #a7f3d0; }
    .tf-unread-go { font-size: 10px; font-weight: 700; color: #052e16; background: #34d399; padding: 2px 6px; border-radius: 999px; white-space: nowrap; }
    .tf-pill-new { background: #10b981; color: #052e16; font-weight: 800; font-size: 10px; padding: 1px 6px; border-radius: 999px; animation: tfPulse 1.8s infinite; }
    @keyframes tfPulse { 0%,100% { box-shadow: 0 0 0 0 rgba(16,185,129,0.65); } 50% { box-shadow: 0 0 0 5px rgba(16,185,129,0); } }

    #tf-hist-page-bg, #tf-hist-page-bg *, #tf-hist-page-panel, #tf-hist-page-panel * { box-sizing: border-box; }
    #tf-hist-page-bg { position: fixed; inset: 0; z-index: 2147482000; background: rgba(2,6,23,0.62); backdrop-filter: blur(5px); display: flex; align-items: center; justify-content: center; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif; }
    html.tf-tray-open #tf-hist-page-panel,html.tf-tray-open #tf-hist-page{
      overflow-y:auto;overscroll-behavior:contain;padding-bottom:var(--tf-tray,0px);box-sizing:border-box
    }
    html.tf-tray-open #tf-hist-page-panel .tf-hp-grid,html.tf-tray-open #tf-hist-page .tf-hp-grid{
      overflow:visible;flex:0 0 auto
    }
    #tf-hist-page-bg.is-fullpage { padding: 0; background: #0b1120; backdrop-filter: none; }
    #tf-hist-page { width: min(1240px, 94vw); height: min(86vh, 880px); max-width: 100%; max-height: 100%; background: #0b1120; color: #e2e8f0; border: 1px solid rgba(148,163,184,0.28); border-radius: 14px; box-shadow: 0 28px 80px rgba(0,0,0,0.68); display: flex; flex-direction: column; overflow: hidden; }
    #tf-hist-page-bg.is-fullpage #tf-hist-page { width: 100%; height: 100%; border: none; border-radius: 0; box-shadow: none; }

    /* Embedded native page mode inside Toonflow .home (grid-area: 2 / 2) */
    #tf-hist-page-panel {
      --hp-bg: color-mix(in srgb, var(--el-bg-color, #ffffff) 96%, var(--el-text-color-primary, #1f2937));
      --hp-hdr-bg: var(--el-bg-color, #ffffff);
      --hp-card-bg: var(--el-bg-color-overlay, #ffffff);
      --hp-border: var(--el-border-color-lighter, #e2e8f0);
      --hp-border-strong: var(--el-border-color, #cbd5e1);
      --hp-text: var(--el-text-color-primary, #0f172a);
      --hp-text-2: var(--el-text-color-regular, #334155);
      --hp-text-3: var(--el-text-color-secondary, #64748b);
      --hp-fill: var(--el-fill-color-light, #f1f5f9);
      --hp-accent: var(--el-color-primary, #0284c7);
      --hp-accent-soft: color-mix(in srgb, var(--el-color-primary, #0284c7) 12%, transparent);
      grid-area: 2 / 2;
      position: relative;
      z-index: 30;
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background: var(--hp-bg);
      color: var(--hp-text);
      font-family: inherit;
    }
    /* Dark slate tokens for dialog / fullpage mode */
    #tf-hist-page {
      --hp-bg: #0b1120;
      --hp-hdr-bg: rgba(15,23,42,0.96);
      --hp-card-bg: rgba(15,23,42,0.95);
      --hp-border: rgba(148,163,184,0.18);
      --hp-border-strong: rgba(148,163,184,0.32);
      --hp-text: #f8fafc;
      --hp-text-2: #cbd5e1;
      --hp-text-3: #94a3b8;
      --hp-fill: rgba(30,41,59,0.82);
      --hp-accent: #0284c7;
      --hp-accent-soft: rgba(56,189,248,0.14);
    }

    .tf-hp-hdr { flex: 0 0 auto; display: flex; align-items: center; gap: 10px; padding: 14px 20px; background: var(--hp-hdr-bg); border-bottom: 1px solid var(--hp-border); flex-wrap: wrap; }
    #tf-hist-page-panel .tf-hp-hdr { padding: 16px clamp(20px, 3vw, 36px) 12px; }
    .tf-hp-title { font-size: 16px; font-weight: 700; color: var(--hp-text); display: inline-flex; align-items: center; gap: 8px; }
    .tf-hp-count { font-size: 12px; font-weight: 500; color: var(--hp-text-3); }
    .tf-hp-filters { flex: 0 0 auto; display: flex; align-items: center; gap: 8px; padding: 10px 20px; background: var(--hp-hdr-bg); border-bottom: 1px solid var(--hp-border); flex-wrap: wrap; }
    #tf-hist-page-panel .tf-hp-filters { padding: 10px clamp(20px, 3vw, 36px); }
    .tf-hp-search { width: 220px; max-width: 100%; height: 32px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--hp-border-strong); background: var(--hp-fill); color: var(--hp-text); font-size: 12.5px; outline: none; }
    .tf-hp-search:focus { border-color: var(--hp-accent); }
    .tf-hp-select { height: 32px; padding: 0 8px; border-radius: 8px; border: 1px solid var(--hp-border-strong); background: var(--hp-fill); color: var(--hp-text); font-size: 12px; outline: none; cursor: pointer; }
    .tf-hp-chip { height: 30px; font-size: 12px; padding: 0 11px; border-radius: 999px; border: 1px solid var(--hp-border-strong); background: var(--hp-fill); color: var(--hp-text-2); cursor: pointer; font-weight: 600; display: inline-flex; align-items: center; white-space: nowrap; }
    .tf-hp-chip.active { background: var(--hp-accent); border-color: var(--hp-accent); color: #fff; }
    .tf-hp-spacer { flex: 1; min-width: 8px; }
    .tf-hp-btn { height: 32px; font-size: 12px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--hp-border-strong); background: var(--hp-fill); color: var(--hp-text-2); cursor: pointer; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap; }
    .tf-hp-btn:hover:not(:disabled) { border-color: var(--hp-accent); color: var(--hp-text); }
    .tf-hp-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .tf-hp-btn.green { border-color: rgba(16,185,129,0.5); background: rgba(16,185,129,0.16); color: #059669; }
    #tf-hist-page .tf-hp-btn.green { color: #a7f3d0; }
    .tf-hp-btn.back { background: var(--hp-accent); border-color: var(--hp-accent); color: #fff; }
    .tf-hp-btn.back:hover { opacity: 0.92; color: #fff; }
    .tf-hp-msg { flex: 0 0 auto; padding: 6px 20px; font-size: 12px; color: #059669; background: rgba(16,185,129,0.1); border-bottom: 1px solid rgba(16,185,129,0.22); }
    #tf-hist-page .tf-hp-msg { color: #6ee7b7; }
    .tf-hp-grid { flex: 1 1 0%; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 16px 20px 20px; display: grid; grid-template-columns: repeat(auto-fill, minmax(236px, 1fr)); grid-auto-rows: max-content; gap: 14px; align-content: start; }
    #tf-hist-page-panel .tf-hp-grid { padding: 18px clamp(20px, 3vw, 36px) 24px; grid-template-columns: repeat(auto-fill, minmax(248px, 1fr)); }
    .tf-hp-card { border-radius: 12px; overflow: hidden; background: var(--hp-card-bg); border: 1px solid var(--hp-border); cursor: pointer; transition: transform .15s, border-color .15s, box-shadow .15s; display: flex; flex-direction: column; min-width: 0; min-height: 0; height: auto; }
    .tf-hp-card:hover { transform: translateY(-2px); border-color: rgba(56,189,248,0.75); box-shadow: 0 10px 24px rgba(0,0,0,0.2); }
    #tf-hist-page .tf-hp-card:hover { box-shadow: 0 12px 28px rgba(0,0,0,0.45); }
    .tf-hp-card.unread { border-color: rgba(16,185,129,0.85); box-shadow: 0 0 0 1px rgba(16,185,129,0.28), 0 8px 20px rgba(16,185,129,0.14); }
    .tf-hp-thumb-wrap { flex: 0 0 auto; position: relative; width: 100%; height: 0; padding-top: 56.25%; background: #020617; overflow: hidden; }
    .tf-hp-thumb { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
    .tf-hp-badge-new { position: absolute; top: 8px; left: 8px; font-size: 10px; font-weight: 800; line-height: 1.2; padding: 2px 7px; border-radius: 999px; background: #10b981; color: #052e16; box-shadow: 0 2px 10px rgba(0,0,0,0.45); z-index: 2; }
    .tf-hp-badge-lib { position: absolute; top: 8px; right: 8px; font-size: 10px; font-weight: 700; line-height: 1.2; padding: 2px 7px; border-radius: 999px; background: rgba(14,165,233,0.92); color: #fff; z-index: 2; }
    .tf-hp-badge-res { position: absolute; bottom: 7px; left: 7px; font-size: 10px; line-height: 1.2; padding: 1px 6px; border-radius: 5px; background: rgba(2,6,23,0.78); color: #e2e8f0; z-index: 2; }
    .tf-hp-badge-dur { position: absolute; bottom: 7px; right: 7px; font-size: 10px; font-weight: 700; line-height: 1.2; padding: 1px 6px; border-radius: 5px; background: rgba(2,6,23,0.82); color: #7dd3fc; z-index: 2; }
    .tf-hp-body { flex: 0 0 auto; padding: 10px 12px 11px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
    .tf-hp-name { font-size: 13.5px; font-weight: 700; color: var(--hp-text); line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .tf-hp-meta { font-size: 11px; color: var(--hp-text-3); display: flex; align-items: center; justify-content: space-between; gap: 6px; line-height: 1.3; }
    .tf-hp-node { font-size: 10.5px; color: var(--hp-accent); background: var(--hp-accent-soft); padding: 1px 6px; border-radius: 4px; max-width: 55%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #tf-hist-page .tf-hp-node { color: #7dd3fc; }
    .tf-hp-txt { font-size: 11.5px; color: var(--hp-text-2); line-height: 1.4; height: 32px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .tf-hp-pager { flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 20px; background: var(--hp-hdr-bg); border-top: 1px solid var(--hp-border); flex-wrap: wrap; font-size: 12px; color: var(--hp-text-3); }
    #tf-hist-page-panel .tf-hp-pager { padding: 12px clamp(20px, 3vw, 36px); }
    .tf-hp-pager-left { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .tf-hp-pager-btns { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
    .tf-hp-pbtn { min-width: 30px; height: 30px; padding: 0 8px; border-radius: 7px; border: 1px solid var(--hp-border-strong); background: var(--hp-fill); color: var(--hp-text-2); font-size: 12px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
    .tf-hp-pbtn:hover:not(:disabled) { border-color: var(--hp-accent); color: var(--hp-text); }
    .tf-hp-pbtn.active { background: var(--hp-accent); border-color: var(--hp-accent); color: #fff; }
    .tf-hp-pbtn:disabled { opacity: 0.4; cursor: not-allowed; }
    .tf-hp-empty { grid-column: 1 / -1; text-align: center; color: var(--hp-text-3); font-size: 13px; padding: 48px 16px; }

    #tf-hist-modal-bg { position: fixed; inset: 0; z-index: 2147483100; background: rgba(2,6,23,0.78); backdrop-filter: blur(5px); display: flex; align-items: center; justify-content: center; padding: 18px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif; }
    #tf-hist-modal { width: 900px; max-width: 96vw; max-height: 92vh; overflow-y: auto; background: #0f172a; color: #f8fafc; border: 1px solid rgba(148,163,184,0.28); border-radius: 14px; box-shadow: 0 28px 80px rgba(0,0,0,0.72); display: flex; flex-direction: column; }
    .tf-hm-hdr { display: flex; align-items: center; justify-content: space-between; padding: 14px 18px; border-bottom: 1px solid rgba(148,163,184,0.16); gap: 10px; }
    .tf-hm-title { font-size: 15px; font-weight: 700; color: #f8fafc; }
    .tf-hm-video-wrap { background: #020617; display: flex; justify-content: center; }
    .tf-hm-video { width: 100%; max-height: 52vh; outline: none; background: #000; }
    .tf-hm-body { padding: 16px 18px; display: flex; flex-direction: column; gap: 12px; }
    .tf-hm-chips { display: flex; flex-wrap: wrap; gap: 7px; }
    .tf-hm-chip { font-size: 11.5px; padding: 3px 9px; border-radius: 6px; background: rgba(30,41,59,0.9); border: 1px solid rgba(148,163,184,0.2); color: #cbd5e1; }
    .tf-hm-sec { background: rgba(30,41,59,0.55); border: 1px solid rgba(148,163,184,0.16); border-radius: 9px; padding: 10px 12px; }
    .tf-hm-sec-t { font-size: 11px; font-weight: 700; color: #7dd3fc; margin-bottom: 4px; }
    .tf-hm-sec-v { font-size: 12.5px; color: #e2e8f0; line-height: 1.5; white-space: pre-wrap; word-break: break-word; max-height: 130px; overflow-y: auto; }
    .tf-hm-save { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; background: rgba(16,185,129,0.08); border: 1px solid rgba(52,211,153,0.32); border-radius: 9px; padding: 10px 12px; }
    .tf-hm-inp { flex: 1; min-width: 170px; padding: 6px 10px; border-radius: 7px; border: 1px solid rgba(148,163,184,0.35); background: #0b1120; color: #f8fafc; font-size: 13px; font-weight: 600; }
    .tf-hm-sel { padding: 6px 10px; border-radius: 7px; border: 1px solid rgba(148,163,184,0.35); background: #0b1120; color: #f8fafc; font-size: 12px; }
    .tf-hm-save-btn { padding: 6px 14px; border-radius: 7px; border: 1px solid rgba(52,211,153,0.65); background: #10b981; color: #052e16; font-size: 12.5px; font-weight: 800; cursor: pointer; }
    .tf-origin {display:flex;align-items:center;flex-wrap:wrap;gap:5px 8px;min-width:0}
    .tf-origin-btn {background:rgba(14,165,233,.1);border:1px solid rgba(14,165,233,.48);border-radius:6px;padding:5px 9px;font-size:12px;font-weight:600;color:inherit;cursor:pointer}
    .tf-origin-btn:hover {background:rgba(14,165,233,.23)}
    .tf-origin-btn:disabled {cursor:wait;opacity:.65}
    .tf-origin span {flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:11px;opacity:.75}
    .tf-origin small {flex-basis:100%;color:#ea8540;font-size:12px}
    .tf-origin small:empty {display:none}
    .tf-origin-none {font-size:11px;opacity:.72}
    .tf-hm-qa { display: flex; flex-direction: column; gap: 7px; background: rgba(14,165,233,0.1); border: 1px solid rgba(56,189,248,0.38); border-radius: 9px; padding: 10px 12px; }
    .tf-hm-qa-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .tf-hm-qa-btn { padding: 6px 14px; border-radius: 7px; border: 1px solid #38bdf8; background: #0284c7; color: #fff; font-size: 12.5px; font-weight: 800; cursor: pointer; white-space: nowrap; }
    .tf-hm-qa-btn:hover:not(:disabled) { background: #0369a1; }
    .tf-hm-qa-btn:disabled { opacity: 0.6; cursor: wait; }
    .tf-hm-qa-hint { font-size: 11px; color: #94a3b8; line-height: 1.4; }
    .tf-hm-qa-link { color: #7dd3fc; font-weight: 700; text-decoration: underline; }
    #tf-qa-toast { position: fixed; top: 18px; left: 50%; transform: translateX(-50%); z-index: 2147483500; padding: 9px 16px; border-radius: 999px; background: rgba(15,23,42,0.95); color: #e0f2fe; border: 1px solid rgba(56,189,248,0.55); box-shadow: 0 12px 32px rgba(0,0,0,0.45); font-size: 12.5px; font-weight: 600; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif; }
    #tf-qa-toast.ok { border-color: rgba(52,211,153,0.75); color: #a7f3d0; }

    .tf-sb-badge { margin-left: auto; background: #10b981; color: #052e16; font-size: 10px; font-weight: 800; line-height: 1; padding: 3px 6px; border-radius: 999px; flex-shrink: 0; }
    .home.sidebarCollapsed .homeSidebar .tf-sb-badge { display: none; }
    #tf-sidebar-history-btn .tf-sb-icon { flex-shrink: 0; display: block; }
    .tf-save-asr-bar { margin-top: 8px; padding: 7px 10px; border-radius: 8px; background: rgba(14,165,233,0.12); border: 1px solid rgba(56,189,248,0.4); font-size: 12px; color: #0f172a; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    html[data-theme="dark"] .tf-save-asr-bar { color: #e0f2fe; }
    .tf-save-asr-btn { margin-left: auto; padding: 3px 9px; border-radius: 6px; border: 1px solid #0284c7; background: #0284c7; color: #fff; font-size: 11px; font-weight: 600; cursor: pointer; }
  `;
  document.head.appendChild(style);

  const root = document.createElement("div");
  root.id = "tf-chud-root";
  if (pos && typeof pos.top === "number" && typeof pos.right === "number") {
    root.style.top = Math.max(4, Math.min(window.innerHeight - 40, pos.top)) + "px";
    root.style.right = Math.max(4, Math.min(window.innerWidth - 120, pos.right)) + "px";
  } else {
    root.style.top = "52px";
    root.style.right = "16px";
  }
  document.body.appendChild(root);

  function fmtDur(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m > 0 ? `${m}分${String(s).padStart(2, "0")}秒` : `${s}秒`;
  }

  function esc(s) {
    return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function statusLabel(n) {
    if (n.status === "running") return n.pendingCount > 0 ? `运行中 · 排${n.pendingCount}` : "运行中";
    if (n.status === "idle") return "空闲";
    if (n.status === "slow") return "响应慢";
    return "离线";
  }

  function makeDraggable(handle) {
    let dragging = false, sx = 0, sy = 0, startTop = 0, startRight = 0, moved = false;
    handle.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      dragging = true;
      moved = false;
      sx = e.clientX;
      sy = e.clientY;
      const r = root.getBoundingClientRect();
      startTop = r.top;
      startRight = window.innerWidth - r.right;
      handle.setPointerCapture(e.pointerId);
    });
    handle.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
      const nt = Math.max(4, Math.min(window.innerHeight - 40, startTop + dy));
      const nr = Math.max(4, Math.min(window.innerWidth - 100, startRight - dx));
      root.style.top = nt + "px";
      root.style.right = nr + "px";
    });
    handle.addEventListener("pointerup", () => {
      if (!dragging) return;
      dragging = false;
      if (moved) {
        const r = root.getBoundingClientRect();
        const p = { top: Math.round(r.top), right: Math.round(window.innerWidth - r.right) };
        try { localStorage.setItem(LS_POS, JSON.stringify(p)); } catch {}
        root.__justDragged = true;
        setTimeout(() => { root.__justDragged = false; }, 120);
      }
    });
  }

  let lastData = null;
  let activeTab = "gpu";
  let histPageOpen = false;
  let histMode = ""; // "" | "dialog" | "page"
  let histFilter = "all";
  let histNodeFilter = "all";
  let histSort = "newest";
  let histSearch = "";
  let histPage = 1;
  let histPageSize = 12;
  let histData = { items: [], lastMsg: "" };
  let histModalId = "";
  let asrFilter = "all";
  const asrDrafts = {};

  function render() {
    if (!lastData) {
      root.innerHTML = `<div id="tf-chud-pill"><span class="tf-chud-dot slow"></span><span>GPU 监控连接中…</span></div>`;
      const pill = root.querySelector("#tf-chud-pill");
      pill.onclick = () => { isOpen = true; try { localStorage.setItem(LS_OPEN, "1"); } catch {} render(); };
      return;
    }
    const s = lastData.summary || {};
    const dotCls = s.running > 0 ? "running" : s.idle > 0 ? "idle" : "offline";
    const activeNodes = (lastData.nodes || []).filter((n) => n.status === "running");
    let shortInfo = "";
    if (activeNodes.length > 0) {
      const n0 = activeNodes[0];
      const prog = n0.pct !== null ? `${n0.step}/${n0.maxStep} (${n0.pct}%)` : fmtDur(n0.elapsedSec);
      shortInfo = ` · ${n0.label} ${prog}`;
    }

    if (!isOpen) {
      root.innerHTML = `<div id="tf-chud-pill" title="点击展开全部 6 台 ComfyUI 节点状态与进度（可拖动）">
        <span class="tf-chud-dot ${dotCls}"></span>
        <span>GPU ${s.running || 0}忙/${s.idle || 0}闲/${s.offline || 0}掉${esc(shortInfo)}</span>${(lastData.historyUnread?.count || 0) > 0 ? `<span class="tf-pill-new">✨ ${lastData.historyUnread.count} 新完成</span>` : ""}
      </div>`;
      const pill = root.querySelector("#tf-chud-pill");
      makeDraggable(pill);
      pill.onclick = () => {
        if (root.__justDragged) return;
        isOpen = true;
        try { localStorage.setItem(LS_OPEN, "1"); } catch {}
        render();
      };
      return;
    }

    const cardsHtml = (lastData.nodes || []).map((n) => {
      const pidShort = n.promptId ? n.promptId.slice(0, 8) : "";
      const vram = n.vramTotalGB !== null ? `显存剩 ${n.vramFreeGB}G/${n.vramTotalGB}G` : "";
      let progressHtml = "";
      if (n.status === "running") {
        const stage = n.currentStage || "运行中";
        const lenTxt = n.lengthFrames ? ` · ${n.lengthFrames}帧(${(n.lengthFrames/24).toFixed(2)}s)` : "";
        const pctTxt = (n.pct !== null ? `${n.step}/${n.maxStep} (${n.pct}%)` : "处理中…") + lenTxt;
        progressHtml = `
          <div class="tf-chud-meta">
            <span>${esc(stage)}</span>
            <span>${esc(pctTxt)} · 已跑 ${fmtDur(n.elapsedSec)}</span>
          </div>
          <div class="tf-chud-bar-wrap">
            ${n.pct !== null ? `<div class="tf-chud-bar" style="width:${n.pct}%"></div>` : `<div class="tf-chud-bar indet"></div>`}
          </div>
          ${n.promptPreview || pidShort ? `<div class="tf-chud-prompt">${pidShort ? `<span class="tf-chud-pid" data-pid="${esc(n.promptId)}" title="点击复制完整任务 ID">${esc(pidShort)}</span> · ` : ""}${esc(n.promptPreview || "")}</div>` : ""}
        `;
      } else if (n.status === "offline") {
        progressHtml = `<div class="tf-chud-meta"><span>${esc(n.lastErr ? n.lastErr.slice(0, 48) : "连接不可达")}</span><span>${n.lastOkAgoSec !== null ? `${n.lastOkAgoSec}s前失联` : "未连接"}</span></div>`;
      } else if (n.lastEvent) {
        progressHtml = `<div class="tf-chud-meta"><span>${esc(n.lastEvent)}</span><span>${esc(vram)}</span></div>`;
      }

      return `<div class="tf-chud-card ${esc(n.status)}">
        <div class="tf-chud-row">
          <div><span class="tf-chud-name">${esc(n.label)}</span><span class="tf-chud-role">${esc(n.role)}</span></div>
          <div class="tf-chud-actions">
            ${n.pendingCount > 0 ? `<button class="tf-chud-clear" data-action="clear_pending" data-node="${esc(n.id)}" type="button" title="清空该节点排队中的任务">清排队</button>` : ""}
            ${n.status === "running" ? `<button class="tf-chud-stop" data-action="interrupt" data-node="${esc(n.id)}" data-pid="${esc(n.promptId)}" type="button" title="直接停止该节点正在跑的任务">停止</button>` : ""}
            <span class="tf-chud-badge ${esc(n.status)}">${esc(statusLabel(n))}</span>
          </div>
        </div>
        ${n.status === "running" || n.status === "offline" || n.lastEvent ? progressHtml : `<div class="tf-chud-meta"><span>${n.wsConnected ? "实时WS已连" : "队列轮询"}</span><span>${esc(vram)}</span></div>`}
        ${n.status === "running" && vram ? `<div class="tf-chud-meta"><span>${n.wsConnected ? "实时WS已连" : "等待WS步进"}</span><span>${esc(vram)}</span></div>` : ""}
      </div>`;
    }).join("");

    const tfRun = lastData.tasks?.running || [];
    const tfRec = lastData.tasks?.recent || [];
    let tasksHtml = "";
    if (tfRun.length || tfRec.length) {
      tasksHtml += `<div class="tf-chud-sec-title">CineWeave 当前/最近任务</div>`;
      for (const t of tfRun) {
        const el = Math.max(0, Math.floor((Date.now() - t.createdAt) / 1000));
        tasksHtml += `<div class="tf-chud-task"><b>进行中</b> · ${esc(t.canvasPath)} · ${esc(t.nodeId)}（${esc(t.modelId)} ${t.duration || ""}s） · 已等待 ${fmtDur(el)}</div>`;
      }
      for (const t of tfRec) {
        const cls = t.state === "failed" || t.error ? "err" : "";
        const label = (t.state === "completed" || t.state === "succeeded") ? "完成" : t.state === "failed" ? "失败" : t.state === "cancelled" ? "已取消" : t.state;
        tasksHtml += `<div class="tf-chud-task ${cls}"><b>${esc(label)}</b> · ${esc(t.canvasPath)} · ${esc(t.nodeId)}${t.error ? ` · ${esc(t.error)}` : ""}</div>`;
      }
    }

    const asr = lastData.asr || { model: "none", busy: false, lastMsg: "", pendingRename: 0, items: [] };
    const asrItems = (asr.items || []).filter((it) => asrFilter === "all" || it.kind === asrFilter);
    let asrHtml = `<div class="tf-asr-bar">
      ${[["all","全部"],["ws_video","画布产出"],["lib_video","成片库"],["audio","音频"]].map(([k,lb]) => `<button type="button" class="tf-asr-chip ${asrFilter===k?"active":""}" data-asr-filter="${k}">${lb}</button>`).join("")}
      <button type="button" class="tf-asr-batch" data-asr-cmd="asr_rename_all" title="把所有成片库和音频库文件一键按识别前7字改名">一键批量改名(${asr.pendingRename||0})</button>
    </div>`;
    if (asr.busy || asr.lastMsg || asr.model) {
      asrHtml += `<div class="tf-asr-note">引擎: whisper-${esc(asr.model)}${asr.busy ? " · 正在识别中…" : ""}${asr.lastMsg ? " · " + esc(asr.lastMsg) : ""}</div>`;
    }
    if (!asrItems.length) {
      asrHtml += `<div class="tf-asr-full">当前分类暂无素材</div>`;
    } else {
      for (const it of asrItems) {
        const tagCls = it.kind === "audio" ? "audio" : it.kind === "ws_video" ? "ws" : "";
        const tagTxt = it.kind === "audio" ? "音频" : it.kind === "ws_video" ? "画布" : "成片";
        const val = asrDrafts[it.path] !== undefined ? asrDrafts[it.path] : (it.shortName || "");
        const actionBtn = it.kind === "ws_video"
          ? `<button type="button" class="tf-asr-btn primary" data-asr-cmd="asr_save_copy" data-path="${esc(it.path)}">存成片库</button>`
          : `<button type="button" class="tf-asr-btn primary" data-asr-cmd="asr_rename" data-path="${esc(it.path)}">${it.namedOk ? "再改" : "改名"}</button>`;
        asrHtml += `<div class="tf-asr-item">
          <div class="tf-asr-top">
            <span class="tf-asr-tag ${tagCls}">${tagTxt}</span>
            <span class="tf-asr-cur" title="${esc(it.name)}">${esc(it.name)}</span>
            <span>${it.durationSec ? `⏱${it.durationSec}s` : ""}${it.autoLenSec ? `→${it.autoLenSec}s(${it.autoLenFrames}帧)` : ""} · ${it.sizeMB}M</span>
          </div>
          <div class="tf-asr-full">${it.busy ? "⏳ 识别中…" : it.text ? esc(it.text) : "⏳ 等待自动识别…"}</div>
          <div class="tf-asr-edit">
            <input class="tf-asr-inp" data-path="${esc(it.path)}" value="${esc(val)}" placeholder="识别后自动填前7字" />
            <button type="button" class="tf-asr-btn copy" data-copy-path="${esc(it.path)}">复制</button>
            ${actionBtn}
            <button type="button" class="tf-asr-btn" data-asr-cmd="asr_rescan" data-path="${esc(it.path)}" title="重新识别">重识</button>
          </div>
        </div>`;
      }
    }

    const unreadObj = lastData.historyUnread || { count: 0, latest: [] };
    let unreadHtml = "";
    if (unreadObj.count > 0) {
      unreadHtml += `<div class="tf-unread-strip">
        <div class="tf-unread-hdr">
          <span>✨ ${unreadObj.count} 条新生成完毕（点击查看后消失）</span>
          <button type="button" class="tf-asr-btn" id="tf-unread-open-all">全部历史</button>
        </div>`;
      for (const u of (unreadObj.latest || [])) {
        unreadHtml += `<div class="tf-unread-row" data-open-hist-id="${esc(u.id)}">
          ${u.thumbUrl ? `<img class="tf-unread-thumb" src="${esc(u.thumbUrl)}" alt="" />` : `<div class="tf-unread-thumb"></div>`}
          <div class="tf-unread-meta">
            <div class="tf-unread-title">${esc(u.title)}</div>
            <div class="tf-unread-sub">${esc(u.nodeLabel)} · ${u.durationSec ? u.durationSec + "s · " : ""}${u.sizeMB}M</div>
          </div>
          <span class="tf-unread-go">查看</span>
        </div>`;
      }
      unreadHtml += `</div>`;
    }

    const ago = Math.max(0, Math.floor((Date.now() - lastData.updatedAt) / 1000));
    const badge = asr.pendingRename > 0 ? ` (${asr.pendingRename})` : "";
    root.innerHTML = `<div id="tf-chud-panel">
      <div id="tf-chud-hdr" title="按住可拖动位置">
        <div id="tf-chud-hdr-left">
          <span class="tf-chud-dot ${dotCls}"></span>
          <span>ComfyUI 监控（${s.running || 0}忙 · ${s.idle || 0}闲 · ${s.offline || 0}掉）</span>
        </div>
        <div id="tf-chud-hdr-btns">
          <button class="tf-chud-iconbtn" id="tf-chud-min" type="button">收起</button>
        </div>
      </div>
      <div class="tf-chud-tabs">
        <button type="button" class="tf-chud-tab ${activeTab==="gpu"?"active":""}" data-tab="gpu">GPU 节点</button>
        <button type="button" class="tf-chud-tab ${activeTab==="asr"?"active":""}" data-tab="asr">🎙 语音命名${badge}</button>
        <button type="button" class="tf-chud-tab" id="tf-open-hist-btn">📜 历史${(lastData.historyUnread?.count || 0) > 0 ? ` (${lastData.historyUnread.count}新)` : ""}</button>
      </div>
      <div id="tf-chud-body">
        ${activeTab === "gpu" ? (unreadHtml + cardsHtml + tasksHtml) : asrHtml}
      </div>
      <div class="tf-chud-foot">
        <span>${ago <= 6 ? `实时同步（${ago}s前）` : `⚠️ 监控数据滞后 ${ago}s`}</span>
        <span>点击蓝色 ID 可复制</span>
      </div>
    </div>`;

    makeDraggable(root.querySelector("#tf-chud-hdr"));
    root.querySelector("#tf-chud-min").onclick = () => {
      isOpen = false;
      try { localStorage.setItem(LS_OPEN, "0"); } catch {}
      render();
    };
    async function sendHudCmd(payload, btn) {
      if (btn) { btn.disabled = true; btn.textContent = payload.action === "interrupt" ? "停止中…" : "清理中…"; }
      try {
        const res = await fetch("/api/assets/save?path=_comfy_hud_cmd.json", {
          method: "PUT",
          headers: { "Content-Type": "application/octet-stream" },
          body: JSON.stringify({ ...payload, ts: Date.now() }),
        });
        if (!res.ok) throw new Error("HTTP " + res.status);
        if (btn) btn.textContent = "已发送";
        setTimeout(tick, 900);
      } catch (e) {
        if (btn) { btn.disabled = false; btn.textContent = "失败"; }
      }
    }
    root.querySelectorAll(".tf-chud-stop, .tf-chud-clear").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const action = btn.getAttribute("data-action");
        const nodeId = btn.getAttribute("data-node");
        const promptId = btn.getAttribute("data-pid") || "";
        void sendHudCmd({ action, nodeId, promptId }, btn);
      };
    });
    const ohb = root.querySelector("#tf-open-hist-btn");
    if (ohb) ohb.onclick = (e) => { e.stopPropagation(); void openHistoryPage(""); };
    const uoa = root.querySelector("#tf-unread-open-all");
    if (uoa) uoa.onclick = (e) => { e.stopPropagation(); void openHistoryPage(""); };
    root.querySelectorAll("[data-open-hist-id]").forEach((el) => {
      el.onclick = (e) => {
        e.stopPropagation();
        const hid = el.getAttribute("data-open-hist-id") || "";
        void openHistoryVideoOnly(hid);
      };
    });
    root.querySelectorAll(".tf-chud-tab[data-tab]").forEach((el) => {
      el.onclick = () => { activeTab = el.getAttribute("data-tab") || "gpu"; render(); };
    });
    root.querySelectorAll("[data-asr-filter]").forEach((el) => {
      el.onclick = () => { asrFilter = el.getAttribute("data-asr-filter") || "all"; render(); };
    });
    root.querySelectorAll(".tf-asr-inp").forEach((inp) => {
      inp.oninput = () => { asrDrafts[inp.getAttribute("data-path")] = inp.value; };
    });
    root.querySelectorAll("[data-copy-path]").forEach((btn) => {
      btn.onclick = () => {
        const p = btn.getAttribute("data-copy-path");
        const inp = root.querySelector(`.tf-asr-inp[data-path="${CSS.escape(p)}"]`);
        const txt = (inp ? inp.value : "").trim();
        if (!txt) return;
        navigator.clipboard?.writeText(txt).then(() => {
          const old = btn.textContent; btn.textContent = "已复制";
          setTimeout(() => { btn.textContent = old; }, 900);
        }).catch(() => {});
      };
    });
    root.querySelectorAll("[data-asr-cmd]").forEach((btn) => {
      btn.onclick = () => {
        const action = btn.getAttribute("data-asr-cmd");
        const p = btn.getAttribute("data-path") || "";
        const inp = p ? root.querySelector(`.tf-asr-inp[data-path="${CSS.escape(p)}"]`) : null;
        const name = inp ? inp.value.trim() : "";
        if (action === "asr_rename" || action === "asr_save_copy") { delete asrDrafts[p]; }
        void sendHudCmd({ action, path: p, name }, btn);
      };
    });
    root.querySelectorAll(".tf-chud-pid").forEach((el) => {
      el.onclick = () => {
        const pid = el.getAttribute("data-pid") || "";
        navigator.clipboard?.writeText(pid).then(() => {
          const old = el.textContent;
          el.textContent = "已复制";
          setTimeout(() => { el.textContent = old; }, 900);
        }).catch(() => {});
      };
    });
  }

  async function tick() {
    if (document.hidden) return;
    try {
      const r = await fetch(`/comfy_status.json?t=${Date.now()}`, { cache: "no-store" });
      if (!r.ok) return;
      lastData = await r.json();
      if (activeTab === 'asr' && root.contains(document.activeElement) && document.activeElement?.tagName === 'INPUT') return;
      render();
    } catch {}
  }


  // ===== 音频节点时长徽章 + 生成前时长提醒弹窗 =====
  function ceilH3Len(durSec) {
    const target = Math.ceil((durSec + 0.5) * 24);
    for (let n = 39; n <= 362; n += 17) if (n >= target) return { frames: n, sec: Number((n / 24).toFixed(2)) };
    return { frames: 362, sec: Number((362 / 24).toFixed(2)) };
  }

  function decorateAudioNodes() {
    if (!document.querySelectorAll) return;
    document.querySelectorAll(".audioPlayer").forEach((box) => {
      const aud = box.querySelector("audio");
      const updateBadge = () => {
        const d = aud && Number.isFinite(aud.duration) && aud.duration > 0 ? aud.duration : 0;
        if (!d) return;
        let pill = box.querySelector(".tf-aud-dur-pill");
        if (!pill) {
          pill = document.createElement("div");
          pill.className = "tf-aud-dur-pill";
          box.insertBefore(pill, box.firstChild);
        }
        const rec = ceilH3Len(d);
        if (d > 15.5) {
          pill.className = "tf-aud-dur-pill warn";
          pill.textContent = `⚠️ 音频时长 ${d.toFixed(1)}s（超长！请先裁剪成单句）`;
        } else {
          pill.className = "tf-aud-dur-pill";
          pill.textContent = `⏱ 声音时长 ${d.toFixed(2)}s · 建议视频 ${rec.sec}s (${rec.frames}帧)`;
        }
      };
      if (aud && !aud.__tfDurHooked) {
        aud.__tfDurHooked = true;
        aud.addEventListener("loadedmetadata", updateBadge);
        aud.addEventListener("durationchange", updateBadge);
      }
      updateBadge();
    });
  }

  function showDurationConfirmModal(audioSec, videoSec, rec) {
    return new Promise((resolve) => {
      const old = document.getElementById("tf-dur-modal-bg");
      if (old) old.remove();
      const diff = videoSec - audioSec;
      const reason = diff < 0
        ? `比音频短了 <b>${Math.abs(diff).toFixed(2)}s</b>，台词会被截断！`
        : `比音频多了 <b>${diff.toFixed(2)}s</b>（超出 1.5s），末尾易出现多余动作或杂音。`;
      const bg = document.createElement("div");
      bg.id = "tf-dur-modal-bg";
      bg.innerHTML = `<div id="tf-dur-modal">
        <h3>⚠️ 视频时长与音频不太匹配</h3>
        <div class="tf-dm-row">当前音频时长：<b>${audioSec.toFixed(2)}s</b></div>
        <div class="tf-dm-row">你设置的视频时长：<b>${videoSec.toFixed(2)}s</b>（${reason}）</div>
        <div class="tf-dm-rec">建议改为 <b>${rec.sec}s（${rec.frames} 帧）</b>（音频时长 + 0.5s 缓冲，自动补静音）</div>
        <div class="tf-dm-btns">
          <button type="button" class="tf-dm-cancel" data-choice="cancel">取消</button>
          <button type="button" data-choice="keep">按原 ${videoSec.toFixed(1)}s 继续</button>
          <button type="button" class="tf-dm-ok" data-choice="auto">改为 ${rec.sec}s 并生成</button>
        </div>
      </div>`;
      bg.querySelectorAll("button").forEach((b) => {
        b.onclick = () => {
          const ch = b.getAttribute("data-choice");
          bg.remove();
          resolve(ch);
        };
      });
      document.body.appendChild(bg);
    });
  }

  function lookupAudioDurationForPath(relPath) {
    const map = lastData?.audioDurations || {};
    if (relPath && typeof map[relPath] === "number" && map[relPath] > 0) return map[relPath];
    // Fallback: inspect live DOM <audio> elements (e.g. brand-new upload before poller scans)
    try {
      const auds = Array.from(document.querySelectorAll(".audioPlayer audio"));
      const bn = relPath ? relPath.split("/").pop() : "";
      if (bn) {
        for (const a of auds) {
          const src = String(a.currentSrc || a.src || "");
          if (src.includes(bn) && Number.isFinite(a.duration) && a.duration > 0) return a.duration;
        }
      }
      if (auds.length === 1 && Number.isFinite(auds[0].duration) && auds[0].duration > 0) return auds[0].duration;
    } catch {}
    return 0;
  }

  const drawKey=(directory,canvasPath)=>"tf-h3-count:"+JSON.stringify([directory,canvasPath]);
  function drawCount(key){
    const n=Number(localStorage.getItem(key));
    return Number.isInteger(n)&&n>=1&&n<=10?n:1;
  }
  function attachDrawPicker(){
    const trigger=document.querySelector(".canvasRuntime:not(.backgroundCanvas) button.canvasTrigger[data-canvas-path]");
    const menu=trigger?.closest(".menuContent");
    if(!menu)return;
    const key=drawKey(trigger.dataset.projectDir,trigger.dataset.canvasPath);
    let select=menu.querySelector(".tf-draw-count");
    if(!select){
      select=document.createElement("select");
      select.className="tf-draw-count nodrag nopan nowheel";
      select.setAttribute("aria-label","H3 抽卡次数");
      select.title="本画布每次生成 H3 视频的总次数。首条回到画布，其余在历史生成查看。调色和预览不重复。";
      for(let i=1;i<=10;i++)select.add(new Option("抽卡 "+i+" 次",String(i)));
      select.onchange=()=>{
        localStorage.setItem(select.dataset.key,select.value);
        select.classList.toggle("multi",select.value!=="1");
        showQaToast("本画布每次生成将提交 "+select.value+" 个 H3 任务，结果在历史生成查看",true);
      };
      menu.append(select);
    }
    select.disabled=!trigger.dataset.canvasPath;
    const detail={directory:trigger.dataset.projectDir,canvasPath:trigger.dataset.canvasPath,nodes:new Map()};
    document.dispatchEvent(new CustomEvent("tf-h3-running",{detail}));
    for(const b of menu.querySelectorAll(".tf-repeat-h3")){
      if(b.dataset.canvas!==key||!detail.nodes.has(b.dataset.node))b.remove();
    }
    for(const [id,item] of detail.nodes){
      let b=Array.from(menu.querySelectorAll(".tf-repeat-h3")).find(x=>x.dataset.node===id);
      if(!b){
        b=document.createElement("button");
        b.type="button";b.className="tf-repeat-h3 tf-draw-count multi nodrag nopan";
        b.dataset.canvas=key;b.dataset.node=id;
        b.onclick=async ev=>{
          ev.stopPropagation();
          if(b.disabled)return;
          b.disabled=true;
          try{
            const req=await b.prepare();
            if(!req)return;
            const res=await window.fetch("/api/ai/media/generate",{method:"POST",headers:{"Content-Type":"application/json","x-toonflow-workspace":"1"},body:JSON.stringify(req)});
            const data=await res.json();
            if(data.cancelled)return;
            if(!res.ok||data.data?.taskId!==req.taskId)throw Error(data.message||"提交未确认，请检查 GPU 监控");
            if(drawCount(key)===1)showQaToast("已再次出片，结果在历史生成查看",true);
          }catch(err){showQaToast(err.message||"提交未确认，请检查 GPU 监控",true)}
          finally{b.disabled=false}
        };
        menu.append(b);
      }
      b.prepare=item.prepare;
      const label="再次出片"+(detail.nodes.size>1?" · "+id.slice(0,6):"");
      if(b.textContent!==label)b.textContent=label;
      b.title=(item.label||"H3")+" · 使用当前参数另开一批，仅写入历史生成。原停止按钮只控制原批次。";
    }
    if(select.dataset.key!==key){
      select.dataset.key=key;
      select.value=String(drawCount(key));
      select.classList.toggle("multi",select.value!=="1");
    }
  }
  setInterval(attachDrawPicker,500);
  const drawGroups=new Map();
  function submitDraws(send,input,init,body){
    const count=drawCount(drawKey(body.directory,body.canvasPath));
    if(count===1||drawGroups.has(body.taskId))return send(input,init);
    const group={ids:[],stopped:false};
    drawGroups.set(body.taskId,group);
    if(drawGroups.size>500)drawGroups.delete(drawGroups.keys().next().value);
    const first=send(input,init);
    async function accepted(res,taskId){
      return res.ok&&(await res.clone().json()).data?.taskId===taskId;
    }
    first.then(async res=>{
      if(!await accepted(res,body.taskId))return;
      const seeds=new Set([Number(body.other?.seed)]);
      let ok=1;
      for(let i=1;i<count&&!group.stopped;i++){
        let seed;
        do{seed=crypto.getRandomValues(new Uint32Array(1))[0]}while(seeds.has(seed));
        seeds.add(seed);
        const taskId=crypto.randomUUID();
        const extra={...body,taskId,other:{...body.other,seed}};
        group.ids.push(taskId);
        try{
          const r=await send(input,{...init,signal:AbortSignal.timeout(30000),body:JSON.stringify(extra)});
          if(group.stopped){
            await send("/api/ai/media/tasks/cancel",{method:"POST",headers:init.headers,body:JSON.stringify({directory:body.directory,taskIds:[taskId]})});
            return;
          }
          if(!await accepted(r,taskId))break;
          ok++;
        }catch{break}
      }
      if(!group.stopped)showQaToast(ok===count?"已提交 "+count+" 次抽卡，完成后在历史生成查看":"仅确认 "+ok+" / "+count+" 个任务，请检查 GPU 监控",true);
    }).catch(()=>showQaToast("抽卡提交未确认，请先检查 GPU 监控",true));
    return first;
  }

function normalizePictureRefs(raw) {
  const cnMap = {
    "一": "1", "二": "2", "两": "2", "三": "3", "四": "4", "五": "5",
    "六": "6", "七": "7", "八": "8", "九": "9",
  };
  const toNum = (s) => cnMap[s] || s;
  // Convert natural Chinese refs (图二 / 图2 / 图片2 / 第2张图 / 第二张图) -> <Picture N>
  return String(raw || "")
    .replace(/(?:<|&(?:amp;)*(?:lt|#60|#x3c);)\s*Picture\s*(?:&nbsp;|\s)*([1-9])\s*(?:>|&(?:amp;)*(?:gt|#62|#x3e);)/gi, "<Picture $1>")
    .replace(/第\s*([1-9一二两三四五六七八九])\s*张\s*图/g, (_, n) => `<Picture ${toNum(n)}>`)
    .replace(/(?<![<A-Za-z0-9_])图片\s*([1-9一二两三四五六七八九])(?![>0-9])/g, (_, n) => `<Picture ${toNum(n)}>`)
    .replace(/(?<![<A-Za-z0-9_])图\s*([1-9一二两三四五六七八九])(?![>0-9])/g, (_, n) => `<Picture ${toNum(n)}>`);
}

  function reviewH3Prompt(body,signal){
    return new Promise((resolve,reject)=>{
      if(signal?.aborted)return resolve(null);
      const dialog=document.createElement("dialog");
      dialog.style.cssText="box-sizing:border-box;width:min(780px,94vw);max-height:90vh;border-radius:16px;border:1px solid #41546d;padding:0;color:#e5edf8;background:#101a2b;box-shadow:0 20px 90px #0009";
      const host=document.createElement("div");dialog.append(host);
      const root=host.attachShadow({mode:"open"});
      root.innerHTML=`<style>
        form{display:grid;gap:13px;padding:22px;font:14px/1.6 'Microsoft YaHei',sans-serif}
        strong{font-size:18px}small{color:#adbed2;font-size:12px}
        textarea{background:#091222;color:#f3f6fb;border:1px solid #50647e;border-radius:9px;padding:14px;resize:vertical;font-family:inherit;font-size:15px;line-height:1.75;height:43vh;min-height:100px}
        textarea:focus{outline:2px solid #5dcfc2}footer{display:flex;align-items:center;flex-wrap:wrap;gap:10px}
        button{font:inherit;cursor:pointer;background:#23344d;color:inherit;border:0;padding:7px 14px;border-radius:7px}
        button:last-child{color:#062321;background:#79e3d2;font-weight:700}button:disabled{opacity:.4}small:first-child{margin-right:auto}
      </style><form><strong>H3 · 确认最终提示词</strong>
      <small>以下是画布合并后的完整提示词。图片编号已在此预览中规范化。修改仅用于本次生成，不会改写画布。多次抽卡共用这份提示词。</small>
      <textarea aria-label="最终提示词" spellcheck="false" maxlength="100000"></textarea>
      <footer><small></small><button type="button">还原</button><button type="button">取消</button><button type="submit">确认生成</button></footer></form>`;
      const area=root.querySelector("textarea"),form=root.querySelector("form");
      const [reset,cancel,submit]=root.querySelectorAll("button");
      const original=normalizePictureRefs(String(body.prompt||""));
      const update=()=>{
        const n=area.value.trim().length;
        root.querySelector("footer small").textContent=n+" 字符";
        submit.disabled=!n||n>100000;
      };
      const finish=value=>{
        signal?.removeEventListener("abort",abort);
        dialog.remove();resolve(value);
      };
      const abort=()=>finish(null);
      cancel.onclick=abort;
      dialog.oncancel=e=>{e.preventDefault();abort()};
      area.oninput=update;
      reset.onclick=()=>{area.value=original;update()};
      reset.onclick();
      form.onsubmit=e=>{e.preventDefault();if(!submit.disabled)finish(area.value.trim())};
      dialog.addEventListener("keydown",e=>e.stopPropagation());
      document.body.append(dialog);
      try{dialog.showModal();signal?.addEventListener("abort",abort,{once:true})}
      catch(e){dialog.remove();reject(e)}
    });
  }

  function installAudioDurationGuard() {
    if (window.__tfDurGuardInstalled || typeof window.fetch !== "function") return;
    window.__tfDurGuardInstalled = true;
    const origFetch = window.fetch.bind(window);
    window.fetch = async function (input, init) {
      let reviewing=false;
      try {
        const url = typeof input === "string" ? input : (input?.url || "");
        const method = String(init?.method || (typeof input !== "string" ? input?.method : "") || "GET").toUpperCase();
        if (method === "POST" && url.includes("/api/ai/media/generate") && typeof init?.body === "string") {
          const body = JSON.parse(init.body);
          const h3 = body?.mediaType==="video" && body.providerId==="cineweaveLocal" && ["h3-r2v","h3-firstlast"].includes(body.modelId);
          reviewing=h3;
          const actualFrames = () => {
            if(body.other?.duration_mode==="frames")return Number(body.other.length_frames);
            const target=Number(body.duration||6)*24;
            return Math.min(362,Math.max(39,39+17*Math.ceil((target-39)/17-.5)));
          };
          const isCineWeaveGuide = h3 &&
            body?.mediaType === "video" &&
            body?.providerId === "cineweaveLocal" &&
            Array.isArray(body?.audios) && body.audios.length > 0 &&
            body?.other?.audio_mode !== "ref_voice";
          if (isCineWeaveGuide) {
            const relPath = String(body.audios[0]?.path || "");
            const audioSec = lookupAudioDurationForPath(relPath);
            const lf = actualFrames();
            const videoSec = lf >= 39 ? (lf / 24) : Number(body?.duration || 6);
            if (audioSec > 0 && (videoSec < audioSec || videoSec > audioSec + 1.5)) {
              const rec = ceilH3Len(audioSec);
              const choice = await showDurationConfirmModal(audioSec, videoSec, rec);
              if (choice === "cancel") {
                return new Response(JSON.stringify({ message: "已取消生成", cancelled: true }), {
                  status: 499,
                  headers: { "Content-Type": "application/json" },
                });
              }
              if (choice === "auto") {
                body.other = { ...(body.other || {}), duration_mode:"frames", length_frames: rec.frames };
                body.duration = Math.max(2, Math.min(15, Math.round(rec.sec)));
                init = { ...init, body: JSON.stringify(body) };
              }
            }
          }
          if(h3){
            const approved=await reviewH3Prompt(body,init.signal||input?.signal);
            if(approved===null)return Response.json({message:"已取消生成",cancelled:true},{status:499});
            body.prompt=approved;
            init={...init,body:JSON.stringify(body)};
          }
          if(h3&&body.canvasPath&&body.directory&&body.taskId&&body.nodeId){
            const frames=actualFrames();
            if(frames>=39&&frames<=362&&(frames-39)%17===0)
              showQaToast("H3 · "+frames+" 帧 · "+(frames/24).toFixed(2)+" 秒",true);
            return submitDraws(origFetch,input,init,body);
          }
        }
        if(method==="POST"&&url.endsWith("/api/ai/media/tasks/cancel")&&typeof init?.body==="string"){
          const payload=JSON.parse(init.body);
          const ids=new Set(payload.taskIds);
          for(const taskId of payload.taskIds){
            const g=drawGroups.get(taskId);
            if(g){g.stopped=true;g.ids.forEach(id=>ids.add(id))}
          }
          init={...init,body:JSON.stringify({...payload,taskIds:[...ids]})};
        }
      } catch (e) {if(reviewing)return Response.json({message:"无法确认提示词，已停止提交"},{status:500})}
      return origFetch(input, init);
    };
  }


  function fmtTimeShort(ms) {
    if (!ms) return "";
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  async function sendHistCmd(payload) {
    try {
      await fetch("/api/assets/save?path=_comfy_hud_cmd.json", {
        method: "PUT",
        headers: { "Content-Type": "application/octet-stream" },
        body: JSON.stringify({ ...payload, ts: Date.now() }),
      });
    } catch {}
  }

  async function fetchHistory() {
    try {
      const r = await fetch(`/comfy_history.json?t=${Date.now()}`, { cache: "no-store" });
      if (r.ok) histData = await r.json();
    } catch {}
  }

  async function openHistoryPage(focusId, mode) {
    const nextMode = mode === "page" ? "page" : "dialog";
    if (histMode !== nextMode) {
      histPage = 1;
      histPageSize = nextMode === "dialog" ? 8 : 12;
    }
    histMode = nextMode;
    histPageOpen = true;
    await fetchHistory();
    renderHistoryPage();
    syncHomeSidebarHistoryBtn();
    if (focusId) {
      await openHistoryModal(focusId);
    }
  }

  async function openHistoryVideoOnly(hid) {
    if (!hid) return;
    await fetchHistory();
    await openHistoryModal(hid);
  }

  function closeHistoryModal() {
    histModalId = "";
    const md = document.getElementById("tf-hist-modal-bg");
    if (md) {
      try { const v = md.querySelector("video"); if (v) v.pause(); } catch {}
      md.remove();
    }
  }

  function closeHistoryPage() {
    histPageOpen = false;
    histMode = "";
    closeHistoryModal();
    const pgBg = document.getElementById("tf-hist-page-bg");
    if (pgBg) pgBg.remove();
    const pgPanel = document.getElementById("tf-hist-page-panel");
    if (pgPanel) pgPanel.remove();
    const oldPg = document.getElementById("tf-hist-page");
    if (oldPg) oldPg.remove();
    syncHomeSidebarHistoryBtn();
    void tick();
  }

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (document.getElementById("tf-hist-modal-bg")) {
      closeHistoryModal();
      e.stopPropagation();
    } else if (document.getElementById("tf-hist-page-bg")) {
      closeHistoryPage();
      e.stopPropagation();
    }
  });

  // When user clicks another native sidebar menu item while embedded history page is open, close it cleanly
  document.addEventListener("click", (e) => {
    const btn = e.target?.closest?.("button.sidebarItem");
    if (!btn || btn.id === "tf-sidebar-history-btn") return;
    if (histMode === "page") closeHistoryPage();
  }, true);

  function runInfo(item,full=false){
    const r=item.execution;
    if(!r)return item.sourceKind==="ws"?"<small style='opacity:.7'>执行信息未记录</small>":"";
    const tag=/int8/i.test(r.model)?"INT8":/Q4_K/i.test(r.model)?"Q4_K":r.model;
    const summary=[r.server,tag+(r.turbo?" Turbo":""),r.frames+" 帧","Seed "+r.seed].join(" · ");
    const files=[r.model,r.clip,r.vae].filter(Boolean);
    if(!full)return `<div style="font-size:11px;opacity:.85;overflow-wrap:anywhere" title="${esc(files.join(" · "))}">${esc(summary)}</div>`;
    return `<div class="tf-hm-chip" style="flex-basis:100%;min-width:0;overflow-wrap:anywhere;line-height:1.7"><b>执行节点 ${esc(summary)} · ${esc(String(r.steps??"未知"))} 步</b><br>${files.map(x=>esc(x)).join("<br>")}</div>`;
  }
  function originalCanvasAction(item) {
    if (!item.canvasPath && item.sourceKind !== "ws") return "";
    if (!item.canvasPath) return '<small class="tf-origin-none">未记录原画布路径</small>';
    return `<div class="tf-origin"><button class="tf-origin-btn" type="button" title="编辑原画布 · ${esc(item.canvasPath)}">↩ 返回原画布</button><span title="${esc(item.canvasPath)}">${esc(item.canvasPath.split("/").pop().replace(/\.json$/i,""))}</span><small role="status"></small></div>`;
  }

  async function returnToOriginal(item, button) {
    if (button.disabled) return;
    const path = item.canvasPath, project = "@@PROJECT@@";
    const status = button.parentElement.querySelector("small");
    status.textContent = "";
    button.disabled = true;
    button.textContent = "检查中…";
    try {
      if (!/\.json$/i.test(path) || path.split("/").some(s=>!s || s==="." || s==="..") || path.includes("\\")) {
        status.textContent = "原画布路径无效，无法打开。";
        return;
      }
      const params = new URLSearchParams({directory:"/app/data/workspaces/"+project,path});
      const r = await fetch("/api/workspaces/files/read?"+params,{
        headers:{"x-toonflow-workspace":"1",Range:"bytes=0-1"},
        cache:"no-store",signal:AbortSignal.timeout(12000)
      });
      if (!button.isConnected) return;
      if (r.status===404 && (await r.json().catch(()=>null))?.data?.code==="ENOENT") {
        status.textContent = "原画布已不存在，可能已删除、移动或改名。";
        return;
      }
      if (!r.ok || r.headers.get("content-type")?.includes("text/html")) throw Error();
      if (!button.isConnected) return;
      closeHistoryPage();
      openAdjustment(path,project);
    } catch {
      status.textContent = "暂时无法检查原画布，请稍后重试。";
    } finally {
      button.disabled = false;
      button.textContent = "↩ 返回原画布";
    }
  }

  async function openHistoryModal(hid) {
    histModalId = hid;
    const item = (histData.items || []).find((x) => x.id === hid);
    if (!item) return;
    // Mark seen ONLY when user actually opens/clicks it!
    if (!item.seen) {
      item.seen = true;
      void sendHistCmd({ action: "history_mark_seen", id: hid });
      if (histPageOpen) renderHistoryPage();
      setTimeout(() => { void tick(); }, 900);
    }
    const old = document.getElementById("tf-hist-modal-bg");
    if (old) old.remove();
    const bg = document.createElement("div");
    bg.id = "tf-hist-modal-bg";
    const defaultName = item.shortName || item.filename.replace(/\.[^.]{1,5}$/, "");
    bg.innerHTML = `<div id="tf-hist-modal">
      <div class="tf-hm-hdr">
        <div class="tf-hm-title">🎬 ${esc(defaultName)} <span style="font-size:11px;color:#94a3b8;font-weight:400;">(${esc(item.nodeLabel)})</span></div>
        <button type="button" class="tf-hp-btn" id="tf-hm-close">关闭</button>
      </div>
      <div class="tf-hm-video-wrap">
        <video class="tf-hm-video" src="${esc(item.videoUrl)}" poster="${esc(item.thumbUrl)}" controls autoplay playsinline preload="metadata"></video>
      </div>
      <div class="tf-hm-body">
        <div class="tf-hm-chips">
          <span class="tf-hm-chip">📐 ${item.width}×${item.height}</span>
          <span class="tf-hm-chip">⏱ ${item.durationSec}s</span>
          <span class="tf-hm-chip">🎞 ${item.fps || 24} fps</span>
          <span class="tf-hm-chip">💾 ${item.sizeMB} MB</span>
          <span class="tf-hm-chip">🕒 ${fmtTimeShort(item.mtimeMs)}</span>
          ${item.modelId ? `<span class="tf-hm-chip">🤖 ${esc(item.modelId)}</span>` : ""}
          ${runInfo(item,true)}
          ${item.savedToLib ? `<span class="tf-hm-chip" style="border-color:rgba(56,189,248,0.5);color:#7dd3fc;">✓ 已入库：${esc(item.savedRel)}</span>` : ""}
        </div>
        ${item.asrText ? `<div class="tf-hm-sec"><div class="tf-hm-sec-t">🎙 识别语音（whisper-small）</div><div class="tf-hm-sec-v">${esc(item.asrText)}</div></div>` : ""}
        ${item.prompt ? `<div class="tf-hm-sec"><div class="tf-hm-sec-t">📝 生成提示词</div><div class="tf-hm-sec-v">${esc(item.prompt)}</div></div>` : ""}
        ${(item.sourceKind === "ws" || item.hasTaskSnapshot || item.canvasPath) ? (() => {
          const origStem = (item.canvasPath ? item.canvasPath.split("/").pop().replace(/\.json$/i, "") : (item.nodeLabel || "画布"));
          const qaDefName = `${origStem}_调整_${defaultName}`;
          const srcLabel = item.canvasPath || item.nodeLabel || "原画布";
          return `<div class="tf-hm-qa">
            ${originalCanvasAction(item)}
            <div class="tf-hm-qa-row">
              <span style="font-size:12px;font-weight:700;color:#7dd3fc;">⚡ 快速调整（新建画布）：</span>
              <input id="tf-hm-qa-name" class="tf-hm-inp" value="${esc(qaDefName)}" placeholder="输入新画布名称" />
              <button type="button" id="tf-hm-qa-btn" class="tf-hm-qa-btn">⚡ 新建画布并调整</button>
            </div>
            <div class="tf-hm-qa-hint" id="tf-hm-qa-msg">还原来源：<b>${esc(srcLabel)}</b>（${item.hasTaskSnapshot ? "将精确还原提示词、参考图、音频、时长与 Seed 参数，创建独立文本副本不改原画布，并自动在当前标签页打开「历史页画布」中的副本" : "将复制原画布结构与参数并创建独立副本，在当前标签页打开「历史页画布」中的副本"}）</div>
          </div>`;
        })() : ""}
        ${item.sourceKind === "ws" ? `<div class="tf-hm-save">
          <span style="font-size:12px;font-weight:700;color:#6ee7b7;">保存到素材库：</span>
          <input id="tf-hm-name" class="tf-hm-inp" value="${esc(defaultName)}" placeholder="输入素材名（默认前7字）" />
          <select id="tf-hm-folder" class="tf-hm-sel">
            <option value="@@EPISODE@@">成片库 / @@EPISODE@@</option>
            <option value="临时">成片库 / 临时</option>
          </select>
          <button type="button" id="tf-hm-save-btn" class="tf-hm-save-btn">💾 保存到素材库</button>
          <span id="tf-hm-save-msg" style="font-size:11.5px;color:#6ee7b7;"></span>
        </div>` : ""}
        <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
          ${item.shortName ? `<button type="button" class="tf-hp-btn" id="tf-hm-copy7">复制前7字</button>` : ""}
          <a class="tf-hp-btn" style="text-decoration:none;" href="${esc(item.videoUrl)}" download="${esc(defaultName + '.mp4')}">⬇ 下载 MP4</a>
          <button type="button" class="tf-hp-btn" id="tf-hm-close2">关闭</button>
        </div>
      </div>
    </div>`;
    const close = closeHistoryModal;
    bg.onclick = (e) => { if (e.target === bg) close(); };
    bg.querySelector("#tf-hm-close").onclick = close;
    bg.querySelector("#tf-hm-close2").onclick = close;
    const c7 = bg.querySelector("#tf-hm-copy7");
    if (c7) c7.onclick = () => {
      navigator.clipboard?.writeText(item.shortName).then(() => { c7.textContent = "已复制"; setTimeout(() => { c7.textContent = "复制前7字"; }, 1000); }).catch(() => {});
    };
    const originalBtn = bg.querySelector(".tf-origin-btn");
    if(originalBtn) originalBtn.onclick = () => void returnToOriginal(item, originalBtn);
    const qaBtn = bg.querySelector("#tf-hm-qa-btn");
    if (qaBtn) qaBtn.onclick = async () => {
      const qaName = (bg.querySelector("#tf-hm-qa-name")?.value || "").trim();
      const qaMsg = bg.querySelector("#tf-hm-qa-msg");
      const reqId = `qa_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      qaBtn.disabled = true;
      qaBtn.textContent = "正在创建…";
      if (qaMsg) qaMsg.innerHTML = "⏳ 正在克隆原画布并还原全部参数与独立提示词副本…";
      await sendHistCmd({
        action: "history_quick_adjust",
        id: item.id,
        path: item.path,
        canvasName: qaName,
        requestId: reqId,
      });
      // Poll comfy_status.json for completion result
      let result = null;
      const deadline = Date.now() + 15000;
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 350));
        try {
          const sr = await fetch(`/comfy_status.json?t=${Date.now()}`, { cache: "no-store" });
          if (sr.ok) {
            const sj = await sr.json();
            const got = sj?.quickAdjustResults?.[reqId];
            if (got) { result = got; break; }
          }
        } catch {}
      }
      qaBtn.disabled = false;
      if (result && result.ok && result.canvasPath) {
        const projName = result.project || "@@PROJECT@@";
        closeHistoryPage();
        openAdjustment(result.canvasPath, projName);
      } else {
        const err = result?.message || "创建超时，请检查后台监控进程";
        qaBtn.textContent = "⚡ 重试创建";
        if (qaMsg) qaMsg.innerHTML = `⚠️ <span style="color:#fca5a5;">${esc(err)}</span>`;
      }
    };
    const sb = bg.querySelector("#tf-hm-save-btn");
    if (sb) sb.onclick = async () => {
      const name = (bg.querySelector("#tf-hm-name")?.value || defaultName).trim();
      const folder = bg.querySelector("#tf-hm-folder")?.value || "@@EPISODE@@";
      sb.disabled = true; sb.textContent = "保存中…";
      await sendHistCmd({ action: "history_save_to_lib", path: item.path, name, folder });
      const msgEl = bg.querySelector("#tf-hm-save-msg");
      if (msgEl) msgEl.textContent = `✓ 已存入 ${folder}/${name}.mp4`;
      sb.textContent = "已保存";
      setTimeout(async () => { await fetchHistory(); if (histPageOpen) renderHistoryPage(); sb.disabled = false; sb.textContent = "再次保存"; }, 1200);
    };
    document.body.appendChild(bg);
  }

  function buildPageNumbers(cur, total) {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const pages = new Set([1, total, cur - 1, cur, cur + 1]);
    if (cur <= 3) { pages.add(2); pages.add(3); pages.add(4); }
    if (cur >= total - 2) { pages.add(total - 1); pages.add(total - 2); pages.add(total - 3); }
    const sorted = Array.from(pages).filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
    const out = [];
    for (let i = 0; i < sorted.length; i++) {
      if (i > 0 && sorted[i] - sorted[i - 1] > 1) out.push("...");
      out.push(sorted[i]);
    }
    return out;
  }

  function getFilteredHistory() {
    const items = (histData.items || []);
    const q = histSearch.trim().toLowerCase();
    const out = items.filter((x) => {
      if (histFilter === "unread" && (x.seen || x.sourceKind !== "ws")) return false;
      if (histFilter === "ws" && x.sourceKind !== "ws") return false;
      if (histFilter === "lib" && x.sourceKind !== "lib") return false;
      if (histFilter === "saved" && !x.savedToLib) return false;
      if (histFilter === "unsaved" && (x.savedToLib || x.sourceKind !== "ws")) return false;
      if (histNodeFilter !== "all" && String(x.nodeLabel || "") !== histNodeFilter) return false;
      if (q) {
        const hay = `${x.filename} ${x.shortName} ${x.nodeLabel} ${x.asrText} ${x.prompt}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (histSort === "oldest") out.sort((a, b) => (a.mtimeMs || 0) - (b.mtimeMs || 0));
    else if (histSort === "dur_desc") out.sort((a, b) => (b.durationSec || 0) - (a.durationSec || 0));
    else if (histSort === "size_desc") out.sort((a, b) => (b.sizeMB || 0) - (a.sizeMB || 0));
    else out.sort((a, b) => (b.mtimeMs || 0) - (a.mtimeMs || 0));
    return out;
  }

  function renderHistoryPage() {
    const isPage = histMode === "page";
    const homeEl = isPage ? document.querySelector?.(".home") : null;
    const useEmbeddedPage = Boolean(isPage && homeEl);

    // Tear down the opposite container when switching modes
    if (useEmbeddedPage) {
      const oldBg = document.getElementById("tf-hist-page-bg");
      if (oldBg) oldBg.remove();
    } else {
      const oldPanel = document.getElementById("tf-hist-page-panel");
      if (oldPanel) oldPanel.remove();
    }

    let pg = null;
    if (useEmbeddedPage) {
      pg = document.getElementById("tf-hist-page-panel");
      if (!pg) {
        pg = document.createElement("div");
        pg.id = "tf-hist-page-panel";
        homeEl.appendChild(pg);
      }
    } else {
      let bg = document.getElementById("tf-hist-page-bg");
      if (!bg) {
        bg = document.createElement("div");
        bg.id = "tf-hist-page-bg";
        bg.onclick = (e) => { if (!isPage && e.target === bg) closeHistoryPage(); };
        const pgInner = document.createElement("div");
        pgInner.id = "tf-hist-page";
        bg.appendChild(pgInner);
        document.body.appendChild(bg);
      }
      bg.className = isPage ? "is-fullpage" : "";
      pg = bg.querySelector("#tf-hist-page") || bg;
    }

    const items = (histData.items || []);
    const nodeOptions = Array.from(new Set(items.map((x) => String(x.nodeLabel || "")).filter(Boolean))).sort();
    if (histNodeFilter !== "all" && !nodeOptions.includes(histNodeFilter)) histNodeFilter = "all";

    const filtered = getFilteredHistory();
    const total = filtered.length;
    const pageSizes = isPage ? [12, 24, 48] : [8, 12, 24];
    if (!pageSizes.includes(histPageSize)) histPageSize = pageSizes[0];
    const totalPages = Math.max(1, Math.ceil(total / histPageSize));
    histPage = Math.max(1, Math.min(totalPages, histPage));
    const startIdx = (histPage - 1) * histPageSize;
    const pageItems = filtered.slice(startIdx, startIdx + histPageSize);
    const showFrom = total ? startIdx + 1 : 0;
    const showTo = Math.min(total, startIdx + histPageSize);

    const unreadCnt = items.filter((x) => !x.seen && x.sourceKind === "ws").length;
    const wsCnt = items.filter((x) => x.sourceKind === "ws").length;
    const libCnt = items.filter((x) => x.sourceKind === "lib").length;
    const savedCnt = items.filter((x) => x.savedToLib).length;
    const unsavedCnt = items.filter((x) => !x.savedToLib && x.sourceKind === "ws").length;
    const hasActiveFilter = histFilter !== "all" || histNodeFilter !== "all" || histSearch.trim() !== "";
    const pageTokens = buildPageNumbers(histPage, totalPages);

    pg.innerHTML = `
      <div class="tf-hp-hdr">
        <div class="tf-hp-title">
          <span>${isPage ? "历史生成" : "📜 历史生成记录"}</span>
          <span class="tf-hp-count">筛选 ${total} / 共 ${items.length} 条</span>
        </div>
        <div class="tf-hp-spacer"></div>
        ${unreadCnt > 0 ? `<button type="button" class="tf-hp-btn green" id="tf-hp-markall">全部标为已看 (${unreadCnt})</button>` : ""}
        <button type="button" class="tf-hp-btn" id="tf-hp-refresh">刷新</button>
        <button type="button" class="tf-hp-btn back" id="tf-hp-back">${isPage ? "← 返回" : "✕ 关闭"}</button>
      </div>
      <div class="tf-hp-filters">
        <input class="tf-hp-search" id="tf-hp-search" placeholder="搜台词 / 节点 / 文件名…" value="${esc(histSearch)}" />
        ${[
          ["all", `全部(${items.length})`],
          ["unread", `未查看(${unreadCnt})`],
          ["ws", `画布(${wsCnt})`],
          ["lib", `成片库(${libCnt})`],
          ["saved", `已入库(${savedCnt})`],
          ["unsaved", `未入库(${unsavedCnt})`],
        ].map(([k, lb]) => `<button type="button" class="tf-hp-chip ${histFilter === k ? "active" : ""}" data-hf="${k}">${lb}</button>`).join("")}
        <select class="tf-hp-select" id="tf-hp-node" title="按画布 / 队列筛选">
          <option value="all" ${histNodeFilter === "all" ? "selected" : ""}>全部来源</option>
          ${nodeOptions.map((nv) => `<option value="${esc(nv)}" ${histNodeFilter === nv ? "selected" : ""}>${esc(nv)}</option>`).join("")}
        </select>
        <select class="tf-hp-select" id="tf-hp-sort" title="排序方式">
          <option value="newest" ${histSort === "newest" ? "selected" : ""}>最新优先</option>
          <option value="oldest" ${histSort === "oldest" ? "selected" : ""}>最旧优先</option>
          <option value="dur_desc" ${histSort === "dur_desc" ? "selected" : ""}>时长最长</option>
          <option value="size_desc" ${histSort === "size_desc" ? "selected" : ""}>文件最大</option>
        </select>
        ${hasActiveFilter ? `<button type="button" class="tf-hp-btn" id="tf-hp-reset">重置筛选</button>` : ""}
      </div>
      ${histData.lastMsg ? `<div class="tf-hp-msg">${esc(histData.lastMsg)}</div>` : ""}
      <div class="tf-hp-grid">
        ${pageItems.length ? pageItems.map((x) => `
          <div class="tf-hp-card ${!x.seen && x.sourceKind === "ws" ? "unread" : ""}" data-hid="${esc(x.id)}" draggable="true" title="拖到编排台加入成片，单击查看">
            <div class="tf-hp-thumb-wrap">
              ${x.thumbUrl ? `<img draggable="false" class="tf-hp-thumb" src="${esc(x.thumbUrl)}" loading="lazy" alt="" />` : ""}
              ${!x.seen && x.sourceKind === "ws" ? `<span class="tf-hp-badge-new">✨ 新完成</span>` : ""}
              ${x.savedToLib ? `<span class="tf-hp-badge-lib">已入库</span>` : ""}
              ${x.width ? `<span class="tf-hp-badge-res">${x.width}×${x.height}</span>` : ""}
              ${x.durationSec ? `<span class="tf-hp-badge-dur">⏱ ${x.durationSec}s</span>` : ""}
            </div>
            <div class="tf-hp-body">
              <div class="tf-hp-name" title="${esc(x.filename)}">${esc(x.shortName || x.filename)}</div>
              <div class="tf-hp-meta">
                <span class="tf-hp-node" title="${esc(x.nodeLabel)}">${esc(x.nodeLabel)}</span>
                <span>${x.sizeMB}M · ${fmtTimeShort(x.mtimeMs)}</span>
              </div>
              <div class="tf-hp-txt">${esc(x.asrText || x.prompt || "点击查看详情与播放")}</div>
              ${runInfo(x)}
              ${originalCanvasAction(x)}
            </div>
          </div>
        `).join("") : `<div class="tf-hp-empty">当前筛选下暂无视频${hasActiveFilter ? "，可尝试点击「重置筛选」" : ""}</div>`}
      </div>
      <div class="tf-hp-pager">
        <div class="tf-hp-pager-left">
          <span>第 ${showFrom}–${showTo} 条，共 ${total} 条（第 ${histPage}/${totalPages} 页）</span>
          <select class="tf-hp-select" id="tf-hp-pagesize" title="每页显示数量">
            ${pageSizes.map((sz) => `<option value="${sz}" ${histPageSize === sz ? "selected" : ""}>${sz} 条/页</option>`).join("")}
          </select>
        </div>
        <div class="tf-hp-pager-btns">
          <button type="button" class="tf-hp-pbtn" data-hp-go="1" ${histPage <= 1 ? "disabled" : ""} title="首页">«</button>
          <button type="button" class="tf-hp-pbtn" data-hp-go="${histPage - 1}" ${histPage <= 1 ? "disabled" : ""}>上一页</button>
          ${pageTokens.map((tok) => tok === "..." ? `<span style="padding:0 4px;">…</span>` : `<button type="button" class="tf-hp-pbtn ${tok === histPage ? "active" : ""}" data-hp-go="${tok}">${tok}</button>`).join("")}
          <button type="button" class="tf-hp-pbtn" data-hp-go="${histPage + 1}" ${histPage >= totalPages ? "disabled" : ""}>下一页</button>
          <button type="button" class="tf-hp-pbtn" data-hp-go="${totalPages}" ${histPage >= totalPages ? "disabled" : ""} title="末页">»</button>
        </div>
      </div>
    `;
    pg.querySelector("#tf-hp-back").onclick = closeHistoryPage;
    pg.querySelector("#tf-hp-refresh").onclick = async () => { await sendHistCmd({ action: "history_refresh" }); setTimeout(async () => { await fetchHistory(); if (histPageOpen) renderHistoryPage(); }, 900); };
    const ma = pg.querySelector("#tf-hp-markall");
    if (ma) ma.onclick = async () => { await sendHistCmd({ action: "history_mark_seen", id: "all" }); for (const x of items) x.seen = true; renderHistoryPage(); setTimeout(tick, 900); };
    const rs = pg.querySelector("#tf-hp-reset");
    if (rs) rs.onclick = () => { histFilter = "all"; histNodeFilter = "all"; histSearch = ""; histPage = 1; renderHistoryPage(); };
    const si = pg.querySelector("#tf-hp-search");
    if (si) si.oninput = () => {
      histSearch = si.value;
      histPage = 1;
      const pos = si.selectionStart;
      renderHistoryPage();
      const s2 = document.getElementById("tf-hp-search");
      if (s2) { s2.focus(); try { s2.setSelectionRange(pos, pos); } catch {} }
    };
    const ns = pg.querySelector("#tf-hp-node");
    if (ns) ns.onchange = () => { histNodeFilter = ns.value || "all"; histPage = 1; renderHistoryPage(); };
    const ss = pg.querySelector("#tf-hp-sort");
    if (ss) ss.onchange = () => { histSort = ss.value || "newest"; histPage = 1; renderHistoryPage(); };
    const ps = pg.querySelector("#tf-hp-pagesize");
    if (ps) ps.onchange = () => { histPageSize = Number(ps.value) || pageSizes[0]; histPage = 1; renderHistoryPage(); };
    pg.querySelectorAll("[data-hf]").forEach((b) => { b.onclick = () => { histFilter = b.getAttribute("data-hf") || "all"; histPage = 1; renderHistoryPage(); }; });
    pg.querySelectorAll("[data-hp-go]").forEach((b) => {
      b.onclick = () => {
        const nextP = Number(b.getAttribute("data-hp-go") || 1);
        if (nextP >= 1 && nextP <= totalPages && nextP !== histPage) {
          histPage = nextP;
          renderHistoryPage();
          try { const gr = pg.querySelector(".tf-hp-grid"); if (gr) gr.scrollTop = 0; } catch {}
        }
      };
    });
    pg.querySelectorAll("[data-hid]").forEach((c) => { c.onclick = (event) => {
        const btn = event.target.closest(".tf-origin-btn");
        if(btn) {
          const item = pageItems.find(x=>x.id===c.dataset.hid);
          if(item) void returnToOriginal(item,btn);
          return;
        }
        void openHistoryModal(c.dataset.hid);
      };
      c.ondragstart = e => {
        if(!e.dataTransfer)return;
        e.dataTransfer.effectAllowed="copy";
        e.dataTransfer.setData("application/x-tf-history",c.dataset.hid);
      }; });
  }


  // ===== 侧边栏「项目」下方原生注入「历史生成」入口 + 画布「保存到素材库」弹窗自动填前7字 =====
  let lastClickedVideoHint = "";
  document.addEventListener("pointerdown", (e) => {
    try {
      const nd = e.target?.closest?.(".vue-flow__node");
      if (!nd) return;
      const did = nd.getAttribute("data-id") || "";
      const vid = nd.querySelector?.("video");
      const src = vid ? String(vid.currentSrc || vid.src || "") : "";
      const m = src.match(/video[0-9a-f-]{8,}\.mp4/i);
      if (m) lastClickedVideoHint = m[0];
      else if (did) lastClickedVideoHint = did;
    } catch {}
  }, true);

  function setVueInputValue(inp, val) {
    try {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
      if (setter) setter.call(inp, val);
      else inp.value = val;
      inp.dispatchEvent(new Event("input", { bubbles: true }));
      inp.dispatchEvent(new Event("change", { bubbles: true }));
    } catch { inp.value = val; }
  }

  function syncHomeSidebarHistoryBtn() {
    if (!document.querySelectorAll) return;
    if (histMode === "page" && !document.getElementById("tf-hist-page-panel") && !document.getElementById("tf-hist-page-bg")) {
      histMode = "";
      histPageOpen = false;
    }
    if (window.__CINEWEAVE_NATIVE_STUDIO__) return;
    const scopedItems = Array.from(document.querySelectorAll(".home .homeSidebar button.sidebarItem"));
    const items = scopedItems.length ? scopedItems : Array.from(document.querySelectorAll("button.sidebarItem"));
    if (!items.length) return;
    const projBtn = items.find((b) => (b.getAttribute("aria-label") || b.textContent || "").trim() === "项目") || (scopedItems.length ? scopedItems[0] : null);
    if (!projBtn || !projBtn.parentElement) return;
    const scopeAttrs = Array.from(projBtn.attributes || [])
      .map((a) => a.name)
      .filter((n) => n.startsWith("data-v-"));
    const scopeAttrStr = scopeAttrs.map((n) => ` ${n}=""`).join("");
    let histBtn = document.getElementById("tf-sidebar-history-btn");
    const unreadCnt = Number(lastData?.historyUnread?.count || 0);
    if (!histBtn) {
      histBtn = document.createElement("button");
      histBtn.id = "tf-sidebar-history-btn";
      histBtn.type = "button";
      histBtn.className = "sidebarItem";
      histBtn.setAttribute("aria-label", "历史生成");
      histBtn.setAttribute("title", "历史生成记录（含缩略图、播放、保存素材库）");
      histBtn.onclick = () => { void openHistoryPage("", "page"); };
      if (projBtn.nextSibling) projBtn.parentElement.insertBefore(histBtn, projBtn.nextSibling);
      else projBtn.parentElement.appendChild(histBtn);
    }
    // Mirror Vue scoped CSS attributes (e.g. data-v-a4bcf5b9) so Toonflow's native styles apply identically
    for (const attr of scopeAttrs) {
      if (!histBtn.hasAttribute(attr)) histBtn.setAttribute(attr, "");
    }
    const isPageActive = histMode === "page";
    if (histBtn.classList?.toggle) histBtn.classList.toggle("active", isPageActive);
    else histBtn.className = isPageActive ? "sidebarItem active" : "sidebarItem";
    const sig = `${scopeAttrStr}|${unreadCnt}`;
    if (histBtn.__tfSig === sig) return;
    histBtn.__tfSig = sig;
    histBtn.innerHTML = `<svg class="tf-sb-icon"${scopeAttrStr} xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg><span class="sidebarText"${scopeAttrStr}>历史生成</span>${unreadCnt > 0 ? `<span class="tf-sb-badge">${unreadCnt}</span>` : ""}`;
  }

  async function syncSaveToLibraryDialog() {
    if (!document.querySelectorAll) return;
    const dialogs = Array.from(document.querySelectorAll(".el-dialog"));
    for (const dlg of dialogs) {
      const titleEl = dlg.querySelector(".el-dialog__title");
      const title = (titleEl?.textContent || "").trim();
      if (!title.includes("保存到素材库")) continue;
      if (dlg.__tfAsrHooked) continue;
      dlg.__tfAsrHooked = true;
      const inp = dlg.querySelector('input[type="text"], input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"])');
      if (!inp) continue;
      await fetchHistory();
      const wsItems = (histData.items || []).filter((x) => x.sourceKind === "ws");
      let matched = null;
      if (lastClickedVideoHint) {
        matched = wsItems.find((x) => x.filename === lastClickedVideoHint || x.rel.includes(lastClickedVideoHint));
      }
      if (!matched) {
        const curVal = String(inp.value || "");
        const m = curVal.match(/video[0-9a-f-]{8,}/i);
        if (m) matched = wsItems.find((x) => x.filename.includes(m[0]));
      }
      if (!matched) matched = wsItems[0] || null;
      if (!matched || !matched.shortName) continue;
      const cur = String(inp.value || "").trim();
      const extMatch = cur.match(/\.(mp4|mov|webm|mp3|wav)$/i);
      const ext = extMatch ? extMatch[0] : ".mp4";
      const suggested = `${matched.shortName}${ext}`;
      // Auto-fill if current filename is empty, UUID-like, or starts with "video"
      const shouldAutoFill = !cur || /^video[0-9a-f_-]{6,}/i.test(cur) || /^[0-9a-f-]{16,}/i.test(cur) || /^toonflow_clip/i.test(cur);
      if (shouldAutoFill) {
        setVueInputValue(inp, suggested);
      }
      if (!dlg.querySelector(".tf-save-asr-bar")) {
        const bar = document.createElement("div");
        bar.className = "tf-save-asr-bar";
        bar.innerHTML = `<span>🎙 语音前7字：<b>${esc(matched.shortName)}</b>${shouldAutoFill ? "（已自动填入）" : ""}</span><button type="button" class="tf-save-asr-btn">填入此名</button>`;
        bar.querySelector("button").onclick = () => { setVueInputValue(inp, suggested); inp.focus(); };
        (inp.parentElement?.parentElement || dlg.querySelector(".el-dialog__body") || dlg).appendChild(bar);
      }
    }
  }

  syncHomeSidebarHistoryBtn();
  setInterval(() => { syncHomeSidebarHistoryBtn(); void syncSaveToLibraryDialog(); }, 1000);

  installAudioDurationGuard();

  function fmtRatioLabel(w, h) {
    const ar = w / h;
    if (Math.abs(ar - 16/9) < 0.08) return "16:9";
    if (Math.abs(ar - 4/3) < 0.08) return "4:3";
    if (Math.abs(ar - 1) < 0.06) return "1:1";
    if (Math.abs(ar - 3/4) < 0.08) return "3:4";
    if (Math.abs(ar - 9/16) < 0.08) return "9:16";
    return ar.toFixed(2);
  }

  function decorateImageNodes() {
    // Inactive canvases stay mounted. Each Vue Flow instance has its own picture order.
    const counts = new Map();
    for (const nd of document.querySelectorAll(".vue-flow__node-remote-imageNode")) {
      const canvas = nd.closest(".vue-flow");
      if (!canvas) continue;
      const img = nd.querySelector("img");
      // Anchor to the preview card below the editable title, never to the flow node.
      const card = img?.closest(".cardContainer");
      let pill = nd.querySelector(".tf-img-pic-pill");
      if (!card || !(img.naturalWidth || img.getAttribute("src"))) {
        pill?.remove();
        continue;
      }
      const number = (counts.get(canvas) || 0) + 1;
      counts.set(canvas, number);
      if (!pill) {
        pill = document.createElement("div");
        pill.className = "tf-img-pic-pill";
      }
      if (pill.parentElement !== card) card.appendChild(pill);
      const nw = img.naturalWidth, nh = img.naturalHeight;
      const dim = nw && nh ? ` · ${nw}×${nh} (${fmtRatioLabel(nw, nh)})` : "";
      const label = `<Picture ${number}>${dim}`;
      if (pill.textContent !== label) pill.textContent = label;
      // Recalculate on load instead of retaining a previous index after removal or reordering.
      img.addEventListener("load", decorateImageNodes);
    }
  }

  decorateAudioNodes();
  decorateImageNodes();
  setInterval(() => { decorateAudioNodes(); decorateImageNodes(); }, 1500);

  function showQaToast(text, isOk) {
    try {
      let t = document.getElementById("tf-qa-toast");
      if (!t) {
        t = document.createElement("div");
        t.id = "tf-qa-toast";
        document.body.appendChild(t);
      }
      t.className = isOk ? "ok" : "";
      t.textContent = text;
      if (isOk) setTimeout(() => { try { t.remove(); } catch {} }, 3200);
    } catch {}
  }

  let cancelAdjustment;
  function openLegacyAdjustment() {
    const url = new URL(location.href);
    const path = url.searchParams.get("tf_open_canvas")?.trim();
    const project = url.searchParams.get("tf_open_project")?.trim();
    if (url.searchParams.has("tf_open_canvas") || url.searchParams.has("tf_open_project")) {
      url.searchParams.delete("tf_open_canvas");
      url.searchParams.delete("tf_open_project");
      history.replaceState(history.state, "", url);
    }
    try {
      sessionStorage.removeItem("tf_open_canvas_pending");
      sessionStorage.removeItem("tf_open_project_pending");
    } catch {}
    if (path) openAdjustment(path, project);
  }

  function openAdjustment(targetPath, projectDir) {
    cancelAdjustment?.();
    if (!targetPath) return;
    if (!projectDir) projectDir = "@@PROJECT@@";
    const parts = targetPath.split("/").filter(Boolean);
    const fileName = parts[parts.length - 1] || targetPath;
    const folderPath = parts.length > 1 ? parts.slice(0, -1).join("/") : "";
    const fileStem = fileName.replace(/\.json$/i, "");
    showQaToast(`⏳ 正在打开画布：${fileStem}…`, false);

    let lastProjClick = 0;
    let lastTriggerClick = 0;
    let lastFolderClick = 0;
    let lastExactClick = 0;
    let openAttempts = 0;
    let slowNoticed = false;
    const startedAt = Date.now();
    const norm = (s) => String(s || "").replace(/\s+/g, " ").trim();
    const inHud = (el) => !!el?.closest?.("#tf-chud-root, #tf-hist-page-bg, #tf-hist-page-panel, #tf-sidebar-history-btn");

    let searchInput, previousSearch, searchAt = 0;
    const restoreSearch = () => {
      if (searchInput?.isConnected && searchInput.value === folderPath) setVueInputValue(searchInput, previousSearch);
      searchInput = null;
    };

    // The real click handler lives on <button class="projectEntry">, NOT on the .projectCard wrapper.

    const matchesProject = (dir) => dir === projectDir || dir.endsWith("/" + projectDir);
    const findProjectButton = () => Array.from(document.querySelectorAll("button.projectEntry"))
      .find(el => !el.disabled && !inHud(el) && matchesProject(el.title));

    // 点击 .canvasEntry（会冒泡到 el-tree 的 .el-tree-node__content 触发 nodeClick），只点一次避免文件夹被二次展开又收起
    const clickTreeEntry = (entryEl) => {
      try { entryEl.click?.(); } catch {}
    };

    // ToonFlow keeps every opened canvas alive in DOM (canvasHost instances).
    // The old instance is marked .backgroundCanvas and stays first in the DOM, so
    // document.querySelector("button.canvasTrigger") would return a stale hidden trigger.
    const isVisibleEl = (el) => {
      try {
        if (!el?.isConnected) return false;
        const r = el.getBoundingClientRect?.();
        if (!r || r.width <= 0 || r.height <= 0) return false;
        let n = el;
        for (let i = 0; n && n.nodeType === 1 && i < 40; i++, n = n.parentElement) {
          const cs = getComputedStyle(n);
          if (!cs || cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") return false;
        }
        return true;
      } catch { return false; }
    };
    const findActiveTrigger = () => {
      const all = Array.from(document.querySelectorAll?.("button.canvasTrigger") || []);
      const candidates = all.filter((el) => !el.closest?.(".backgroundCanvas") && !inHud(el));
      if (!candidates.length) return null;
      return candidates.find(isVisibleEl) || candidates[0];
    };
    // Canvas picker popovers are teleported to <body>; only entries of the currently open popover are visible.
    const visibleEntries = () => (Array.from(document.querySelectorAll?.(".canvasEntry") || [])).filter((el) => !inHud(el) && isVisibleEl(el));
    const isPickerOpen = () => (Array.from(document.querySelectorAll?.(".canvasPicker") || [])).some((el) => !inHud(el) && isVisibleEl(el));

    const timer = setInterval(() => {
      const now = Date.now();
      // Cold-loading the workspace + switching canvases over a slow link can take 1-2 minutes; keep waiting.
      if (now - startedAt > 240000) {
        cancelAdjustment();
        console.warn("[hud-auto-open] timeout, giving up:", targetPath, "attempts=" + openAttempts);
        showQaToast(`⚠️ 请在左上角「切换画布」手动打开：${targetPath}`, false);
        return;
      }
      if (now - startedAt > 40000 && !slowNoticed) {
        slowNoticed = true;
        showQaToast(`⏳ 画布编辑器加载较慢，继续等待「${fileStem}」…`, false);
      }
      const trigger = findActiveTrigger();
      if (!trigger) {
        // Still on home screen -> close embedded HUD overlay & use direct CineWeave opener (fallback to projectEntry click)
        if (now - lastProjClick > 2500) {
          lastProjClick = now;
          try {
            const bg = document.getElementById("tf-hist-page-bg");
            if (bg) bg.style.display = "none";
          } catch {}
          if (typeof window.__CINEWEAVE_OPEN_PROJECT__ === "function") {
            try { void window.__CINEWEAVE_OPEN_PROJECT__(projectDir); } catch {}
          } else {
            const btn = findProjectButton();
            if (btn) { try { btn.click(); } catch {} }
          }
        }
        return;
      }
      const directory = trigger.closest(".menuContent")?.querySelector(".workspaceNameInput[title], .workspaceNameInput [title]")?.title;
      if (directory && !matchesProject(directory)) {
        cancelAdjustment();
        showQaToast(`请切换到「${projectDir}」打开 ${targetPath}`, false);
        return;
      }
      const trigTxt = norm(trigger.textContent);
      if (openAttempts && !trigger.disabled && (trigTxt === norm(fileStem) || trigTxt === norm(fileName))) {
        cancelAdjustment();

        console.info("[hud-auto-open] opened canvas:", fileStem, `in ${((now - startedAt) / 1000).toFixed(1)}s`);
        showQaToast(`✅ 已打开画布「${fileStem}」，可立即编辑`, true);
        return;
      }
      if (trigger.disabled) return; // workspace / canvas switch still busy
      const entries = visibleEntries();
      // Native search refreshes the cached directory tree in an already-open workspace.
      if (!searchAt && ["历史页画布","编排画布","模板画布"].includes(folderPath) && !openAttempts) {
        const input = [...document.querySelectorAll(".canvasPicker .pickerToolbar input")].find(isVisibleEl);
        if (input) {
          searchInput = input;
          previousSearch = input.value;
          searchAt = now;
          setVueInputValue(input, folderPath);
        }
      }
      if (!entries.length) {
        // Canvas dropdown is closed -> open it (rate-limited; never toggle while it is already open/opening)
        if (!isPickerOpen() && now - lastTriggerClick > 2500) {
          lastTriggerClick = now;
          try { trigger.click(); } catch {}
        }
        return;
      }
      // 1. Exact target canvas entry visible -> click it, then wait for the active trigger label to change
      const exact = entries.find((el) => (el.getAttribute?.("title") || "") === targetPath);
      if (exact) {
        if (now - lastExactClick > 2500) {
          lastExactClick = now;
          openAttempts++;
          clickTreeEntry(exact);
          restoreSearch();
        }
        return;
      }
      // 2. Expand the parent folder (rate-limited; clicking twice would collapse it again)
      if (folderPath && now - lastFolderClick > 2500) {
        const folderEl = entries.find((el) => (el.getAttribute?.("title") || "") === folderPath);
        if (folderEl && folderEl.closest(".el-tree-node")?.getAttribute("aria-expanded") !== "true") {
          lastFolderClick = now;
          clickTreeEntry(folderEl);
        }
      }
    }, 350);
    cancelAdjustment = () => {
      clearInterval(timer);
      restoreSearch();
    };
  }

  // Route Ctrl + left drag through Vue Flow's native middle-button pan.
  window.addEventListener("pointerdown", (down) => {
    if (down.pointerType !== "mouse" || down.button !== 0 || !down.ctrlKey ||
        down.altKey || down.shiftKey || down.metaKey || !(down.target instanceof Element)) return;
    const flow = down.target.closest(".canvasRuntime:not(.backgroundCanvas) .vue-flow");
    const pane = flow?.querySelector(".vue-flow__pane");
    if (!pane || !pane.contains(down.target) ||
        down.target.closest("input, textarea, select, button, a, [contenteditable=true], [role=textbox], .vue-flow__handle, .vue-flow__resize-control, .vue-flow__panel, video, audio")) return;

    const controller = new AbortController();
    const opts = { capture: true, signal: controller.signal };
    let moving = false;
    const startX = down.clientX, startY = down.clientY;
    function stop() {
      controller.abort();
      if (!moving) return;
      flow.classList.remove("tf-ctrl-panning");
      window.dispatchEvent(new MouseEvent("mouseup", { view: window, button: 1, bubbles: true }));
    }
    // Keep the browser click for Ctrl selection, but don't start node dragging.
    window.addEventListener("mousedown", (e) => {
      if (e.button === 0) e.stopImmediatePropagation();
    }, { ...opts, once: true });
    window.addEventListener("pointermove", (e) => {
      if (e.pointerId !== down.pointerId) return;
      if (!(e.buttons & 1) || !flow.isConnected) return stop();
      if (moving || Math.hypot(e.clientX - startX, e.clientY - startY) <= 4) return;
      moving = true;
      flow.classList.add("tf-ctrl-panning");
      pane.dispatchEvent(new MouseEvent("mousedown", {
        bubbles: true, cancelable: true, view: window, button: 1, buttons: 4,
        clientX: startX, clientY: startY
      }));
    }, opts);
    window.addEventListener("pointerup", (e) => {
      if (e.pointerId !== down.pointerId) return;
      controller.abort();
      flow.classList.remove("tf-ctrl-panning");
      // Native mouseup ends the pan. Suppress the click generated after a drag.
      if (moving) {
        const block = (click) => { click.preventDefault(); click.stopImmediatePropagation(); };
        window.addEventListener("click", block, true);
        setTimeout(() => window.removeEventListener("click", block, true), 0);
      }
    }, opts);
    window.addEventListener("pointercancel", stop, opts);
    window.addEventListener("blur", stop, { once: true, signal: controller.signal });
  }, true);


  function installArranger() {
    const project="@@PROJECT@@", directory="/app/data/workspaces/"+project;
    const url="/api/workspaces/files/", query="?"+new URLSearchParams({directory,path:"assets/arrangement-v1.json"});
    const headers={"x-toonflow-workspace":"1","Content-Type":"application/octet-stream"};
    const localKey="arrange-1-"+project, mime="application/toonflow-asset";
    const id=()=>crypto.randomUUID(), make=(name)=>({id:id(),name,items:[]});
    let lists=[make("默认队列")], q=lists[0], active="", loaded=false, busy=false, saving=Promise.resolve(), rev=0;
    const host=document.createElement("div");host.id="tf-arranger";document.body.append(host);
    const ui=host.attachShadow({mode:"open"});
    ui.innerHTML=`<style>
    :host{font:13px/1.45 "Microsoft YaHei",sans-serif;color:#e7edf7;--line:#344154;--accent:#66ddcb}
    *{box-sizing:border-box} [hidden]{display:none!important}
    button,select,input{font:inherit;color:inherit;border:1px solid var(--line);background:#202d40;border-radius:8px;padding:6px 10px;outline-color:var(--accent)}
    button,select{cursor:pointer}button:hover,select:hover{background:#314459}button:disabled{opacity:.45;cursor:default}
    #tab,section{position:fixed;z-index:2147482500;box-shadow:0 8px 36px #02061755}
    #tab{bottom:76px;right:22px;border-radius:22px;background:#102b34;border-color:#368879;padding:10px 15px;color:#aff8ed;font-weight:600}
    section{bottom:10px;left:12px;right:12px;border:1px solid #3b4e64;border-radius:17px;background:#101925;overflow:hidden}
    header,footer,.row,.actions{display:flex;align-items:center;gap:8px}
    header,footer{padding:10px 16px;flex-wrap:wrap}header{border-bottom:1px solid var(--line)}footer{border-top:1px solid var(--line);color:#93a8bc;font-size:12px}
    strong{font-size:16px;margin-right:8px}small{color:#96a8be;font-size:12px}
    .grow{flex:1;min-width:0}.good,b{color:var(--accent)}.warn{color:#ffca86}
    main{display:flex;align-items:stretch;overflow:auto;gap:12px;padding:13px 16px;scrollbar-color:#425777 transparent}
    article,#add{flex:0 0 282px;display:flex;flex-direction:column;gap:9px;border-radius:12px;padding:11px;background:#182434;border:1px solid var(--line)}
    article.current{border-color:#49b8ab}article button{font-size:12px;padding:4px 8px}
    .row{font-size:12px}.row select{padding:3px 6px;max-width:128px}.grip{cursor:grab;letter-spacing:1px;padding:4px;color:#adbed3}
    #add,.slot{border:1px dashed #496078;color:#afc0d2;background:#111d2c;align-items:center;justify-content:center}
    #add{flex-basis:195px;min-height:232px;white-space:normal}#add:hover,.over{background:#133a40!important;border-color:#55e4c6!important}
    .slot{position:relative;display:flex;overflow:hidden;flex-direction:column;border-radius:8px;gap:4px;min-width:0;flex:1}
    .slot img{width:100%;height:100%;object-fit:contain;cursor:zoom-in}.slot span{position:absolute;bottom:0;left:0;width:100%;padding:3px 7px;background:#09121cdc;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:11px}
    .slot button{position:absolute;right:4px;top:4px;background:#0b1429ca;padding:1px 6px}
    .media{display:flex;gap:6px;height:108px}.audio{flex:none;height:53px}.audio audio{width:calc(100% - 34px);align-self:flex-start;margin-left:4px;height:29px;margin-bottom:17px}
    .actions input{width:100%;font-size:12px;padding:5px}.primary{background:#78e1cf;border-color:transparent;color:#0d302f;font-weight:600}.primary:hover{background:#abf6e9}
    dialog{background:#111c2a;border:1px solid #48637f;border-radius:14px;color:white;max-width:90vw}dialog img{max-height:75vh;max-width:80vw}dialog::backdrop{background:#020713ba}
    #lists{max-width:170px}#msg{overflow-wrap:anywhere} @media(max-height:850px){header,footer{padding:5px 12px}main{padding:7px 12px}article,#add{padding:7px;gap:5px;min-height:0}.media{height:76px}#add{min-height:190px}}
    @media(max-height:650px){section{max-height:75vh;overflow:auto}.media{height:75px}}
    .clip .still{display:block;object-fit:contain;cursor:zoom-in}.clip{cursor:grab}.clip.pending{border-style:dashed;border-color:#64768a}
    .clip.pending.chosen{border-color:var(--accent);background:#163637}
    .clip .dropVideo{height:148px;background:#101d2b;border:1px dashed #51677b;color:#b4c8da;font-size:14px}
    .dropVideo small{display:block;margin-top:8px}.pending input{min-width:0;padding:3px 7px;font-size:12px}
    @media(max-height:850px){.clip .dropVideo{height:115px}}.clip :is(video,.still){width:100%;height:148px;background:#050a10;border-radius:8px}
    .clipName{white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
    .modes{display:flex;gap:3px;background:#0b1320;padding:3px;border-radius:10px}.modes button{border:none;background:none;color:#91a5bd;font-weight:bold}
    .modes button.on{background:#244345;color:var(--accent)}
    #renameList{max-height:40vh;overflow:auto;margin:16px 0;line-height:2;overflow-wrap:anywhere}
    #filmNames{width:560px;padding:22px}#filmNames label{display:block;color:#ffd799;margin-bottom:18px}
    @media(max-height:850px){.clip :is(video,.still){height:115px}}
    section{display:flex;flex-direction:column;max-height:calc(100dvh - 26px)}
    section.resized main{flex:1;min-height:0}
    section.resized article{min-height:212px}
    section.resized .media,section.resized .clip :is(video,.still),section.resized .clip .dropVideo{flex:1;min-height:60px;height:0}
    section.resized .clip{flex-basis:clamp(260px,calc((var(--tray-h) - 205px)*1.55),540px)}
    #resize{flex:none;height:14px;cursor:ns-resize;touch-action:none;display:grid;place-items:center;user-select:none}
    #resize:before{content:"";width:66px;height:4px;border-radius:3px;background:#54657a}
    #resize:hover:before,#resize:focus:before,#resize:active:before{background:var(--accent)}
    article.multi{flex-basis:min(520px,85vw)}
    .multi .media{overflow-x:auto;scrollbar-width:thin;overscroll-behavior:contain}
    .multi .media .slot{flex:0 0 116px}
    .multi .media .slot span{font-size:11px;color:#c6fff5}
    .multi .media .slot:has(img){cursor:grab}
    </style>
    <button id="tab" hidden>▤　编排台</button>
    <section hidden><div id="resize" role="separator" tabindex="0" aria-label="调整编排台高度" aria-orientation="horizontal" title="上下拖动调节高度 · 双击恢复默认"></div>
    <header><div class="modes"><button data-act="materials">素材</button><button data-act="films">成片</button></div><select id="lists" title="切换队列"></select><button data-act="new">＋ 队列</button><button data-act="rename">改名</button>
    <small id="summary" class="grow"></small><button data-act="library">素材库</button><select id="default" title="新组模板"><option>单人说话</option><option>首尾帧运镜台</option><option>多图参考</option></select><button data-act="add" class="primary">＋ 新增组</button><button hidden id="reserve" data-act="reserve">＋ 占位</button><button hidden id="filmRename" data-act="names">批量重命名</button><button hidden id="filmZip" data-act="zip" class="primary">下载 ZIP</button><button data-act="hide" title="收起">⌄</button></header>
    <main></main><footer><button hidden id="cancelZip" data-act="cancelZip">取消打包</button><span id="msg" class="grow"></span><span>${project}</span><span id="saved"></span></footer></section>
    <dialog><img><br><button data-act="close">关闭预览</button></dialog>
    <dialog id="filmNames"><strong>按成片顺序重命名</strong><div id="renameList"></div>
    <label><input type="checkbox" id="originals"> 同步重命名素材库原文件</label>
    <div class="row"><small class="grow">默认仅更改队列和 ZIP 内的名称</small><button data-act="back">取消</button><button data-act="applyNames" class="primary">确认命名</button></div></dialog>`;
    const $=s=>ui.querySelector(s), tab=$("#tab"),panel=$("section"),rail=$("main");
    const grip=$("#resize"),heightKey="tf-arranger-height";
    let start,preferred=Number(localStorage.getItem(heightKey))||0;
    function sizeTray(value,remember=false){
      const h=Math.min(Math.max(225,value),Math.floor(innerHeight*.78));
      panel.classList.toggle("resized",!!value);
      panel.style.height=value?h+"px":"";
      panel.style.setProperty("--tray-h",h+"px");
      if(remember){
        preferred=value?h:0;
        localStorage.setItem(heightKey,String(preferred));
      }
    }
    sizeTray(preferred);
    window.addEventListener("resize",()=>sizeTray(preferred));
    grip.onpointerdown=e=>{
      if(e.button!==0)return;
      e.preventDefault();grip.setPointerCapture(e.pointerId);
      start={y:e.clientY,h:panel.offsetHeight};
    };
    grip.onpointermove=e=>{
      if(start&&grip.hasPointerCapture(e.pointerId))sizeTray(start.h+start.y-e.clientY);
    };
    grip.onlostpointercapture=()=>{
      if(start&&panel.offsetHeight!==start.h)sizeTray(panel.offsetHeight,true);
      start=null;
    };
    grip.ondblclick=()=>sizeTray(0,true);
    grip.onkeydown=e=>{
      if(["ArrowDown","ArrowUp","Home"].includes(e.key)){
        e.preventDefault();sizeTray(e.key==="Home"?0:panel.offsetHeight+(e.key==="ArrowUp"?24:-24),true);
      }
    };
    const note=t=>$("#msg").textContent=t;
    const src=p=>"/api/assets/read?path="+encodeURIComponent(p);
    const name=p=>p?.split("/").pop()||"";
    const kind=p=>/\.(png|jpe?g|webp|gif)$/i.test(p)?"image":/\.(mp3|wav|ogg|flac|aac|m4a)$/i.test(p)?"audio":"";
    const refKeys=["image","end","ref3","ref4","ref5","ref6","ref7","ref8","ref9"];
    const pictures=g=>refKeys.map(k=>g[k]).filter(Boolean);
    function movePicture(g,i,j){
      const arr=pictures(g);
      if(i<0||i>=arr.length)return;
      arr.splice(j,0,arr.splice(i,1)[0]);
      setPics(g,arr);
    }
    function setPics(g,arr){refKeys.forEach((k,i)=>{if(arr[i])g[k]=arr[i];else delete g[k]})}
    const complete=g=>g.mode===2?pictures(g).length>=2:!!(g.image&&(!g.mode||g.end));
    let film=false,zipTask,transfer;
    const historyType="application/x-tf-history";
    function clipSrc(v){
      if(!v.historyRel)return src(v.path);
      const parts=v.historyRel.split("/");
      if(parts.some(p=>!p||p==="."||p===".."))throw Error("历史视频路径无效");
      return "/hud_media/"+parts.map(encodeURIComponent).join("/");
    }
    function dropHistory(hid,target){
      const x=histData.items.find(x=>x.id===hid);
      if(!x||!isClip(x.filename))return note("历史视频不可用，请刷新历史记录");
      const lib=x.sourceKind==="lib";
      const path=lib?"成片库/"+(x.savedRel||x.rel):x.filename;
      const slot=clips().find(v=>v.id===target&&!v.path);
      const v=slot||{id:id()};
      v.path=path;
      if(!lib)v.historyRel=x.rel;
      v.base=(lib?name(path):x.shortName||x.filename).replace(/\.[^.]+$/,"");
      if(!slot)clips().push(v);
      pendingId="";film=true;localStorage.setItem(localKey+"-film","1");changed();
      rail.children[clips().indexOf(v)]?.scrollIntoView({block:"nearest",inline:"nearest"});
      note((slot?"已补位":"已加入成片")+" · "+v.base);
    }
    const isClip=p=>/\.(mp4|webm|mov|m4v|mkv|avi|mpeg|mpg|ts|wmv|flv)$/i.test(p||"");
    const filmAsset=p=>isClip(p)||kind(p)==="image";
    const toFilm=p=>isClip(p)||(film&&kind(p)==="image");
    const clips=()=>q.clips??=[];
    const serial=i=>String(i+1).padStart(Math.max(3,String(clips().length).length),"0");
    const safe=s=>s.replace(/[\\/:*?"<>|\x00-\x1f]/g,"_").replace(/[. ]+$/,"").slice(0,64);
    const numbered=(v,i)=>serial(i)+"_"+safe(v.base||name(v.path).replace(/\.[^.]+$/,""))+v.path.slice(v.path.lastIndexOf("."));
    let pendingId="";
    function reserve(after){
      const arr=clips(), v={id:id(),path:"",shot:""};
      arr.splice(after,0,v);pendingId=v.id;changed();
      const el=rail.children[after];el.scrollIntoView({block:"nearest",inline:"nearest"});
      el.querySelector("input").focus({preventScroll:true});
      note("已预留 "+serial(after)+" · 拖入图片或视频，或在素材库点击「＋ 成片」填入选中的空位");
    }
    function fillClip(v,p){
      v.path=p;v.base=name(p).replace(/\.[^.]+$/,"");
      if(pendingId===v.id)pendingId="";
      changed();note("已填入 "+serial(clips().indexOf(v))+" · "+name(p));
    }
    const filmHint="从素材库拖入图片或视频，也可拖入历史视频 · 拖动卡片排序 · ZIP 按当前顺序自动编号";
    const filmDialog=$("#filmNames");
    function renderClips(){
      const arr=clips();
      const ready=arr.filter(v=>v.path).length;
      const pictures=arr.filter(v=>kind(v.path)==="image").length;
      $("#summary").textContent=(ready-pictures)+" 段视频 · "+pictures+" 张图片 · "+(arr.length-ready)+" 个占位";
      $("#filmZip").disabled=$("#filmRename").disabled=!ready||busy;
      const left=rail.scrollLeft;
      rail.innerHTML=arr.map((v,i)=>`<article class="clip ${v.path?"":"pending"} ${pendingId===v.id?"chosen":""}" data-id="${esc(v.id)}" draggable="true">
        <div class="row"><b class="grip grow">⠿　${serial(i)}</b><small>${v.path?esc(v.path.split(".").pop().toUpperCase()):"待补片"}</small>
        <button data-act="insert" title="在此后插入占位">＋</button>
        <button data-act="prev" title="前移" ${i?"":"disabled"}>←</button><button data-act="next" title="后移" ${i===arr.length-1?"disabled":""}>→</button>
        <button data-act="unclip" title="仅移出队列">×</button></div>
        ${!v.path?`<button class="dropVideo" data-act="choose">＋　拖入图片或视频补位<small>${pendingId===v.id?"已选中 · 点击取消":"点击选中，再用「＋ 成片」填入"}</small></button>
        <input maxlength="64" placeholder="镜头名或备注（可选）" value="${esc(v.shot)}">
        <small>保留编号 · 下载时跳过</small>`:`
        ${kind(v.path)==="image"
          ?`<img class="still" draggable="false" loading="lazy" title="点击查看原图" alt="${esc(name(v.path))}" src="${esc(clipSrc(v))}">`
          :`<video src="${esc(clipSrc(v))}" playsinline controls preload="none"></video>`}
        <div class="clipName" title="${esc(v.path)}">${esc(q.numbered?numbered(v,i):v.shot||(v.historyRel?v.base:name(v.path)))}</div>
        <small class="clipName" title="${esc(v.path)}">${esc(v.historyRel?"历史生成 · "+(v.shot||name(v.path)):v.shot?(q.numbered?v.shot:name(v.path)):(v.path.includes("/")?v.path.slice(0,v.path.lastIndexOf("/")):"素材库"))}</small>`}
      </article>`).join("")+`<div id="add">＋　拖入图片或视频<small>静态镜头保留原图</small></div>`;
      rail.scrollLeft=left;
      const observer=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){e.target.preload="metadata";observer.unobserve(e.target)}},{root:rail});
      rail.querySelectorAll("video").forEach(v=>observer.observe(v));
      rail._observer=observer;
    }
    function switchFilm(on){
      localStorage.setItem(localKey+"-film",on?"1":"0");
      film=on;render();note(on?filmHint:"从素材库拖入图片和音频 · 拖动序号排序");
    }
    function addClip(p){
      pendingId="";
      const arr=clips();arr.push({id:id(),path:p,base:name(p).replace(/\.[^.]+$/,"")});
      film=true;localStorage.setItem(localKey+"-film","1");changed();rail.scrollLeft=rail.scrollWidth;note("已加入成片队列 · "+name(p));
    }
    function reorder(from,to){
      const arr=clips();
      if(from<0||to<0||from>=arr.length||to>=arr.length||from===to)return;
      arr.splice(to,0,arr.splice(from,1)[0]);changed();
      rail.children[to]?.scrollIntoView({block:"nearest",inline:"nearest"});
      note("已调整顺序，下载时按新顺序编号");
    }
    function previewNames(){
      $("#renameList").innerHTML=clips().map((v,i)=>!v.path?`<div><small>${serial(i)} · ${esc(v.shot||"占位")}（跳过）</small></div>`:`<div>${esc(name(v.path))}　→　<b>${esc(numbered(v,i))}</b></div>`).join("");
      $("#originals").checked=false;
      $("#originals").disabled=!clips().some(v=>v.path&&!v.historyRel);
      $("#originals").parentElement.lastChild.textContent=clips().some(v=>v.historyRel)?" 仅同步素材库文件，历史源文件保持不变":" 同步重命名素材库原文件";filmDialog.showModal();
    }
    async function moveFile(path,target){
      const r=await fetch("/api/assets/rename",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({path,target})});
      if(!r.ok)throw Error("无法改名，请检查权限和重名文件");
    }
    function lock(on){
      busy=on;rail.inert=on;$("header").inert=on;
      $("#cancelZip").hidden=!(on&&transfer);
    }
    async function renameClips(){
      filmDialog.close();
      if(!$("#originals").checked){q.numbered=true;changed();note("已按顺序命名，素材库原文件未改动");return}
      const jobs=clips().map((v,i)=>v.path&&!v.historyRel&&({from:v.path,to:v.path.slice(0,v.path.lastIndexOf("/")+1)+numbered(v,i)})).filter(Boolean);
      if(new Set(jobs.map(j=>j.from)).size!==jobs.length)return note("同一素材被重复使用，请仅修改队列名称或移除重复项");
      if(!confirm("确认修改素材库中的原文件名？其他地方保存的旧路径可能失效。"))return;
      const done=[];
      lock(true);
      try{
        const listing=await fetch("/api/assets/list",{cache:"no-store"}).then(r=>r.json());
        const paths=new Set();
        function walk(entries){for(const e of entries){paths.add(e.path);if(e.children)walk(e.children)}}
        walk(listing.data.entries);
        for(const j of jobs){
          if(!paths.has(j.from))throw Error("找不到 "+name(j.from)+"，请重新添加");
          if(j.from!==j.to&&paths.has(j.to))throw Error("目标重名，未改动文件 · "+name(j.to));
        }
        for(const j of jobs)if(j.from!==j.to){
          note("正在改名 · "+name(j.from));await moveFile(j.from,j.to);done.push(j);
        }
        q.numbered=true;note("素材库已改名，请重新进入素材库刷新文件列表");
      }catch(err){
        for(const j of [...done].reverse()){
          try{await moveFile(j.to,j.from);done.splice(done.indexOf(j),1)}catch{}
        }
        note(err.message+(done.length?" · 部分改名未能回退，请核对素材库":""));
      }finally{
        for(const l of lists)for(const v of l.clips||[]){
          const j=done.find(j=>j.from===v.path);if(j&&!v.historyRel)v.path=j.to;
        }
        lock(false);changed();
      }
    }
    function zipLib(){
      return zipTask??=new Promise((ok,fail)=>{
        const script=document.createElement("script");script.src="/tf-zip-2.29.0.js";
        script.onload=()=>ok(window.zip);
        script.onerror=()=>{zipTask=null;fail(Error("打包组件加载失败"))};
        document.head.append(script);
      });
    }
    async function exportClips(){
      const files=clips().map((v,i)=>v.path&&({url:clipSrc(v),file:numbered(v,i)})).filter(Boolean);
      if(!files.length)return;
      const filename="成片_"+safe(q.name)+"_"+files.length+"个镜头.zip";
      transfer=new AbortController();lock(true);
      const signal=transfer.signal;
      let stream;
      try{
        const handle=window.showSaveFilePicker?await window.showSaveFilePicker({suggestedName:filename,types:[{description:"ZIP 压缩包",accept:{"application/zip":[".zip"]}}]}):null;
        const zip=await zipLib();
        if(handle)stream=await handle.createWritable();
        const writer=new zip.ZipWriter(stream||new zip.BlobWriter("application/zip"),{level:0,useWebWorkers:false,preventClose:!!stream});
        for(const [i,v] of files.entries()){
          note("打包 "+(i+1)+" / "+files.length+" · "+v.file);
          const res=await fetch(v.url,{signal,cache:"no-store"});
          if(!res.ok||!res.body)throw Error("无法读取 "+name(v.path)+"，请重新添加素材");
          const total=Number(res.headers.get("content-length"));
          let read=0;
          const body=res.body.pipeThrough(new TransformStream({transform(chunk,ctrl){
            read+=chunk.byteLength;ctrl.enqueue(chunk);
            note("打包 "+(i+1)+" / "+files.length+" · "+(total?Math.floor(100*read/total)+"%":(read/1048576).toFixed(1)+" MB")+" · "+v.file);
          }}));
          await writer.add(v.file,body,{signal});
          if(!read||total&&read!==total)throw Error("素材不完整 · "+v.file);
        }
        const blob=await writer.close();signal.throwIfAborted();
        if(stream){await stream.close();stream=null}
        else{
          const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=filename;a.click();
          setTimeout(()=>URL.revokeObjectURL(a.href),60000);
        }
        note("已打包 "+files.length+" 个镜头 · "+filename);
      }catch(e){
        if(stream)await stream.abort().catch(()=>{});
        note(signal.aborted||e.name==="AbortError"?"已取消打包":"打包失败 · "+e.message);
      }finally{transfer=null;lock(false)}
    }


    function save(){
      const body=JSON.stringify({lists,current:q.id}),v=++rev;
      $("#saved").textContent="保存中…";
      localStorage.setItem(localKey,body);
      saving=saving.then(async()=>{
        try{
          const r=await fetch(url+"write"+query,{method:"PUT",headers,body});
          if(!r.ok)throw Error();
          if(v===rev){$("#saved").textContent="已保存";localStorage.removeItem(localKey)}
        }catch{if(v===rev)$("#saved").textContent="仅存本机，待重试"}
      });
    }
    function slot(g,k,label){
      const p=g[k],isAudio=k==="audio";
      return `<div class="slot ${isAudio?"audio":""}" data-slot="${k}" title="${esc(p||label)}" draggable="${!!p}">${p?
        (isAudio?`<audio controls preload="metadata" src="${src(p)}"></audio>`:`<img loading="lazy" draggable="false" src="${src(p)}">`)+
        `<span>${label} · ${esc(name(p))}</span><button data-act="clear" title="移出此素材">×</button>`:`＋ 拖入${label}`}</div>`;
    }
    function render(){
      if(loaded)decorate();
      tab.textContent="▤　编排台　"+(q.items.length+clips().length);
      rail._observer?.disconnect();
      rail.querySelectorAll("video,audio").forEach(x=>x.pause());
      if(panel.hidden)return;
      $("#lists").innerHTML=lists.map(x=>`<option value="${esc(x.id)}" ${x===q?"selected":""}>${esc(x.name)}</option>`).join("");
      $('[data-act=materials]').classList.toggle("on",!film);
      $('[data-act=films]').classList.toggle("on",film);
      $('[data-act=films]').textContent="成片 "+clips().length;
      $("#default").hidden=$("header [data-act=add]").hidden=film;
      $("#reserve").hidden=$("#filmZip").hidden=$("#filmRename").hidden=!film;
      if(film)return renderClips();
      $("#summary").textContent=q.items.filter(complete).length+" / "+q.items.length+" 组可创建";
      const x=rail.scrollLeft;
      rail.innerHTML=q.items.map((g,i)=>`<article data-id="${esc(g.id)}" class="${active===g.id?"current":""} ${g.mode===2?"multi":""}">
      <div class="row"><b class="grip" draggable="true" title="拖动排序">⠿ ${String(i+1).padStart(2,"0")}</b>
      <select data-mode><option>单人说话</option><option ${g.mode===1?"selected":""}>首尾帧</option><option ${g.mode===2?"selected":""}>多图参考</option></select>
      <span class="grow ${complete(g)?"good":"warn"}">${g.mode===2?pictures(g).length+"/9 图":complete(g)?"可创建":"待补图"}</span><button data-act="copy" title="复制组">⧉</button><button data-act="remove" title="移除组">×</button></div>
      <div class="media">${g.mode===2?refKeys.slice(0,Math.max(2,pictures(g).length+1)).map((k,i)=>slot(g,k,"图 "+(i+1))).join(""):slot(g,"image",g.mode?"首帧":"图 1 · 主画面")}${g.mode===1?slot(g,"end","尾帧"):!g.mode?slot(g,"face","高清正脸（可选）"):""}</div>
      ${g.mode===1?`<button style="height:53px" data-act="swap">⇄　交换首尾帧</button>`:slot(g,"audio","音频（可选）")}
      <div class="actions"><input class="grow" maxlength="42" placeholder="备注 / 画布名" value="${esc(g.title)}">
      ${g.path?`<button data-act="open" title="${esc(g.path)}">打开</button>`:""}
      <button class="primary" data-act="create" ${!complete(g)||busy?"disabled":""}>${g.path?"再建":"创建画布"}</button></div></article>`).join("")+
      `<button id="add" data-act="add">＋　拖到这里新建一组<small>或点击添加空白组</small></button>`;
      rail.scrollLeft=x;
    }
    function show(on=true){
      if(!on)rail.querySelectorAll("audio,video").forEach(a=>a.pause());
      panel.hidden=!on;tab.hidden=on;document.documentElement.classList.toggle("tf-tray-open",on);render();
    }
    new ResizeObserver(()=>document.documentElement.style.setProperty("--tf-tray",panel.hidden?"0px":(panel.offsetHeight+16)+"px")).observe(panel);

    function changed(){render();save()}
    function add(g={mode:$("#default").selectedIndex}){
      g.id=id();active=g.id;q.items.push(g);return g;
    }
    function place(p,g,k){
      if(toFilm(p))return addClip(p);
      if(film&&kind(p))switchFilm(false);
      const type=kind(p);

      if(!type)return note("支持 JPG、PNG、WebP、GIF 和常用音频文件");
      if(!g)g=add({mode:type==="audio"&&$("#default").selectedIndex===1?0:$("#default").selectedIndex});
      if(g.mode===2&&type==="image"){
        const arr=pictures(g),i=refKeys.indexOf(k);
        if(i>=0&&arr[i]){
          if(arr[i]!==p&&!confirm("替换图 "+(i+1)+"？"))return;
          arr[i]=p;
        }else{
          if(arr.length>=9)return note("每组最多 9 张图片");
          arr.push(p);
        }
        setPics(g,arr);active=g.id;changed();reveal();
        const strip=rail.querySelector(".current .media");strip.scrollLeft=strip.scrollWidth;
        note("拖动调整编号 · 图片用途在画布中自行填写 · 音频可选");return;
      }
      if(type==="audio"&&g.mode===1)return note("首尾帧模板需要两张图片，请将音频拖到单人说话组");
      if(type==="audio")k="audio";
      else if(k!=="end"&&k!=="image"&&k!=="face")k=g.mode&&g.image?"end":"image";
      if(g[k]&&g[k]!==p&&!confirm("替换「"+name(g[k])+"」？"))return;
      g[k]=p;active=g.id;changed();reveal();note("已添加 "+name(p));
    }
    function reveal(){rail.querySelector(".current")?.scrollIntoView({block:"nearest",inline:"nearest"})}
    function open(path){
      show(false);closeHistoryPage();
      if(!document.querySelector(".canvasRuntime:not(.backgroundCanvas)"))document.querySelector('button.sidebarItem[aria-label="项目"]')?.click();
      openAdjustment(path,project);
    }
    async function create(g){
      if(busy||!complete(g))return;
      busy=true;const requestId="arr_"+id(),media=g.mode===2?[...pictures(g),g.audio||""]:[g.image,g.mode?g.end:(g.audio||"")];
      const audio=$("article[data-id='"+g.id+"'] audio");
      const title=g.title?.trim()||name(g.mode?media[0]:(media[1]||media[0])).replace(/\.[^.]+$/,"");
      note("正在读取素材…");
      rail.inert=true;
      try{
        if(audio&&!audio.duration){
          await new Promise(resolve=>{
            const timer=setTimeout(resolve,12000);
            const done=()=>{clearTimeout(timer);resolve()};
            audio.addEventListener("loadedmetadata",done,{once:true});
            audio.addEventListener("error",done,{once:true});
            audio.preload="metadata";
          });
        }
        const seconds=audio?.duration||0;
        if(audio&&(!Number.isFinite(seconds)||seconds<=0))throw Error("无法读取音频时长，请检查素材并重试");
        if(seconds>362/24&&!confirm("音频超过 15 秒，生成时长将使用模型上限。继续创建？"))return note("已取消创建");
        note("正在复制模板和素材…");
        const r=await fetch("/api/assets/save?path=_comfy_hud_cmd.json",{method:"PUT",headers:{"Content-Type":"application/octet-stream"},body:JSON.stringify({action:"history_arrange",requestId,mode:g.mode,face:!g.mode?g.face:undefined,title,media,seconds,ts:Date.now()})});
        if(!r.ok)throw Error("创建请求失败");
        for(let i=0;i<40;i++){
          await new Promise(r=>setTimeout(r,500));
          const result=(await fetch("/comfy_status.json?t="+Date.now(),{cache:"no-store"}).then(r=>r.json()).catch(()=>null))?.quickAdjustResults?.[requestId];
          if(!result)continue;
          if(!result.ok)throw Error(result.message);
          g.path=result.canvasPath;save();note("已创建 "+g.path);open(g.path);return;
        }
        throw Error("等待超时，请先检查编排画布目录");
      }catch(e){note(e.message)}finally{busy=false;rail.inert=false;render()}
    }
    const group=el=>q.items.find(g=>g.id===el.closest("article")?.dataset.id);
    tab.onclick=()=>show();
    ui.addEventListener("click",e=>{
      const t=e.target,a=t.closest("button")?.dataset.act,g=group(t);
      if(a==="cancelZip")return transfer?.abort();
      if(a==="back")return filmDialog.close();
      if(a==="applyNames")return renameClips();
      if(!busy&&["materials","films"].includes(a))return switchFilm(a==="films");
      if(film&&!busy){
        if(a==="reserve")return reserve(clips().length);
        if(a==="names")return previewNames();
        if(a==="zip")return exportClips();
        const i=clips().findIndex(v=>v.id===t.closest("article")?.dataset.id);
        if(i>=0){
          if(t.matches("img.still")){
            rail.querySelectorAll("video").forEach(x=>x.pause());
            $("dialog img").src=t.src;$("dialog").showModal();return;
          }
          if(a==="insert")return reserve(i+1);
          if(a==="choose"){
            pendingId=pendingId===clips()[i].id?"":clips()[i].id;render();
            note(pendingId?"点击素材库图片或视频的「＋ 成片」填入 "+serial(i):filmHint);return;
          }
          if(a==="unclip"){clips().splice(i,1);changed();note("已移出队列，素材库文件保留");return}
          if(a==="prev"||a==="next")return reorder(i,i+(a==="prev"?-1:1));
          return;
        }
      }
      if(a==="close")return $("dialog").close();
      if(a==="hide")return show(false);
      if(a==="library"){
        const b=document.querySelector('button.sidebarItem[aria-label="素材库"]')||document.querySelector('.canvasRuntime:not(.backgroundCanvas) [title="素材库"],button[title="素材库"]');
        if(b)b.click();else note("请在工作区打开素材库，或把队列中的素材直接拖入画布");return;
      }
      if(busy)return;
      if(a==="new"||a==="rename"){
        const n=prompt("队列名称",a==="new"?"":q.name)?.trim();if(!n)return;
        if(a==="new"){q=make(n);lists.push(q)}else q.name=n;active="";
      }else if(a==="add")add();
      else if(!g)return;
      else if(a==="create")return create(g);
      else if(a==="open")return open(g.path);
      else if(a==="copy")add({...g,path:""});
      else if(a==="remove"){if((g.image||g.audio||g.end||g.face)&&!confirm("仅移出编排队列，保留原素材和画布？"))return;q.items.splice(q.items.indexOf(g),1)}
      else if(a==="swap")[g.image,g.end]=[g.end,g.image];
      else if(a==="clear"){
        const key=t.closest(".slot").dataset.slot;
        delete g[key];
        if(g.mode===2)setPics(g,pictures(g));
      }
      else{
        active=g.id;rail.querySelectorAll("article").forEach(x=>x.classList.toggle("current",x.dataset.id===active));
        if(t.tagName==="IMG"){$("dialog img").src=t.src;$("dialog").showModal()}
        return;
      }
      changed();reveal()
    });
    ui.addEventListener("keydown",e=>e.stopPropagation());
    ui.addEventListener("input",e=>{if(e.target.matches(".pending input")){
        const v=clips().find(v=>v.id===e.target.closest("article").dataset.id);
        if(v){v.shot=e.target.value;save()}return
      }if(e.target.matches("article input")){group(e.target).title=e.target.value;save()}});
    ui.addEventListener("change",e=>{
      const t=e.target;
      if(t.id==="lists"){pendingId="";q=lists[t.selectedIndex];active=""}
      else if(t.hasAttribute("data-mode")){
        const g=group(t);g.mode=t.selectedIndex;active=g.id;
        if(g.mode===2){setPics(g,pictures(g));note("拖入 2–9 张图片，拖动图片调整顺序 · 可选一段音频")}
      }
      else return;
      changed();
    });
    rail.onwheel=e=>{
      const strip=e.target.closest(".multi .media");
      if(strip&&strip.scrollWidth>strip.clientWidth&&!e.ctrlKey&&Math.abs(e.deltaY)>Math.abs(e.deltaX)){
        strip.scrollLeft+=e.deltaY;e.preventDefault();return;
      }
      if(Math.abs(e.deltaY)>Math.abs(e.deltaX)&&!e.ctrlKey){rail.scrollLeft+=e.deltaY;e.preventDefault()}};
    rail.addEventListener("play",e=>rail.querySelectorAll("audio,video").forEach(x=>{if(x!==e.target)x.pause()}),true);
    rail.addEventListener("error",e=>{if(e.target.matches("video,img.still")){const small=e.target.closest("article")?.querySelector("small.clipName");if(small)small.textContent="无法预览，请检查素材或视频编码";return}const s=e.target.closest(".slot");if(s)s.querySelector("span").textContent="素材不可用 · "+s.title},true);
    ui.addEventListener("dragstart",e=>{
      if(film){
        const card=e.target.closest("article");if(!card)return;
        e.dataTransfer.setData("application/x-tf-clip",card.dataset.id);e.dataTransfer.effectAllowed="move";return;
      }
      const g=group(e.target);if(!g)return;
      const k=e.target.closest(".slot")?.dataset.slot;
      if(k&&g[k]){
        if(g.mode===2&&refKeys.includes(k))e.dataTransfer.setData("application/x-tf-picture",JSON.stringify([g.id,k]));
        e.dataTransfer.setData(mime,g[k]);e.dataTransfer.effectAllowed="copy"}
      else if(e.target.closest(".grip"))e.dataTransfer.setData("application/x-arrange",g.id);
    });
    function clearOver(){ui.querySelector(".over")?.classList.remove("over")}
    ui.addEventListener("dragover",e=>{
      if(!e.dataTransfer.types.some(t=>t===historyType||t===mime||t==="application/x-tf-clip"||t==="application/x-arrange"))return;
      e.preventDefault();e.stopPropagation();
      if(e.dataTransfer.types.includes(historyType)&&!film)switchFilm(true);
      if(!tab.hidden)show();
      clearOver();e.target.closest(".slot,article,#add")?.classList.add("over");
      if(e.clientX<55)rail.scrollLeft-=20;if(e.clientX>innerWidth-55)rail.scrollLeft+=20;
    });
    ui.addEventListener("dragleave",clearOver);
    ui.addEventListener("drop",e=>{
      e.preventDefault();e.stopPropagation();clearOver();if(busy)return;
      const hid=e.dataTransfer.getData(historyType);
      if(hid)return dropHistory(hid,e.target.closest(".pending")?.dataset.id);
      const cid=e.dataTransfer.getData("application/x-tf-clip");
      if(cid){
        const to=clips().findIndex(v=>v.id===e.target.closest("article")?.dataset.id);
        return reorder(clips().findIndex(v=>v.id===cid),to<0?clips().length-1:to);
      }
      const slotId=e.target.closest(".pending")?.dataset.id;
      if(film&&slotId){
        const v=clips().find(v=>v.id===slotId),p=e.dataTransfer.getData(mime);
        if(v&&!v.path&&filmAsset(p))return fillClip(v,p);
        return note("请从素材库拖入图片或视频");
      }
      const g=group(e.target),key=e.dataTransfer.getData("application/x-arrange");
      const ref=e.dataTransfer.getData("application/x-tf-picture");
      if(ref&&g?.mode===2){
        const [gid,from]=JSON.parse(ref);
        if(gid===g.id){
          const arr=pictures(g),i=refKeys.indexOf(from),j=refKeys.indexOf(e.target.closest(".slot")?.dataset.slot);
          if(i>=0&&i<arr.length){movePicture(g,i,j<0?arr.length:j);active=g.id;changed()}
          return;
        }
      }
      if(key){
        const i=q.items.findIndex(x=>x.id===key),j=g?q.items.indexOf(g):q.items.length;
        if(i>=0){q.items.splice(j,0,q.items.splice(i,1)[0]);active=key;changed()}
      }else place(e.dataTransfer.getData(mime),g,e.target.closest(".slot")?.dataset.slot)
    });
    const css=document.createElement("style");
    css.textContent=`.assetsPanel .assetBrowser{max-height:calc(100% - var(--tf-tray,0px))}.assetsPanel .assetGrid{padding-bottom:48px!important}.assetCard:has(.tf-add-pair){position:relative}.tf-add-pair{position:absolute;right:6px;top:6px;z-index:4;border:1px solid #5ccaba;background:#102532ec;color:#aaf6e7;border-radius:8px;font:12px/24px sans-serif;cursor:pointer;padding:0 8px}.tf-add-pair:hover{background:#17534f}`;
    document.head.append(css);
    function decorate(){
      if(!loaded)return;
      for(const c of document.querySelectorAll('.assetCard[draggable=true]')){
        const path=c.querySelector(".assetDetails")?.title;
        let b=c.querySelector(".tf-add-pair");
        if(!kind(path)&&!isClip(path)){b?.remove();continue}
        const label=toFilm(path)?"＋ 成片":"＋ 编排";
        if(b?.dataset.path===path){if(b.textContent!==label)b.textContent=label;continue}
        if(!b){b=document.createElement("button");b.className="tf-add-pair";b.textContent="＋ 编排";b.type="button";c.append(b)}
        b.dataset.path=path;b.textContent=label;
        b.onclick=e=>{
          e.stopPropagation();if(busy)return;show();
          if(toFilm(path)){
            const v=film&&clips().find(v=>v.id===pendingId&&!v.path);
            return v?fillClip(v,path):addClip(path);
          }
          if(film)switchFilm(false);
          const g=q.items.find(x=>x.id===active);
          const pair=g&&(kind(path)==="audio"?g.mode!==1&&!g.audio:g.mode===2?pictures(g).length<9:!g.image||g.mode&&!g.end);
          place(path,pair?g:null)
        }
      }
    }
    async function load(){
      try{
        const local=localStorage.getItem(localKey);
        const r=await fetch(url+"read"+query,{headers,cache:"no-store"});
        if(!r.ok&&r.status!==404&&!local)throw Error("队列读取失败 "+r.status);
        const data=local?JSON.parse(local):r.ok?await r.json():null;
        if(data?.lists?.length){lists=data.lists;q=lists.find(x=>x.id===data.current)||lists[0]}
        film=localStorage.getItem(localKey+"-film")==="1";loaded=true;show(false);note(film?filmHint:"从素材库拖入图片和音频 · 拖动序号排序 · 可将素材拖回画布");
        if(local)save();decorate();setInterval(decorate,1200);
      }catch(e){tab.hidden=false;tab.textContent="编排台 · 重试";tab.onclick=()=>{tab.onclick=()=>show();load()};console.warn(e)}
    }
    load();
  }
  installArranger();


  openLegacyAdjustment();

  render();
  tick();
  setInterval(tick, 2000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
})();
