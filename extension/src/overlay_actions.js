import { t as tr } from "./i18n.js";
import { buildPresetPolicy } from "./renderers.js";
import { SESSION_MODE_OPTIONS } from "./overlay_metadata.js";
import { supportsCommandPolicy, normalizePolicy } from "./overlay_helpers.js";
import { isHomeUrlPath, isAgentUrlPath } from "./overlay_page.js";

export function createActions({
  transport, desktop, state, showToast, setSkipWebConsent, renderTop, renderAll,
  ensureRunningPoll, refreshAll, live,
}) {
  function syncPolicySelection(forceReset = false) {
    const dash = state.dashboard;
    if (!dash) return;
    if (dash.connections.length === 0) {
      state.selectedConnectionId = dash.enforcement === "active" ? "" : "preview";
    } else if (!dash.connections.some((c) => c.id === state.selectedConnectionId)) {
      state.selectedConnectionId = dash.connections.find((c) => c.id === state.preferredConnectionId)?.id
        ?? dash.connections[0].id;
    }
    if (dash.projects.length === 0) {
      state.selectedProjectId = "";
      state.lastSyncedSessionKey = "";
      state.lastSyncedSessionProject = null;
      state.policyDraft = null;
      state.policyBaseline = null;
      state.policyRevision = 0;
      state.policyDirty = false;
      return;
    }
    const curPath = currentChatPath();
    const curSess = currentChatSession(dash);
    const sessionKey = `${state.selectedConnectionId}\0${curPath}`;
    const serverSessionProject =
      curSess?.project && dash.projects.some((p) => p.id === curSess.project)
        ? curSess.project
        : null;
    const sessionChanged = sessionKey !== state.lastSyncedSessionKey;
    const serverBindingChanged = Boolean(curSess) && serverSessionProject !== state.lastSyncedSessionProject;
    const pending = state.pendingSessionProject;
    if (pending && (pending.path !== curPath || pending.cid !== state.selectedConnectionId)) {
      const keepPendingFromHome =
        pending.cid === state.selectedConnectionId &&
        isHomeUrlPath(pending.path) &&
        !isHomeUrlPath(curPath) &&
        Boolean(live.pendingHomeTicket) &&
        live.pendingHomeTicket.cid === state.selectedConnectionId;
      state.pendingSessionProject = keepPendingFromHome ? { ...pending, path: curPath } : null;
    }
    if (sessionChanged || serverBindingChanged) {
      state.lastSyncedSessionKey = sessionKey;
      state.lastSyncedSessionProject = serverSessionProject;
      if (state.pendingSessionProject?.project === serverSessionProject) {
        state.pendingSessionProject = null;
      }
      const validPendingProj =
        state.pendingSessionProject?.project &&
        dash.projects.some((p) => p.id === state.pendingSessionProject.project)
          ? state.pendingSessionProject.project
          : null;
      state.selectedProjectId =
        validPendingProj ||
        serverSessionProject ||
        (dash.projects.find((p) => p.isDefault) ?? dash.projects[0]).id;
      forceReset = true;
    }
    if (!dash.projects.some((p) => p.id === state.selectedProjectId)) {
      const def = dash.projects.find((p) => p.isDefault) ?? dash.projects[0];
      state.selectedProjectId = def.id;
    }
    const project = dash.projects.find((p) => p.id === state.selectedProjectId);
    const installedPlugins = Array.isArray(dash.plugins) ? dash.plugins : [];
    const matched = dash.policies.find(
      (entry) =>
        entry.projectId === state.selectedProjectId &&
        entry.policy?.connectionId === state.selectedConnectionId
    );
    const withCommand = supportsCommandPolicy(dash, matched?.policy);
    const serverPolicy = normalizePolicy(
      matched?.policy,
      state.selectedConnectionId,
      project,
      installedPlugins,
      withCommand
    );
    const serverRevision = matched?.revision ?? 0;
    if (forceReset || !state.policyDirty || !state.policyDraft) {
      state.policyBaseline = JSON.stringify(serverPolicy);
      state.policyDraft = JSON.parse(state.policyBaseline);
      state.policyRevision = serverRevision;
      state.policyDirty = false;
      if (state.policySaveState === "error") {
        state.policySaveState = "idle";
        state.policySaveMessage = "";
        state.policySaveCode = null;
      }
    }
  }

  function activeApprovals() {
    return state.approvals.filter((a) => a.status === "pending" || (!transport.reviewOnly && a.status === "running"));
  }

  async function submitDecision(item, decision) {
    if (!item || state.decidingIds.has(item.id)) return;
    state.allowMenuItemId = null;
    state.decidingIds.add(item.id);
    renderTop();
    try {
      const updated = await transport.decideApproval(item.id, decision);
      if (live.destroyed) return;
      if (!transport.reviewOnly) state.lastDecisionId = item.id;
      const idx = state.approvals.findIndex((x) => x.id === item.id);
      // Keep the selected request until the authoritative queue refresh completes.
      if (!transport.reviewOnly && idx >= 0 && updated) state.approvals[idx] = updated;

      await refreshAll(decision === "allow_all" || decision === "allow_similar", true);
      ensureRunningPoll();
    } catch (error) {
      if (error?.code === "already_decided" || error?.code === "revision_conflict") {
        showToast(error?.message || tr("overlay.errStateUpdated"), "error");
        await refreshAll(false, true);
      } else {
        showToast(error?.message || tr("overlay.errOpFailed"), "error");
      }
    } finally {
      state.decidingIds.delete(item.id);
      renderAll();
    }
  }

  async function submitStopCall(callId) {
    if (!callId || state.stoppingCallIds.has(callId) || typeof transport.stopCall !== "function") return;
    state.stoppingCallIds.add(callId);
    renderAll();
    try {
      await transport.stopCall(callId);
      showToast(tr("overlay.toastCmdStopped"));
      await refreshAll(false, true);
    } catch (error) {
      if (error?.code === "not_found" || error?.code === "already_finished") {
        await refreshAll(false, true);
      } else {
        showToast(error?.message || tr("overlay.errStopCmdFailed"), "error");
      }
    } finally {
      state.stoppingCallIds.delete(callId);
      renderAll();
    }
  }

  async function submitEnqueueNote(overrideText = null) {
    const isQuick = typeof overrideText === "string";
    const text = (isQuick ? overrideText : state.noteDraft ?? "").trim();
    if (!text || state.noteSubmitting || typeof transport.enqueueNote !== "function") return false;
    state.noteSubmitting = true;
    renderTop();
    try {
      const curPath = currentChatPath();
      const curSess = currentChatSession(state.dashboard);
      const useSessionScope = Boolean(!isHomeUrlPath(curPath) && curSess && state.noteScope !== "global");
      const targetCid = useSessionScope
        ? curSess.cid || state.selectedConnectionId || state.dashboard?.connections?.[0]?.id || "*"
        : state.noteCid || "*";
      const opts = useSessionScope ? { sessionPath: curPath, scope: "session" } : { scope: "global" };
      await transport.enqueueNote(text, "note", targetCid, opts);
      if (!isQuick) state.noteDraft = "";
      showToast(
        useSessionScope
          ? tr("overlay.toastNoteSessionQueued")
          : tr("overlay.toastNoteGlobalQueued"),
        "ok"
      );
      await refreshAll(false, true);
      return true;
    } catch (error) {
      showToast(error?.message || tr("overlay.errSendNoteFailed"), "error");
      return false;
    } finally {
      state.noteSubmitting = false;
      renderAll();
    }
  }

  async function submitCancelNote(noteId) {
    if (!noteId || state.cancellingNoteIds.has(noteId) || typeof transport.cancelNote !== "function") return;
    state.cancellingNoteIds.add(noteId);
    renderTop();
    try {
      const res = await transport.cancelNote(noteId);
      showToast(res?.note ? tr("overlay.toastNoteCancelled") : tr("overlay.toastNoteAlreadyDone"));
      await refreshAll(false, true);
    } catch (error) {
      showToast(error?.message || tr("overlay.errCancelNoteFailed"), "error");
    } finally {
      state.cancellingNoteIds.delete(noteId);
      renderAll();
    }
  }

  function currentChatPath(dash = state.dashboard) {
    return desktop ? dash?.desktopChatPath || "/" : location.pathname || "/";
  }

  function currentChatSession(dash = state.dashboard) {
    const cid = state.selectedConnectionId || dash?.connections?.[0]?.id || "";
    const curPath = currentChatPath();
    if (!cid || isHomeUrlPath(curPath)) return null;
    const list = Array.isArray(dash?.chatSessions) ? dash.chatSessions : [];
    const session = list.find((s) => s.cid === cid && s.path === curPath);
    if (session) return session;
    const pendingHome = live.pendingHomeTicket;
    if (
      !desktop &&
      pendingHome &&
      pendingHome.cid === cid &&
      (!pendingHome.path || pendingHome.path === curPath) &&
      pendingHome.project &&
      dash?.projects?.some((p) => p.id === pendingHome.project)
    ) {
      return { cid, path: curPath, project: pendingHome.project, pendingClaim: true };
    }
    // 不同连接的私人助理都使用同一个路由，不能只凭路径套用另一连接的项目或模式。
    if (desktop || isAgentUrlPath(curPath)) return null;
    return list.find((s) => s.path === curPath) || null;
  }

  async function submitSessionMode(mode) {
    const dash = state.dashboard;
    const cid = state.selectedConnectionId || dash?.connections?.[0]?.id || "";
    const curPath = currentChatPath();
    if (!cid || isHomeUrlPath(curPath) || state.sessionModeSaving || typeof transport.setSessionMode !== "function") {
      return;
    }
    const curSess = currentChatSession(dash);
    const sessCid = curSess?.cid || cid;
    state.sessionModeSaving = true;
    renderTop();
    try {
      await transport.setSessionMode(sessCid, curPath, mode);
      const modeOpt = SESSION_MODE_OPTIONS.find((o) => o.value === mode);
      const label = modeOpt ? tr(modeOpt.labelKey) : mode;
      showToast(tr("overlay.toastSessionModeSet", { label }), "ok");
      await refreshAll(false, true);
    } catch (error) {
      showToast(error?.message || tr("overlay.errSessionModeFailed"), "error");
    } finally {
      state.sessionModeSaving = false;
      renderAll();
    }
  }

  function canBindSessionProject() {
    return Boolean((!desktop || currentChatSession()) && state.selectedConnectionId && state.dashboard?.capabilities?.sessionProjects &&
      typeof transport.setSessionProject === "function");
  }

  function rememberSessionProject(updated) {
    state.sessionProjectWriteVersion++;
    if (!updated || !state.dashboard || typeof updated.path !== "string" || updated.path.startsWith("draft:")) return;
    const sessions = state.dashboard.chatSessions ?? [];
    state.dashboard.chatSessions = [
      ...sessions.filter((s) => s.cid !== updated.cid || s.path !== updated.path), updated,
    ];
  }

  async function submitSessionProject(projectId) {
    if (state.sessionProjectSaving) return;
    const dash = state.dashboard;
    const cid = state.selectedConnectionId;
    const curPath = currentChatPath();
    const targetProject = projectId || null;
    const fallbackDefaultId = () =>
      (dash?.projects?.find((p) => p.isDefault) ?? dash?.projects?.[0])?.id || "";
    const home = isHomeUrlPath(curPath);
    const draftPath = home && live.pendingHomeTicket?.cid === cid ? live.homeDraftKey : null;
    const curSess = currentChatSession(dash);
    const canBind = canBindSessionProject();
    if (!canBind || (!curSess && !draftPath)) {
      if (canBind) {
        state.pendingSessionProject = targetProject
          ? { cid, path: curPath, project: targetProject }
          : null;
      }
      const nextProj = targetProject || fallbackDefaultId();
      if (nextProj) state.selectedProjectId = nextProj;
      syncPolicySelection(true);
      renderAll();
      return;
    }
    if (curSess && (curSess.project || null) === targetProject) {
      state.pendingSessionProject = null;
      const nextProj = targetProject || fallbackDefaultId();
      if (nextProj) state.selectedProjectId = nextProj;
      syncPolicySelection(true);
      renderAll();
      return;
    }
    const sessCid = curSess?.cid || cid;
    state.sessionProjectSaving = true;
    renderAll();
    try {
      const updated = await transport.setSessionProject(sessCid, draftPath || curPath, targetProject);
      rememberSessionProject(updated);
      if (!live.destroyed && currentChatPath() === curPath && state.selectedConnectionId === cid) {
        if (draftPath) {
          state.pendingSessionProject = targetProject
            ? { cid, path: curPath, project: targetProject }
            : null;
          if (live.pendingHomeTicket?.cid === cid) {
            live.pendingHomeTicket.project = targetProject;
          }
        } else {
          state.pendingSessionProject = null;
          if (!updated && curSess) {
            curSess.project = targetProject;
          }
        }
        const nextProj = targetProject || fallbackDefaultId();
        if (nextProj) state.selectedProjectId = nextProj;
        syncPolicySelection(true);
        showToast(
          targetProject
            ? tr("overlay.toastSessionProjectSet", { name: targetProject })
            : tr("overlay.toastSessionProjectUnbound"),
          "ok"
        );
      }
    } catch (error) {
      if (!live.destroyed) showToast(error?.message || tr("overlay.errSessionProjectFailed"), "error");
    } finally {
      state.sessionProjectSaving = false;
      if (!live.destroyed) {
        renderAll();
        refreshAll(false, true);
      }
    }
  }

  async function savePolicyObject(policyObj, successLabel) {
    if (!policyObj || !state.selectedProjectId) return false;
    state.policySaveState = "saving";
    state.policySaveMessage = "";
    state.policySaveCode = null;
    renderAll();
    try {
      const saved = await transport.saveProjectPolicy(
        state.selectedProjectId,
        policyObj,
        state.policyRevision
      );
      state.policyRevision = saved?.revision ?? state.policyRevision + 1;
      state.policyBaseline = JSON.stringify(saved?.policy ?? policyObj);
      state.policyDraft = JSON.parse(state.policyBaseline);
      state.policyDirty = false;
      state.policySaveState = "saved";
      await refreshAll(true, true);
      state.policySaveState = "saved";
      return true;
    } catch (error) {
      state.policySaveState = "error";
      state.policySaveCode = error?.code ?? null;
      state.policySaveMessage =
        error?.code === "revision_conflict"
          ? tr("overlay.errPolicyConflict")
          : tr("overlay.errSaveFailed", { msg: error?.message || tr("overlay.errUnknown") });
      showToast(state.policySaveMessage, "error");
      return false;
    } finally {
      renderAll();
    }
  }

  async function applyApproveMode() {
    const dash = state.dashboard;
    if (!dash || !state.selectedProjectId) return;
    const project = dash.projects.find((p) => p.id === state.selectedProjectId);
    const installedPlugins = Array.isArray(dash.plugins) ? dash.plugins : [];
    const withCommand = supportsCommandPolicy(dash, state.policyDraft);
    const nextPolicy = buildPresetPolicy("approve", state.selectedConnectionId, project, installedPlugins, withCommand);
    state.policyDraft = nextPolicy;
    state.policyDirty = JSON.stringify(nextPolicy) !== state.policyBaseline;
    if (dash.enforcement !== "active") {
      renderAll();
      return;
    }
    const ok = await savePolicyObject(nextPolicy, tr("overlay.toastSwitchedApprove"));
    if (ok) {
      renderAll();
    }
  }

  async function executeRiskConfirm() {
    const req = state.riskConfirm;
    if (!req || !req.checked) return;
    state.riskConfirm = null;

    if (req.kind === "skip_web") {
      setSkipWebConsent(true);
      renderAll();
      return;
    }

    if (req.kind === "auto_all") {
      const dash = state.dashboard;
      if (!dash || !state.selectedProjectId) return;
      const project = dash.projects.find((p) => p.id === state.selectedProjectId);
      const installedPlugins = Array.isArray(dash.plugins) ? dash.plugins : [];
      const withCommand = supportsCommandPolicy(dash, state.policyDraft);
      const nextPolicy = buildPresetPolicy("auto", state.selectedConnectionId, project, installedPlugins, withCommand);
      state.policyDraft = nextPolicy;
      state.policyDirty = JSON.stringify(nextPolicy) !== state.policyBaseline;
      if (dash.enforcement !== "active") {
        renderAll();
        return;
      }
      const ok = await savePolicyObject(nextPolicy);
      if (ok) {
        renderAll();
      }
    }
  }

  return {
    syncPolicySelection, activeApprovals, submitDecision, submitStopCall, submitEnqueueNote,
    submitCancelNote, currentChatPath, currentChatSession, submitSessionMode,
    canBindSessionProject, rememberSessionProject, submitSessionProject, savePolicyObject,
    applyApproveMode, executeRiskConfirm,
  };
}
