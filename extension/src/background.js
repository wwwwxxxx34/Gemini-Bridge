// 跨浏览器 MV3 后台代理（Firefox background.scripts 与 Chrome/Edge service_worker 通用）
// 安全边界：严格校验消息来自本扩展在 https://gemini.google.com 顶层帧内的内容脚本，仅白名单转发 v1 控制面操作。

import {
  addWorkspace,
  cancelNote,
  chatTicket,
  pickWorkspaceDirectory,
  removeWorkspace,
  resolveFileCard,
  revealFileCard,
  revealPath,
  decideApproval,
  enqueueNote,
  getDashboard,
  listActivity,
  listApprovals,
  saveProjectPolicy,
  sendDesktopNotification,
  setDriveRoots,
  setConnectionName,
  setDesktopSecretUrl,
  setLanguage,
  setCustomPrompt,
  setSessionMode,
  setSessionProject,
  stopCall,
} from "./api.js";

const ext = globalThis.browser ?? globalThis.chrome;
const CHANNEL = "gemini-bridge-v1";
const ALLOWED_ORIGIN = "https://gemini.google.com";

// The MV3 worker can stop while a notification is still in the system tray.
// Store only its target, never the chat title or message.
const notificationFallback = new Map();

async function rememberNotification(id, tab) {
  if (typeof tab?.id !== "number") return;
  const target = { tabId: tab.id, windowId: tab.windowId };
  try {
    await ext.storage.session.set({ [id]: target });
  } catch {
    notificationFallback.set(id, target);
    if (notificationFallback.size > 24) notificationFallback.delete(notificationFallback.keys().next().value);
  }
}

async function forgetNotification(id) {
  notificationFallback.delete(id);
  try {
    await ext.storage.session.remove(id);
  } catch {}
}

async function createCompletionNotification(title, message, sender) {
  const cleanTitle = String(title ?? "Gemini Bridge").trim().slice(0, 120) || "Gemini Bridge";
  const cleanMessage = String(message ?? "").trim().slice(0, 300);
  // macOS 上浏览器内置 chrome.notifications 常被系统静默，优先走 Native Host 原生通知
  try {
    const platform = await ext.runtime.getPlatformInfo();
    if (platform.os === "mac") {
      const nativeRes = await sendDesktopNotification(cleanTitle, cleanMessage);
      if (nativeRes?.sent) return { notified: true, backend: nativeRes.backend || "native" };
    }
  } catch {}
  const api = ext?.notifications;
  if (!api?.create) return { notified: false, reason: "unsupported" };
  if (typeof api.getPermissionLevel === "function") {
    try {
      const level = globalThis.browser
        ? await api.getPermissionLevel()
        : await new Promise((resolve) => api.getPermissionLevel(resolve));
      if (level === "denied") return { notified: false, denied: true };
    } catch {}
  }
  const notifId = `gb-done-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await rememberNotification(notifId, sender?.tab);
  const options = {
    type: "basic",
    iconUrl: ext.runtime.getURL("icons/icon-128.png"),
    title: cleanTitle,
    message: cleanMessage,
  };
  try {
    if (globalThis.browser) {
      await api.create(notifId, options);
    } else {
      await new Promise((resolve, reject) => {
        api.create(notifId, options, () => {
          const err = ext.runtime.lastError;
          if (err) reject(new Error(err.message || "create_failed"));
          else resolve();
        });
      });
    }
    return { notified: true, id: notifId };
  } catch (err) {
    await forgetNotification(notifId);
    return { notified: false, reason: err?.message || "create_failed" };
  }
}

ext?.notifications?.onClicked?.addListener(async (id) => {
  if (!id.startsWith("gb-done-")) return;
  try {
    const target = notificationFallback.get(id) ?? (await ext.storage.session.get(id))[id];
    if (typeof target?.tabId !== "number") return;
    const tab = await ext.tabs.update(target.tabId, { active: true });
    const windowId = tab?.windowId ?? target.windowId;
    if (typeof windowId === "number") await ext.windows.update(windowId, { focused: true });
  } catch {
    // The originating tab may have closed.
  } finally {
    await forgetNotification(id);
    try { await ext.notifications.clear(id); } catch {}
  }
});
ext?.notifications?.onClosed?.addListener((id) => {
  if (id.startsWith("gb-done-")) return forgetNotification(id);
});

// Chrome / Edge：点击工具栏扩展图标时直接打开侧栏面板
try {
  ext?.sidePanel?.setPanelBehavior?.({ openPanelOnActionClick: true })?.catch?.(() => {});
} catch {}

function isAllowedSender(sender) {
  if (!sender || sender.id !== ext?.runtime?.id) return false;
  if (sender.frameId !== 0) return false;
  if (typeof sender.url !== "string") return false;
  try {
    return new URL(sender.url).origin === ALLOWED_ORIGIN;
  } catch {
    return false;
  }
}

async function handleOperation(message, sender) {
  const op = message?.op;
  switch (op) {
    case "dashboard.get":
      return getDashboard(message.chatPath);
    case "path.reveal":
      return revealPath(message.path, message.projectId);
    case "fileCards.resolve":
      return resolveFileCard(message.fileRef, message.chatPath);
    case "fileCards.reveal":
      return revealFileCard(message.fileRef, message.chatPath);
    case "projects.pick":
      return pickWorkspaceDirectory(message.initialPath ?? "");
    case "projects.add":
      return addWorkspace(message.path, message.name, message.makeDefault);
    case "projects.remove":
      return removeWorkspace(message.projectId);
    case "policy.save":
      return saveProjectPolicy(message.projectId, message.policy, message.revision);
    case "approvals.list":
      return listApprovals();
    case "approvals.decide":
      return decideApproval(message.id, message.decision);
    case "activity.list":
      return listActivity(message.cursor ?? null);
    case "calls.stop":
      return stopCall(message.id);
    case "notes.enqueue":
      return enqueueNote(message.text, message.mode ?? "note", message.cid ?? "*", {
        sessionPath: message.sessionPath,
        scope: message.scope,
        from: message.from,
      });
    case "notes.cancel":
      return cancelNote(message.id);
    case "session.ticket":
      return chatTicket(message.cid, message.path, message.draftToken, message.lookupOnly);
    case "session.mode":
      return setSessionMode(message.cid, message.path, message.mode);
    case "session.project":
      return setSessionProject(message.cid, message.path, message.project);
    case "connections.name":
      return setConnectionName(message.cid, message.name);
    case "prefs.setDesktopSecretUrl":
      return setDesktopSecretUrl(message.enabled);
    case "prefs.setLanguage":
      return setLanguage(message.lang);
    case "prefs.setCustomPrompt":
      return setCustomPrompt(message.text, message.projectId ?? null);
    case "access.setDriveRoots":
      return setDriveRoots(message.allowed);
    case "notify.completion":
      return createCompletionNotification(message.title, message.message, sender);
    case "sidebar.open":
      if (ext?.sidebarAction?.open) {
        await ext.sidebarAction.open();
        return { opened: true };
      }
      if (ext?.sidePanel?.open && sender?.tab?.windowId !== undefined) {
        await ext.sidePanel.open({ windowId: sender.tab.windowId });
        return { opened: true };
      }
      return { opened: false };
    default:
      throw Object.assign(new Error(`未知操作：${String(op)}`), { code: "unsupported" });
  }
}

ext?.runtime?.onMessage?.addListener((message, sender, sendResponse) => {
  if (!message || message.channel !== CHANNEL) return false;
  if (!isAllowedSender(sender)) {
    sendResponse({
      ok: false,
      error: { code: "forbidden_origin", message: "仅允许在 Gemini 网页上下文调用 Gemini Bridge。" },
    });
    return false;
  }

  handleOperation(message, sender)
    .then((data) => sendResponse({ ok: true, data }))
    .catch((err) =>
      sendResponse({
        ok: false,
        error: {
          code: err?.code ?? "unknown",
          message: err?.message ?? String(err),
        },
      })
    );
  return true;
});
