import { orbitDuration } from "./island_motion.js";
import { t as tr } from "./i18n.js";
import { describePolicySummary, el } from "./renderers.js";
import { SESSION_MODE_BADGE_KEYS } from "./overlay_metadata.js";
import { svgIcon } from "./overlay_icons.js";
import { isHomeUrlPath } from "./overlay_page.js";
import { isExtensionContextInvalidated } from "./overlay_web_cards.js";

export function createBar({
  transport, desktop, toolbarOnly, state, effectiveConnectorName, bottomRoot, particleLayer,
  setIslandExpanded, hasPendingUpdateBanner, showToast, openOrToggleDrawer,
  fillCurrentChatTicket, isConnectorActiveNow, syncNoteCountDisplay, triggerActivateConnector,
  canAddWorkspace, shuttleState, syncAnchors, activeApprovals, submitStopCall, currentChatPath,
  currentChatSession, renderTop, getActiveMcpSignal, renderAll, live,
}) {
  function renderBottom(skipSync = false) {
    if ((desktop && !toolbarOnly) || transport.reviewOnly) return;
    const dash = state.dashboard;
    const contextInvalidated = isExtensionContextInvalidated(state.transportError);
    const svcState = state.transportError
      ? "error"
      : !dash
        ? "loading"
        : dash.service?.state === "ready"
          ? "ready"
          : "offline";

    const active = activeApprovals();
    const mcpSignal = getActiveMcpSignal();
    const hasPoppedCard = Boolean(
      state.drawerTab ||
        state.connectorPicker ||
        (active.length > 0 && !state.cardMinimized) ||
        (state.detectedConsentCards.length > 0 && !state.webCardMinimized)
    );
    const needsPair =
      svcState === "ready" &&
      dash?.enforcement === "active" &&
      (dash?.connections?.length ?? 0) === 0;
    const dotState = contextInvalidated
      ? "reload"
      : needsPair ? "waiting"
      : svcState === "ready" && mcpSignal.active
        ? mcpSignal.risk === "high"
          ? "calling-high"
          : hasPoppedCard
            ? "calling-paused"
            : "calling"
        : svcState;

    const islandMode = toolbarOnly ? Boolean(live.toolbarLayout?.home) : !live.cachedFound?.explicit && live.lastIsHomeMode;
    const visualIsland = shuttleState.active && shuttleState.holdFrames > 0 ? !shuttleState.targetIsHome : islandMode;
    const hasUrgentIslandActivity = Boolean(
      (mcpSignal.active && !mcpSignal.passiveGlow) ||
        active.length > 0 ||
        state.detectedConsentCards.length > 0 ||
        state.drawerTab ||
        state.connectorPicker
    );
    const isShuttleReturning = Boolean(
      shuttleState.active &&
        shuttleState.targetIsHome &&
        shuttleState.holdFrames === 0 &&
        !shuttleState.compactSwitched &&
        !state.islandExpanded &&
        !hasUrgentIslandActivity
    );
    const islandCompact = Boolean(
      visualIsland && !isShuttleReturning && !state.islandExpanded && !hasUrgentIslandActivity
    );
    const dotAbsorbing = Boolean(state.dotAbsorbUntil && performance.now() < state.dotAbsorbUntil);
    const statusDotEl = el("span", {
      class: "gb-dot",
      "data-s": dotState,
      title: svcState !== "ready" ? null : needsPair ? tr("desktop.waiting")
        : tr("desktop.connected") + " · " + tr(isConnectorActiveNow() ? "desktop.active" : "desktop.inactive"),
      "data-absorb": dotAbsorbing ? "true" : null,
    });
    const statusTextEl = contextInvalidated
      ? el("span", { style: "color:var(--warn);font-weight:450;", text: tr("overlay.barReloadNeeded") })
      : svcState === "offline"
        ? el("span", { style: "color:var(--warn);font-weight:450;", text: tr("overlay.barOffline") })
        : svcState === "error"
          ? el("span", { style: "color:var(--danger);font-weight:450;", text: tr("overlay.barDisconnected") })
          : null;

    const midExtras = [];
    if (toolbarOnly && state.toast) {
      midExtras.push(el("span", { class: "gb-toolbar-message", "data-tone": state.toast.tone, role: "status", text: state.toast.text, title: state.toast.text }));
    } else if (mcpSignal.active && mcpSignal.label) {
      const livePill = el(
        "span",
        {
          class: "gb-bar-live",
          "data-action": mcpSignal.isProgress ? "open-notes-live" : "open-records-live",
          "data-risk": mcpSignal.risk,
          "data-fading": mcpSignal.fading ? "true" : null,
          title: mcpSignal.isProgress
            ? tr("overlay.barProgressHint", { label: mcpSignal.label })
            : mcpSignal.fading
              ? tr("overlay.barDoneHint", { label: mcpSignal.label })
              : tr("overlay.barCallingHint", { label: mcpSignal.label }),
        },
        [el("span", { class: "gb-bar-live-text", text: mcpSignal.label })]
      );
      if (mcpSignal.isProgress) {
        livePill.style.cursor = "pointer";
        livePill.addEventListener("click", () => openOrToggleDrawer("notes"));
      }
      if (mcpSignal.fading && Number.isFinite(mcpSignal.fadeElapsedMs)) {
        livePill.style.animationDelay = `-${(mcpSignal.fadeElapsedMs / 1000).toFixed(3)}s`;
      }
      if (mcpSignal.stopCallId && typeof transport.stopCall === "function") {
        const stopping = state.stoppingCallIds.has(mcpSignal.stopCallId);
        const stopBtn = el(
          "button",
          {
            type: "button",
            class: "gb-stop-pill",
            disabled: stopping,
            "data-call-id": mcpSignal.stopCallId,
            title: stopping ? tr("overlay.barStoppingCmd") : tr("overlay.barStopCmd"),
            "aria-label": stopping ? tr("overlay.barStoppingShort") : tr("overlay.barStopCmd"),
          },
          stopping
            ? [el("span", { text: "…" })]
            : [el("span", { class: "gb-stop-sq", "aria-hidden": "true" })]
        );
        stopBtn.addEventListener("click", () => submitStopCall(mcpSignal.stopCallId));
        midExtras.push(
          el("span", { class: "gb-bar-live-group", "data-risk": mcpSignal.risk }, [livePill, stopBtn])
        );
      } else {
        midExtras.push(livePill);
      }
    }

    if (contextInvalidated) {
      const reloadBtn = el(
        "button",
        {
          type: "button",
          class: "gb-bar-btn",
          "data-action": "reload-page",
          "data-tone": "cobalt",
          title: tr("overlay.contextInvalidatedDesc"),
        },
        [svgIcon("refresh", 12), el("span", { text: tr("overlay.barReloadPage") })]
      );
      reloadBtn.addEventListener("click", () => {
        globalThis.location?.reload?.();
      });
      midExtras.push(el("span", { class: "gb-bar-sep", "aria-hidden": "true" }), reloadBtn);
    } else if (svcState === "error" || svcState === "offline" || needsPair) {
      const guideBtn = el(
        "button",
        {
          type: "button",
          class: "gb-bar-btn",
          "data-tone": "cobalt",
          "data-action": "open-setup",
          "data-active": String(state.drawerTab === "setup"),
        },
        [svgIcon("terminal", 12), el("span", { text: needsPair ? tr(toolbarOnly ? "desktop.waiting" : "overlay.barPairGemini") : tr("overlay.barConnectLocal") })]
      );
      guideBtn.addEventListener("click", () => openOrToggleDrawer("setup"));
      midExtras.push(el("span", { class: "gb-bar-sep", "aria-hidden": "true" }), guideBtn);
    }

    if (active.length > 0) {
      const pendingBtn = el("button", {
        type: "button",
        class: "gb-bar-btn",
        "data-tone": "cobalt",
        text: tr("overlay.barPendingCount", { count: active.length }),
      });
      pendingBtn.addEventListener("click", () => {
        if (toolbarOnly) {
          const pending = active.find(item => item.status === "pending");
          return transport.openTab(pending ? `approval:${pending.id}` : "records");
        }
        state.cardMinimized = !state.cardMinimized;
        renderAll();
      });
      midExtras.push(pendingBtn);
    }

    if (state.detectedConsentCards.length > 0) {
      const count = state.detectedConsentCards.length;
      const consentChip = el("button", {
        type: "button",
        class: "gb-bar-btn",
        "data-tone": "warn",
        text: count > 1 ? tr("overlay.barWebConsentCount", { count }) : tr("overlay.webConsentBadge"),
      });
      consentChip.addEventListener("click", () => {
        if (state.drawerTab) {
          state.drawerTab = null;
          state.webCardMinimized = false;
        } else {
          state.webCardMinimized = !state.webCardMinimized;
        }
        renderTop();
        renderBottom();
      });
      midExtras.push(consentChip);
    }

    const right = el("div", { class: "gb-bar-right" });
    if (svcState === "ready" && !needsPair) {
      const isActivated = isConnectorActiveNow();
      const targetConnName = effectiveConnectorName();
      const canFillTicket = dash?.capabilities?.sessionTickets && (toolbarOnly ? transport.supportsTickets : transport.chatTicket);
      const compactActivated = isActivated && !state.activatingConnector;
      const morphElapsed = state.activateMorph
        ? Math.max(0, performance.now() - state.activateMorph.startedAt)
        : Infinity;
      const isMorphing = Boolean(compactActivated && state.activateMorph && morphElapsed < state.activateMorph.durationMs);
      let activateContent;
      if (isMorphing) {
        const delayStr = `-${(morphElapsed / 1000).toFixed(3)}s`;
        const plugWrap = el("span", { class: "gb-act-plug", "aria-hidden": "true" }, [svgIcon("plug", 13)]);
        plugWrap.style.animationDelay = delayStr;
        const dotEl = el("span", { class: "gb-act-dot", "aria-hidden": "true" });
        dotEl.style.animationDelay = delayStr;
        const checkSvg = svgIcon("check", 13);
        const checkPath = checkSvg.querySelector?.("path");
        if (checkPath) checkPath.style.animationDelay = delayStr;
        const checkWrap = el("span", { class: "gb-act-check", "aria-hidden": "true" }, [checkSvg]);
        checkWrap.style.animationDelay = delayStr;
        activateContent = [el("span", { class: "gb-act-morph" }, [plugWrap, dotEl, checkWrap])];
      } else if (compactActivated) {
        activateContent = [svgIcon("check", 13)];
      } else {
        activateContent = [
          svgIcon(isActivated ? "check" : "plug", 13),
          el("span", { text: state.activatingConnector ? tr("overlay.barActivating") : tr("overlay.barActivate") }),
        ];
      }
      const activateBtn = el(
        "button",
        {
          type: "button",
          class: compactActivated ? "gb-bar-btn gb-bar-icon-btn" : "gb-bar-btn",
          "data-action": "activate-connector",
          "data-tone": isActivated ? "ok" : "cobalt",
          "data-activated": String(isActivated),
          "data-morphing": isMorphing ? "true" : null,
          disabled: state.activatingConnector,
          title: isActivated
            ? canFillTicket
              ? tr("overlay.barFillTicketTitle")
              : tr("overlay.barActivatedTitle", { name: targetConnName })
            : canFillTicket
              ? tr("overlay.barActivateWithTicketTitle")
              : tr("overlay.barAttachTitle", { name: targetConnName }),
          "aria-label": isActivated && canFillTicket
            ? tr("overlay.barFillTicket")
            : tr("overlay.barActivateAria", { name: targetConnName }),
        },
        activateContent
      );
      if (isMorphing) {
        activateBtn.style.animationDelay = `-${(morphElapsed / 1000).toFixed(3)}s`;
      }
      activateBtn.addEventListener("click", (event) => {
        if ((toolbarOnly || (transport.mode === "extension" && dash?.capabilities?.sessionTickets)) && !event.isTrusted) return;
        if (!canFillTicket || toolbarOnly) {
          triggerActivateConnector();
          return;
        }
        const pathname = location.pathname;
        const cid = state.selectedConnectionId;
        triggerActivateConnector()
          .then((res) => {
            if (live.destroyed || location.pathname !== pathname || state.selectedConnectionId !== cid) return;
            if (res?.status === "menu_timeout" || res?.status === "not_found" || res?.status === "needs_choice") {
              return fillCurrentChatTicket(pathname, cid);
            }
          })
          .catch((err) => showToast(err.message, "error"));
      });
      right.append(activateBtn);

      if (typeof transport.enqueueNote === "function") {
        const curBarPath = currentChatPath();
        const queuedNotes = (Array.isArray(dash?.ownerNotes) ? dash.ownerNotes : []).filter((n) => {
          if (n.status !== "queued") return false;
          if (n.scope === "session" && n.sessionPath && !isHomeUrlPath(curBarPath)) {
            return n.sessionPath === curBarPath;
          }
          return true;
        });
        const hasQueuedSteer = queuedNotes.some((n) => n.mode === "steer");
        const shownNoteCount = syncNoteCountDisplay(queuedNotes.length, hasQueuedSteer);
        const countTicking = Boolean(
          shownNoteCount > 0 && state.noteCountTickAt && performance.now() - state.noteCountTickAt < 300
        );
        const noteTone =
          hasQueuedSteer || (shownNoteCount > 0 && state.noteCountTone === "warn")
            ? "warn"
            : shownNoteCount > 0
              ? "cobalt"
              : null;
        const notesBtn = el(
          "button",
          {
            type: "button",
            class: "gb-bar-btn gb-bar-icon-btn",
            "data-action": "open-notes",
            "data-active": String(state.drawerTab === "notes"),
            "data-tone": noteTone,
            "aria-label": shownNoteCount > 0 ? tr("overlay.barNotesAriaCount", { count: shownNoteCount }) : tr("overlay.drawerNotes"),
            title:
              shownNoteCount > 0
                ? tr("overlay.barNotesTitleCount", { count: shownNoteCount })
                : tr("overlay.barNotesTitle"),
          },
          shownNoteCount > 0
            ? [
                svgIcon("message", 13),
                el("span", {
                  class: "gb-bar-count",
                  "data-tick": countTicking ? "true" : null,
                  text: String(shownNoteCount),
                }),
              ]
            : [svgIcon("message", 13)]
        );
        notesBtn.addEventListener("click", () => openOrToggleDrawer("notes"));
        right.append(notesBtn);
      }

      // 唯一的权限与项目设置入口：用语义图标 + 色彩表达权限状态，文字仅保留项目名（仅会话覆盖时附短标）
      let settingsLabel = tr("overlay.barSettings");
      let settingsIcon = "sliders";
      let settingsTone = null;
      let settingsTitle = tr("overlay.barSettingsTitle");
      if (state.selectedProjectId && dash) {
        const proj = dash.projects.find((p) => p.id === state.selectedProjectId);
        const summary = describePolicySummary(state.policyBaseline || state.policyDraft, proj, dash.plugins ?? []);
        const curSess = currentChatSession(dash);
        const sessBadge = curSess?.mode && curSess.mode !== "inherit" && SESSION_MODE_BADGE_KEYS[curSess.mode] ? tr(SESSION_MODE_BADGE_KEYS[curSess.mode]) : "";
        settingsLabel = sessBadge ? `${state.selectedProjectId} · ${sessBadge}` : state.selectedProjectId;
        if (curSess?.mode === "disabled") {
          settingsTone = "warn";
          settingsIcon = "shield";
        } else if (curSess?.mode && curSess.mode !== "inherit") {
          settingsTone = "cobalt";
          settingsIcon = "shield";
        } else if (summary.mode === "auto") {
          settingsTone = "auto";
          settingsIcon = "bolt";
        } else if (summary.elevated) {
          settingsTone = "auto";
          settingsIcon = "sliders";
        } else if (summary.mode === "approve") {
          settingsIcon = "shield";
        }
        const modeDesc = summary.detail || summary.barLabel;
        settingsTitle = modeDesc ? `${state.selectedProjectId} · ${modeDesc}` : state.selectedProjectId;
        if (sessBadge) settingsTitle = tr("overlay.barSettingsSessionPrefix", { badge: sessBadge, title: settingsTitle });
      } else if (dash && dash.projects.length === 0 && canAddWorkspace(dash)) {
        settingsLabel = tr("overlay.addWorkspaceBtn");
        settingsTitle = tr("overlay.barAddFirstWsTitle");
      }
      const hasUpdateDot = hasPendingUpdateBanner();
      if (hasUpdateDot) {
        const latestLabel = state.updateInfo?.latestTag || `v${state.updateInfo?.latestVersion}`;
        settingsTitle = tr("overlay.barUpdateSuffix", { title: settingsTitle, tag: latestLabel });
      }
      const settingsBtn = el(
        "button",
        {
          type: "button",
          class: "gb-bar-btn",
          "data-action": "open-settings",
          "data-active": String(state.drawerTab === "settings"),
          "data-tone": settingsTone,
          "data-has-update": hasUpdateDot ? "true" : null,
          title: settingsTitle,
          "aria-label": settingsTitle,
        },
        [
          svgIcon(settingsIcon, 13),
          el("span", { class: "gb-bar-btn-text-cap", text: settingsLabel }),
          hasUpdateDot ? el("span", { class: "gb-update-dot", "aria-hidden": "true" }) : null,
        ]
      );
      settingsBtn.addEventListener("click", () => openOrToggleDrawer("settings"));
      right.append(settingsBtn);
    }

    let barNode;
    if (visualIsland) {
      const brandTitle = contextInvalidated
        ? tr("overlay.islandHintReload")
        : svcState === "offline"
          ? tr("overlay.islandHintOffline")
          : svcState === "error"
            ? tr("overlay.islandHintDisconnected")
            : tr("overlay.islandHintDefault");
      const brandPill = el("span", { class: "gb-brand-pill", title: brandTitle }, [
        el("span", { text: "Gemini Bridge" }),
      ]);
      if (toolbarOnly && svcState === "ready" && !needsPair) {
        brandPill.setAttribute("role", "button");
        brandPill.setAttribute("tabindex", "0");
        brandPill.setAttribute("title", tr("overlay.barRecordsClickTitle"));
        brandPill.addEventListener("click", () => openOrToggleDrawer("records"));
        brandPill.addEventListener("keydown", event => {
          if (event.key === "Enter" || event.key === " ") openOrToggleDrawer("records");
        });
      }
      const extraChildren = [statusDotEl, statusTextEl, ...midExtras];
      if (right.children.length > 0) {
        extraChildren.push(el("span", { class: "gb-island-sep", "aria-hidden": "true" }), right);
      }
      const islandExtra = el(
        "div",
        {
          class: "gb-island-extra",
          "aria-hidden": String(islandCompact),
        },
        extraChildren
      );
      barNode = el(
        "div",
        {
          class: "gb-bar",
          role: islandCompact ? "button" : null,
          tabindex: islandCompact ? "0" : null,
          "aria-label": islandCompact ? tr("overlay.barAriaCompact") : tr("overlay.barAria"),
          "aria-expanded": String(!islandCompact),
          "data-island": "true",
          "data-island-compact": String(islandCompact),
          "data-shuttle-returning": isShuttleReturning ? "true" : null,
        },
        [brandPill, islandExtra]
      );
      barNode.addEventListener("click", (ev) => {
        if (barNode.getAttribute("data-island-compact") !== "true") return;
        ev.stopPropagation();
        clearTimeout(live.islandHoverTimer);
        setIslandExpanded(true);
      });
      barNode.addEventListener("keydown", (ev) => {
        if (barNode.getAttribute("data-island-compact") !== "true") return;
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          ev.stopPropagation();
          clearTimeout(live.islandHoverTimer);
          setIslandExpanded(true);
        }
      });
    } else {
      const canOpenRecordsFromBar = svcState === "ready" && !needsPair;
      const idleHint =
        canOpenRecordsFromBar && midExtras.length === 0
          ? el("span", { class: "gb-bar-records-hint", "aria-hidden": "true", text: tr("overlay.barRecordsHint") })
          : null;
      const left = el(
        "div",
        {
          class: "gb-bar-left",
          "data-records-trigger": canOpenRecordsFromBar ? "true" : null,
          "data-active": canOpenRecordsFromBar ? String(state.drawerTab === "records") : null,
          role: canOpenRecordsFromBar ? "button" : null,
          tabindex: canOpenRecordsFromBar ? "0" : null,
          title: canOpenRecordsFromBar ? tr("overlay.barRecordsClickTitle") : null,
          "aria-label": canOpenRecordsFromBar ? tr("overlay.viewRecords") : null,
        },
        [
          el("span", { class: "gb-brand-pill" }, [statusDotEl, statusTextEl]),
          ...midExtras,
          idleHint,
        ]
      );
      if (canOpenRecordsFromBar) {
        left.addEventListener("click", (ev) => {
          if (ev.target?.closest?.("button")) return;
          openOrToggleDrawer("records");
        });
        left.addEventListener("keydown", (ev) => {
          if (ev.target !== left) return;
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            openOrToggleDrawer("records");
          }
        });
      }
      const barChildren =
        right.children.length > 0
          ? [left, el("span", { class: "gb-island-sep", "aria-hidden": "true" }), right]
          : [left];
      barNode = el(
        "div",
        {
          class: "gb-bar",
          "data-island": "false",
          "data-island-compact": "false",
        },
        barChildren
      );
    }

    // 光晕三态生命周期：on（柔和点亮） -> fading（1.1s 边旋转边柔和黯淡） -> off（卸载图层零开销）
    let glowPhase = "off";
    let glowMode = "idle";
    let glowRisk = "normal";
    let glowFadeDelay = "0s";
    const nowPerf = performance.now();

    if (mcpSignal.active) {
      if (!state.glowActiveSince) state.glowActiveSince = nowPerf;
      if (state.glowFade) {
        state.glowFade = null;
        clearTimeout(live.glowFadeTimer);
        live.glowFadeTimer = null;
      }
      state.lastGlowMeta = { mode: mcpSignal.mode, risk: mcpSignal.risk };
      glowPhase = "on";
      glowMode = mcpSignal.mode;
      glowRisk = mcpSignal.risk;
      const inElapsed = Math.min(340, Math.max(0, nowPerf - state.glowActiveSince));
      glowFadeDelay = `-${(inElapsed / 1000).toFixed(3)}s`;
    } else {
      if (state.glowActiveSince && state.lastGlowMeta) {
        state.glowActiveSince = 0;
        state.glowFade = {
          mode: state.lastGlowMeta.mode,
          risk: state.lastGlowMeta.risk,
          startedAt: nowPerf,
        };
        clearTimeout(live.glowFadeTimer);
        live.glowFadeTimer = setTimeout(() => {
          state.glowFade = null;
          state.lastGlowMeta = null;
          live.glowFadeTimer = null;
          renderBottom();
        }, 1140);
      }
      if (state.glowFade) {
        const fadeElapsed = Math.max(0, nowPerf - state.glowFade.startedAt);
        if (fadeElapsed < 1120) {
          glowPhase = "fading";
          glowMode = state.glowFade.mode;
          glowRisk = state.glowFade.risk;
          glowFadeDelay = `-${(fadeElapsed / 1000).toFixed(3)}s`;
        } else {
          state.glowFade = null;
          state.lastGlowMeta = null;
        }
      }
    }

    const shellChildren = [];
    if (glowPhase !== "off") {
      // 与权限确认卡片共用完全一致的相位同步公式，点亮与黯淡淡出全程不断档
      const durMs = orbitDuration(glowMode === "pending");
      const orbitDelay = `-${((nowPerf % durMs) / 1000).toFixed(3)}s`;
      const haloOrbit = el("div", { class: "gb-bar-orbit" });
      haloOrbit.style.animationDelay = orbitDelay;
      const ringOrbit = el("div", { class: "gb-bar-orbit" });
      ringOrbit.style.animationDelay = orbitDelay;
      const haloWrap = el("div", { class: "gb-bar-halo", "aria-hidden": "true" }, [haloOrbit]);
      haloWrap.style.animationDelay = glowFadeDelay;
      const ringWrap = el("div", { class: "gb-bar-ring", "aria-hidden": "true" }, [ringOrbit]);
      ringWrap.style.animationDelay = glowFadeDelay;
      if (glowPhase === "fading") {
        barNode.style.animationDelay = glowFadeDelay;
      }
      shellChildren.push(haloWrap, ringWrap);
    }
    shellChildren.push(barNode);

    const shell = el(
      "div",
      {
        class: "gb-bar-shell",
        "data-calling": String(mcpSignal.active),
        "data-glow": glowPhase,
        "data-glow-paused": String(hasPoppedCard),
        "data-call-mode": glowMode,
        "data-risk": glowRisk,
      },
      shellChildren
    );

    bottomRoot.replaceChildren(shell, particleLayer);
    if (!skipSync && islandMode && !shuttleState.active) {
      syncAnchors(false);
    }
  }

  return { renderBottom };
}
