import { orbitGradient } from "./overlay_css_base.js";

export const APPROVAL_CSS = `/* ========================================================
 * 1. 精致待审批卡（陶土色 / 珊瑚红流光旋转光晕 + 丝滑边框）
 * ======================================================== */
.gb-approval {
  --orbit-dur: 5.6s;
  --orbit-grad: ${orbitGradient(false)};
  position: relative;
  isolation: isolate;
  border-radius: 18px;
  padding: 1.5px;
  box-shadow: var(--shadow);
}

.gb-approval[data-animate="true"] {
  animation: gb-enter 160ms cubic-bezier(0.2, 0.85, 0.25, 1);
}

:host([data-review-only]) .gb-approval {
  box-shadow: none;
  animation: none;
  overflow: clip;
}
:host([data-review-only]) .gb-approval-halo { display: none; }

.gb-approval[data-status="running"] {
  --orbit-dur: 3.4s;
}

.gb-approval[data-risk="high"] {
  --orbit-grad: ${orbitGradient(true)};
}

.gb-approval-halo,
.gb-approval-ring {
  position: absolute;
  pointer-events: none;
  overflow: hidden;
}

.gb-approval-halo {
  inset: -2px;
  border-radius: 20px;
  filter: blur(10px);
  opacity: 0.48;
  z-index: -2;
}

.gb-root[data-theme="light"] .gb-approval-halo {
  opacity: 0.34;
}

.gb-approval-ring {
  inset: 0;
  border-radius: 18px;
  z-index: -1;
}

.gb-approval-orbit {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 150%;
  min-width: 960px;
  min-height: 960px;
  aspect-ratio: 1;
  background: var(--orbit-grad);
  transform: translate(-50%, -50%) rotate(0deg);
  animation: gb-orbit var(--orbit-dur) linear infinite;
  will-change: transform;
}

.gb-approval-body {
  position: relative;
  border-radius: 16.5px;
  background: var(--bg);
  padding: 13px 15px;
}

@media (prefers-reduced-motion: reduce) {
  .gb-approval-orbit {
    animation: none;
    background: color-mix(in srgb, var(--accent) 42%, transparent);
  }
  .gb-approval[data-risk="high"] .gb-approval-orbit {
    background: color-mix(in srgb, var(--danger) 46%, transparent);
  }
}

.gb-apr-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 9px;
}

.gb-apr-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.gb-icon-badge {
  width: 24px;
  height: 24px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  background: var(--accent-soft);
  color: var(--accent-ink);
}
.gb-icon-badge[data-tone="auto"] { background: var(--auto-soft); color: var(--auto-ink); }
.gb-icon-badge[data-tone="danger"] { background: var(--danger-soft); color: var(--danger); }
.gb-icon-badge[data-tone="neutral"] { background: var(--bg-elev); color: var(--ink-sec); }

.gb-apr-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 560;
  letter-spacing: -0.01em;
  color: var(--ink);
  min-width: 0;
}

.gb-apr-right {
  display: flex;
  align-items: center;
  gap: 3px;
  flex: none;
}

.gb-pager {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1px 4px;
  border-radius: 999px;
  background: var(--bg-elev);
  border: 1px solid var(--border);
  margin-right: 2px;
}

.gb-pager-num {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--ink-sec);
  padding: 0 2px;
}

.gb-mini-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--ink-muted);
  transition: background-color 0.14s ease, color 0.14s ease;
}
.gb-mini-btn:hover:not(:disabled) { background: var(--bg-elev); color: var(--ink); }

.gb-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 560;
  background: var(--bg-elev);
  color: var(--ink-sec);
  white-space: nowrap;
}
.gb-chip[data-tone="cobalt"] { background: var(--accent-soft); color: var(--accent-ink); }
.gb-chip[data-tone="ok"] { background: var(--ok-soft); color: var(--ok); }
.gb-chip[data-tone="warn"] { background: var(--warn-soft); color: var(--warn); }
.gb-chip[data-tone="auto"] { background: var(--auto-soft); color: var(--auto-ink); }
.gb-chip[data-tone="danger"] { background: var(--danger-soft); color: var(--danger); }

.gb-chip-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  flex: none;
}

.gb-cmd-box {
  position: relative;
  background: #0e1015;
  --ink: #eef1f8;
  --ink-muted: #8e97aa;
  --code-accent: #9cc0ff;
  --danger: #f48c84;
  --accent-ink: #8ab4f8;
  --ink-sec: #b7bfd0;
  border: 1px solid var(--border);
  border-left: 2.5px solid color-mix(in srgb, var(--accent) 70%, transparent);
  border-radius: 11px;
  padding: 8px 12px;
  margin-bottom: 10px;
}
.gb-approval[data-risk="high"] .gb-cmd-box {
  border-left-color: color-mix(in srgb, var(--danger) 75%, transparent);
}

.gb-cmd-path {
  font-family: var(--mono);
  font-size: 12px;
  font-weight: 500;
  color: var(--code-accent);
  overflow-wrap: anywhere;
  line-height: 1.45;
}

.gb-cmd-code {
  display: flex;
  align-items: baseline;
  gap: 7px;
  font-family: var(--mono);
  font-size: 12.5px;
  font-weight: 520;
  color: var(--ink);
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  line-height: 1.5;
}
.gb-cmd-prompt {
  color: var(--accent-ink);
  font-weight: 650;
  user-select: none;
  flex: none;
}
.gb-approval[data-risk="high"] .gb-cmd-prompt {
  color: var(--danger);
}
.gb-cmd-cwd {
  margin-top: 4px;
  font-family: var(--mono);
  font-size: 11px;
  color: var(--ink-muted);
  overflow-wrap: anywhere;
}

.gb-cmd-impact {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--ink-sec);
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.gb-diff-box {
  margin-bottom: 10px;
  border-radius: 11px;
  overflow: hidden;
  background: var(--bg-deep);
  border: 1px solid var(--border);
}

.gb-diff-pre {
  margin: 0;
  padding: 7px 0;
  max-height: 164px;
  overflow: auto;
  font-family: var(--mono);
  font-size: 11px;
  line-height: 1.5;
  tab-size: 2;
  scrollbar-width: thin;
}

.gb-diff-line { display: block; padding: 0 11px; white-space: pre; }
.gb-diff-line[data-kind="add"] { background: var(--diff-add-bg); color: var(--diff-add-ink); }
.gb-diff-line[data-kind="del"] { background: var(--diff-del-bg); color: var(--diff-del-ink); }
.gb-diff-line[data-kind="hunk"] { background: var(--diff-hunk-bg); color: var(--diff-hunk-ink); }

.gb-apr-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.gb-apr-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.gb-apr-actions {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-left: auto;
}

.gb-chev {
  transition: transform 0.16s ease;
  flex: none;
}
.gb-chev[data-open="true"] { transform: rotate(90deg); }

.gb-link-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.02);
  color: var(--ink-sec);
  font-size: 11.5px;
  font-weight: 500;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
.gb-link-btn:hover { background: var(--bg-elev); border-color: var(--border-strong); color: var(--ink); }

.gb-btn-primary,
.gb-btn-tonal,
.gb-btn-danger,
.gb-btn-danger-solid,
.gb-btn-ghost {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 32px;
  border-radius: 8px;
  font-size: 12.5px;
  line-height: 1;
  transition: transform 0.1s ease, filter 0.15s ease, background-color 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
}
.gb-btn-primary:active:not(:disabled),
.gb-btn-tonal:active:not(:disabled),
.gb-btn-danger:active:not(:disabled),
.gb-btn-danger-solid:active:not(:disabled) {
  transform: scale(0.975);
}

.gb-btn-primary {
  padding: 0 16px;
  border: 0;
  background: linear-gradient(180deg, #4b80ff 0%, #3164e3 100%);
  color: #ffffff;
  font-weight: 580;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 4px 12px -4px rgba(51, 103, 232, 0.48);
}
.gb-btn-primary:hover:not(:disabled) {
  background: linear-gradient(180deg, #5a8bff 0%, #3d70f0 100%);
}
.gb-btn-primary:active:not(:disabled) {
  background: var(--accent-hover);
}

.gb-btn-tonal {
  padding: 0 14px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elev);
  color: var(--ink);
  font-weight: 520;
}
.gb-btn-tonal:hover:not(:disabled) { background: var(--bg-hover); border-color: rgba(255, 255, 255, 0.22); }

/* 极简分裂放行按钮：左半直接放行，右半小箭头切换「允许同类」↔「允许所有命令」 */
.gb-split-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
}
.gb-split-btn {
  display: inline-flex;
  align-items: stretch;
  height: 30px;
  border-radius: 999px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elev);
  overflow: hidden;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}
.gb-split-btn:hover {
  border-color: rgba(255, 255, 255, 0.24);
}
.gb-root[data-theme="light"] .gb-split-btn:hover {
  border-color: rgba(15, 23, 42, 0.24);
}
.gb-split-main,
.gb-split-caret {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  background: transparent;
  color: var(--ink);
  font-size: 12.5px;
  line-height: 1;
  transition: background-color 0.14s ease, color 0.14s ease;
}
.gb-split-main {
  padding: 0 10px 0 13px;
  font-weight: 520;
  white-space: nowrap;
}
.gb-split-caret {
  width: 26px;
  padding: 0 2px 0 0;
  border-left: 1px solid var(--border);
  color: var(--ink-sec);
}
.gb-split-main:hover:not(:disabled),
.gb-split-caret:hover:not(:disabled),
.gb-split-caret[aria-expanded="true"] {
  background: var(--bg-hover);
  color: var(--ink);
}
.gb-split-caret svg {
  transition: transform 0.16s ease;
  transform: rotate(90deg);
}
.gb-split-caret[aria-expanded="true"] svg {
  transform: rotate(-90deg);
}
.gb-split-menu {
  position: absolute;
  bottom: calc(100% + 7px);
  right: 0;
  min-width: 204px;
  padding: 5px;
  border-radius: 13px;
  background: var(--bg);
  border: 1px solid var(--border-strong);
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.44), 0 0 0 1px rgba(255, 255, 255, 0.04);
  display: flex;
  flex-direction: column;
  gap: 2px;
  z-index: 40;
  animation: gb-enter 0.14s ease both;
}
.gb-root[data-theme="light"] .gb-split-menu {
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.16);
}
.gb-split-opt {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  padding: 7px 9px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--ink);
  text-align: left;
  transition: background-color 0.12s ease;
}
.gb-split-opt:hover {
  background: var(--bg-elev);
}
.gb-split-opt[aria-checked="true"] {
  background: var(--accent-soft);
}
.gb-split-opt-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.gb-split-opt-title {
  font-size: 12px;
  font-weight: 560;
  color: var(--ink);
}
.gb-split-opt[aria-checked="true"] .gb-split-opt-title {
  color: var(--accent-ink);
}
.gb-split-opt-hint {
  font-size: 10.5px;
  color: var(--ink-muted);
  line-height: 1.35;
}
.gb-split-check {
  font-size: 11px;
  color: var(--accent-ink);
  font-weight: 650;
  padding-top: 1px;
  flex: none;
}

/* 设置抽屉内已放行同类命令前缀小标签 */
.gb-prefix-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  padding: 2px 0 6px;
}
.gb-prefix-label {
  font-size: 11px;
  color: var(--ink-muted);
}
.gb-prefix-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px 2px 8px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent-ink);
  font-family: var(--mono);
  font-size: 11px;
  line-height: 1.3;
}
.gb-prefix-del {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: inherit;
  font-size: 12px;
  line-height: 1;
  opacity: 0.72;
}
.gb-prefix-del:hover:not(:disabled) {
  opacity: 1;
  background: rgba(255, 255, 255, 0.14);
}

.gb-btn-danger {
  padding: 0 14px;
  border: 1px solid color-mix(in srgb, var(--danger) 24%, transparent);
  background: var(--danger-soft);
  color: var(--danger);
  font-weight: 560;
}
.gb-btn-danger:hover:not(:disabled) {
  background: color-mix(in srgb, var(--danger) 22%, transparent);
  border-color: color-mix(in srgb, var(--danger) 42%, transparent);
}

.gb-btn-danger-solid {
  padding: 0 18px;
  border: 0;
  background: var(--danger-solid);
  color: #ffffff;
  font-weight: 580;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.2), 0 4px 14px -4px rgba(217, 48, 37, 0.55);
}
.gb-btn-danger-solid:hover:not(:disabled) { filter: brightness(1.08); }
.gb-btn-danger-solid:disabled { box-shadow: none; }

.gb-btn-ghost {
  padding: 0 12px;
  border: 0;
  background: transparent;
  color: var(--ink-muted);
  font-size: 12px;
  font-weight: 500;
}
.gb-btn-ghost:hover:not(:disabled) { background: var(--bg-elev); color: var(--ink); }

.gb-running-inline {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 30px;
  padding: 0 4px;
  color: var(--ink-sec);
  font-size: 12.5px;
  font-weight: 500;
}

.gb-spinner {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1.75px solid var(--border-strong);
  border-top-color: var(--ink);
  animation: gb-spin 0.78s linear infinite;
  flex: none;
}

@media (prefers-reduced-motion: reduce) {
  .gb-spinner { animation: none; }
}

`;
