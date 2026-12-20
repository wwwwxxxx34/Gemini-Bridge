import { LANG_OPTIONS, getLang, getLangPref, setLangPref, t as tr } from "./i18n.js";
import {
  describePolicySummary, el, formatAction, formatTime, sampleProjectPath,
  renderDriveRootsControl,
} from "./renderers.js";
import { STATUS_META, OWNER_NOTE_STATUS_META, SESSION_MODE_OPTIONS, SESSION_MODE_BADGE_KEYS } from "./overlay_metadata.js";
import { svgIcon } from "./overlay_icons.js";
import { connectionNameForm, sanitizeCommandPrefixes, supportsCommandPolicy } from "./overlay_helpers.js";
import { isHomeUrlPath } from "./overlay_page.js";
import { normalizeConnectorName } from "./overlay_connectors.js";
import { isExtensionContextInvalidated } from "./overlay_web_cards.js";

export function createDrawer({
  transport, desktop, state, defaultConnectorName, effectiveConnectorName, setConnectorName,
  renderUpdateBannerNode, renderVersionFooterNode, showToast, setSkipWebConsent,
  setReplaceNativeSteps, closeDrawerWithSmoothIsland, openOrToggleDrawer, canAddWorkspace,
  canRemoveWorkspace, openWorkspaceAddForm, applyDriveRoots, confirmRemoveWorkspace,
  syncPolicySelection, submitEnqueueNote, submitCancelNote, currentChatPath, currentChatSession,
  submitSessionMode, submitSessionProject, savePolicyObject, applyApproveMode, renderTri,
  renderRiskConfirmBox, renderWorkspaceAddBox, renderSetupGuideContent, desktopLinkSettings,
  renderTop, applyCompletionNotifications, renderAll, refreshAll, live,
}) {
  function renderDrawer() {
    if (!state.drawerTab) {
      state.lastAnimatedDrawerTab = null;
      return null;
    }
    const animateDrawer = state.drawerTab !== state.lastAnimatedDrawerTab;
    state.lastAnimatedDrawerTab = state.drawerTab;
    const contextInvalidated = isExtensionContextInvalidated(state.transportError);
    const svcReady = !state.transportError && state.dashboard?.service?.state === "ready";
    const needsPair =
      svcReady &&
      state.dashboard?.enforcement === "active" &&
      (state.dashboard?.connections?.length ?? 0) === 0;
    // 若原先打开着安装/配对引导抽屉，重新检测后已在线且已配对，则自动无缝切到权限设置
    if (state.drawerTab === "setup" && svcReady && !needsPair) {
      state.drawerTab = "settings";
    }
    const isSetup = state.drawerTab === "setup";
    const isSettings = state.drawerTab === "settings";
    const isNotes = state.drawerTab === "notes";
    const drawerTitle = contextInvalidated
      ? tr("overlay.contextInvalidatedTitle")
      : isSetup
        ? needsPair
          ? tr("overlay.drawerSetupPair")
          : tr("overlay.drawerSetupConnect")
        : isSettings
          ? tr("overlay.drawerSettings")
          : isNotes
            ? tr("overlay.drawerNotes")
            : tr("overlay.drawerRecords");
    const drawer = el("section", {
      class: "gb-drawer",
      role: "dialog",
      "aria-label": drawerTitle,
      "data-animate": animateDrawer ? "true" : null,
    });

    const dash = state.dashboard;
    const titleWrap = el("div", { class: "gb-drawer-title" }, [
      svgIcon(contextInvalidated ? "refresh" : isSetup ? "terminal" : isSettings ? "sliders" : isNotes ? "message" : "clock", 14),
      el("span", { text: drawerTitle }),
    ]);

    const allowWorkspaceAdd = canAddWorkspace(dash);
    const allowWorkspaceRemove = canRemoveWorkspace(dash);
    const curSessForHeader = currentChatSession(dash);
    const canUnbindSessionProj = Boolean(
      curSessForHeader?.project &&
        dash?.capabilities?.sessionProjects &&
        typeof transport.setSessionProject === "function"
    );
    const hasInteractiveProjectMenu = Boolean(
      isSettings &&
        dash &&
        dash.service?.state === "ready" &&
        (dash.projects.length > 1 ||
          (dash.projects.length === 1 && (allowWorkspaceAdd || allowWorkspaceRemove || canUnbindSessionProj)))
    );

    if (hasInteractiveProjectMenu) {
      const chev = svgIcon("chevRight", 11, "gb-chev");
      chev.setAttribute("data-open", String(state.projectMenuOpen));
      const trigger = el(
        "button",
        {
          type: "button",
          class: "gb-proj-trigger",
          disabled: Boolean(state.sessionProjectSaving),
          "aria-haspopup": "listbox",
          "aria-expanded": String(state.projectMenuOpen),
          "aria-label": allowWorkspaceAdd ? tr("overlay.switchWorkspaceAria") : tr("overlay.switchProjectAria"),
        },
        [el("span", { text: state.selectedProjectId || dash.projects[0]?.id || "" }), chev]
      );
      trigger.addEventListener("click", () => {
        if (state.sessionProjectSaving) return;
        state.projectMenuOpen = !state.projectMenuOpen;
        if (!state.projectMenuOpen) state.removingProjectConfirmId = null;
        renderTop();
      });

      const wrap = el("div", { class: "gb-select-wrap" }, [trigger]);
      if (state.projectMenuOpen) {
        const curSessForMenu = currentChatSession(dash);
        const menu = el("div", { class: "gb-proj-menu", role: "listbox", "aria-label": tr("overlay.selectWorkspaceAria") });
        for (const p of dash.projects) {
          const selected = p.id === state.selectedProjectId;
          const boundToSession = Boolean(curSessForMenu?.project && curSessForMenu.project === p.id);
          const confirmingThis = allowWorkspaceRemove && state.removingProjectConfirmId === p.id;
          const busyRemovingThis = state.removingProjectId === p.id;
          if (confirmingThis) {
            const confirmBtn = el("button", {
              type: "button",
              class: "gb-proj-confirm-ok",
              "data-action": "confirm-workspace-remove",
              "data-project-id": p.id,
              disabled: busyRemovingThis,
              title: tr("overlay.removeWsConfirmTitle"),
              text: busyRemovingThis ? tr("overlay.removing") : tr("overlay.confirmRemove"),
            });
            confirmBtn.addEventListener("click", (ev) => {
              ev.stopPropagation();
              confirmRemoveWorkspace(p.id);
            });
            const cancelBtn = el("button", {
              type: "button",
              class: "gb-proj-confirm-cancel",
              "data-action": "cancel-workspace-remove",
              disabled: busyRemovingThis,
              text: tr("overlay.cancel"),
            });
            cancelBtn.addEventListener("click", (ev) => {
              ev.stopPropagation();
              state.removingProjectConfirmId = null;
              renderTop();
            });
            menu.append(
              el("div", { class: "gb-proj-confirm-row", role: "group", "aria-label": tr("overlay.removeWsAria", { id: p.id }) }, [
                el("span", {
                  class: "gb-proj-confirm-text",
                  title: tr("overlay.removeWsPromptTitle", { id: p.id }),
                  text: tr("overlay.removeWsPrompt", { id: p.id }),
                }),
                el("div", { class: "gb-proj-confirm-acts" }, [confirmBtn, cancelBtn]),
              ])
            );
            continue;
          }

          const item = el(
            "button",
            {
              type: "button",
              class: "gb-proj-item",
              role: "option",
              disabled: Boolean(state.sessionProjectSaving),
              "aria-selected": String(selected),
              title: p.path || p.id,
            },
            [
              el("span", { class: "gb-proj-item-main" }, [
                el("span", { class: "gb-proj-item-name", text: p.id }),
                boundToSession ? el("span", { class: "gb-proj-default", text: tr("overlay.sessionBoundBadge") }) : null,
                p.isDefault ? el("span", { class: "gb-proj-default gb-proj-current-default", text: tr("overlay.defaultBadge") }) : null,
                p.driveRootDisabled ? el("span", { class: "gb-proj-default", text: tr("overlay.driveRootDisabledBadge") }) : null,
              ]),
              selected ? el("span", { class: "gb-chip-dot" }) : null,
            ]
          );
          item.addEventListener("click", () => {
            if (state.sessionProjectSaving) return;
            state.projectMenuOpen = false;
            state.riskConfirm = null;
            state.workspaceAddForm = null;
            state.removingProjectConfirmId = null;
            submitSessionProject(p.id);
          });

          const row = el("div", { class: "gb-proj-row" }, [item]);
          if (allowWorkspaceAdd && !p.isDefault && !p.driveRootDisabled) {
            const setDefault = el("button", {
              type: "button", class: "gb-proj-set-default", "data-action": "set-default-workspace",
              "data-project-id": p.id,
              text: getLang() === "en" ? "Set default" : "设为默认",
              disabled: Boolean(state.defaultSaving || state.sessionProjectSaving || state.policyDirty),
            });
            setDefault.addEventListener("click", async ev => {
              ev.stopPropagation();
              if (state.defaultSaving) return;
              state.defaultSaving = true;
              try {
                const result = await transport.addWorkspace(p.path, p.id, true);
                if (!result?.isDefault || result.id !== p.id) throw new Error(tr("overlay.errUnknown"));
                state.projectMenuOpen = false;
                if (!curSessForHeader?.project && !state.pendingSessionProject) state.selectedProjectId = p.id;
                await refreshAll(false, false);
                showToast(tr("overlay.wsReadyDefault", { name: p.id }));
              } catch (error) {
                showToast(error.message || tr("overlay.errUnknown"), "error");
              } finally {
                state.defaultSaving = false;
                renderAll();
              }
            });
            row.append(setDefault);
          }
          if (!allowWorkspaceRemove) {
            menu.append(row);
          } else {
            const delBtn = el(
              "button",
              {
                type: "button",
                class: "gb-proj-del-btn",
                "data-action": "request-workspace-remove",
                "data-project-id": p.id,
                disabled: Boolean(state.removingProjectId),
                title: tr("overlay.removeWsBtnTitle", { id: p.id }),
                "aria-label": tr("overlay.removeWsBtnAria", { id: p.id }),
              },
              [svgIcon("trash", 12)]
            );
            delBtn.addEventListener("click", (ev) => {
              ev.stopPropagation();
              state.removingProjectConfirmId = p.id;
              renderTop();
            });
            row.append(delBtn);
            menu.append(row);
          }
        }
        if (allowWorkspaceAdd && state.policyDirty && dash.projects.some(p => !p.isDefault && !p.driveRootDisabled)) {
          menu.append(el("small", { style: "padding:4px 9px;color:var(--ink-muted)",
            text: getLang() === "en" ? "Save permission changes before changing the default." : "请先保存权限更改，再切换全局默认工作区。" }));
        }
        if (canUnbindSessionProj) {
          const defProj = dash.projects.find((p) => p.isDefault) ?? dash.projects[0];
          menu.append(el("div", { class: "gb-proj-sep", role: "separator" }));
          const unbindItem = el(
            "button",
            {
              type: "button",
              class: "gb-proj-item",
              role: "option",
              "data-action": "unbind-session-project",
              disabled: Boolean(state.sessionProjectSaving),
              title: tr("overlay.sessionProjectUnbindTitle", { name: defProj?.id || "" }),
            },
            [
              el("span", { class: "gb-proj-item-main" }, [
                el("span", { class: "gb-proj-item-name", text: tr("overlay.sessionProjectUnbind") }),
                defProj ? el("span", { class: "gb-proj-default", text: defProj.id }) : null,
              ]),
            ]
          );
          unbindItem.addEventListener("click", () => {
            if (state.sessionProjectSaving) return;
            state.projectMenuOpen = false;
            state.riskConfirm = null;
            state.workspaceAddForm = null;
            state.removingProjectConfirmId = null;
            submitSessionProject(null);
          });
          menu.append(unbindItem);
        }
        if (allowWorkspaceAdd) {
          menu.append(el("div", { class: "gb-proj-sep", role: "separator" }));
          const addItem = el(
            "button",
            {
              type: "button",
              class: "gb-proj-item gb-proj-add",
              "data-action": "open-workspace-add",
            },
            [el("span", { text: tr("overlay.addWorkspaceBtn") })]
          );
          addItem.addEventListener("click", () => openWorkspaceAddForm());
          menu.append(addItem);
        }
        wrap.append(menu);
      }
      titleWrap.append(wrap);
    } else if (isSettings && dash && dash.service?.state === "ready" && dash.projects.length === 0 && allowWorkspaceAdd && !state.workspaceAddForm) {
      const addTrigger = el(
        "button",
        {
          type: "button",
          class: "gb-proj-trigger",
          disabled: state.sessionProjectSaving,
          "data-accent": "cobalt",
          "data-action": "open-workspace-add",
          "aria-label": tr("overlay.wsAddTitle"),
        },
        [el("span", { text: tr("overlay.addWorkspaceBtn") })]
      );
      addTrigger.addEventListener("click", () => openWorkspaceAddForm());
      titleWrap.append(addTrigger);
    } else if (isSettings && state.selectedProjectId) {
      titleWrap.append(el("span", { class: "gb-chip", text: state.selectedProjectId }));
    }

    const headActions = [];
    if (isSettings && svcReady && !needsPair) {
      const recordsSwitchBtn = el(
        "button",
        {
          type: "button",
          class: "gb-mini-btn",
          "data-action": "open-records-drawer",
          title: tr("overlay.viewRecords"),
          "aria-label": tr("overlay.viewRecords"),
        },
        [svgIcon("clock", 14)]
      );
      recordsSwitchBtn.addEventListener("click", () => openOrToggleDrawer("records"));
      headActions.push(recordsSwitchBtn);
    }

    const closeBtn = el("button", { type: "button", class: "gb-mini-btn", title: tr("overlay.closeEsc"), "aria-label": tr("overlay.close") }, [
      svgIcon("close", 14),
    ]);
    closeBtn.addEventListener("click", () => {
      if (desktop) return transport.closeDrawer();
      closeDrawerWithSmoothIsland();
    });
    headActions.push(closeBtn);

    drawer.append(
      el("div", { class: "gb-drawer-head" }, [
        titleWrap,
        headActions.length > 1
          ? el("div", { style: "display:inline-flex;align-items:center;gap:4px;" }, headActions)
          : closeBtn,
      ])
    );
    const body = el("div", { class: "gb-drawer-body", "data-drawer-body": state.drawerTab });

    if (isSetup || state.transportError) {
      body.append(renderSetupGuideContent());
    } else if (!dash) {
      body.append(el("div", { class: "gb-empty", text: tr("overlay.loading") }));
    } else if (isSettings) {
      const updateBanner = renderUpdateBannerNode();
      if (updateBanner) body.append(updateBanner);
      const notInstalled = dash.enforcement !== "active";
      if (dash.service?.state !== "ready") {
        body.append(renderSetupGuideContent());
      } else if (state.workspaceAddForm) {
        body.append(renderWorkspaceAddBox());
      } else if (dash.projects.length === 0) {
        if (allowWorkspaceAdd) {
          const addBtn = el(
            "button",
            {
              type: "button",
              class: "gb-btn-primary",
              "data-action": "open-workspace-add",
            },
            [el("span", { text: tr("overlay.addWorkspaceBtn") })]
          );
          addBtn.addEventListener("click", () => openWorkspaceAddForm());
          body.append(
            el("div", { class: "gb-empty-box" }, [
              el("div", { class: "gb-empty-title", text: tr("overlay.noWsTitle") }),
              el("p", {
                class: "gb-empty-sub",
                text: tr("overlay.noWsDesc"),
              }),
              addBtn,
            ])
          );
        } else {
          body.append(el("div", { class: "gb-empty", text: tr("overlay.noProjectHint", { path: sampleProjectPath() }) }));
        }
      } else if (!notInstalled && dash.connections.length === 0) {
        body.append(renderSetupGuideContent());
      } else if (state.riskConfirm) {
        // 统一的风险勾选确认页（打钩后才可点确认）
        body.append(renderRiskConfirmBox());
      } else {
        const project = dash.projects.find((p) => p.id === state.selectedProjectId) ?? dash.projects[0];
        if (project.driveRootDisabled && typeof transport.setDriveRoots === "function") {
          body.append(renderDriveRootsControl(state, applyDriveRoots, renderTop, true));
        }
        const installedPlugins = Array.isArray(dash.plugins) ? dash.plugins : [];
        const draft = state.policyDraft;
        const saving = state.policySaveState === "saving";
        const effectivePolicy = state.policyBaseline || draft;
        const summary = describePolicySummary(effectivePolicy, project, installedPlugins);
        const simpleMode = summary.mode;
        if (state.selectedConnectionId) {
          const conn = dash.connections.find(c => c.id === state.selectedConnectionId);
          body.append(el("div", { style: "font-size:12px;color:var(--ink-muted);overflow-wrap:anywhere",
            text: (conn?.label || state.selectedConnectionId.slice(-8)) + (getLang() === "en" ? " · Independent mode" : " · 独立模式") }));
        }

        if ((!desktop || currentChatSession(dash)) && dash?.capabilities?.sessionModes && typeof transport.setSessionMode === "function") {
          const curSess = currentChatSession(dash);
          const curMode = curSess?.mode || "inherit";
          const canSwitch = Boolean(curSess) && !state.sessionModeSaving;
          const seg = el("div", { class: "gb-session-seg", role: "group", "aria-label": tr("overlay.sessionPermTitle") });
          for (const opt of SESSION_MODE_OPTIONS) {
            const btn = el("button", {
              type: "button",
              class: "gb-session-seg-btn",
              "data-action": "session-mode",
              "data-mode": opt.value,
              "aria-pressed": String(curMode === opt.value),
              disabled: !canSwitch,
              text: tr(opt.labelKey),
            });
            btn.addEventListener("click", () => {
              if (opt.value !== curMode) submitSessionMode(opt.value);
            });
            seg.append(btn);
          }
          body.append(
            el("div", { class: "gb-session-box", "data-section": "session-mode" }, [
              el("div", { class: "gb-session-head" }, [
                el("h4", { class: "gb-session-title", text: tr("overlay.sessionPermTitle") }),
                curSess && curMode !== "inherit"
                  ? el("span", {
                      class: "gb-chip",
                      "data-tone": curMode === "disabled" ? "danger" : "cobalt",
                      text: SESSION_MODE_BADGE_KEYS[curMode] ? tr(SESSION_MODE_BADGE_KEYS[curMode]) : curMode,
                    })
                  : null,
              ]),
              seg,
              el("p", {
                class: "gb-session-hint",
                text: curSess
                  ? tr("overlay.sessionPermDescActive")
                  : tr("overlay.sessionPermDescNoTicket"),
              }),
            ])
          );
        }

        // 1. 默认摘要：审批 / 自动放行（完全放开）二选一
        const approveCard = el(
          "button",
          {
            type: "button",
            class: "gb-mode-card",
            role: "radio",
            "aria-checked": String(simpleMode === "approve"),
            disabled: saving,
          },
          [
            el("span", { class: "gb-mode-head" }, [
              el("span", { class: "gb-mode-title" }, [
                el("span", { class: "gb-icon-badge", "data-tone": simpleMode === "approve" ? "cobalt" : "neutral" }, [
                  svgIcon("shield", 13),
                ]),
                tr("overlay.modeApproveTitle"),
              ]),
              simpleMode === "approve"
                ? el("span", { class: "gb-chip", "data-tone": "cobalt", text: tr("overlay.enabledBadge") })
                : null,
            ]),
            el("span", {
              class: "gb-mode-desc",
              text: tr(project.driveRoot || project.driveRootDisabled ? "policy.driveApprove" : "overlay.modeApproveDesc"),
            }),
          ]
        );
        approveCard.addEventListener("click", () => applyApproveMode());

        const autoCard = el(
          "button",
          {
            type: "button",
            class: "gb-mode-card",
            role: "radio",
            "aria-checked": String(simpleMode === "auto"),
            "data-auto": "true",
            disabled: saving,
          },
          [
            el("span", { class: "gb-mode-head" }, [
              el("span", { class: "gb-mode-title" }, [
                el("span", { class: "gb-icon-badge", "data-tone": simpleMode === "auto" ? "auto" : "neutral" }, [
                  svgIcon("bolt", 13),
                ]),
                tr("overlay.modeAutoTitle"),
              ]),
              simpleMode === "auto"
                ? el("span", { class: "gb-chip", "data-tone": "auto", text: tr("overlay.enabledBadge") })
                : null,
            ]),
            el("span", {
              class: "gb-mode-desc",
              text: tr("overlay.modeAutoDesc"),
            }),
          ]
        );
        autoCard.addEventListener("click", () => {
          if (simpleMode === "auto") return;
          state.riskConfirm = { kind: "auto_all", checked: false };
          renderTop();
        });

        body.append(
          el("div", { class: "gb-mode-grid", role: "radiogroup", "aria-label": tr("overlay.permModeAria") }, [
            approveCard,
            autoCard,
          ])
        );

        if (simpleMode === "custom") {
          const summaryText = summary.detail
            ? tr("overlay.activePolicyWithDetail", { label: summary.label, detail: summary.detail })
            : tr("overlay.activePolicy", { label: summary.label });
          body.append(
            el("div", {
              class: "gb-custom-summary",
              "data-elevated": String(Boolean(summary.elevated)),
              text: state.policyDirty ? `${summaryText}${tr("overlay.unsavedSuffix")}` : summaryText,
            })
          );
        }

        // 2. 摘要区开关：允许单独开启/关闭「自动跳过网页权限确认」（开启时弹出完整风险确认框）
        const skipToggle = el("button", {
          type: "button",
          class: "gb-toggle-pill",
          role: "switch",
          "aria-checked": String(state.skipWebConsent),
          "aria-label": tr("overlay.skipWebLabel"),
        });
        skipToggle.addEventListener("click", () => {
          if (state.skipWebConsent) {
            setSkipWebConsent(false);
            renderAll();
          } else {
            state.riskConfirm = { kind: "skip_web", checked: false };
            renderTop();
          }
        });

        if (!desktop) body.append(
          el("div", { class: "gb-switch-row", "data-on": String(state.skipWebConsent) }, [
            el("div", { class: "gb-switch-left" }, [
              el("span", { class: "gb-icon-badge", "data-tone": state.skipWebConsent ? "cobalt" : "neutral" }, [
                svgIcon("cloud", 13),
              ]),
              el("div", { class: "gb-switch-info" }, [
                el("div", { class: "gb-switch-title", text: tr("overlay.skipWebLabel") }),
              ]),
            ]),
            skipToggle,
          ])
        );

        if (state.policySaveState === "error") {
          const errRow = el(
            "div",
            { style: "display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;" },
            [el("span", { style: "font-size:12px;color:var(--danger);", text: state.policySaveMessage })]
          );
          if (state.policySaveCode === "revision_conflict") {
            const reloadBtn = el("button", { type: "button", class: "gb-btn-ghost", text: tr("overlay.reloadConfig") });
            reloadBtn.addEventListener("click", () => refreshAll(true, false));
            errRow.append(reloadBtn);
          }
          body.append(errRow);
        }

        // 3. 全部细粒度控制默认收起在「更多设置」
        const moreChev = svgIcon("chevRight", 12, "gb-chev");
        moreChev.setAttribute("data-open", String(state.moreSettingsOpen));
        const moreBtn = el(
          "button",
          {
            type: "button",
            class: "gb-more-toggle",
            "aria-expanded": String(state.moreSettingsOpen),
          },
          [
            moreChev,
            el("span", { text: state.moreSettingsOpen ? tr("overlay.hideMoreSettings") : tr("overlay.moreSettings") }),
          ]
        );
        moreBtn.addEventListener("click", () => {
          state.moreSettingsOpen = !state.moreSettingsOpen;
          state.confirmDesktopAuth = null;
          state.driveRootsConfirm = false;
          renderTop();
        });
        body.append(moreBtn);

        if (state.moreSettingsOpen) {
          const adv = el("div", { class: "gb-advanced-wrap" });

          if (dash.connections.length > 1) {
            const connSel = el("select", { class: "gb-select", "aria-label": tr("overlay.connIdentityAria") });
            for (const c of dash.connections) {
              const opt = el("option", { value: c.id, text: c.label || c.id });
              if (c.id === state.selectedConnectionId) opt.selected = true;
              connSel.append(opt);
            }
            connSel.addEventListener("change", () => {
              state.selectedConnectionId = connSel.value;
              state.preferredConnectionId = connSel.value;
              transport.setPreferredConnectionId?.(connSel.value);
              syncPolicySelection(true);
              renderAll();
            });
            adv.append(el("div", {}, [el("span", { class: "gb-select-wrap" }, [connSel])]));
          }

          const current = dash.connections.find(c => c.id === state.selectedConnectionId);
          if (current && transport.setConnectionName) {
            const form = connectionNameForm(current, tr, transport.setConnectionName, () => {
              state.nameDrafts.delete(current.id);
              return refreshAll(false);
            });
            const input = form.querySelector("input");
            input.setAttribute("data-field", "connection-name");
            input.value = state.nameDrafts.get(current.id) ?? "";
            input.addEventListener("input", () => state.nameDrafts.set(current.id, input.value));
            adv.append(el("div", { text: tr("connection.label") }), form);
          }

          if (typeof transport.setCustomPrompt === "function") {
            const prompts = dash.customPrompts && typeof dash.customPrompts === "object"
              ? dash.customPrompts
              : { global: "", projects: {} };
            const projectPrompts = prompts.projects && typeof prompts.projects === "object" ? prompts.projects : {};
            const targetProject =
              dash.projects.find((p) => p.id === state.selectedProjectId) ||
              dash.projects.find((p) => p.isDefault) ||
              null;
            const customWrap = el("div", { class: "gb-box gb-custom-prompt-box" });
            const makePromptEditor = ({ key, label, placeholder, savedValue, projectId }) => {
              const draftVal = state.customPromptDrafts.has(key)
                ? state.customPromptDrafts.get(key)
                : String(savedValue ?? "");
              const isSaving = state.customPromptSaving.has(key);
              const ta = el("textarea", {
                class: "gb-custom-prompt-input",
                rows: "3",
                maxlength: "4000",
                placeholder,
                "data-field": projectId ? "custom-prompt-project" : "custom-prompt-global",
              });
              ta.value = draftVal;
              ta.disabled = isSaving;
              ta.addEventListener("input", () => {
                state.customPromptDrafts.set(key, ta.value);
              });
              const saveBtn = el("button", {
                type: "button",
                class: "gb-btn-ghost gb-custom-prompt-save",
                text: tr("customPrompt.save"),
                disabled: isSaving,
              });
              saveBtn.addEventListener("click", async () => {
                if (state.customPromptSaving.has(key)) return;
                const val = ta.value;
                state.customPromptSaving.add(key);
                renderTop();
                try {
                  const res = await transport.setCustomPrompt(val, projectId);
                  if (res?.customPrompts && dash) {
                    dash.customPrompts = res.customPrompts;
                  }
                  state.customPromptDrafts.delete(key);
                  showToast?.(tr("customPrompt.saved"), "ok");
                  await refreshAll(false);
                } catch (err) {
                  showToast?.(tr("customPrompt.saveFailed", { error: err?.message || String(err) }), "err");
                } finally {
                  state.customPromptSaving.delete(key);
                  renderTop();
                }
              });
              return el("div", { class: "gb-custom-prompt-field" }, [
                el("div", { class: "gb-custom-prompt-head" }, [
                  el("span", { class: "gb-custom-prompt-label", text: label }),
                  saveBtn,
                ]),
                ta,
              ]);
            };
            const hasProjectOverride = Boolean(
              targetProject && typeof projectPrompts[targetProject.id] === "string" && projectPrompts[targetProject.id].trim()
            );
            if (targetProject) {
              customWrap.append(
                makePromptEditor({
                  key: `project:${targetProject.id}`,
                  label: tr("customPrompt.projectLabel", { name: targetProject.id }),
                  placeholder: tr("customPrompt.projectPlaceholder"),
                  savedValue: projectPrompts[targetProject.id] || "",
                  projectId: targetProject.id,
                })
              );
              if (hasProjectOverride) {
                customWrap.append(
                  el("div", { class: "gb-custom-prompt-hint", text: tr("customPrompt.overrideHint") })
                );
              }
            }
            customWrap.append(
              makePromptEditor({
                key: "global",
                label: tr("customPrompt.globalLabel"),
                placeholder: tr("customPrompt.globalPlaceholder"),
                savedValue: prompts.global || "",
                projectId: null,
              })
            );
            adv.append(customWrap);
          }

          const setField = (k, v) => {
            draft[k] = v;
            state.policyDirty = JSON.stringify(draft) !== state.policyBaseline;
            state.policySaveState = "idle";
            renderTop();
          };
          const setTask = (taskName, v) => {
            draft.tasks = { ...(draft.tasks ?? {}), [taskName]: v };
            state.policyDirty = JSON.stringify(draft) !== state.policyBaseline;
            state.policySaveState = "idle";
            renderTop();
          };
          const setPlugin = (permKey, v) => {
            draft.plugins = { ...(draft.plugins ?? {}), [permKey]: v };
            state.policyDirty = JSON.stringify(draft) !== state.policyBaseline;
            state.policySaveState = "idle";
            renderTop();
          };
          const makeRow = (name, sub, value, onPick, warn = false) =>
            el("div", { class: "gb-prow" }, [
              el("div", { class: "gb-prow-info" }, [
                el("div", { class: "gb-prow-name", text: name }),
                sub ? el("div", { class: warn ? "gb-prow-sub warn" : "gb-prow-sub", text: sub }) : null,
              ]),
              renderTri(value, saving, onPick),
            ]);

          const hasCommandCap = supportsCommandPolicy(dash, draft);
          const removeCmdPrefix = (prefix) => {
            draft.commandAllowPrefixes = sanitizeCommandPrefixes(
              (draft.commandAllowPrefixes ?? []).filter((p) => p !== prefix)
            );
            state.policyDirty = JSON.stringify(draft) !== state.policyBaseline;
            state.policySaveState = "idle";
            renderTop();
          };
          const leftRows = [
            el("h4", { class: "gb-box-title", text: tr("overlay.finePermTitle", { path: project.path }) }),
            makeRow(tr("overlay.permRead"), tr("overlay.permReadDesc"), draft.read, (v) => setField("read", v)),
            makeRow(tr("overlay.permWrite"), tr("overlay.permWriteDesc"), draft.write, (v) => setField("write", v)),
          ];
          if (hasCommandCap) {
            leftRows.push(
              makeRow(
                tr("overlay.permCmd"),
                tr("overlay.permCmdDesc"),
                draft.command ?? "deny",
                (v) => setField("command", v),
                draft.command === "allow"
              )
            );
            const prefixes = sanitizeCommandPrefixes(draft.commandAllowPrefixes);
            if (prefixes.length > 0 && draft.command === "ask") {
              leftRows.push(
                el("div", { class: "gb-prefix-bar", "aria-label": tr("overlay.allowedPrefixesAria") }, [
                  el("span", { class: "gb-prefix-label", text: tr("overlay.allowedPrefixesLabel") }),
                  ...prefixes.map((prefix) => {
                    const delBtn = el("button", {
                      type: "button",
                      class: "gb-prefix-del",
                      disabled: saving,
                      title: tr("overlay.revokePrefixTitle", { prefix }),
                      "aria-label": tr("overlay.revokePrefixTitle", { prefix }),
                      text: "×",
                    });
                    delBtn.addEventListener("click", () => removeCmdPrefix(prefix));
                    return el("span", { class: "gb-prefix-chip" }, [el("span", { text: prefix }), delBtn]);
                  }),
                ])
              );
            }
          }
          for (const t of project.tasks) {
            leftRows.push(makeRow(tr("overlay.taskRow", { name: t }), "", draft.tasks?.[t] ?? "deny", (v) => setTask(t, v)));
          }
          const leftBox = el("div", { class: "gb-box" }, leftRows);

          const rightBox = el("div", { class: "gb-box gb-box-danger" }, [
            el("h4", { class: "gb-box-title", text: tr("overlay.highRiskTitle") }),
            makeRow(tr("overlay.permDelete"), tr("overlay.permDeleteDesc"), draft.delete, (v) => setField("delete", v)),
            makeRow(tr("overlay.permPush"), tr("overlay.permPushDesc"), draft.push, (v) => setField("push", v)),
            makeRow(tr("overlay.permPower"), tr("overlay.permPowerDesc"), draft.power, (v) => setField("power", v), true),
          ]);

          adv.append(el("div", { class: "gb-perm-cols" }, [leftBox, rightBox]));

          // 仅当后端加载了可选插件（如 Godot 扩展包）时才动态渲染插件权限分组
          if (installedPlugins.length > 0) {
            const pluginBox = el("div", { class: "gb-box" }, [
              el("h4", { class: "gb-box-title", text: tr("overlay.pluginsTitle", { count: installedPlugins.length }) }),
              ...installedPlugins.map((pl) =>
                makeRow(
                  pl.name || pl.id,
                  pl.description || tr("overlay.pluginFallbackDesc", { key: pl.permissionKey }),
                  draft.plugins?.[pl.permissionKey] ?? "deny",
                  (v) => setPlugin(pl.permissionKey, v),
                  pl.risk === "high"
                )
              ),
            ]);
            adv.append(pluginBox);
          }

          const footActions = el("div", { class: "gb-apr-actions" });
          if (state.policyDirty && !saving) {
            const resetBtn = el("button", { type: "button", class: "gb-btn-ghost", text: tr("overlay.reset") });
            resetBtn.addEventListener("click", () => {
              state.policyDraft = JSON.parse(state.policyBaseline);
              state.policyDirty = false;
              renderTop();
            });
            footActions.append(resetBtn);
          }
          const saveBtn = el("button", {
            type: "button",
            class: "gb-btn-primary",
            disabled: notInstalled || saving || !state.policyDirty,
            text: notInstalled ? tr("overlay.backendNotConnected") : saving ? tr("overlay.saving") : tr("overlay.saveFineSettings"),
          });
          saveBtn.addEventListener("click", () => savePolicyObject(state.policyDraft));
          footActions.append(saveBtn);

          adv.append(
            el("div", { class: "gb-perm-foot" }, [
              el("span", {
                style: "font-size:11.5px;color:var(--ink-muted);",
                text: notInstalled
                  ? tr("overlay.previewNotEnforced")
                  : state.policyDirty
                    ? tr("overlay.unsavedChanges")
                    : tr("overlay.policyVersion", { rev: state.policyRevision }),
              }),
              footActions,
            ])
          );

          // Gemini 网页 @ 菜单挂载的目标连接名称（供「激活工具」按钮精准选中）
          const connInput = el("input", {
            type: "text",
            class: "gb-ws-input",
            value: state.connectorNameDraft,
            placeholder: tr("overlay.connNamePlaceholder", { name: defaultConnectorName }),
            "aria-label": tr("overlay.connNameAria"),
            "data-field": "connector-name",
          });
          connInput.addEventListener("input", () => {
            state.connectorNameDraft = connInput.value;
          });
          const saveConnectorName = () => {
            const next = normalizeConnectorName(connInput.value);
            setConnectorName(next);
            showToast(tr("overlay.connNameSaved", { name: effectiveConnectorName() }), "ok");
            renderAll();
          };
          connInput.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter") {
              ev.preventDefault();
              saveConnectorName();
            }
          });
          const connSaveBtn = el("button", {
            type: "button",
            class: "gb-btn-ghost",
            "data-action": "save-connector-name",
            text: tr("overlay.save"),
          });
          connSaveBtn.addEventListener("click", saveConnectorName);

          const connectorBox = el("div", { class: "gb-box", "data-section": "connector-name" }, [
            el("h4", { class: "gb-box-title", text: tr("overlay.connNameBoxTitle") }),
            el("div", { class: "gb-connector-inline-form" }, [connInput, connSaveBtn]),
            el("div", {
              style: "font-size:11.5px;color:var(--ink-muted);margin-top:6px;line-height:1.45;",
              text: tr("overlay.connNameBoxHint", { name: defaultConnectorName }),
            }),
          ]);
          adv.append(connectorBox);

          // 界面语言切换（与侧边栏、桌面托盘和后端共享偏好）
          const langSel = el("select", {
            class: "gb-select",
            "aria-label": tr("lang.toggleAria"),
            "data-field": "ui-language",
          });
          const curLangPref = getLangPref();
          for (const opt of LANG_OPTIONS) {
            const label = opt.labelKey ? tr(opt.labelKey) : opt.label;
            const o = el("option", { value: opt.code, text: label });
            if (opt.code === curLangPref) o.selected = true;
            langSel.append(o);
          }
          langSel.value = curLangPref;
          langSel.addEventListener("change", () => {
            const next = langSel.value;
            setLangPref(next);
            if (typeof transport.setLanguage === "function") {
              transport.setLanguage(next).catch(() => {});
            }
            const optObj = LANG_OPTIONS.find((x) => x.code === next);
            const label = !optObj || optObj.labelKey ? tr(optObj?.labelKey || "lang.auto") : optObj.label;
            showToast(tr("lang.saved", { current: label }), "ok");
            renderAll();
          });
          const langBox = el("div", { class: "gb-box", "data-section": "ui-language" }, [
            el("h4", { class: "gb-box-title", text: tr("overlay.langBoxTitle") }),
            langSel,
            el("div", {
              style: "font-size:11.5px;color:var(--ink-muted);margin-top:6px;line-height:1.45;",
              text: tr("overlay.langBoxHint"),
            }),
          ]);
          adv.append(langBox);

          if (typeof transport.notifyCompletion === "function") {
            const notifyToggle = el("button", {
              type: "button",
              class: "gb-toggle-pill",
              role: "switch",
              "data-action": "toggle-completion-notify",
              "aria-checked": String(state.completionNotificationsEnabled),
              "aria-label": tr("overlay.notifyBoxTitle"),
            });
            notifyToggle.addEventListener("click", async () => {
              const next = !state.completionNotificationsEnabled;
              notifyToggle.disabled = true;
              try {
                await transport.setCompletionNotifications(next);
                applyCompletionNotifications(next);
              } catch {
                if (!live.destroyed) showToast(tr("overlay.notifySaveFailed"), "error");
              } finally {
                notifyToggle.disabled = false;
              }
            });
            const testNotifyBtn = el("button", {
              type: "button",
              class: "gb-btn-ghost",
              "data-action": "test-completion-notify",
              text: tr("overlay.notifyTestBtn"),
            });
            testNotifyBtn.addEventListener("click", async () => {
              testNotifyBtn.disabled = true;
              try {
                const res = await transport.notifyCompletion({
                  title: tr("overlay.notifyDoneTitle"),
                  message: tr("overlay.notifyTestBody"),
                });
                if (res?.denied) {
                  showToast(tr("overlay.notifyTestDenied"), "error");
                } else if (res?.notified) {
                  showToast(tr("overlay.notifyTestOk"), "ok");
                } else {
                  showToast(tr("overlay.notifyTestFailed", { reason: res?.reason || "unknown" }), "error");
                }
              } catch (err) {
                showToast(tr("overlay.notifyTestFailed", { reason: err?.message || "unknown" }), "error");
              } finally {
                testNotifyBtn.disabled = false;
              }
            });
            const notifyBox = el("div", { class: "gb-box", "data-section": "completion-notify" }, [
              el("div", { class: "gb-switch-row", "data-on": String(state.completionNotificationsEnabled) }, [
                el("div", { class: "gb-switch-info" }, [
                  el("div", { class: "gb-switch-title", text: tr("overlay.notifyBoxTitle") }),
                  el("div", { class: "gb-switch-detail", text: tr("overlay.notifyBoxHint") }),
                ]),
                notifyToggle,
              ]),
              testNotifyBtn,
            ]);
            adv.append(notifyBox);
          }

          if (!desktop) {
            const replaceNativeToggle = el("button", {
              type: "button",
              class: "gb-toggle-pill",
              role: "switch",
              "data-action": "toggle-replace-native-steps",
              "aria-checked": String(state.replaceNativeSteps),
              "aria-label": tr("overlay.replaceNativeStepsTitle"),
            });
            replaceNativeToggle.addEventListener("click", () => {
              setReplaceNativeSteps(!state.replaceNativeSteps);
            });
            const replaceNativeBox = el("div", { class: "gb-box", "data-section": "replace-native-steps" }, [
              el("div", { class: "gb-switch-row", "data-on": String(state.replaceNativeSteps) }, [
                el("div", { class: "gb-switch-info" }, [
                  el("div", { class: "gb-switch-title", text: tr("overlay.replaceNativeStepsTitle") }),
                  el("div", { class: "gb-switch-detail", text: tr("overlay.replaceNativeStepsHint") }),
                ]),
                replaceNativeToggle,
              ]),
            ]);
            adv.append(replaceNativeBox);
          }

          if (!project.driveRootDisabled && typeof transport.setDriveRoots === "function" &&
              typeof dash.driveRootsAllowed === "boolean") {
            adv.append(renderDriveRootsControl(state, applyDriveRoots, renderTop, true));
          }

          body.append(adv);
        }
      }
      if (!transport.managed && (state.moreSettingsOpen || !dash.projects?.length || !svcReady)) {
        body.append(desktopLinkSettings(dash));
      }
      body.append(renderVersionFooterNode());
    } else if (isNotes) {
      const notes = Array.isArray(dash.ownerNotes) ? dash.ownerNotes : [];
      const connections = Array.isArray(dash.connections) ? dash.connections : [];
      const submitting = state.noteSubmitting;

      const wrap = el("div", { class: "gb-notes-wrap" });

      const curPath = currentChatPath();
      const curSess = currentChatSession(dash);
      const canScopeSession = Boolean(!isHomeUrlPath(curPath) && curSess);
      const effectiveScope = canScopeSession && state.noteScope !== "global" ? "session" : "global";

      const scopeSeg = canScopeSession
        ? (() => {
            const sessBtn = el("button", {
              type: "button",
              class: "gb-notes-seg-btn",
              "data-scope": "session",
              "aria-pressed": String(effectiveScope === "session"),
              disabled: submitting,
              text: tr("overlay.noteScopeSession"),
            });
            const globalBtn = el("button", {
              type: "button",
              class: "gb-notes-seg-btn",
              "data-scope": "global",
              "aria-pressed": String(effectiveScope === "global"),
              disabled: submitting,
              text: tr("overlay.noteScopeGlobal"),
            });
            sessBtn.addEventListener("click", () => {
              state.noteScope = "session";
              renderTop();
            });
            globalBtn.addEventListener("click", () => {
              state.noteScope = "global";
              renderTop();
            });
            return el("div", { class: "gb-notes-seg", role: "group", "aria-label": tr("overlay.noteScopeAria") }, [sessBtn, globalBtn]);
          })()
        : null;

      const visibleNotes = notes.filter((n) => {
        if (n.scope === "session" && n.sessionPath && !isHomeUrlPath(curPath)) {
          return n.sessionPath === curPath;
        }
        return true;
      });
      const queuedCount = visibleNotes.filter((n) => n.status === "queued").length;
      if (scopeSeg || queuedCount > 0) {
        wrap.append(
          el("div", { class: "gb-notes-bar" }, [
            scopeSeg,
            queuedCount > 0 ? el("span", { class: "gb-chip", "data-tone": "cobalt", text: tr("overlay.noteQueuedCount", { count: queuedCount }) }) : null,
          ])
        );
      }
      wrap.append(
        el("p", {
          class: "gb-notes-hint",
          "data-mode": "note",
          text: tr("overlay.noteNormalHint"),
        })
      );

      if (connections.length > 1 && effectiveScope !== "session") {
        const sel = el("select", {
          class: "gb-notes-select",
          "aria-label": tr("overlay.noteTargetConnAria"),
          disabled: submitting,
        });
        sel.append(el("option", { value: "*", text: tr("overlay.noteAllConns") }));
        for (const c of connections) {
          sel.append(el("option", { value: c.id, text: c.label || c.id }));
        }
        sel.value = connections.some((c) => c.id === state.noteCid) ? state.noteCid : "*";
        sel.addEventListener("change", () => {
          state.noteCid = sel.value || "*";
        });
        wrap.append(sel);
      }

      const sendBtn = el("button", {
        type: "button",
        class: "gb-btn-primary",
        "data-action": "gb-note-send",
        disabled: submitting || !state.noteDraft.trim(),
        text: submitting ? tr("overlay.noteSending") : tr("overlay.noteSendNote"),
      });
      const textarea = el("textarea", {
        class: "gb-notes-textarea",
        rows: "2",
        "data-gb-note-input": "1",
        disabled: submitting,
        placeholder: tr("overlay.noteNormalPlaceholder"),
        "aria-label": tr("overlay.noteInputAria"),
      });
      textarea.value = state.noteDraft;
      textarea.addEventListener("input", () => {
        state.noteDraft = textarea.value;
        sendBtn.disabled = submitting || !textarea.value.trim();
      });
      textarea.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) {
          ev.preventDefault();
          if (!submitting && textarea.value.trim()) submitEnqueueNote();
        }
      });
      sendBtn.addEventListener("click", () => submitEnqueueNote());

      wrap.append(
        el("div", { class: "gb-notes-composer" }, [
          textarea,
          el("div", { class: "gb-notes-actions" }, [sendBtn]),
        ])
      );

      if (visibleNotes.length === 0) {
        wrap.append(el("div", { class: "gb-empty", text: tr("overlay.noteEmpty") }));
      } else {
        const list = el("div", { class: "gb-notes-list", "aria-label": tr("overlay.noteListAria") });
        const connMap = new Map(connections.map((c) => [c.id, c.label || c.id]));
        for (const note of visibleNotes.slice(0, 10)) {
          const stRaw = OWNER_NOTE_STATUS_META[note.status];
          const stMeta = stRaw ? { label: tr(stRaw.labelKey), tone: stRaw.tone } : { label: note.status, tone: "neutral" };
          const isSteer = note.mode === "steer";
          const sender = String(note.from ?? "").trim();
          const isAgentSender = Boolean(sender && sender.toLowerCase() !== "owner");
          const cancelling = state.cancellingNoteIds.has(note.id);
          const tagChildren = [
            el("span", {
              class: "gb-chip",
              "data-tone": isSteer ? "danger" : "neutral",
              text: isSteer ? tr("overlay.noteTagSteer") : tr("overlay.noteTagNote"),
            }),
            el("span", { class: "gb-chip", "data-tone": stMeta.tone, text: stMeta.label }),
          ];
          if (note.scope === "global") {
            tagChildren.push(el("span", { class: "gb-chip", "data-tone": "neutral", text: tr("overlay.noteTagBroadcast") }));
          } else if (note.scope === "session") {
            tagChildren.push(el("span", { class: "gb-chip", "data-tone": "neutral", text: tr("overlay.noteScopeSession") }));
          }
          if (isAgentSender) {
            tagChildren.push(
              el("span", {
                class: "gb-chip",
                "data-tone": "cobalt",
                "data-sender": sender,
                text: tr("overlay.noteFrom", { sender }),
              })
            );
          }
          const row = el(
            "div",
            {
              class: "gb-note-row",
              "data-note-id": note.id,
              "data-status": note.status,
              "data-mode": note.mode,
              "data-from": sender || "owner",
            },
            [
              el("div", { class: "gb-note-head" }, [
                el("div", { class: "gb-note-tags" }, tagChildren),
                el("span", { class: "gb-note-time", text: formatTime(note.createdAt) }),
              ]),
              el("p", { class: "gb-note-text", text: note.text }),
            ]
          );

          const metaParts = [];
          if (note.deliveredTool) metaParts.push(tr("overlay.noteDelivered", { tool: formatAction(note.deliveredTool) }));
          if (note.cid && note.cid !== "*") metaParts.push(tr("overlay.noteConn", { conn: connMap.get(note.cid) || note.cid }));
          const canCancelNote =
            note.status === "queued" ||
            note.status === "unassigned" ||
            (note.scope === "global" && note.status === "delivered");
          if (metaParts.length > 0 || canCancelNote) {
            const foot = el("div", { class: "gb-note-foot" }, [
              el("span", { class: "gb-note-meta", text: metaParts.join(" · ") }),
            ]);
            if (canCancelNote && typeof transport.cancelNote === "function") {
              const cancelBtn = el("button", {
                type: "button",
                class: "gb-btn-ghost",
                "data-action": "gb-note-cancel",
                "data-note-id": note.id,
                disabled: cancelling,
                text: cancelling ? tr("overlay.noteCancelling") : tr("overlay.noteCancel"),
              });
              cancelBtn.addEventListener("click", () => submitCancelNote(note.id));
              foot.append(cancelBtn);
            }
            row.append(foot);
          }
          list.append(row);
        }
        wrap.append(list);
      }
      body.append(wrap);
    } else {
      if (state.activities.length === 0) {
        body.append(el("div", { class: "gb-empty", text: tr("overlay.recordsEmpty") }));
      } else {
        for (const a of state.activities) {
          const rawMeta = STATUS_META[a.status];
          const meta = rawMeta ? { label: tr(rawMeta.labelKey), tone: rawMeta.tone } : { label: a.status, tone: "neutral" };
          const row = el("div", { class: "gb-list-row" }, [
            el("div", { class: "gb-list-head" }, [
              el("strong", { text: formatAction(a.action, a.actionLabel) }),
              el("span", { class: "gb-chip", "data-tone": meta.tone, text: meta.label }),
            ]),
            el("div", {
              style: "font-size:11.5px;color:var(--ink-muted);margin-bottom:3px;",
              text: `${a.projectId || ""} · ${formatTime(a.createdAt)}`.replace(/^ · /, ""),
            }),
            el("div", { style: "font-size:12.5px;color:var(--ink-sec);", text: a.summary || "" }),
          ]);
          if (a.log) {
            const det = el("details", { class: "gb-log-details", open: state.expandedLogIds.has(a.id) }, [
              el("summary", { text: tr("overlay.recordsViewLog") }),
              el("pre", { class: "gb-log-pre", text: a.log }),
            ]);
            det.addEventListener("toggle", () => {
              if (det.open) state.expandedLogIds.add(a.id);
              else state.expandedLogIds.delete(a.id);
            });
            row.append(det);
          }
          body.append(row);
        }
        if (state.activityNextCursor) {
          const moreBtn = el("button", {
            type: "button",
            class: "gb-btn-ghost",
            disabled: state.loadingMoreActivity,
            text: state.loadingMoreActivity ? tr("overlay.recordsLoadingMore") : tr("overlay.recordsLoadMore"),
          });
          moreBtn.addEventListener("click", async () => {
            state.loadingMoreActivity = true;
            renderTop();
            try {
              const res = await transport.listActivity(state.activityNextCursor);
              const seen = new Set(state.activities.map((x) => x.id));
              for (const x of res.items ?? []) {
                if (!seen.has(x.id)) state.activities.push(x);
              }
              state.activityNextCursor = res.nextCursor ?? null;
            } catch (err) {
              showToast(err?.message || tr("overlay.recordsLoadFailed"), "error");
            } finally {
              state.loadingMoreActivity = false;
              renderTop();
            }
          });
          body.append(el("div", { style: "text-align:center;margin-top:4px;" }, [moreBtn]));
        }
      }
    }

    drawer.append(body);
    return drawer;
  }

  return { renderDrawer };
}
