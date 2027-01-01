import { slideFrame, liquidFrame, capsuleOutline, flightAxis, flightScale } from "./island_motion.js";
import {
  isVisibleRect, findComposerPill, findModesInfo, detectPageTheme, SHUTTLE_Z, computeSafeZIndex,
  saveDockHandoff, consumeDockHandoff, isHomeUrlPath, isAgentUrlPath, isHomePage,
  estimateMainCenterX, findChatScroller, findHomeHeadingEl,
} from "./overlay_page.js";

export function createShuttle({
  transport, desktop, toolbarOnly, state, topHost, bottomHost, badgeHost, topRoot, bottomRoot,
  applyIslandCompactInPlace, setTheme, bindSentHomeTicket, markChatPathActivated,
  prefersReducedMotion, syncConnectorActiveState, renderTop, getActiveMcpSignal,
  ensureRunningPoll, refreshAll, live,
}) {
  let observedPill = null;
  let paddedContainer = null;
  let topPadContainer = null;
  let topPadOrig = "";
  let topPadBasePx = 0;
  let cachedScroller = null;
  let lastChatClearance = 0;
  let chatBarLift = 0;
  let lastIsHomeMode = isHomePage(document, null);
  let lastPathname = location.pathname || "/";
  let lastStableRect = null;
  const shuttleState = {
    active: false,
    targetIsHome: lastIsHomeMode,
    rafId: 0,
    cx: 0,
    y: 0,
    w: 0,
    startY: 0,
    vcx: 0,
    vy: 0,
    vwVel: 0,
    dirY: 1,
    minSafeW: 220,
    passedTarget: false,
    compactSwitched: false,
    lastTs: 0,
    elapsedMs: 0,
    holdFrames: 0,
  };
  let hasInitialAnchor = false;
  let handoffChecked = false;
  let bottomBaseStyled = false;
  let lastSavedHandoffSig = "";
  let trackRaf = 0;
  let trackUntil = 0;


  // 节点与样式缓存：避免动画期间每帧全页 querySelectorAll 与 getComputedStyle 导致主线程掉帧
  let cachedFound = null;
  let cachedModes = null;
  let cachedHeadingEl = null;
  let cachedBaseZ = 992;
  let lastDomScanAt = 0;
  let lastModesScanAt = 0;
  let lastMetaScanAt = 0;


  const pillResizeObserver =
    typeof ResizeObserver === "function"
      ? new ResizeObserver(() => {
          syncAnchors(false);
        })
      : null;

  const topResizeObserver =
    typeof ResizeObserver === "function"
      ? new ResizeObserver(() => {
          syncChatBottomClearance();
        })
      : null;
  topResizeObserver?.observe(topHost);

  function restorePaddedContainer() {
    if (!paddedContainer) return;
    const { node, property, original } = paddedContainer;
    node.style[property] = original;
    node.removeAttribute("data-gb-padded");
    paddedContainer = null;
  }

  // Agent 可能在输入框正上方另放一条「补充回答 / 跳过」。只探测工具栏将占用的区域。
  function findUpperInput(pill, rect, barHeight) {
    const x = rect.left + rect.width / 2;
    const fields = 'textarea, [contenteditable="true"], [role="textbox"], input[type="text"]';
    let panel = null;
    for (const y of [rect.top - 24, rect.top - barHeight - 5]) {
      for (const node of document.elementsFromPoint?.(x, y) || []) {
        if (node === bottomHost || node === topHost || node.contains(pill)) continue;
        const r = node.getBoundingClientRect();
        if (r.top >= rect.top || r.bottom > rect.bottom || r.width < 150 || r.height > 260) continue;
        if (node.matches(fields) || node.querySelector(fields)) panel = node;
      }
      if (panel) break;
    }
    return panel;
  }

  // 普通会话与 Agent 的输入条布局不同。停泊与穿梭共用实测位置，不依赖模式名或 URL。
  function resolveChatDock(pill, rect) {
    const vh = window.innerHeight;
    // 用布局高度避免穿梭动画的缩放影响测量；工具栏初次渲染前按标准高度预留。
    const barHeight = Math.max(40, bottomHost.offsetHeight || 0);
    // 旧版给外壳加内边距；新版 form 本身就是输入条，用外边距抬起它，避免撑高输入条。
    const inputWrap = pill.closest("input-container, .input-area-container") || pill.closest("form");
    if (paddedContainer && (paddedContainer.node !== inputWrap || paddedContainer.pill !== pill)) {
      restorePaddedContainer();
      rect = pill.getBoundingClientRect();
    }
    // 按未抬高时的底边计算缺口，避免每帧重复加留白；窗口变大时归还多余空间。
    const naturalBottom = rect.bottom + (paddedContainer?.moved || 0);
    const needed = Math.max(0, Math.ceil(naturalBottom + barHeight + 8 - vh));
    // 卡片也可能在输入条已上移后才出现，或被用户跳过。变化时需重新判断能否一起上移。
    const upper = needed ? findUpperInput(pill, rect, barHeight) : null;
    if (inputWrap && (needed !== (paddedContainer?.needed || 0) || upper !== (paddedContainer?.upper || null))) {
      if (paddedContainer) {
        restorePaddedContainer();
        rect = pill.getBoundingClientRect();
      }
      if (needed) {
        const property = inputWrap.tagName === "FORM" ? "marginBottom" : "paddingBottom";
        const original = inputWrap.style[property] || "";
        const base = parseFloat(getComputedStyle(inputWrap)[property]) || 0;
        inputWrap.style[property] = `${base + needed}px`;
        const shifted = pill.getBoundingClientRect();
        const overlaps = upper && shifted.top < upper.getBoundingClientRect().bottom + 4;
        if (overlaps || shifted.bottom > vh - barHeight - 6) {
          // 固定定位不随留白移动，或抬高后会碰到独立的回答框：撤回这次尝试。
          inputWrap.style[property] = original;
        } else {
          inputWrap.setAttribute("data-gb-padded", "1");
          rect = shifted;
        }
        paddedContainer = { node: inputWrap, pill, property, original, needed, moved: naturalBottom - rect.bottom, upper };
      }
    }
    if (rect.bottom < vh * 0.78) {
      // 路由切换期间输入框还在屏幕中段，不能把中途位置当穿梭终点。
      return { rect, top: Math.max(60, vh - barHeight - 4), settled: false, lift: 0 };
    }
    const below = Math.min(Math.round(rect.bottom + 6), vh - barHeight - 2);
    if (below >= rect.bottom + 4) return { rect, top: below, settled: true, lift: 0 };

    // 无法抬起时才停在上方，让开补充回答框和原生「回到底部」按钮。
    let edge = upper ? upper.getBoundingClientRect().top : rect.top;
    const hit = document.elementsFromPoint?.(rect.left + rect.width / 2, edge - 24);
    const button = hit?.find((node) => node.matches('button, [role="button"]'));
    if (button) {
      const r = button.getBoundingClientRect();
      if (r.bottom <= edge && r.width <= 64 && r.height <= 64) edge = r.top;
    }
    const top = Math.max(4, Math.floor(edge - barHeight - 6));
    return { rect, top, settled: true, lift: rect.top - top };
  }

  function restoreChatClearance() {
    if (topPadContainer) {
      topPadContainer.style.paddingTop = topPadOrig;
      topPadContainer = null;
      topPadOrig = "";
      topPadBasePx = 0;
    }
    if (cachedScroller) {
      cachedScroller.removeAttribute("data-gb-chat-scroller");
      cachedScroller.style.removeProperty("--gb-chat-clearance");
    }
    lastChatClearance = 0;
  }

  function syncChatBottomClearance() {
    // 仅会话页（非本地预览页、非首页）需要给聊天滚动区腾出卡片高度留白，避免最新回答藏在卡片后面
    if (cachedFound?.explicit || lastIsHomeMode || !cachedFound?.pill?.isConnected) {
      if (lastChatClearance !== 0 || topPadContainer) restoreChatClearance();
      return;
    }

    const topRect = topHost.getBoundingClientRect();
    const topH = Math.ceil(topRect.height);
    const desired = Math.ceil(chatBarLift) + (topH > 4 ? topH + 22 : 0);

    if (!cachedScroller || !cachedScroller.isConnected) {
      cachedScroller = findChatScroller(document);
    }
    const scroller = cachedScroller;

    if (desired === 0) {
      if (lastChatClearance !== 0 || topPadContainer) restoreChatClearance();
      return;
    }

    if (
      desired === lastChatClearance &&
      (topPadContainer?.isConnected || scroller?.getAttribute("data-gb-chat-scroller") === "1")
    ) {
      return;
    }

    const prevClearance = lastChatClearance;
    const wasNearBottom = Boolean(
      scroller &&
        scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <= Math.max(150, prevClearance + 48)
    );

    const pill = cachedFound.pill;
    const inputWrap = pill.closest("input-container") || pill.closest(".input-area-container");
    let usedPaddingTop = false;

    // 方案 1：优先给流内底部输入容器加 padding-top，直接把聊天滚动区物理底边抬到审批卡上方
    if (inputWrap && inputWrap !== pill && inputWrap.isConnected) {
      const pos = getComputedStyle(inputWrap).position;
      if (pos !== "absolute" && pos !== "fixed") {
        const pillTopBefore = pill.getBoundingClientRect().top;
        if (topPadContainer !== inputWrap) {
          if (topPadContainer) topPadContainer.style.paddingTop = topPadOrig;
          topPadContainer = inputWrap;
          topPadOrig = inputWrap.style.paddingTop || "";
          topPadBasePx = parseFloat(getComputedStyle(inputWrap).paddingTop) || 0;
        }
        inputWrap.style.paddingTop = `${Math.round(topPadBasePx + desired)}px`;

        const pillTopAfter = pill.getBoundingClientRect().top;
        const scrollerBottomAfter = scroller ? scroller.getBoundingClientRect().bottom : 0;
        const topHostTop = topHost.getBoundingClientRect().top;
        const pushedPill = Math.abs(pillTopAfter - pillTopBefore) > 6;
        const stillOverlaps = Boolean(scroller && scrollerBottomAfter > topHostTop + 14);

        if (!pushedPill && !stillOverlaps) {
          usedPaddingTop = true;
          if (scroller) {
            scroller.removeAttribute("data-gb-chat-scroller");
            scroller.style.removeProperty("--gb-chat-clearance");
          }
        } else {
          // 若页面改为绝对定位叠层或挤动输入框，立刻还原并切到方案 2
          inputWrap.style.paddingTop = topPadOrig;
          topPadContainer = null;
          topPadOrig = "";
          topPadBasePx = 0;
        }
      }
    }

    // 方案 2（通用兜底）：通过聊天滚动容器 ::after 末尾占位撑开滚动底部，绝不漏挡最新回答
    if (!usedPaddingTop && scroller) {
      scroller.setAttribute("data-gb-chat-scroller", "1");
      scroller.style.setProperty("--gb-chat-clearance", `${desired}px`);
    }

    lastChatClearance = desired;

    // 若用户原本正在看最底部最新回答，卡片弹出或变高时自动顺滑把回答顶出卡片上方
    if (scroller && wasNearBottom && desired > prevClearance) {
      scroller.scrollTop += desired - prevClearance;
    }
  }

  // 清理旧版本在首页「对话 / 任务」旁挂载的独立 Bridge 按钮，保持首页原有居中对称排版
  for (const staleBtn of document.querySelectorAll("[data-gb-bridge-mode-btn]")) {
    staleBtn.remove();
  }

  function hasUrgentIslandActivityNow() {
    const mcpSignal = getActiveMcpSignal();
    const active = live.activeApprovals();
    return Boolean(
      (mcpSignal.active && !mcpSignal.passiveGlow) ||
        active.length > 0 ||
        state.detectedConsentCards.length > 0 ||
        state.drawerTab ||
        state.connectorPicker
    );
  }

  function persistDockState(rect, isHome, force = false) {
    if (desktop || !rect || cachedFound?.explicit) return;
    const sig = `${Math.round(rect.left)}:${Math.round(rect.top)}:${Math.round(rect.width)}:${isHome ? 1 : 0}`;
    if (!force && sig === lastSavedHandoffSig) return;
    lastSavedHandoffSig = sig;
    saveDockHandoff(rect, isHome);
  }

  let horizontal = null;
  function stopHorizontal() {
    if (!horizontal) return;
    cancelAnimationFrame(horizontal.id);
    bottomHost.style.translate = "";
    bottomRoot.querySelector(".gb-bar-shell")?.removeAttribute("data-liquid");
    horizontal = null;
  }

  function moveHorizontal(from, to) {
    if (horizontal) {
      horizontal.goal = to;
      bottomHost.style.translate = `${horizontal.x - to}px 0`;
      return;
    }
    const m = horizontal = { x: from, goal: to, elapsed: 0, last: null, stretch: 0, speed: 0, dir: 1 };
    bottomHost.style.translate = `${from - to}px 0`;
    function step(ts) {
      if (horizontal !== m) return;
      const dt = m.last === null ? 0 : Math.min(.05, Math.max(0, (ts - m.last) / 1000));
      m.last = ts;
      m.elapsed += dt;
      const x = slideFrame(from, m.goal, m.elapsed);
      const dx = x - m.x;
      if (dx) m.dir = Math.sign(dx);
      m.x = x;
      let amount;
      [m.stretch, m.speed, amount] = liquidFrame(m.stretch, m.speed, dx, dt);
      bottomHost.style.translate = `${x - m.goal}px 0`;
      const shell = bottomRoot.querySelector(".gb-bar-shell");
      if (shell && amount && shell.getAttribute("data-glow") !== "on") {
        const extra = 38 * amount;
        const width = Math.max(90, shell.offsetWidth || lastStableRect.width) + extra;
        const height = shell.offsetHeight || 34;
        const shape = capsuleOutline(width, height, amount, m.dir);
        shell.style.setProperty("--gb-bleed", `${-extra / 2}px`);
        shell.style.setProperty("--gb-drift", `${m.dir * Math.max(0, extra) * .22}px`);
        shell.style.setProperty("--gb-outline", "polygon(" +
          shape.map(([a,b]) => `${a.toFixed(2)}px ${b.toFixed(2)}px`).join(",") + ")");
        shell.setAttribute("data-liquid", "true");
      } else shell?.removeAttribute("data-liquid");
      if (m.elapsed >= .29 && !m.speed && !m.stretch) stopHorizontal();
      else m.id = requestAnimationFrame(step);
    }
    m.id = requestAnimationFrame(step);
  }

  function applyBottomRestStyle({
    left,
    top,
    width,
    zIndex,
    opacity = 1,
    pointerEvents = "auto",
    withTransition = false,
  }) {
    if (!bottomBaseStyled) {
      bottomHost.style.cssText =
        "position:fixed;left:0;top:0;margin:0;box-sizing:border-box;transform-origin:50% 50%;will-change:transform,width;";
      bottomBaseStyled = true;
    }
    const shrinking = Boolean(lastStableRect && width < lastStableRect.width - 4);
    const oldCenter = lastStableRect && lastStableRect.left + lastStableRect.width / 2;
    const center = left + width / 2;
    if (lastStableRect && !shuttleState.active && !prefersReducedMotion() && live.toolbarLayout?.motion !== false &&
        Math.abs(lastStableRect.top - top) <= 1 && (horizontal || Math.abs(oldCenter - center) > 2)) {
      moveHorizontal(oldCenter, center);
    } else stopHorizontal();
    const nextTransition = withTransition && !horizontal && !prefersReducedMotion()
      ? shrinking
        ? "transform 320ms cubic-bezier(0.22,1,0.36,1), width 320ms cubic-bezier(0.22,1,0.36,1), opacity 180ms ease"
        : "transform 360ms cubic-bezier(0.32,1.24,0.62,1), width 360ms cubic-bezier(0.32,1.24,0.62,1), opacity 180ms ease"
      : "none";
    const nextTransform = `translate3d(${left}px,${top}px,0)`;
    const nextWidth = `${width}px`;
    const nextZ = String(zIndex);
    const nextOpacity = String(opacity);
    if (bottomHost.style.transition !== nextTransition) bottomHost.style.transition = nextTransition;
    if (bottomHost.style.transform !== nextTransform) bottomHost.style.transform = nextTransform;
    if (bottomHost.style.width !== nextWidth) bottomHost.style.width = nextWidth;
    if (bottomHost.style.zIndex !== nextZ) bottomHost.style.zIndex = nextZ;
    if (bottomHost.style.opacity !== nextOpacity) bottomHost.style.opacity = nextOpacity;
    if (bottomHost.style.pointerEvents !== pointerEvents) bottomHost.style.pointerEvents = pointerEvents;
  }

  function measureIslandWidth(maxWidth, forceCompact = false) {
    const bar = bottomRoot.querySelector(".gb-bar");
    const domCompact = bar?.getAttribute("data-island-compact") === "true";
    const isCompact = forceCompact || domCompact;
    const brandEl = bar?.querySelector(".gb-brand-pill");
    const extraEl = bar?.querySelector(".gb-island-extra");
    let natural = isCompact ? 142 : 344;
    if (brandEl && extraEl) {
      // 首页顶部灵动岛统一单结构：严格按品牌宽与右侧抽屉宽精准计算，紧凑态左右 14px+1px 完全对称
      const bw = brandEl.scrollWidth || brandEl.getBoundingClientRect().width;
      const ew = extraEl.scrollWidth || extraEl.getBoundingClientRect().width;
      if (bw > 20) {
        if (isCompact) {
          natural = Math.ceil(bw + 30);
        } else {
          natural = ew > 4 ? Math.ceil(bw + ew + 28) : Math.ceil(bw + 30);
        }
      }
    } else {
      const leftEl = bar?.querySelector(".gb-bar-left");
      const rightEl = bar?.querySelector(".gb-bar-right");
      if (leftEl) {
        const lw = leftEl.scrollWidth || leftEl.getBoundingClientRect().width;
        const rw = rightEl ? rightEl.scrollWidth || rightEl.getBoundingClientRect().width : 0;
        if (lw > 20) {
          natural = rw > 8 ? Math.ceil(lw + rw + 48) : Math.ceil(lw + 32);
        }
      }
    }
    const minW = isCompact ? Math.min(126, maxWidth) : Math.min(200, maxWidth);
    return Math.round(Math.min(Math.max(natural, minW), maxWidth));
  }

  function cancelShuttle() {
    stopHorizontal();
    if (shuttleState.rafId) {
      cancelAnimationFrame(shuttleState.rafId);
      shuttleState.rafId = 0;
    }
    shuttleState.active = false;
  }

  function snapshotBottomRect() {
    const r = bottomHost.getBoundingClientRect();
    if (r.width >= 120 && r.height >= 20 && r.bottom > -20 && r.top < window.innerHeight + 20) {
      return { left: r.left, top: r.top, width: r.width };
    }
    return lastStableRect ? { ...lastStableRect } : null;
  }

  function resolveLiveTarget(targetIsHome) {
    if (toolbarOnly && live.toolbarLayout) {
      const { cx, top, width, left, right, above } = live.toolbarLayout;
      const w = targetIsHome
        ? measureIslandWidth(width, !state.islandExpanded && !hasUrgentIslandActivityNow())
        : width;
      return { cx: Math.max(left + w/2, Math.min(cx, right - w/2)), top,
        width: w, pillSettled: true, aboveComposer: above };
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let found = cachedFound;
    const pillRectNow = found?.pill?.isConnected ? found.pill.getBoundingClientRect() : null;
    if (
      !found?.pill?.isConnected ||
      !isVisibleRect(pillRectNow, 120, 24) ||
      (!targetIsHome && pillRectNow.bottom < vh * 0.78)
    ) {
      const fresh = findComposerPill(document);
      if (fresh) {
        found = fresh;
        cachedFound = fresh;
      }
    }

    if (targetIsHome) {
      if (paddedContainer) restorePaddedContainer();
      let centerX = estimateMainCenterX(document, vw);
      let maxW = Math.min(680, vw - 28);
      if (found?.pill) {
        const pr = found.pill.getBoundingClientRect();
        if (isVisibleRect(pr, 120, 24)) {
          maxW = Math.round(Math.min(Math.max(pr.width, 300), vw - 24));
          const pLeft = Math.round(Math.max(12, Math.min(pr.left, vw - maxW - 12)));
          centerX = pLeft + maxW / 2;
        }
      }
      const wantCompact = !state.islandExpanded && !hasUrgentIslandActivityNow();
      const barWidth = measureIslandWidth(maxW, wantCompact);
      const barLeft = Math.round(Math.max(12, Math.min(centerX - barWidth / 2, vw - barWidth - 12)));
      return { cx: barLeft + barWidth / 2, top: 14, width: barWidth, pillSettled: true };
    }

    if (found?.pill) {
      const pill = found.pill;
      const pillRect = pill.getBoundingClientRect();
      if (isVisibleRect(pillRect, 120, 24)) {
        const dock = resolveChatDock(pill, pillRect);
        const pillWidth = Math.round(Math.min(Math.max(dock.rect.width, 300), vw - 24));
        const pillLeft = Math.round(Math.max(12, Math.min(dock.rect.left, vw - pillWidth - 12)));
        return {
          cx: pillLeft + pillWidth / 2,
          top: dock.top,
          width: pillWidth,
          pillSettled: dock.settled,
          aboveComposer: dock.lift > 0,
        };
      }
    }

    const centerX = estimateMainCenterX(document, vw);
    const barWidth = Math.round(Math.min(720, vw - 28));
    const barLeft = Math.round(Math.max(12, Math.min(centerX - barWidth / 2, vw - barWidth - 12)));
    return {
      cx: barLeft + barWidth / 2,
      top: Math.round(Math.max(60, vh - 44)),
      width: barWidth,
      pillSettled: false,
    };
  }

  function startIslandShuttle(targetIsHome) {
    stopHorizontal();
    const fromRect = shuttleState.active
      ? { left: shuttleState.cx - shuttleState.w / 2, top: shuttleState.y, width: shuttleState.w }
      : lastStableRect || snapshotBottomRect();

    const wasActive = shuttleState.active;
    if (shuttleState.rafId) {
      cancelAnimationFrame(shuttleState.rafId);
      shuttleState.rafId = 0;
    }
    if (!fromRect) {
      shuttleState.active = false;
      return;
    }

    clearTimeout(live.islandHoverTimer);
    if (targetIsHome) state.islandExpanded = true;

    const barEl = bottomRoot.querySelector(".gb-bar");
    if (barEl) {
      // 保留起始形态 1 帧避免闪跳，起飞后切为目标形态随飞行平滑变色
      barEl.setAttribute("data-island", String(!targetIsHome));
    }

    shuttleState.active = true;
    shuttleState.targetIsHome = targetIsHome;
    shuttleState.cx = fromRect.left + fromRect.width / 2;
    shuttleState.y = fromRect.top;
    shuttleState.w = fromRect.width;
    shuttleState.startY = fromRect.top;
    shuttleState.compactSwitched = false;
    if (!wasActive) {
      shuttleState.vcx = 0;
      shuttleState.vy = 0;
      shuttleState.vwVel = 0;
    }
    shuttleState.dirY = targetIsHome ? -1 : 1;
    shuttleState.passedTarget = false;
    shuttleState.lastTs = 0;
    shuttleState.elapsedMs = 0;
    // 新会话 -> 旧会话跨过 1 帧让已缓存旧会话先完成大批量排版，保证飞行全程可见且不被主线程尖峰吞掉
    shuttleState.holdFrames = wasActive ? 0 : 1;

    // 切为逐帧实时弹簧控制（关闭 CSS transition 避免打架），飞行全程维持最顶层绝不被任何页面图层遮挡
    bottomBaseStyled = false;
    const startLeft = Math.round(shuttleState.cx - shuttleState.w / 2);
    const startTop = Math.round(shuttleState.y);
    const startWidth = Math.round(shuttleState.w);
    bottomHost.style.cssText =
      `position:fixed;left:0;top:0;margin:0;box-sizing:border-box;opacity:1;` +
      `transform-origin:50% 50%;will-change:transform,width;transition:none;z-index:${SHUTTLE_Z};`;
    bottomHost.style.width = `${startWidth}px`;
    bottomHost.style.transform = `translate3d(${startLeft}px,${startTop}px,0)`;

    // 去程保持畅快的展开过冲弹性；返程使用略高阻尼平滑收束，避免宽度收窄撞死限幅截平
    const step = (ts) => {
      shuttleState.rafId = 0;
      if (!shuttleState.active) return;

      if (shuttleState.holdFrames > 0) {
        shuttleState.holdFrames -= 1;
        shuttleState.lastTs = ts;
        shuttleState.rafId = requestAnimationFrame(step);
        return;
      }

      const target = resolveLiveTarget(shuttleState.targetIsHome);
      const curBar = bottomRoot.querySelector(".gb-bar");
      if (!shuttleState.targetIsHome) {
        if (curBar && curBar.getAttribute("data-island") !== "false") {
          live.renderBottom(true);
        }
      } else {
        // 返程前半程先切深色灵动岛材质并柔和淡出右侧按钮；飞过中段宽度缩窄时再切为对称紧凑小药丸
        if (curBar && curBar.getAttribute("data-island") !== "true") {
          live.renderBottom(true);
        } else if (!shuttleState.compactSwitched) {
          const spanY = Math.max(1, Math.abs(shuttleState.startY - target.top));
          const progY = Math.max(0, Math.min(1, Math.abs(shuttleState.startY - shuttleState.y) / spanY));
          if (progY >= 0.56 || shuttleState.w <= Math.max(target.width + 130, 270) || shuttleState.elapsedMs >= 160) {
            shuttleState.compactSwitched = true;
            curBar?.removeAttribute("data-shuttle-returning");
            if (!applyIslandCompactInPlace(true)) {
              live.renderBottom(true);
            }
          }
        }
      }

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const rawDt = shuttleState.lastTs ? (ts - shuttleState.lastTs) / 1000 : 1 / 60;
      shuttleState.lastTs = ts;
      // dt 限幅 <= 25ms：即使遇到已缓存会话 300ms 排版卡顿也不会跳过动画，且 60Hz/144Hz 手感完全一致
      const dt = Math.max(0.002, Math.min(0.025, rawDt));
      shuttleState.elapsedMs += dt * 1000;

      const minSafeW = shuttleState.targetIsHome
        ? Math.max(118, Math.min(fromRect.width, target.width) - 10)
        : Math.max(124, Math.min(fromRect.width, target.width) - 4);

      const home = shuttleState.targetIsHome;
      [shuttleState.y, shuttleState.vy] = flightAxis(shuttleState.y, shuttleState.vy, target.top, dt, home);
      [shuttleState.cx, shuttleState.vcx] = flightAxis(shuttleState.cx, shuttleState.vcx, target.cx, dt, home);
      [shuttleState.w, shuttleState.vwVel] = flightAxis(shuttleState.w, shuttleState.vwVel, target.width, dt, home, true);

      if (shuttleState.dirY > 0) {
        const capY = target.aboveComposer ? target.top : Math.min(vh - 34, target.top + 11);
        if (shuttleState.y > capY) {
          shuttleState.y = capY;
          if (shuttleState.vy > 0) shuttleState.vy *= -0.05;
        }
        if (shuttleState.y >= target.top) shuttleState.passedTarget = true;
      } else {
        const capY = Math.max(4, target.top - 10);
        if (shuttleState.y < capY) {
          shuttleState.y = capY;
          if (shuttleState.vy < 0) shuttleState.vy *= -0.05;
        }
        if (shuttleState.y <= target.top) shuttleState.passedTarget = true;
      }

      const renderW = Math.max(minSafeW, Math.min(vw - 16, shuttleState.w));
      const renderX = Math.max(8, Math.min(vw - renderW - 8, shuttleState.cx - renderW / 2));
      const renderY = Math.max(4, Math.min(vh - 34, shuttleState.y));

      // 苹果灵动岛果冻形变：高速飞行纵向拉伸 + 撞停过冲横向轻压 + 回正
      const [sx, sy] = flightScale(shuttleState.vy, shuttleState.passedTarget
        ? (shuttleState.y - target.top) * shuttleState.dirY : 0);

      bottomHost.style.width = `${renderW.toFixed(1)}px`;
      bottomHost.style.transform = `translate3d(${renderX.toFixed(1)}px,${renderY.toFixed(1)}px,0) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;

      const settled =
        target.pillSettled &&
        Math.abs(target.top - shuttleState.y) < 0.4 &&
        Math.abs(target.cx - shuttleState.cx) < 0.5 &&
        Math.abs(target.width - shuttleState.w) < 0.6 &&
        Math.abs(shuttleState.vy) < 4.5 &&
        Math.abs(shuttleState.vcx) < 4.5 &&
        Math.abs(shuttleState.vwVel) < 4.5;

      if (settled || shuttleState.elapsedMs > 1500) {
        shuttleState.active = false;
        shuttleState.compactSwitched = true;
        live.renderBottom(true);
        const finalTarget = resolveLiveTarget(shuttleState.targetIsHome);
        const finalLeft = Math.round(
          Math.max(12, Math.min(finalTarget.cx - finalTarget.width / 2, vw - finalTarget.width - 12))
        );
        lastStableRect = { left: finalLeft, top: finalTarget.top, width: finalTarget.width };
        persistDockState(lastStableRect, shuttleState.targetIsHome, true);
        // 落地后立刻降回安全层级（仍低于原生 @/+ 弹窗层）并锁定精确位置
        syncAnchors(false);
        return;
      }

      shuttleState.rafId = requestAnimationFrame(step);
    };

    shuttleState.rafId = requestAnimationFrame(step);
  }

  // Only the current capsule accepts pointer input. The native host gets
  // geometry, never animation frames or a copy of the rendered pixels.
  function trackToolbarBounds() {
    if (!transport.reportBounds || live.boundsFrame || !live.toolbarLayout) return;
    let last = -Infinity;
    const sample = ts => {
      live.boundsFrame = 0;
      if (live.destroyed || !live.toolbarLayout || live.toolbarFlight) return;
      const moving = shuttleState.active || horizontal || bottomHost.getAnimations?.().length;
      if (!moving || ts - last >= 32) {
        last = ts;
        const rect = bottomRoot.querySelector(".gb-bar")?.getBoundingClientRect();
        const dot = bottomRoot.querySelector(".gb-dot")?.getBoundingClientRect();
        if (rect && rect.width > 0) {
          const values = [rect.left, rect.top, rect.width, rect.height,
            dot?.width ? dot.left + dot.width / 2 : rect.left + rect.width / 2].map(Math.round);
          const key = [live.toolbarLayout.id, ...values].join(",");
          if (live.lastBounds !== key) {
            live.lastBounds = key;
            transport.reportBounds(live.toolbarLayout.id, ...values);
          }
        }
      }
      if (moving) live.boundsFrame = requestAnimationFrame(sample);
    };
    live.boundsFrame = requestAnimationFrame(sample);
  }

  function setToolbarLayout(layout) {
    if (!toolbarOnly || live.destroyed) return;
    live.toolbarFlight?.cancel();
    live.toolbarFlight = null;
    if (layout?.depart) {
      cancelShuttle();
      const r = bottomHost.getBoundingClientRect();
      const left = r.left + layout.offsetX, top = r.top + layout.offsetY;
      const dx = layout.x - left - r.width / 2;
      const dy = layout.y - top - r.height / 2;
      live.toolbarFlight = bottomHost.animate([0, .25, .5, .75, 1].map(t => {
        const p = t*t*(3-2*t), bend = .34*p*(1-p);
        return { transform: `translate3d(${left + dx*(p+bend)}px,${top + dy*(p-bend)}px,0) scale(${1-p-bend},${1-p+bend})` };
      }), { duration: 400, fill: "forwards" });
      return;
    }
    const previous = live.toolbarLayout;
    live.toolbarLayout = layout;
    if (!layout || layout.reset) {
      cancelShuttle();
      lastStableRect = null;
      live.lastBounds = "";
      live.islandHovered = false;
      clearTimeout(live.islandHoverTimer);
      if (!layout) {
        bottomHost.style.visibility = "hidden";
        return;
      }
    }
    lastIsHomeMode = layout.home;
    if (lastStableRect && previous?.home !== layout.home && layout.motion && !prefersReducedMotion()) {
      startIslandShuttle(layout.home);
    } else if (!shuttleState.active) {
      if (!lastStableRect || previous?.home !== layout.home) live.renderBottom(true);
      syncAnchors(false);
    }
    trackToolbarBounds();
  }

  function syncAnchors(forceRescan = false) {
    if (desktop) {
      // Keep the two native WebViews mutually exclusive.
      if (toolbarOnly) {
        if (!bottomHost.parentElement) document.body.append(bottomHost);
        if (!live.toolbarLayout || shuttleState.active || live.toolbarFlight) return;
        const target = resolveLiveTarget(live.toolbarLayout.home);
        const left = Math.round(target.cx - target.width / 2);
        const { top, width } = target;
        applyBottomRestStyle({ left, top, width, zIndex: SHUTTLE_Z,
          withTransition: Boolean(lastStableRect && live.toolbarLayout.motion && live.toolbarLayout.home && lastStableRect.top === top) });
        bottomHost.style.visibility = "visible";
        lastStableRect = { left, top, width };
        trackToolbarBounds();
        return;
      }
      if (!topHost.parentElement) document.body.append(topHost);
      // The native host sizes its viewport from this element. Avoid a resize feedback loop.
      topRoot.style.setProperty("--gb-top-max-h", "584px");
      return;
    }
    const now = performance.now();
    const curPath = location.pathname || "/";
    const pathChanged = curPath !== lastPathname;
    if (pathChanged) {
      live.homeDraftKey = null;
      const standalone = isHomeUrlPath(curPath) || isAgentUrlPath(curPath);
      if (standalone) live.pendingHomeTicket = null;
      const prevPath = lastPathname;
      lastPathname = curPath;
      forceRescan = true;
      // 上一个会话的光晕不能在新会话里继续渐隐。
      state.glowActiveSince = 0;
      state.lastGlowMeta = null;
      state.glowFade = null;
      clearTimeout(live.glowFadeTimer);
      live.glowFadeTimer = null;
      state.domMcpCalling = false;
      ensureRunningPoll();
      // 首页激活工具后发出首条消息跳进具体对话时，自动将该会话记为已激活
      if (
        isHomeUrlPath(prevPath) &&
        !standalone &&
        state.pendingHomeActivatedAt > 0 &&
        Date.now() - state.pendingHomeActivatedAt < 10 * 60 * 1000
      ) {
        markChatPathActivated(curPath);
        state.pendingHomeActivatedAt = 0;
      } else if (standalone) {
        state.pendingHomeActivatedAt = 0;
      }
      live.syncPolicySelection(true);
      refreshAll(false, true);
      syncConnectorActiveState(false);
      live.renderBottom(true);
      if (state.drawerTab) renderTop();
      refreshAll(false, true);
    }

    // 低频同步主题与弹窗层 z-index（至多 1.5 秒查一次，绝不在 rAF 中反复调 getComputedStyle）
    if (forceRescan || now - lastMetaScanAt > 1500) {
      bindSentHomeTicket(curPath);
      lastMetaScanAt = now;
      if (transport.mode === "extension") {
        const detected = detectPageTheme(document);
        if (detected && detected !== state.theme) {
          setTheme(detected);
        }
      }
      cachedBaseZ = computeSafeZIndex(document);
    }

    // 优先复用已缓存的输入胶囊节点；路由切换或节点卸载时立刻重扫
    const pillStale = !cachedFound?.pill || !cachedFound.pill.isConnected;
    const needDomScan = pathChanged || pillStale || (forceRescan && now - lastDomScanAt > 350);
    if (needDomScan) {
      lastDomScanAt = now;
      cachedFound = findComposerPill(document);
    }
    let found = cachedFound;

    // 1) 本地预览页：保持原有流内插入
    if (found?.explicit && found.pill.parentElement) {
      cancelShuttle();
      restorePaddedContainer();
      chatBarLift = 0;
      restoreChatClearance();
      bottomBaseStyled = false;
      const composer = found.pill;
      if (topHost.parentElement !== composer.parentElement || topHost.nextSibling !== composer) {
        topHost.style.cssText = "width:100%;margin:0 auto 10px;position:relative;z-index:20;";
        composer.parentElement.insertBefore(topHost, composer);
      }
      if (bottomHost.parentElement !== composer.parentElement || composer.nextSibling !== bottomHost) {
        bottomHost.style.cssText = "width:100%;margin:8px auto 0;position:relative;z-index:20;";
        composer.parentElement.insertBefore(bottomHost, composer.nextSibling);
      }
      topRoot.style.removeProperty("--gb-top-max-h");
      if (needDomScan || !cachedModes?.container?.isConnected) {
        cachedModes = findModesInfo(document, null);
      }
      return;
    }

    // 2) 真实 Gemini 网页：挂载到 document.body，静止时严控 z-index 低于原生弹窗，穿梭时临时置顶并用弹性弹簧飞行
    if (topHost.parentElement !== document.body) document.body.append(topHost);
    if (bottomHost.parentElement !== document.body) document.body.append(bottomHost);
    if (badgeHost && badgeHost.parentElement !== document.body) document.body.append(badgeHost);
    const baseZ = cachedBaseZ;
    const topZ = baseZ + 4;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // 若旧输入胶囊短暂隐藏或已卸载，立刻重扫；若暂无可见胶囊，不提前 return，直接落入无 pill 分支避免漏掉返程路由翻转
    let pillRect = null;
    if (found?.pill) {
      pillRect = found.pill.getBoundingClientRect();
      if (!isVisibleRect(pillRect, 120, 24)) {
        const fresh = findComposerPill(document);
        if (fresh?.pill && fresh.pill !== found.pill) {
          cachedFound = fresh;
          found = fresh;
          pillRect = fresh.pill.getBoundingClientRect();
        } else if (!fresh?.pill) {
          cachedFound = null;
          found = null;
          pillRect = null;
        } else {
          return;
        }
      }
    }

    if (found?.pill && pillRect) {
      const pill = found.pill;
      if (pillResizeObserver && observedPill !== pill) {
        if (observedPill) pillResizeObserver.unobserve(observedPill);
        pillResizeObserver.observe(pill);
        observedPill = pill;
      }

      const modeRefNode = cachedModes?.refBtn || cachedModes?.container;
      const modesInvalid =
        cachedModes &&
        (!cachedModes.container?.isConnected ||
          (cachedModes.refBtn && !cachedModes.refBtn.isConnected) ||
          !isVisibleRect(modeRefNode.getBoundingClientRect(), 20, 16));
      const homePathNow = isHomeUrlPath(curPath);
      const needModesRescan =
        needDomScan || modesInvalid || (homePathNow && !cachedModes && now - lastModesScanAt > 90);
      if (needModesRescan) {
        lastModesScanAt = now;
        cachedModes = findModesInfo(document, pillRect);
        cachedHeadingEl = cachedModes ? findHomeHeadingEl(document, pillRect) : null;
      }
      const modes = cachedModes;
      const isHomeMode = isHomePage(document, modes);
      const modeFlipped = hasInitialAnchor && isHomeMode !== lastIsHomeMode;
      lastIsHomeMode = isHomeMode;

      const wasAbove = chatBarLift > 0;
      const dock = isHomeMode ? null : resolveChatDock(pill, pillRect);
      chatBarLift = dock?.lift || 0;
      if (dock) {
        pillRect = dock.rect;
      } else if (paddedContainer) {
        restorePaddedContainer();
        pillRect = pill.getBoundingClientRect();
      }

      const pillWidth = Math.round(Math.min(Math.max(pillRect.width, 300), vw - 24));
      const pillLeft = Math.round(Math.max(12, Math.min(pillRect.left, vw - pillWidth - 12)));
      const centerX = pillLeft + pillWidth / 2;

      let barWidth;
      let barLeft;
      let bottomTop;
      let nextTopCss;
      let maxDrawerH;

      if (isHomeMode) {
        // 首页灵动岛态：紧凑胶囊停泊在主内容区顶部正中（top: 14px），抽屉紧贴灵动岛正下方展开
        const drawerTop = 60;
        const drawerWidth = Math.round(Math.min(Math.max(pillWidth, 520), vw - 28));
        const drawerLeft = Math.round(Math.max(12, Math.min(centerX - drawerWidth / 2, vw - drawerWidth - 12)));
        maxDrawerH = Math.max(200, Math.min(480, Math.floor(vh - drawerTop - 22)));
        nextTopCss =
          `position:fixed;left:${drawerLeft}px;top:${drawerTop}px;width:${drawerWidth}px;` +
          `z-index:${topZ};margin:0;box-sizing:border-box;pointer-events:none;`;
      } else {
        // 上移的工具栏也占用聊天区，审批卡和抽屉必须随之上移。
        const topBottom = chatBarLift > 0
          ? vh - dock.top + 10
          : Math.round(Math.min(Math.max(58, vh - pillRect.top + 10), Math.max(58, vh - 190)));
        maxDrawerH = Math.max(160, Math.min(480, Math.floor(vh - topBottom - 16)));
        nextTopCss =
          `position:fixed;left:${pillLeft}px;bottom:${topBottom}px;width:${pillWidth}px;` +
          `z-index:${topZ};margin:0;box-sizing:border-box;pointer-events:none;`;
      }

      if (topHost.style.cssText !== nextTopCss) topHost.style.cssText = nextTopCss;
      if (topRoot.style.getPropertyValue("--gb-top-max-h") !== `${maxDrawerH}px`) {
        topRoot.style.setProperty("--gb-top-max-h", `${maxDrawerH}px`);
      }
      if (badgeHost) {
        const badgeBottom = chatBarLift > 0
          ? vh - dock.top + 8
          : Math.round(Math.min(Math.max(52, vh - pillRect.top + 6), Math.max(52, vh - 42)));
        const badgeLeft = Math.round(Math.max(12, Math.min(pillLeft + 10, vw - 220)));
        const nextBadgeCss =
          `position:fixed;left:${badgeLeft}px;bottom:${badgeBottom}px;width:auto;` +
          `z-index:${topZ};margin:0;box-sizing:border-box;pointer-events:none;`;
        if (badgeHost.style.cssText !== nextBadgeCss) badgeHost.style.cssText = nextBadgeCss;
      }

      // 跨文档跳转/整页重载接力：若刚从另一形态跳转回来，首次挂载即续播平滑穿梭动画
      if (!handoffChecked && !hasInitialAnchor) {
        handoffChecked = true;
        const handoff = consumeDockHandoff(isHomeMode);
        if (handoff) {
          lastStableRect = { left: handoff.left, top: handoff.top, width: handoff.width };
          hasInitialAnchor = true;
          startIslandShuttle(isHomeMode);
          syncChatBottomClearance();
          return;
        }
      }

      if (modeFlipped) {
        startIslandShuttle(isHomeMode);
      } else if (!shuttleState.active) {
        const barEl = bottomRoot.querySelector(".gb-bar");
        if (barEl && barEl.getAttribute("data-island") !== String(isHomeMode)) {
          live.renderBottom(true);
        }
        if (isHomeMode) {
          barWidth = measureIslandWidth(pillWidth);
          barLeft = Math.round(Math.max(12, Math.min(centerX - barWidth / 2, vw - barWidth - 12)));
          bottomTop = 14;
        } else {
          barWidth = pillWidth;
          barLeft = pillLeft;
          bottomTop = dock.top;
        }
        applyBottomRestStyle({
          left: barLeft,
          top: bottomTop,
          width: barWidth,
          zIndex: baseZ,
          opacity: 1,
          pointerEvents: "auto",
          // 输入框变高或切换停泊侧时立即避让，不让过渡动画划过输入区。
          withTransition: hasInitialAnchor && !wasAbove && !chatBarLift,
        });
        lastStableRect = { left: barLeft, top: bottomTop, width: barWidth };
        persistDockState(lastStableRect, isHomeMode);
      }

      if (!hasInitialAnchor) {
        requestAnimationFrame(() => {
          hasInitialAnchor = true;
        });
      }
      syncChatBottomClearance();
    } else {
      chatBarLift = 0;
      restorePaddedContainer();
      restoreChatClearance();
      const homeUrl = isHomePage(document, null);
      const modeFlipped = hasInitialAnchor && homeUrl !== lastIsHomeMode;
      lastIsHomeMode = homeUrl;
      const centerX = estimateMainCenterX(document, vw);

      if (badgeHost && badgeHost.style.cssText !== "display:none;") {
        badgeHost.style.cssText = "display:none;";
      }
      if (homeUrl) {
        const drawerWidth = Math.round(Math.min(680, vw - 28));
        const drawerLeft = Math.round(Math.max(12, Math.min(centerX - drawerWidth / 2, vw - drawerWidth - 12)));
        topHost.style.cssText =
          `position:fixed;left:${drawerLeft}px;top:60px;width:${drawerWidth}px;z-index:${topZ};pointer-events:none;`;
        topRoot.style.setProperty("--gb-top-max-h", `${Math.max(200, Math.min(480, vh - 82))}px`);
      } else {
        const barWidth = Math.round(Math.min(720, vw - 28));
        const barLeft = Math.round(Math.max(12, Math.min(centerX - barWidth / 2, vw - barWidth - 12)));
        topHost.style.cssText =
          `position:fixed;left:${barLeft}px;bottom:58px;width:${barWidth}px;z-index:${topZ};pointer-events:none;`;
        topRoot.style.setProperty("--gb-top-max-h", "468px");
      }

      if (!handoffChecked && !hasInitialAnchor && homeUrl) {
        handoffChecked = true;
        const handoff = consumeDockHandoff(true);
        if (handoff) {
          lastStableRect = { left: handoff.left, top: handoff.top, width: handoff.width };
          hasInitialAnchor = true;
          startIslandShuttle(true);
          return;
        }
      }

      if (modeFlipped) {
        startIslandShuttle(homeUrl);
      } else if (!shuttleState.active) {
        const barEl = bottomRoot.querySelector(".gb-bar");
        if (barEl && barEl.getAttribute("data-island") !== String(homeUrl)) {
          live.renderBottom(true);
        }
        if (homeUrl) {
          // 首页刚刷新且输入胶囊尚未挂载时：直接一步就位顶部灵动岛，彻底消除闪底再跳上
          const barWidth = measureIslandWidth(Math.min(680, vw - 28));
          const barLeft = Math.round(Math.max(12, Math.min(centerX - barWidth / 2, vw - barWidth - 12)));
          applyBottomRestStyle({
            left: barLeft,
            top: 14,
            width: barWidth,
            zIndex: baseZ,
            opacity: 1,
            pointerEvents: "auto",
            withTransition: hasInitialAnchor,
          });
          lastStableRect = { left: barLeft, top: 14, width: barWidth };
          persistDockState(lastStableRect, true);
          if (!hasInitialAnchor) {
            requestAnimationFrame(() => {
              hasInitialAnchor = true;
            });
          }
        } else {
          // 旧对话页刷新初始几十毫秒：先隐身等输入框落位，避免首帧底部乱闪
          const barWidth = Math.round(Math.min(720, vw - 28));
          const barLeft = Math.round(Math.max(12, Math.min(centerX - barWidth / 2, vw - barWidth - 12)));
          const bottomTop = Math.round(Math.max(60, vh - 46));
          applyBottomRestStyle({
            left: barLeft,
            top: bottomTop,
            width: barWidth,
            zIndex: baseZ,
            opacity: hasInitialAnchor ? 1 : 0,
            pointerEvents: hasInitialAnchor ? "auto" : "none",
            withTransition: hasInitialAnchor,
          });
          if (hasInitialAnchor) {
            lastStableRect = { left: barLeft, top: bottomTop, width: barWidth };
            persistDockState(lastStableRect, false);
          }
        }
      }
    }
  }

  function scheduleTrack(durationMs = 320, rescanFirst = false) {
    if (live.destroyed || document.hidden) return;
    if (rescanFirst) syncAnchors(true);
    const endAt = performance.now() + durationMs;
    if (endAt > trackUntil) trackUntil = endAt;
    if (trackRaf) return;
    const tick = () => {
      if (live.destroyed || document.hidden) {
        trackRaf = 0;
        return;
      }
      syncAnchors(false);
      if (performance.now() < trackUntil) {
        trackRaf = requestAnimationFrame(tick);
      } else {
        trackRaf = 0;
      }
    };
    trackRaf = requestAnimationFrame(tick);
  }

  const dock = {
    get cachedFound() { return cachedFound; },
    get lastIsHomeMode() { return lastIsHomeMode; },
    get lastPathname() { return lastPathname; },
    get lastStableRect() { return lastStableRect; },
    get trackRaf() { return trackRaf; },
    set trackRaf(value) { trackRaf = value; },
  };

  return {
    shuttleState, pillResizeObserver, topResizeObserver, restorePaddedContainer,
    restoreChatClearance, syncChatBottomClearance, hasUrgentIslandActivityNow, persistDockState,
    cancelShuttle, snapshotBottomRect, setToolbarLayout, syncAnchors, scheduleTrack, dock,
  };
}
