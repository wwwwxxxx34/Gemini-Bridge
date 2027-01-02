// Overlay entry point: one isolated state and lifecycle per mount. See docs/ARCHITECTURE.md.
import { scanGeminiConsentCards } from "./consent_detector.js";
import { TurnProgressTracker } from "./turn_progress.js";
import { getLang, loadCachedLangPref, onLangChange, syncLangFromDashboard, t as tr } from "./i18n.js";
import { el, formatAction, formatRemaining, isHighRiskItem } from "./renderers.js";
import { svgIcon } from "./overlay_icons.js";
import { PAGE_CSS } from "./overlay_page_styles.js";
import { OVERLAY_CSS } from "./overlay_styles.js";
import { connectionNameForm } from "./overlay_helpers.js";
import { isEditableElement, isVisibleRect, findComposerPill, isHomeUrlPath, isAgentUrlPath } from "./overlay_page.js";
import {
  BUILTIN_GEMINI_APPS, normalizeConnectorName, isNonConnectorMenuText, parseMentionMenuItem,
  extractConnectorMenuCandidates, findComposerEditor, hasConnectorMentionInEditor,
  getEditorPlainText, isLexicalEditor, waitForStableEditor, insertLexicalBeforeInput,
  moveCaretToEnd, TICKET_MARKER, formatTicketMarker, ticketAddition, extractTicketTokens,
  fillChatTicketDraft, deactivateGeminiConnector, activateGeminiConnector,
} from "./overlay_connectors.js";
import {
  pickAutoWebConsentButton, isBridgeConsentCard, MODEL_REPLY_SELECTOR, parseFileCardsBlock,
  isCodeInModelReply, extractRevealableLocalPath, isExtensionContextInvalidated,
} from "./overlay_web_cards.js";
import { createWorkspace } from "./overlay_workspace.js";
import { createActions } from "./overlay_actions.js";
import { createApprovals } from "./overlay_approvals.js";
import { createControls } from "./overlay_controls.js";
import { createDrawer } from "./overlay_drawer.js";
import { createConsent } from "./overlay_consent.js";
import { createBar } from "./overlay_bar.js";
import { createProgress } from "./overlay_progress.js";
import { createFiles } from "./overlay_files.js";
import { createShuttle } from "./overlay_shuttle.js";

export {
  connectionNameForm, BUILTIN_GEMINI_APPS, parseMentionMenuItem,
  extractConnectorMenuCandidates, findComposerEditor, hasConnectorMentionInEditor,
  fillChatTicketDraft, deactivateGeminiConnector, activateGeminiConnector,
  pickAutoWebConsentButton, isBridgeConsentCard, parseFileCardsBlock, isCodeInModelReply,
  extractRevealableLocalPath, isExtensionContextInvalidated,
};

export function mountGeminiBridgeOverlay({ transport, theme = "dark", shadowMode = "closed" }) {
  const desktop = transport.mode === "desktop";
  const toolbarOnly = desktop && transport.toolbarOnly;
  // One per mount. Deferred callbacks and layout values must stay live across redraws.
  const live = {
    toolbarLayout: null,
    toolbarFlight: null,
    boundsFrame: 0,
    lastBounds: "",
    glowFadeTimer: null,
    islandHoverTimer: null,
    islandHovered: false,
    destroyed: false,
    homeDraftKey: null,
    pendingHomeTicket: null,
    get renderBottom() { return renderBottom; },
    get syncPolicySelection() { return syncPolicySelection; },
    get activeApprovals() { return activeApprovals; },
    get lastIsHomeMode() { return dock.lastIsHomeMode; },
    get cachedFound() { return dock.cachedFound; },
  };
  let connectorVersion = 0;
  let readingConnector = false;
  const state = {
    theme,
    dashboard: null,
    transportError: null,
    approvals: [],
    activities: [],
    activityNextCursor: null,
    loading: false,
    loadingMoreActivity: false,

    approvalIndex: 0,
    lastAnimatedApprovalId: null,
    cardMinimized: false,
    webConsentIndex: 0,
    webCardMinimized: false,
    lastAnimatedWebFp: null,
    diffExpandedIds: new Set(),
    decidingIds: new Set(),
    stoppingCallIds: new Set(),
    allowChoiceById: new Map(), // approvalId -> selected decision (e.g. "allow_similar" | "allow_all")
    allowMenuItemId: null, // 当前展开分裂放行菜单的审批 id

    drawerTab: null, // null | "settings" | "records" | "notes" | "setup"
    nameDrafts: new Map(),
    customPromptDrafts: new Map(),
    customPromptSaving: new Set(),
    moreSettingsOpen: false, // 每次打开设置卡片强制回到 false（默认只显示摘要）
    projectMenuOpen: false,
    islandExpanded: true, // 首页顶部灵动岛默认保持展开

    noteDraft: "",
    noteMode: "note",
    noteScope: "session", // "session" | "global"
    noteCid: "*",
    noteSubmitting: false,
    cancellingNoteIds: new Set(),
    sessionModeSaving: false,
    sessionProjectSaving: false,
    sessionProjectWriteVersion: 0,
    lastSyncedSessionKey: "",
    lastSyncedSessionProject: null,
    pendingSessionProject: null,
    lastAnimatedDrawerTab: null,

    // 风险勾选确认框状态：{ kind: "auto_all" | "skip_web", checked: boolean } | null
    riskConfirm: null,

    // 添加工作区表单状态：{ path: string, name: string, makeDefault: boolean, submitting: boolean, error: string } | null
    workspaceAddForm: null,
    // 移除工作区二次确认/提交状态
    removingProjectConfirmId: null,
    removingProjectId: null,

    preferredConnectionId: transport.preferredConnectionId ?? "",
    selectedConnectionId: "",
    selectedProjectId: "",
    policyDraft: null,
    policyBaseline: null,
    policyRevision: 0,
    policyDirty: false,
    policySaveState: "idle",
    policySaveMessage: "",
    policySaveCode: null,

    expandedLogIds: new Set(),

    // 是否自动跳过网页权限确认
    skipWebConsent: false,
    completionNotificationsEnabled: transport.completionNotificationsEnabled === true,
    // 有自定义进度条时按需隐藏 Gemini 原生思考/步骤区（默认开启，纯聊天自动保留原生）
    replaceNativeSteps: transport.replaceNativeSteps !== false,
    // 整盘访问（盘符根项目）放行开关状态：开启需二次确认，切换请求进行中时置 saving
    driveRootsConfirm: false,
    driveRootsSaving: false,
    // Gemini 网页 @ 菜单挂载的目标 MCP 连接名称（空字符串表示回退至 transport.defaultConnectorName）
    connectorName: "",
    connectorNameDraft: "",
    activatingConnector: false,
    composerWsMenuOpen: false,
    connectorDraftActive: false, // 当前输入框内是否实时挂载着目标芯片
    activatedChatPaths: new Set(), // 当前已挂载过工具的会话路径（持久化至 localStorage）
    deactivatedChatPaths: new Set(), // 主动取消激活的会话路径（持久化至 localStorage，覆盖后端会话记录兜底）
    pendingHomeActivatedAt: 0, // 首页激活后等待首条消息跳转到具体会话时承接状态
    connectorPicker: null, // { candidates: string[], draft: string, error: string } | null
    detectedConsentCards: [],
    handledCardEls: new WeakSet(),
    revealedCardEls: new WeakSet(), // 用户主动点「显示原卡」时临时解除隐藏
    handledFingerprints: new Map(), // fingerprint -> timestamp（短冷却防框架重绘连点，不永久拉黑后续新卡片）
    // MCP 调用实时侦测状态（后端审批执行 + 单查询 activeCalls/lastToolCall + 网页工具调用 DOM）
    activitySeeded: false,
    seenActivityIds: new Set(),
    lastToolCallSeeded: false,
    seenToolCallIds: new Set(),
    recentMcpCall: null, // { action, risk, sessionPath, until }
    domMcpCalling: false,
    glowActiveSince: 0,
    lastGlowMeta: null, // { mode, risk }
    glowFade: null, // { mode, risk, startedAt }
    activateMorph: null, // { startedAt, durationMs }
    noteCountDisplay: null, // number | null（用于消息数字逐格递减动画）
    noteCountTone: "cobalt",
    noteCountTickAt: 0,
    dotAbsorbUntil: 0,
    toast: null,
  };

  let unsubLangChange = onLangChange(() => {
    if (!live.destroyed) renderAll();
  });
  if (transport.mode === "extension") {
    loadCachedLangPref().then(() => {
      if (!live.destroyed) renderAll();
    });
  }
  let unsubSkipStorage = null;
  if (typeof transport.getSkipWebConsent === "function") {
    Promise.resolve(transport.getSkipWebConsent())
      .then((enabled) => {
        if (live.destroyed) return;
        const nextVal = Boolean(enabled);
        if (nextVal !== state.skipWebConsent) {
          state.skipWebConsent = nextVal;
          if (nextVal) state.handledFingerprints.clear();
          renderTop();
          scanWebConsent();
        }
      })
      .catch(() => {});
  } else if (transport.mode !== "extension") {
    try {
      state.skipWebConsent = localStorage.getItem("gemini_bridge_skip_web_consent_v2") === "1";
    } catch {}
  }
  if (typeof transport.onSkipWebConsentChange === "function") {
    unsubSkipStorage = transport.onSkipWebConsentChange((nextVal) => {
      if (live.destroyed) return;
      const enabled = Boolean(nextVal);
      if (enabled === state.skipWebConsent) return;
      state.skipWebConsent = enabled;
      if (enabled) state.handledFingerprints.clear();
      renderTop();
      renderBottom();
      scanWebConsent();
    });
  }

  let unsubReplaceNativeSteps = null;
  if (typeof transport.getReplaceNativeSteps === "function") {
    Promise.resolve(transport.getReplaceNativeSteps())
      .then((enabled) => {
        if (live.destroyed) return;
        const nextVal = enabled !== false;
        if (nextVal !== state.replaceNativeSteps) {
          state.replaceNativeSteps = nextVal;
          renderTop();
          syncInlineProgressCard(true);
        }
      })
      .catch(() => {});
  } else if (transport.mode !== "extension" && typeof transport.replaceNativeSteps !== "boolean") {
    try {
      const saved = localStorage.getItem("gemini_bridge_replace_native_steps_v1");
      if (saved === "0") state.replaceNativeSteps = false;
      else if (saved === "1") state.replaceNativeSteps = true;
    } catch {}
  }
  if (typeof transport.onReplaceNativeStepsChange === "function") {
    unsubReplaceNativeSteps = transport.onReplaceNativeStepsChange((nextVal) => {
      if (live.destroyed) return;
      const enabled = nextVal !== false;
      if (enabled === state.replaceNativeSteps) return;
      state.replaceNativeSteps = enabled;
      renderTop();
      syncInlineProgressCard(true);
    });
  }

  const defaultConnectorName = normalizeConnectorName(transport.defaultConnectorName || "Gemini Bridge") || "Gemini Bridge";
  state.connectorNameDraft = defaultConnectorName;

  function effectiveConnectorName() {
    const cleaned = normalizeConnectorName(state.connectorName);
    if (cleaned && !isNonConnectorMenuText(cleaned)) return cleaned;
    return defaultConnectorName;
  }

  function setConnectorName(nextName) {
    const previousName = effectiveConnectorName();
    const raw = normalizeConnectorName(nextName);
    const cleaned = isNonConnectorMenuText(raw) ? "" : raw;
    state.connectorName = cleaned;
    state.connectorNameDraft = cleaned || defaultConnectorName;
    if (typeof transport.setConnectorName === "function") {
      Promise.resolve(transport.setConnectorName(cleaned)).catch(() => {});
    } else if (transport.mode !== "extension") {
      try {
        localStorage.setItem("gemini_bridge_connector_name", cleaned);
      } catch {}
    }
    if (!desktop && effectiveConnectorName() !== previousName) scanWebConsent();
  }

  let unsubConnectorStorage = null;
  if (typeof transport.getConnectorName === "function") {
    Promise.resolve(transport.getConnectorName())
      .then((saved) => {
        if (live.destroyed) return;
        const raw = normalizeConnectorName(saved);
        const cleaned = isNonConnectorMenuText(raw) ? "" : raw;
        if (raw && !cleaned && typeof transport.setConnectorName === "function") {
          Promise.resolve(transport.setConnectorName("")).catch(() => {});
        }
        if (cleaned !== state.connectorName) {
          state.connectorName = cleaned;
          state.connectorNameDraft = cleaned || defaultConnectorName;
          scanWebConsent();
          renderTop();
          renderBottom();
        }
      })
      .catch(() => {});
  } else if (transport.mode !== "extension") {
    try {
      const saved = normalizeConnectorName(localStorage.getItem("gemini_bridge_connector_name") || "");
      state.connectorName = saved;
      state.connectorNameDraft = saved || defaultConnectorName;
    } catch {}
  }
  if (typeof transport.onConnectorNameChange === "function") {
    unsubConnectorStorage = transport.onConnectorNameChange((nextVal) => {
      if (live.destroyed) return;
      const cleaned = normalizeConnectorName(nextVal);
      if (cleaned === state.connectorName) return;
      state.connectorName = cleaned;
      state.connectorNameDraft = cleaned || defaultConnectorName;
      scanWebConsent();
      renderTop();
      renderBottom();
    });
  }

  if (toolbarOnly && !unsubConnectorStorage) {
    const onStorage = (e) => {
      if (live.destroyed) return;
      if (e.key === "gb.desktop.connection") {
        state.preferredConnectionId = e.newValue || "";
        state.selectedConnectionId = "";
        syncPolicySelection(true);
        renderBottom();
        return;
      }
      if (e.key !== "gemini_bridge_connector_name") return;
      state.connectorName = normalizeConnectorName(e.newValue || "");
      state.connectorDraftActive = false;
      connectorVersion++;
      renderBottom();
      readDesktopConnector();
    };
    window.addEventListener("storage", onStorage);
    unsubConnectorStorage = () => window.removeEventListener("storage", onStorage);
  }

  // 注入轻量接管隐藏样式：被正上方流光卡片接管的原卡直接不占位置，点击瞬间离屏实体盒确保事件生效；
  // 一键激活工具期间临时静默隐藏原生 @ 菜单（保留几何与点击性，肉眼零闪烁）；
  // 回复内本机路径旁轻量「打开位置」小图标按钮样式（深浅色通用，不干扰正文选中复制）
  let hijackStyle = document.getElementById("gemini-bridge-hijack-style");
  if (!hijackStyle) {
    hijackStyle = document.createElement("style");
    hijackStyle.id = "gemini-bridge-hijack-style";
    hijackStyle.textContent = PAGE_CSS;
    (document.head || document.documentElement).append(hijackStyle);
  }

  const overlayInstanceId = `gb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    if (typeof CustomEvent === "function" && typeof document.dispatchEvent === "function") {
      document.dispatchEvent(new CustomEvent("gemini-bridge:overlay-replace", { detail: { instanceId: overlayInstanceId } }));
    }
  } catch {}
  for (const staleHost of [...document.querySelectorAll("[data-gemini-bridge-host]")]) {
    staleHost.remove();
  }

  const topHost = document.createElement("div");
  topHost.setAttribute("data-gemini-bridge-host", "top");
  const bottomHost = document.createElement("div");
  bottomHost.setAttribute("data-gemini-bridge-host", "bottom");
  const badgeHost = !desktop && !toolbarOnly && !transport.reviewOnly ? document.createElement("div") : null;
  if (badgeHost) badgeHost.setAttribute("data-gemini-bridge-host", "composer-badge");

  const topShadow = topHost.attachShadow({ mode: shadowMode });
  const bottomShadow = bottomHost.attachShadow({ mode: shadowMode });
  const badgeShadow = badgeHost ? badgeHost.attachShadow({ mode: shadowMode }) : null;

  if (transport.reviewOnly) topHost.setAttribute("data-review-only", "");
  const topStyle = document.createElement("style");
  topStyle.textContent = OVERLAY_CSS;
  const bottomStyle = document.createElement("style");
  bottomStyle.textContent = OVERLAY_CSS;
  const badgeStyle = badgeShadow ? document.createElement("style") : null;
  if (badgeStyle) badgeStyle.textContent = OVERLAY_CSS;
  if (desktop && !toolbarOnly) {
    topStyle.textContent += `
      .gb-drawer, .gb-approval, .gb-approval-ring, .gb-approval-body {
        border-radius: 0 !important;
        box-shadow: none !important;
      }
      .gb-drawer {
        border: 0 !important;
        background: transparent !important;
      }
      .gb-approval {
        padding: 0 !important;
      }
      .gb-approval-halo, .gb-approval-ring {
        display: none !important;
      }
      .gb-approval-body {
        background: transparent !important;
      }
    `;
  }
  if (toolbarOnly) {
    bottomHost.style.visibility = "hidden";
    bottomStyle.textContent += `
      .gb-root .gb-bar-left {overflow:hidden}
      .gb-root .gb-brand-pill[role="button"] {cursor:pointer}
      .gb-root .gb-island-extra .gb-bar-btn-text-cap {max-width:90px}
      .gb-toolbar-message {overflow:hidden;text-overflow:ellipsis;color:var(--danger)}
      .gb-toolbar-message[data-tone="ok"] {color:var(--ok)}
      @media(max-width:440px) {
        .gb-bar .gb-bar-btn-text-cap,.gb-bar-records-hint {display:none}
        .gb-root .gb-bar-right {gap:0}
      }
      @media(max-width:320px) {
        .gb-root .gb-bar-shell .gb-bar {padding-inline:6px;gap:2px}
        .gb-root .gb-bar-btn {padding-inline:4px}
      }
    `;
  }

  const topRoot = el("div", { class: "gb-root", "data-theme": state.theme });
  const bottomRoot = el("div", { class: "gb-root", "data-theme": state.theme });
  const badgeRoot = badgeShadow ? el("div", { class: "gb-root", "data-theme": state.theme }) : null;
  document.documentElement?.setAttribute?.("data-gb-theme", state.theme);
  const particleLayer = el("div", { class: "gb-particle-layer", "aria-hidden": "true" });

  topShadow.append(topStyle, topRoot);
  bottomShadow.append(bottomStyle, bottomRoot);
  if (badgeShadow && badgeStyle && badgeRoot) badgeShadow.append(badgeStyle, badgeRoot);

  if (toolbarOnly && transport.moveAnchor) {
    // Screen coordinates remain stable as the host moves under the pointer.
    // Capture only after crossing the threshold so a records click stays a click.
    let drag = null;
    let suppressClick = false;
    bottomRoot.addEventListener("pointerdown", event => {
      suppressClick = false;
      if (event.button !== 0 || event.target?.closest?.("button") || !event.isPrimary) return;
      drag = { id: event.pointerId, x: event.screenX, y: event.screenY, moving: false };
    });
    bottomRoot.addEventListener("pointermove", event => {
      if (!drag || event.pointerId !== drag.id || !(event.buttons & 1)) return;
      const dx = event.screenX - drag.x, dy = event.screenY - drag.y;
      if (!drag.moving && Math.hypot(dx, dy) < 4) return;
      if (!drag.moving) {
        bottomRoot.setPointerCapture(event.pointerId);
        drag.moving = true;
        suppressClick = true;
      }
      drag.x = event.screenX;
      drag.y = event.screenY;
      if (dx || dy) transport.moveAnchor(dx, dy, false);
    });
    const finish = event => {
      if (!drag || event.pointerId !== drag.id) return;
      if (drag.moving) transport.moveAnchor(0, 0, true);
      drag = null;
    };
    bottomRoot.addEventListener("pointerup", finish);
    bottomRoot.addEventListener("pointercancel", finish);
    bottomRoot.addEventListener("lostpointercapture", finish);
    bottomRoot.addEventListener("click", event => {
      if (suppressClick && event.detail) event.stopPropagation();
      suppressClick = false;
    }, true);
  }

  // 阻止浮窗内输入框按键继续向宿主页冒泡（防止关闭态 Shadow DOM 触发宿主页快捷键抢焦点）
  const isolateEditableKeys = (rootNode) => {
    if (!rootNode?.addEventListener) return;
    const stopIfEditable = (ev) => {
      const path = typeof ev.composedPath === "function" ? ev.composedPath() : [ev.target];
      if (path.some(isEditableElement)) {
        ev.stopPropagation?.();
      }
    };
    rootNode.addEventListener("keydown", stopIfEditable);
    rootNode.addEventListener("keypress", stopIfEditable);
    rootNode.addEventListener("keyup", stopIfEditable);
  };
  isolateEditableKeys(topRoot);
  isolateEditableKeys(bottomRoot);

  let toastTimer = null;
  let pollTimer = null;
  let liveTimer = null;
  let countdownTimer = null;
  let recentCallTimer = null;
  let recentCallFadeTimer = null;
  let activateMorphTimer = null;
  let noteDecrementTimer = null;
  let dotAbsorbTimer = null;

  function applyIslandCompactInPlace(compact) {
    const curBar = bottomRoot.querySelector(".gb-bar");
    const extraEl = curBar?.querySelector(".gb-island-extra");
    if (!curBar || !extraEl || curBar.getAttribute("data-island") !== "true") return false;
    curBar.setAttribute("data-island-compact", String(compact));
    curBar.setAttribute("aria-expanded", String(!compact));
    curBar.setAttribute("aria-label", compact ? tr("overlay.barAriaCompact") : tr("overlay.barAria"));
    if (compact) {
      curBar.setAttribute("role", "button");
      curBar.setAttribute("tabindex", "0");
    } else {
      curBar.removeAttribute("role");
      curBar.removeAttribute("tabindex");
    }
    extraEl.setAttribute("aria-hidden", String(compact));
    return true;
  }

  function setIslandExpanded(nextExpanded) {
    const val = Boolean(nextExpanded);
    if (state.islandExpanded === val) return;
    state.islandExpanded = val;
    const islandMode = !dock.cachedFound?.explicit && dock.lastIsHomeMode;
    if (islandMode && !shuttleState.active && !hasUrgentIslandActivityNow()) {
      if (applyIslandCompactInPlace(!val)) {
        syncAnchors(false);
        return;
      }
    }
    renderBottom();
  }

  const onIslandMouseEnter = () => {
    live.islandHovered = true;
    if (live.destroyed || !dock.lastIsHomeMode || dock.cachedFound?.explicit || shuttleState.active) return;
    clearTimeout(live.islandHoverTimer);
    live.islandHoverTimer = setTimeout(() => {
      if (live.destroyed || !dock.lastIsHomeMode || state.islandExpanded) return;
      setIslandExpanded(true);
    }, 80);
  };
  const onIslandMouseLeave = () => {
    live.islandHovered = false;
    clearTimeout(live.islandHoverTimer);
  };
  bottomRoot.addEventListener("mouseenter", onIslandMouseEnter);
  bottomRoot.addEventListener("mouseleave", onIslandMouseLeave);

  function showToast(text, tone = "info") {
    state.toast = { text, tone };
    if (toolbarOnly) renderBottom();
    else renderTop();
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (live.destroyed) return;
      state.toast = null;
      if (toolbarOnly) renderBottom();
      else renderTop();
    }, 3000);
  }

  function setTheme(nextTheme) {
    state.theme = nextTheme;
    topRoot.setAttribute("data-theme", nextTheme);
    bottomRoot.setAttribute("data-theme", nextTheme);
    if (badgeRoot) badgeRoot.setAttribute("data-theme", nextTheme);
    document.documentElement?.setAttribute?.("data-gb-theme", nextTheme);
  }

  function setSkipWebConsent(enabled) {
    state.skipWebConsent = Boolean(enabled);
    if (state.skipWebConsent) state.handledFingerprints.clear();
    if (typeof transport.setSkipWebConsent === "function") {
      Promise.resolve(transport.setSkipWebConsent(state.skipWebConsent)).catch(() => {});
    } else if (transport.mode !== "extension") {
      try {
        localStorage.setItem("gemini_bridge_skip_web_consent_v2", state.skipWebConsent ? "1" : "0");
      } catch {}
    }
    scanWebConsent();
  }

  function setReplaceNativeSteps(enabled) {
    state.replaceNativeSteps = Boolean(enabled);
    if (typeof transport.setReplaceNativeSteps === "function") {
      Promise.resolve(transport.setReplaceNativeSteps(state.replaceNativeSteps)).catch(() => {});
    } else if (transport.mode !== "extension") {
      try {
        localStorage.setItem("gemini_bridge_replace_native_steps_v1", state.replaceNativeSteps ? "1" : "0");
      } catch {}
    }
    syncInlineProgressCard(true);
    renderTop();
  }

  function closeDrawerWithSmoothIsland() {
    if (desktop) return;
    state.drawerTab = null;
    state.moreSettingsOpen = false;
    state.projectMenuOpen = false;
    state.riskConfirm = null;
    state.driveRootsConfirm = false;
    state.workspaceAddForm = null;
    state.removingProjectConfirmId = null;
    state.connectorPicker = null;
    renderAll();
  }

  function closePopupsAfterActivation({ keepConnectorPicker = false } = {}) {
    if (desktop) return;
    let wsMenuClosed = false;
    if (state.composerWsMenuOpen) {
      state.composerWsMenuOpen = false;
      wsMenuClosed = true;
    }
    if (state.drawerTab) {
      const savedPicker = keepConnectorPicker ? state.connectorPicker : null;
      closeDrawerWithSmoothIsland();
      if (savedPicker) {
        state.connectorPicker = savedPicker;
        renderTop();
      }
      wsMenuClosed = false;
    } else if (!keepConnectorPicker && state.connectorPicker) {
      state.connectorPicker = null;
      renderAll();
      wsMenuClosed = false;
    }
    if (wsMenuClosed) {
      renderComposerWorkspaceBadge();
    }
  }

  function openOrToggleDrawer(tab) {
    if (toolbarOnly) return transport.openTab(tab);
    state.confirmDesktopAuth = null;
    if (desktop && tab === "setup") {
      transport.openService?.();
      return;
    }
    if (state.drawerTab === tab) {
      closeDrawerWithSmoothIsland();
      return;
    }
    state.drawerTab = tab;
    // 每次打开设置卡片一律默认显示摘要！
    state.moreSettingsOpen = false;
    state.projectMenuOpen = false;
    state.riskConfirm = null;
    state.driveRootsConfirm = false;
    state.workspaceAddForm = null;
    state.removingProjectConfirmId = null;
    state.connectorPicker = null;
    if (tab === "records" || tab === "notes") {
      refreshAll(false, true);
    }
    renderAll();
  }

  const ACTIVATED_PATHS_KEY = "gemini_bridge_activated_paths_v1";
  const DEACTIVATED_PATHS_KEY = "gemini_bridge_deactivated_paths_v1";
  // 新版对话用本地化的作者标签标记轮次。只认完整标签，不能把模型引用的编号当成用户凭证。
  const userTurnLabel = /^(?:[你您](?:\s*\(\s*第\s*\d+\s*[轮輪]\s*\))?|You(?:\s*\(\s*Turn\s+\d+\s*\))?)$/i;
  function allUserTurns(doc = document) {
    const turns = [];
    const selector = 'user-query, [data-message-author-role="user"], [data-test-id="user-query"], section[aria-label]';
    for (const node of doc.querySelectorAll(selector)) {
      if (node.closest(MODEL_REPLY_SELECTOR)) continue;
      if (node.tagName === "SECTION" && node.getAttribute("data-message-author-role") !== "user" &&
          node.getAttribute("data-test-id") !== "user-query") {
        if (!node.closest("article")) continue;
        const label = node.getAttribute("aria-label").normalize("NFKC").trim();
        if (!userTurnLabel.test(label)) continue;
      }
      // 新旧标记可能嵌套，同一条消息只计一次。
      if (!turns.at(-1)?.contains(node)) turns.push(node);
    }
    return turns;
  }
  function findExistingTicketInUserTurns(turns = allUserTurns()) {
    for (const turn of turns) {
      const token = extractTicketTokens(turn?.textContent || "")[0];
      if (token) return token;
    }
    return undefined;
  }
  function bindSentHomeTicket(pathname) {
    const pending = live.pendingHomeTicket;
    if (!pending || isHomeUrlPath(pathname)) return;
    if ((pending.expires && Date.now() > pending.expires) || !/^\/(?:u\/\d+\/)?app\/[\w-]+$/.test(pathname) ||
        (pending.path && pending.path !== pathname)) {
      live.pendingHomeTicket = null;
      return;
    }
    pending.path = pathname;
    pending.expires ??= Date.now() + 30000;
    const turns = allUserTurns();
    const matched = turns.some((turn) => {
      const txt = turn?.textContent || "";
      return txt.includes(pending.marker) || extractTicketTokens(txt).some((t) => t.toLowerCase() === pending.token.toLowerCase());
    });
    if (!matched) {
      return;
    }
    if (pending.binding || (pending.retryAfter && Date.now() < pending.retryAfter)) return;
    pending.binding = true;
    // Bind only if the user's sent message contains this tab's pending ticket.
    // Clear pendingHomeTicket only after backend confirmation so transient failures can retry.
    transport.chatTicket(pending.cid, pathname, pending.token)
      .then((claimed) => {
        const claimedProject = claimed?.project ?? pending.project ?? null;
        if (claimedProject || claimed?.mode) {
          rememberSessionProject({
            cid: pending.cid,
            path: pathname,
            project: claimedProject,
            mode: claimed?.mode ?? null,
          });
        }
        if (live.pendingHomeTicket === pending) live.pendingHomeTicket = null;
        if (!live.destroyed) refreshAll(false, true);
      })
      .catch(() => {
        pending.binding = false;
        pending.retryAfter = Date.now() + 2000;
      });
  }
  async function fillCurrentChatTicket(...args) {
    if (state.sessionProjectSaving) throw new Error(tr("overlay.errSessionProjectFailed"));
    state.sessionProjectSaving = true;
    renderTop();
    try {
      await fillCurrentChatTicketLocked(...args);
    } finally {
      state.sessionProjectSaving = false;
      if (!live.destroyed) renderTop();
    }
  }

  async function fillCurrentChatTicketLocked(pathname, cid, fallbackDraftToken = null, { headerMode = false, mention = "" } = {}) {
    const editor = findComposerEditor(document, dock.cachedFound?.pill || null);
    if (!editor || !cid) throw new Error(tr("overlay.errSelectConnAndEditor"));
    const lexical = isLexicalEditor(editor);
    const assertCurrentEditor = () => {
      if (location.pathname !== pathname || live.destroyed) throw new Error(tr("overlay.errChatSwitched"));
      if (cid !== state.selectedConnectionId || !editor.isConnected ||
          editor !== findComposerEditor(document, dock.cachedFound?.pill || null)) {
        throw new Error(tr("overlay.errChatOrEditorSwitched"));
      }
      if (lexical && mention && !hasConnectorMentionInEditor(editor, mention)) {
        throw new Error(tr("overlay.errCannotInsert"));
      }
    };
    let key = pathname;
    let draftToken;
    let reply;
    if (isHomeUrlPath(pathname)) {
      live.homeDraftKey ??= "draft:" + crypto.randomUUID();
      key = live.homeDraftKey;
      draftToken = extractTicketTokens(getEditorPlainText(editor))[0] || fallbackDraftToken || undefined;
    } else if (!isAgentUrlPath(pathname)) {
      reply = await transport.chatTicket(cid, key, null, true);
      assertCurrentEditor();
      if (!reply.sessionToken) {
        const turns = allUserTurns();
        if (turns.length === 0) throw new Error(tr("overlay.errWaitHistory"));
        draftToken = findExistingTicketInUserTurns(turns);
      }
    }
    // /agent 是账号下唯一的常驻会话。直接按原路径取回或签发，不依赖普通聊天的历史节点。
    if (!reply?.sessionToken) reply = await transport.chatTicket(cid, key, draftToken);
    assertCurrentEditor();
    let effectiveProject = reply?.project || null;
    const pending = state.pendingSessionProject;
    if (
      pending?.cid === cid &&
      pending.path === pathname &&
      state.dashboard?.projects?.some((p) => p.id === pending.project)
    ) {
      if (effectiveProject !== pending.project) {
        if (!canBindSessionProject()) throw new Error(tr("overlay.errSessionProjectFailed"));
        const updated = await transport.setSessionProject(cid, key, pending.project);
        rememberSessionProject(updated);
        effectiveProject = updated?.project || pending.project;
      }
      assertCurrentEditor();
      if (state.pendingSessionProject === pending) state.pendingSessionProject = null;
    }
    if (lexical) {
      // 先把选区从菜单/工具栏交还给编辑器，让 Lexical 同步光标，再重新核对会话。
      moveCaretToEnd(editor, document);
      const ready = await waitForStableEditor(editor, () => !document.activeElement || document.activeElement === editor);
      assertCurrentEditor();
      if (!ready) throw new Error(tr("overlay.errCannotInsert"));
    }
    const resolveActiveCustomPrompt = () => {
      const prompts = state.dashboard?.customPrompts;
      if (!prompts || typeof prompts !== "object") return "";
      const projectMap = prompts.projects && typeof prompts.projects === "object" ? prompts.projects : {};
      const defaultProjectId = state.dashboard?.projects?.find((p) => p.isDefault)?.id || null;
      const effectiveProjectId = effectiveProject || defaultProjectId || null;
      if (effectiveProjectId) {
        const projectText = typeof projectMap[effectiveProjectId] === "string" ? projectMap[effectiveProjectId].trim() : "";
        if (projectText) return projectText;
      }
      return typeof prompts.global === "string" ? prompts.global.trim() : "";
    };
    const customText = resolveActiveCustomPrompt();
    const before = lexical ? getEditorPlainText(editor) : "";
    fillChatTicketDraft(editor, reply.sessionToken, document, { headerMode, customText });
    if (lexical) {
      const containsTicket = (text) => {
        const tokens = extractTicketTokens(text);
        return tokens.length === 1 && tokens[0].toLowerCase() === reply.sessionToken.toLowerCase();
      };
      let written = await waitForStableEditor(editor, containsTicket);
      assertCurrentEditor();
      // 有的粘贴处理器取消了事件却没写入。仅在原草稿和焦点都没变时重试一次，不重复签发。
      if (!written && document.activeElement === editor && document.getSelection?.()?.isCollapsed &&
          getEditorPlainText(editor) === before &&
          !extractTicketTokens(before).length) {
        const addition = ticketAddition(before, reply.sessionToken, headerMode, customText);
        if (insertLexicalBeforeInput(editor, document, addition)) {
          written = await waitForStableEditor(editor, containsTicket);
          assertCurrentEditor();
        }
      }
      if (!written) throw new Error(tr("overlay.errCannotInsert"));
    }
    if (isHomeUrlPath(pathname)) {
      const pendingProject = effectiveProject || state.pendingSessionProject?.project || state.selectedProjectId || null;
      live.pendingHomeTicket = {
        cid,
        token: reply.sessionToken,
        marker: formatTicketMarker(reply.sessionToken),
        project: pendingProject,
      };
    }
    showToast(tr("overlay.toastTokenFilled"), "ok");
    closePopupsAfterActivation({ keepConnectorPicker: true });
    renderComposerWorkspaceBadge();
    refreshAll(false, true);
  }
  function loadPathSet(key, targetSet, fallbackStorage = null) {
    try {
      const raw = globalThis.localStorage?.getItem(key) ?? fallbackStorage?.getItem?.(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const p of parsed) {
            if (typeof p === "string" && p.startsWith("/")) targetSet.add(p);
          }
        }
      }
    } catch {}
  }
  loadPathSet(ACTIVATED_PATHS_KEY, state.activatedChatPaths, globalThis.sessionStorage);
  loadPathSet(DEACTIVATED_PATHS_KEY, state.deactivatedChatPaths);
  for (const p of state.deactivatedChatPaths) {
    state.activatedChatPaths.delete(p);
  }

  function persistPathSet(key, targetSet, maxItems = 100) {
    try {
      const arr = [...targetSet].slice(-maxItems);
      globalThis.localStorage?.setItem(key, JSON.stringify(arr));
    } catch {}
  }

  function markChatPathActivated(pathname) {
    if (!pathname || isHomeUrlPath(pathname)) return;
    if (state.deactivatedChatPaths.delete(pathname)) {
      persistPathSet(DEACTIVATED_PATHS_KEY, state.deactivatedChatPaths);
    }
    if (!state.activatedChatPaths.has(pathname)) {
      state.activatedChatPaths.add(pathname);
      persistPathSet(ACTIVATED_PATHS_KEY, state.activatedChatPaths);
    }
  }

  function unmarkChatPathActivated(pathname) {
    if (!pathname) return;
    if (!isHomeUrlPath(pathname) && !state.deactivatedChatPaths.has(pathname)) {
      state.deactivatedChatPaths.add(pathname);
      persistPathSet(DEACTIVATED_PATHS_KEY, state.deactivatedChatPaths);
    }
    if (state.activatedChatPaths.delete(pathname)) {
      persistPathSet(ACTIVATED_PATHS_KEY, state.activatedChatPaths);
    }
  }

  function hasSentConnectorInChat(doc, targetName) {
    if (!doc?.querySelectorAll) return false;
    const turns = allUserTurns(doc);
    if (!turns || turns.length === 0) return false;
    const wanted = normalizeConnectorName(targetName).toLowerCase();
    for (const turn of turns) {
      const txt = String(turn?.textContent ?? "");
      if (txt) {
        if (TICKET_MARKER.test(txt)) {
          TICKET_MARKER.lastIndex = 0;
          return true;
        }
        TICKET_MARKER.lastIndex = 0;
      }
      if (wanted && hasConnectorMentionInEditor(turn, wanted)) return true;
    }
    return false;
  }

  function isConnectorActiveNow() {
    if (toolbarOnly) return state.connectorDraftActive;
    if (state.connectorDraftActive) return true;
    const curPath = location.pathname || "/";
    if (!isHomeUrlPath(curPath)) {
      if (state.activatedChatPaths.has(curPath)) return true;
      if (!state.deactivatedChatPaths.has(curPath)) {
        if (currentChatSession()) return true;
        if (hasSentConnectorInChat(document, effectiveConnectorName())) {
          return true;
        }
      }
    }
    return false;
  }

  function commitPendingDraftActivation() {
    if (!state.connectorDraftActive) return;
    const curPath = location.pathname || "/";
    if (isHomeUrlPath(curPath)) {
      state.pendingHomeActivatedAt = Date.now();
    } else {
      markChatPathActivated(curPath);
    }
  }

  const ACTIVATE_MORPH_MS = 1150;

  function prefersReducedMotion() {
    try {
      return Boolean(globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
    } catch {
      return false;
    }
  }

  function triggerActivateMorph() {
    if (prefersReducedMotion()) return;
    state.activateMorph = { startedAt: performance.now(), durationMs: ACTIVATE_MORPH_MS };
    clearTimeout(activateMorphTimer);
    activateMorphTimer = setTimeout(() => {
      state.activateMorph = null;
      activateMorphTimer = null;
      if (!live.destroyed) renderBottom(true);
    }, ACTIVATE_MORPH_MS + 40);
  }

  function triggerDotAbsorbFlash() {
    if (live.destroyed || prefersReducedMotion()) return;
    state.dotAbsorbUntil = performance.now() + 620;
    clearTimeout(dotAbsorbTimer);
    dotAbsorbTimer = setTimeout(() => {
      state.dotAbsorbUntil = 0;
      dotAbsorbTimer = null;
      if (!live.destroyed) renderBottom(true);
    }, 640);
    renderBottom(true);
  }

  function launchNoteParticlesToDot(tone = "cobalt") {
    if (live.destroyed || prefersReducedMotion()) return;
    const notesBtn = bottomRoot.querySelector('[data-action="open-notes"]');
    const dotEl = bottomRoot.querySelector(".gb-dot");
    if (!notesBtn || !dotEl) return;
    const hostRect = bottomHost.getBoundingClientRect?.();
    const srcRect = notesBtn.getBoundingClientRect?.();
    const dstRect = dotEl.getBoundingClientRect?.();
    if (
      !hostRect ||
      !srcRect ||
      !dstRect ||
      hostRect.width <= 0 ||
      srcRect.width <= 0 ||
      dstRect.width <= 0
    ) {
      return;
    }
    const sx = srcRect.left + srcRect.width / 2 - hostRect.left;
    const sy = srcRect.top + srcRect.height / 2 - hostRect.top;
    const tx = dstRect.left + dstRect.width / 2 - hostRect.left;
    const ty = dstRect.top + dstRect.height / 2 - hostRect.top;
    const dist = Math.hypot(tx - sx, ty - sy);
    if (!Number.isFinite(dist) || dist < 12) return;

    const count = 7;
    let maxEndMs = 0;
    for (let i = 0; i < count; i++) {
      const size = 2.6 + (i % 3) * 0.7;
      const angle = ((i / count) * Math.PI * 2) - 0.6;
      const burstR = 8 + (i % 3) * 4.5;
      const bx = sx + Math.cos(angle) * burstR;
      const by = sy + Math.sin(angle) * burstR;
      const arcLift = (i % 2 === 0 ? -1 : 1) * (10 + (i % 3) * 5);
      const mx = (sx + tx) * 0.5 + (i - 3) * 6;
      const my = (sy + ty) * 0.5 + arcLift;
      const delay = i * 42;
      const dur = 860 + (i % 3) * 85;
      if (delay + dur > maxEndMs) maxEndMs = delay + dur;

      const p = el("span", {
        class: "gb-note-particle",
        "data-tone": tone === "warn" ? "warn" : "cobalt",
      });
      p.style.width = `${size}px`;
      p.style.height = `${size}px`;
      p.style.setProperty("--sx", `${(sx - size / 2).toFixed(1)}px`);
      p.style.setProperty("--sy", `${(sy - size / 2).toFixed(1)}px`);
      p.style.setProperty("--bx", `${(bx - size / 2).toFixed(1)}px`);
      p.style.setProperty("--by", `${(by - size / 2).toFixed(1)}px`);
      p.style.setProperty("--mx", `${(mx - size / 2).toFixed(1)}px`);
      p.style.setProperty("--my", `${(my - size / 2).toFixed(1)}px`);
      p.style.setProperty("--tx", `${(tx - size / 2).toFixed(1)}px`);
      p.style.setProperty("--ty", `${(ty - size / 2).toFixed(1)}px`);
      p.style.setProperty("--delay", `${delay}ms`);
      p.style.setProperty("--dur", `${dur}ms`);
      particleLayer.append(p);
      setTimeout(() => p.remove(), delay + dur + 80);
    }
    setTimeout(() => triggerDotAbsorbFlash(), Math.max(420, maxEndMs - 140));
  }

  function syncNoteCountDisplay(actualCount, hasSteer) {
    if (hasSteer) state.noteCountTone = "warn";
    else if (actualCount > 0) state.noteCountTone = "cobalt";

    if (state.noteCountDisplay === null || prefersReducedMotion()) {
      clearTimeout(noteDecrementTimer);
      noteDecrementTimer = null;
      state.noteCountDisplay = actualCount;
      return state.noteCountDisplay;
    }

    if (actualCount >= state.noteCountDisplay) {
      clearTimeout(noteDecrementTimer);
      noteDecrementTimer = null;
      state.noteCountDisplay = actualCount;
      return state.noteCountDisplay;
    }

    // 真实排队数减少时，按 165ms 节拍逐个递减，归零瞬间炸成粒子飞向最左侧光点
    if (!noteDecrementTimer) {
      const stepDown = () => {
        noteDecrementTimer = null;
        if (live.destroyed) return;
        const latestQueued = (Array.isArray(state.dashboard?.ownerNotes) ? state.dashboard.ownerNotes : []).filter(
          (n) => n.status === "queued"
        );
        const target = latestQueued.length;
        if (state.noteCountDisplay === null || state.noteCountDisplay <= target) {
          state.noteCountDisplay = target;
          return;
        }
        const nextVal = state.noteCountDisplay - 1;
        state.noteCountDisplay = nextVal;
        state.noteCountTickAt = performance.now();
        const hitZero = nextVal === 0 && target === 0;
        const particleTone = state.noteCountTone;
        if (hitZero) {
          // 先在旧 DOM 上锁定按钮与光点坐标发射粒子，再重绘归零态
          launchNoteParticlesToDot(particleTone);
        }
        renderBottom(true);
        if (nextVal > target) {
          noteDecrementTimer = setTimeout(stepDown, 260);
        }
      };
      noteDecrementTimer = setTimeout(stepDown, 220);
    }
    return state.noteCountDisplay;
  }

  // The toolbar WebView cannot inspect Gemini's composer DOM. Only a confirmed
  // native read can light the checkmark; ignore reads older than a user action.
  async function readDesktopConnector() {
    if (readingConnector || state.activatingConnector) return;
    const version = connectorVersion;
    readingConnector = true;
    let active = false;
    try {
      const cid = state.selectedConnectionId;
      const result = await transport.connectorState(effectiveConnectorName(), cid);
      if (cid !== state.selectedConnectionId) return;
      const path = result?.chatPath;
      // Issuance alone is not activation. Also require confirmation in the current chat.
      const registered = result?.sent && path && cid && !isHomeUrlPath(path) &&
        !state.deactivatedChatPaths.has(`/${cid}${path}`);
      active = Boolean(result?.available && (result.active || registered));
    } catch {
      // The foreground app may have changed between the poll and the UIA read.
    } finally {
      readingConnector = false;
    }
    if (live.destroyed || connectorVersion !== version || active === state.connectorDraftActive) return;
    state.connectorDraftActive = active;
    if (active) triggerActivateMorph();
    renderBottom();
  }

  async function updateDesktopConnector(name, active) {
    if (state.activatingConnector) return { status: "busy" };
    const version = ++connectorVersion;
    state.activatingConnector = true;
    state.toast = null;
    renderBottom();
    try {
      const cid = state.selectedConnectionId;
      const result = await transport.setConnector(name, active, cid);
      if (live.destroyed || version !== connectorVersion || cid !== state.selectedConnectionId) return;
      if (!result?.available || result.active !== active) {
        throw new Error(result?.message || tr(result?.available ? "overlay.toastActivateFailed" : "overlay.toastNoEditor"));
      }
      if (result.chatPath && !isHomeUrlPath(result.chatPath)) {
        const key = `/${state.selectedConnectionId}${result.chatPath}`;
        if (active) state.deactivatedChatPaths.delete(key);
        else state.deactivatedChatPaths.add(key);
        persistPathSet(DEACTIVATED_PATHS_KEY, state.deactivatedChatPaths);
      }
      state.connectorDraftActive = active;
      if (active) triggerActivateMorph();
      if (result.ticketError) showToast(result.ticketError, "error");
      else if (result.ticketFilled) showToast(tr("overlay.toastTokenFilled"), "ok");
      if (active && !result.ticketError) {
        transport.dismissDrawer?.();
      }
      return { status: active ? "activated" : "deactivated" };
    } catch (err) {
      if (!live.destroyed && version === connectorVersion) {
        showToast(err?.message || tr("overlay.toastActivateFailed"), "error");
      }
      return { status: "failed" };
    } finally {
      state.activatingConnector = false;
      if (!live.destroyed) {
        renderBottom();
        renderComposerWorkspaceBadge();
      }
    }
  }

  function syncConnectorActiveState(triggerRender = true) {
    if (desktop) return state.connectorDraftActive;
    const prev = isConnectorActiveNow();
    const editor = findComposerEditor(document, dock.cachedFound?.pill || null);
    const inDraft = Boolean(editor && hasConnectorMentionInEditor(editor, effectiveConnectorName()));
    state.connectorDraftActive = inDraft;
    if (inDraft && isHomeUrlPath(location.pathname || "/")) {
      state.pendingHomeActivatedAt = Date.now();
    }
    const next = isConnectorActiveNow();
    if (!prev && next && inDraft) {
      triggerActivateMorph();
    }
    if (triggerRender && next !== prev) {
      renderBottom();
      renderComposerWorkspaceBadge();
    }
    return next;
  }

  function triggerDeactivateConnector() {
    if (toolbarOnly) return updateDesktopConnector(effectiveConnectorName(), false);
    const targetName = effectiveConnectorName();
    const curPath = location.pathname || "/";
    const res = deactivateGeminiConnector({
      doc: document,
      pillEl: dock.cachedFound?.pill || findComposerPill(document)?.pill || null,
      targetName,
    });
    state.connectorDraftActive = false;
    state.pendingHomeActivatedAt = 0;
    live.pendingHomeTicket = null;
    live.homeDraftKey = null;
    unmarkChatPathActivated(curPath);
    state.connectorPicker = null;
    showToast(
      res.removedFromEditor ? tr("overlay.toastDeactivatedRemoved", { name: targetName }) : tr("overlay.toastDeactivated", { name: targetName }),
      "info"
    );
    renderAll();
    return res;
  }

  function isChatSessionAlreadyBound(pathname = location.pathname) {
    if (isHomeUrlPath(pathname)) return false;
    return Boolean(currentChatSession(state.dashboard));
  }

  async function triggerActivateConnector(overrideName = "", opts = {}) {
    if (state.activatingConnector) return { status: "busy" };
    const targetName = normalizeConnectorName(overrideName) || effectiveConnectorName();
    if (toolbarOnly) return updateDesktopConnector(targetName, true);
    state.activatingConnector = true;
    const activationPath = location.pathname;
    const activationCid = state.selectedConnectionId;
    const isCurrent = () => !live.destroyed && location.pathname === activationPath && state.selectedConnectionId === activationCid;
    state.connectorPicker = null;
    renderBottom();
    renderTop();
    try {
      const forceTicket = Boolean(opts?.forceTicket);
      const skipTicket = !forceTicket && isChatSessionAlreadyBound(activationPath);
      const shouldFillTicket = Boolean(!skipTicket && state.dashboard?.capabilities?.sessionTickets && transport.chatTicket);
      let ticketFilledInHook = false;
      const res = await activateGeminiConnector({
        doc: document,
        pillEl: dock.cachedFound?.pill || findComposerPill(document)?.pill || null,
        targetName,
        isCurrent,
        beforeRestore: shouldFillTicket
          ? async ({ stashedDraft, name }) => {
              const stashedToken = stashedDraft ? extractTicketTokens(stashedDraft)[0] || null : null;
              await fillCurrentChatTicket(activationPath, activationCid, stashedToken, { headerMode: true, mention: name });
              ticketFilledInHook = true;
            }
          : null,
      });
      if (!isCurrent()) return res;
      if (res.status === "activated" || res.status === "already_active") {
        if (res.autoDetected && res.name) {
          setConnectorName(res.name);
        }
        const wasActivated = isConnectorActiveNow();
        state.connectorDraftActive = true;
        const curPath = location.pathname || "/";
        if (isHomeUrlPath(curPath)) {
          state.pendingHomeActivatedAt = Date.now();
        }
        if (!wasActivated || res.status === "activated") {
          triggerActivateMorph();
        }
        if (shouldFillTicket && !ticketFilledInHook) {
          await fillCurrentChatTicket(activationPath, activationCid, null, { mention: res.name });
        } else if (ticketFilledInHook) {
          // fillCurrentChatTicket 已提示「凭证已填入草稿，请检查后发送」并关闭抽屉
        } else if (res.status === "already_active") {
          showToast(tr("overlay.toastAlreadyAttached", { name: res.name }), "ok");
          closePopupsAfterActivation();
        } else if (res.autoDetected) {
          showToast(tr("overlay.toastAutoDetected", { name: res.name }), "ok");
          closePopupsAfterActivation();
        } else {
          showToast(tr("overlay.toastActivated", { name: res.name }), "ok");
          closePopupsAfterActivation();
        }
      } else if (res.status === "needs_choice") {
        state.connectorPicker = {
          candidates: res.candidates || [],
          draft: effectiveConnectorName(),
          error: "",
        };
        showToast(tr("overlay.toastMultipleConns"), "info");
      } else if (res.status === "no_editor") {
        showToast(tr("overlay.toastNoEditor"), "error");
      } else if (res.status === "menu_timeout") {
        showToast(tr("overlay.toastNoMentionMenu"), "error");
      } else {
        state.connectorPicker = {
          candidates: [],
          draft: effectiveConnectorName(),
          error: tr("overlay.errConnNotInMenu", { name: targetName }),
        };
      }
      return res;
    } catch (err) {
      if (!live.destroyed) showToast(err?.message || tr("overlay.toastActivateFailed"), "error");
      return { status: "error", message: err?.message || "" };
    } finally {
      if (live.destroyed) return;
      state.activatingConnector = false;
      renderAll();
    }
  }

  const {
    canAddWorkspace, canPickWorkspaceDirectory, canRemoveWorkspace, openWorkspaceAddForm,
    pickWorkspaceDirectory, submitWorkspaceAdd, applyDriveRoots, confirmRemoveWorkspace,
  } = createWorkspace({
    transport, state, showToast, renderTop, renderAll, refreshAll,
    live,
  });

  let routeWatchTimer = null;
  let lastSilentSig = "";
  const {
    shuttleState, pillResizeObserver, topResizeObserver, restorePaddedContainer,
    restoreChatClearance, syncChatBottomClearance, hasUrgentIslandActivityNow, persistDockState,
    cancelShuttle, snapshotBottomRect, setToolbarLayout, syncAnchors, scheduleTrack, dock,
  } = createShuttle({
    transport, desktop, toolbarOnly, state, topHost, bottomHost, badgeHost, topRoot, bottomRoot,
    applyIslandCompactInPlace, setTheme, bindSentHomeTicket, markChatPathActivated,
    prefersReducedMotion, syncConnectorActiveState, renderTop, getActiveMcpSignal,
    ensureRunningPoll, refreshAll,
    live,
  });

  const {
    syncPolicySelection, activeApprovals, submitDecision, submitStopCall, submitEnqueueNote,
    submitCancelNote, currentChatPath, currentChatSession, submitSessionMode,
    canBindSessionProject, rememberSessionProject, submitSessionProject, savePolicyObject,
    applyApproveMode, executeRiskConfirm,
  } = createActions({
    transport, desktop, state, showToast, setSkipWebConsent, renderTop, renderAll,
    ensureRunningPoll, refreshAll,
    live,
  });

  const { renderApprovalCard } = createApprovals({
    transport, desktop, state, activeApprovals, submitDecision, submitStopCall, renderTop,
    renderAll,
  });

  const {
    renderTri, renderRiskConfirmBox, renderWorkspaceAddBox, renderSetupGuideContent,
    desktopLinkSettings,
  } = createControls({
    transport, desktop, state, showToast, canPickWorkspaceDirectory, pickWorkspaceDirectory,
    submitWorkspaceAdd, applyDriveRoots, executeRiskConfirm, renderTop, renderAll, refreshAll,
  });

  const { renderDrawer } = createDrawer({
    transport, desktop, state, defaultConnectorName, effectiveConnectorName, setConnectorName,
    showToast, setSkipWebConsent,
    setReplaceNativeSteps, closeDrawerWithSmoothIsland, openOrToggleDrawer, canAddWorkspace,
    canRemoveWorkspace, openWorkspaceAddForm, applyDriveRoots, confirmRemoveWorkspace,
    syncPolicySelection, submitEnqueueNote, submitCancelNote, currentChatPath, currentChatSession,
    submitSessionMode, submitSessionProject, savePolicyObject, applyApproveMode, renderTri,
    renderRiskConfirmBox, renderWorkspaceAddBox, renderSetupGuideContent, desktopLinkSettings,
    renderTop, applyCompletionNotifications, renderAll, refreshAll,
    live,
  });

  const { syncHijackedCards, safeClickHiddenCardButton, renderWebConsentCard, renderConnectorPickerCard } = createConsent({
    state, defaultConnectorName, effectiveConnectorName, setConnectorName, showToast,
    triggerActivateConnector, renderTop, renderAll, scanWebConsent, refreshAll,
    live,
  });

  function isTypingInNoteInput() {
    const activeEl = topRoot.getRootNode?.()?.activeElement;
    return activeEl?.getAttribute?.("data-gb-note-input") === "1";
  }

  function renderTop() {
    if (toolbarOnly) return;
    // Preserve the last painted request for the reverse animation.
    if (state.reviewClosing) return;
    const activeEl = topRoot.getRootNode?.()?.activeElement;
    const keepNoteFocus = activeEl?.getAttribute?.("data-gb-note-input") === "1";
    const activeDataField = !keepNoteFocus ? activeEl?.getAttribute?.("data-field") : "";
    const keepFieldSelector = keepNoteFocus
      ? '[data-gb-note-input="1"]'
      : activeDataField && /^[a-zA-Z0-9_-]+$/.test(activeDataField)
        ? `[data-field="${activeDataField}"]`
        : "";
    const selStart = keepFieldSelector ? activeEl.selectionStart : null;
    const selEnd = keepFieldSelector ? activeEl.selectionEnd : null;

    const stack = el("div", { class: "gb-stack" });
    if (state.toast) {
      stack.append(el("div", { class: "gb-toast", "data-tone": state.toast.tone, text: state.toast.text }));
    }
    const pickerNode = renderConnectorPickerCard();
    if (pickerNode) stack.append(pickerNode);
    const drawerNode = transport.reviewOnly ? null : renderDrawer();
    if (drawerNode && !desktop) stack.append(drawerNode);
    const approvalNode = renderApprovalCard();
    let webNode = null;
    if (approvalNode) {
      stack.append(approvalNode);
    } else if (transport.reviewOnly) {
      const close = el("button", { type: "button", class: "gb-mini-btn", "aria-label": tr("overlay.close") }, [svgIcon("close", 14)]);
      close.addEventListener("click", transport.closeDrawer);
      stack.append(el("div", { class: "gb-drawer gb-drawer-head" }, [
        el("span", { text: state.transportError || tr(state.dashboard?.service?.state === "offline" ? "overlay.errNotConnected" : "overlay.loading") }),
        close,
      ]));
    } else {
      webNode = renderWebConsentCard();
      if (webNode) stack.append(webNode);
    }
    if (drawerNode && desktop) stack.append(drawerNode);

    // 用户正在插话输入框打字或使用输入法组词时，若无审批/提示/弹窗抢占，原地仅刷新插话列表而不销毁 textarea
    if (
      keepNoteFocus &&
      state.drawerTab === "notes" &&
      !state.noteSubmitting &&
      !state.toast &&
      !pickerNode &&
      !approvalNode &&
      !webNode
    ) {
      const curWrap = topRoot.querySelector(".gb-notes-wrap");
      const nextWrap = stack.querySelector(".gb-notes-wrap");
      if (curWrap && nextWrap) {
        const curList = curWrap.querySelector(".gb-notes-list, .gb-empty");
        const nextList = nextWrap.querySelector(".gb-notes-list, .gb-empty");
        if (curList && nextList) {
          curList.replaceWith(nextList);
        } else if (!curList && nextList) {
          curWrap.append(nextList);
        }
        syncChatBottomClearance();
        return;
      }
    }

    const settingsBody = '[data-drawer-body="settings"]';
    const previousScroll = topRoot.querySelector(settingsBody)?.scrollTop;
    topRoot.replaceChildren(stack);
    if (previousScroll > 0) {
      const nextBody = stack.querySelector(settingsBody);
      if (nextBody) nextBody.scrollTop = previousScroll;
    }
    if (keepFieldSelector) {
      const nextInput = topRoot.querySelector(keepFieldSelector);
      if (nextInput && !nextInput.disabled) {
        nextInput.focus?.({ preventScroll: true });
        if (selStart !== null && selEnd !== null && typeof nextInput.setSelectionRange === "function") {
          try {
            nextInput.setSelectionRange(selStart, selEnd);
          } catch {}
        }
      }
    }
    syncChatBottomClearance();
  }

  function formatLiveCallLabel(action, summary = "") {
    const base = action ? formatAction(action) : tr("overlay.mcpCalling");
    const clean = String(summary || "").replace(/\s+/g, " ").trim();
    if (!clean) return base;
    if (clean === base || clean === action) return base;
    if (action && clean.startsWith(`${action} · `)) {
      const tail = clean.slice(action.length + 3).trim();
      return tail ? `${base} · ${tail}` : base;
    }
    if (clean.startsWith(`${base} · `)) return clean;
    return `${base} · ${clean}`;
  }

  const RECENT_CALL_FADE_MS = 1200;

  function isCurrentSessionItem(item) {
    return desktop || !item?.sessionPath || item.sessionPath === (location.pathname || "/");
  }

  function getLegacyRunningApproval() {
    // 新版以 activeCalls 为准；全局审批队列可能没有会话路径。
    if (Array.isArray(state.dashboard?.activeCalls)) return null;
    return state.approvals.find((item) => item.status === "running" && isCurrentSessionItem(item));
  }

  function triggerRecentMcpGlow(action, risk = "normal", durationMs = 4800, summary = "", sessionPath = null) {
    const now = Date.now();
    const fadeMs = Math.min(RECENT_CALL_FADE_MS, Math.max(400, Math.floor(durationMs * 0.35)));
    const fadeAt = now + Math.max(800, durationMs - fadeMs);
    const until = fadeAt + fadeMs;
    state.recentMcpCall = {
      action,
      risk,
      summary: String(summary || "").trim(),
      sessionPath,
      fadeAt,
      fadeMs,
      until,
    };
    clearTimeout(recentCallFadeTimer);
    clearTimeout(recentCallTimer);
    recentCallFadeTimer = setTimeout(() => {
      if (state.recentMcpCall && Date.now() >= state.recentMcpCall.fadeAt && Date.now() < state.recentMcpCall.until) {
        renderBottom();
      }
    }, Math.max(0, fadeAt - now) + 20);
    recentCallTimer = setTimeout(() => {
      if (state.recentMcpCall && Date.now() >= state.recentMcpCall.until) {
        state.recentMcpCall = null;
        renderBottom();
      }
    }, Math.max(0, until - now) + 60);
  }

  function isResponseVisuallySettled(reply) {
    if (!reply) return false;
    const busy = reply.getAttribute?.("aria-busy");
    const turnStatus = reply.getAttribute?.("data-turn-status");
    if (busy === "true" || turnStatus === "streaming") return false;
    if (busy === "false" || turnStatus === "settled") return true;
    const actions = reply.querySelector?.("message-actions");
    if (actions && actions.querySelector?.("button")) return true;
    return false;
  }

  function composerHasDraftText(doc) {
    const editor = findComposerEditor(doc);
    if (!editor) return false;
    const raw = typeof editor.value === "string" ? editor.value : editor.textContent || "";
    return raw.replace(/\u200b/g, "").trim().length > 0;
  }

  function isGeminiGenerating(doc) {
    for (const sel of [
      'button[aria-label*="Stop" i]',
      'button[aria-label*="停止"]',
      'button[aria-label*="中断"]',
      'button.stop',
      '[data-test-id*="stop"]',
      'mat-icon[fonticon="stop"]',
      'model-response[aria-busy="true"]',
      '[data-test-id="model-response"][aria-busy="true"]',
      '[data-test-id="model-response"][data-turn-status="streaming"]',
    ]) {
      const node = doc.querySelector(sel);
      if (node && isVisibleRect(node.getBoundingClientRect(), 8, 8)) return true;
    }
    return false;
  }

  function scanDomMcpActivity() {
    if (transport.mode !== "extension") return false;
    const generating = isGeminiGenerating(document);
    let calling = false;
    const responses = document.querySelectorAll('model-response, [data-test-id="model-response"]');
    const lastResp = responses[responses.length - 1];
    if (lastResp && (generating || !isResponseVisuallySettled(lastResp))) {
      {
        const keywords = ["gemini bridge"];
        for (const conn of state.dashboard?.connections ?? []) {
          const lbl = (conn?.label || "").trim().toLowerCase();
          if (lbl.length >= 3 && !keywords.includes(lbl)) keywords.push(lbl);
        }
        const spinners = lastResp.querySelectorAll(
          'remy-tool-call, [class*="tool-call"], [class*="extension-call"], mat-progress-spinner, mat-progress-bar, [role="progressbar"]'
        );
        for (const sp of spinners) {
          if (topHost.contains(sp) || bottomHost.contains(sp)) continue;
          const r = sp.getBoundingClientRect();
          if (!isVisibleRect(r, 8, 8)) continue;
          if (sp.tagName.toLowerCase().startsWith("remy-")) {
            calling = true;
            break;
          }
          let cur = sp;
          for (let d = 0; d < 4 && cur && cur !== lastResp; d++) {
            const txt = (cur.textContent || "").trim().toLowerCase();
            if (txt.length > 0 && txt.length <= 280 && keywords.some((k) => txt.includes(k))) {
              calling = true;
              break;
            }
            cur = cur.parentElement;
          }
          if (calling) break;
        }
      }
    }
    if (calling !== state.domMcpCalling) {
      state.domMcpCalling = calling;
      renderBottom();
    }
    syncInlineProgressCard();
    updateBackgroundCompletionTracker(generating);
    return generating || calling;
  }

  const BG_START_TIMEOUT = 20000;
  let bgTurn = null;
  let bgCompletionTimer = null;
  let bgWatchTimer = null;

  function applyCompletionNotifications(value) {
    if (live.destroyed || state.completionNotificationsEnabled === (value === true)) return;
    state.completionNotificationsEnabled = value === true;
    if (!state.completionNotificationsEnabled) resetBgCompletionTracker();
    renderTop();
  }
  const unsubCompletionStorage = transport.onCompletionNotificationsChange?.(applyCompletionNotifications);

  function isPageUnfocused() {
    if (document.hidden) return true;
    if (typeof document.hasFocus === "function") {
      try {
        return !document.hasFocus();
      } catch {}
    }
    return false;
  }

  function extractChatTitle() {
    const raw = String(document.title ?? "")
      .replace(/\s*[-–|]\s*Google Gemini$/i, "")
      .replace(/\s*[-–|]\s*Gemini$/i, "")
      .trim();
    if (!raw || /^gemini$/i.test(raw)) return tr("overlay.notifyDoneDefaultChat");
    return raw.length > 48 ? raw.slice(0, 47) + "…" : raw;
  }

  function matchesNotificationChat(item) {
    if (!item) return false;
    if (item.sessionPath) {
      return item.sessionPath === (location.pathname || "/") || item.sessionPath === bgTurn?.draftPath;
    }
    // Older hosts and calls without tickets may only identify the connection.
    return !item.connectionId || !state.selectedConnectionId || item.connectionId === state.selectedConnectionId;
  }

  function hasNotificationApproval() {
    const scopes = state.dashboard?.activeApprovalScopes;
    if (Array.isArray(scopes)) return scopes.some(matchesNotificationChat);
    const active = activeApprovals();
    return active.some(matchesNotificationChat) ||
      (state.dashboard?.pendingCount ?? 0) > active.filter((item) => item.status === "pending").length;
  }

  function cancelBgCompletion() {
    clearTimeout(bgCompletionTimer);
    bgCompletionTimer = null;
  }

  function resetBgCompletionTracker() {
    bgTurn = null;
    cancelBgCompletion();
    clearInterval(bgWatchTimer);
    bgWatchTimer = null;
  }

  function ensureBgWatchTimer() {
    if (bgWatchTimer || live.destroyed) return;
    bgWatchTimer = setInterval(updateBackgroundCompletionTracker, 1200);
  }

  function markBgTurnPendingStart() {
    if (live.destroyed || !state.completionNotificationsEnabled) return;
    resetBgCompletionTracker();
    bgTurn = {
      path: location.pathname || "/",
      draftPath: isHomeUrlPath() ? live.homeDraftKey : null,
      submittedAt: Date.now(),
      responseCount: document.querySelectorAll('model-response, [data-test-id="model-response"]').length,
      sawActivity: false,
    };
    ensureBgWatchTimer();
  }

  function isFirstChatTransition(path) {
    if (!bgTurn?.submittedAt || !isHomeUrlPath(bgTurn.path)) return false;
    const chat = path.match(/^\/(?:u\/(\d+)\/)?app\/[\w-]+$/);
    const account = bgTurn.path.match(/^\/u\/(\d+)\//)?.[1];
    return chat && chat[1] === account && Date.now() - bgTurn.submittedAt < BG_START_TIMEOUT &&
      allUserTurns().length <= 1;
  }

  function updateBackgroundCompletionTracker(generating) {
    if (live.destroyed || !state.completionNotificationsEnabled) return;
    const curPath = location.pathname || "/";
    if (bgTurn && curPath !== bgTurn.path) {
      // A first send promotes /app to /app/<id>, even while the tab is hidden.
      if (isFirstChatTransition(curPath)) bgTurn.path = curPath;
      else resetBgCompletionTracker();
    }
    const busyNow = (generating ?? isGeminiGenerating(document)) ||
      state.dashboard?.activeCalls?.some(matchesNotificationChat);
    if (busyNow) {
      bgTurn ??= { path: curPath, draftPath: isHomeUrlPath(curPath) ? live.homeDraftKey : null };
      bgTurn.sawActivity = true;
      cancelBgCompletion();
      if (isPageUnfocused()) ensureBgWatchTimer();
      return;
    }
    if (!bgTurn) return;
    if (!bgTurn.sawActivity) {
      // A short reply can finish between polls, but the response element itself
      // is mounted before streaming starts. Wait for a finished reply UI.
      const replies = document.querySelectorAll('model-response, [data-test-id="model-response"]');
      const reply = replies.length > bgTurn.responseCount ? replies[replies.length - 1] : null;
      const busy = reply?.getAttribute("aria-busy");
      const turnStatus = reply?.getAttribute("data-turn-status");
      const finished = busy === "false" || turnStatus === "settled" ||
        (busy !== "true" && reply?.querySelector("message-actions")?.querySelector("button"));
      const text = finished && (reply.querySelector("message-content") ?? reply).textContent.trim();
      if (!text) {
        cancelBgCompletion();
        if (Date.now() - bgTurn.submittedAt >= BG_START_TIMEOUT) resetBgCompletionTracker();
        return;
      }
      // The pre-delivery refresh also passes here. Restart the debounce if
      // Gemini added more text while the timer was pending.
      if (text !== bgTurn.replyText) {
        cancelBgCompletion();
        bgTurn.replyText = text;
      }
    }
    if (hasNotificationApproval()) {
      cancelBgCompletion();
      return;
    }
    if (!isPageUnfocused()) {
      resetBgCompletionTracker();
      return;
    }
    if (bgCompletionTimer !== null) return;
    const turn = bgTurn;
    const timer = setTimeout(async () => {
      if (live.destroyed || turn !== bgTurn || timer !== bgCompletionTimer) return;
      // Force a fresh snapshot before delivery. refreshAll also runs this tracker,
      // so keep the timer registered until the snapshot has been checked.
      await refreshAll(false, true);
      if (live.destroyed || turn !== bgTurn || timer !== bgCompletionTimer) return;
      const shouldNotify = state.dashboard && turn.path === (location.pathname || "/") && isPageUnfocused();
      resetBgCompletionTracker();
      if (!shouldNotify) return;
      try {
        await transport.notifyCompletion({
          title: tr("overlay.notifyDoneTitle"),
          message: tr("overlay.notifyDoneBody", { chat: extractChatTitle() }),
        });
      } catch {}
    }, 1200);
    bgCompletionTimer = timer;
  }

  function getActiveMcpSignal() {
    const dash = state.dashboard;
    // 1) 后端若直接上报正在进行中的调用列表（向前兼容）
    const activeCalls = Array.isArray(dash?.activeCalls)
      ? dash.activeCalls.filter((call) => call && isCurrentSessionItem(call))
      : [];
    if (activeCalls.length > 0) {
      const stoppable = activeCalls.find((call) => call.stoppable && call.id);
      const first = stoppable || activeCalls[0];
      const act = first?.action || first?.tool || "";
      return {
        active: true,
        mode: "running",
        risk: isHighRiskItem({ action: act, risk: first?.risk }) ? "high" : "normal",
        label: formatLiveCallLabel(act, first?.summary || first?.command || ""),
        stopCallId: stoppable ? stoppable.id : null,
      };
    }

    // 2) 本机审批队列中正在执行
    const runningApp = getLegacyRunningApproval();
    if (runningApp) {
      const appDetail =
        runningApp.command ||
        (Array.isArray(runningApp.targets) && runningApp.targets[0] ? String(runningApp.targets[0]) : "");
      return {
        active: true,
        mode: "running",
        risk: isHighRiskItem(runningApp) ? "high" : "normal",
        label: formatLiveCallLabel(runningApp.action, appDetail),
      };
    }

    // 3) 网页 DOM 检测到当前回答正在调我方 MCP 工具
    if (state.domMcpCalling) {
      return {
        active: true,
        mode: "running",
        risk: "normal",
        label: tr("overlay.mcpCalling"),
      };
    }

    // 4) 待确认的本机审批或网页确认卡（与上方确认卡片同步转速和相位）
    const pendingApp = state.approvals.find((a) => a.status === "pending");
    if (pendingApp) {
      return {
        active: true,
        mode: "pending",
        risk: isHighRiskItem(pendingApp) ? "high" : "normal",
        label: null,
      };
    }
    if (state.detectedConsentCards.length > 0) {
      const hasRisky = state.detectedConsentCards.some((c) => c.risky);
      return {
        active: true,
        mode: "pending",
        risk: hasRisky ? "high" : "normal",
        label: null,
      };
    }

    // 5) 自动放行的近期 MCP 调用余韵脉冲（保持数秒后平滑渐隐消失）
    if (state.recentMcpCall && isCurrentSessionItem(state.recentMcpCall) && Date.now() < state.recentMcpCall.until) {
      const now = Date.now();
      const fading = Number.isFinite(state.recentMcpCall.fadeAt) && now >= state.recentMcpCall.fadeAt;
      const fadeElapsedMs = fading ? Math.max(0, now - state.recentMcpCall.fadeAt) : 0;
      return {
        active: true,
        mode: "running",
        risk: state.recentMcpCall.risk || "normal",
        label: formatLiveCallLabel(state.recentMcpCall.action, state.recentMcpCall.summary),
        fading,
        fadeElapsedMs,
      };
    }
    const latestAct = state.activities[0];
    if (!Array.isArray(dash?.activeCalls) && latestAct?.status === "running" && isCurrentSessionItem(latestAct)) {
      const ageMs = latestAct.createdAt ? Date.now() - Date.parse(latestAct.createdAt) : 0;
      if (!Number.isFinite(ageMs) || ageMs < 5 * 60 * 1000) {
        return {
          active: true,
          mode: "running",
          risk: isHighRiskItem(latestAct) ? "high" : "normal",
          label: formatLiveCallLabel(latestAct.action, latestAct.summary),
        };
      }
    }

    // 6) 当前会话或输入框处于「已激活」状态：外圈流光持续轻柔流转（未激活则不转；真正调用工具时上方分支自动加速）
    if (isConnectorActiveNow()) {
      return {
        active: true,
        mode: "pending",
        risk: "normal",
        label: null,
        passiveGlow: true,
      };
    }

    return { active: false, mode: "idle", risk: "normal", label: null };
  }

  const { renderBottom } = createBar({
    transport, desktop, toolbarOnly, state, effectiveConnectorName, bottomRoot, particleLayer,
    setIslandExpanded, showToast, openOrToggleDrawer,
    fillCurrentChatTicket, isConnectorActiveNow, isChatSessionAlreadyBound, syncNoteCountDisplay, triggerActivateConnector,
    canAddWorkspace, shuttleState, syncAnchors, activeApprovals, submitStopCall, currentChatPath,
    currentChatSession, renderTop, getActiveMcpSignal, renderAll,
    live,
  });

  const turnViewMap = new Map();
  const turnProgressTracker = new TurnProgressTracker({
    storage: transport.turnProgressStorage || null,
    finishDebounceMs: transport.turnProgressFinishDebounceMs,
    isHomePath: isHomeUrlPath,
    onTurnFinalized: (turn) => {
      if (live.destroyed) return;
      for (const viewState of turnViewMap.values()) {
        if (viewState.turnRef === turn || viewState.turnKey === turn.turnKey) {
          viewState.manualConvOpen = null;
          viewState.manualStepsOpen = null;
        }
      }
      syncInlineProgressCard();
    },
  });

  const {
    clearInlineProgressCards, realignAllInlineProgressCards, tickLiveInlineProgressElapsed,
    syncInlineProgressCard,
  } = createProgress({
    transport, toolbarOnly, state, allUserTurns, currentChatPath, isResponseVisuallySettled,
    composerHasDraftText, isGeminiGenerating, turnViewMap, turnProgressTracker,
    live,
  });

  function renderComposerWorkspaceBadge() {
    if (!badgeRoot || !badgeHost) return;
    const dash = state.dashboard;
    const svcReady = !state.transportError && dash?.service?.state === "ready";
    const curPath = currentChatPath(dash);
    const home = isHomeUrlPath(curPath);
    const hasHomeTicket = home && Boolean(live.pendingHomeTicket?.cid === state.selectedConnectionId);
    const activated = Boolean(hasHomeTicket || isConnectorActiveNow());
    const topOverlayOpen = Boolean(
      state.drawerTab ||
        state.connectorPicker ||
        (activeApprovals().length > 0 && !state.cardMinimized) ||
        (state.detectedConsentCards.length > 0 && !state.webCardMinimized)
    );
    if (!svcReady || !home || !activated || !state.selectedProjectId || topOverlayOpen) {
      state.composerWsMenuOpen = false;
      badgeRoot.replaceChildren();
      return;
    }
    const projects = Array.isArray(dash?.projects) ? dash.projects : [];
    const proj = projects.find((p) => p.id === state.selectedProjectId);
    const isNonDefault = Boolean(proj && !proj.isDefault);
    const canSwitch = projects.length > 1;
    if (!canSwitch && state.composerWsMenuOpen) state.composerWsMenuOpen = false;
    const title = tr("overlay.composerWsClickTitle", { name: state.selectedProjectId });
    const badgeBtn = el(
      "button",
      {
        type: "button",
        class: "gb-composer-ws-badge",
        "data-action": "open-composer-workspace",
        "data-non-default": String(isNonDefault),
        "aria-haspopup": canSwitch ? "listbox" : null,
        "aria-expanded": canSwitch ? String(state.composerWsMenuOpen) : null,
        disabled: Boolean(state.sessionProjectSaving),
        title,
        "aria-label": title,
      },
      [
        el("span", { class: "gb-composer-ws-dot", "aria-hidden": "true" }),
        el("span", { class: "gb-composer-ws-name", text: `${tr("overlay.composerWsPrefix")}: ${state.selectedProjectId}` }),
      ]
    );
    badgeBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (!canSwitch || state.sessionProjectSaving) return;
      state.composerWsMenuOpen = !state.composerWsMenuOpen;
      renderComposerWorkspaceBadge();
    });
    const wrap = el("div", { class: "gb-composer-ws-wrap" });
    if (canSwitch && state.composerWsMenuOpen) {
      const menu = el("div", {
        class: "gb-composer-ws-menu",
        role: "listbox",
        "aria-label": tr("overlay.selectWorkspaceAria"),
      });
      for (const p of projects) {
        const selected = p.id === state.selectedProjectId;
        const item = el(
          "button",
          {
            type: "button",
            class: "gb-composer-ws-item",
            role: "option",
            "data-action": "composer-select-project",
            "data-project-id": p.id,
            "aria-selected": String(selected),
            disabled: Boolean(state.sessionProjectSaving),
            title: p.path || p.id,
          },
          [
            el("span", { class: "gb-composer-ws-item-main" }, [
              el("span", { class: "gb-composer-ws-item-name", text: p.id }),
              p.isDefault ? el("span", { class: "gb-proj-default gb-proj-current-default", text: tr("overlay.defaultBadge") }) : null,
            ]),
            selected ? el("span", { class: "gb-chip-dot" }) : null,
          ]
        );
        item.addEventListener("click", (ev) => {
          ev.stopPropagation();
          if (state.sessionProjectSaving) return;
          state.composerWsMenuOpen = false;
          submitSessionProject(p.id);
        });
        menu.append(item);
      }
      wrap.append(menu);
    }
    wrap.append(badgeBtn);
    badgeRoot.replaceChildren(wrap);
  }

  function renderAll() {
    syncAnchors();
    renderTop();
    renderBottom();
    renderComposerWorkspaceBadge();
    syncInlineProgressCard();
  }

  function scanWebConsent() {
    const cards = scanGeminiConsentCards(document, topHost).filter((c) => !bottomHost.contains(c.cardEl));

    // 开启「自动跳过网页权限确认」时彻底放开，自动跳过页面上所有确认卡（不再按连接名或命令源拦截）；
    // 关闭时仅将当前已配置 Bridge 连接的网页确认卡接管展示到灵动岛，其他应用保留原生卡片。
    const allowedConsentSources = [effectiveConnectorName()];
    const bridgeOrigin = state.dashboard?.service?.origin || "";
    const now = Date.now();
    const COOLDOWN_MS = 500;
    const remaining = [];
    const prevSig = state.detectedConsentCards.map((c) => c.fingerprint).join("|");
    const prevCount = state.detectedConsentCards.length;
    for (const card of cards) {
      const hostEl = card.hideEl || card.cardEl;
      if (state.handledCardEls.has(card.cardEl) || (hostEl && state.handledCardEls.has(hostEl))) continue;
      const lastHandledAt = state.handledFingerprints.get(card.fingerprint) ?? 0;
      const recentlyHandled = now - lastHandledAt < COOLDOWN_MS;
      if (state.skipWebConsent) {
        if (!recentlyHandled) {
          const targetBtn = pickAutoWebConsentButton(card.buttons);
          if (targetBtn) {
            state.handledCardEls.add(card.cardEl);
            if (hostEl) state.handledCardEls.add(hostEl);
            state.handledFingerprints.set(card.fingerprint, now);
            safeClickHiddenCardButton(card, targetBtn);
            continue;
          }
        }
        continue;
      }
      if (!isBridgeConsentCard(card, allowedConsentSources, { bridgeOrigin })) {
        continue;
      }
      remaining.push(card);
    }
    const nextSig = remaining.map((c) => c.fingerprint).join("|");
    state.detectedConsentCards = remaining;
    syncHijackedCards(remaining);
    if (remaining.length > prevCount) state.webCardMinimized = false;
    if (nextSig !== prevSig) {
      renderTop();
      renderBottom();
    }
  }

  const {
    canUseFileCards, clearRevealablePathButtons, resolvedFileCardsCache, retryFileCards,
    scanFileCardBlocks, scanRevealablePaths,
  } = createFiles({
    transport, state, topHost, bottomHost, isGeminiGenerating,
    live,
  });

  function ensureRunningPoll() {
    const hasRunning = Boolean(getLegacyRunningApproval());
    if (hasRunning && !pollTimer) {
      pollTimer = setInterval(async () => {
        await refreshAll(false, true);
        if (!getLegacyRunningApproval()) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
      }, 1200);
    } else if (!hasRunning && pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  let refreshSeq = 0;
  let queuedRefresh = null;
  let queuedRefreshPromise = null;
  let queuedRefreshResolve = null;

  async function refreshAll(resetDraft = false, silent = false) {
    if (live.destroyed) return;
    if (state.loading) {
      queuedRefresh = {
        resetDraft: Boolean(queuedRefresh?.resetDraft || resetDraft),
        silent: queuedRefresh ? Boolean(queuedRefresh.silent && silent) : Boolean(silent),
      };
      if (!queuedRefreshPromise) {
        queuedRefreshPromise = new Promise((resolve) => {
          queuedRefreshResolve = resolve;
        });
      }
      return queuedRefreshPromise;
    }
    const seq = ++refreshSeq;
    const prevHadError = Boolean(state.transportError);
    const prevServiceState = state.dashboard?.service?.state || "";
    const prevSessionRev = currentChatSession(state.dashboard)?.revision ?? null;
    state.loading = true;
    try {
      let dash, chatPath, projectWriteVersion;
      do {
        chatPath = location.pathname || "/";
        projectWriteVersion = state.sessionProjectWriteVersion;
        dash = await transport.getDashboard(desktop || isHomeUrlPath(chatPath) ? undefined : chatPath);
        if (live.destroyed || seq !== refreshSeq) return;
      } while (chatPath !== (location.pathname || "/") || projectWriteVersion !== state.sessionProjectWriteVersion);
      state.dashboard = dash;
      if (toolbarOnly && dash.service?.state === "ready" && dash.connections?.length) readDesktopConnector();
      // 等待审批、活动列表时工具栏可能已可点击；先同步连接，避免激活途中从空 ID 切到默认连接。
      syncPolicySelection(resetDraft);
      if (dash.driveRootsLocked || dash.driveRootsAllowed) {
        state.driveRootsConfirm = false;
        if (state.workspaceAddForm?.drivePrompt) {
          state.workspaceAddForm.drivePrompt = false;
          if (!dash.driveRootsAllowed) state.workspaceAddForm.error = tr("overlay.driveRootsLocked");
        }
      }
      if (dash?.uiLanguage) syncLangFromDashboard(dash.uiLanguage);
      state.transportError = null;
      const nextServiceState = dash?.service?.state || "";
      const nextSessionRev = currentChatSession(dash)?.revision ?? null;
      if (
        (prevHadError && nextServiceState === "ready") ||
        (prevServiceState !== "ready" && nextServiceState === "ready") ||
        (prevSessionRev === null && nextSessionRev !== null)
      ) {
        retryFileCards();
      }

      const hasDashSummary =
        Object.prototype.hasOwnProperty.call(dash ?? {}, "lastToolCall") ||
        Array.isArray(dash?.activeCalls);
      const needApprovals =
        !silent ||
        transport.reviewOnly ||
        (dash?.pendingCount ?? 0) > 0 ||
        state.approvals.some((a) => a.status === "pending" || a.status === "running");
      const hasLiveTurn = Boolean(
        !toolbarOnly &&
          (turnProgressTracker.activeTurn ||
            isGeminiGenerating(document) ||
            (Array.isArray(dash?.activeCalls) && dash.activeCalls.length > 0))
      );
      const needActivity =
        !transport.reviewOnly &&
        (!silent || state.drawerTab === "records" || !hasDashSummary || hasLiveTurn);

      const [appRes, actRes] = await Promise.all([
        needApprovals ? transport.listApprovals().catch(() => null) : Promise.resolve(null),
        needActivity ? transport.listActivity(null).catch(() => ({ items: [], nextCursor: null })) : Promise.resolve(null),
      ]);
      if (live.destroyed || seq !== refreshSeq) return;
      if (transport.reviewOnly && !Array.isArray(appRes?.items)) {
        state.transportError = tr("overlay.errOpFailed");
      }
      const previous = activeApprovals();
      const pendingIds = new Set(previous.filter(a => a.status === "pending").map(a => a.id));
      if (transport.reviewOnly && Array.isArray(appRes?.items)) {
        // The backend returns newest first. Keep the current page stable and append arrivals.
        const currentId = previous[state.approvalIndex]?.id;
        const incoming = new Map(appRes.items.filter(a => a.status === "pending").map(a => [a.id, a]));
        const retained = previous.map(a => incoming.get(a.id)).filter(Boolean);
        const arrivals = [...incoming.values()].filter(a => !pendingIds.has(a.id)).reverse();
        state.approvals = retained.concat(arrivals);
        const selected = state.approvals.findIndex(a => a.id === currentId);
        if (selected >= 0) state.approvalIndex = selected;
      } else if (appRes) {
        state.approvals = appRes.items ?? [];
      } else if (!needApprovals && (dash?.pendingCount ?? 0) === 0) {
        state.approvals = [];
      }
      const active = activeApprovals();
      if (active.length > previous.length || active.some(a => a.status === "pending" && !pendingIds.has(a.id))) {
        state.cardMinimized = false;
      }
      if (state.lastDecisionId && appRes) {
        const next = active.findIndex(a => a.status === "pending");
        if (next !== -1) state.approvalIndex = next;
        else if (active.some(a => a.id === state.lastDecisionId)) state.cardMinimized = true;
        state.lastDecisionId = null;
      }
      // The list is read after the dashboard. Its pending rows take precedence
      // over an older count, even if the notification was resolved before opening.
      if (transport.reviewOnly && Array.isArray(appRes?.items) && !active.length &&
          dash.service?.state === "ready" && !state.reviewClosing) {
        state.reviewClosing = true;
        transport.closeDrawer();
      }

      if (hasDashSummary) {
        const lt = isCurrentSessionItem(dash?.lastToolCall) ? dash?.lastToolCall : null;
        if (!state.lastToolCallSeeded) {
          if (lt?.id) state.seenToolCallIds.add(lt.id);
          state.lastToolCallSeeded = true;
        } else if (lt?.id && !state.seenToolCallIds.has(lt.id)) {
          state.seenToolCallIds.add(lt.id);
          if (lt.action !== "policy.save" && lt.action !== "policy_save") {
            const ageMs = lt.createdAt ? Date.now() - Date.parse(lt.createdAt) : 0;
            if (!Number.isFinite(ageMs) || ageMs < 20000) {
              const callRisk =
                lt.status === "denied" || lt.status === "failed" || isHighRiskItem(lt)
                  ? "high"
                  : "normal";
              triggerRecentMcpGlow(lt.action, callRisk, 5600, lt.summary || "", lt.sessionPath);
            }
          }
        }
      }

      if (actRes) {
        const freshActs = actRes.items ?? [];
        if (!state.activitySeeded) {
          for (const x of freshActs) state.seenActivityIds.add(x.id);
          state.activitySeeded = true;
        } else {
          let newestFresh = null;
          for (const x of freshActs) {
            if (!state.seenActivityIds.has(x.id)) {
              state.seenActivityIds.add(x.id);
              if (!newestFresh && isCurrentSessionItem(x)) newestFresh = x;
            }
          }
          // 若后端尚未提供 lastToolCall，则用 activity 增量兜底点亮光晕
          if (!hasDashSummary && newestFresh && newestFresh.action !== "policy.save" && newestFresh.action !== "policy_save") {
            const ageMs = newestFresh.createdAt ? Date.now() - Date.parse(newestFresh.createdAt) : 0;
            if (!Number.isFinite(ageMs) || ageMs < 20000) {
              const callRisk =
                newestFresh.status === "denied" || newestFresh.status === "failed" || isHighRiskItem(newestFresh)
                  ? "high"
                  : "normal";
              triggerRecentMcpGlow(newestFresh.action, callRisk, 5600, newestFresh.summary || "", newestFresh.sessionPath);
            }
          }
        }
        if (silent && state.activities.length > freshActs.length && state.drawerTab === "records") {
          const seen = new Set(freshActs.map((x) => x.id));
          state.activities = [...freshActs, ...state.activities.filter((x) => !seen.has(x.id))];
        } else {
          state.activities = freshActs;
          state.activityNextCursor = actRes.nextCursor ?? null;
        }
      }
      if (live.destroyed || seq !== refreshSeq) return;
      ensureRunningPoll();
    } catch (error) {
      if (live.destroyed || seq !== refreshSeq) return;
      state.transportError = error?.message || tr("overlay.errNotConnected");
      state.dashboard = null;
      state.approvals = [];
      state.activities = [];
      state.activityNextCursor = null;
    } finally {
      if (seq === refreshSeq) {
        state.loading = false;
      }
      if (live.destroyed) {
        const resolve = queuedRefreshResolve;
        queuedRefresh = null;
        queuedRefreshPromise = null;
        queuedRefreshResolve = null;
        resolve?.();
        return;
      }
      if (seq === refreshSeq) {
        const curSessForSig = currentChatSession(state.dashboard);
        const caps = state.dashboard?.capabilities ?? {};
        const nextSig = JSON.stringify({
          path: currentChatPath(),
          lang: getLang(),
          err: state.transportError,
          st: state.dashboard?.service?.state,
          origin: state.dashboard?.service?.origin ?? "",
          enf: state.dashboard?.enforcement,
          proj: state.selectedProjectId,
          driveRoots: [state.dashboard?.driveRootsAllowed, state.dashboard?.driveRootsLocked],
          projs: (state.dashboard?.projects ?? []).map((p) => `${p.id}:${p.isDefault ? 1 : 0}`),
          sess: curSessForSig
            ? [
                curSessForSig.cid,
                curSessForSig.path,
                curSessForSig.name,
                curSessForSig.mode,
                curSessForSig.project ?? null,
                curSessForSig.revision ?? 0,
              ]
            : null,
          caps: {
            command: Boolean(caps.command),
            workspaceAdd: Boolean(caps.workspaceAdd),
            workspacePick: Boolean(caps.workspacePick),
            workspaceRemove: Boolean(caps.workspaceRemove),
            pathReveal: Boolean(caps.pathReveal),
            fileCards: Boolean(caps.fileCards),
            sessionTickets: Boolean(caps.sessionTickets),
            sessionModes: Boolean(caps.sessionModes),
            sessionProjects: Boolean(caps.sessionProjects),
            ownerNoteScopes: Boolean(caps.ownerNoteScopes),
          },
          rev: state.policyRevision,
          conns: (state.dashboard?.connections ?? []).map(c => [c.id, c.label]),
          activeCalls: (state.dashboard?.activeCalls ?? []).map((c) => [c?.id || c?.action || c?.tool, c?.sessionPath]),
          lastTool: state.dashboard?.lastToolCall
            ? [state.dashboard.lastToolCall.id, state.dashboard.lastToolCall.status, state.dashboard.lastToolCall.sessionPath]
            : null,
          apps: state.approvals.map((a) => [a.id, a.status, a.source]),
          notes: (state.dashboard?.ownerNotes ?? []).map((n) => [n.id, n.status, n.from]),
          progress: (state.dashboard?.progressUpdates ?? []).slice(0, 6).map((p) => [p.id, p.stage, p.needAttention]),
          acts: state.activities.slice(0, 8).map((a) => `${a.id}:${a.status}`),
        });
        if (!silent || nextSig !== lastSilentSig) {
          lastSilentSig = nextSig;
          if (silent && state.workspaceAddForm) {
            renderBottom();
          } else if (
            silent &&
            isTypingInNoteInput() &&
            activeApprovals().length === 0 &&
            state.detectedConsentCards.length === 0
          ) {
            renderBottom();
            renderTop();
          } else {
            renderAll();
          }
        }
        scanRevealablePaths();
        scanFileCardBlocks();
        syncInlineProgressCard();
        updateBackgroundCompletionTracker();
        if (queuedRefresh) {
          const next = queuedRefresh;
          const resolve = queuedRefreshResolve;
          queuedRefresh = null;
          queuedRefreshPromise = null;
          queuedRefreshResolve = null;
          await refreshAll(next.resetDraft, next.silent);
          resolve?.();
        }
      }
    }
  }

  function readComposerEditorText(editor) {
    if (!editor) return "";
    const tag = String(editor.tagName || "").toUpperCase();
    if (tag === "TEXTAREA" || tag === "INPUT") {
      return String(editor.value ?? "").trim();
    }
    return String(editor.innerText ?? editor.textContent ?? "").trim();
  }

  function clearComposerEditorText(editor) {
    if (!editor) return;
    const tag = String(editor.tagName || "").toUpperCase();
    if (tag === "TEXTAREA" || tag === "INPUT") {
      editor.value = "";
    } else if (typeof editor.replaceChildren === "function") {
      editor.replaceChildren();
    } else {
      editor.textContent = "";
    }
    try {
      const ev = typeof InputEvent === "function"
        ? new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward", data: null })
        : typeof Event === "function"
          ? new Event("input", { bubbles: true })
          : { type: "input" };
      editor.dispatchEvent?.(ev);
    } catch {}
  }

  const onKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      const path = event.composedPath?.() ?? [event.target];
      const inOverlay = path.some((n) => n === topHost || n === bottomHost);
      const editor = !inOverlay ? findComposerEditor(document, dock.cachedFound?.pill) : null;
      const inComposer = Boolean(editor && (path.includes(editor) || editor.contains?.(event.target)));
      if ((event.ctrlKey || event.metaKey) && !event.altKey) {
        if (inComposer && !desktop && !toolbarOnly && !transport.reviewOnly && typeof transport.enqueueNote === "function") {
          const quickText = readComposerEditorText(editor);
          if (quickText) {
            event.preventDefault?.();
            event.stopPropagation?.();
            event.stopImmediatePropagation?.();
            submitEnqueueNote(quickText).then((sent) => {
              if (sent && !live.destroyed) clearComposerEditorText(editor);
            });
            return;
          }
        }
        return;
      }
      if (!inOverlay && !event.altKey) {
        commitPendingDraftActivation();
        if (inComposer) {
          turnProgressTracker.markPendingSend();
          if (state.completionNotificationsEnabled) {
            markBgTurnPendingStart();
          }
        }
      }
      // 发送首条消息启动会话时，跟随输入框下滑动画贴身过渡
      scheduleTrack(620, true);
    }
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const path = event.composedPath?.() ?? [event.target];
    if (path.some(isEditableElement)) return;
    if (event.key === "Escape") {
      if (state.driveRootsConfirm || state.workspaceAddForm?.drivePrompt) {
        state.driveRootsConfirm = false;
        if (state.workspaceAddForm) state.workspaceAddForm.drivePrompt = false;
        renderTop();
      } else if (state.allowMenuItemId) {
        state.allowMenuItemId = null;
        renderTop();
      } else if (state.composerWsMenuOpen) {
        state.composerWsMenuOpen = false;
        renderComposerWorkspaceBadge();
      } else if (state.projectMenuOpen) {
        state.projectMenuOpen = false;
        renderTop();
      } else if (state.workspaceAddForm) {
        if (!state.workspaceAddForm.submitting && !state.workspaceAddForm.picking) {
          state.workspaceAddForm = null;
          renderAll();
        }
      } else if (state.riskConfirm) {
        state.riskConfirm = null;
        renderTop();
      } else if (state.connectorPicker) {
        state.connectorPicker = null;
        renderAll();
      } else if (state.drawerTab) {
        closeDrawerWithSmoothIsland();
      }
    }
  };
  document.addEventListener("keydown", onKeyDown, true);

  const onResize = () => {
    realignAllInlineProgressCards();
    if (!desktop) return scheduleTrack(200, true);
    if (toolbarOnly) syncAnchors(false);
  };
  const onPopState = () => {
    scheduleTrack(640, true);
    syncInlineProgressCard();
  };
  const onPageShow = () => scheduleTrack(640, true);
  const onPageHide = () => {
    const rect = shuttleState.active
      ? { left: shuttleState.cx - shuttleState.w / 2, top: shuttleState.y, width: shuttleState.w }
      : dock.lastStableRect || snapshotBottomRect();
    persistDockState(rect, dock.lastIsHomeMode, true);
  };
  const onTransitionEnd = () => syncAnchors(false);
  const onPageClick = (event) => {
    const target = event.target;
    if (
      target === topHost ||
      target === bottomHost ||
      (badgeHost && (target === badgeHost || badgeHost.contains(target))) ||
      topHost.contains(target) ||
      bottomHost.contains(target)
    ) {
      return;
    }
    const clickedBtn = target?.closest?.("button");
    if (clickedBtn) {
      const btnHint = `${clickedBtn.getAttribute?.("aria-label") || ""} ${clickedBtn.textContent || ""}`.toLowerCase();
      if (btnHint.includes("send") || btnHint.includes("发送") || clickedBtn.className?.includes?.("send")) {
        if (state.connectorDraftActive) commitPendingDraftActivation();
        turnProgressTracker.markPendingSend();
        markBgTurnPendingStart();
      }
    }
    // 提前刷新停泊坐标接力（防止点击 <a> 发起新对话触发跨文档重载时丢掉起飞位置）
    onPageHide();
    if (state.composerWsMenuOpen) {
      state.composerWsMenuOpen = false;
      renderComposerWorkspaceBadge();
    }
    if (event.isTrusted && !state.workspaceAddForm?.picking) {
      const approval = activeApprovals().length && !state.cardMinimized;
      const consent = state.detectedConsentCards.length && !state.webCardMinimized;
      state.allowMenuItemId = null;
      if (approval) state.cardMinimized = true;
      if (consent) state.webCardMinimized = true;
      if (state.drawerTab || state.connectorPicker) closeDrawerWithSmoothIsland();
      else if (approval || consent) renderAll();
    } else if (state.allowMenuItemId || state.projectMenuOpen) {
      state.allowMenuItemId = null;
      state.projectMenuOpen = false;
      renderTop();
    }
    scheduleTrack(620, true);
  };
  const onFocusChange = () => updateBackgroundCompletionTracker();
  window.addEventListener("resize", onResize, { passive: true });
  window.addEventListener("focus", onFocusChange);
  window.addEventListener("blur", onFocusChange);
  window.addEventListener("popstate", onPopState);
  window.addEventListener("pageshow", onPageShow);
  window.addEventListener("pagehide", onPageHide);
  window.addEventListener("beforeunload", onPageHide);
  document.addEventListener("transitionend", onTransitionEnd, true);
  if (!desktop) document.addEventListener("click", onPageClick, true);

  let pendingVisibleRescan = false;
  let mutateTimer = null;

  const onVisibilityChange = () => {
    if (desktop) {
      if (!document.hidden && !live.destroyed) refreshAll(false, true);
      return;
    }
    if (live.destroyed) return;
    if (document.hidden) {
      if (dock.trackRaf) {
        cancelAnimationFrame(dock.trackRaf);
        dock.trackRaf = 0;
      }
      clearTimeout(mutateTimer);
      updateBackgroundCompletionTracker();
      return;
    }
    const hadPending = pendingVisibleRescan;
    pendingVisibleRescan = false;
    syncAnchors(true);
    if (hadPending || (location.pathname || "/") !== dock.lastPathname) {
      scheduleTrack(320, false);
    }
    scanWebConsent();
    scanRevealablePaths();
    scanFileCardBlocks();
    scanDomMcpActivity();
    syncConnectorActiveState(true);
    if (transport.mode === "extension" && !state.loading) {
      refreshAll(false, true);
    }
  };
  document.addEventListener("visibilitychange", onVisibilityChange);

  if (!desktop) routeWatchTimer = setInterval(() => {
    if (live.destroyed || document.hidden) return;
    if ((location.pathname || "/") !== dock.lastPathname) {
      scheduleTrack(620, true);
      syncInlineProgressCard();
    }
  }, 220);

  const CONSENT_CARD_SELECTOR = "remy-confirmation-card-v2, remy-confirmation-card, [data-preview-consent-card]";
  const MAX_INSTANT_CONSENT_CHECKS = 24;
  const observer = new MutationObserver((records) => {
    if (document.hidden) {
      pendingVisibleRescan = true;
      return;
    }
    let external = false;
    let instantConsent = false;
    let checkedAdded = 0;
    for (const rec of records) {
      const t = rec.target;
      if (!t) continue;
      if (
        t === topHost ||
        t === bottomHost ||
        t === badgeHost ||
        topHost.contains(t) ||
        bottomHost.contains(t) ||
        badgeHost.contains(t)
      ) {
        continue;
      }
      if (
        t instanceof Element &&
        (t.hasAttribute("data-gb-bridge-mode-btn") ||
          t.hasAttribute("data-gb-path-reveal") ||
          t.hasAttribute("data-gb-path-toast") ||
          t.hasAttribute("data-gb-file-cards") ||
          t.hasAttribute("data-gb-file-card") ||
          t.hasAttribute("data-gb-inline-progress") ||
          Boolean(t.closest?.('[data-gb-inline-progress="1"]')))
      ) {
        continue;
      }
      const addedNodes = rec.addedNodes;
      if (addedNodes && addedNodes.length > 0) {
        let allBridgeNodes = true;
        for (let i = 0; i < addedNodes.length; i++) {
          const n = addedNodes[i];
          if (
            !(n instanceof Element) ||
            (!n.hasAttribute("data-gb-path-reveal") &&
              !n.hasAttribute("data-gb-path-toast") &&
              !n.hasAttribute("data-gb-file-cards") &&
              !n.hasAttribute("data-gb-file-card") &&
              !n.hasAttribute("data-gb-inline-progress"))
          ) {
            allBridgeNodes = false;
            break;
          }
        }
        if (allBridgeNodes) continue;
      }
      external = true;
      if (!instantConsent && addedNodes && addedNodes.length > 0 && checkedAdded < MAX_INSTANT_CONSENT_CHECKS) {
        for (let i = 0; i < addedNodes.length && checkedAdded < MAX_INSTANT_CONSENT_CHECKS; i++) {
          const added = addedNodes[i];
          if (!(added instanceof Element)) continue;
          checkedAdded += 1;
          const tag = added.tagName;
          if (
            tag === "REMY-CONFIRMATION-CARD-V2" ||
            tag === "REMY-CONFIRMATION-CARD" ||
            added.hasAttribute?.("data-preview-consent-card") ||
            added.matches?.(CONSENT_CARD_SELECTOR)
          ) {
            instantConsent = true;
            break;
          }
          // 仅对浅层/小型新增子树做即时探测，切会话挂载大段历史 DOM 时交给防抖后的统一扫描，避免阻塞主线程
          if (added.childElementCount > 0 && added.childElementCount <= 12) {
            if (added.querySelector?.(CONSENT_CARD_SELECTOR)) {
              instantConsent = true;
              break;
            }
          }
        }
      }
    }
    if (!external) return;
    // 路由切换（新对话 <-> 旧对话）0ms 立即启动穿梭跟踪，不被流式打字防抖推迟
    if ((location.pathname || "/") !== dock.lastPathname) {
      scheduleTrack(560, true);
    }
    // 发现网页确认卡刚挂载时 0ms 同步隐藏接管，彻底消除首帧闪烁
    if (instantConsent) {
      scanWebConsent();
    }
    // 已校验过的文件卡片若被框架重挂，0ms 同步恢复隐藏并重插卡片，避免发送新消息时闪回原文
    if (resolvedFileCardsCache.size > 0 && canUseFileCards()) {
      scanFileCardBlocks({ cacheOnly: true });
    }
    clearTimeout(mutateTimer);
    // 流式输出文字等高频 DOM 变化时仅做防抖单次轻量检查，不再每帧触发 rAF 扫描
    mutateTimer = setTimeout(() => {
      if (live.destroyed || document.hidden) {
        if (document.hidden) pendingVisibleRescan = true;
        return;
      }
      syncAnchors(true);
      scanWebConsent();
      scanRevealablePaths();
      scanFileCardBlocks();
      scanDomMcpActivity();
      syncConnectorActiveState(true);
    }, 260);
  });
  if (!desktop) observer.observe(document.body, { childList: true, subtree: true });

  countdownTimer = setInterval(() => {
    if (live.destroyed || document.hidden) return;
    for (const node of topShadow.querySelectorAll("[data-countdown-for]")) {
      const exp = node.getAttribute("data-expires-at");
      if (exp) node.textContent = formatRemaining(exp);
    }
    tickLiveInlineProgressElapsed();
  }, 1000);

  if (desktop) {
    liveTimer = setInterval(() => {
      if (!document.hidden && !state.loading && !state.decidingIds.size && state.policySaveState !== "saving") {
        refreshAll(false, true);
      }
    }, 1200);
  } else if (transport.mode === "extension") {
    const scheduleLivePoll = () => {
      if (live.destroyed || isExtensionContextInvalidated(state.transportError)) return;
      const busy =
        !document.hidden &&
        (scanDomMcpActivity() ||
          state.dashboard?.activeCalls?.some((call) => call && isCurrentSessionItem(call)) ||
          getLegacyRunningApproval());
      const delay = document.hidden ? (bgTurn ? 1500 : 6000) : busy ? 850 : 3000;
      liveTimer = setTimeout(async () => {
        if (live.destroyed) return;
        if ((!document.hidden || bgTurn) && !state.loading && state.decidingIds.size === 0 && state.policySaveState !== "saving") {
          await refreshAll(false, true);
        }
        scheduleLivePoll();
      }, delay);
    };
    scheduleLivePoll();
  }

  renderBottom();
  syncAnchors();
  if (!desktop) scheduleTrack(600);
  refreshAll(true, false);
  if (!desktop) scanWebConsent();

  function destroyOverlay() {
    if (live.boundsFrame) cancelAnimationFrame(live.boundsFrame);
    live.toolbarFlight?.cancel();
    if (live.destroyed) return;
    live.destroyed = true;
    document.removeEventListener?.("gemini-bridge:overlay-replace", onOverlayReplace);
    unsubLangChange?.();
    unsubSkipStorage?.();
    unsubReplaceNativeSteps?.();
    unsubCompletionStorage?.();
    unsubConnectorStorage?.();
    bottomRoot.removeEventListener("mouseenter", onIslandMouseEnter);
    bottomRoot.removeEventListener("mouseleave", onIslandMouseLeave);
    document.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("resize", onResize);
    window.removeEventListener?.("focus", onFocusChange);
    window.removeEventListener?.("blur", onFocusChange);
    window.removeEventListener("popstate", onPopState);
    window.removeEventListener("pageshow", onPageShow);
    window.removeEventListener("pagehide", onPageHide);
    window.removeEventListener("beforeunload", onPageHide);
    document.removeEventListener("transitionend", onTransitionEnd, true);
    document.removeEventListener("click", onPageClick, true);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    observer.disconnect();
    pillResizeObserver?.disconnect();
    topResizeObserver?.disconnect();
    if (dock.trackRaf) cancelAnimationFrame(dock.trackRaf);
    cancelShuttle();
    restorePaddedContainer();
    restoreChatClearance();
    for (const elNode of document.querySelectorAll("[data-gb-hijacked]")) {
      elNode.removeAttribute("data-gb-hijacked");
    }
    for (const cardsEl of document.querySelectorAll('[data-gb-file-cards="1"]')) {
      cardsEl.remove();
    }
    turnProgressTracker.destroy();
    clearInlineProgressCards();
    for (const hiddenEl of document.querySelectorAll("[data-gb-file-cards-hidden]")) {
      hiddenEl.removeAttribute("data-gb-file-cards-hidden");
    }
    clearRevealablePathButtons();
    document.documentElement?.removeAttribute?.("data-gb-activating-mention");
    document.documentElement?.removeAttribute?.("data-gb-theme");
    hijackStyle?.remove();
    clearTimeout(toastTimer);
    clearTimeout(mutateTimer);
    clearInterval(pollTimer);
    clearInterval(routeWatchTimer);
    if (desktop) clearInterval(liveTimer);
    else clearTimeout(liveTimer);
    clearTimeout(recentCallTimer);
    clearTimeout(recentCallFadeTimer);
    clearTimeout(live.glowFadeTimer);
    clearTimeout(activateMorphTimer);
    clearTimeout(noteDecrementTimer);
    clearTimeout(dotAbsorbTimer);
    clearTimeout(live.islandHoverTimer);
    clearInterval(countdownTimer);
    resetBgCompletionTracker();
    const pendingResolve = queuedRefreshResolve;
    queuedRefresh = null;
    queuedRefreshPromise = null;
    queuedRefreshResolve = null;
    pendingResolve?.();
    topHost.remove();
    bottomHost.remove();
    badgeHost?.remove();
  }

  const onOverlayReplace = (ev) => {
    if (ev?.detail?.instanceId === overlayInstanceId) return;
    destroyOverlay();
  };
  document.addEventListener?.("gemini-bridge:overlay-replace", onOverlayReplace);

  return {
    refresh: (reset = false) => refreshAll(reset, false),
    setTheme,
    setToolbarLayout,
    openDrawer: (tab, approvalId = null) => {
      state.confirmDesktopAuth = null;
      if (desktop) {
        state.cardMinimized = false;
        state.reviewClosing = false;
        state.noticeApprovalId = approvalId;
        if (approvalId) refreshAll(false, true);
      }
      state.drawerTab = tab;
      state.moreSettingsOpen = false;
      state.riskConfirm = null;
      renderAll();
    },
    rescanConsent: () => scanWebConsent(),
    rescanPaths: () => {
      scanRevealablePaths();
      scanFileCardBlocks();
    },
    activateConnector: (overrideName = "", opts = {}) => triggerActivateConnector(overrideName, opts),
    deactivateConnector: () => triggerDeactivateConnector(),
    destroy: destroyOverlay,
  };
}
