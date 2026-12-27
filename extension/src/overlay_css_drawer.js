export const DRAWER_CSS = `/* ========================================================
 * 2. 轻量弹出抽屉（权限设置 / 最近记录）+ 统一勾选确认框
 * ======================================================== */
.gb-drawer {
  background: var(--bg);
  border: 1px solid var(--border-strong);
  border-radius: 18px;
  box-shadow:
    0 0 26px -8px rgba(75, 128, 255, 0.18),
    var(--shadow);
  overflow: visible;
  display: flex;
  flex-direction: column;
  max-height: var(--gb-top-max-h, 468px);
}

.gb-drawer[data-animate="true"] {
  animation: gb-enter 160ms cubic-bezier(0.2, 0.85, 0.25, 1);
}

.gb-drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px 10px 15px;
  border-bottom: 1px solid var(--border);
}

.gb-drawer-title {
  font-size: 13px;
  font-weight: 580;
  letter-spacing: -0.01em;
  color: var(--ink);
  display: flex;
  align-items: center;
  gap: 8px;
}

.gb-drawer-body {
  padding: 14px 15px;
  overflow: auto;
  scrollbar-width: thin;
}

.gb-select-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.gb-proj-trigger {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 9px 0 10px;
  border-radius: 999px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elev);
  color: var(--ink);
  font-size: 11.5px;
  font-weight: 560;
  transition: background-color 0.14s ease, border-color 0.14s ease;
}
.gb-proj-trigger:hover { background: var(--bg-hover); }
.gb-proj-trigger[data-accent="cobalt"] {
  background: var(--cobalt-soft);
  border-color: color-mix(in srgb, var(--cobalt) 42%, var(--border));
  color: var(--cobalt-ink);
}
.gb-proj-trigger[data-accent="cobalt"]:hover {
  background: color-mix(in srgb, var(--cobalt) 22%, transparent);
}

.gb-proj-menu {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  min-width: min(300px, 78vw);
  max-width: 300px;
  padding: 4px;
  border-radius: 12px;
  background: var(--bg);
  border: 1px solid var(--border-strong);
  box-shadow: var(--inner-highlight), var(--shadow);
  z-index: 40;
  display: flex;
  flex-direction: column;
  gap: 2px;
  animation: gb-enter 120ms cubic-bezier(0.2, 0.85, 0.25, 1);
}

.gb-proj-row {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
}

.gb-proj-row > .gb-proj-item {
  flex: 1;
  min-width: 0;
}

.gb-proj-del-btn {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--ink-muted);
  opacity: 0.68;
  transition: background-color 0.12s ease, color 0.12s ease, opacity 0.12s ease;
}
.gb-proj-row:hover .gb-proj-del-btn,
.gb-proj-del-btn:focus-visible {
  opacity: 1;
}
.gb-proj-del-btn:hover:not(:disabled) {
  background: var(--danger-soft);
  color: var(--danger);
  opacity: 1;
}
.gb-proj-del-btn:disabled {
  opacity: 0.38;
  cursor: wait;
}

.gb-proj-confirm-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
  padding: 5px 8px;
  border-radius: 8px;
  background: var(--danger-soft);
  border: 1px solid color-mix(in srgb, var(--danger) 28%, transparent);
}
.gb-proj-confirm-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  font-weight: 560;
  color: var(--danger);
}
.gb-proj-confirm-acts {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: none;
}
.gb-proj-confirm-ok,
.gb-proj-confirm-cancel {
  height: 22px;
  padding: 0 7px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 560;
  line-height: 1;
}
.gb-proj-confirm-ok {
  border: 0;
  background: var(--danger-solid);
  color: #fff;
}
.gb-proj-confirm-ok:hover:not(:disabled) { filter: brightness(1.08); }
.gb-proj-confirm-ok:disabled { opacity: 0.55; cursor: wait; }
.gb-proj-confirm-cancel {
  border: 1px solid var(--border-strong);
  background: var(--bg-elev);
  color: var(--ink-sec);
}
.gb-proj-confirm-cancel:hover:not(:disabled) {
  background: var(--bg-hover);
  color: var(--ink);
}

.gb-proj-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 6px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--ink-sec);
  font-size: 12px;
  font-weight: 500;
  text-align: left;
  transition: background-color 0.12s ease, color 0.12s ease;
}
.gb-proj-item:hover { background: var(--bg-elev); color: var(--ink); }
.gb-proj-item[aria-selected="true"] {
  background: var(--cobalt-soft);
  color: var(--cobalt-ink);
  font-weight: 580;
}
.gb-proj-item-main {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  overflow: hidden;
}
.gb-proj-item-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gb-proj-default {
  flex: none;
  padding: 1px 5px;
  border-radius: 999px;
  background: var(--bg-elev);
  border: 1px solid var(--border);
  font-size: 10px;
  font-weight: 550;
  color: var(--ink-muted);
}
.gb-proj-set-default, .gb-proj-current-default {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  flex: none;
  white-space: nowrap;
  border-radius: 999px;
  color: var(--cobalt-ink);
  background: var(--cobalt-soft);
  font-weight: 600;
}
.gb-proj-current-default { border-color: transparent; padding: 2px 7px; }
.gb-proj-current-default::before { content: "★"; }
.gb-proj-set-default {
  height: 26px;
  padding: 0 9px;
  border: 1px solid var(--border);
  font-size: 11px;
  cursor: pointer;
  transition: background 140ms, border-color 140ms;
}
.gb-proj-set-default::before { content: "☆"; font-size: 14px; line-height: 1; }
.gb-proj-set-default:enabled:hover {
  border-color: currentColor;
  background: var(--bg);
}
.gb-proj-set-default:enabled:hover::before { content: "★"; }
.gb-proj-set-default:focus-visible { outline: 2px solid currentColor; outline-offset: 1px; }
.gb-proj-set-default:disabled { opacity: .5; cursor: default; }
.gb-proj-sep {
  height: 1px;
  margin: 3px 6px;
  background: var(--border);
}
.gb-proj-add {
  color: var(--cobalt-ink);
  font-weight: 560;
  justify-content: flex-start;
  gap: 6px;
}
.gb-proj-add:hover {
  background: var(--cobalt-soft);
  color: var(--cobalt-ink);
}

.gb-select {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elev);
  color: var(--ink);
  font-size: 11.5px;
  font-weight: 550;
  cursor: pointer;
}
.gb-select option { background: var(--bg); color: var(--ink); }

.gb-mode-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 10px;
}
@media (max-width: 520px) {
  .gb-mode-grid { grid-template-columns: 1fr; }
}

.gb-mode-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  padding: 12px 13px;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: var(--bg-deep);
  text-align: left;
  transition: border-color 0.16s ease, background-color 0.16s ease, transform 0.14s ease, box-shadow 0.16s ease;
}
.gb-mode-card:hover:not(:disabled) {
  background: var(--bg-elev);
  border-color: var(--border-strong);
  transform: translateY(-1px);
}
.gb-mode-card[aria-checked="true"] {
  background: var(--cobalt-soft);
  border-color: color-mix(in srgb, var(--cobalt) 52%, transparent);
  box-shadow: 0 0 18px -6px rgba(59, 113, 243, 0.34);
}
.gb-mode-card[data-auto="true"][aria-checked="true"] {
  background: var(--auto-soft);
  border-color: color-mix(in srgb, var(--auto) 48%, transparent);
  box-shadow: 0 0 18px -6px var(--auto-glow);
}
.gb-mode-card[data-danger="true"][aria-checked="true"] {
  background: var(--danger-soft);
  border-color: color-mix(in srgb, var(--danger) 50%, transparent);
  box-shadow: 0 0 18px -6px rgba(229, 73, 63, 0.32);
}

.gb-mode-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
}

.gb-mode-title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  font-weight: 580;
  color: var(--ink);
}
.gb-mode-desc {
  font-size: 11.5px;
  color: var(--ink-muted);
  line-height: 1.48;
}
.gb-mode-card[aria-checked="true"] .gb-mode-desc { color: var(--ink-sec); }

.gb-custom-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  margin-bottom: 10px;
  border-radius: 11px;
  background: var(--bg-deep);
  border: 1px solid var(--border-strong);
  font-size: 12px;
  color: var(--ink-sec);
  line-height: 1.45;
}
.gb-custom-summary[data-elevated="true"] {
  background: var(--auto-soft);
  border-color: var(--auto-border);
  color: var(--auto-ink);
}

/* 摘要区单行开关：自动跳过网页权限确认 */
.gb-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 13px;
  margin-bottom: 10px;
  border-radius: 13px;
  background: var(--bg-deep);
  border: 1px solid var(--border);
  transition: border-color 0.15s ease;
}
.gb-switch-row[data-on="true"] {
  border-color: color-mix(in srgb, var(--cobalt) 36%, var(--border));
}

.gb-switch-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.gb-switch-info { min-width: 0; }
.gb-switch-title { font-size: 12.5px; font-weight: 540; color: var(--ink); }
.gb-switch-detail { margin-top: 4px; font-size: 11.5px; line-height: 1.45; color: var(--ink-muted); overflow-wrap: anywhere; }

.gb-risk-tip {
  padding: 10px 12px;
  border-radius: 11px;
  background: color-mix(in srgb, var(--cobalt) 10%, var(--bg-elev));
  border: 1px solid color-mix(in srgb, var(--cobalt) 22%, var(--border));
  color: var(--ink);
  font-size: 12px;
  line-height: 1.55;
}
.gb-risk-tip strong {
  display: block;
  margin-bottom: 3px;
  font-size: 12px;
  font-weight: 600;
  color: var(--cobalt-ink);
}
.gb-risk-tip p {
  margin: 0;
  color: var(--ink);
}

.gb-risk-warning {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--ink-muted);
}
.gb-risk-warning strong {
  display: block;
  font-size: 12px;
  font-weight: 600;
  color: var(--danger);
}
.gb-risk-warning p {
  margin: 0;
}
.gb-risk-warning a {
  color: var(--cobalt-ink);
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
}
.gb-risk-warning a:hover {
  text-decoration: underline;
}

.gb-toggle-pill {
  position: relative;
  width: 40px;
  height: 22px;
  flex: none;
  border-radius: 999px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elev);
  padding: 0;
  transition: background-color 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}
.gb-toggle-pill::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--ink-muted);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.18s ease;
}
.gb-toggle-pill[aria-checked="true"] {
  background: var(--cobalt-grad);
  border-color: transparent;
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--cobalt) 18%, transparent);
}
.gb-toggle-pill[aria-checked="true"]::after {
  transform: translateX(18px);
  background: #ffffff;
}

/* 统一风险勾选确认盒（精致暗黑自定义复选框 + 均匀柔红光晕，未勾选不可点确认） */
.gb-risk-confirm {
  background: var(--bg-deep);
  border: 1px solid color-mix(in srgb, var(--danger) 44%, var(--border));
  border-radius: 14px;
  padding: 15px 16px;
  box-shadow: 0 0 22px -6px rgba(229, 73, 63, 0.24);
  display: flex;
  flex-direction: column;
  gap: 12px;
  animation: gb-enter 150ms cubic-bezier(0.2, 0.85, 0.25, 1);
}

.gb-risk-head {
  display: flex;
  align-items: center;
  gap: 9px;
}

.gb-risk-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--danger);
}

.gb-risk-msg {
  margin: 0;
  font-size: 13px;
  color: var(--ink);
  line-height: 1.58;
}

.gb-risk-check {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 11px;
  background: var(--bg);
  border: 1px solid var(--border);
  font-size: 12.5px;
  color: var(--ink-sec);
  cursor: pointer;
  user-select: none;
  transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;
}
.gb-risk-check:hover {
  border-color: var(--border-strong);
  color: var(--ink);
}
.gb-risk-check[data-checked="true"] {
  border-color: color-mix(in srgb, var(--danger) 48%, transparent);
  background: color-mix(in srgb, var(--danger) 8%, var(--bg));
  color: var(--ink);
}

.gb-risk-check input[type="checkbox"] {
  appearance: none;
  -webkit-appearance: none;
  position: relative;
  width: 17px;
  height: 17px;
  margin: 0;
  flex: none;
  border-radius: 5px;
  border: 1.5px solid var(--border-strong);
  background: var(--bg-deep);
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
}
.gb-risk-check:hover input[type="checkbox"] {
  border-color: color-mix(in srgb, var(--danger) 65%, var(--border-strong));
}
.gb-risk-check input[type="checkbox"]:checked {
  border-color: #df3f35;
  background: #df3f35;
  box-shadow: 0 0 0 3px rgba(223, 63, 53, 0.2);
}
.gb-risk-check input[type="checkbox"]:checked::after {
  content: "";
  position: absolute;
  left: 5px;
  top: 2px;
  width: 4.5px;
  height: 8.5px;
  border: solid #ffffff;
  border-width: 0 2px 2px 0;
  transform: rotate(42deg);
}

.gb-risk-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

/* 添加工作区表单 & 空状态卡片 */
.gb-empty-box {
  background: var(--bg-deep);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 18px 16px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}
.gb-empty-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ink);
}
.gb-empty-sub {
  margin: 0 0 4px;
  font-size: 12px;
  color: var(--ink-muted);
  line-height: 1.55;
}

.gb-ws-box {
  background: var(--bg-deep);
  border: 1px solid color-mix(in srgb, var(--cobalt) 36%, var(--border));
  border-radius: 14px;
  padding: 15px 16px;
  display: flex;
  flex-direction: column;
  gap: 11px;
  animation: gb-enter 150ms cubic-bezier(0.2, 0.85, 0.25, 1);
}
.gb-ws-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.gb-ws-head-main {
  display: flex;
  align-items: center;
  gap: 9px;
}
.gb-ws-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--ink);
}
.gb-ws-hint {
  margin: 0;
  font-size: 11.5px;
  color: var(--ink-muted);
  line-height: 1.48;
}
.gb-ws-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.gb-ws-label {
  font-size: 11.5px;
  font-weight: 560;
  color: var(--ink-sec);
}
.gb-ws-path-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.gb-ws-path-row .gb-ws-input {
  flex: 1 1 auto;
  min-width: 0;
}
.gb-ws-browse-btn {
  flex: 0 0 auto;
  height: 34px;
  padding: 0 11px;
  border-radius: 9px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--ink);
  font: 500 12px/1 var(--sans);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
.gb-ws-browse-btn:hover:not(:disabled) {
  background: var(--surface-hover);
  border-color: color-mix(in srgb, var(--cobalt) 48%, var(--border-strong));
  color: var(--cobalt-hi);
}
.gb-ws-browse-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.gb-ws-input {
  width: 100%;
  box-sizing: border-box;
  height: 34px;
  padding: 0 11px;
  border-radius: 9px;
  border: 1px solid var(--border-strong);
  background: var(--bg);
  color: var(--ink);
  font: 12.5px/1.4 var(--mono);
  outline: none;
  transition: border-color 0.14s ease, box-shadow 0.14s ease;
}
.gb-ws-input::placeholder {
  color: var(--ink-muted);
  font-family: inherit;
}
.gb-ws-input:focus {
  border-color: var(--cobalt);
  box-shadow: 0 0 0 3px var(--cobalt-soft);
}
.gb-ws-input:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.gb-ws-check {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 11px;
  border-radius: 10px;
  background: var(--bg);
  border: 1px solid var(--border);
  font-size: 12px;
  color: var(--ink-sec);
  cursor: pointer;
  user-select: none;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}
.gb-ws-check:hover {
  border-color: var(--border-strong);
  color: var(--ink);
}
.gb-ws-check[data-checked="true"] {
  border-color: color-mix(in srgb, var(--cobalt) 46%, transparent);
  background: color-mix(in srgb, var(--cobalt) 8%, var(--bg));
  color: var(--ink);
}
.gb-ws-check input[type="checkbox"] {
  appearance: none;
  -webkit-appearance: none;
  position: relative;
  width: 16px;
  height: 16px;
  margin: 0;
  flex: none;
  border-radius: 5px;
  border: 1.5px solid var(--border-strong);
  background: var(--bg-deep);
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
}
.gb-ws-check input[type="checkbox"]:checked {
  border-color: var(--cobalt);
  background: var(--cobalt);
  box-shadow: 0 0 0 3px var(--cobalt-soft);
}
.gb-ws-check input[type="checkbox"]:checked::after {
  content: "";
  position: absolute;
  left: 4.5px;
  top: 1.5px;
  width: 4px;
  height: 8px;
  border: solid #ffffff;
  border-width: 0 2px 2px 0;
  transform: rotate(42deg);
}
.gb-ws-error {
  padding: 8px 10px;
  border-radius: 9px;
  background: var(--danger-soft);
  border: 1px solid color-mix(in srgb, var(--danger) 35%, transparent);
  color: var(--danger);
  font-size: 12px;
  line-height: 1.48;
}
.gb-ws-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.gb-more-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 8px 4px 4px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--ink-muted);
  font-size: 12px;
  font-weight: 500;
  transition: color 0.14s ease, background-color 0.14s ease;
}
.gb-more-toggle:hover { color: var(--ink); background: var(--bg-elev); }

.gb-advanced-wrap {
  margin-top: 10px;
  padding-top: 11px;
  border-top: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.gb-connection-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.gb-connection-form .gb-ws-input {
  flex: 1 1 180px;
  width: auto;
  min-width: 0;
}
.gb-connection-form .gb-btn-primary {
  flex: none;
  white-space: nowrap;
}
.gb-connection-form small:empty {
  display: none;
}
.gb-connection-form small:not(:empty) {
  width: 100%;
  font-size: 11.5px;
  color: var(--danger);
}

.gb-perm-cols {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
@media (max-width: 620px) {
  .gb-perm-cols { grid-template-columns: 1fr; }
}

.gb-box {
  background: var(--bg-deep);
  border: 1px solid var(--border);
  border-radius: 13px;
  padding: 11px 13px;
}

.gb-custom-prompt-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.gb-custom-prompt-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.gb-custom-prompt-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.gb-custom-prompt-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--ink);
}
.gb-custom-prompt-input {
  width: 100%;
  box-sizing: border-box;
  resize: vertical;
  min-height: 54px;
  padding: 6px 8px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--bg-elev);
  color: var(--ink);
  font-family: inherit;
  font-size: 12px;
  line-height: 1.4;
}
.gb-custom-prompt-save {
  padding: 2px 8px;
  font-size: 11px;
}
.gb-custom-prompt-hint {
  font-size: 11px;
  color: var(--ink-muted, var(--muted));
}
.gb-drawer-body > .gb-box:not(:first-child) {
  margin-top: 10px;
}
.gb-box > .gb-switch-row {
  padding: 0;
  margin: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}
.gb-box > .gb-switch-detail {
  margin: 6px 0 0;
}
.gb-box-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 10px;
}
.gb-box-danger { border-color: color-mix(in srgb, var(--danger) 30%, var(--border)); }

.gb-box-title {
  margin: 0 0 8px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--ink-muted);
}
.gb-box-danger .gb-box-title { color: var(--danger); }

.gb-prow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 0;
}
.gb-prow + .gb-prow { border-top: 1px solid var(--border); }
.gb-prow-info { min-width: 0; }
.gb-prow-name { font-size: 12.5px; font-weight: 520; color: var(--ink); }
.gb-prow-sub { font-size: 11px; color: var(--ink-muted); line-height: 1.35; }
.gb-prow-sub.warn { color: var(--danger); }

.gb-tri {
  display: inline-grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 2px;
  padding: 2px;
  border-radius: 999px;
  background: var(--bg);
  border: 1px solid var(--border);
  flex: none;
}

.gb-tri-btn {
  padding: 3px 8px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--ink-muted);
  font-size: 11px;
  font-weight: 500;
  transition: background-color 0.14s ease, color 0.14s ease;
}
.gb-tri-btn:hover:not(:disabled) { color: var(--ink); }
.gb-tri-btn[aria-checked="true"][data-v="allow"] { background: var(--ok-soft); color: var(--ok); font-weight: 600; }
.gb-tri-btn[aria-checked="true"][data-v="ask"] { background: var(--cobalt-soft); color: var(--cobalt-ink); font-weight: 600; }
.gb-tri-btn[aria-checked="true"][data-v="deny"] { background: var(--danger-soft); color: var(--danger); font-weight: 600; }

.gb-perm-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.gb-list-row {
  background: var(--bg-deep);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 10px 12px;
  margin-bottom: 8px;
}
.gb-list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 3px;
}
.gb-log-details { margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--border); }
.gb-log-details summary { cursor: pointer; font-size: 11.5px; color: var(--cobalt-ink); }
.gb-log-pre {
  margin: 6px 0 0;
  padding: 7px 9px;
  border-radius: 9px;
  background: var(--bg);
  border: 1px solid var(--border);
  font-family: var(--mono);
  font-size: 11px;
  max-height: 130px;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.gb-empty {
  text-align: center;
  padding: 20px 12px;
  color: var(--ink-muted);
  font-size: 12.5px;
}

`;
