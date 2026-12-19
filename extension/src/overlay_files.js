import { t as tr } from "./i18n.js";
import { setiFileIcon, svgIcon } from "./overlay_icons.js";
import { parseFileCardsBlock, isCodeInModelReply, extractRevealParentDir, extractRevealableLocalPath } from "./overlay_web_cards.js";

export function createFiles({ transport, state, topHost, bottomHost, isGeminiGenerating, live }) {
  let pathRevealToastEl = null;
  let pathRevealToastTimer = null;

  function canUseFileCards() {
    const dash = state.dashboard;
    return (
      dash?.capabilities?.fileCards === true &&
      typeof transport.resolveFileCard === "function" &&
      typeof transport.revealFileCard === "function"
    );
  }

  function canRevealPath() {
    const dash = state.dashboard;
    if (dash?.capabilities?.fileCards === true) return false;
    return Boolean(dash?.capabilities?.pathReveal) && typeof transport.revealPath === "function";
  }

  function clearPathRevealToast() {
    clearTimeout(pathRevealToastTimer);
    pathRevealToastTimer = null;
    pathRevealToastEl?.remove?.();
    pathRevealToastEl = null;
  }

  function showPathRevealToast(anchorEl, message, tone = "info") {
    clearPathRevealToast();
    if (!message || !document.body) return;
    const toast = document.createElement("div");
    toast.className = "gb-path-reveal-toast";
    toast.setAttribute("data-gb-path-toast", "1");
    toast.setAttribute("data-tone", tone);
    toast.setAttribute("role", "status");
    toast.textContent = message;
    const rect = anchorEl?.getBoundingClientRect?.();
    if (rect && rect.width > 0 && rect.height > 0) {
      const vw = window.innerWidth || 1280;
      const left = Math.max(12, Math.min(vw - 352, rect.left));
      const top = rect.top > 48 ? rect.top - 38 : rect.bottom + 8;
      toast.style.left = `${Math.round(left)}px`;
      toast.style.top = `${Math.round(top)}px`;
    } else {
      toast.style.right = "16px";
      toast.style.bottom = "16px";
    }
    document.body.append(toast);
    pathRevealToastEl = toast;
    pathRevealToastTimer = setTimeout(() => clearPathRevealToast(), tone === "error" ? 3200 : 1800);
  }

  function clearRevealablePathButtons() {
    clearPathRevealToast();
    for (const btn of document.querySelectorAll('[data-gb-path-reveal="1"]')) {
      btn.remove();
    }
  }

  function setRevealButtonVisual(btn, visual) {
    btn.setAttribute("data-state", visual);
    const iconName = visual === "ok" ? "check" : visual === "error" ? "alert" : "folder";
    btn.replaceChildren(svgIcon(iconName, 12));
  }

  function createPathRevealButton(targetPath) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "gb-path-reveal-btn";
    btn.setAttribute("data-gb-path-reveal", "1");
    btn.setAttribute("data-gb-path", targetPath);
    btn.setAttribute("data-state", "idle");
    btn.setAttribute("title", tr("overlay.revealPathTitle", { path: targetPath }));
    btn.setAttribute("aria-label", tr("overlay.revealPathTitle", { path: targetPath }));
    btn.append(svgIcon("folder", 12));

    let resetTimer = null;
    btn.addEventListener("click", async (event) => {
      // 防御网页恶意脚本伪造点击：真实扩展环境下仅响应用户真实点击
      if (transport.mode === "extension" && event && event.isTrusted !== true) {
        return;
      }
      event?.preventDefault?.();
      event?.stopPropagation?.();
      if (btn.getAttribute("data-state") === "busy") return;
      if (!canRevealPath()) return;
      clearTimeout(resetTimer);
      btn.setAttribute("data-state", "busy");
      const currentPath = btn.getAttribute("data-gb-path") || targetPath;
      try {
        await transport.revealPath(currentPath, state.selectedProjectId || null);
        setRevealButtonVisual(btn, "ok");
        btn.setAttribute("title", tr("overlay.revealPathDone", { path: currentPath }));
        resetTimer = setTimeout(() => {
          setRevealButtonVisual(btn, "idle");
          btn.setAttribute("title", tr("overlay.revealPathTitle", { path: currentPath }));
        }, 1500);
      } catch (err) {
        const msg = err?.message || tr("overlay.revealPathFailed");
        setRevealButtonVisual(btn, "error");
        btn.setAttribute("title", msg);
        showPathRevealToast(btn, msg, "error");
        resetTimer = setTimeout(() => {
          setRevealButtonVisual(btn, "idle");
          btn.setAttribute("title", tr("overlay.revealPathTitle", { path: currentPath }));
        }, 2800);
      }
    });
    return btn;
  }

  const FILE_CARD_CACHE_MAX = 256;
  const fileCardBlockState = new WeakMap();
  const resolvedFileCardsCache = new Map();
  const failedFileCardsCache = new Set();
  let fileCardRetryEpoch = 0;

  function setBoundedMap(map, key, val, max = FILE_CARD_CACHE_MAX) {
    if (map.has(key)) map.delete(key);
    map.set(key, val);
    while (map.size > max) {
      const oldest = map.keys().next().value;
      map.delete(oldest);
    }
  }

  function addBoundedSet(set, key, max = FILE_CARD_CACHE_MAX) {
    if (set.has(key)) set.delete(key);
    set.add(key);
    while (set.size > max) {
      const oldest = set.values().next().value;
      set.delete(oldest);
    }
  }

  function isTerminalFileCardError(err) {
    const code = String(err?.code ?? "").trim().toLowerCase();
    return code === "not_found" || code === "invalid_request";
  }

  function isReplyStillGenerating(node) {
    const resp = node?.closest?.('model-response, [data-test-id="model-response"]');
    if (resp?.getAttribute?.("aria-busy") === "true" || resp?.getAttribute?.("data-turn-status") === "streaming") return true;
    if (!isGeminiGenerating(document)) return false;
    if (!resp) return true;
    const allResp = document.querySelectorAll('model-response, [data-test-id="model-response"]');
    return allResp.length > 0 && allResp[allResp.length - 1] === resp;
  }

  function createFileCardButton(item, chatPath) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "gb-file-card-btn";
    btn.setAttribute("data-gb-file-card", "1");
    btn.setAttribute("data-gb-file-ref", item.fileRef);
    btn.setAttribute("data-gb-chat-path", chatPath);
    btn.setAttribute("data-state", "idle");
    const defaultTitle = tr("overlay.revealPathTitle", { path: item.path || item.label });
    btn.setAttribute("title", defaultTitle);
    btn.setAttribute("aria-label", defaultTitle);
    const iconWrap = document.createElement("span");
    iconWrap.className = "gb-file-card-icon";
    iconWrap.append(setiFileIcon(item.label, item.kind, 16));
    const labelSpan = document.createElement("span");
    labelSpan.className = "gb-file-card-label";
    labelSpan.textContent = item.label;
    btn.append(iconWrap, labelSpan);

    let resetTimer = null;
    btn.addEventListener("click", async (event) => {
      if (transport.mode === "extension" && event && event.isTrusted !== true) {
        return;
      }
      event?.preventDefault?.();
      event?.stopPropagation?.();
      if (btn.getAttribute("data-state") === "busy") return;
      if (!canUseFileCards()) return;
      if ((location.pathname || "/") !== chatPath) return;
      clearTimeout(resetTimer);
      btn.setAttribute("data-state", "busy");
      try {
        await transport.revealFileCard(item.fileRef, chatPath);
        btn.setAttribute("data-state", "ok");
        iconWrap.replaceChildren(svgIcon("check", 14));
        btn.setAttribute("title", tr("overlay.revealPathDone", { path: item.path || item.label }));
        resetTimer = setTimeout(() => {
          btn.setAttribute("data-state", "idle");
          iconWrap.replaceChildren(setiFileIcon(item.label, item.kind, 16));
          btn.setAttribute("title", defaultTitle);
        }, 1500);
      } catch (err) {
        const msg = err?.message || tr("overlay.revealPathFailed");
        btn.setAttribute("data-state", "error");
        iconWrap.replaceChildren(svgIcon("alert", 14));
        btn.setAttribute("title", msg);
        showPathRevealToast(btn, msg, "error");
        resetTimer = setTimeout(() => {
          btn.setAttribute("data-state", "idle");
          iconWrap.replaceChildren(setiFileIcon(item.label, item.kind, 16));
          btn.setAttribute("title", defaultTitle);
        }, 2800);
      }
    });
    return btn;
  }

  function applyResolvedFileCards(blockHost, preEl, resolvedItems, chatPath, rawText) {
    if (!blockHost?.parentElement) return;
    const prevSibling = blockHost.previousSibling;
    const hasCards =
      prevSibling &&
      prevSibling.nodeType === 1 &&
      prevSibling.getAttribute?.("data-gb-file-cards") === "1" &&
      prevSibling.getAttribute?.("data-gb-chat-path") === chatPath;
    if (!hasCards) {
      const cardsEl = document.createElement("div");
      cardsEl.className = "gb-file-cards";
      cardsEl.setAttribute("data-gb-file-cards", "1");
      cardsEl.setAttribute("data-gb-chat-path", chatPath);
      for (const item of resolvedItems) {
        cardsEl.append(createFileCardButton(item, chatPath));
      }
      blockHost.parentElement.insertBefore(cardsEl, blockHost);
    }
    blockHost.setAttribute("data-gb-file-cards-hidden", "1");
    fileCardBlockState.set(preEl, { chatPath, rawText, status: "done" });
  }

  function scanFileCardBlocks({ cacheOnly = false } = {}) {
    if (!canUseFileCards()) return;
    const chatPath = location.pathname || "/";
    const pres = document.querySelectorAll("pre");
    for (const preEl of pres) {
      if (!preEl || !preEl.parentElement) continue;
      if (topHost.contains(preEl) || bottomHost.contains(preEl)) continue;
      if (!isCodeInModelReply(preEl)) continue;
      if (
        preEl.closest?.(
          'textarea, input, [contenteditable="true"], [contenteditable=""], [data-gb-hijacked], remy-confirmation-card, remy-confirmation-card-v2, [data-preview-consent-card]'
        )
      ) {
        continue;
      }
      if (isReplyStillGenerating(preEl)) continue;

      const codeEl = preEl.querySelector?.("code") || null;
      const rawText = codeEl ? codeEl.textContent || "" : preEl.textContent || "";
      const cb = preEl.closest?.("code-block");
      const blockHost = cb && cb.querySelectorAll?.("pre")?.length === 1 ? cb : preEl;
      if (!blockHost?.parentElement) continue;

      const cacheKey = `${chatPath}\0${rawText}`;
      const cachedItems = resolvedFileCardsCache.get(cacheKey);
      if (cachedItems) {
        applyResolvedFileCards(blockHost, preEl, cachedItems, chatPath, rawText);
        continue;
      }
      if (cacheOnly) continue;
      if (failedFileCardsCache.has(cacheKey)) {
        fileCardBlockState.set(preEl, { chatPath, rawText, status: "failed" });
        continue;
      }

      const prev = fileCardBlockState.get(preEl);
      if (prev && prev.chatPath === chatPath && prev.rawText === rawText) {
        if (prev.status !== "transient_failed" || prev.epoch === fileCardRetryEpoch) {
          continue;
        }
      }

      const parsed = parseFileCardsBlock(rawText);
      if (parsed === null) continue;
      if (!parsed.valid) {
        addBoundedSet(failedFileCardsCache, cacheKey);
        fileCardBlockState.set(preEl, { chatPath, rawText, status: "failed" });
        continue;
      }

      const startEpoch = fileCardRetryEpoch;
      fileCardBlockState.set(preEl, { chatPath, rawText, status: "pending", epoch: startEpoch });
      (async () => {
        const resolvedItems = [];
        for (const item of parsed.files) {
          if (live.destroyed || (location.pathname || "/") !== chatPath || !preEl.isConnected || !blockHost.isConnected) {
            fileCardBlockState.delete(preEl);
            return;
          }
          let res;
          try {
            res = await transport.resolveFileCard(item.fileRef, chatPath);
          } catch (err) {
            if (isTerminalFileCardError(err)) {
              addBoundedSet(failedFileCardsCache, cacheKey);
              fileCardBlockState.set(preEl, { chatPath, rawText, status: "failed" });
            } else {
              fileCardBlockState.set(preEl, { chatPath, rawText, status: "transient_failed", epoch: startEpoch });
            }
            return;
          }
          if (!res || typeof res.path !== "string" || !res.path) {
            addBoundedSet(failedFileCardsCache, cacheKey);
            fileCardBlockState.set(preEl, { chatPath, rawText, status: "failed" });
            return;
          }
          resolvedItems.push({
            label: item.label,
            fileRef: item.fileRef,
            path: res.path,
            kind: res.kind === "directory" ? "directory" : "file",
          });
        }
        if (
          live.destroyed ||
          !canUseFileCards() ||
          (location.pathname || "/") !== chatPath ||
          !preEl.isConnected ||
          !blockHost.isConnected ||
          !blockHost.parentElement
        ) {
          fileCardBlockState.delete(preEl);
          return;
        }
        setBoundedMap(resolvedFileCardsCache, cacheKey, resolvedItems);
        applyResolvedFileCards(blockHost, preEl, resolvedItems, chatPath, rawText);
      })();
    }
  }

  const revealScanCache = new WeakMap();

  function scanRevealablePaths() {
    if (!canRevealPath()) {
      clearRevealablePathButtons();
      return;
    }
    const projects = state.dashboard?.projects ?? [];
    const hasWorkspace = projects.length > 0;
    const projectsKey = projects.map((p) => `${p?.id || ""}:${p?.path || ""}`).join("|");
    const blockParentDirs = new Map();
    const codes = document.querySelectorAll("code");
    for (const codeEl of codes) {
      if (!codeEl || !codeEl.parentElement) continue;
      if (topHost.contains(codeEl) || bottomHost.contains(codeEl)) continue;
      const existingNext = codeEl.nextSibling;
      const hasBtn =
        existingNext &&
        existingNext.nodeType === 1 &&
        existingNext.getAttribute?.("data-gb-path-reveal") === "1";
      const rawText = codeEl.textContent || "";

      const cached = revealScanCache.get(codeEl);
      if (cached && cached.projectsKey === projectsKey && cached.rawText === rawText && cached.hasBtn === hasBtn) {
        if (cached.insideExcluded) continue;
        const curParentDir = cached.blockEl ? blockParentDirs.get(cached.blockEl) || "" : "";
        if (cached.parentDir === curParentDir) {
          if (cached.blockEl && cached.nextDir) blockParentDirs.set(cached.blockEl, cached.nextDir);
          continue;
        }
      }

      const insideModelReply = isCodeInModelReply(codeEl);
      const insideExcluded =
        !insideModelReply ||
        Boolean(
          codeEl.closest?.(
            'pre, a, button, textarea, input, [contenteditable="true"], [contenteditable=""], [data-gb-hijacked], remy-confirmation-card, remy-confirmation-card-v2, [data-preview-consent-card]'
          )
        );
      const blockEl = insideExcluded
        ? null
        : codeEl.closest?.("li, p, td, th, blockquote, h1, h2, h3, h4, h5, h6") || codeEl.parentElement;
      const parentDir = blockEl ? blockParentDirs.get(blockEl) || "" : "";
      const resolvedPath = insideExcluded
        ? null
        : extractRevealableLocalPath(rawText, { projects, hasWorkspace, parentDir });

      if (!resolvedPath) {
        if (hasBtn) existingNext.remove();
        revealScanCache.set(codeEl, {
          projectsKey,
          rawText,
          insideExcluded,
          blockEl,
          parentDir,
          nextDir: "",
          hasBtn: false,
        });
        continue;
      }
      const nextDir = blockEl ? extractRevealParentDir(resolvedPath) || "" : "";
      if (blockEl && nextDir) {
        blockParentDirs.set(blockEl, nextDir);
      }
      if (hasBtn) {
        if (existingNext.getAttribute("data-gb-path") !== resolvedPath) {
          existingNext.setAttribute("data-gb-path", resolvedPath);
          existingNext.setAttribute("title", tr("overlay.revealPathTitle", { path: resolvedPath }));
          existingNext.setAttribute("aria-label", tr("overlay.revealPathTitle", { path: resolvedPath }));
        }
        revealScanCache.set(codeEl, {
          projectsKey,
          rawText,
          insideExcluded: false,
          blockEl,
          parentDir,
          nextDir,
          hasBtn: true,
        });
        continue;
      }
      const btn = createPathRevealButton(resolvedPath);
      codeEl.parentElement.insertBefore(btn, codeEl.nextSibling);
      revealScanCache.set(codeEl, {
        projectsKey,
        rawText,
        insideExcluded: false,
        blockEl,
        parentDir,
        nextDir,
        hasBtn: true,
      });
    }
  }

  function retryFileCards() { fileCardRetryEpoch += 1; }

  return {
    canUseFileCards, clearRevealablePathButtons, resolvedFileCardsCache, retryFileCards,
    scanFileCardBlocks, scanRevealablePaths,
  };
}
