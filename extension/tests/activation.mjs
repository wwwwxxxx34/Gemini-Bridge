import assert from "node:assert/strict";
import { mountGeminiBridgeOverlay } from "../src/bridge_overlay.js";
import { MockElement, makeDoc } from "./dom.mjs";

// ============================================================
// 13. 激活状态持久化（localStorage）与后端 dashboard.chatSessions 兜底识别
// ============================================================
{
  const origLocalStorage = globalThis.localStorage;
  const origSessionStorage = globalThis.sessionStorage;
  const localMap = new Map();
  const makeStorage = (map) => ({
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
  });
  globalThis.localStorage = makeStorage(localMap);
  globalThis.sessionStorage = makeStorage(new Map());

  const makePersistScene = (pathname, chatSessions = []) => {
    const composer = new MockElement("div", { "data-gemini-bridge-composer": "1" });
    composer._rect = { left: 260, top: 640, width: 760, height: 96, right: 1020, bottom: 736 };
    const editor = new MockElement("textarea", { role: "textbox" });
    composer.append(editor);
    const doc = makeDoc(composer);
    globalThis.document = doc;
    globalThis.location = { origin: "https://gemini.google.com", pathname };
    globalThis.window = {
      innerWidth: 1280,
      innerHeight: 800,
      location: globalThis.location,
      addEventListener() {},
      removeEventListener() {},
    };
    const ov = mountGeminiBridgeOverlay({
      transport: {
        mode: "extension",
        defaultConnectorName: "Gemini Bridge",
        getDashboard: async () => ({
          service: { state: "ready", version: "0.1.3", port: 47645 },
          enforcement: "active",
          capabilities: { workspaceAdd: true, sessionTickets: true, sessionModes: true },
          projects: [{ id: "demo", path: "/tmp/demo", tasks: [], isDefault: true }],
          connections: [{ id: "conn_1", label: "Gemini Web" }],
          policies: [
            {
              projectId: "demo",
              connectionId: "conn_1",
              revision: 1,
              policy: { read: "allow", write: "ask", delete: "ask", push: "deny", power: "deny", command: "ask", commandAllowPrefixes: [], tasks: {}, plugins: {} },
            },
          ],
          plugins: [],
          pendingCount: 0,
          activeCalls: [],
          lastToolCall: null,
          ownerNotes: [],
          chatSessions,
        }),
        listApprovals: async () => ({ items: [] }),
        listActivity: async () => ({ items: [], nextCursor: null }),
      },
      shadowMode: "open",
    });
    return { doc, ov };
  };

  try {
    // 13A. 浏览器重启后 sessionStorage 与 localStorage 都为空，且长对话首轮未渲染进 DOM -> 凭后端 dashboard.chatSessions 兜底识别为已激活
    const s1 = makePersistScene("/app/long-chat-1", [{ cid: "conn_1", path: "/app/long-chat-1", mode: "inherit" }]);
    await new Promise((r) => setTimeout(r, 35));
    const btn1 = s1.doc.querySelector('[data-gemini-bridge-host="bottom"]')._shadow.querySelector('[data-action="activate-connector"]');
    assert.equal(btn1?.getAttribute("data-activated"), "true", "后端 chatSessions 存在当前会话时应自动恢复为已激活");

    // 13B. 调用取消激活 -> 持久化写入 localStorage 的 deactivated 列表，模拟重启重载后仍保持未激活，不被 chatSessions 覆盖
    await s1.ov.deactivateConnector();
    await new Promise((r) => setTimeout(r, 20));
    const deactRaw = globalThis.localStorage.getItem("gemini_bridge_deactivated_paths_v1");
    assert.ok(deactRaw && deactRaw.includes("/app/long-chat-1"), "主动取消激活应持久化到 localStorage");
    s1.ov.destroy();

    const s2 = makePersistScene("/app/long-chat-1", [{ cid: "conn_1", path: "/app/long-chat-1", mode: "inherit" }]);
    await new Promise((r) => setTimeout(r, 35));
    const btn2 = s2.doc.querySelector('[data-gemini-bridge-host="bottom"]')._shadow.querySelector('[data-action="activate-connector"]');
    assert.equal(btn2?.getAttribute("data-activated"), "false", "手动取消激活后重启重载仍应保持未激活");
    s2.ov.destroy();

    // 13C. localStorage 中的已激活记录跨浏览器重启（sessionStorage 为空、chatSessions 为空）仍能直接恢复为已激活
    globalThis.localStorage.setItem("gemini_bridge_activated_paths_v1", JSON.stringify(["/app/local-chat-2"]));
    globalThis.sessionStorage = makeStorage(new Map());
    const s3 = makePersistScene("/app/local-chat-2", []);
    await new Promise((r) => setTimeout(r, 35));
    const btn3 = s3.doc.querySelector('[data-gemini-bridge-host="bottom"]')._shadow.querySelector('[data-action="activate-connector"]');
    assert.equal(btn3?.getAttribute("data-activated"), "true", "localStorage 中的激活路径在 sessionStorage 清空后仍应恢复为已激活");
    s3.ov.destroy();

    // 13D. 网页插件：仅在激活成功时自动关闭抽屉，保留待审批卡片；激活失败（no_editor）保留抽屉
    const s4 = makePersistScene("/app/close-drawer-ok", []);
    await new Promise((r) => setTimeout(r, 35));
    const top4 = s4.doc.querySelector('[data-gemini-bridge-host="top"]')._shadow;
    const bottom4 = s4.doc.querySelector('[data-gemini-bridge-host="bottom"]')._shadow;
    bottom4.querySelector('[data-action="open-settings"]').click();
    assert.ok(top4.querySelector(".gb-drawer"), "点设置按钮后应打开权限设置抽屉");
    // 先把输入框文本设为已包含官方芯片，触发 already_active 成功路径
    s4.doc.querySelector('[role="textbox"]').value = "\ufeffGemini Bridge\ufeff ";
    s4.doc.querySelector('[role="textbox"]').textContent = "\ufeffGemini Bridge\ufeff ";
    await s4.ov.activateConnector("Gemini Bridge");
    assert.equal(top4.querySelector(".gb-drawer"), null, "激活成功后应自动关闭权限设置抽屉");
    s4.ov.destroy();

    // 激活失败（找不到输入框）时应保留抽屉不关闭
    const s5 = makePersistScene("/app/close-drawer-fail", []);
    await new Promise((r) => setTimeout(r, 35));
    const top5 = s5.doc.querySelector('[data-gemini-bridge-host="top"]')._shadow;
    const bottom5 = s5.doc.querySelector('[data-gemini-bridge-host="bottom"]')._shadow;
    bottom5.querySelector('[data-action="open-settings"]').click();
    assert.ok(top5.querySelector(".gb-drawer"), "失败用例前置：应已打开抽屉");
    const composer5 = s5.doc.querySelector('[data-gemini-bridge-composer="1"]');
    composer5.children.length = 0;
    const failRes = await s5.ov.activateConnector("Gemini Bridge");
    assert.equal(failRes?.status, "no_editor");
    assert.ok(top5.querySelector(".gb-drawer"), "激活失败时不应关闭已打开的抽屉");
    s5.ov.destroy();

    // 13E. 桌面端悬浮栏（toolbarOnly）：激活成功且无 ticketError 时调用 dismissDrawer；有 ticketError 时不关闭
    let dismissCount = 0;
    let nextDesktopResult = { available: true, active: true, chatPath: "/app/desk-1", ticketFilled: true };
    const deskDoc = makeDoc(new MockElement("div"));
    globalThis.document = deskDoc;
    globalThis.location = { origin: "https://gemini.google.com", pathname: "/app/desk-1" };
    const deskOv = mountGeminiBridgeOverlay({
      transport: {
        mode: "desktop",
        toolbarOnly: true,
        supportsTickets: true,
        defaultConnectorName: "Gemini Bridge",
        getDashboard: async () => ({
          service: { state: "ready", version: "0.1.3", port: 47645 },
          enforcement: "active",
          capabilities: { sessionTickets: true },
          projects: [{ id: "demo", path: "/tmp/demo", tasks: [], isDefault: true }],
          connections: [{ id: "conn_1", label: "Desktop" }],
          policies: [],
          plugins: [],
          pendingCount: 0,
          activeCalls: [],
          lastToolCall: null,
          ownerNotes: [],
          chatSessions: [],
        }),
        listApprovals: async () => ({ items: [] }),
        listActivity: async () => ({ items: [], nextCursor: null }),
        connectorState: async () => ({ available: true, active: false, chatPath: "/app/desk-1" }),
        setConnector: async () => nextDesktopResult,
        dismissDrawer: () => { dismissCount += 1; },
      },
      shadowMode: "open",
    });
    await new Promise((r) => setTimeout(r, 35));
    await deskOv.activateConnector("Gemini Bridge");
    assert.equal(dismissCount, 1, "桌面端激活且填凭证成功后应通知关闭抽屉");
    nextDesktopResult = { available: true, active: true, chatPath: "/app/desk-1", ticketError: "Draft changed" };
    await deskOv.activateConnector("Gemini Bridge");
    assert.equal(dismissCount, 1, "桌面端存在 ticketError 时不应关闭抽屉");
    deskOv.destroy();
  } finally {
    globalThis.localStorage = origLocalStorage;
    globalThis.sessionStorage = origSessionStorage;
  }
}
