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
  background: var(--cobalt-soft);
  color: var(--cobalt-ink);
  font-size: 11px;
  font-weight: 600;
  flex: none;
}

.gb-setup-title {
  font-size: 12.5px;
  font-weight: 560;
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
  border: 1px solid color-mix(in srgb, var(--cobalt) 38%, var(--border-strong));
  background: var(--cobalt-soft);
  color: var(--cobalt-ink);
  font-size: 11px;
  font-weight: 560;
  text-decoration: none;
  white-space: nowrap;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
.gb-setup-link:hover {
  background: color-mix(in srgb, var(--cobalt) 24%, transparent);
  border-color: color-mix(in srgb, var(--cobalt) 60%, var(--border-strong));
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
  background: var(--cobalt-soft);
  color: var(--cobalt-ink);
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
  border-color: var(--cobalt);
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
  background: var(--cobalt-soft);
  color: var(--cobalt-ink);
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

.gb-composer-ws-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 340px;
  min-height: 26px;
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elevated, var(--bg));
  color: var(--ink-muted);
  font: inherit;
  font-size: 12px;
  font-weight: 540;
  line-height: 1.45;
  cursor: pointer;
  pointer-events: auto;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.08);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  transition: transform 0.14s ease, border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.gb-composer-ws-badge:hover {
  transform: translateY(-1px);
  color: var(--ink);
  border-color: var(--cobalt-ink, var(--border-strong));
}

.gb-composer-ws-badge[data-non-default="true"] {
  background: rgba(245, 158, 11, 0.16);
  border-color: rgba(217, 119, 6, 0.55);
  color: #b45309;
  font-weight: 620;
  box-shadow: 0 2px 10px rgba(217, 119, 6, 0.16);
}

.gb-root[data-theme="dark"] .gb-composer-ws-badge[data-non-default="true"] {
  background: rgba(245, 158, 11, 0.2);
  border-color: rgba(251, 191, 36, 0.55);
  color: #fcd34d;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.28);
}

.gb-composer-ws-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex: none;
  background: currentColor;
  opacity: 0.72;
}

.gb-composer-ws-badge[data-non-default="true"] .gb-composer-ws-dot {
  opacity: 1;
}

.gb-composer-ws-wrap {
  position: relative;
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
}

.gb-composer-ws-menu {
  position: absolute;
  left: 0;
  bottom: calc(100% + 6px);
  min-width: 190px;
  max-width: 280px;
  max-height: 220px;
  overflow-y: auto;
  padding: 5px;
  border-radius: 12px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elevated, var(--bg));
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.16);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  display: flex;
  flex-direction: column;
  gap: 2px;
  pointer-events: auto;
}

.gb-root[data-theme="dark"] .gb-composer-ws-menu {
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.42);
}

.gb-composer-ws-item {
  width: 100%;
  border: 0;
  background: transparent;
  color: var(--ink);
  font: inherit;
  font-size: 12.5px;
  line-height: 1.4;
  padding: 6px 9px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.12s ease, color 0.12s ease;
}

.gb-composer-ws-item:hover:not(:disabled) {
  background: var(--bg-deep);
}

.gb-composer-ws-item[aria-selected="true"] {
  background: var(--cobalt-soft);
  color: var(--cobalt-ink);
  font-weight: 600;
}

.gb-composer-ws-item-main {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex: 1;
}

.gb-composer-ws-item-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gb-composer-ws-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  line-height: 1.45;
  padding-block: 1px;
}

`;
