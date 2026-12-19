import { getLang, t as tr } from "./i18n.js";
import { buildPresetPolicy } from "./renderers.js";
import { supportsCommandPolicy } from "./overlay_helpers.js";

export function createWorkspace({ transport, state, showToast, renderTop, renderAll, refreshAll, live }) {
  function canAddWorkspace(dash = state.dashboard) {
    return Boolean(dash?.capabilities?.workspaceAdd) && typeof transport.addWorkspace === "function";
  }

  function canPickWorkspaceDirectory(dash = state.dashboard) {
    return Boolean(dash?.capabilities?.workspacePick) && typeof transport.pickWorkspaceDirectory === "function";
  }

  function canRemoveWorkspace(dash = state.dashboard) {
    return Boolean(dash?.capabilities?.workspaceRemove) && typeof transport.removeWorkspace === "function";
  }

  function openWorkspaceAddForm() {
    const dash = state.dashboard;
    if (!canAddWorkspace(dash)) return;
    state.drawerTab = "settings";
    state.projectMenuOpen = false;
    state.riskConfirm = null;
    state.removingProjectConfirmId = null;
    state.driveRootsConfirm = false;
    state.workspaceAddForm = {
      path: "",
      name: "",
      makeDefault: (dash?.projects?.length ?? 0) === 0,
      submitting: false,
      picking: false,
      drivePrompt: false,
      error: "",
    };
    renderAll();
  }

  async function pickWorkspaceDirectory() {
    const form = state.workspaceAddForm;
    if (!form || form.submitting || form.picking) return;
    if (!canPickWorkspaceDirectory(state.dashboard)) return;
    form.picking = true;
    form.error = "";
    renderTop();
    try {
      const result = await transport.pickWorkspaceDirectory(String(form.path ?? "").trim());
      if (live.destroyed || !state.workspaceAddForm) return;
      state.workspaceAddForm.picking = false;
      const picked = typeof result?.path === "string" ? result.path.trim() : "";
      if (!result?.cancelled && picked) {
        state.workspaceAddForm.drivePrompt = false;
        state.workspaceAddForm.path = picked;
        state.workspaceAddForm.error = "";
      }
      renderTop();
    } catch (err) {
      if (live.destroyed) return;
      if (state.workspaceAddForm) {
        state.workspaceAddForm.picking = false;
        state.workspaceAddForm.error = err?.message || tr("overlay.wsPickFailed");
        renderTop();
      }
    }
  }

  async function submitWorkspaceAdd() {
    const form = state.workspaceAddForm;
    if (!form || form.submitting || form.picking) return;
    if (typeof transport.addWorkspace !== "function") {
      form.error = tr("overlay.wsAddUnsupported");
      renderTop();
      return;
    }
    const rawPath = String(form.path ?? "").trim();
    const rawName = String(form.name ?? "").trim();
    const makeDefault = Boolean(form.makeDefault);
    if (!rawPath) {
      form.error = tr("overlay.wsPathRequired");
      renderTop();
      return;
    }
    form.submitting = true;
    form.error = "";
    renderTop();
    try {
      const pairedIds = new Set(state.dashboard.connections.map(c => c.id));
      const previousIds = new Set(state.dashboard.projects.map(p => p.id));
      const added = await transport.addWorkspace(rawPath, rawName, makeDefault);
      if (live.destroyed) return;
      const nextId = typeof added?.id === "string" && added.id ? added.id : "";
      if (nextId) state.selectedProjectId = nextId;
      state.workspaceAddForm = null;
      state.projectMenuOpen = false;
      state.riskConfirm = null;
      await refreshAll(true, false);
      if (live.destroyed) return;
      const dash = state.dashboard;
      const project = dash?.projects?.find(p => p.id === nextId);
      if (project && !previousIds.has(nextId) && dash.enforcement === "active" &&
          !project.driveRoot && !project.driveRootDisabled) {
        const saved = new Set(dash.policies.filter(row => row.projectId === nextId).map(row => row.policy.connectionId));
        const targets = dash.connections.filter(c => pairedIds.has(c.id) && !saved.has(c.id));
        const failures = [];
        for (const { id, label } of targets) {
          const policy = buildPresetPolicy("approve", id, project, dash.plugins, supportsCommandPolicy(dash));
          try {
            // Revision zero protects a policy saved concurrently by another tab.
            await transport.saveProjectPolicy(nextId, policy, 0);
          } catch (error) {
            failures.push((label || id.slice(-8)) + ": " + error.message);
          }
        }
        if (targets.length) await refreshAll(true, false);
        if (failures.length) {
          showToast((getLang() === "en" ? "Workspace added. Check permissions: " : "工作区已添加，请检查权限：") + failures.join(" / "), "error");
          return;
        }
      }
      if (project) {
        state.selectedProjectId = nextId;
        live.syncPolicySelection(true);
        renderAll();
      }
      showToast(
        added?.isDefault
          ? tr("overlay.wsReadyDefault", { name: nextId || rawPath })
          : tr("overlay.wsAddedSelected", { name: nextId || rawPath })
      );
    } catch (err) {
      if (live.destroyed) return;
      if (state.workspaceAddForm) {
        state.workspaceAddForm.submitting = false;
        if (err?.code === "drive_root_disabled" && state.dashboard?.driveRootsLocked) {
          state.workspaceAddForm.error = tr("overlay.driveRootsLocked");
        } else if (err?.code === "drive_root_disabled" && typeof transport.setDriveRoots === "function") {
          // 路径是盘符根且整盘访问未放行：提示是否放行
          state.workspaceAddForm.drivePrompt = true;
          state.workspaceAddForm.error = "";
        } else {
          state.workspaceAddForm.error = err?.message || tr("overlay.wsAddFailed");
        }
        renderTop();
      }
    }
  }

  async function applyDriveRoots(next, form = null) {
    if (state.driveRootsSaving || state.dashboard?.driveRootsLocked ||
        (form && (form !== state.workspaceAddForm || form.submitting || form.picking))) return;
    state.driveRootsSaving = true;
    if (form) {
      form.submitting = true;
      form.drivePrompt = false;
      form.error = "";
    }
    renderTop();
    try {
      const result = await transport.setDriveRoots(next);
      if (live.destroyed) return;
      state.driveRootsConfirm = false;
      await refreshAll(false, false);
      if (live.destroyed) return;
      if (result?.driveRootsAllowed !== next || state.dashboard?.driveRootsAllowed !== next) {
        throw new Error(tr(result?.driveRootsLocked || state.dashboard?.driveRootsLocked
          ? "overlay.driveRootsLocked" : "overlay.driveRootsToggleFailed"));
      }
      if (form) {
        if (form !== state.workspaceAddForm) return;
        form.submitting = false;
        await submitWorkspaceAdd();
      } else {
        showToast(tr(next ? "overlay.driveRootsEnabledToast" : "overlay.driveRootsDisabledToast"), "ok");
      }
    } catch (err) {
      if (live.destroyed) return;
      const message = err?.message || tr("overlay.driveRootsToggleFailed");
      if (form) {
        form.submitting = false;
        form.error = message;
      } else {
        showToast(message, "error");
      }
    } finally {
      state.driveRootsSaving = false;
      if (!live.destroyed) renderTop();
    }
  }

  async function confirmRemoveWorkspace(projectId) {
    const targetId = String(projectId ?? "").trim();
    if (!targetId || state.removingProjectId || !canRemoveWorkspace(state.dashboard)) return;
    state.removingProjectId = targetId;
    renderTop();
    try {
      const res = await transport.removeWorkspace(targetId);
      if (live.destroyed) return;
      state.removingProjectConfirmId = null;
      state.removingProjectId = null;
      state.projectMenuOpen = false;
      state.riskConfirm = null;
      if (state.selectedProjectId === targetId) {
        const nextDefault = typeof res?.defaultProjectId === "string" && res.defaultProjectId ? res.defaultProjectId : "";
        state.selectedProjectId = nextDefault;
      }
      await refreshAll(true, false);
      if (live.destroyed) return;
      const remaining = state.dashboard?.projects ?? [];
      if (!remaining.some((p) => p.id === state.selectedProjectId)) {
        state.selectedProjectId = remaining.find((p) => p.isDefault)?.id || remaining[0]?.id || "";
      }
      live.syncPolicySelection(true);
      renderAll();
      showToast(tr("overlay.wsRemoved", { id: targetId }));
    } catch (err) {
      if (live.destroyed) return;
      state.removingProjectId = null;
      renderTop();
      showToast(err?.message || tr("overlay.wsRemoveFailed"), "error");
    }
  }

  return {
    canAddWorkspace, canPickWorkspaceDirectory, canRemoveWorkspace, openWorkspaceAddForm,
    pickWorkspaceDirectory, submitWorkspaceAdd, applyDriveRoots, confirmRemoveWorkspace,
  };
}
