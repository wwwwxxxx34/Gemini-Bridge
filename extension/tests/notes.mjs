import assert from "node:assert/strict";
import { MockWorkbenchBackend } from "../src/mock_fixtures.js";
import { renderOwnerNotesSection } from "../src/renderers.js";
import { mountGeminiBridgeOverlay } from "../src/bridge_overlay.js";
import { MockElement, makeDoc } from "./dom.mjs";

// ============================================================
// 10. owner_notes（中途插话）：Mock 后端、侧栏渲染与页内浮层抽屉回归
// ============================================================
{
  const mock = new MockWorkbenchBackend("pending");
  const initialDash = await mock.getDashboard();
  assert.ok(Array.isArray(initialDash.ownerNotes), "getDashboard 应始终返回 ownerNotes 数组");

  const { note: n1 } = await mock.enqueueNote("先别改 README", "note", "*");
  assert.equal(n1.mode, "note");
  assert.equal(n1.status, "queued");
  const { note: n2 } = await mock.enqueueNote("停下，先改接口", "steer", "conn_gemini_web");
  assert.equal(n2.mode, "steer");
  assert.equal(n2.status, "queued");
  const dashAfter = await mock.getDashboard();
  assert.equal(dashAfter.ownerNotes.length, 2);
  assert.equal(dashAfter.ownerNotes[0].id, n2.id);

  const cancelled = await mock.cancelNote(n1.id);
  assert.equal(cancelled.note?.status, "cancelled");
  const cancelledAgain = await mock.cancelNote(n1.id);
  assert.equal(cancelledAgain.note, null, "非 queued 状态的插话不可重复撤回");

  // 10B：侧栏 renderOwnerNotesSection 渲染与回调
  const doc = makeDoc();
  globalThis.document = doc;
  let drafted = "测试补充";
  let currentMode = "note";
  let enqueuedCount = 0;
  const cancelledIds = [];
  const section = renderOwnerNotesSection(
    {
      dashboard: {
        connections: [
          { id: "conn_1", label: "Gemini Web" },
          { id: "conn_2", label: "Gemini Desktop" },
        ],
        ownerNotes: [
          { id: "note_q", cid: "*", text: "等下再写", mode: "steer", status: "queued", createdAt: new Date().toISOString(), deliveredAt: null, deliveredTool: null },
          { id: "note_d", cid: "conn_1", text: "已送达的说明", mode: "note", status: "delivered", createdAt: new Date().toISOString(), deliveredAt: new Date().toISOString(), deliveredTool: "read_file" },
        ],
      },
      noteDraft: drafted,
      noteMode: currentMode,
      noteCid: "*",
      noteSubmitting: false,
      cancellingNoteIds: new Set(),
    },
    {
      onNoteDraftChange: (v) => { drafted = v; },
      onNoteModeChange: (m) => { currentMode = m; },
      onNoteCidChange: () => {},
      onEnqueueNote: () => { enqueuedCount += 1; },
      onCancelNote: (id) => { cancelledIds.push(id); },
    }
  );
  assert.ok(section.textContent.includes("中途插话"));
  assert.ok(section.textContent.includes("排队中 1"));
  assert.ok(section.textContent.includes("已送达"));
  const sendBtn = section.querySelector('[data-action="note-send"]');
  assert.ok(sendBtn && !sendBtn.disabled);
  sendBtn.click();
  assert.equal(enqueuedCount, 1);
  const cancelBtns = section.querySelectorAll('[data-action="note-cancel"]');
  assert.equal(cancelBtns.length, 1, "仅排队中（queued）的插话应展示撤回按钮");
  cancelBtns[0].click();
  assert.deepEqual(cancelledIds, ["note_q"]);

  // 10C：页内浮层 bridge_overlay.js 插话按钮、抽屉发送与撤回
  const composer = new MockElement("div", { "data-gemini-bridge-composer": "1" });
  composer._rect = { left: 260, top: 640, width: 760, height: 96, right: 1020, bottom: 736 };
  const ovDoc = makeDoc(composer);
  globalThis.document = ovDoc;
  globalThis.window = {
    innerWidth: 1280,
    innerHeight: 800,
    location: { origin: "https://gemini.google.com", pathname: "/app/chat-notes" },
    addEventListener() {},
    removeEventListener() {},
  };

  const liveNotes = [
    { id: "ov_1", cid: "*", text: "初始排队转向", mode: "steer", status: "queued", createdAt: new Date().toISOString(), deliveredAt: null, deliveredTool: null },
  ];
  const enqueuedPayloads = [];
  const cancelledOvIds = [];
  let nextDashboardRead;
  const ovDash = {
    service: { state: "ready" },
    enforcement: "active",
    registry: "ready",
    capabilities: { command: true, workspaceAdd: true, pathReveal: true },
    connections: [{ id: "conn_1", label: "Gemini Web" }],
    projects: [{ id: "demo", path: "/tmp/demo", isDefault: true, tasks: [] }],
    plugins: [],
    policies: [],
    pendingCount: 0,
    activeCalls: [],
    lastToolCall: null,
    get ownerNotes() { return liveNotes; },
  };
  const overlay = mountGeminiBridgeOverlay({
    transport: {
      mode: "extension",
      browserKind: "firefox",
      getDashboard: async () => {
        nextDashboardRead?.();
        return { ...ovDash, ownerNotes: liveNotes.map((n) => ({ ...n })) };
      },
      listApprovals: async () => ({ items: [] }),
      listActivity: async () => ({ items: [], nextCursor: null }),
      saveProjectPolicy: async () => ({}),
      decideApproval: async () => ({}),
      enqueueNote: async (text, mode, cid, options = {}) => {
        enqueuedPayloads.push({ text, mode, cid, ...(options?.scope ? { scope: options.scope } : {}), ...(options?.sessionPath ? { sessionPath: options.sessionPath } : {}) });
        const item = { id: "ov_2", cid, text, mode, status: "queued", scope: options?.scope || "global", sessionPath: options?.sessionPath || null, createdAt: new Date().toISOString(), deliveredAt: null, deliveredTool: null };
        liveNotes.unshift(item);
        return { note: item };
      },
      cancelNote: async (id) => {
        cancelledOvIds.push(id);
        const target = liveNotes.find((n) => n.id === id && n.status === "queued");
        if (target) target.status = "cancelled";
        return { note: target ?? null };
      },
    },
    theme: "dark",
    shadowMode: "open",
  });
  await new Promise((r) => setTimeout(r, 30));

  const bottomShadow = ovDoc.querySelector('[data-gemini-bridge-host="bottom"]')?._shadow;
  const topShadow = ovDoc.querySelector('[data-gemini-bridge-host="top"]')?._shadow;
  assert.ok(bottomShadow && topShadow, "应成功挂载浮层顶/底 Shadow DOM");

  const openNotesBtn = bottomShadow.querySelector('[data-action="open-notes"]');
  assert.ok(openNotesBtn, "底部条应显示「插话」图标按钮");
  assert.ok(openNotesBtn.textContent.includes("1"), "有 1 条排队插话时按钮应显示数量");
  assert.equal(openNotesBtn.getAttribute("data-tone"), "warn", "排队中含转向指令时按钮应高亮 warn 态");

  openNotesBtn.click();
  await new Promise((r) => setTimeout(r, 20));
  const steerSeg = topShadow.querySelectorAll(".gb-notes-seg-btn").find((b) => b.getAttribute("data-mode") === "steer");
  assert.equal(steerSeg, undefined, "插话抽屉应已移除转向打断切换按钮");
  const hintEl = topShadow.querySelector(".gb-notes-hint");
  assert.ok(hintEl?.textContent.includes("Ctrl+Enter"), "插话提示文案应提醒用户可通过 Ctrl+Enter 快捷发送");

  const noteInput = topShadow.querySelector('[data-gb-note-input="1"]');
  const ovSendBtn = topShadow.querySelector('[data-action="gb-note-send"]');
  noteInput.value = "先停一下，别动构建脚本";
  noteInput.dispatchEvent({ type: "input" });
  ovSendBtn.click();
  await new Promise((r) => setTimeout(r, 25));
  assert.deepEqual(enqueuedPayloads, [{ text: "先停一下，别动构建脚本", mode: "note", cid: "*", scope: "global" }]);

  const ovCancelBtn = topShadow.querySelectorAll('[data-action="gb-note-cancel"]').find((b) => b.getAttribute("data-note-id") === "ov_1");
  assert.ok(ovCancelBtn, "排队中的旧插话应提供撤回按钮");
  ovCancelBtn.click();
  await new Promise((r) => setTimeout(r, 25));
  assert.deepEqual(cancelledOvIds, ["ov_1"]);

  // An external native writer changes only ownerNotes while the drawer stays open.
  liveNotes.unshift(
    { ...liveNotes[0], id: "other_sess", status: "queued", mode: "note", scope: "session", sessionPath: "/app/other-chat", from: "owner", text: "其他会话的私有留言" },
    { ...liveNotes[0], id: "external", status: "queued", mode: "note", scope: "global", from: "codex", text: "[Codex 完成] 已验证" }
  );
  await new Promise((resolve) => { nextDashboardRead = resolve; });
  await new Promise((resolve) => setImmediate(resolve));
  const notesListEl = topShadow.querySelector(".gb-notes-list");
  assert.ok(notesListEl.textContent.includes("[Codex 完成] 已验证"));
  assert.ok(notesListEl.querySelector('[data-sender="codex"]')?.textContent.includes("codex"), "外部智能体留言应展示来源署名徽章");
  assert.ok(!notesListEl.textContent.includes("其他会话的私有留言"), "其他会话的 session 作用域留言不应串台到当前会话列表");

  // 绑定当前会话后默认以 scope="session" 发送并附带 sessionPath
  ovDash.chatSessions = [{ cid: "conn_1", path: globalThis.location.pathname, mode: "inherit" }];
  overlay.refresh(false);
  await new Promise((r) => setTimeout(r, 25));
  const sessScopeBtn = topShadow.querySelector('[data-scope="session"]');
  assert.equal(sessScopeBtn?.getAttribute("aria-pressed"), "true", "已绑定会话时默认应选中「本会话」投递范围");
  const noteInput2 = topShadow.querySelector('[data-gb-note-input="1"]');
  const ovSendBtn2 = topShadow.querySelector('[data-action="gb-note-send"]');
  noteInput2.value = "只发给本会话";
  noteInput2.dispatchEvent({ type: "input" });
  ovSendBtn2.click();
  await new Promise((r) => setTimeout(r, 25));
  assert.deepEqual(enqueuedPayloads.at(-1), {
    text: "只发给本会话",
    mode: "note",
    cid: "conn_1",
    scope: "session",
    sessionPath: globalThis.location.pathname,
  });

  // 在 Gemini 输入框内按 Ctrl+Enter 应直接作为插话发送并清空输入框，不触发普通发信
  const quickEditor = new MockElement("div", { contenteditable: "true", role: "textbox" }, "快捷键插话测试");
  composer.append(quickEditor);
  let ctrlEnterPrevented = false;
  let ctrlEnterStopped = false;
  const ctrlEnterEv = {
    type: "keydown",
    key: "Enter",
    ctrlKey: true,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    isComposing: false,
    target: quickEditor,
    composedPath: () => [quickEditor, composer, ovDoc.body],
    preventDefault: () => { ctrlEnterPrevented = true; },
    stopPropagation: () => { ctrlEnterStopped = true; },
    stopImmediatePropagation: () => { ctrlEnterStopped = true; },
  };
  for (const fn of [...(ovDoc._listeners.get("keydown") ?? [])]) fn(ctrlEnterEv);
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(ctrlEnterPrevented, true, "输入框内 Ctrl+Enter 应拦截原生回车事件");
  assert.equal(ctrlEnterStopped, true, "输入框内 Ctrl+Enter 应阻止事件冒泡至 Gemini 网页");
  assert.deepEqual(enqueuedPayloads.at(-1), {
    text: "快捷键插话测试",
    mode: "note",
    cid: "conn_1",
    scope: "session",
    sessionPath: globalThis.location.pathname,
  });
  assert.equal(quickEditor.textContent, "", "Ctrl+Enter 发送成功后应清空 Gemini 输入框");

  overlay.destroy();
}
