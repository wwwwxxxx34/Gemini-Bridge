import assert from "node:assert/strict";
import { mountGeminiBridgeOverlay } from "../src/bridge_overlay.js";
import { MockElement, makeDoc } from "./dom.mjs";

// ============================================================
// 19. Issue #25: 会话级工作区绑定（多标签/多会话隔离，切换对话自动同步，下拉切换持久化）
// ============================================================
{
  const composer = new MockElement("div", { "data-gemini-bridge-composer": "1" });
  composer._rect = { left: 260, top: 640, width: 760, height: 96, right: 1020, bottom: 736 };
  const pDoc = makeDoc(composer);
  const prevDoc = globalThis.document;
  const prevLoc = globalThis.location;
  const prevWin = globalThis.window;
  globalThis.document = pDoc;
  globalThis.location = { pathname: "/app/chat-b", href: "https://gemini.google.com/app/chat-b", origin: "https://gemini.google.com" };
  globalThis.window = {
    innerWidth: 1440,
    innerHeight: 900,
    location: globalThis.location,
    addEventListener() {},
    removeEventListener() {},
    getComputedStyle: () => ({ position: "static", zIndex: "auto", backgroundColor: "rgb(19, 19, 20)" }),
    matchMedia: () => ({ matches: true }),
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  };

  const liveSessions = [
    { cid: "conn_1", path: "/app/chat-a", mode: "inherit", project: null, revision: 1 },
    { cid: "conn_1", path: "/app/chat-b", mode: "inherit", project: "beta", revision: 2 },
  ];
  const projCalls = [];
  let finishSave;
  const ov = mountGeminiBridgeOverlay({
    transport: {
      mode: "extension",
      browserKind: "chromium",
      getDashboard: async (chatPath) => ({
        service: { state: "ready" },
        enforcement: "active",
        registry: "ready",
        capabilities: {
          command: true,
          workspaceAdd: true,
          sessionTickets: true,
          sessionModes: true,
          sessionProjects: true,
        },
        connections: [{ id: "conn_1", label: "Gemini Web" }],
        projects: [
          { id: "alpha", path: "/tmp/alpha", isDefault: true, tasks: [] },
          { id: "beta", path: "/tmp/beta", isDefault: false, tasks: [] },
        ],
        plugins: [],
        policies: [
          {
            projectId: "alpha",
            revision: 1,
            policy: { connectionId: "conn_1", read: "allow", write: "ask", delete: "deny", push: "deny", power: "deny", command: "ask", commandAllowPrefixes: [], tasks: {}, plugins: {} },
          },
          {
            projectId: "beta",
            revision: 1,
            policy: { connectionId: "conn_1", read: "allow", write: "ask", delete: "deny", push: "deny", power: "deny", command: "ask", commandAllowPrefixes: [], tasks: {}, plugins: {} },
          },
        ],
        pendingCount: 0,
        activeCalls: [],
        lastToolCall: null,
        ownerNotes: [],
        chatSessions: liveSessions.filter((s) => s.path !== "/app/chat-b" || s.path === chatPath)
          .map((s) => ({ ...s })),
      }),
      listApprovals: async () => ({ items: [] }),
      listActivity: async () => ({ items: [], nextCursor: null }),
      saveProjectPolicy: async () => ({}),
      decideApproval: async () => ({}),
      setSessionProject: async (cid, path, project) => {
        projCalls.push({ cid, path, project });
        await new Promise((resolve) => { finishSave = resolve; });
        const target = liveSessions.find((s) => s.cid === cid && s.path === path);
        if (target) {
          target.project = project;
          target.revision += 1;
        }
        return target;
      },
    },
    theme: "dark",
    shadowMode: "open",
  });
  try {
    await new Promise((r) => setTimeout(r, 30));
    const bottomShadow = pDoc.querySelector('[data-gemini-bridge-host="bottom"]')?._shadow;
    const topShadow = pDoc.querySelector('[data-gemini-bridge-host="top"]')?._shadow;

    // 1) 在已绑定 beta 的 /app/chat-b 上，底栏应自动同步为 beta（而非全局默认 alpha）
    const barBtnB = bottomShadow.querySelector('[data-action="open-settings"]');
    assert.ok(barBtnB?.textContent.includes("beta"), "chat-b 启动时应同步显示其绑定的 beta 工作区");

    // 2) 切换到未绑定的 /app/chat-a，底栏应切回全局默认 alpha
    globalThis.location.pathname = "/app/chat-a";
    ov.refresh(false);
    await new Promise((r) => setTimeout(r, 30));
    const barBtnA = bottomShadow.querySelector('[data-action="open-settings"]');
    assert.ok(barBtnA?.textContent.includes("alpha"), "切到未绑定的 chat-a 应回退全局默认 alpha");

    // 3) 在 /app/chat-a 打开设置下拉并选择 beta，应持久化调用 setSessionProject("conn_1", "/app/chat-a", "beta")
    barBtnA.click();
    await new Promise((r) => setTimeout(r, 20));
    const projTrigger = topShadow.querySelector(".gb-proj-trigger");
    assert.ok(projTrigger, "多工作区时应渲染工作区下拉按钮");
    projTrigger.click();
    const betaOption = topShadow.querySelectorAll(".gb-proj-item").find((el) => el.textContent.includes("beta"));
    assert.ok(betaOption, "下拉菜单应包含 beta 工作区");
    const alphaOption = topShadow.querySelectorAll(".gb-proj-item").find((el) => el.textContent.includes("alpha"));
    betaOption.click();
    assert.equal(topShadow.querySelector(".gb-proj-trigger").disabled, true);
    alphaOption.click(); // Even a stale click must not change the selection while saving.
    assert.ok(bottomShadow.querySelector('[data-action="open-settings"]').textContent.includes("alpha"));
    finishSave();
    await new Promise((r) => setTimeout(r, 30));
    assert.deepEqual(projCalls, [{ cid: "conn_1", path: "/app/chat-a", project: "beta" }]);
    assert.ok(
      bottomShadow.querySelector('[data-action="open-settings"]')?.textContent.includes("beta"),
      "绑定 beta 后 chat-a 底栏应显示 beta"
    );

    liveSessions[0].project = null;
    liveSessions[0].revision++;
    await ov.refresh(false);
    assert.ok(bottomShadow.querySelector('[data-action="open-settings"]').textContent.includes("alpha"),
      "清除当前会话绑定后，即使 beta 仍存在也应恢复默认工作区");

    // 4) 切到未登记凭证的 /app/chat-unregistered，底栏回到全局默认 alpha，且切换下拉仅在本地查看策略不误调后端报错
    globalThis.location.pathname = "/app/chat-unregistered";
    ov.refresh(false);
    await new Promise((r) => setTimeout(r, 30));
    assert.ok(
      bottomShadow.querySelector('[data-action="open-settings"]')?.textContent.includes("alpha"),
      "未登记会话应显示全局默认 alpha"
    );
    const triggerUnreg = topShadow.querySelector(".gb-proj-trigger");
    triggerUnreg.click();
    const betaUnreg = topShadow.querySelectorAll(".gb-proj-item").find((el) => el.textContent.includes("beta"));
    betaUnreg.click();
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(projCalls.length, 1, "未登记凭证的会话切换下拉时不应直接报错请求 setSessionProject");
    assert.ok(
      bottomShadow.querySelector('[data-action="open-settings"]')?.textContent.includes("beta"),
      "未登记会话仍可在本地切换查看 beta 策略"
    );
  } finally {
    ov.destroy();
    globalThis.document = prevDoc;
    globalThis.location = prevLoc;
    globalThis.window = prevWin;
  }
}
