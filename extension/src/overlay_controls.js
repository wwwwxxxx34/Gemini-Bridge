import { getLang, t as tr } from "./i18n.js";
import { GEMINI_CONNECTED_APPS_URL, el, formatInstallCommand, isWindowsPlatform, sampleProjectPath } from "./renderers.js";
import { TRI_OPTIONS, POLICY_LINKS } from "./overlay_metadata.js";
import { svgIcon } from "./overlay_icons.js";
import { isExtensionContextInvalidated } from "./overlay_web_cards.js";

export function createControls({
  transport, desktop, state, showToast, canPickWorkspaceDirectory, pickWorkspaceDirectory,
  submitWorkspaceAdd, applyDriveRoots, executeRiskConfirm, renderTop, renderAll, refreshAll,
}) {
  function renderTri(value, disabled, onPick) {
    const grp = el("div", { class: "gb-tri", role: "radiogroup" });
    for (const o of TRI_OPTIONS) {
      const b = el("button", {
        type: "button",
        class: "gb-tri-btn",
        role: "radio",
        "aria-checked": String(value === o.value),
        "data-v": o.value,
        disabled,
        text: tr(o.labelKey),
      });
      b.addEventListener("click", () => {
        if (!disabled && value !== o.value) onPick(o.value);
      });
      grp.append(b);
    }
    return grp;
  }

  function buildSkipWebPolicyBlocks() {
    const tipBlock = el("div", { class: "gb-risk-tip" }, [
      el("strong", { text: tr("overlay.officialAuthTitle") }),
      el("p", {
        text: tr("overlay.officialAuthBody"),
      }),
    ]);

    const policyLink = (item) =>
      el("a", {
        href: item.href,
        target: "_blank",
        rel: "noopener noreferrer",
        text: tr(item.labelKey),
      });

    const warnBlock = el("div", { class: "gb-risk-warning" }, [
      el("strong", { text: tr("overlay.platformRiskTitle") }),
      el("p", {}, [
        tr("overlay.platformRiskBefore"),
        policyLink(POLICY_LINKS[0]),
        tr("overlay.platformRiskOr"),
        policyLink(POLICY_LINKS[1]),
        tr("overlay.platformRiskAfter"),
      ]),
    ]);

    return [tipBlock, warnBlock];
  }

  function renderRiskConfirmBox() {
    const req = state.riskConfirm;
    const isLocalAll = req.kind === "auto_all";
    const box = el("div", { class: "gb-risk-confirm", role: "alertdialog", "aria-label": tr("overlay.riskConfirmAria") });
    box.append(
      el("div", { class: "gb-risk-head" }, [
        el("span", { class: "gb-icon-badge", "data-tone": "danger" }, [svgIcon("alert", 14)]),
        el("h4", {
          class: "gb-risk-title",
          text: isLocalAll ? tr("overlay.riskTitleAutoAll") : tr("overlay.riskTitleSkipWeb"),
        }),
      ]),
      el("p", {
        class: "gb-risk-msg",
        text: isLocalAll ? tr("overlay.riskPromptLocal") : tr("overlay.riskPromptCloud"),
      }),
      ...(isLocalAll ? [] : buildSkipWebPolicyBlocks())
    );

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(req.checked);

    const checkLabel = el(
      "label",
      { class: "gb-risk-check", "data-checked": String(Boolean(req.checked)) },
      [checkbox, el("span", { text: tr("overlay.riskCheckText") })]
    );

    const cancelBtn = el("button", { type: "button", class: "gb-btn-ghost", text: tr("overlay.cancel") });
    cancelBtn.addEventListener("click", () => {
      state.riskConfirm = null;
      renderTop();
    });

    const confirmBtn = el("button", {
      type: "button",
      class: "gb-btn-danger-solid",
      disabled: !req.checked,
      text: tr("overlay.confirm"),
    });
    confirmBtn.addEventListener("click", () => executeRiskConfirm());

    checkbox.addEventListener("change", () => {
      req.checked = checkbox.checked;
      checkLabel.setAttribute("data-checked", String(req.checked));
      confirmBtn.disabled = !req.checked;
    });

    box.append(checkLabel, el("div", { class: "gb-risk-foot" }, [cancelBtn, confirmBtn]));
    return box;
  }

  function renderWorkspaceAddBox() {
    const formState = state.workspaceAddForm;
    const win = isWindowsPlatform();
    const form = el("form", {
      class: "gb-ws-box",
      role: "dialog",
      "aria-label": tr("overlay.wsAddTitle"),
      novalidate: "novalidate",
    });

    form.append(
      el("div", { class: "gb-ws-head" }, [
        el("div", { class: "gb-ws-head-main" }, [
          el("span", { class: "gb-icon-badge", "data-tone": "cobalt" }, [svgIcon("folder", 14)]),
          el("h4", { class: "gb-ws-title", text: tr("overlay.wsAddTitle") }),
        ]),
      ]),
      el("p", {
        class: "gb-ws-hint",
        text: tr("overlay.wsAddDesc"),
      })
    );

    const busy = Boolean(formState.submitting || formState.picking);

    const pathInput = document.createElement("input");
    pathInput.type = "text";
    pathInput.className = "gb-ws-input";
    pathInput.name = "workspace-path";
    pathInput.setAttribute("data-field", "workspace-path");
    pathInput.setAttribute("autocomplete", "off");
    pathInput.setAttribute("spellcheck", "false");
    pathInput.placeholder = sampleProjectPath(win);
    pathInput.value = formState.path || "";
    pathInput.disabled = busy;

    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.className = "gb-ws-input";
    nameInput.name = "workspace-name";
    nameInput.setAttribute("data-field", "workspace-name");
    nameInput.setAttribute("autocomplete", "off");
    nameInput.setAttribute("spellcheck", "false");
    nameInput.placeholder = tr("overlay.wsNamePlaceholder");
    nameInput.value = formState.name || "";
    nameInput.disabled = busy;

    const defCheckbox = document.createElement("input");
    defCheckbox.type = "checkbox";
    defCheckbox.setAttribute("data-field", "workspace-default");
    defCheckbox.checked = Boolean(formState.makeDefault);
    defCheckbox.disabled = busy;

    const defLabel = el(
      "label",
      { class: "gb-ws-check", "data-checked": String(Boolean(formState.makeDefault)) },
      [defCheckbox, el("span", { text: tr("overlay.wsSetDefault") })]
    );

    const cancelBtn = el("button", {
      type: "button",
      class: "gb-btn-ghost",
      disabled: busy,
      text: tr("overlay.cancel"),
    });
    cancelBtn.addEventListener("click", () => {
      if (state.workspaceAddForm?.submitting || state.workspaceAddForm?.picking) return;
      state.workspaceAddForm = null;
      renderAll();
    });

    const submitBtn = el("button", {
      type: "submit",
      class: "gb-btn-primary",
      "data-action": "submit-workspace-add",
      disabled: busy || !String(formState.path || "").trim(),
      text: formState.submitting ? tr("overlay.wsAdding") : tr("overlay.wsAddTitle"),
    });

    const handleFieldKeyDown = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        if (!state.workspaceAddForm?.submitting && !state.workspaceAddForm?.picking) {
          if (state.workspaceAddForm?.drivePrompt) state.workspaceAddForm.drivePrompt = false;
          else state.workspaceAddForm = null;
          renderAll();
        }
      } else if (ev.key === "Enter" && !ev.isComposing) {
        ev.stopPropagation();
      }
    };

    pathInput.addEventListener("input", () => {
      formState.path = pathInput.value;
      if (formState.drivePrompt) {
        formState.drivePrompt = false;
        form.querySelector('[data-role="drive-roots-prompt"]')?.remove();
      }
      submitBtn.disabled = Boolean(formState.submitting || formState.picking) || !String(formState.path || "").trim();
    });
    pathInput.addEventListener("keydown", handleFieldKeyDown);

    nameInput.addEventListener("input", () => {
      formState.name = nameInput.value;
    });
    nameInput.addEventListener("keydown", handleFieldKeyDown);

    defCheckbox.addEventListener("change", () => {
      formState.makeDefault = defCheckbox.checked;
      defLabel.setAttribute("data-checked", String(formState.makeDefault));
    });

    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      submitWorkspaceAdd();
    });

    let pathControl = pathInput;
    if (canPickWorkspaceDirectory(state.dashboard)) {
      const browseBtn = el(
        "button",
        {
          type: "button",
          class: "gb-ws-browse-btn",
          "data-action": "pick-workspace-dir",
          title: tr("overlay.wsBrowseTitle"),
          disabled: busy,
        },
        [svgIcon("folder", 13), el("span", { text: formState.picking ? tr("overlay.wsBrowsing") : tr("overlay.wsBrowse") })]
      );
      browseBtn.addEventListener("click", () => pickWorkspaceDirectory());
      pathControl = el("div", { class: "gb-ws-path-row" }, [pathInput, browseBtn]);
    }

    form.append(
      el("div", { class: "gb-ws-field" }, [
        el("span", { class: "gb-ws-label", text: tr("overlay.wsPathLabel") }),
        pathControl,
      ]),
      el("label", { class: "gb-ws-field" }, [
        el("span", { class: "gb-ws-label", text: tr("overlay.wsNameLabel") }),
        nameInput,
      ]),
      defLabel,
      state.selectedConnectionId && state.dashboard?.enforcement === "active"
        ? el("small", { text: getLang() === "en"
          ? "New non-drive workspaces allow all currently paired connections to read, write and run commands. Commands can delete files or push code. Other tools ask."
          : "新增普通工作区默认允许所有已配对连接读取、写入和执行命令，其他工具询问。命令可删除文件或推送代码。" })
        : null
    );

    if (formState.error) {
      form.append(el("div", { class: "gb-ws-error", role: "alert", text: formState.error }));
    }

    if (formState.drivePrompt) {
      const allowAddBtn = el("button", {
        type: "button",
        class: "gb-btn-primary",
        "data-action": "allow-drive-roots-add",
        disabled: busy,
        text: formState.submitting ? tr("overlay.wsAdding") : tr("overlay.driveRootsAllowAndAdd"),
      });
      const denyAddBtn = el("button", {
        type: "button",
        class: "gb-btn-ghost",
        "data-action": "deny-drive-roots-add",
        disabled: busy,
        text: tr("overlay.cancel"),
      });
      allowAddBtn.addEventListener("click", () => applyDriveRoots(true, formState));
      denyAddBtn.addEventListener("click", () => {
        if (state.workspaceAddForm?.submitting || state.workspaceAddForm?.picking) return;
        state.workspaceAddForm.drivePrompt = false;
        renderTop();
      });
      form.append(
        el("div", { class: "gb-ws-field", "data-role": "drive-roots-prompt" }, [
          el("div", { class: "gb-ws-error", role: "alert", text: tr("overlay.driveRootsConfirmText") }),
          el("div", { class: "gb-ws-foot" }, [denyAddBtn, allowAddBtn]),
        ])
      );
    }

    form.append(el("div", { class: "gb-ws-foot" }, [cancelBtn, submitBtn]));
    return form;
  }

  function renderSetupGuideContent() {
    if (desktop) {
      return el("div", { class: "gb-empty", text: state.transportError || tr("overlay.barOffline") });
    }
    if (isExtensionContextInvalidated(state.transportError)) {
      const reloadBtn = el(
        "button",
        {
          type: "button",
          class: "gb-btn-primary",
          "data-action": "reload-page",
        },
        [svgIcon("refresh", 13), el("span", { text: tr("overlay.contextInvalidatedReloadBtn") })]
      );
      reloadBtn.addEventListener("click", () => {
        globalThis.location?.reload?.();
      });
      return el("div", { class: "gb-setup", "data-mode": "context-invalidated" }, [
        el("div", { class: "gb-setup-reload" }, [
          el("div", { class: "gb-setup-reload-head" }, [
            el("span", { class: "gb-setup-reload-badge", "aria-hidden": "true" }, [svgIcon("refresh", 13)]),
            el("h4", { class: "gb-setup-reload-title", text: tr("overlay.contextInvalidatedTitle") }),
          ]),
          el("p", {
            class: "gb-setup-intro",
            text: tr("overlay.contextInvalidatedDesc"),
          }),
          el("div", { class: "gb-setup-reload-actions" }, [reloadBtn]),
        ]),
      ]);
    }

    const dash = state.dashboard;
    const svcReady = !state.transportError && dash?.service?.state === "ready";
    const needsPair = svcReady && dash?.enforcement === "active" && (dash?.connections?.length ?? 0) === 0;
    const isOfflineOnly = !state.transportError && !svcReady;
    const isChromium = transport.browserKind === "chromium";
    const extId = transport.extensionId || "";
    const win = isWindowsPlatform();
    const step1Cmd = formatInstallCommand({ isWindows: win, extId: isChromium ? extId : "" });
    const sampleProj = sampleProjectPath(win);

    let steps;
    let introText;
    let statusHint;

    if (needsPair) {
      const origin = dash?.service?.origin || "";
      const hasPublicOrigin = /^https:\/\//i.test(origin);
      introText = hasPublicOrigin
        ? tr("overlay.setupReadyDesc")
        : tr("overlay.setupLocalOnlyDesc");
      statusHint = hasPublicOrigin
        ? tr("overlay.setupReadyStatus")
        : tr("overlay.setupLocalOnlyStatus");
      steps = hasPublicOrigin
        ? [
            {
              num: "1",
              title: tr("overlay.setupStepCopyMcp"),
              cmd: `${origin.replace(/\/$/, "")}/mcp`,
              actionLink: {
                href: GEMINI_CONNECTED_APPS_URL,
                label: tr("overlay.setupOpenConnectedApps"),
              },
            },
            {
              num: "2",
              title: tr("overlay.setupStepPairCode"),
              cmd: tr("overlay.setupCmdApprove"),
            },
          ]
        : [
            {
              num: "1",
              title: tr("overlay.setupStepTunnelA"),
              cmd: "gemini-bridge tunnel",
            },
            {
              num: "2",
              title: tr("overlay.setupStepReverseProxyB"),
              cmd: tr("overlay.setupCmdServeOrigin"),
            },
            {
              num: "3",
              title: tr("overlay.setupStepPairCode"),
              cmd: tr("overlay.setupCmdApprove"),
            },
          ];
    } else if (isOfflineOnly) {
      introText =
        tr("overlay.setupOfflineDesc");
      statusHint = tr("overlay.setupOfflineStatus");
      steps = [
        { num: "1", title: tr("overlay.setupOfflineStep1"), cmd: "gemini-bridge tunnel" },
        { num: "2", title: tr("overlay.setupOfflineStep2"), cmd: "gemini-bridge serve" },
      ];
    } else {
      introText =
        tr("overlay.setupNotInstalledDesc");
      statusHint = state.transportError || tr("overlay.setupNotInstalledStatus");
      steps = [
        { num: "1", title: tr("overlay.setupNotInstalledStep1"), cmd: step1Cmd },
        { num: "2", title: tr("overlay.setupNotInstalledStep2"), cmd: `gemini-bridge add ${sampleProj}` },
        { num: "3", title: tr("overlay.setupNotInstalledStep3"), cmd: "gemini-bridge tunnel" },
      ];
    }

    const wrap = el("div", { class: "gb-setup" }, [
      el("p", {
        class: "gb-setup-intro",
        text: introText,
      }),
    ]);

    const list = el("div", { class: "gb-setup-list" });
    for (const s of steps) {
      const copyBtn = el("button", { type: "button", class: "gb-copy-btn", text: tr("overlay.copy") });
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(s.cmd);
          copyBtn.textContent = tr("overlay.copied");
          setTimeout(() => {
            copyBtn.textContent = tr("overlay.copy");
          }, 1600);
        } catch {
          showToast(tr("overlay.copyManual"), "error");
        }
      });
      const actionChildren = [copyBtn];
      if (s.actionLink?.href) {
        actionChildren.push(
          el("a", {
            class: "gb-setup-link",
            href: s.actionLink.href,
            target: "_blank",
            rel: "noopener noreferrer",
            text: s.actionLink.label,
          })
        );
      }
      list.append(
        el("div", { class: "gb-setup-step" }, [
          el("div", { class: "gb-setup-head" }, [
            el("span", { class: "gb-setup-num", text: s.num }),
            el("span", { class: "gb-setup-title", text: s.title }),
          ]),
          el("div", { class: "gb-setup-cmd-row" }, [
            el("code", { class: "gb-setup-cmd", text: s.cmd }),
            el("div", { class: "gb-setup-actions" }, actionChildren),
          ]),
        ])
      );
    }
    wrap.append(list);

    const retryBtn = el("button", {
      type: "button",
      class: "gb-btn-primary",
      disabled: state.loading,
      text: state.loading ? tr("overlay.checking") : tr("overlay.recheckConn"),
    });
    retryBtn.addEventListener("click", () => refreshAll(true, false));

    wrap.append(
      el("div", { class: "gb-setup-foot" }, [
        el("span", {
          style: "font-size:11.5px;color:var(--ink-muted);",
          text: statusHint,
        }),
        retryBtn,
      ])
    );
    return wrap;
  }

  function desktopLinkSettings(dash) {
    const enabled = dash?.capabilities?.desktopSecretUrl;
    const box = el("div", { class: "gb-box", "data-section": "desktop-link" }, [
      el("h4", { class: "gb-box-title", text: tr("desktop.compatAuth") }),
      el("div", { class: "gb-setup-intro", text: tr("desktop.clientOnly") }),
    ]);
    if (typeof enabled !== "boolean" || !transport.setDesktopSecretUrl) {
      box.append(el("div", { class: "gb-setup-intro", text: tr("desktop.clientHint") }),
        el("code", { class: "gb-setup-cmd", text: "gemini-bridge tunnel --auth secret-url" }));
      return box;
    }
    const button = el("button", {
      type: "button", class: "gb-btn-tonal", "data-action": "desktop-auth",
      text: tr(enabled ? "desktop.useOAuth" : "desktop.useSecret"),
    });
    button.addEventListener("click", async (event) => {
      if (!event.isTrusted || button.disabled) return;
      if (state.confirmDesktopAuth !== !enabled) {
        state.confirmDesktopAuth = !enabled;
        renderTop();
        return;
      }
      state.confirmDesktopAuth = null;
      button.disabled = true;
      try {
        const result = await transport.setDesktopSecretUrl(!enabled);
        dash.capabilities.desktopSecretUrl = result.enabled;
        showToast(tr("desktop.nextStart"), "ok");
        await refreshAll(false, true);
      } catch (error) {
        showToast(error.message, "error");
      }
      renderTop();
    });
    const actions = el("div", { class: "gb-box-actions" });
    if (state.confirmDesktopAuth === !enabled) {
      box.append(el("div", { class: "gb-setup-intro", text: tr("desktop.authWarning") }));
      button.className = "gb-btn-primary";
      button.textContent = tr("overlay.save");
      const cancel = el("button", { type: "button", class: "gb-btn-tonal", text: tr("approval.cancel") });
      cancel.addEventListener("click", () => { state.confirmDesktopAuth = null; renderTop(); });
      actions.append(cancel);
    }
    actions.append(button);
    box.append(actions);
    return box;
  }

  return {
    renderTri, renderRiskConfirmBox, renderWorkspaceAddBox, renderSetupGuideContent,
    desktopLinkSettings,
  };
}
