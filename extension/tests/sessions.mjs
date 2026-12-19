import assert from "node:assert/strict";
import { mountGeminiBridgeOverlay } from "../src/bridge_overlay.js";
import { MockElement, makeDoc } from "./dom.mjs";

// ============================================================
// 11. session.mode（按会话权限控制）：切换仅只读、底栏角标与未登记提示
// ============================================================
{
  const composer = new MockElement("div", { "data-gemini-bridge-composer": "1" });
  composer._rect = { left: 260, top: 640, width: 760, height: 96, right: 1020, bottom: 736 };
  const sDoc = makeDoc(composer);
  globalThis.document = sDoc;
  globalThis.location = { origin: "https://gemini.google.com", pathname: "/app/chat-a" };
  globalThis.window = {
    innerWidth: 1280,
    innerHeight: 800,
    location: globalThis.location,
    addEventListener() {},
    removeEventListener() {},
  };

  const liveSessions = [{ cid: "conn_1", path: "/app/chat-a", mode: "inherit", revision: 1 }];
  const modeCalls = [];
  const overlay = mountGeminiBridgeOverlay({
    transport: {
      mode: "extension",
      browserKind: "firefox",
      getDashboard: async () => ({
        service: { state: "ready" },
        enforcement: "active",
        registry: "ready",
        capabilities: { command: true, workspaceAdd: true, pathReveal: true, sessionTickets: true, sessionModes: true },
        connections: [{ id: "conn_1", label: "Gemini Web" }],
        projects: [{ id: "demo", path: "/tmp/demo", isDefault: true, tasks: [] }],
        plugins: [],
        policies: [
          {
            projectId: "demo",
            revision: 1,
            policy: { connectionId: "conn_1", read: "allow", write: "ask", delete: "deny", push: "deny", power: "deny", command: "ask", commandAllowPrefixes: [], tasks: {}, plugins: {} },
          },
        ],
        pendingCount: 0,
        activeCalls: [],
        lastToolCall: null,
        ownerNotes: [],
        chatSessions: liveSessions.map((s) => ({ ...s })),
      }),
      listApprovals: async () => ({ items: [] }),
      listActivity: async () => ({ items: [], nextCursor: null }),
      saveProjectPolicy: async () => ({}),
      decideApproval: async () => ({}),
      setSessionMode: async (cid, path, mode) => {
        modeCalls.push({ cid, path, mode });
        const target = liveSessions.find((s) => s.cid === cid && s.path === path);
        if (target) {
          target.mode = mode;
          target.revision += 1;
        }
        return target;
      },
    },
    theme: "dark",
    shadowMode: "open",
  });
  await new Promise((r) => setTimeout(r, 30));

  const bottomShadow = sDoc.querySelector('[data-gemini-bridge-host="bottom"]')?._shadow;
  const topShadow = sDoc.querySelector('[data-gemini-bridge-host="top"]')?._shadow;
  const settingsBtn = bottomShadow.querySelectorAll(".gb-bar-btn").find((b) => b.textContent.includes("demo"));
  assert.ok(settingsBtn, "底栏应显示项目设置按钮");
  settingsBtn.click();
  await new Promise((r) => setTimeout(r, 20));

  const readonlyBtn = topShadow.querySelectorAll(".gb-session-seg-btn").find((b) => b.getAttribute("data-mode") === "readonly");
  assert.ok(readonlyBtn && !readonlyBtn.disabled, "已登记会话应可切换「仅只读」");
  readonlyBtn.click();
  await new Promise((r) => setTimeout(r, 25));
  assert.deepEqual(modeCalls, [{ cid: "conn_1", path: "/app/chat-a", mode: "readonly" }]);

  const updatedSettingsBtn = bottomShadow.querySelectorAll(".gb-bar-btn").find((b) => b.textContent.includes("demo"));
  assert.ok(updatedSettingsBtn.textContent.includes("只读"), "设为仅只读后底栏应显示「只读」角标");

  // 切到未登记会话：按钮禁用并提示先点「填入凭证」
  globalThis.location.pathname = "/app/chat-unregistered";
  overlay.refresh(false);
  await new Promise((r) => setTimeout(r, 25));
  const disabledBtn = topShadow.querySelectorAll(".gb-session-seg-btn").find((b) => b.getAttribute("data-mode") === "readonly");
  assert.equal(disabledBtn?.disabled, true, "未登记凭证的会话应禁用会话权限切换按钮");
  assert.ok(topShadow.querySelector(".gb-session-hint")?.textContent.includes("填入凭证"));

  overlay.destroy();
}
