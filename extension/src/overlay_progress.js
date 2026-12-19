import { buildDisplayTimeline, formatElapsedDuration, formatToolDuration, formatToolRowTitle } from "./turn_progress.js";
import { t as tr } from "./i18n.js";
import { formatAction } from "./renderers.js";
import { isHomeUrlPath } from "./overlay_page.js";

export function createProgress({
  transport, toolbarOnly, state, allUserTurns, currentChatPath, isResponseVisuallySettled,
  composerHasDraftText, isGeminiGenerating, turnViewMap, turnProgressTracker, live,
}) {
  const NATIVE_STEPS_SELECTOR = [
    "model-thoughts",
    "thought-summary",
    "thoughts-container",
    "thinking-block",
    "processing-state",
    "task-progress",
    ".thinking-header",
    ".thinking-collapsible",
    '[data-test-id="model-thoughts"]',
    '[data-test-id="thoughts-container"]',
    '[data-test-id="thought-summary"]',
    '[data-test-id="thinking-block"]',
    '[data-test-id="task-progress"]',
    '[data-test-id="step-list"]',
    ".thoughts-container",
    ".model-thoughts",
    ".thought-container",
  ].join(", ");

  function isUnsafeNativeStepCandidate(elNode, card) {
    if (!elNode || elNode === card) return true;
    if (card && (card.contains?.(elNode) || elNode.contains?.(card))) return true;
    if (elNode.closest?.('[data-gb-inline-progress="1"]')) return true;
    if (
      elNode.matches?.("message-content, .markdown-main-panel, .markdown, .model-response-text, .response-content") ||
      elNode.querySelector?.("message-content, .markdown-main-panel")
    ) {
      return true;
    }
    if (elNode.querySelector?.('[role="alert"], [role="dialog"], [data-gb-hijacked]')) return true;
    for (const c of state.detectedConsentCards) {
      const cEl = c?.cardEl;
      if (cEl && (elNode === cEl || elNode.contains?.(cEl) || cEl.contains?.(elNode))) return true;
    }
    return false;
  }

  function findSafeNativeStepNodes(targetResp, card) {
    if (!targetResp || typeof targetResp.querySelectorAll !== "function") return [];
    const raw = [...targetResp.querySelectorAll(NATIVE_STEPS_SELECTOR)];
    const safe = [];
    for (const node of raw) {
      if (isUnsafeNativeStepCandidate(node, card)) continue;
      if (safe.some((parent) => parent === node || parent.contains?.(node))) continue;
      safe.push(node);
    }
    return safe;
  }

  function restoreUnownedNativeSteps(ownedSet = null) {
    for (const node of document.querySelectorAll('[data-gb-native-steps-hidden="1"]')) {
      if (!ownedSet || !ownedSet.has(node)) {
        node.removeAttribute("data-gb-native-steps-hidden");
      }
    }
  }

  function setNativeNodesHidden(nodes, hidden) {
    for (const node of nodes) {
      if (hidden) {
        if (node.getAttribute?.("data-gb-native-steps-hidden") !== "1") {
          node.setAttribute("data-gb-native-steps-hidden", "1");
        }
      } else if (node.getAttribute?.("data-gb-native-steps-hidden") === "1") {
        node.removeAttribute("data-gb-native-steps-hidden");
      }
    }
  }

  function clearInlineProgressCards(keepSet = null) {
    for (const node of document.querySelectorAll('[data-gb-inline-progress="1"]')) {
      if (!keepSet || !keepSet.has(node)) node.remove();
    }
    if (!keepSet) {
      turnViewMap.clear();
      restoreUnownedNativeSteps(null);
    } else {
      for (const [k, v] of turnViewMap.entries()) {
        if (!v?.card || !keepSet.has(v.card)) turnViewMap.delete(k);
      }
    }
  }

  function alignInlineProgressCard(card, mountHost) {
    if (!card || !mountHost || typeof mountHost.getBoundingClientRect !== "function") return;
    const hostRect = mountHost.getBoundingClientRect();
    if (!hostRect || hostRect.width < 120) return;

    let refRect = null;
    const candidates = mountHost.querySelectorAll("p, ul, ol, h1, h2, h3, pre, blockquote");
    for (const elNode of candidates) {
      if (elNode === card || card.contains?.(elNode) || elNode.closest?.('[data-gb-inline-progress="1"]')) continue;
      if (typeof elNode.getBoundingClientRect !== "function") continue;
      const r = elNode.getBoundingClientRect();
      if (r && r.width >= 120 && r.height >= 10 && (r.width < hostRect.width - 24 || r.left - hostRect.left > 16)) {
        refRect = r;
        break;
      }
    }

    if (!refRect) {
      const pillEl = live.cachedFound?.pill;
      if (pillEl && typeof pillEl.getBoundingClientRect === "function") {
        const pr = pillEl.getBoundingClientRect();
        if (pr && pr.width >= 300 && (pr.width < hostRect.width - 24 || pr.left - hostRect.left > 16)) {
          refRect = pr;
        }
      }
    }

    if (!refRect) {
      if (card.style.marginLeft) card.style.marginLeft = "";
      if (card.style.maxWidth) card.style.maxWidth = "";
      return;
    }

    const offsetLeft = Math.max(0, Math.round(refRect.left - hostRect.left));
    const targetWidth = Math.max(240, Math.round(refRect.width));
    card.style.marginLeft = offsetLeft > 4 ? `${offsetLeft}px` : "";
    card.style.maxWidth = `${targetWidth}px`;
  }

  function realignAllInlineProgressCards() {
    for (const viewState of turnViewMap.values()) {
      if (viewState?.card && viewState?.mountHost) {
        alignInlineProgressCard(viewState.card, viewState.mountHost);
      }
    }
  }

  function createInlineProgressPlanIcon(status, options = {}) {
    const morphDone = Boolean(options?.morphDone && status === "done");
    const wrap = document.createElement("span");
    wrap.className = "gb-inline-progress-plan-ico";
    wrap.setAttribute("aria-hidden", "true");
    if (morphDone) {
      wrap.setAttribute("data-morph-done", "1");
    }
    if (typeof document.createElementNS === "function") {
      const ns = "http://www.w3.org/2000/svg";
      const makeSvg = (cls = "") => {
        const svg = document.createElementNS(ns, "svg");
        svg.setAttribute("width", "15");
        svg.setAttribute("height", "15");
        svg.setAttribute("viewBox", "0 0 16 16");
        svg.setAttribute("fill", "none");
        if (cls) svg.setAttribute("class", cls);
        return svg;
      };
      const makeRing = (stroke, cls = "") => {
        const c = document.createElementNS(ns, "circle");
        c.setAttribute("cx", "8");
        c.setAttribute("cy", "8");
        c.setAttribute("r", "6.25");
        c.setAttribute("stroke-width", "1.4");
        c.setAttribute("stroke", stroke);
        if (cls) c.setAttribute("class", cls);
        return c;
      };
      if (status === "done") {
        if (morphDone) {
          const outSvg = makeSvg("gb-plan-morph-out");
          const outRing = makeRing("var(--gb-plan-accent, #4b83ff)");
          const outDot = document.createElementNS(ns, "circle");
          outDot.setAttribute("cx", "8");
          outDot.setAttribute("cy", "8");
          outDot.setAttribute("r", "2.6");
          outDot.setAttribute("fill", "var(--gb-plan-accent, #4b83ff)");
          outSvg.append(outRing, outDot);
          wrap.append(outSvg);
        }
        const svg = makeSvg(morphDone ? "gb-plan-morph-in" : "");
        const circle = makeRing("#4ade80");
        const path = document.createElementNS(ns, "path");
        path.setAttribute("d", "M5.2 8.2L7.1 10.1L10.9 6.1");
        path.setAttribute("stroke", "#4ade80");
        path.setAttribute("stroke-width", "1.5");
        path.setAttribute("stroke-linecap", "round");
        path.setAttribute("stroke-linejoin", "round");
        if (morphDone) path.setAttribute("class", "gb-plan-check");
        svg.append(circle, path);
        wrap.append(svg);
        return wrap;
      }
      const svg = makeSvg();
      if (status === "in_progress") {
        const circle = makeRing("var(--gb-plan-accent, #4b83ff)", "gb-plan-ring");
        const dot = document.createElementNS(ns, "circle");
        dot.setAttribute("cx", "8");
        dot.setAttribute("cy", "8");
        dot.setAttribute("r", "2.6");
        dot.setAttribute("fill", "var(--gb-plan-accent, #4b83ff)");
        dot.setAttribute("class", "gb-plan-dot");
        svg.append(circle, dot);
      } else if (status === "blocked") {
        const circle = makeRing("#f87171");
        const line = document.createElementNS(ns, "path");
        line.setAttribute("d", "M8 4.8V8.6M8 10.9V11.2");
        line.setAttribute("stroke", "#f87171");
        line.setAttribute("stroke-width", "1.5");
        line.setAttribute("stroke-linecap", "round");
        svg.append(circle, line);
      } else {
        const circle = makeRing("currentColor");
        circle.setAttribute("stroke-opacity", "0.35");
        svg.append(circle);
      }
      wrap.append(svg);
      return wrap;
    }
    const glyph = { done: "✓", in_progress: "●", blocked: "!", pending: "○" };
    wrap.textContent = glyph[status] || "○";
    return wrap;
  }

  function appendInlineRichText(elNode, text) {
    const raw = String(text ?? "");
    const parts = raw.split(/(`[^`\n]+`)/g);
    for (const part of parts) {
      if (!part) continue;
      if (part.length >= 3 && part.startsWith("`") && part.endsWith("`")) {
        const code = document.createElement("code");
        code.textContent = part.slice(1, -1);
        elNode.append(code);
      } else {
        elNode.append(part);
      }
    }
  }

  function formatInlineProgressOriginLabel(turn, now = Date.now()) {
    const isLive = turn.status === "live";
    const elapsedMs = isLive ? Math.max(0, now - turn.startedAt) : turn.elapsedMs;
    const elapsedText = formatElapsedDuration(elapsedMs, tr);
    return elapsedText
      ? `${tr("overlay.progressMidTurnBadge")} · ${elapsedText}`
      : tr("overlay.progressMidTurnBadge");
  }

  function createNativeSwapIcon() {
    if (typeof document.createElementNS === "function") {
      const ns = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(ns, "svg");
      svg.setAttribute("width", "14");
      svg.setAttribute("height", "14");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("fill", "none");
      svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", "2");
      svg.setAttribute("stroke-linecap", "round");
      svg.setAttribute("stroke-linejoin", "round");
      svg.setAttribute("aria-hidden", "true");
      for (const d of [
        "M16 3l4 4-4 4",
        "M20 7H4",
        "M8 21l-4-4 4-4",
        "M4 17h16",
      ]) {
        const p = document.createElementNS(ns, "path");
        p.setAttribute("d", d);
        svg.append(p);
      }
      return svg;
    }
    const span = document.createElement("span");
    span.setAttribute("aria-hidden", "true");
    span.textContent = "⇄";
    return span;
  }

  function applyInlineProgressToggleState(card, isLive, convOpen, stepsOpen) {
    const tickerOverflow = card.getAttribute("data-ticker-overflow") === "true";
    const inTicker = card.getAttribute("data-ticker") === "true" && tickerOverflow;
    const convExpanded = Boolean(convOpen && !inTicker);
    card.setAttribute("data-live", isLive ? "true" : "false");
    card.setAttribute("data-conv-open", convOpen ? "true" : "false");
    card.setAttribute("data-conv-expanded", convExpanded ? "true" : "false");
    card.setAttribute("data-steps-open", stepsOpen ? "true" : "false");
    card.setAttribute("data-collapsed", !convOpen && !stepsOpen ? "true" : "false");
    const convBtn = card.querySelector('[data-gb-inline-progress-conv-toggle="1"]');
    if (convBtn) convBtn.setAttribute("aria-expanded", convExpanded ? "true" : "false");
    const stepsBtn = card.querySelector('[data-gb-inline-progress-steps-toggle="1"]');
    if (stepsBtn) stepsBtn.setAttribute("aria-expanded", stepsOpen ? "true" : "false");
  }

  function tickLiveInlineProgressElapsed() {
    if (live.destroyed || document.hidden) return;
    const now = Date.now();
    for (const viewState of turnViewMap.values()) {
      const turn = viewState?.turnRef;
      if (!turn || turn.status !== "live" || !viewState.card) continue;
      const labelNode = viewState.card.querySelector('[data-gb-inline-progress-label="1"]');
      if (labelNode) {
        const nextText = formatInlineProgressOriginLabel(turn, now);
        if (labelNode.textContent !== nextText) {
          labelNode.textContent = nextText;
        }
      }
      const runningMetaNodes = viewState.card.querySelectorAll?.('[data-gb-inline-progress-tool-elapsed="1"]') ?? [];
      for (const node of runningMetaNodes) {
        const startedAt = Number(node.getAttribute?.("data-started-at"));
        if (!Number.isFinite(startedAt) || startedAt <= 0) continue;
        const durText = formatToolDuration(Math.max(1000, now - startedAt), tr);
        const stLabel = buildToolStatusLabel("running");
        const nextMeta = durText ? `${stLabel} · ${durText}` : stLabel;
        if (node.textContent !== nextMeta) node.textContent = nextMeta;
      }
    }
  }

  function createInlineProgressNoteRow(entry) {
    const status = String(entry.status || "queued");
    const row = document.createElement("div");
    row.className = "gb-inline-progress-note gb-inline-progress-item";
    row.setAttribute("data-gb-inline-progress-note", "1");
    row.setAttribute("data-note-id", String(entry.id || ""));
    row.setAttribute("data-status", status);

    const badge = document.createElement("span");
    badge.className = "gb-inline-progress-note-badge";
    badge.textContent = tr("overlay.progressNoteBadge");

    const text = document.createElement("span");
    text.className = "gb-inline-progress-note-text";
    text.textContent = String(entry.text || "");

    const statusWrap = document.createElement("span");
    statusWrap.className = "gb-inline-progress-note-status";
    const dot = document.createElement("span");
    dot.className = "gb-inline-progress-note-dot";
    dot.setAttribute("aria-hidden", "true");
    const statusKey = `overlay.progressNoteStatus.${status}`;
    const statusLabel = tr(statusKey);
    const statusText = document.createElement("span");
    statusText.textContent = statusLabel === statusKey ? status : statusLabel;
    statusWrap.append(dot, statusText);

    row.append(badge, text, statusWrap);
    return row;
  }

  function buildToolStatusLabel(status) {
    const key = `overlay.progressToolStatus.${status}`;
    const translated = tr(key);
    return translated === key ? String(status || "") : translated;
  }

  function createInlineProgressToolRow(entry, viewState) {
    const isGroup = entry.type === "tool_group";
    const rowId = String(entry.id || "");
    const isOpen = viewState.expandedTools.has(rowId);
    const status = isGroup ? "succeeded" : String(entry.status || "succeeded");

    const row = document.createElement("div");
    row.className = "gb-inline-progress-tool gb-inline-progress-item";
    row.setAttribute("data-gb-inline-progress-tool", "1");
    row.setAttribute("data-tool-id", rowId);
    row.setAttribute("data-status", status);
    row.setAttribute("data-open", isOpen ? "true" : "false");
    if (isGroup) row.setAttribute("data-tool-group", "1");

    const head = document.createElement("button");
    head.type = "button";
    head.className = "gb-inline-progress-tool-head";
    head.setAttribute("data-gb-inline-progress-tool-toggle", "1");
    head.setAttribute("aria-expanded", isOpen ? "true" : "false");

    const dot = document.createElement("span");
    dot.className = "gb-inline-progress-tool-dot";
    dot.setAttribute("aria-hidden", "true");

    const title = document.createElement("span");
    title.className = "gb-inline-progress-tool-title";
    title.textContent = isGroup
      ? tr("overlay.progressToolReadGroup", { count: entry.items.length })
      : formatToolRowTitle(entry, tr, formatAction);

    const meta = document.createElement("span");
    meta.className = "gb-inline-progress-tool-meta";
    if (!isGroup) {
      const stLabel = buildToolStatusLabel(status);
      if (status === "running") {
        const startedAt = Number(entry.startedAtMs || entry.ts || 0);
        const liveDur = startedAt > 0 && Date.now() - startedAt >= 1000
          ? formatToolDuration(Date.now() - startedAt, tr)
          : "";
        meta.setAttribute("data-gb-inline-progress-tool-elapsed", "1");
        if (startedAt > 0) meta.setAttribute("data-started-at", String(startedAt));
        meta.textContent = liveDur ? `${stLabel} · ${liveDur}` : stLabel;
      } else {
        const dur = formatToolDuration(entry.durationMs, tr);
        meta.textContent = dur ? `${stLabel} · ${dur}` : stLabel;
      }
    }

    const chev = document.createElement("span");
    chev.className = "gb-inline-progress-tool-chev";
    chev.setAttribute("aria-hidden", "true");
    chev.textContent = "›";

    head.append(dot, title);
    if (meta.textContent) head.append(meta);
    head.append(chev);

    head.addEventListener("click", (ev) => {
      ev?.preventDefault?.();
      ev?.stopPropagation?.();
      const nextOpen = row.getAttribute("data-open") !== "true";
      if (nextOpen) viewState.expandedTools.add(rowId);
      else viewState.expandedTools.delete(rowId);
      row.setAttribute("data-open", nextOpen ? "true" : "false");
      head.setAttribute("aria-expanded", nextOpen ? "true" : "false");
    });

    const body = document.createElement("div");
    body.className = "gb-inline-progress-tool-body";
    const bodyInner = document.createElement("div");
    bodyInner.className = "gb-inline-progress-tool-body-inner";
    const detail = document.createElement("div");
    detail.className = "gb-inline-progress-tool-detail";

    if (isGroup) {
      const ul = document.createElement("ul");
      ul.className = "gb-inline-progress-tool-sublist";
      for (const sub of entry.items) {
        const li = document.createElement("li");
        li.className = "gb-inline-progress-tool-subitem";
        const subTitle = document.createElement("span");
        subTitle.textContent = sub.summary || formatToolRowTitle(sub, tr, formatAction);
        const subDur = document.createElement("span");
        subDur.className = "gb-inline-progress-tool-meta";
        subDur.textContent = formatToolDuration(sub.durationMs, tr);
        li.append(subTitle);
        if (subDur.textContent) li.append(subDur);
        ul.append(li);
      }
      detail.append(ul);
    } else {
      const summaryLine = document.createElement("div");
      summaryLine.textContent = entry.summary || formatAction(entry.action, entry.actionLabel);
      detail.append(summaryLine);

      const metaParts = [];
      if (entry.projectId) metaParts.push(entry.projectId);
      metaParts.push(buildToolStatusLabel(status));
      const dur = formatToolDuration(entry.durationMs, tr);
      if (dur) metaParts.push(dur);
      const metaLine = document.createElement("div");
      metaLine.className = "gb-inline-progress-tool-detail-meta";
      metaLine.textContent = metaParts.join(" · ");
      detail.append(metaLine);

      if (entry.log) {
        const logLine = document.createElement("div");
        logLine.className = "gb-inline-progress-tool-detail-meta";
        logLine.textContent = entry.log;
        detail.append(logLine);
      }
    }

    bodyInner.append(detail);
    body.append(bodyInner);
    row.append(head, body);
    return row;
  }

  function renderTurnProgressCard(domTurnKey, turn, targetResp, force = false) {
    let viewState = turnViewMap.get(domTurnKey);
    if (!viewState) {
      viewState = {
        turnKey: domTurnKey,
        turnRef: turn,
        card: null,
        mountedTarget: null,
        mountHost: null,
        lastContentKey: "",
        manualConvOpen: null,
        manualStepsOpen: null,
        showNativeSteps: false,
        nativeNodes: [],
        expandedTools: new Set(),
        planStatusByKey: new Map(),
        tickerExpanded: false,
        userScrolledUp: false,
        lastScrollTop: null,
        autoScrollUntil: 0,
        seenItemIds: new Set(),
      };
      turnViewMap.set(domTurnKey, viewState);
    } else {
      viewState.turnRef = turn;
    }

    const isLive = turn.status === "live";
    const latestPlan = Array.isArray(turn.plan) ? turn.plan : [];
    const hasSteps = latestPlan.length > 0;
    const convOpen = viewState.manualConvOpen !== null ? viewState.manualConvOpen : isLive;
    const stepsOpen = hasSteps
      ? (viewState.manualStepsOpen !== null ? viewState.manualStepsOpen : isLive)
      : false;
    const doneCount = latestPlan.filter((i) => i?.status === "done").length;
    const allDone = hasSteps && doneCount === latestPlan.length;
    const originText = formatInlineProgressOriginLabel(turn);
    const displayTimeline = buildDisplayTimeline(turn.timeline);

    const mountHost =
      targetResp.querySelector(".markdown-main-panel, .markdown, message-content, .model-response-text, .response-content") ||
      targetResp;
    let card = viewState.card;
    if (!card || !targetResp.contains?.(card)) {
      card = targetResp.querySelector('[data-gb-inline-progress="1"]');
    }

    const nativeNodes = findSafeNativeStepNodes(targetResp, card);
    viewState.nativeNodes = nativeNodes;
    const hasNativeToggle = state.replaceNativeSteps && nativeNodes.length > 0;
    const shouldHideNative = hasNativeToggle && !viewState.showNativeSteps;
    setNativeNodesHidden(nativeNodes, shouldHideNative);

    const tickerOverflow = displayTimeline.length >= 4;
    const tickerActive = Boolean(isLive && convOpen && !viewState.tickerExpanded);

    const contentKey = JSON.stringify([
      displayTimeline.map((item) =>
        item.type === "message"
          ? ["m", item.id, item.summary]
          : item.type === "note"
            ? ["n", item.id, item.text, item.status]
            : item.type === "tool_group"
              ? ["g", item.id, item.items.map((x) => [x.id, x.summary, x.durationMs ?? 0])]
              : ["t", item.id, item.action, item.status, item.summary, item.durationMs ?? 0, item.log ?? ""]
      ),
      turn.stage,
      turn.step ?? "",
      Boolean(turn.needAttention),
      latestPlan.map((i) => [i?.item, i?.status]),
      isLive ? "live" : originText,
      tr("overlay.progressMidTurnBadge"),
      hasNativeToggle,
      tickerActive,
    ]);

    // 内容未变时仅就地更新展开态与耗时文案，保证 CSS 过渡动画不被打断
    if (!force && card && viewState.mountedTarget === targetResp && viewState.lastContentKey === contentKey) {
      const labelNode = card.querySelector('[data-gb-inline-progress-label="1"]');
      if (labelNode && labelNode.textContent !== originText) {
        labelNode.textContent = originText;
      }
      const nativeBtn = card.querySelector('[data-gb-inline-progress-native-toggle="1"]');
      if (nativeBtn) {
        const nativeLabel = viewState.showNativeSteps
          ? tr("overlay.progressHideNative")
          : tr("overlay.progressShowNative");
        nativeBtn.setAttribute("aria-pressed", viewState.showNativeSteps ? "true" : "false");
        nativeBtn.setAttribute("title", nativeLabel);
        nativeBtn.setAttribute("aria-label", nativeLabel);
      }
      applyInlineProgressToggleState(card, isLive, convOpen, stepsOpen);
      if (card.parentElement !== mountHost || mountHost.firstChild !== card) {
        mountHost.insertBefore(card, mountHost.firstChild);
      }
      alignInlineProgressCard(card, mountHost);
      viewState.card = card;
      viewState.mountHost = mountHost;
      return { card, hiddenNativeNodes: shouldHideNative ? nativeNodes : [] };
    }

    if (!card) {
      card = document.createElement("div");
      card.className = "gb-inline-progress";
      card.setAttribute("data-gb-inline-progress", "1");
    }
    card.setAttribute("data-turn-key", domTurnKey);
    card.setAttribute("data-progress-id", String(turn.latestProgressId ?? ""));
    card.setAttribute("data-stage", String(turn.stage ?? "explore"));
    card.setAttribute("data-attention", turn.needAttention ? "true" : "false");
    card.setAttribute("data-all-done", allDone ? "true" : "false");
    card.setAttribute("data-ticker", tickerActive ? "true" : "false");
    card.setAttribute("data-ticker-overflow", tickerOverflow ? "true" : "false");

    const bar = document.createElement("div");
    bar.className = "gb-inline-progress-bar";

    const convBtn = document.createElement("button");
    convBtn.type = "button";
    convBtn.className = "gb-inline-progress-conv-btn";
    convBtn.setAttribute("data-gb-inline-progress-conv-toggle", "1");
    const convLabel = document.createElement("span");
    convLabel.setAttribute("data-gb-inline-progress-label", "1");
    convLabel.textContent = originText;
    const chevron = document.createElement("span");
    chevron.className = "gb-inline-progress-chevron";
    chevron.setAttribute("aria-hidden", "true");
    chevron.textContent = "›";
    convBtn.append(convLabel, chevron);
    convBtn.addEventListener("click", (ev) => {
      ev?.preventDefault?.();
      ev?.stopPropagation?.();
      const liveNow = card.getAttribute("data-live") === "true";
      const curConv = card.getAttribute("data-conv-open") === "true";
      const curSteps = card.getAttribute("data-steps-open") === "true";
      const overflowNow = card.getAttribute("data-ticker-overflow") === "true";
      if (liveNow && curConv && overflowNow) {
        viewState.tickerExpanded = !viewState.tickerExpanded;
        if (!viewState.tickerExpanded) viewState.userScrolledUp = false;
        renderTurnProgressCard(domTurnKey, turn, targetResp, true);
        return;
      }
      const nextConv = !curConv;
      viewState.manualConvOpen = nextConv;
      applyInlineProgressToggleState(card, liveNow, nextConv, curSteps);
    });
    bar.append(convBtn);

    if (hasSteps) {
      const stepsBtn = document.createElement("button");
      stepsBtn.type = "button";
      stepsBtn.className = "gb-inline-progress-steps-btn";
      stepsBtn.setAttribute("data-gb-inline-progress-steps-toggle", "1");
      const ring = document.createElement("span");
      ring.className = "gb-inline-progress-ring";
      ring.setAttribute("aria-hidden", "true");
      const stepsLabel = document.createElement("span");
      stepsLabel.textContent = tr("overlay.progressSteps", { done: doneCount, total: latestPlan.length });
      stepsBtn.append(ring, stepsLabel);
      stepsBtn.addEventListener("click", (ev) => {
        ev?.preventDefault?.();
        ev?.stopPropagation?.();
        const curConv = card.getAttribute("data-conv-open") === "true";
        const nextSteps = card.getAttribute("data-steps-open") !== "true";
        viewState.manualStepsOpen = nextSteps;
        applyInlineProgressToggleState(card, card.getAttribute("data-live") === "true", curConv, nextSteps);
      });
      bar.append(stepsBtn);
    }

    if (turn.needAttention) {
      const attn = document.createElement("span");
      attn.className = "gb-inline-progress-attn";
      attn.textContent = tr("overlay.progressAttention");
      bar.append(attn);
    }

    const buildNativeToggleBtn = () => {
      const nativeBtn = document.createElement("button");
      nativeBtn.type = "button";
      nativeBtn.className = "gb-inline-progress-native-btn";
      nativeBtn.setAttribute("data-gb-inline-progress-native-toggle", "1");
      const nativeLabel = viewState.showNativeSteps
        ? tr("overlay.progressHideNative")
        : tr("overlay.progressShowNative");
      nativeBtn.setAttribute("aria-pressed", viewState.showNativeSteps ? "true" : "false");
      nativeBtn.setAttribute("title", nativeLabel);
      nativeBtn.setAttribute("aria-label", nativeLabel);
      nativeBtn.append(createNativeSwapIcon());
      nativeBtn.addEventListener("click", (ev) => {
        ev?.preventDefault?.();
        ev?.stopPropagation?.();
        viewState.showNativeSteps = !viewState.showNativeSteps;
        const latestNative = findSafeNativeStepNodes(targetResp, card);
        viewState.nativeNodes = latestNative;
        setNativeNodesHidden(latestNative, state.replaceNativeSteps && !viewState.showNativeSteps);
        const nextLabel = viewState.showNativeSteps
          ? tr("overlay.progressHideNative")
          : tr("overlay.progressShowNative");
        nativeBtn.setAttribute("aria-pressed", viewState.showNativeSteps ? "true" : "false");
        nativeBtn.setAttribute("title", nextLabel);
        nativeBtn.setAttribute("aria-label", nextLabel);
      });
      return nativeBtn;
    };

    if (hasNativeToggle && !hasSteps) {
      bar.append(buildNativeToggleBtn());
    }

    const children = [bar];

    if (hasSteps) {
      const stepsSec = document.createElement("div");
      stepsSec.className = "gb-inline-progress-section gb-inline-progress-steps-sec";
      const stepsInner = document.createElement("div");
      stepsInner.className = "gb-inline-progress-section-inner";
      const stepsCard = document.createElement("div");
      stepsCard.className = "gb-inline-progress-steps-card";
      if (hasNativeToggle) {
        stepsCard.setAttribute("data-has-native-btn", "1");
        stepsCard.append(buildNativeToggleBtn());
      }
      const ul = document.createElement("ul");
      ul.className = "gb-inline-progress-plan";
      const prevPlanStatuses = viewState.planStatusByKey instanceof Map ? viewState.planStatusByKey : new Map();
      const nextPlanStatuses = new Map();
      for (let planIdx = 0; planIdx < latestPlan.length; planIdx++) {
        const item = latestPlan[planIdx];
        const st = item?.status || "pending";
        const itemText = String(item?.item || "");
        const planKey = `${planIdx}:${itemText}`;
        const prevSt = prevPlanStatuses.get(planKey);
        const morphDone = Boolean(prevSt && prevSt !== "done" && st === "done");
        nextPlanStatuses.set(planKey, st);
        const li = document.createElement("li");
        li.className = "gb-inline-progress-plan-item";
        li.setAttribute("data-status", st);
        const txt = document.createElement("span");
        txt.textContent = itemText;
        li.append(createInlineProgressPlanIcon(st, { morphDone }), txt);
        ul.append(li);
      }
      viewState.planStatusByKey = nextPlanStatuses;
      stepsCard.append(ul);
      stepsInner.append(stepsCard);
      stepsSec.append(stepsInner);
      children.push(stepsSec);
    }

    const convSec = document.createElement("div");
    convSec.className = "gb-inline-progress-section gb-inline-progress-conv-sec";
    const convInner = document.createElement("div");
    convInner.className = "gb-inline-progress-section-inner";
    const convViewport = document.createElement("div");
    convViewport.className = "gb-inline-progress-conv-viewport";
    convViewport.setAttribute("data-gb-inline-progress-viewport", "1");
    convViewport.addEventListener("scroll", () => {
      const sh = Number(convViewport.scrollHeight || 0);
      const st = Number(convViewport.scrollTop || 0);
      const ch = Number(convViewport.clientHeight || 0);
      viewState.lastScrollTop = st;
      if (Date.now() < Number(viewState.autoScrollUntil || 0)) return;
      if (sh > ch) {
        viewState.userScrolledUp = sh - st - ch > 24;
      }
    });
    const convList = document.createElement("div");
    convList.className = "gb-inline-progress-conv-list";
    const historyCutoff = Math.max(0, displayTimeline.length - 2);
    let hasNewItems = false;
    for (let idx = 0; idx < displayTimeline.length; idx++) {
      const entry = displayTimeline[idx];
      const itemKey = `${entry.type}:${entry.id || idx}`;
      const isNewItem = isLive && !viewState.seenItemIds.has(itemKey);
      if (isNewItem) hasNewItems = true;
      viewState.seenItemIds.add(itemKey);
      let rowNode;
      if (entry.type === "message") {
        const p = document.createElement("p");
        p.className = "gb-inline-progress-msg gb-inline-progress-item";
        appendInlineRichText(p, entry.summary);
        rowNode = p;
      } else if (entry.type === "note") {
        rowNode = createInlineProgressNoteRow(entry);
      } else {
        rowNode = createInlineProgressToolRow(entry, viewState);
      }
      if (tickerActive && idx < historyCutoff) {
        rowNode.setAttribute("data-history", "true");
      }
      if (isNewItem) {
        rowNode.setAttribute("data-enter", "1");
      }
      convList.append(rowNode);
    }
    convViewport.append(convList);
    convInner.append(convViewport);
    const convHorizon = document.createElement("div");
    convHorizon.className = "gb-inline-progress-horizon";
    convHorizon.setAttribute("aria-hidden", "true");
    if (hasNewItems && isLive) {
      convHorizon.setAttribute("data-pulse", "1");
    }
    convInner.append(convHorizon);
    convSec.append(convInner);
    children.push(convSec);

    const wasTicker = card.getAttribute("data-ticker") === "true";
    const prevViewport = wasTicker ? card.querySelector?.('[data-gb-inline-progress-viewport="1"]') : null;
    const prevScrollTop = !wasTicker
      ? null
      : prevViewport && typeof prevViewport.scrollTop === "number"
        ? prevViewport.scrollTop
        : typeof viewState.lastScrollTop === "number"
          ? viewState.lastScrollTop
          : null;

    card.replaceChildren(...children);
    applyInlineProgressToggleState(card, isLive, convOpen, stepsOpen);

    if (card.parentElement !== mountHost || mountHost.firstChild !== card) {
      mountHost.insertBefore(card, mountHost.firstChild);
    }
    alignInlineProgressCard(card, mountHost);

    if (tickerActive && typeof convViewport.scrollHeight === "number") {
      const maxScroll = Math.max(0, convViewport.scrollHeight - (Number(convViewport.clientHeight) || 0));
      if (viewState.userScrolledUp && prevScrollTop !== null) {
        const keepTop = Math.min(prevScrollTop, maxScroll);
        convViewport.scrollTop = keepTop;
        viewState.lastScrollTop = keepTop;
      } else {
        convViewport.scrollTop = maxScroll;
        viewState.lastScrollTop = maxScroll;
        const scrollDelta = prevScrollTop !== null ? maxScroll - prevScrollTop : 0;
        if (hasNewItems && scrollDelta > 2) {
          const reduceMotion = Boolean(
            typeof window !== "undefined" &&
              typeof window.matchMedia === "function" &&
              window.matchMedia("(prefers-reduced-motion: reduce)").matches
          );
          if (!reduceMotion && typeof convList.animate === "function") {
            const shiftPx = Math.min(scrollDelta, 140);
            try {
              convList.animate(
                [{ transform: `translateY(${shiftPx}px)` }, { transform: "translateY(0)" }],
                { duration: 300, easing: "cubic-bezier(.22, 1, .36, 1)" }
              );
            } catch {}
          }
        }
      }
    }

    viewState.card = card;
    viewState.mountedTarget = targetResp;
    viewState.mountHost = mountHost;
    viewState.lastContentKey = contentKey;
    return { card, hiddenNativeNodes: shouldHideNative ? nativeNodes : [] };
  }

  function isTypingMidLiveTurn(doc, responses = null) {
    if (!turnProgressTracker?.activeTurn) return false;
    if (!composerHasDraftText(doc)) return false;
    const list = responses || doc.querySelectorAll('model-response, [data-test-id="model-response"]');
    const last = list.length > 0 ? list[list.length - 1] : null;
    // Gemini 在生成中一旦输入框有字，就会把「停止」按钮切回「发送」按钮；
    // 只要最新回复尚未出现完成态标记（aria-busy="false" / settled / message-actions），就视为仍在生成中。
    return Boolean(last && !isResponseVisuallySettled(last));
  }

  function syncInlineProgressCard(force = false) {
    if (live.destroyed || toolbarOnly || transport.reviewOnly) return;
    const progressAll = Array.isArray(state.dashboard?.progressUpdates) ? state.dashboard.progressUpdates : [];
    const activeCalls = Array.isArray(state.dashboard?.activeCalls) ? state.dashboard.activeCalls : [];
    const curPath = currentChatPath();
    const responses = document.querySelectorAll('model-response, [data-test-id="model-response"]');
    const userTurns = allUserTurns(document);
    const generatingNow = isGeminiGenerating(document) || isTypingMidLiveTurn(document, responses);

    const matched = turnProgressTracker.sync({
      curPath,
      responses,
      userTurns,
      generating: generatingNow,
      domMcpCalling: state.domMcpCalling,
      progressUpdates: progressAll,
      activeCalls,
      activities: state.activities,
      ownerNotes: Array.isArray(state.dashboard?.ownerNotes) ? state.dashboard.ownerNotes : [],
      onHydrated: () => {
        if (!live.destroyed) syncInlineProgressCard();
      },
      checkStillIdle: () => {
        if (live.destroyed) return false;
        const latestResps = document.querySelectorAll('model-response, [data-test-id="model-response"]');
        const last = latestResps.length > 0 ? latestResps[latestResps.length - 1] : null;
        const respBusy = Boolean(
          last &&
            (last.getAttribute?.("aria-busy") === "true" ||
              last.getAttribute?.("data-turn-status") === "streaming")
        );
        const nowPath = currentChatPath();
        const hasCall = (state.dashboard?.activeCalls ?? []).some(
          (c) => c && (isHomeUrlPath(nowPath) ? true : Boolean(c.sessionPath) && c.sessionPath === nowPath)
        );
        return (
          !respBusy &&
          !isGeminiGenerating(document) &&
          !isTypingMidLiveTurn(document, latestResps) &&
          !hasCall &&
          !state.domMcpCalling
        );
      },
    });

    if (matched.length === 0) {
      clearInlineProgressCards();
      return;
    }

    const activeCards = new Set();
    const ownedHiddenNativeNodes = new Set();
    for (const { domTurnKey, turn, respEl } of matched) {
      const rendered = renderTurnProgressCard(domTurnKey, turn, respEl, force);
      if (rendered?.card) activeCards.add(rendered.card);
      for (const n of rendered?.hiddenNativeNodes ?? []) ownedHiddenNativeNodes.add(n);
    }
    clearInlineProgressCards(activeCards);
    restoreUnownedNativeSteps(ownedHiddenNativeNodes);
  }

  return {
    clearInlineProgressCards, realignAllInlineProgressCards, tickLiveInlineProgressElapsed,
    syncInlineProgressCard,
  };
}
