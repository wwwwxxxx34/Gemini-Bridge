import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setLangPref as setUiLangPref, syncLangFromDashboard } from "../src/i18n.js";
import { getDashboard as apiGetDashboard } from "../src/api.js";
import { MockWorkbenchBackend } from "../src/mock_fixtures.js";
import { renderOverviewPanel, renderOwnerNotesSection, renderSetupGuide } from "../src/renderers.js";
import { extractConnectorMenuCandidates, isExtensionContextInvalidated, mountGeminiBridgeOverlay, parseMentionMenuItem } from "../src/bridge_overlay.js";
import { MockElement, makeDoc } from "./dom.mjs";

// Renderer-only cases run before any overlay fixture in this suite.
makeDoc();

// ============================================================
// 22. P0/P1/P2 审计回归：notes options/unassigned/cancel、web-consent+Notes 焦点、fileCards 非永久污染、
//     nextSig & refreshAll 合并防乱序、#25/#24/#17/#22 边界、i18n/DOM 隔离、panel/preview 完整性
// ============================================================
{
  // 22A. api.getDashboard({ chatPath }) 透传与旧宿主 invalid_request 降级重试
  const prevChrome = globalThis.chrome;
  const prevBrowser = globalThis.browser;
  const sentPayloads = [];
  globalThis.chrome = undefined;
  globalThis.browser = {
    runtime: {
      sendNativeMessage: async (_host, payload) => {
        sentPayloads.push(payload);
        if (payload.op === "dashboard.get" && payload.chatPath === "/app/legacy-host") {
          return { v: 1, ok: false, error: { code: "invalid_request", message: "unknown field chatPath" } };
        }
        return { v: 1, ok: true, data: { service: { state: "ready" }, chatPathEcho: payload.chatPath || null } };
      },
    },
  };
  try {
    const resNormal = await apiGetDashboard({ chatPath: "/app/modern-chat" });
    assert.equal(resNormal.chatPathEcho, "/app/modern-chat", "getDashboard 应向原生宿主透传 chatPath");
    const resLegacy = await apiGetDashboard({ chatPath: "/app/legacy-host" });
    assert.equal(resLegacy.chatPathEcho, null, "旧宿主返回 invalid_request 时应自动降级为无 chatPath 重试");
    assert.equal(sentPayloads.length, 3, "降级重试应共发送 3 次 native 请求");
  } finally {
    globalThis.chrome = prevChrome;
    globalThis.browser = prevBrowser;
  }

  // 22B. MockWorkbenchBackend & renderOwnerNotesSection: options 透传、unassigned 状态与撤回按钮规则
  {
    setUiLangPref("zh-CN", { persistLocal: false, silent: true });
    const mock = new MockWorkbenchBackend("pending");
    const enq = await mock.enqueueNote("Global follow-up", "note", "*", { scope: "global", from: "owner" });
    assert.equal(enq.note.scope, "global", "enqueueNote 应透传并保留 options.scope");
    const container = new MockElement("div");
    const cancelledIds = [];
    const notesSection = renderOwnerNotesSection(
      {
        dashboard: {
          connections: [{ id: "c1", label: "Gemini" }],
          ownerNotes: [
            { id: "n_unassigned", text: "Orphaned note", mode: "note", scope: "unassigned", status: "unassigned", cid: "*", createdAt: new Date().toISOString() },
            { id: "n_bcast_deliv", text: "Broadcast note", mode: "note", scope: "global", status: "delivered", cid: "*", createdAt: new Date().toISOString() },
            { id: "n_sess_deliv", text: "Session delivered", mode: "note", scope: "session", status: "delivered", cid: "c1", createdAt: new Date().toISOString() },
          ],
        },
        noteMode: "note",
        noteCid: "*",
        noteDraft: "",
        noteSubmitting: false,
        cancellingNoteIds: new Set(),
      },
      { onCancelNote: (id) => cancelledIds.push(id) }
    );
    container.append(notesSection);
    const unassignedRow = container.querySelector('[data-note-id="n_unassigned"]');
    assert.ok(unassignedRow?.textContent.includes("未指定会话"), "renderers.js 应正确渲染 unassigned 本地化标签");
    assert.ok(unassignedRow?.querySelector('[data-action="note-cancel"]'), "unassigned 插话应显示撤回按钮");
    const bcastRow = container.querySelector('[data-note-id="n_bcast_deliv"]');
    assert.ok(bcastRow?.querySelector('[data-action="note-cancel"]'), "广播 global + delivered 插话应显示撤回按钮");
    const sessDelivRow = container.querySelector('[data-note-id="n_sess_deliv"]');
    assert.equal(sessDelivRow?.querySelector('[data-action="note-cancel"]'), null, "单会话已送达插话不应显示撤回按钮");
    bcastRow.querySelector('[data-action="note-cancel"]').click();
    assert.deepEqual(cancelledIds, ["n_bcast_deliv"]);
  }

  // 22C. Issue #22 加固：<button role="menuitem"> 带 "Skills\n<任意副标题>" 绝不混入 customApps
  {
    const menuRoot = new MockElement("div", { role: "menu" });
    const skillsBtn = new MockElement("button", { role: "menuitem" }, "Skills\nCreate reusable instructions for Gemini");
    const customBtn = new MockElement("button", { role: "menuitem" }, "My Bridge MCP\nLocal workspace");
    menuRoot.append(skillsBtn, customBtn);
    const parsedSkills = parseMentionMenuItem(skillsBtn);
    assert.equal(parsedSkills?.isSkillFooter, true, "Skills 标题即使搭配任意副标题也必须识别为 isSkillFooter");
    assert.equal(parsedSkills?.isFooterNav, true, "Skills 按钮必须标记为 isFooterNav");
    const docMenu = makeDoc(menuRoot);
    const { customApps } = extractConnectorMenuCandidates(docMenu);
    assert.deepEqual(
      customApps.map((x) => x.name),
      ["My Bridge MCP"],
      "无 <a href> 的 Skills 按钮不得混入 customApps"
    );
  }

  // 22D. renderTop()：聚焦插话输入框时出现网页确认卡不得被静默吞掉（死锁回归）
  {
    const composer = new MockElement("div", { "data-gemini-bridge-composer": "1" });
    composer._rect = { left: 260, top: 640, width: 760, height: 96, right: 1020, bottom: 736 };
    const doc = makeDoc(composer);
    const prevDoc = globalThis.document;
    const prevLoc = globalThis.location;
    const prevWin = globalThis.window;
    globalThis.document = doc;
    globalThis.location = { pathname: "/app/notes-consent", href: "https://gemini.google.com/app/notes-consent", origin: "https://gemini.google.com" };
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
    const ov = mountGeminiBridgeOverlay({
      transport: {
        mode: "extension",
        getDashboard: async () => ({
          service: { state: "ready", origin: "https://a.trycloudflare.com" },
          enforcement: "active",
          capabilities: { sessionTickets: true, sessionModes: true, sessionProjects: true, ownerNoteScopes: true },
          connections: [
            { id: "conn_1", label: "Primary" },
            { id: "conn_2", label: "Secondary" },
          ],
          projects: [{ id: "alpha", path: "/tmp/alpha", isDefault: true, tasks: [] }],
          plugins: [],
          policies: [],
          pendingCount: 0,
          activeCalls: [],
          ownerNotes: [
            { id: "n_u", text: "Unassigned", mode: "note", scope: "unassigned", status: "unassigned", cid: "*", createdAt: new Date().toISOString() },
            { id: "n_g", text: "Global delivered", mode: "note", scope: "global", status: "delivered", cid: "*", createdAt: new Date().toISOString() },
          ],
          chatSessions: [{ cid: "conn_1", path: "/app/notes-consent", mode: "inherit", project: null, revision: 1 }],
        }),
        listApprovals: async () => ({ items: [] }),
        listActivity: async () => ({ items: [], nextCursor: null }),
        enqueueNote: async () => ({}),
        cancelNote: async () => ({ note: { id: "n_u" } }),
      },
      theme: "dark",
      shadowMode: "open",
    });
    try {
      await new Promise((r) => setTimeout(r, 35));
      const topShadow = doc.querySelector('[data-gemini-bridge-host="top"]')._shadow;
      ov.openDrawer("notes");
      // 会话作用域（默认）应隐藏无关的目标连接下拉框，且显示 unassigned / global-delivered 撤回按钮
      assert.equal(topShadow.querySelector(".gb-notes-select"), null, "effectiveScope=session 时应隐藏连接选择器");
      assert.ok(
        topShadow.querySelector('[data-note-id="n_u"]')?.querySelector('[data-action="gb-note-cancel"]'),
        "浮层中 unassigned 插话应可撤回"
      );
      assert.ok(
        topShadow.querySelector('[data-note-id="n_g"]')?.querySelector('[data-action="gb-note-cancel"]'),
        "浮层中广播已送达插话应可撤回"
      );
      // 模拟用户正在插话输入框内打字
      const noteInput = topShadow.querySelector('[data-gb-note-input="1"]');
      assert.ok(noteInput, "应渲染插话输入框");
      topShadow.activeElement = noteInput;
      // 此时页面出现原生 Gemini 网页确认卡
      const nativeCard = new MockElement("remy-confirmation-card-v2", {});
      nativeCard.append(
        new MockElement("h3", {}, "Gemini Bridge"),
        new MockElement("p", {}, "是否允许 Gemini Bridge 调用 read_file？"),
        new MockElement("button", {}, "允许一次"),
        new MockElement("button", {}, "不允许")
      );
      doc.body.append(nativeCard);
      ov.rescanConsent();
      assert.equal(nativeCard.getAttribute("data-gb-hijacked"), "1", "原生网页确认卡应被接管隐藏");
      assert.ok(
        topShadow.querySelector('[data-card="web-consent"]') || topShadow.querySelector(".gb-web-card"),
        "聚焦插话输入框期间出现网页确认卡时必须渲染流光确认卡，不得静默丢弃"
      );
    } finally {
      ov.destroy();
      globalThis.document = prevDoc;
      globalThis.location = prevLoc;
      globalThis.window = prevWin;
    }
  }

  // 22E. scanFileCardBlocks 瞬态失败/切页中断不永久污染缓存，重连后自动恢复；destroyOverlay 还原 DOM
  {
    const doc = makeDoc();
    const prevDoc = globalThis.document;
    const prevLoc = globalThis.location;
    const prevWin = globalThis.window;
    globalThis.document = doc;
    globalThis.location = { pathname: "/app/fc-transient", href: "https://gemini.google.com/app/fc-transient", origin: "https://gemini.google.com" };
    globalThis.window = {
      innerWidth: 1440,
      innerHeight: 900,
      location: globalThis.location,
      addEventListener() {},
      removeEventListener() {},
      getComputedStyle: () => ({ position: "static", zIndex: "auto", backgroundColor: "rgb(255, 255, 255)" }),
      matchMedia: () => ({ matches: true }),
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
    };
    const pill = new MockElement("div", { class: "input-area-container" });
    pill._rect = { left: 200, top: 680, width: 700, height: 60 };
    pill.append(new MockElement("div", { contenteditable: "true", role: "textbox" }));
    doc.body.append(pill);

    const refOk = "gbf_" + "e".repeat(32);
    const resp = new MockElement("model-response");
    const cb = new MockElement("code-block");
    const pre = new MockElement("pre");
    pre.append(new MockElement("code", {}, `GB_FILES_V1\n{"files":[{"label":"main.py","fileRef":"${refOk}"}]}`));
    cb.append(pre);
    resp.append(cb);
    doc.body.append(resp);

    let serviceOnline = true;
    let transientFail = true;
    let resolveAttempts = 0;
    const ov = mountGeminiBridgeOverlay({
      transport: {
        mode: "extension",
        getDashboard: async () => {
          if (!serviceOnline) throw Object.assign(new Error("disconnected"), { code: "native_disconnected" });
          return {
            service: { state: "ready" },
            enforcement: "active",
            capabilities: { fileCards: true, pathReveal: true },
            projects: [{ id: "demo", path: "/tmp/demo", isDefault: true, tasks: [] }],
            connections: [{ id: "c1", label: "Gemini" }],
            policies: [],
            plugins: [],
            pendingCount: 0,
            activeCalls: [],
            ownerNotes: [],
            chatSessions: [],
          };
        },
        listApprovals: async () => ({ items: [] }),
        listActivity: async () => ({ items: [], nextCursor: null }),
        resolveFileCard: async (fileRef) => {
          resolveAttempts += 1;
          if (transientFail) throw Object.assign(new Error("host restarting"), { code: "transport" });
          return { path: `/tmp/demo/${fileRef}`, kind: "file" };
        },
        revealFileCard: async () => ({ revealed: true }),
      },
      theme: "light",
      shadowMode: "open",
    });
    try {
      await new Promise((r) => setTimeout(r, 35));
      assert.equal(resolveAttempts, 1, "首次扫描应尝试解析文件卡片");
      assert.equal(resp.querySelectorAll('[data-gb-file-card="1"]').length, 0, "瞬态失败后保留原块");
      // 模拟断开再重连 -> 瞬态失败缓存应被清除并自动重试成功
      serviceOnline = false;
      await ov.refresh(false);
      serviceOnline = true;
      transientFail = false;
      await ov.refresh(false);
      await new Promise((r) => setTimeout(r, 35));
      assert.equal(resolveAttempts, 2, "重连后瞬态失败块必须重试（不得永久污染 failedFileCardsCache）");
      assert.equal(resp.querySelectorAll('[data-gb-file-card="1"]').length, 1, "重试成功后应渲染文件卡片");
      assert.equal(cb.getAttribute("data-gb-file-cards-hidden"), "1");
      // 验证卸载时清理注入的文件卡片并恢复原代码块可见
      ov.destroy();
      assert.equal(doc.querySelectorAll('[data-gb-file-cards="1"]').length, 0, "destroyOverlay 应移除注入的文件卡片容器");
      assert.equal(cb.getAttribute("data-gb-file-cards-hidden"), null, "destroyOverlay 应移除隐藏标记恢复原块");
      // 验证注入的 style 不含无条件 prefers-color-scheme:dark
      const overlaySrc = fs.readFileSync(path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), "src/overlay_page_styles.js"), "utf8");
      assert.ok(!overlaySrc.includes("@media (prefers-color-scheme:dark){.gb-file-card-btn"), "文件卡片深色样式不得无条件绑定 OS prefers-color-scheme:dark");
    } finally {
      ov.destroy();
      globalThis.document = prevDoc;
      globalThis.location = prevLoc;
      globalThis.window = prevWin;
    }
  }

  // 22F. nextSig（chatSession / service.origin / capabilities）、refreshAll 合并防丢、
  //      syncPolicySelection null 重置、解绑工作区、失败不乐观错位、sibling fallback、hasSentConnectorInChat 防误判
  {
    const composer = new MockElement("div", { "data-gemini-bridge-composer": "1" });
    composer._rect = { left: 260, top: 640, width: 760, height: 96, right: 1020, bottom: 736 };
    const plainUserTurn = new MockElement("user-query", {}, "请问 Gemini Bridge 怎么安装？");
    const doc = makeDoc(plainUserTurn, composer);
    const prevDoc = globalThis.document;
    const prevLoc = globalThis.location;
    const prevWin = globalThis.window;
    globalThis.document = doc;
    globalThis.location = { pathname: "/app/sig-chat", href: "https://gemini.google.com/app/sig-chat", origin: "https://gemini.google.com" };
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

    const dashCalls = [];
    const projCalls = [];
    let currentOrigin = "https://old-origin.trycloudflare.com";
    let sessions = [];
    let failNextProjectSave = false;
    let dashDelayMs = 0;

    const ov = mountGeminiBridgeOverlay({
      transport: {
        mode: "extension",
        defaultConnectorName: "Gemini Bridge",
        getDashboard: async (opts) => {
          dashCalls.push(opts ?? null);
          if (dashDelayMs > 0) await new Promise((r) => setTimeout(r, dashDelayMs));
          return {
            service: { state: "ready", origin: currentOrigin },
            enforcement: "active",
            registry: "ready",
            capabilities: {
              command: true,
              workspaceAdd: true,
              sessionTickets: true,
              sessionModes: true,
              sessionProjects: true,
            },
            connections: [
              { id: "conn_2", label: "Sibling B" },
              { id: "conn_1", label: "Sibling A" },
            ],
            projects: [
              { id: "alpha", path: "/tmp/alpha", isDefault: true, tasks: [] },
              { id: "beta", path: "/tmp/beta", isDefault: false, tasks: [] },
            ],
            plugins: [],
            policies: [],
            pendingCount: 0,
            activeCalls: [],
            lastToolCall: null,
            ownerNotes: [],
            chatSessions: sessions.map((s) => ({ ...s })),
          };
        },
        listApprovals: async () => ({ items: [] }),
        listActivity: async () => ({ items: [], nextCursor: null }),
        setSessionProject: async (cid, chatPath, project) => {
          projCalls.push({ cid, chatPath, project });
          if (failNextProjectSave) {
            failNextProjectSave = false;
            throw new Error("backend busy");
          }
          const row = sessions.find((s) => s.cid === cid && s.path === chatPath);
          if (row) {
            row.project = project;
            row.revision += 1;
          }
          return row;
        },
      },
      theme: "dark",
      shadowMode: "open",
    });

    try {
      await new Promise((r) => setTimeout(r, 35));
      const bottomShadow = doc.querySelector('[data-gemini-bridge-host="bottom"]')._shadow;
      const topShadow = doc.querySelector('[data-gemini-bridge-host="top"]')._shadow;

      // 1) dashboard.get 应传入 chatPath
      assert.equal(dashCalls[0], "/app/sig-chat", "聊天页 dashboard.get 必须传入 chatPath");

      // 2) 普通文本提及 "Gemini Bridge" 不得误判为已激活
      const actBtn = bottomShadow.querySelector('[data-action="activate-connector"]');
      assert.equal(actBtn?.getAttribute("data-activated"), "false", "普通文本提到 Gemini Bridge 不应误翻为已激活");

      // 3) 兄弟连接 conn_1 拥有会话行（当前选中 conn_2）+ 静默刷新：nextSig 必须感知 chatSessions 变化并渲染 beta + 只读角标
      sessions = [{ cid: "conn_1", path: "/app/sig-chat", mode: "readonly", project: "beta", revision: 2 }];
      currentOrigin = "https://new-origin.trycloudflare.com";
      await ov.refresh(false);
      await new Promise((r) => setTimeout(r, 25));
      const settingsBtn = bottomShadow.querySelector('[data-action="open-settings"]');
      assert.ok(settingsBtn?.textContent.includes("beta"), "sibling fallback + nextSig 应自动同步 beta 工作区");
      assert.ok(settingsBtn?.textContent.includes("只读"), "nextSig 应自动同步会话只读角标");

      // 4) 点击解绑（跟随全局默认）但后端报错 -> 不得乐观错位，仍保持 beta
      ov.openDrawer("settings");
      topShadow.querySelector(".gb-proj-trigger").click();
      const unbindFailBtn = topShadow.querySelector('[data-action="unbind-session-project"]');
      assert.ok(unbindFailBtn, "已绑定工作区的会话下拉菜单应提供「跟随全局默认」解绑选项");
      failNextProjectSave = true;
      unbindFailBtn.click();
      await new Promise((r) => setTimeout(r, 35));
      assert.deepEqual(projCalls[0], { cid: "conn_1", chatPath: "/app/sig-chat", project: null }, "应向实际拥有会话的 sibling cid 发送解绑请求");
      assert.ok(
        bottomShadow.querySelector('[data-action="open-settings"]')?.textContent.includes("beta"),
        "setSessionProject 失败时不得乐观错位，仍应显示 beta"
      );

      // 5) 再次点击解绑成功 -> serverSessionProject 由 beta 重置为 null，syncPolicySelection 必须切回默认 alpha
      topShadow.querySelector(".gb-proj-trigger").click();
      topShadow.querySelector('[data-action="unbind-session-project"]').click();
      await new Promise((r) => setTimeout(r, 35));
      assert.ok(
        bottomShadow.querySelector('[data-action="open-settings"]')?.textContent.includes("alpha"),
        "同一会话 project 由 beta 重置为 null 后必须自动回退全局默认 alpha"
      );

      // 6) refreshAll 并发合并：慢请求 #1 在途时触发 #2，不得丢弃 #2
      dashDelayMs = 40;
      const p1 = ov.refresh(false);
      sessions[0].project = "beta";
      sessions[0].revision += 1;
      dashDelayMs = 0;
      const p2 = ov.refresh(false);
      await Promise.all([p1, p2]);
      await new Promise((r) => setTimeout(r, 20));
      assert.ok(
        bottomShadow.querySelector('[data-action="open-settings"]')?.textContent.includes("beta"),
        "在途刷新期间触发的后续刷新必须合并执行而非丢弃"
      );
    } finally {
      ov.destroy();
      globalThis.document = prevDoc;
      globalThis.location = prevLoc;
      globalThis.window = prevWin;
    }
  }

  // 22G. i18n.js 在 gemini.google.com 不篡改 document.documentElement.lang + client/panel/preview 静态回归校验
  {
    const prevDoc = globalThis.document;
    const prevLoc = globalThis.location;
    globalThis.document = { documentElement: { lang: "en-US" } };
    globalThis.location = { hostname: "gemini.google.com", pathname: "/app/123" };
    try {
      setUiLangPref("zh-CN", { persistLocal: false, silent: true });
      assert.equal(globalThis.document.documentElement.lang, "en-US", "在 gemini.google.com 上 setLangPref 不得覆盖页面 <html lang>");
      syncLangFromDashboard({ pref: "en", effective: "en" });
      assert.equal(globalThis.document.documentElement.lang, "en-US", "在 gemini.google.com 上 syncLangFromDashboard 不得覆盖页面 <html lang>");
    } finally {
      globalThis.document = prevDoc;
      globalThis.location = prevLoc;
      setUiLangPref("zh-CN", { persistLocal: false, silent: true });
    }

    const srcDir = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), "src");
    const clientSrc = fs.readFileSync(path.join(srcDir, "client.js"), "utf8");
    assert.ok(clientSrc.includes("if (!IS_LIVE) throw") && !clientSrc.includes("if (!IS_EXTENSION) throw"), "client.js revealPath 应使用 !IS_LIVE 守卫以支持桌面伴侣");
    assert.ok(clientSrc.includes("enqueueNote(text, mode = \"note\", cid = \"*\", options = {})"), "client.js enqueueNote 应透传 options");
    const panelSrc = fs.readFileSync(path.join(srcDir, "panel.js"), "utf8");
    assert.ok(panelSrc.includes('enqueueNote(text, state.noteMode, state.noteCid || "*", { scope: "global" })'), "panel.js 应传 { scope: \"global\" }");
    assert.ok(panelSrc.includes("info?.tunnelWarning"), "panel.js 应渲染 desktop tunnelWarning 横幅");
    assert.ok(panelSrc.includes("if (document.hidden || state.loading) return;"), "panel.js ensureRunningPoll 应守卫 document.hidden 与 state.loading");
    const previewSrc = fs.readFileSync(path.join(srcDir, "preview.js"), "utf8");
    for (const stub of ["removeWorkspace", "stopCall", "chatTicket", "resolveFileCard", "revealFileCard", "setLanguage", "checkUpdate"]) {
      assert.ok(previewSrc.includes(`${stub}:`), `preview.js 应包含 ${stub} transport stub`);
    }
    const previewHtml = fs.readFileSync(path.join(srcDir, "preview.html"), "utf8");
    assert.ok(!previewHtml.includes("Chat | Task | Bridge"), "preview.html 应更新旧版首页按钮文案");
  }

  // 22H. 配对 Gemini 网页引导：展示「关联应用 → 自定义」精确菜单路径与直达链接（侧边栏 + 页内灵动岛，中/英双语）
  {
    const pairState = {
      transportError: null,
      dashboard: {
        service: { state: "ready", origin: "https://demo.trycloudflare.com/" },
        enforcement: "active",
        connections: [],
      },
    };
    const localOnlyState = {
      transportError: null,
      dashboard: {
        service: { state: "ready", origin: "http://127.0.0.1:47645" },
        enforcement: "active",
        connections: [],
      },
    };

    const prevDoc = globalThis.document;
    const prevLoc = globalThis.location;
    const prevWin = globalThis.window;
    const doc = makeDoc();
    globalThis.document = doc;
    globalThis.location = { pathname: "/app/pair-guide" };
    const pill = new MockElement("div", { class: "text-input-field" });
    doc.body.append(pill);

    let ov = null;
    try {
      // 侧边栏/桌面 renderSetupGuide（zh-CN）
      setUiLangPref("zh-CN", { persistLocal: false, silent: true });
      const zhCard = renderSetupGuide(pairState, { onRefreshAll() {} });
      const zhStep1 = zhCard.querySelectorAll(".setup-step")[0];
      assert.ok(zhStep1?.textContent.includes("左侧边栏 → 更多/设置 → 关联应用 → 自定义"), "中文配对步骤 1 应包含完整菜单路径");
      assert.ok(zhStep1?.textContent.includes("请刷新当前 Gemini 网页"), "中文配对步骤 1 应提醒添加或修改后刷新当前 Gemini 网页");
      assert.equal(zhStep1?.querySelector(".setup-cmd")?.textContent, "https://demo.trycloudflare.com/mcp");
      const zhLink = zhStep1?.querySelector(".setup-link-btn");
      assert.ok(zhLink, "中文配对步骤 1 应渲染直达关联应用链接按钮");
      assert.equal(zhLink.tagName, "A");
      assert.equal(zhLink.getAttribute("href"), "https://gemini.google.com/apps");
      assert.equal(zhLink.getAttribute("target"), "_blank");
      assert.equal(zhLink.getAttribute("rel"), "noopener noreferrer");
      assert.equal(zhLink.textContent, "打开关联应用 ↗");

      const zhLocalCard = renderSetupGuide(localOnlyState, { onRefreshAll() {} });
      assert.equal(zhLocalCard.querySelector(".setup-link-btn"), null, "纯本地模式不应在步骤 1 渲染关联应用直达按钮");
      assert.ok(zhLocalCard.textContent.includes("关联应用 → 自定义"), "纯本地模式方式 B 应提示关联应用路径");
      assert.ok(zhLocalCard.textContent.includes("请刷新当前 Gemini 网页"), "中文纯本地模式方式 B 应提醒刷新当前 Gemini 网页");

      // 侧边栏/桌面 renderSetupGuide（en）
      setUiLangPref("en", { persistLocal: false, silent: true });
      const enCard = renderSetupGuide(pairState, { onRefreshAll() {} });
      const enStep1 = enCard.querySelectorAll(".setup-step")[0];
      assert.ok(
        enStep1?.textContent.includes("Left sidebar → More / Settings → Connected Apps → Custom"),
        "英文配对步骤 1 应包含完整菜单路径"
      );
      assert.ok(
        enStep1?.textContent.includes("refresh this Gemini page"),
        "英文配对步骤 1 应提醒添加或修改后刷新当前 Gemini 网页"
      );
      const enLink = enStep1?.querySelector(".setup-link-btn");
      assert.ok(enLink, "英文配对步骤 1 应渲染直达 Connected Apps 链接按钮");
      assert.equal(enLink.tagName, "A");
      assert.equal(enLink.getAttribute("href"), "https://gemini.google.com/apps");
      assert.equal(enLink.getAttribute("target"), "_blank");
      assert.equal(enLink.getAttribute("rel"), "noopener noreferrer");
      assert.equal(enLink.textContent, "Open Connected Apps ↗");

      const enLocalCard = renderSetupGuide(localOnlyState, { onRefreshAll() {} });
      assert.equal(enLocalCard.querySelector(".setup-link-btn"), null, "英文纯本地模式不应在步骤 1 渲染直达按钮");
      assert.ok(enLocalCard.textContent.includes("Connected Apps → Custom"), "英文纯本地模式方式 B 应提示 Connected Apps 路径");
      assert.ok(enLocalCard.textContent.includes("refresh this Gemini page"), "英文纯本地模式方式 B 应提醒刷新当前 Gemini 网页");

      // 页内灵动岛 overlay 配对抽屉（zh-CN + en）
      setUiLangPref("zh-CN", { persistLocal: false, silent: true });
      ov = mountGeminiBridgeOverlay({
        shadowMode: "open",
        transport: {
          mode: "extension",
          getDashboard: async () => ({
            service: { state: "ready", version: "0.2.2", port: 47645, origin: "https://demo.trycloudflare.com" },
            enforcement: "active",
            projects: [],
            connections: [],
            policies: [],
            plugins: [],
            pendingCount: 0,
            activeCalls: [],
            lastToolCall: null,
          }),
          listApprovals: async () => ({ items: [] }),
          listActivity: async () => ({ items: [], nextCursor: null }),
        },
      });
      await new Promise((r) => setTimeout(r, 35));
      ov.openDrawer("setup");
      const topShadow = doc.querySelector('[data-gemini-bridge-host="top"]')._shadow;
      const ovZhStep1 = topShadow.querySelectorAll(".gb-setup-step")[0];
      assert.ok(
        ovZhStep1?.textContent.includes("左侧边栏 → 更多/设置 → 关联应用 → 自定义"),
        "灵动岛中文配对抽屉步骤 1 应包含完整菜单路径"
      );
      assert.ok(
        ovZhStep1?.textContent.includes("请刷新当前 Gemini 网页"),
        "灵动岛中文配对抽屉步骤 1 应提醒添加或修改后刷新当前 Gemini 网页"
      );
      const ovZhLink = ovZhStep1?.querySelector(".gb-setup-link");
      assert.ok(ovZhLink, "灵动岛中文配对抽屉步骤 1 应渲染直达链接");
      assert.equal(ovZhLink.tagName, "A");
      assert.equal(ovZhLink.getAttribute("href"), "https://gemini.google.com/apps");
      assert.equal(ovZhLink.getAttribute("target"), "_blank");
      assert.equal(ovZhLink.getAttribute("rel"), "noopener noreferrer");
      assert.equal(ovZhLink.textContent, "打开关联应用 ↗");

      setUiLangPref("en", { persistLocal: false, silent: false });
      await new Promise((r) => setTimeout(r, 20));
      const ovEnStep1 = topShadow.querySelectorAll(".gb-setup-step")[0];
      assert.ok(
        ovEnStep1?.textContent.includes("Left sidebar → More / Settings → Connected Apps → Custom"),
        "灵动岛英文配对抽屉步骤 1 应包含完整菜单路径"
      );
      assert.ok(
        ovEnStep1?.textContent.includes("refresh this Gemini page"),
        "灵动岛英文配对抽屉步骤 1 应提醒添加或修改后刷新当前 Gemini 网页"
      );
      const ovEnLink = ovEnStep1?.querySelector(".gb-setup-link");
      assert.ok(ovEnLink, "灵动岛英文配对抽屉步骤 1 应渲染直达链接");
      assert.equal(ovEnLink.tagName, "A");
      assert.equal(ovEnLink.getAttribute("href"), "https://gemini.google.com/apps");
      assert.equal(ovEnLink.getAttribute("target"), "_blank");
      assert.equal(ovEnLink.getAttribute("rel"), "noopener noreferrer");
      assert.equal(ovEnLink.textContent, "Open Connected Apps ↗");
    } finally {
      ov?.destroy();
      globalThis.document = prevDoc;
      globalThis.location = prevLoc;
      globalThis.window = prevWin;
      setUiLangPref("zh-CN", { persistLocal: false, silent: true });
    }
  }

  // 22I. 「核对 Gemini 连接名称」弹窗：补充重加 MCP 路径、公网 /mcp 复制行与关联应用直达链接（含无公网 origin 兜底）
  {
    const prevDoc = globalThis.document;
    const prevLoc = globalThis.location;
    const prevWin = globalThis.window;
    const prevNavDesc = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    let copiedText = "";
    Object.defineProperty(globalThis, "navigator", {
      value: {
        clipboard: {
          writeText: async (text) => {
            copiedText = String(text);
          },
        },
      },
      configurable: true,
    });

    const makeReaddMentionScene = (menuLabels) => {
      const doc = makeDoc();
      globalThis.document = doc;
      globalThis.location = { pathname: "/app/readd-modal" };
      const pill = new MockElement("div", { "data-gemini-bridge-composer": "1" });
      pill._rect = { left: 320, top: 760, width: 760, height: 64, right: 1080, bottom: 824 };
      const editor = new MockElement("textarea", { "aria-label": "为 Gemini 输入提示" });
      editor.value = "";
      editor._rect = { left: 360, top: 770, width: 620, height: 40, right: 980, bottom: 810 };
      pill.append(editor);
      doc.body.children[0].append(pill);
      let menuEl = null;
      editor.addEventListener("input", () => {
        if (/^@(?:\s|$)/.test(String(editor.value || "")) && !menuEl) {
          menuEl = new MockElement("div", { role: "menu" });
          menuEl._rect = { left: 360, top: 420, width: 320, height: 280, right: 680, bottom: 700 };
          for (const label of menuLabels) {
            const item = new MockElement("div", { role: "menuitem", "aria-label": label }, label);
            item._rect = { left: 420, top: 360, width: 280, height: 34, right: 700, bottom: 394 };
            menuEl.append(item);
          }
          doc.body.append(menuEl);
        }
      });
      return { doc, pill, editor };
    };

    let ovPublic = null;
    let ovLocal = null;
    try {
      // 场景 1：存在公网 https:// origin -> 展示 /mcp 复制行 + 精确路径 + 打开关联应用 ↗（中/英双语）
      setUiLangPref("zh-CN", { persistLocal: false, silent: true });
      const scene1 = makeReaddMentionScene(["Gmail, Email", "Google Keep, Notes"]);
      ovPublic = mountGeminiBridgeOverlay({
        shadowMode: "open",
        transport: {
          mode: "extension",
          getDashboard: async () => ({
            service: { state: "ready", version: "0.2.2", port: 47645, origin: "https://readd-demo.trycloudflare.com/" },
            enforcement: "active",
            projects: [{ id: "demo", path: "/workspace/demo", tasks: [], isDefault: true }],
            connections: [{ id: "conn-1", label: "Gemini · demo" }],
            policies: [],
            plugins: [],
            pendingCount: 0,
            activeCalls: [],
            lastToolCall: null,
          }),
          listApprovals: async () => ({ items: [] }),
          listActivity: async () => ({ items: [], nextCursor: null }),
        },
      });
      await new Promise((r) => setTimeout(r, 35));
      const res1 = await ovPublic.activateConnector();
      assert.equal(res1.status, "not_found");

      const top1 = scene1.doc.querySelector('[data-gemini-bridge-host="top"]')._shadow;
      const picker1 = top1.querySelector('[data-card="connector-picker"]');
      assert.ok(picker1, "未找到连接时应弹出「核对 Gemini 连接名称」卡片");
      assert.ok(picker1.textContent.includes("核对 Gemini 连接名称"));
      const readd1 = picker1.querySelector('[data-section="connector-readd"]');
      assert.ok(readd1, "弹窗应包含重新添加 MCP 引导区块");
      assert.equal(
        readd1.querySelector(".gb-connector-readd-title")?.textContent,
        "没添加过 MCP？",
        "中文重加引导标题应为「没添加过 MCP？」"
      );
      assert.ok(
        readd1.textContent.includes("左侧边栏 → 更多/设置 → 关联应用 → 自定义"),
        "中文引导区块应包含精确菜单路径"
      );
      assert.equal(
        readd1.querySelector('[data-field="connector-readd-refresh-hint"]')?.textContent,
        "添加或修改完成后，请刷新当前 Gemini 网页再试。",
        "中文引导区块应明确提醒添加或修改完成后刷新当前 Gemini 网页"
      );
      const urlCode1 = readd1.querySelector('[data-field="connector-readd-url"]');
      assert.equal(urlCode1?.textContent, "https://readd-demo.trycloudflare.com/mcp");
      const copyBtn1 = readd1.querySelector('[data-action="copy-connector-mcp-url"]');
      assert.ok(copyBtn1, "有公网 origin 时应渲染复制按钮");
      copyBtn1.click();
      await new Promise((r) => setTimeout(r, 15));
      assert.equal(copiedText, "https://readd-demo.trycloudflare.com/mcp", "点击复制应写入当前 /mcp 链接");
      assert.equal(copyBtn1.textContent, "已复制", "复制成功后按钮应显示已复制反馈");
      const link1 = readd1.querySelector(".gb-setup-link");
      assert.ok(link1, "应渲染打开关联应用直达链接");
      assert.equal(link1.tagName, "A");
      assert.equal(link1.getAttribute("href"), "https://gemini.google.com/apps");
      assert.equal(link1.getAttribute("target"), "_blank");
      assert.equal(link1.getAttribute("rel"), "noopener noreferrer");
      assert.equal(link1.textContent, "打开关联应用 ↗");

      // 切换英文验证双语对齐
      setUiLangPref("en", { persistLocal: false, silent: false });
      await new Promise((r) => setTimeout(r, 20));
      const readdEn = top1.querySelector('[data-section="connector-readd"]');
      assert.equal(
        readdEn?.querySelector(".gb-connector-readd-title")?.textContent,
        "Haven't added the MCP yet?",
        "英文重加引导标题应与中文对齐"
      );
      assert.ok(
        readdEn?.textContent.includes("Left sidebar → More / Settings → Connected Apps → Custom"),
        "英文引导区块应包含精确菜单路径"
      );
      assert.equal(
        readdEn?.querySelector('[data-field="connector-readd-refresh-hint"]')?.textContent,
        "After adding or updating it, refresh this Gemini page and try again.",
        "英文引导区块应明确提醒添加或修改后刷新当前 Gemini 网页"
      );
      assert.equal(readdEn?.querySelector('[data-field="connector-readd-url"]')?.textContent, "https://readd-demo.trycloudflare.com/mcp");
      const linkEn = readdEn?.querySelector(".gb-setup-link");
      assert.equal(linkEn?.getAttribute("href"), "https://gemini.google.com/apps");
      assert.equal(linkEn?.textContent, "Open Connected Apps ↗");

      ovPublic.destroy();
      ovPublic = null;

      // 场景 2：无公网 https:// origin（仅本地 http://127.0.0.1）-> 优雅降级，不渲染 /mcp 复制行，仍保留路径说明与关联应用直达链接
      setUiLangPref("zh-CN", { persistLocal: false, silent: true });
      const scene2 = makeReaddMentionScene(["Gmail, Email"]);
      ovLocal = mountGeminiBridgeOverlay({
        shadowMode: "open",
        transport: {
          mode: "extension",
          getDashboard: async () => ({
            service: { state: "ready", version: "0.2.2", port: 47645, origin: "http://127.0.0.1:47645" },
            enforcement: "active",
            projects: [{ id: "demo", path: "/workspace/demo", tasks: [], isDefault: true }],
            connections: [{ id: "conn-1", label: "Gemini · demo" }],
            policies: [],
            plugins: [],
            pendingCount: 0,
            activeCalls: [],
            lastToolCall: null,
          }),
          listApprovals: async () => ({ items: [] }),
          listActivity: async () => ({ items: [], nextCursor: null }),
        },
      });
      await new Promise((r) => setTimeout(r, 35));
      const res2 = await ovLocal.activateConnector();
      assert.equal(res2.status, "not_found");
      const top2 = scene2.doc.querySelector('[data-gemini-bridge-host="top"]')._shadow;
      const readd2 = top2.querySelector('[data-section="connector-readd"]');
      assert.ok(readd2, "无公网 origin 时仍应渲染引导区块");
      assert.equal(readd2.querySelector('[data-field="connector-readd-url"]'), null, "非 https origin 不应显示 /mcp 链接行");
      assert.equal(readd2.querySelector('[data-action="copy-connector-mcp-url"]'), null, "非 https origin 不应显示复制按钮");
      assert.ok(readd2.textContent.includes("左侧边栏 → 更多/设置 → 关联应用 → 自定义"), "无公网 origin 仍应展示菜单路径");
      assert.equal(
        readd2.querySelector('[data-field="connector-readd-refresh-hint"]')?.textContent,
        "添加或修改完成后，请刷新当前 Gemini 网页再试。",
        "无公网 origin 时也应展示刷新提醒"
      );
      const link2 = readd2.querySelector(".gb-setup-link");
      assert.ok(link2, "无公网 origin 仍应保留打开关联应用直达链接");
      assert.equal(link2.getAttribute("href"), "https://gemini.google.com/apps");
    } finally {
      ovPublic?.destroy();
      ovLocal?.destroy();
      if (prevNavDesc) Object.defineProperty(globalThis, "navigator", prevNavDesc);
      else delete globalThis.navigator;
      globalThis.document = prevDoc;
      globalThis.location = prevLoc;
      globalThis.window = prevWin;
      setUiLangPref("zh-CN", { persistLocal: false, silent: true });
    }
  }

  // 22J. Extension context invalidated. 友好刷新提示（不落入 3 步安装引导，灵动岛胶囊 + 抽屉刷新按钮均绑定 location.reload）
  {
    assert.equal(isExtensionContextInvalidated("Extension context invalidated."), true);
    assert.equal(isExtensionContextInvalidated(new Error("Extension context invalidated.")), true);
    assert.equal(isExtensionContextInvalidated("Context invalidated"), true);
    assert.equal(isExtensionContextInvalidated("Specified native messaging host not found."), false);
    assert.equal(isExtensionContextInvalidated(null), false);

    const prevDoc = globalThis.document;
    const prevLoc = globalThis.location;
    const prevWin = globalThis.window;
    const doc = makeDoc();
    let reloadCount = 0;
    globalThis.document = doc;
    globalThis.location = {
      pathname: "/app/context-invalidated",
      reload() {
        reloadCount += 1;
      },
    };
    const pill = new MockElement("div", { class: "text-input-field" });
    doc.body.append(pill);

    let ov = null;
    try {
      setUiLangPref("zh-CN", { persistLocal: false, silent: true });
      ov = mountGeminiBridgeOverlay({
        shadowMode: "open",
        transport: {
          mode: "extension",
          getDashboard: async () => {
            throw new Error("Extension context invalidated.");
          },
          listApprovals: async () => ({ items: [] }),
          listActivity: async () => ({ items: [], nextCursor: null }),
        },
      });
      await new Promise((r) => setTimeout(r, 35));

      const bottomShadow = doc.querySelector('[data-gemini-bridge-host="bottom"]')._shadow;
      const topShadow = doc.querySelector('[data-gemini-bridge-host="top"]')._shadow;

      // 灵动岛胶囊：显示「需刷新」与「刷新页面」按钮，不显示误导性的「连接本机」/「未连接」
      const dot = bottomShadow.querySelector(".gb-dot");
      assert.equal(dot?.getAttribute("data-s"), "reload", "上下文失效时状态点应为 reload 态");
      assert.ok(bottomShadow.textContent.includes("需刷新"), "灵动岛状态应提示需刷新");
      assert.ok(!bottomShadow.textContent.includes("连接本机"), "上下文失效时不得误导显示「连接本机」");
      assert.ok(!bottomShadow.textContent.includes("未连接"), "上下文失效时不得误导显示「未连接」");
      const barReloadBtn = bottomShadow.querySelector('[data-action="reload-page"]');
      assert.ok(barReloadBtn, "灵动岛应渲染直接刷新页面按钮");
      assert.ok(barReloadBtn.textContent.includes("刷新页面"));
      barReloadBtn.click();
      assert.equal(reloadCount, 1, "点击灵动岛刷新按钮应调用 globalThis.location.reload()");

      // 打开 setup 抽屉：显示友好刷新卡片，绝不落入 3 步安装命令引导
      ov.openDrawer("setup");
      const reloadCard = topShadow.querySelector('[data-mode="context-invalidated"]');
      assert.ok(reloadCard, "setup 抽屉应渲染 context-invalidated 友好刷新卡片");
      assert.equal(topShadow.querySelectorAll(".gb-setup-step").length, 0, "不得渲染 3 步安装引导步骤");
      assert.ok(topShadow.textContent.includes("扩展已更新或重新加载"));
      assert.ok(
        topShadow.textContent.includes("当前 Gemini 页面仍停留在旧版扩展上下文，刷新页面即可自动重新连接，无需重新安装。")
      );
      assert.ok(!topShadow.textContent.includes("gemini-bridge tunnel"), "不得出现安装命令");
      const drawerReloadBtn = reloadCard.querySelector('[data-action="reload-page"]');
      assert.ok(drawerReloadBtn, "刷新卡片应包含「刷新页面」主按钮");
      assert.equal(drawerReloadBtn.textContent, "刷新页面");
      drawerReloadBtn.click();
      assert.equal(reloadCount, 2, "点击抽屉「刷新页面」按钮应调用 globalThis.location.reload()");

      // 切换英文校验双语渲染与按钮绑定
      setUiLangPref("en", { persistLocal: false, silent: false });
      await new Promise((r) => setTimeout(r, 20));
      assert.ok(bottomShadow.textContent.includes("Reload needed"));
      assert.ok(!bottomShadow.textContent.includes("Connect local"));
      const enReloadCard = topShadow.querySelector('[data-mode="context-invalidated"]');
      assert.ok(enReloadCard);
      assert.ok(enReloadCard.textContent.includes("Extension Updated or Reloaded"));
      assert.ok(
        enReloadCard.textContent.includes(
          "This Gemini tab is still running an older extension context. Reload this page to reconnect—no reinstall needed."
        )
      );
      const enReloadBtn = enReloadCard.querySelector('[data-action="reload-page"]');
      assert.equal(enReloadBtn?.textContent, "Reload Page");
      enReloadBtn.click();
      assert.equal(reloadCount, 3, "英文模式下点击 Reload Page 也应调用 globalThis.location.reload()");
    } finally {
      ov?.destroy();
      globalThis.document = prevDoc;
      globalThis.location = prevLoc;
      globalThis.window = prevWin;
      setUiLangPref("zh-CN", { persistLocal: false, silent: true });
    }
  }

  // Whole-disk access (drive-root switch): second confirmation, disable toggle, and add-workspace retry prompt
  {
    const prevDoc = globalThis.document;
    const prevLoc = globalThis.location;
    const prevWin = globalThis.window;
    const doc = makeDoc();
    globalThis.document = doc;
    globalThis.location = { pathname: "/app/drive-roots-test", reload() {} };
    const pill = new MockElement("div", { class: "text-input-field" });
    doc.body.append(pill);

    let driveAllowed = false;
    let locked = false;
    const setCalls = [];
    const addCalls = [];
    const makeDash = () => {
      const projects = [
        { id: "demo", path: "D:\\demo", tasks: [], isDefault: true, driveRootDisabled: false },
        { id: "drive-d", path: "D:\\", tasks: [], isDefault: false, driveRoot: true, driveRootDisabled: !driveAllowed },
      ];
      return {
        service: { state: "ready", version: "0.2.3", port: 47645 },
        registry: "ready",
        enforcement: "active",
        driveRootsAllowed: driveAllowed,
        driveRootsLocked: locked,
        capabilities: { command: true, workspaceAdd: true, workspaceRemove: true },
        projects,
        plugins: [],
        connections: ["conn_ws", "second", "third"].map(id => ({ id, label: id })),
        policies: projects.map((p) => ({
          projectId: p.id,
          revision: 1,
          policy: {
            connectionId: "conn_ws",
            read: "allow",
            write: "ask",
            delete: "deny",
            push: "deny",
            power: "deny",
            command: "ask",
            commandAllowPrefixes: [],
            tasks: {},
            plugins: {},
          },
        })),
        pendingCount: 0,
        activeCalls: [],
        lastToolCall: null,
      };
    };

    let ov = null;
    try {
      setUiLangPref("en", { persistLocal: false, silent: true });
      ov = mountGeminiBridgeOverlay({
        shadowMode: "open",
        transport: {
          mode: "extension",
          getDashboard: async () => makeDash(),
          listApprovals: async () => ({ items: [] }),
          listActivity: async () => ({ items: [], nextCursor: null }),
          setDriveRoots: async (allowed) => {
            setCalls.push(Boolean(allowed));
            if (!locked) driveAllowed = Boolean(allowed);
            return { driveRootsAllowed: driveAllowed, driveRootsLocked: locked };
          },
          addWorkspace: async (path, name, makeDefault) => {
            addCalls.push({ path, name, makeDefault });
            if (!driveAllowed && path === "E:\\") {
              const err = new Error("Drive-root workspaces are disabled.");
              err.code = "drive_root_disabled";
              throw err;
            }
            return { id: name || "drive-e", path, tasks: [], isDefault: Boolean(makeDefault) };
          },
        },
      });
      await new Promise((r) => setTimeout(r, 35));

      const topShadow = doc.querySelector('[data-gemini-bridge-host="top"]')._shadow;
      ov.openDrawer("settings");
      await new Promise((r) => setTimeout(r, 15));

      // Open project menu to verify disabled badge on drive-root project
      const projMenuBtn = topShadow.querySelector(".gb-proj-trigger");
      assert.ok(projMenuBtn, "project menu trigger should exist");
      projMenuBtn.click();
      assert.ok(
        topShadow.textContent.includes("Disabled (whole-disk access off)"),
        "disabled drive-root project should render disabled badge"
      );

      // Expand advanced settings
      const moreBtn = topShadow.querySelector(".gb-more-toggle");
      assert.ok(moreBtn, "advanced settings toggle should exist");
      moreBtn.click();

      const driveSection = topShadow.querySelector('[data-section="drive-roots"]');
      assert.ok(driveSection, "drive-roots section should render inside advanced settings");
      const toggle = driveSection.querySelector('[role="switch"]');
      assert.equal(toggle?.getAttribute("aria-checked"), "false");

      // Repainting the permissions drawer must not lose the user's position.
      topShadow.querySelector(".gb-drawer-body").scrollTop = 137;
      // Enabling requires second confirmation
      toggle.click();
      assert.equal(topShadow.querySelector(".gb-drawer-body").scrollTop, 137);
      assert.deepEqual(setCalls, [], "first click must show confirmation without toggling yet");
      assert.ok(topShadow.textContent.includes("Desktop, Documents and Downloads"));
      for (const fn of doc._listeners.get("keydown")) fn({ key: "Escape", target: doc.body });
      assert.equal(topShadow.querySelector('[data-action="confirm-drive-roots"]'), null);
      const driveToggle = (container) => container.querySelector('[data-section="drive-roots"]').querySelector('[role="switch"]');
      driveToggle(topShadow).click();
      const confirmBtn = topShadow.querySelector('[data-action="confirm-drive-roots"]');
      assert.ok(confirmBtn, "confirmation button should appear");
      confirmBtn.click();
      await new Promise((r) => setTimeout(r, 25));
      assert.deepEqual(setCalls, [true], "confirming should call setDriveRoots(true)");
      assert.equal(
        topShadow.querySelector('[data-section="drive-roots"]')?.querySelector('[role="switch"]')?.getAttribute("aria-checked"),
        "true"
      );

      // Disabling applies directly without confirmation
      topShadow.querySelector('[data-section="drive-roots"]').querySelector('[role="switch"]').click();
      await new Promise((r) => setTimeout(r, 25));
      assert.deepEqual(setCalls, [true, false], "turning off should call setDriveRoots(false) directly");

      // Adding a drive root while disabled prompts to allow and retries automatically
      const submitRoot = async () => {
        if (!topShadow.querySelector('[data-action="open-workspace-add"]')) {
          topShadow.querySelector(".gb-proj-trigger").click();
        }
        topShadow.querySelector('[data-action="open-workspace-add"]').click();
        const wsForm = topShadow.querySelector(".gb-ws-box");
        const pathInput = wsForm.querySelector('[data-field="workspace-path"]');
        pathInput.value = "E:\\";
        pathInput.dispatchEvent({ type: "input", target: pathInput });
        wsForm.dispatchEvent({ type: "submit", target: wsForm, preventDefault() {}, stopPropagation() {} });
        await new Promise((r) => setTimeout(r, 25));
      };
      await submitRoot();
      const promptBox = topShadow.querySelector('[data-role="drive-roots-prompt"]');
      assert.ok(promptBox, "drive_root_disabled should render allow-and-add prompt");
      promptBox.querySelector('[data-action="allow-drive-roots-add"]').click();
      await new Promise((r) => setTimeout(r, 35));
      assert.deepEqual(setCalls, [true, false, true], "allow-and-add should enable drive roots");
      assert.equal(addCalls.length, 2, "allow-and-add should retry addWorkspace after enabling");
      assert.deepEqual(addCalls[1], addCalls[0]);
      await submitRoot();
      assert.equal(addCalls.length, 3, "already enabled: one request and no extra approval");
      assert.deepEqual(setCalls, [true, false, true]);
      assert.equal(topShadow.querySelector('[data-role="drive-roots-prompt"]'), null);

      // The environment changed between showing the switch and committing a change.
      locked = true;
      driveToggle(topShadow).click();
      await new Promise((r) => setTimeout(r, 25));
      assert.equal(driveToggle(topShadow).getAttribute("aria-checked"), "true");
      assert.equal(driveToggle(topShadow).disabled, true);
      assert.ok(topShadow.textContent.includes("GEMINI_BRIDGE_ALLOW_DRIVE_ROOTS"));
      assert.ok(!topShadow.textContent.includes("Whole-disk access disabled"));

      const panel = doc.createElement("div");
      const panelState = { dashboard: makeDash() };
      const changes = [];
      const draw = () => renderOverviewPanel(panel, panelState, { onSetDriveRoots: (allowed) => changes.push(allowed) });
      draw();
      assert.equal(driveToggle(panel).disabled, true);
      locked = driveAllowed = false;
      panelState.dashboard = makeDash();
      draw();
      assert.ok(panel.textContent.includes("Disabled (whole-disk access off)"));
      driveToggle(panel).click();
      assert.deepEqual(changes, []);
      panel.querySelector('[data-action="confirm-drive-roots"]').click();
      assert.deepEqual(changes, [true]);
      delete panelState.dashboard.driveRootsAllowed;
      draw();
      assert.equal(panel.querySelector('[data-section="drive-roots"]'), null, "old hosts have no switch");
    } finally {
      ov?.destroy();
      globalThis.document = prevDoc;
      globalThis.location = prevLoc;
      globalThis.window = prevWin;
      setUiLangPref("zh-CN", { persistLocal: false, silent: true });
    }
  }
}
