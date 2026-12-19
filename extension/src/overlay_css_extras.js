export const EXTRAS_CSS = `/* ========================================================
 * 4. 首次未安装 / 服务离线 3 步新手引导卡片
 * ======================================================== */
.gb-setup {
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.gb-setup-intro {
  margin: 0;
  font-size: 12.5px;
  color: var(--ink-sec);
  line-height: 1.55;
}

.gb-setup-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gb-setup-step {
  background: var(--bg-deep);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 9px 11px;
}

.gb-setup-head {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 6px;
}

.gb-setup-num {
  width: 19px;
  height: 19px;
  margin-top: 1px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--accent-soft);
  color: var(--accent-ink);
  font-size: 11px;
  font-weight: 600;
  flex: none;
}

.gb-setup-title {
  font-size: 14px;
  font-weight: 580;
  color: var(--ink);
  line-height: 1.45;
}

.gb-setup-cmd-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 8px;
  background: var(--bg);
  border: 1px solid var(--border);
}

.gb-setup-cmd {
  flex: 1 1 180px;
  min-width: 0;
  font-family: var(--mono);
  font-size: 11.5px;
  color: var(--code-accent);
  overflow-wrap: anywhere;
  line-height: 1.4;
}

.gb-setup-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  flex: none;
}

.gb-copy-btn {
  flex: none;
  height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elev);
  color: var(--ink);
  font-size: 11px;
  font-weight: 540;
}
.gb-copy-btn:hover { background: var(--bg-hover); }

.gb-setup-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--accent) 38%, var(--border-strong));
  background: var(--accent-soft);
  color: var(--accent-ink);
  font-size: 11px;
  font-weight: 560;
  text-decoration: none;
  white-space: nowrap;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
.gb-setup-link:hover {
  background: color-mix(in srgb, var(--accent) 24%, transparent);
  border-color: color-mix(in srgb, var(--accent) 60%, var(--border-strong));
}

.gb-setup-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.gb-setup-reload {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 13px;
  border-radius: 12px;
  background: var(--bg-deep);
  border: 1px solid color-mix(in srgb, var(--warn) 32%, var(--border));
}

.gb-setup-reload-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.gb-setup-reload-badge {
  width: 24px;
  height: 24px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  background: var(--warn-soft);
  color: var(--warn);
}

.gb-setup-reload-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
}

.gb-setup-reload-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

/* ========================================================
 * 5. 中途插话（owner_notes）抽屉样式
 * ======================================================== */
.gb-notes-wrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.gb-progress-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 10px;
  border-radius: 10px;
  background: var(--bg-deep);
  border: 1px solid var(--border);
}

.gb-progress-box[data-attention="true"] {
  border-color: var(--warn);
}

.gb-progress-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
}

.gb-progress-tags {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

.gb-progress-summary {
  margin: 0;
  font-size: 12.5px;
  color: var(--ink);
  line-height: 1.45;
  word-break: break-word;
}

.gb-progress-plan {
  list-style: none;
  margin: 2px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.gb-progress-plan-item {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-size: 11.5px;
  color: var(--ink-sec);
  line-height: 1.4;
}

.gb-progress-plan-item[data-status="done"] {
  color: var(--ink-muted);
  text-decoration: line-through;
}

.gb-progress-plan-item[data-status="in_progress"] {
  color: var(--ink);
  font-weight: 550;
}

.gb-progress-plan-item[data-status="blocked"] {
  color: var(--danger);
}

.gb-progress-history {
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--ink-muted);
}

.gb-progress-history summary {
  cursor: pointer;
  user-select: none;
}

.gb-progress-history-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 5px;
  padding-left: 8px;
  border-left: 2px solid var(--border);
}

.gb-progress-history-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  font-size: 11.5px;
  color: var(--ink-sec);
}

.gb-notes-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.gb-notes-seg {
  display: inline-flex;
  padding: 2px;
  border-radius: 999px;
  background: var(--bg-deep);
  border: 1px solid var(--border);
  gap: 2px;
}

.gb-notes-seg-btn {
  border: 0;
  background: transparent;
  color: var(--ink-muted);
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 11.5px;
  font-weight: 520;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.gb-notes-seg-btn[aria-pressed="true"][data-mode="note"] {
  background: var(--accent-soft);
  color: var(--accent-ink);
  font-weight: 600;
}

.gb-notes-seg-btn[aria-pressed="true"][data-mode="steer"] {
  background: var(--danger-soft);
  color: var(--danger);
  font-weight: 600;
}

.gb-notes-hint {
  margin: 0;
  font-size: 11.5px;
  color: var(--ink-muted);
  line-height: 1.45;
}

.gb-notes-hint[data-mode="steer"] {
  color: var(--danger);
}

.gb-notes-select {
  width: 100%;
  height: 30px;
  padding: 0 9px;
  border-radius: 9px;
  border: 1px solid var(--border-strong);
  background: var(--bg-deep);
  color: var(--ink);
  font: inherit;
  font-size: 12px;
}

.gb-notes-composer {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.gb-notes-textarea {
  width: 100%;
  box-sizing: border-box;
  min-height: 54px;
  resize: vertical;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--border-strong);
  background: var(--bg-deep);
  color: var(--ink);
  font: inherit;
  font-size: 12.5px;
  line-height: 1.45;
}

.gb-notes-textarea:focus {
  outline: none;
  border-color: var(--accent);
}

.gb-notes-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.gb-notes-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.gb-note-row {
  background: var(--bg-deep);
  border: 1px solid var(--border);
  border-radius: 11px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.gb-note-row[data-status="queued"][data-mode="steer"] {
  border-color: color-mix(in srgb, var(--danger) 40%, var(--border));
}

.gb-note-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.gb-note-tags {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.gb-note-time {
  font-size: 11px;
  color: var(--ink-muted);
}

.gb-note-text {
  margin: 0;
  font-size: 12.5px;
  color: var(--ink);
  line-height: 1.45;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.gb-note-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.gb-note-meta {
  font-size: 11px;
  color: var(--ink-muted);
  overflow-wrap: anywhere;
}

/* ========================================================
 * 6. 当前会话权限（session.mode）
 * ======================================================== */
.gb-session-box {
  background: var(--bg-deep);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 10px 11px;
  margin-bottom: 10px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.gb-session-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.gb-session-title {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink);
}

.gb-session-seg {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 2px;
  padding: 2px;
  border-radius: 999px;
  background: var(--bg);
  border: 1px solid var(--border);
}

.gb-session-seg-btn {
  border: 0;
  background: transparent;
  color: var(--ink-muted);
  border-radius: 999px;
  padding: 4px 4px;
  font-size: 11px;
  font-weight: 520;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.gb-session-seg-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.gb-session-seg-btn[aria-pressed="true"] {
  background: var(--accent-soft);
  color: var(--accent-ink);
  font-weight: 600;
}

.gb-session-seg-btn[aria-pressed="true"][data-mode="disabled"] {
  background: var(--danger-soft);
  color: var(--danger);
}

.gb-session-hint {
  margin: 0;
  font-size: 11px;
  color: var(--ink-muted);
  line-height: 1.45;
}

/* ========================================================
 * 7. 仓库版本更新提醒（克制角标 + 设置抽屉横幅 + 底部版本行）
 * ======================================================== */
.gb-update-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 26%, transparent);
  flex: none;
  margin-left: 1px;
}

.gb-update-banner {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 10px 11px;
  margin-bottom: 10px;
  border-radius: 12px;
  background: var(--accent-soft);
  border: 1px solid color-mix(in srgb, var(--accent) 30%, transparent);
}

.gb-update-banner-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.gb-update-banner-title {
  margin: 0;
  font-size: 12.5px;
  font-weight: 620;
  color: var(--accent-ink);
}

.gb-update-banner-ver {
  font-size: 11px;
  color: var(--ink-muted);
  font-family: var(--mono);
}

.gb-update-banner-sub {
  margin: 0;
  font-size: 11.5px;
  color: var(--ink-sec);
  line-height: 1.45;
}

.gb-update-banner-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.gb-update-link-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 26px;
  padding: 0 11px;
  border-radius: 8px;
  background: var(--accent);
  color: #fff;
  font-size: 11.5px;
  font-weight: 580;
  text-decoration: none;
  transition: filter 0.14s ease;
}

.gb-update-link-btn:hover {
  filter: brightness(1.06);
}

.gb-version-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 10px;
  padding-top: 9px;
  border-top: 1px solid var(--border);
  font-size: 11px;
  color: var(--ink-muted);
}

.gb-version-meta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gb-version-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: none;
}

.gb-version-link {
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--accent-ink);
  font-size: 11px;
  font-weight: 540;
  text-decoration: none;
  cursor: pointer;
}

.gb-version-link:hover:not(:disabled) {
  text-decoration: underline;
}

.gb-version-link:disabled {
  opacity: 0.5;
  cursor: default;
}
.gb-connection-form { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }
.gb-connection-form input { flex:1; min-width:0; }
.gb-connection-form small:not(:empty) { width:100%; color:var(--danger); }
.gb-source { font-size:12px; font-weight:600; overflow-wrap:anywhere; unicode-bidi:plaintext; }
/*! Qyin Liquid Glass 2.0.0 · adapted from assets/web/glass.css
MIT License

Copyright (c) 2026 Qyin24

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

/* Keep the native hit box, focus ring and approval handlers. Only the lens stretches. */
@media (forced-colors: none) and (prefers-reduced-transparency: no-preference) {
  .gb-drawer, .gb-approval-body {
    background-image: linear-gradient(145deg, rgba(226, 238, 255, 0.055), transparent 44%, rgba(75, 131, 255, 0.05));
    box-shadow: inset 0 1px 0 rgba(220, 234, 255, 0.14), inset 0 -1px 0 rgba(5, 10, 24, 0.24);
  }
  .gb-root[data-theme="light"] .gb-drawer,
  .gb-root[data-theme="light"] .gb-approval-body {
    background-image: linear-gradient(145deg, rgba(255, 255, 255, 0.68), transparent 46%, rgba(75, 131, 255, 0.055));
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.88), inset 0 -1px 0 rgba(15, 23, 42, 0.06);
  }
  .gb-drawer {
    box-shadow: inset 0 1px 0 rgba(224, 236, 255, 0.18), var(--shadow);
  }
  .gb-root[data-theme="light"] .gb-drawer {
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.92), var(--shadow);
  }
  :is(.gb-btn-primary,.gb-btn-tonal,.gb-btn-danger,.gb-btn-danger-solid,.gb-bar-btn,.gb-split-main,.gb-split-caret,.gb-tri-btn) {
    position: relative;
    isolation: isolate;
  }
  :is(.gb-btn-primary,.gb-btn-tonal,.gb-btn-danger,.gb-btn-danger-solid,.gb-bar-btn,.gb-split-main,.gb-split-caret,.gb-tri-btn):not(:disabled)::before {
    content: "";
    pointer-events: none;
    position: absolute;
    inset: 0;
    border-radius: inherit;
    z-index: -1;
    opacity: 0;
    background:
      radial-gradient(ellipse at 30% 0%, #f2f7ff44, transparent 67%),
      linear-gradient(145deg, #edf4ff24, transparent 38%, #1020400c 74%, #c2d9ff24);
    box-shadow: inset 0 1px 2px #f5f9ff60, inset 0 -1px 2px #0b193626, 0 2px 5px #0a162e14;
  }
  .gb-btn-primary:not(:disabled)::before, .gb-tri-btn[aria-checked="true"]:not(:disabled)::before {
    opacity: .64;
  }
  :is(.gb-btn-primary,.gb-btn-tonal,.gb-btn-danger,.gb-btn-danger-solid,.gb-bar-btn,.gb-split-main,.gb-split-caret,.gb-tri-btn):not(:disabled):active::before { opacity: 1; }
  @media (prefers-reduced-motion: no-preference) {
    :is(.gb-btn-primary,.gb-btn-tonal,.gb-btn-danger,.gb-btn-danger-solid,.gb-bar-btn,.gb-split-main,.gb-split-caret,.gb-tri-btn):not(:disabled)::before {
      transition: opacity 180ms ease, scale 340ms cubic-bezier(.2,1.6,.35,1);
    }
    :is(.gb-btn-primary,.gb-btn-tonal,.gb-btn-danger,.gb-btn-danger-solid,.gb-bar-btn,.gb-split-main,.gb-split-caret,.gb-tri-btn):not(:disabled):active::before {
      scale: 1.045 .92;
      transition-duration: 75ms;
    }
  }
}

/* Strong rim only on the stationary island. Flight owns its own clipped outline. */
@media (forced-colors: none) and (prefers-reduced-transparency: no-preference) {
  @supports (mask-composite: exclude) or (-webkit-mask-composite: xor) {
    .gb-root .gb-bar-shell:not([data-liquid]) .gb-bar::after {
      content: "";
      position: absolute;
      inset: 0;
      border-radius: inherit;
      padding: 1.25px;
      pointer-events: none;
      background: linear-gradient(145deg, rgba(228, 238, 255, 0.48) 4%, rgba(138, 180, 248, 0.24) 32%, rgba(16, 24, 44, 0.22) 54%, rgba(168, 199, 250, 0.30) 76%, rgba(228, 238, 255, 0.42) 96%);
      opacity: .78;
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
      -webkit-mask-composite: xor;
      mask-composite: exclude;
    }
    .gb-root[data-theme="light"] .gb-bar-shell:not([data-liquid]) .gb-bar::after {
      background: linear-gradient(145deg, rgba(255, 255, 255, 0.96) 5%, rgba(186, 212, 255, 0.55) 34%, rgba(15, 23, 42, 0.10) 56%, rgba(168, 199, 250, 0.48) 76%, rgba(255, 255, 255, 0.94) 96%);
      opacity: .84;
    }
  }
  @supports (backdrop-filter: blur(1px)) {
    .gb-root .gb-bar-shell:not([data-liquid]) .gb-bar, .gb-root .gb-toast {
      background:
        radial-gradient(ellipse at 24% 0%, #eaf2ff26, transparent 60%),
        linear-gradient(145deg, #eef5ff16, transparent 45%, #4b83ff14),
        color-mix(in srgb, var(--bg) 82%, transparent);
      backdrop-filter: blur(18px) saturate(145%);
    }
  }
  .gb-toggle-pill::after {
    background-image: linear-gradient(145deg, #f5f9ff78, transparent 65%, #16284d22);
    box-shadow: inset 0 1px 1px #ffffff88, 0 2px 4px #0b162e40;
  }
  .gb-toggle-pill[aria-checked="true"]::after { background-color: #f7faff; }
  @media (prefers-reduced-motion: no-preference) {
    .gb-toggle-pill::after {
      transition: transform 260ms cubic-bezier(.2,1.35,.35,1), scale 240ms ease, background-color 160ms;
    }
    .gb-toggle-pill:active:not(:disabled)::after { scale: 1.2 .94; }
  }
}
@media (prefers-reduced-motion: reduce) {
  .gb-toggle-pill::after { transition: none; }
}

/* Qyin 2.0.0. Keep all content and hit targets above the optical surface. */
.qg-optics {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  border-radius: inherit;
  z-index: -1;
  opacity: .62;
}
.qg-optics[hidden] { display: none; }
@media (forced-colors: none) and (prefers-reduced-transparency: no-preference) {
  :is(.gb-bar,.gb-mode-card,.gb-toggle-pill,.gb-approval-body,.gb-btn-primary) {
    position: relative;
    isolation: isolate;
  }
  .gb-bar > .qg-optics { opacity: .66; }
  .gb-approval-body > .qg-optics { opacity: .38; }
  .gb-mode-card[aria-checked="true"] > .qg-optics { opacity: .26; }
  .gb-btn-primary > .qg-optics { opacity: .82; }
  .gb-mode-card, .gb-session-box, .gb-switch-row, .gb-box {
    background-color: color-mix(in srgb,var(--bg) 62%,transparent);
    background-image: linear-gradient(145deg,rgba(224,236,255,0.06),transparent 52%,rgba(104,162,255,0.05));
    border-color: color-mix(in srgb,var(--ink) 12%,transparent);
    box-shadow: inset 0 1px 0 rgba(220,234,255,0.14), inset 0 -1px 2px rgba(5,10,24,0.22), 0 4px 12px rgba(5,10,24,0.16);
  }
  .gb-root[data-theme="light"] :is(.gb-mode-card, .gb-session-box, .gb-switch-row, .gb-box) {
    background-color: color-mix(in srgb,var(--bg) 56%,transparent);
    background-image: linear-gradient(145deg,rgba(255,255,255,0.72),transparent 54%,rgba(104,162,255,0.07));
    border-color: rgba(15,23,42,0.10);
    box-shadow: inset 0 1px 1px rgba(255,255,255,0.84), inset 0 -1px 2px rgba(15,23,42,0.05), 0 4px 12px rgba(15,23,42,0.05);
  }
  .gb-root .gb-box > .gb-switch-row {
    background: none;
    border: 0;
    box-shadow: none;
  }
  .gb-drawer {
    background-image:
      radial-gradient(ellipse at 12% 14%,rgba(104,162,255,0.11),transparent 52%),
      linear-gradient(145deg,rgba(228,238,255,0.06),transparent 48%,rgba(66,133,244,0.06));
    border-color: color-mix(in srgb,var(--ink) 14%,transparent);
    box-shadow: inset 0 1px 0 rgba(224,236,255,0.20), inset 0 -2px 4px rgba(5,10,24,0.26), var(--shadow);
  }
  .gb-root[data-theme="light"] .gb-drawer {
    background-image:
      radial-gradient(ellipse at 12% 14%,rgba(75,131,255,0.08),transparent 52%),
      linear-gradient(145deg,rgba(255,255,255,0.74),transparent 50%,rgba(138,180,248,0.08));
    border-color: rgba(15,23,42,0.11);
    box-shadow: inset 0 1px 1px rgba(255,255,255,0.92), inset 0 -2px 4px rgba(15,23,42,0.05), var(--shadow);
  }
  @supports (backdrop-filter: blur(1px)) {
    .gb-drawer {
      background-color: color-mix(in srgb,var(--bg) 78%,transparent);
      backdrop-filter: blur(24px) saturate(135%);
    }
    .gb-root[data-theme="light"] .gb-drawer {
      background-color: color-mix(in srgb,var(--bg) 76%,transparent);
      backdrop-filter: blur(24px) saturate(140%);
    }
  }
  .gb-bar-shell[data-liquid] .qg-optics { visibility: hidden; }
  .gb-toggle-pill[aria-checked="true"] > .qg-optics { opacity: .18; }
}

`;
