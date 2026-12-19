import { t as tr } from "./i18n.js";
import { GEMINI_CONNECTED_APPS_URL, el } from "./renderers.js";
import { svgIcon } from "./overlay_icons.js";
import { normalizeConnectorName } from "./overlay_connectors.js";

export function createConsent({
  state, defaultConnectorName, effectiveConnectorName, setConnectorName, showToast,
  triggerActivateConnector, renderTop, renderAll, scanWebConsent, refreshAll, live,
}) {
  function syncHijackedCards(cards) {
    const shouldHide = new Set();
    for (const c of cards) {
      const hostEl = c.hideEl || c.cardEl;
      if (hostEl && hostEl.isConnected && !state.revealedCardEls.has(hostEl)) {
        shouldHide.add(hostEl);
      }
    }
    for (const elNode of document.querySelectorAll('[data-gb-hijacked="1"]')) {
      if (!shouldHide.has(elNode)) {
        elNode.removeAttribute("data-gb-hijacked");
      }
    }
    for (const hostEl of shouldHide) {
      if (hostEl.getAttribute("data-gb-hijacked") !== "1" && hostEl.getAttribute("data-gb-hijacked") !== "clicking") {
        hostEl.setAttribute("data-gb-hijacked", "1");
      }
    }
  }

  function safeClickHiddenCardButton(card, targetBtn) {
    const hostEl = card.hideEl || card.cardEl;
    const wasHidden = Boolean(hostEl && hostEl.getAttribute("data-gb-hijacked") === "1");
    if (hostEl) {
      hostEl.setAttribute("data-gb-hijacked", "clicking");
    }
    targetBtn.click();
    if (hostEl) {
      setTimeout(() => {
        if (hostEl.getAttribute("data-gb-hijacked") === "clicking") {
          hostEl.removeAttribute("data-gb-hijacked");
          if (wasHidden) scanWebConsent();
        }
      }, 360);
    }
  }

  function actOnWebConsentCard(card, kind) {
    if (!card) return;
    const targetBtn =
      kind === "once"
        ? card.buttons.onceEl || card.buttons.unspecifiedEl
        : kind === "persistent"
          ? card.buttons.persistentEl
          : card.buttons.denyEl;
    if (!targetBtn || !targetBtn.isConnected) {
      scanWebConsent();
      return;
    }
    const hostEl = card.hideEl || card.cardEl;
    state.handledCardEls.add(card.cardEl);
    if (hostEl) state.handledCardEls.add(hostEl);
    state.handledFingerprints.set(card.fingerprint, Date.now());
    state.detectedConsentCards = state.detectedConsentCards.filter(
      (c) => c.cardEl !== card.cardEl && (c.hideEl || c.cardEl) !== hostEl
    );
    safeClickHiddenCardButton(card, targetBtn);
    syncHijackedCards(state.detectedConsentCards);
    renderTop();
    live.renderBottom();
    // 网页卡放行后，后端可能会在 0.5~1.3 秒内生成需要本机确认的二次审批卡，主动快刷衔接
    if (kind === "once" || kind === "persistent") {
      setTimeout(() => refreshAll(false, true), 450);
      setTimeout(() => refreshAll(false, true), 1300);
    }
  }

  function renderWebConsentCard() {
    const queue = state.detectedConsentCards;
    if (queue.length === 0 || state.webCardMinimized) {
      state.lastAnimatedWebFp = null;
      return null;
    }
    if (state.webConsentIndex >= queue.length) state.webConsentIndex = 0;
    const cardData = queue[state.webConsentIndex];
    const highRisk = Boolean(cardData.risky);
    const shouldAnimateEnter = state.lastAnimatedWebFp !== cardData.fingerprint;
    state.lastAnimatedWebFp = cardData.fingerprint;

    const durMs = 5600;
    const delayStr = `-${((performance.now() % durMs) / 1000).toFixed(3)}s`;
    const haloOrbit = el("div", { class: "gb-approval-orbit" });
    haloOrbit.style.animationDelay = delayStr;
    const ringOrbit = el("div", { class: "gb-approval-orbit" });
    ringOrbit.style.animationDelay = delayStr;

    const inner = el("div", { class: "gb-approval-body" });
    const card = el(
      "section",
      {
        class: "gb-approval gb-web-card",
        "data-card": "web-consent",
        "data-risk": highRisk ? "high" : "normal",
        "data-status": "pending",
        "data-animate": String(shouldAnimateEnter),
        role: "region",
        "aria-label": tr("overlay.webConsentAria", { title: cardData.title }),
      },
      [
        el("div", { class: "gb-approval-halo", "aria-hidden": "true" }, [haloOrbit]),
        el("div", { class: "gb-approval-ring", "aria-hidden": "true" }, [ringOrbit]),
        inner,
      ]
    );

    const headRight = el("div", { class: "gb-apr-right" }, [
      el("span", { class: "gb-chip", "data-tone": highRisk ? "danger" : "warn", text: tr("overlay.webConsentBadge") }),
    ]);

    if (queue.length > 1) {
      const prevBtn = el("button", { type: "button", class: "gb-mini-btn", title: tr("overlay.prevItem"), "aria-label": tr("overlay.prevItem") }, [
        svgIcon("chevLeft", 13),
      ]);
      prevBtn.addEventListener("click", () => {
        state.webConsentIndex = (state.webConsentIndex - 1 + queue.length) % queue.length;
        renderTop();
      });
      const nextBtn = el("button", { type: "button", class: "gb-mini-btn", title: tr("overlay.nextItem"), "aria-label": tr("overlay.nextItem") }, [
        svgIcon("chevRight", 13),
      ]);
      nextBtn.addEventListener("click", () => {
        state.webConsentIndex = (state.webConsentIndex + 1) % queue.length;
        renderTop();
      });
      headRight.append(
        el("div", { class: "gb-pager" }, [
          prevBtn,
          el("span", { class: "gb-pager-num", text: `${state.webConsentIndex + 1}/${queue.length}` }),
          nextBtn,
        ])
      );
    }

    const collapseBtn = el("button", { type: "button", class: "gb-mini-btn", title: tr("overlay.collapse"), "aria-label": tr("overlay.collapse") }, [
      svgIcon("minus", 14),
    ]);
    collapseBtn.addEventListener("click", () => {
      state.webCardMinimized = true;
      renderTop();
      live.renderBottom();
    });
    headRight.append(collapseBtn);

    inner.append(
      el("div", { class: "gb-apr-head" }, [
        el("div", { class: "gb-apr-title-wrap" }, [
          el("span", { class: "gb-icon-badge", "data-tone": highRisk ? "danger" : "cobalt" }, [
            svgIcon(highRisk ? "alert" : "cloud", 13),
          ]),
          el("h3", { class: "gb-apr-title", text: cardData.title }),
        ]),
        headRight,
      ])
    );

    const cmdBox = el("div", { class: "gb-cmd-box" });
    if (cardData.source) {
      cmdBox.append(el("div", { class: "gb-cmd-path", text: cardData.source }));
    }
    const subText =
      cardData.detailText ||
      tr("overlay.webConsentFallbackBody");
    cmdBox.append(el("p", { class: "gb-cmd-impact", text: subText }));
    inner.append(cmdBox);

    const hostEl = cardData.hideEl || cardData.cardEl;
    const isRevealed = Boolean(hostEl && state.revealedCardEls.has(hostEl));
    const leftFoot = el("div", { class: "gb-apr-left" });
    const locateBtn = el("button", {
      type: "button",
      class: "gb-link-btn",
      text: isRevealed ? tr("overlay.webConsentHideOrig") : tr("overlay.webConsentShowOrig"),
    });
    locateBtn.addEventListener("click", () => {
      if (!hostEl) return;
      if (state.revealedCardEls.has(hostEl)) {
        state.revealedCardEls.delete(hostEl);
        syncHijackedCards(state.detectedConsentCards);
      } else {
        state.revealedCardEls.add(hostEl);
        syncHijackedCards(state.detectedConsentCards);
        hostEl.scrollIntoView?.({ behavior: "smooth", block: "center" });
      }
      renderTop();
    });
    leftFoot.append(locateBtn);

    const actions = el("div", { class: "gb-apr-actions" });
    if (cardData.buttons.onceEl || cardData.buttons.unspecifiedEl) {
      const onceBtn = el("button", {
        type: "button",
        class: "gb-btn-primary",
        text: cardData.buttons.onceEl ? tr("overlay.allowOnce") : tr("overlay.webConsentAllow"),
      });
      onceBtn.addEventListener("click", () => actOnWebConsentCard(cardData, "once"));
      actions.append(onceBtn);
    }
    if (cardData.buttons.persistentEl) {
      const persistBtn = el("button", {
        type: "button",
        class: "gb-btn-tonal",
        text: tr("overlay.webConsentAlwaysAllow"),
      });
      persistBtn.addEventListener("click", () => actOnWebConsentCard(cardData, "persistent"));
      actions.append(persistBtn);
    }
    if (cardData.buttons.denyEl) {
      const denyBtn = el("button", {
        type: "button",
        class: "gb-btn-danger",
        text: tr("overlay.deny"),
      });
      denyBtn.addEventListener("click", () => actOnWebConsentCard(cardData, "deny"));
      actions.append(denyBtn);
    }

    inner.append(el("div", { class: "gb-apr-foot" }, [leftFoot, actions]));
    return card;
  }

  function renderConnectorPickerCard() {
    const picker = state.connectorPicker;
    if (!picker) return null;

    const closeBtn = el("button", { type: "button", class: "gb-mini-btn", title: tr("overlay.closeEsc"), "aria-label": tr("overlay.close") }, [
      svgIcon("close", 14),
    ]);
    closeBtn.addEventListener("click", () => {
      state.connectorPicker = null;
      renderAll();
    });

    const card = el("div", { class: "gb-connector-picker", "data-card": "connector-picker" }, [
      el("div", { class: "gb-connector-picker-head" }, [
        el("span", { class: "gb-connector-picker-title" }, [
          svgIcon("plug", 14),
          el("span", {
            text: picker.candidates.length > 0 ? tr("overlay.pickerSelectTitle") : tr("overlay.pickerVerifyTitle"),
          }),
        ]),
        closeBtn,
      ]),
    ]);

    if (picker.error) {
      card.append(el("p", { class: "gb-connector-picker-sub", style: "color:var(--warn);", text: picker.error }));
    } else {
      card.append(
        el("p", {
          class: "gb-connector-picker-sub",
          text: tr("overlay.pickerDesc"),
        })
      );
    }

    if (picker.candidates.length > 0) {
      const chips = el("div", { class: "gb-connector-chips" });
      for (const name of picker.candidates) {
        const chipBtn = el("button", {
          type: "button",
          class: "gb-connector-chip",
          "data-connector-choice": name,
          text: name,
        });
        chipBtn.addEventListener("click", () => {
          setConnectorName(name);
          triggerActivateConnector(name);
        });
        chips.append(chipBtn);
      }
      card.append(chips);
    }

    const input = el("input", {
      type: "text",
      class: "gb-ws-input",
      value: picker.draft ?? effectiveConnectorName(),
      placeholder: tr("overlay.pickerPlaceholder", { name: defaultConnectorName }),
      "aria-label": tr("overlay.pickerAria"),
      "data-field": "connector-picker-name",
    });
    input.addEventListener("input", () => {
      if (state.connectorPicker) state.connectorPicker.draft = input.value;
    });
    const applyCustom = () => {
      const next = normalizeConnectorName(input.value);
      setConnectorName(next);
      triggerActivateConnector(effectiveConnectorName());
    };
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        applyCustom();
      }
    });
    const confirmBtn = el("button", {
      type: "button",
      class: "gb-btn-primary",
      "data-action": "confirm-connector-name",
      text: tr("overlay.pickerSaveActivate"),
    });
    confirmBtn.addEventListener("click", applyCustom);
    card.append(el("div", { class: "gb-connector-inline-form" }, [input, confirmBtn]));

    const origin = String(state.dashboard?.service?.origin || "").trim();
    const hasPublicOrigin = /^https:\/\//i.test(origin);
    const mcpUrl = hasPublicOrigin ? `${origin.replace(/\/$/, "")}/mcp` : "";
    const openAppsLink = el("a", {
      class: "gb-setup-link",
      href: GEMINI_CONNECTED_APPS_URL,
      target: "_blank",
      rel: "noopener noreferrer",
      text: tr("overlay.setupOpenConnectedApps"),
    });
    const readdChildren = [
      el(
        "div",
        { class: "gb-connector-readd-head" },
        hasPublicOrigin
          ? [el("span", { class: "gb-connector-readd-title", text: tr("overlay.pickerReaddTitle") })]
          : [el("span", { class: "gb-connector-readd-title", text: tr("overlay.pickerReaddTitle") }), openAppsLink]
      ),
      el("p", {
        class: "gb-connector-readd-path",
        text: hasPublicOrigin ? tr("overlay.pickerReaddPath") : tr("overlay.pickerReaddPathNoOrigin"),
      }),
    ];
    if (hasPublicOrigin) {
      const copyUrlBtn = el("button", {
        type: "button",
        class: "gb-copy-btn",
        "data-action": "copy-connector-mcp-url",
        text: tr("overlay.copy"),
      });
      copyUrlBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(mcpUrl);
          copyUrlBtn.textContent = tr("overlay.copied");
          setTimeout(() => {
            copyUrlBtn.textContent = tr("overlay.copy");
          }, 1600);
        } catch {
          showToast(tr("setup.copyManual"), "error");
        }
      });
      readdChildren.push(
        el("div", { class: "gb-setup-cmd-row" }, [
          el("code", { class: "gb-setup-cmd", "data-field": "connector-readd-url", text: mcpUrl }),
          el("div", { class: "gb-setup-actions" }, [copyUrlBtn, openAppsLink]),
        ])
      );
    }
    readdChildren.push(
      el("p", {
        class: "gb-connector-readd-path",
        "data-field": "connector-readd-refresh-hint",
        text: tr("overlay.pickerReaddRefreshHint"),
      })
    );
    card.append(el("div", { class: "gb-connector-readd", "data-section": "connector-readd" }, readdChildren));
    return card;
  }

  return { syncHijackedCards, safeClickHiddenCardButton, renderWebConsentCard, renderConnectorPickerCard };
}
