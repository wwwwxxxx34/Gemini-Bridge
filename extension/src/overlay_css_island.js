import { orbitGradient } from "./overlay_css_base.js";
import { orbitDuration } from "./island_motion.js";

export const ISLAND_CSS = `/* ========================================================
 * 3. 输入框下方精致浮岛单行控制条 + 同款旋转流光光晕（调用 MCP 时亮起）
 * ======================================================== */
.gb-bar-shell {
  --bar-orbit-dur: ${orbitDuration(false)}ms;
  --bar-orbit-grad: ${orbitGradient(false)};
  position: relative;
  isolation: isolate;
  width: 100%;
  border-radius: 999px;
  padding: 1.5px;
}

.gb-bar-shell[data-liquid] .gb-bar {
  background: transparent !important;
  border-color: transparent !important;
  box-shadow: none !important;
  transition: none !important;
  transform: translateX(var(--gb-drift));
}
.gb-bar-shell[data-liquid] {
  filter: drop-shadow(0 3px 5px rgba(0,0,0,.16));
}
.gb-bar-shell[data-liquid]::before {
  content: "";
  position: absolute;
  inset: 0 var(--gb-bleed);
  pointer-events: none;
  background: var(--bg);
  clip-path: var(--gb-outline);
}
.gb-bar-shell[data-liquid]:has(.gb-bar[data-island="true"])::before {
  background: #090a0e;
}
.gb-root[data-theme="light"] .gb-bar-shell[data-liquid]::before {
  background: white;
}
.gb-bar-shell[data-call-mode="pending"] {
  --bar-orbit-dur: ${orbitDuration(true)}ms;
}

.gb-bar-shell[data-risk="high"] {
  --bar-orbit-grad: ${orbitGradient(true)};
}

.gb-bar-halo,
.gb-bar-ring {
  --glow-op: 1;
  position: absolute;
  pointer-events: none;
  overflow: hidden;
  border-radius: 999px;
  opacity: var(--glow-op);
}

.gb-bar-halo {
  --glow-op: 0.54;
  inset: -2px;
  filter: blur(10px);
  z-index: -2;
}

.gb-root[data-theme="light"] .gb-bar-halo {
  --glow-op: 0.36;
}

.gb-bar-ring {
  inset: 0;
  z-index: -1;
}

.gb-bar-shell[data-glow="on"] .gb-bar-halo,
.gb-bar-shell[data-glow="on"] .gb-bar-ring {
  animation: gb-bar-glow-in 340ms ease-out both;
}

.gb-bar-shell[data-glow="fading"] .gb-bar-halo,
.gb-bar-shell[data-glow="fading"] .gb-bar-ring {
  animation: gb-bar-glow-out 1100ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

/* 上方弹出卡片时，下方灵动岛/控制条光晕暂停旋转，转为柔和对称的静止光环 */
.gb-bar-shell[data-glow-paused="true"] .gb-bar-orbit {
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  aspect-ratio: auto;
  transform: none;
  animation: none;
  background: linear-gradient(
    90deg,
    rgba(62, 118, 255, 0.24) 0%,
    rgba(104, 162, 255, 0.68) 32%,
    rgba(168, 208, 255, 0.84) 50%,
    rgba(104, 162, 255, 0.68) 68%,
    rgba(62, 118, 255, 0.24) 100%
  );
}
.gb-bar-shell[data-glow-paused="true"][data-risk="high"] .gb-bar-orbit {
  background: linear-gradient(
    90deg,
    rgba(235, 92, 82, 0.24) 0%,
    rgba(244, 128, 118, 0.68) 32%,
    rgba(255, 184, 176, 0.84) 50%,
    rgba(244, 128, 118, 0.68) 68%,
    rgba(235, 92, 82, 0.24) 100%
  );
}
.gb-bar-shell[data-glow-paused="true"] .gb-bar-halo {
  --glow-op: 0.34;
}
.gb-bar-shell[data-glow-paused="true"] .gb-bar-live-dot {
  animation: none;
}
.gb-root[data-theme="light"] .gb-bar-shell[data-glow-paused="true"] .gb-bar-halo {
  --glow-op: 0.22;
}

.gb-bar-orbit {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 150%;
  min-width: 960px;
  min-height: 960px;
  aspect-ratio: 1;
  background: var(--bar-orbit-grad);
  transform: translate(-50%, -50%) rotate(0deg);
  animation: gb-orbit var(--bar-orbit-dur) linear infinite;
  will-change: transform;
}

@keyframes gb-bar-glow-in {
  from { opacity: 0; }
  to { opacity: var(--glow-op, 1); }
}

@keyframes gb-bar-glow-out {
  from { opacity: var(--glow-op, 1); }
  to { opacity: 0; }
}

@keyframes gb-bar-border-return {
  from { border-color: transparent; }
  to { border-color: var(--border-strong); }
}

@keyframes gb-bar-island-border-return {
  from { border-color: transparent; }
  to { border-color: var(--island-border, rgba(255, 255, 255, 0.26)); }
}

@keyframes gb-live-pulse {
  0% { box-shadow: 0 0 0 0 rgba(104, 162, 255, 0.65); }
  70% { box-shadow: 0 0 0 5px rgba(104, 162, 255, 0); }
  100% { box-shadow: 0 0 0 0 rgba(104, 162, 255, 0); }
}

@media (prefers-reduced-motion: reduce) {
  .gb-bar-orbit {
    animation: none;
    background: color-mix(in srgb, var(--cobalt) 44%, transparent);
  }
  .gb-bar-shell[data-risk="high"] .gb-bar-orbit {
    background: color-mix(in srgb, var(--danger) 48%, transparent);
  }
}

.gb-bar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 8px 5px 13px;
  border-radius: 999px;
  background: var(--bg);
  border: 1px solid var(--border-strong);
  box-shadow: 0 0 18px -8px rgba(75, 128, 255, 0.16), var(--shadow-bar);
  font-size: 11.5px;
  color: var(--ink-sec);
  white-space: nowrap;
  overflow: hidden;
  transition: background-color 260ms ease, border-color 720ms ease, box-shadow 780ms ease, padding 260ms ease;
}

/* 旋转光晕亮起时隐藏静态描边，让 1.5px 流动光环无缝充当机身发光边框；熄灭淡出期间柔和接回原边框 */
.gb-bar-shell[data-glow="on"] .gb-bar {
  border-color: transparent;
  box-shadow: none;
}

.gb-bar-shell[data-glow="on"] .gb-bar[data-island="true"] {
  border-color: transparent;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

.gb-bar-shell[data-glow="fading"] .gb-bar {
  animation: gb-bar-border-return 980ms ease both;
}

.gb-bar-shell[data-glow="fading"] .gb-bar[data-island="true"] {
  animation: gb-bar-island-border-return 980ms ease both;
}

.gb-bar-live-group {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 22px;
  border: 0;
  background: transparent;
  max-width: 100%;
  min-width: 0;
  flex: 0 1 auto;
  animation: gb-enter 160ms cubic-bezier(0.2, 0.85, 0.25, 1);
}

.gb-bar-live-group[data-risk="high"] {
  background: transparent;
  border: 0;
}

.gb-bar-live {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 22px;
  padding: 0 2px;
  border-radius: 0;
  background: transparent;
  border: 0;
  color: var(--ink-sec);
  font-size: 11.5px;
  font-weight: 480;
  white-space: nowrap;
  max-width: 100%;
  min-width: 0;
  flex: 0 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  animation: gb-enter 160ms cubic-bezier(0.2, 0.85, 0.25, 1);
}

.gb-bar-live-group .gb-bar-live {
  height: 100%;
  border: 0;
  border-radius: 0;
  background: transparent;
  padding: 0 2px;
  animation: none;
}

.gb-bar-live-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@keyframes gb-live-fade-out {
  from {
    opacity: 1;
    transform: translateY(0);
  }
  to {
    opacity: 0;
    transform: translateY(1px);
  }
}

.gb-bar-live[data-fading="true"] {
  animation: gb-live-fade-out 1200ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

.gb-bar-live[data-risk="high"] {
  background: transparent;
  border: 0;
  color: var(--danger);
  font-weight: 540;
}

.gb-bar-live-group[data-risk="high"] .gb-bar-live {
  background: transparent;
}

.gb-bar-live-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex: none;
  background: var(--cobalt);
  animation: gb-live-pulse 1.5s ease-out infinite;
}

.gb-bar-live[data-risk="high"] .gb-bar-live-dot {
  background: var(--danger);
}

.gb-stop-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  height: 20px;
  padding: 0 6px;
  border: 1px solid color-mix(in srgb, var(--danger) 32%, transparent);
  border-radius: 999px;
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 11px;
  font-weight: 580;
  white-space: nowrap;
  flex: none;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease, transform 0.1s ease;
}
.gb-stop-pill:hover:not(:disabled) {
  background: color-mix(in srgb, var(--danger) 24%, transparent);
}
.gb-stop-pill:active:not(:disabled) { transform: scale(0.94); }
.gb-stop-pill:disabled { opacity: 0.6; cursor: default; }
.gb-stop-sq {
  width: 6.5px;
  height: 6.5px;
  border-radius: 1.5px;
  background: currentColor;
  flex: none;
}

/* 顶部灵动岛形态（首页停泊）：同节点单结构，紧凑态与展开态通过外框宽 + 内部抽屉区双向对称过渡 */
.gb-bar[data-island="true"] {
  --island-border: rgba(255, 255, 255, 0.26);
  justify-content: flex-start;
  background: #090a0e;
  border-color: var(--island-border);
  padding: 5px 10px 5px 14px;
  gap: 0;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.36);
}

.gb-root[data-theme="light"] .gb-bar[data-island="true"] {
  --island-border: rgba(15, 23, 42, 0.24);
  background: #ffffff;
  border-color: var(--island-border);
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.1);
}

.gb-bar[data-island="true"] .gb-brand-pill {
  gap: 7px;
  margin-right: 0;
  font-size: 12px;
  line-height: 20px;
  flex: none;
}
.gb-bar[data-island="true"] .gb-brand-pill img,
.gb-bar[data-island="true"] .gb-brand-pill svg {
  width: 15px;
  height: 15px;
  flex: none;
}

/* 顶部灵动岛右侧抽屉区：展开时向外滑出显露，收回时留在 DOM 内向内滑回并淡出，绝不瞬间消失 */
.gb-bar[data-island="true"] .gb-island-extra {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
  white-space: nowrap;
  padding-left: 7px;
  opacity: 1;
  transform: translateX(0);
  visibility: visible;
  transition:
    opacity 220ms ease 45ms,
    transform 340ms cubic-bezier(0.22, 1, 0.36, 1),
    visibility 0ms linear 0ms;
}

/* 顶部灵动岛默认收拢态：左右严格对称（左 14px + 图标与名称 + 右 14px），悬停/点击/有活动时双向抽屉展开/收回 */
.gb-bar[data-island="true"][data-island-compact="true"] {
  padding: 5px 14px;
  cursor: pointer;
}
.gb-bar[data-island="true"][data-island-compact="true"]:hover {
  background: #101219;
  border-color: rgba(255, 255, 255, 0.42);
}
.gb-root[data-theme="light"] .gb-bar[data-island="true"][data-island-compact="true"]:hover {
  background: #f8fafd;
  border-color: rgba(15, 23, 42, 0.38);
}
.gb-bar[data-island="true"][data-island-compact="true"] .gb-island-extra {
  opacity: 0;
  transform: translateX(-10px);
  visibility: hidden;
  pointer-events: none;
  transition:
    opacity 210ms ease 25ms,
    transform 300ms cubic-bezier(0.32, 0.94, 0.54, 1),
    visibility 0ms linear 250ms;
}
.gb-bar-btn-text-cap {
  display: inline-block;
  max-width: 148px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gb-bar[data-island="true"] .gb-bar-btn-text-cap {
  max-width: 164px;
}

/* 返程飞回顶部灵动岛前半程：平滑淡出右侧扩展抽屉，随后自然切回居中紧凑小药丸 */
.gb-bar[data-shuttle-returning="true"] .gb-island-extra,
.gb-bar[data-shuttle-returning="true"] .gb-bar-right,
.gb-bar[data-shuttle-returning="true"] .gb-island-sep,
.gb-bar[data-shuttle-returning="true"] .gb-dot {
  opacity: 0;
  transform: translateX(-8px);
  transition: opacity 150ms ease, transform 200ms ease;
  pointer-events: none;
}

.gb-bar-left {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: nowrap;
  flex: 1 1 auto;
  min-width: 0;
  overflow: visible;
}

.gb-bar-left[data-records-trigger="true"] {
  height: 25px;
  padding: 0 8px 0 5px;
  margin-left: -5px;
  border-radius: 999px;
  cursor: pointer;
  transition: background-color 0.14s ease;
}

.gb-bar-left[data-records-trigger="true"]:hover {
  background: color-mix(in srgb, var(--bg-elev) 72%, transparent);
}

.gb-bar-left[data-records-trigger="true"][data-active="true"] {
  background: var(--bg-elev);
}

.gb-bar-left[data-records-trigger="true"]:hover .gb-bar-live {
  color: var(--ink);
}

.gb-bar-records-hint {
  font-size: 11px;
  font-weight: 450;
  color: var(--ink-muted);
  opacity: 0;
  transition: opacity 0.16s ease;
  pointer-events: none;
  user-select: none;
  white-space: nowrap;
}

.gb-bar-left[data-records-trigger="true"]:hover .gb-bar-records-hint,
.gb-bar-left[data-records-trigger="true"]:focus-visible .gb-bar-records-hint {
  opacity: 0.72;
}

.gb-bar-left[data-records-trigger="true"][data-active="true"] .gb-bar-records-hint {
  opacity: 0.88;
  color: var(--ink-sec);
}

.gb-bar-right {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: nowrap;
  flex: 0 0 auto;
}

.gb-island-sep {
  display: none;
  width: 1px;
  height: 14px;
  background: var(--border-strong);
  flex: none;
}

.gb-bar[data-island="true"] .gb-island-sep {
  display: inline-block;
}

.gb-brand-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 560;
  letter-spacing: -0.01em;
  color: var(--ink);
  margin-right: 2px;
}

.gb-bar-sep {
  width: 1px;
  height: 12px;
  background: var(--border-strong);
  margin: 0 2px;
  flex: none;
}

.gb-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--ink-muted);
  flex: none;
}
.gb-dot[data-s="ready"] {
  background: var(--ok);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ok) 20%, transparent);
}
.gb-dot[data-s="waiting"] { background: var(--warn); }
.gb-dot[data-s="calling"] {
  background: var(--cobalt);
  animation: gb-live-pulse 1.5s ease-out infinite;
}
.gb-dot[data-s="calling-paused"] {
  background: var(--cobalt);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--cobalt) 22%, transparent);
}
.gb-dot[data-s="calling-high"] {
  background: var(--danger);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--danger) 24%, transparent);
}
.gb-dot[data-s="offline"] { background: var(--warn); }
.gb-dot[data-s="reload"] { background: var(--warn); }
.gb-dot[data-s="error"] { background: var(--danger); }
.gb-dot[data-absorb="true"] {
  animation: gb-dot-absorb 620ms cubic-bezier(0.22, 1, 0.36, 1) both !important;
}

@keyframes gb-dot-absorb {
  0% {
    transform: scale(1);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--cobalt) 32%, transparent);
  }
  42% {
    transform: scale(1.65);
    box-shadow: 0 0 12px 3px color-mix(in srgb, var(--cobalt) 72%, transparent);
  }
  100% {
    transform: scale(1);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--ok) 20%, transparent);
  }
}

.gb-bar-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 25px;
  padding: 0 9px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: var(--ink-muted);
  font-size: 11.5px;
  font-weight: 520;
  white-space: nowrap;
  flex: none;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
.gb-bar-icon-btn {
  padding: 0 6px;
  min-width: 25px;
  justify-content: center;
  gap: 3px;
}
.gb-bar-count {
  display: inline-block;
  font-size: 10.5px;
  font-weight: 620;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}
.gb-bar-count[data-tick="true"] {
  animation: gb-count-step 250ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
@keyframes gb-count-step {
  0% { opacity: 0.35; transform: translateY(-4px) scale(1.22); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}

/* 激活按钮形态变换：插头旋转融合成小点 -> 变色为绿 -> 展开成对号 */
.gb-bar-btn[data-morphing="true"] {
  animation: gb-act-btn-morph 1150ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
@keyframes gb-act-btn-morph {
  0%, 36% {
    background: var(--cobalt-soft);
    border-color: color-mix(in srgb, var(--cobalt) 30%, transparent);
    color: var(--cobalt-ink);
  }
  64%, 100% {
    background: var(--ok-soft);
    border-color: color-mix(in srgb, var(--ok) 32%, transparent);
    color: var(--ok);
  }
}
.gb-act-morph {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 13px;
  height: 13px;
}
.gb-act-plug,
.gb-act-check,
.gb-act-dot {
  position: absolute;
  inset: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}
.gb-act-plug {
  color: var(--cobalt-ink);
  animation: gb-act-plug-spin 1150ms cubic-bezier(0.4, 0, 0.2, 1) both;
}
@keyframes gb-act-plug-spin {
  0% { opacity: 1; transform: rotate(0deg) scale(1); }
  34% { opacity: 0; transform: rotate(240deg) scale(0.12); }
  100% { opacity: 0; transform: rotate(240deg) scale(0); }
}
.gb-act-dot {
  width: 6px;
  height: 6px;
  margin: auto;
  border-radius: 50%;
  background: var(--cobalt);
  box-shadow: 0 0 8px color-mix(in srgb, var(--cobalt) 60%, transparent);
  animation: gb-act-dot-morph 1150ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
@keyframes gb-act-dot-morph {
  0%, 18% { opacity: 0; transform: scale(0.2); background: var(--cobalt); }
  36% {
    opacity: 1;
    transform: scale(1.15);
    background: var(--cobalt);
    box-shadow: 0 0 8px color-mix(in srgb, var(--cobalt) 65%, transparent);
  }
  58% {
    opacity: 1;
    transform: scale(1.3);
    background: var(--ok);
    box-shadow: 0 0 12px color-mix(in srgb, var(--ok) 78%, transparent);
  }
  72%, 100% {
    opacity: 0;
    transform: scale(0.25);
    background: var(--ok);
    box-shadow: 0 0 0 transparent;
  }
}
.gb-act-check {
  color: var(--ok);
  animation: gb-act-check-expand 1150ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.gb-act-check svg path {
  stroke-dasharray: 28;
  stroke-dashoffset: 28;
  animation: gb-act-check-draw 1150ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
@keyframes gb-act-check-expand {
  0%, 58% { opacity: 0; transform: scale(0.3) rotate(-26deg); }
  82% { opacity: 1; transform: scale(1.12) rotate(4deg); }
  100% { opacity: 1; transform: scale(1) rotate(0deg); }
}
@keyframes gb-act-check-draw {
  0%, 60% { stroke-dashoffset: 28; }
  94%, 100% { stroke-dashoffset: 0; }
}

/* 消息归零粒子飞向最左侧光点层 */
.gb-particle-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: visible;
  z-index: 8;
}
.gb-note-particle {
  position: absolute;
  left: 0;
  top: 0;
  border-radius: 50%;
  background: var(--cobalt);
  box-shadow: 0 0 7px color-mix(in srgb, var(--cobalt) 85%, transparent);
  will-change: transform, opacity;
  animation: gb-particle-fly var(--dur, 580ms) cubic-bezier(0.32, 0.08, 0.24, 1) var(--delay, 0ms) forwards;
}
.gb-note-particle[data-tone="warn"] {
  background: var(--warn);
  box-shadow: 0 0 7px color-mix(in srgb, var(--warn) 85%, transparent);
}
@keyframes gb-particle-fly {
  0% {
    opacity: 0;
    transform: translate3d(var(--sx), var(--sy), 0) scale(0.4);
  }
  18% {
    opacity: 1;
    transform: translate3d(var(--bx), var(--by), 0) scale(1.15);
  }
  62% {
    opacity: 0.95;
    transform: translate3d(var(--mx), var(--my), 0) scale(0.9);
  }
  92% {
    opacity: 0.85;
    transform: translate3d(var(--tx), var(--ty), 0) scale(0.55);
  }
  100% {
    opacity: 0;
    transform: translate3d(var(--tx), var(--ty), 0) scale(0.15);
  }
}

@media (prefers-reduced-motion: reduce) {
  .gb-bar-btn[data-morphing="true"],
  .gb-act-plug,
  .gb-act-dot,
  .gb-act-check,
  .gb-act-check svg path,
  .gb-bar-count[data-tick="true"],
  .gb-dot[data-absorb="true"],
  .gb-note-particle {
    animation: none !important;
  }
}
.gb-bar-btn:hover { background: var(--bg-elev); color: var(--ink); }
.gb-bar-btn[data-active="true"] {
  background: var(--bg-elev);
  border-color: var(--border-strong);
  color: var(--ink);
}
.gb-bar-btn[data-tone="cobalt"] {
  background: var(--cobalt-soft);
  border-color: color-mix(in srgb, var(--cobalt) 26%, transparent);
  color: var(--cobalt-ink);
  font-weight: 580;
}
.gb-bar-btn[data-tone="cobalt"]:hover {
  background: color-mix(in srgb, var(--cobalt) 24%, transparent);
}
.gb-bar-btn[data-tone="warn"] {
  background: var(--warn-soft);
  border-color: color-mix(in srgb, var(--warn) 26%, transparent);
  color: var(--warn);
  font-weight: 560;
}
.gb-bar-btn[data-tone="auto"] {
  background: var(--auto-soft);
  border-color: var(--auto-border);
  color: var(--auto-ink);
  font-weight: 560;
}
.gb-bar-btn[data-tone="auto"]:hover {
  background: color-mix(in srgb, var(--auto) 20%, transparent);
  border-color: color-mix(in srgb, var(--auto) 44%, transparent);
}
.gb-bar-btn[data-tone="danger"] {
  background: var(--danger-soft);
  border-color: color-mix(in srgb, var(--danger) 28%, transparent);
  color: var(--danger);
  font-weight: 560;
}
.gb-bar-btn[data-tone="ok"] {
  background: var(--ok-soft);
  border-color: color-mix(in srgb, var(--ok) 32%, transparent);
  color: var(--ok);
  font-weight: 580;
}

.gb-connector-picker {
  width: 100%;
  max-width: 460px;
  align-self: center;
  padding: 13px 15px;
  border-radius: 16px;
  background: var(--bg-grad);
  border: 1px solid var(--border-strong);
  box-shadow: var(--inner-highlight), var(--shadow);
  display: flex;
  flex-direction: column;
  gap: 10px;
  animation: gb-enter 160ms cubic-bezier(0.2, 0.85, 0.25, 1);
}
.gb-connector-picker-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.gb-connector-picker-title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
}
.gb-connector-picker-sub {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--ink-sec);
}
.gb-connector-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}
.gb-connector-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--cobalt) 34%, var(--border-strong));
  background: var(--cobalt-soft);
  color: var(--cobalt-ink);
  font-size: 12px;
  font-weight: 560;
  transition: background-color 0.14s ease, border-color 0.14s ease;
}
.gb-connector-chip:hover {
  background: color-mix(in srgb, var(--cobalt) 24%, transparent);
  border-color: color-mix(in srgb, var(--cobalt) 55%, transparent);
}
.gb-connector-inline-form {
  display: flex;
  align-items: center;
  gap: 8px;
}
.gb-connector-inline-form .gb-ws-input {
  flex: 1 1 auto;
  min-width: 0;
}
.gb-connector-inline-form .gb-btn-primary {
  flex: none;
  white-space: nowrap;
}
.gb-connector-readd {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 9px 11px;
  border-radius: 12px;
  background: var(--bg-deep);
  border: 1px solid var(--border);
}
.gb-connector-readd-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.gb-connector-readd-title {
  font-size: 12px;
  font-weight: 580;
  color: var(--ink);
}
.gb-connector-readd-path {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--ink-sec);
}

.gb-toast {
  display: inline-flex;
  align-items: center;
  align-self: center;
  max-width: 100%;
  gap: 6px;
  padding: 7px 13px;
  border-radius: 999px;
  background: var(--bg-elev);
  border: 1px solid var(--border-strong);
  color: var(--ink);
  font-size: 12px;
  font-weight: 500;
  box-shadow: var(--inner-highlight), var(--shadow);
  animation: gb-enter 150ms cubic-bezier(0.2, 0.85, 0.25, 1);
}
.gb-toast[data-tone="ok"] {
  background: color-mix(in srgb, var(--ok) 18%, var(--bg-elev));
  border-color: color-mix(in srgb, var(--ok) 38%, var(--border-strong));
  color: var(--ok);
}
.gb-toast[data-tone="error"] {
  background: var(--danger-solid);
  border-color: transparent;
  color: #ffffff;
}

`;
