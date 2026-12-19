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
  } finally {
    globalThis.localStorage = origLocalStorage;
    globalThis.sessionStorage = origSessionStorage;
  }
}
