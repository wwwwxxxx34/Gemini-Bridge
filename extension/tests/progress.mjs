import assert from "node:assert/strict";
import { mountGeminiBridgeOverlay } from "../src/bridge_overlay.js";
import { clearFallbackTurnProgressStore, pruneTurnStore } from "../src/turn_progress.js";
import { MockElement, makeDoc } from "./dom.mjs";

// ============================================================
// 30. progressUpdates：按轮次隔离、三态独立切换、工具混排、持久化回挂与 LRU 淘汰
// ============================================================
{
  clearFallbackTurnProgressStore();
  const composer = new MockElement("div", { "data-gemini-bridge-composer": "1" });
  composer._rect = { left: 260, top: 640, width: 760, height: 96, right: 1020, bottom: 736 };
  const pDoc = makeDoc(composer);
  const userQ1 = new MockElement("user-query", {}, "帮我排查前端进度卡并补齐单测");
  const modelResp1 = new MockElement("model-response", { "aria-busy": "true" });
  modelResp1._rect = { left: 260, top: 180, width: 760, height: 120, right: 1020, bottom: 300 };
  const msgContent1 = new MockElement("message-content", {}, "正在生成第 1 轮正式回复…");
  modelResp1.append(msgContent1);
  pDoc.body.append(userQ1, modelResp1);

  globalThis.document = pDoc;
  globalThis.location = { origin: "https://gemini.google.com", pathname: "/app/chat-progress" };
  globalThis.window = {
    innerWidth: 1280,
    innerHeight: 800,
    location: globalThis.location,
    addEventListener() {},
    removeEventListener() {},
  };

  // 共享存储桩：模拟 browser.storage.local / chrome.storage.local 跨刷新持久化
  const fakeStorageMap = new Map();
  const fakeTurnStorage = {
    async get(key) {
      return fakeStorageMap.has(key) ? JSON.parse(JSON.stringify(fakeStorageMap.get(key))) : null;
    },
    async set(key, value) {
      fakeStorageMap.set(key, JSON.parse(JSON.stringify(value)));
    },
  };

  const baseNow = Date.now();
  const t1_p1 = new Date(baseNow - 18000).toISOString();
  const t1_read1 = new Date(baseNow - 16000).toISOString();
  const t1_read2 = new Date(baseNow - 15000).toISOString();
  const t1_edit = new Date(baseNow - 12000).toISOString();
  const t1_p2 = new Date(baseNow - 8000).toISOString();
  const t1_runStart = new Date(baseNow - 5000).toISOString();

  let liveProgress = [
    {
      id: "prog_2",
      cid: "conn_1",
      projectId: "demo",
      sessionPath: "/app/chat-progress",
      stage: "edit",
      step: "2/3",
      summary: "正在写入实时进度回归测试",
      plan: [
        { item: "补齐后端单测", status: "done" },
        { item: "补齐前端回归", status: "in_progress" },
      ],
      needAttention: true,
      createdAt: t1_p2,
    },
    {
      id: "prog_other",
      cid: "conn_1",
      projectId: "demo",
      sessionPath: "/app/other-chat",
      stage: "verify",
      step: "1/1",
      summary: "其他会话的进度不应串台",
      plan: [],
      needAttention: false,
      createdAt: t1_p2,
    },
    {
      id: "prog_1",
      cid: "conn_1",
      projectId: "demo",
      sessionPath: "/app/chat-progress",
      stage: "plan",
      step: "1/3",
      summary: "已确认改动清单",
      plan: [],
      needAttention: false,
      createdAt: t1_p1,
    },
  ];
  let liveActiveCalls = [
    {
      id: "call_run_1",
      action: "run_command",
      projectId: "demo",
      sessionPath: "/app/chat-progress",
      startedAt: t1_runStart,
      summary: "node extension/test_frontend.mjs",
    },
    {
      id: "call_ignored_prog",
      action: "report_progress",
      projectId: "demo",
      sessionPath: "/app/chat-progress",
      startedAt: t1_runStart,
    },
  ];
  let liveActivities = [
    {
      id: "act_edit_1",
      action: "apply_patch",
      actionLabel: "局部修改文件",
      status: "succeeded",
      projectId: "demo",
      sessionPath: "/app/chat-progress",
      createdAt: t1_edit,
      summary: "修改 /tmp/demo/extension/src/bridge_overlay.js",
    },
    {
      id: "act_ignored_status",
      action: "approval_status",
      actionLabel: "查询审批状态",
      status: "succeeded",
      projectId: "demo",
      sessionPath: "/app/chat-progress",
      createdAt: t1_edit,
      summary: "内部控制调用应被过滤",
    },
    {
      id: "act_read_2",
      action: "read_lines",
      actionLabel: "按行读取",
      status: "succeeded",
      projectId: "demo",
      sessionPath: "/app/chat-progress",
      createdAt: t1_read2,
      summary: "读取 /tmp/demo/extension/src/turn_progress.js",
    },
    {
      id: "act_read_1",
      action: "read_file",
      actionLabel: "读取文件",
      status: "succeeded",
      projectId: "demo",
      sessionPath: "/app/chat-progress",
      createdAt: t1_read1,
      summary: "读取 /tmp/demo/extension/build.mjs",
    },
  ];

  const makeTransport = () => ({
    mode: "extension",
    browserKind: "firefox",
    turnProgressStorage: fakeTurnStorage,
    turnProgressFinishDebounceMs: 30,
    getDashboard: async () => ({
      service: { state: "ready" },
      enforcement: "active",
      registry: "ready",
      capabilities: { command: true, workspaceAdd: true, pathReveal: true, progressUpdates: true },
      connections: [{ id: "conn_1", label: "Gemini Web" }],
      projects: [{ id: "demo", path: "/tmp/demo", isDefault: true, tasks: [] }],
      plugins: [],
      policies: [],
      pendingCount: 0,
      activeCalls: liveActiveCalls.map((c) => ({ ...c })),
      lastToolCall: null,
      ownerNotes: [],
      chatSessions: [{ cid: "conn_1", path: "/app/chat-progress", mode: "inherit" }],
      progressUpdates: liveProgress.map((p) => ({ ...p })),
    }),
    listApprovals: async () => ({ items: [] }),
    listActivity: async () => ({ items: liveActivities.map((a) => ({ ...a })), nextCursor: null }),
    saveProjectPolicy: async () => ({}),
    decideApproval: async () => ({}),
    enqueueNote: async () => ({}),
    cancelNote: async () => ({}),
  });

  const overlay = mountGeminiBridgeOverlay({
    transport: makeTransport(),
    theme: "dark",
    shadowMode: "open",
  });
  await new Promise((r) => setTimeout(r, 40));

  const bottomShadow = pDoc.querySelector('[data-gemini-bridge-host="bottom"]')?._shadow;
  const topShadow = pDoc.querySelector('[data-gemini-bridge-host="top"]')?._shadow;
  assert.ok(bottomShadow && topShadow, "progressUpdates 测试应成功挂载浮层");

  // 1) 生成中：进度区挂载在 message-content 内部首行，默认「中途对话」与「步骤清单」双展开
  const inlineCard1 = modelResp1.querySelector('[data-gb-inline-progress="1"]');
  assert.ok(inlineCard1, "应在当前 Gemini 回复容器内渲染内联中途消息区");
  assert.equal(msgContent1.children[0], inlineCard1, "进度区应挂载在 message-content 内部首行以对齐正文列");
  assert.equal(inlineCard1.getAttribute("data-progress-id"), "prog_2");
  assert.equal(inlineCard1.getAttribute("data-attention"), "true");
  assert.equal(inlineCard1.getAttribute("data-live"), "true");
  assert.equal(inlineCard1.getAttribute("data-conv-open"), "true", "生成过程中中途对话应默认展开");
  assert.equal(inlineCard1.getAttribute("data-steps-open"), "true", "生成过程中步骤清单应默认展开");
  assert.ok(inlineCard1.textContent.includes("来自 Gemini 的中途消息"), "必须明确标示来自 Gemini 的中途消息");
  assert.ok(inlineCard1.textContent.includes("1/2 步"), "步骤胶囊应显示已完成/总步数");
  assert.ok(!inlineCard1.textContent.includes("其他会话的进度不应串台"), "不应串台其他会话的进度");

  // 1b) 工具调用混排与内部控制调用过滤、连续只读折叠、点击展开详情
  const convList1 = inlineCard1.querySelector(".gb-inline-progress-conv-list");
  assert.ok(convList1, "应存在中途对话与工具时间线列表");
  // 顺序应为：prog_1 (msg) -> [act_read_1 + act_read_2 分组] -> act_edit_1 -> prog_2 (msg) -> call_run_1 (running)
  assert.equal(convList1.children.length, 5, "同轮消息与工具应按时间戳穿插并归并连续只读项");
  assert.ok(convList1.children[0].textContent.includes("已确认改动清单"), "第 1 项应为较早中途消息");
  assert.equal(convList1.children[1].getAttribute("data-tool-group"), "1", "第 2 项应为连续 2 个只读工具的紧凑分组");
  assert.ok(convList1.children[1].textContent.includes("已查阅 2 个只读项"));
  assert.equal(convList1.children[2].getAttribute("data-tool-id"), "act_edit_1", "第 3 项应为 apply_patch 单行条");
  assert.ok(convList1.children[2].textContent.includes("已修改 bridge_overlay.js"));
  assert.ok(convList1.children[3].textContent.includes("正在写入实时进度回归测试"), "第 4 项应为后续中途消息");
  assert.equal(convList1.children[4].getAttribute("data-tool-id"), "call_run_1", "第 5 项应为运行中的 run_command");
  assert.equal(convList1.children[4].getAttribute("data-status"), "running");
  assert.ok(!inlineCard1.textContent.includes("内部控制调用应被过滤"), "approval_status 与 report_progress 不应渲染为工具条");

  // 点击工具行平滑切换 data-open 与 aria-expanded，不破坏 DOM 引用
  const editToolRow = convList1.children[2];
  const editToolBtn = editToolRow.querySelector('[data-gb-inline-progress-tool-toggle="1"]');
  assert.equal(editToolRow.getAttribute("data-open"), "false");
  editToolBtn.click();
  assert.equal(editToolRow.getAttribute("data-open"), "true", "点击工具单行条应展开详情");
  assert.equal(editToolBtn.getAttribute("aria-expanded"), "true");

  // 2) 底栏与插话抽屉不再重复堆砌进度内容
  assert.ok(!bottomShadow.textContent.includes("正在写入实时进度回归测试"), "底栏胶囊不应再重复展示进度文案");
  const openNotesBtn = bottomShadow.querySelector('[data-action="open-notes"]');
  if (openNotesBtn) {
    openNotesBtn.click();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(topShadow.querySelector(".gb-progress-box"), null, "插话抽屉顶部不应再重复渲染进度卡");
  }

  // 3) 正式回复完成后（移除 aria-busy 且无 activeCalls）：经防抖确认后双自动折叠，并锁定真实 elapsedMs
  liveActiveCalls = [];
  liveActivities = [
    {
      id: "call_run_1",
      action: "run_command",
      actionLabel: "运行命令",
      status: "succeeded",
      projectId: "demo",
      sessionPath: "/app/chat-progress",
      createdAt: new Date().toISOString(),
      summary: "node extension/test_frontend.mjs",
    },
    ...liveActivities,
  ];
  modelResp1.removeAttribute("aria-busy");
  overlay.refresh(false);
  await new Promise((r) => setTimeout(r, 70));

  const card1AfterFinish = modelResp1.querySelector('[data-gb-inline-progress="1"]');
  assert.equal(card1AfterFinish.getAttribute("data-live"), "false");
  assert.equal(card1AfterFinish.getAttribute("data-conv-open"), "false", "完成后中途对话应自动折叠（态 1）");
  assert.equal(card1AfterFinish.getAttribute("data-steps-open"), "false", "完成后步骤清单应自动折叠（态 1）");
  assert.ok(card1AfterFinish.textContent.includes("用时"), "完成后顶栏应锁定真实耗时");

  const convToggleBtn1 = card1AfterFinish.querySelector('[data-gb-inline-progress-conv-toggle="1"]');
  const stepsToggleBtn1 = card1AfterFinish.querySelector('[data-gb-inline-progress-steps-toggle="1"]');
  assert.ok(convToggleBtn1 && stepsToggleBtn1, "应分别存在对话折叠按钮与独立步骤胶囊按钮");

  // 态 2：只展开对话
  convToggleBtn1.click();
  assert.equal(card1AfterFinish.getAttribute("data-conv-open"), "true", "点击左侧按钮应展开中途对话（态 2）");
  assert.equal(card1AfterFinish.getAttribute("data-steps-open"), "false", "步骤清单应保持独立折叠");

  // 态 3：再点步骤胶囊，对话与步骤全展开
  stepsToggleBtn1.click();
  assert.equal(card1AfterFinish.getAttribute("data-conv-open"), "true");
  assert.equal(card1AfterFinish.getAttribute("data-steps-open"), "true", "点击步骤胶囊应独立展开步骤清单（态 3）");

  // 手动收起回态 1 以便验证第 2 轮启动时不串台
  convToggleBtn1.click();
  stepsToggleBtn1.click();
  assert.equal(card1AfterFinish.getAttribute("data-conv-open"), "false");
  assert.equal(card1AfterFinish.getAttribute("data-steps-open"), "false");

  // 4) 轮次隔离：发起第 2 轮，第 1 轮卡片稳固留在 modelResp1 上保持折叠，第 2 轮独立挂载到 modelResp2
  const userQ2 = new MockElement("user-query", {}, "再帮我更新 PROTOCOL.md 文档");
  const modelResp2 = new MockElement("model-response", { "aria-busy": "true" });
  modelResp2._rect = { left: 260, top: 340, width: 760, height: 120, right: 1020, bottom: 460 };
  const msgContent2 = new MockElement("message-content", {}, "正在生成第 2 轮回复…");
  modelResp2.append(msgContent2);
  pDoc.body.append(userQ2, modelResp2);

  const t2_p1 = new Date(Date.now() + 50).toISOString();
  liveProgress = [
    {
      id: "prog_turn2_1",
      cid: "conn_1",
      projectId: "demo",
      sessionPath: "/app/chat-progress",
      stage: "verify",
      step: "1/1",
      summary: "第 2 轮正在补充协议文档说明",
      plan: [{ item: "更新 PROTOCOL.md", status: "in_progress" }],
      needAttention: false,
      createdAt: t2_p1,
    },
    ...liveProgress,
  ];
  overlay.refresh(false);
  await new Promise((r) => setTimeout(r, 40));

  const card1Pinned = modelResp1.querySelector('[data-gb-inline-progress="1"]');
  const card2Live = modelResp2.querySelector('[data-gb-inline-progress="1"]');
  assert.ok(card1Pinned && card2Live, "第 1 轮与第 2 轮应各自独立挂载进度卡");
  assert.equal(card1Pinned.getAttribute("data-live"), "false", "第 1 轮应保持已完成状态");
  assert.equal(card1Pinned.getAttribute("data-conv-open"), "false", "第 1 轮应保持折叠");
  assert.ok(!card1Pinned.textContent.includes("第 2 轮正在补充协议文档说明"), "第 2 轮消息不应串台到第 1 轮");
  assert.equal(card2Live.getAttribute("data-live"), "true", "第 2 轮应处于执行中");
  assert.equal(card2Live.getAttribute("data-conv-open"), "true", "第 2 轮执行中应默认展开对话");
  assert.equal(card2Live.getAttribute("data-steps-open"), "true", "第 2 轮执行中应默认展开步骤");
  assert.ok(card2Live.textContent.includes("第 2 轮正在补充协议文档说明"));
  assert.ok(!card2Live.textContent.includes("已确认改动清单"), "第 1 轮消息不应串台到第 2 轮");

  // 结束第 2 轮，让两轮均持久化到 fakeTurnStorage
  modelResp2.removeAttribute("aria-busy");
  overlay.refresh(false);
  await new Promise((r) => setTimeout(r, 70));
  assert.equal(card2Live.getAttribute("data-live"), "false");
  assert.equal(card2Live.getAttribute("data-conv-open"), "false");

  // 5) 持久化回挂：模拟刷新页面（destroy + 重新 mount），后端已无实时 progressUpdates，历史两轮应依据 turnKey 准确回挂且默认双折叠
  overlay.destroy();
  assert.equal(pDoc.querySelectorAll('[data-gb-inline-progress="1"]').length, 0, "destroy 后应清理所有已挂载进度卡");

  liveProgress = [];
  liveActivities = [];
  liveActiveCalls = [];

  const overlayReloaded = mountGeminiBridgeOverlay({
    transport: makeTransport(),
    theme: "dark",
    shadowMode: "open",
  });
  await new Promise((r) => setTimeout(r, 50));

  const reCard1 = modelResp1.querySelector('[data-gb-inline-progress="1"]');
  const reCard2 = modelResp2.querySelector('[data-gb-inline-progress="1"]');
  assert.ok(reCard1 && reCard2, "刷新后两轮历史进度卡应按 turnKey 自动回挂到各自 model-response");
  assert.equal(reCard1.getAttribute("data-live"), "false");
  assert.equal(reCard1.getAttribute("data-conv-open"), "false", "刷新回挂后默认态 1（双折叠）");
  assert.equal(reCard1.getAttribute("data-steps-open"), "false");
  assert.ok(reCard1.textContent.includes("已确认改动清单"));
  assert.equal(reCard2.getAttribute("data-conv-open"), "false");
  assert.ok(reCard2.textContent.includes("第 2 轮正在补充协议文档说明"));
  overlayReloaded.destroy();

  // 6) 存储 LRU 淘汰（>30 聊天、>20 轮/聊天、>40 条/轮）与旧宿主缺失 progressUpdates 兼容
  const hugeChats = {};
  for (let c = 0; c < 35; c++) {
    const turns = [];
    for (let t = 0; t < 24; t++) {
      const tl = [];
      for (let m = 0; m < 45; m++) {
        tl.push({ id: `m_${m}`, type: "message", ts: 1000 + m * 10, summary: `消息 ${m}` });
      }
      turns.push({
        turnKey: `${t}:hash${t}`,
        turnIndex: t,
        queryHash: `hash${t}`,
        status: "finished",
        startedAt: 1000 + t * 1000,
        endedAt: 1500 + t * 1000,
        elapsedMs: 500,
        timeline: tl,
      });
    }
    hugeChats[`/app/chat-${c}`] = { updatedAt: 100000 + c * 100, turns };
  }
  const pruned = pruneTurnStore({ version: 1, chats: hugeChats });
  assert.equal(Object.keys(pruned.chats).length, 30, "LRU 应最多保留最近 30 个聊天");
  assert.equal(pruned.chats["/app/chat-0"], undefined, "最旧的聊天应被淘汰");
  assert.ok(pruned.chats["/app/chat-34"], "最新的聊天应被保留");
  assert.equal(pruned.chats["/app/chat-34"].turns.length, 20, "每个聊天最多保留最近 20 轮");
  assert.equal(pruned.chats["/app/chat-34"].turns[0].timeline.length, 40, "每轮最多保留 40 条时间线项");

  // 旧宿主缺少 progressUpdates 字段时不报错、不残留空节点
  const legacyResp = new MockElement("model-response", {});
  const legacyDoc = makeDoc(composer);
  legacyDoc.body.append(legacyResp);
  globalThis.document = legacyDoc;
  globalThis.location = { origin: "https://gemini.google.com", pathname: "/app/legacy-host" };
  const legacyOverlay = mountGeminiBridgeOverlay({
    transport: {
      ...makeTransport(),
      turnProgressStorage: { async get() { return null; }, async set() {} },
      getDashboard: async () => ({
        service: { state: "ready" },
        enforcement: "active",
        registry: "ready",
        capabilities: { command: true },
        connections: [{ id: "conn_1", label: "Gemini Web" }],
        projects: [{ id: "demo", path: "/tmp/demo", isDefault: true, tasks: [] }],
        plugins: [],
        policies: [],
        pendingCount: 0,
        activeCalls: [],
        lastToolCall: null,
      }),
    },
    theme: "dark",
    shadowMode: "open",
  });
  await new Promise((r) => setTimeout(r, 35));
  assert.equal(legacyDoc.querySelectorAll('[data-gb-inline-progress="1"]').length, 0, "旧宿主缺失 progressUpdates 时不残留空节点");
  legacyOverlay.destroy();

  // 7) 按需隐藏 Gemini 原生思考/步骤区：有自定义进度时隐藏且留退路，纯聊天与告警区不受影响，关闭开关或 destroy 时恢复
  const nativeDoc = makeDoc(composer);
  const chatQuery1 = new MockElement("user-query", { textContent: "普通纯聊天问题" });
  const chatResp1 = new MockElement("model-response", {});
  const chatNativeThoughts = new MockElement("model-thoughts", { textContent: "纯聊天的原生思考" });
  const chatMarkdown = new MockElement("message-content", { textContent: "纯聊天正文" });
  chatResp1.append(chatNativeThoughts, chatMarkdown);

  const taskQuery2 = new MockElement("user-query", { textContent: "帮我修改本地代码并运行测试" });
  const taskResp2 = new MockElement("model-response", { "aria-busy": "true" });
  const taskNativeHeader = new MockElement("div", { class: "thinking-header ng-star-inserted clickable", role: "button" }, "正在深入思考…");
  const taskNativeThoughts = new MockElement("div", { class: "thinking-collapsible ng-star-inserted ticker-mode" }, "原生任务步骤");
  const taskAlertThoughts = new MockElement("thoughts-container", {});
  taskAlertThoughts.append(new MockElement("div", { role: "alert", textContent: "官方重要提示" }));
  const taskMarkdown = new MockElement("message-content", { textContent: "任务回复正文" });
  taskResp2.append(taskNativeHeader, taskNativeThoughts, taskAlertThoughts, taskMarkdown);

  nativeDoc.body.append(chatQuery1, chatResp1, taskQuery2, taskResp2);
  globalThis.document = nativeDoc;
  globalThis.location = { origin: "https://gemini.google.com", pathname: "/app/native-replace-chat" };

  let nativeReplacePref = true;
  let nativeReplaceListener = null;
  const nativeNow = Date.now();
  const nativeOverlay = mountGeminiBridgeOverlay({
    transport: {
      ...makeTransport(),
      turnProgressStorage: { async get() { return null; }, async set() {} },
      replaceNativeSteps: true,
      getReplaceNativeSteps: async () => nativeReplacePref,
      setReplaceNativeSteps: async (v) => {
        nativeReplacePref = Boolean(v);
      },
      onReplaceNativeStepsChange: (fn) => {
        nativeReplaceListener = fn;
        return () => {
          nativeReplaceListener = null;
        };
      },
      getDashboard: async () => ({
        service: { state: "ready" },
        enforcement: "active",
        registry: "ready",
        capabilities: { command: true, progressUpdates: true },
        connections: [{ id: "conn_1", label: "Gemini Web" }],
        projects: [{ id: "demo", path: "/tmp/demo", isDefault: true, tasks: [] }],
        plugins: [],
        policies: [],
        pendingCount: 0,
        activeCalls: [],
        lastToolCall: null,
        progressUpdates: [
          {
            id: "np_1",
            sessionPath: "/app/native-replace-chat",
            stage: "edit",
            summary: "正在应用本地补丁",
            plan: [{ item: "修改文件", status: "in_progress" }],
            needAttention: false,
            createdAt: new Date(nativeNow - 1000).toISOString(),
          },
        ],
      }),
    },
    theme: "dark",
    shadowMode: "open",
  });
  await new Promise((r) => setTimeout(r, 50));

  assert.equal(chatNativeThoughts.getAttribute("data-gb-native-steps-hidden"), null, "纯聊天轮次无自定义进度，原生思考区必须保持原样可见");
  assert.equal(taskNativeHeader.getAttribute("data-gb-native-steps-hidden"), "1", "有自定义进度条的轮次应隐藏原生 .thinking-header");
  assert.equal(taskNativeThoughts.getAttribute("data-gb-native-steps-hidden"), "1", "有自定义进度条的轮次应隐藏原生 .thinking-collapsible");
  assert.equal(taskAlertThoughts.getAttribute("data-gb-native-steps-hidden"), null, "含 role=alert 官方提示的区块不得被隐藏");
  assert.ok(taskResp2.contains(taskNativeHeader) && taskResp2.contains(taskNativeThoughts), "只通过样式隐藏，绝不删除原生 DOM 节点");

  const taskCard = taskResp2.querySelector('[data-gb-inline-progress="1"]');
  const nativeToggleBtn = taskCard?.querySelector('[data-gb-inline-progress-native-toggle="1"]');
  assert.ok(nativeToggleBtn, "隐藏原生步骤后应显示「查看原生」切换按钮");
  assert.equal(nativeToggleBtn.getAttribute("aria-pressed"), "false");

  // 点击「查看原生」临时展开原生思考
  nativeToggleBtn.dispatchEvent({ type: "click" });
  assert.equal(taskNativeHeader.getAttribute("data-gb-native-steps-hidden"), null, "点击查看原生后应恢复 .thinking-header 显示");
  assert.equal(taskNativeThoughts.getAttribute("data-gb-native-steps-hidden"), null, "点击查看原生后应恢复原生思考显示");
  assert.equal(nativeToggleBtn.getAttribute("aria-pressed"), "true");

  // 再点一次恢复隐藏
  nativeToggleBtn.dispatchEvent({ type: "click" });
  assert.equal(taskNativeHeader.getAttribute("data-gb-native-steps-hidden"), "1", "再次点击后应重新隐藏 .thinking-header");
  assert.equal(taskNativeThoughts.getAttribute("data-gb-native-steps-hidden"), "1", "再次点击后应重新隐藏原生思考");
  assert.equal(nativeToggleBtn.getAttribute("aria-pressed"), "false");

  // 全局设置关闭「按需隐藏」后立即恢复原生并隐藏切换按钮
  nativeReplaceListener?.(false);
  assert.equal(taskNativeHeader.getAttribute("data-gb-native-steps-hidden"), null, "关闭全局开关后应立即恢复 .thinking-header 显示");
  assert.equal(taskNativeThoughts.getAttribute("data-gb-native-steps-hidden"), null, "关闭全局开关后应立即恢复原生思考显示");
  assert.equal(taskCard.querySelector('[data-gb-inline-progress-native-toggle="1"]'), null, "关闭全局开关后不应再显示单轮切换按钮");

  // 重新开启后再 destroy，验证 destroy 彻底清理隐藏属性
  nativeReplaceListener?.(true);
  assert.equal(taskNativeHeader.getAttribute("data-gb-native-steps-hidden"), "1");
  assert.equal(taskNativeThoughts.getAttribute("data-gb-native-steps-hidden"), "1");
  nativeOverlay.destroy();
  assert.equal(taskNativeHeader.getAttribute("data-gb-native-steps-hidden"), null, "destroy 后必须移除全部原生隐藏标记");
  assert.equal(taskNativeThoughts.getAttribute("data-gb-native-steps-hidden"), null, "destroy 后必须移除全部原生隐藏标记");
}
