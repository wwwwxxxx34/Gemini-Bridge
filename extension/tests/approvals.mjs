import assert from "node:assert/strict";
import { renderApprovalsPanel } from "../src/renderers.js";
import { mountGeminiBridgeOverlay } from "../src/bridge_overlay.js";
import { MockElement, makeDoc } from "./dom.mjs";

// ---------- 测试 4：页内控制台实跑（activeCalls -> lastToolCall 光晕状态机 + 抽屉暂停 + 自定义例外） ----------
{
  const composer = new MockElement("div", { "data-gemini-bridge-composer": "1" });
  composer._rect = { left: 320, top: 760, width: 720, height: 64, right: 1040, bottom: 824 };
  const doc = makeDoc(composer);
  const currentPath = globalThis.location.pathname;
  const otherPath = "/app/other-live-chat";
  const navigate = (pathname) => {
    globalThis.location.pathname = pathname;
    for (const listener of doc._listeners.get("transitionend")) listener();
  };

  let mockDash = {
    service: { state: "ready", version: "0.1.0", port: 47645 },
    enforcement: "active",
    mode: "local",
    plugins: [],
    connections: [{ id: "conn_1", label: "Gemini" }],
    projects: [{ id: "demo", path: "/tmp/demo", tasks: ["test"], isDefault: true }],
    policies: [
      {
        projectId: "demo",
        revision: 1,
        policy: {
          connectionId: "conn_1",
          read: "allow",
          write: "ask",
          delete: "allow",
          push: "deny",
          power: "deny",
          tasks: { test: "ask" },
          plugins: {},
        },
      },
    ],
    pendingCount: 0,
    activeCalls: [],
    lastToolCall: null,
  };

  let skipVal = false;
  const skipListeners = [];
  let mockApprovals = [];
  const decidedCalls = [];
  const stoppedCalls = [];
  const transport = {
    mode: "extension",
    getDashboard: async () => structuredClone(mockDash),
    listApprovals: async () => ({ items: structuredClone(mockApprovals) }),
    listActivity: async () => ({ items: [], nextCursor: null }),
    saveProjectPolicy: async () => ({}),
    decideApproval: async (id, decision) => {
      decidedCalls.push({ id, decision });
      return { id, status: "running" };
    },
    stopCall: async (id) => {
      stoppedCalls.push(id);
      return { id, status: "interrupted", stopped: true };
    },
    getSkipWebConsent: async () => skipVal,
    setSkipWebConsent: async (v) => {
      skipVal = Boolean(v);
      for (const fn of skipListeners) fn(skipVal);
    },
    onSkipWebConsentChange: (fn) => {
      skipListeners.push(fn);
      return () => {};
    },
  };

  let livePoll;
  const captureLivePoll = async (run) => {
    const originalSetTimeout = globalThis.setTimeout;
    globalThis.setTimeout = (callback, delay, ...args) => {
      if (delay === 850 || delay === 3000) {
        livePoll = { callback, delay };
        return;
      }
      return originalSetTimeout(callback, delay, ...args);
    };
    try {
      return await run();
    } finally {
      globalThis.setTimeout = originalSetTimeout;
    }
  };
  const overlay = await captureLivePoll(() => mountGeminiBridgeOverlay({ transport, shadowMode: "open" }));
  await new Promise((r) => setTimeout(r, 20));

  const getShell = () => {
    const bottomHost = globalThis.document.querySelector('[data-gemini-bridge-host="bottom"]');
    return bottomHost?._shadow?.querySelector(".gb-bar-shell");
  };

  // 4A. 初始空闲：光晕关闭 + 控制条精简展示项目名并在高亮色与 tooltip 保留「自定义 · 删除自动放行」
  let shell = getShell();
  assert.ok(shell, "应渲染控制条外框");
  assert.equal(shell.getAttribute("data-glow"), "off");
  const initSettingsBtn = shell.querySelector('[data-action="open-settings"]');
  assert.ok(initSettingsBtn, "应渲染项目权限设置按钮");
  assert.equal(initSettingsBtn.textContent.trim(), "demo", `控制条应仅精简显示项目名，实际: ${initSettingsBtn.textContent}`);
  assert.equal(initSettingsBtn.getAttribute("data-tone"), "auto", "存在高危自动放行例外时应高亮 auto 态");
  assert.ok(
    (initSettingsBtn.getAttribute("title") || "").includes("已自动放行：删除"),
    `悬停提示应保留完整自定义例外，实际: ${initSettingsBtn.getAttribute("title")}`
  );

  // 4B. 其他会话的调用不会点亮或加快本页轮询；同一个 ID 归入本页后，静默轮询会更新状态。
  const foreignCall = { id: "call_foreign", action: "run_command", sessionPath: otherPath, stoppable: true };
  const scopedCall = {
    id: "call_1",
    action: "read_project_files",
    projectId: "demo",
    summary: "src/bridge_overlay.js",
    startedAt: new Date().toISOString(),
    sessionPath: otherPath,
  };
  mockDash = {
    ...mockDash,
    activeCalls: [foreignCall, scopedCall],
  };
  await captureLivePoll(livePoll.callback);
  shell = getShell();
  assert.equal(livePoll.delay, 3000);
  assert.equal(shell.getAttribute("data-glow"), "off");
  assert.equal(shell.querySelector(".gb-bar-live"), null);
  assert.equal(shell.querySelector(".gb-stop-pill"), null);

  scopedCall.sessionPath = currentPath;
  await captureLivePoll(livePoll.callback);
  shell = getShell();
  assert.equal(livePoll.delay, 850);
  assert.equal(shell.getAttribute("data-glow"), "on");
  assert.equal(shell.getAttribute("data-calling"), "true");
  assert.equal(shell.getAttribute("data-glow-paused"), "false");
  assert.equal(shell.getAttribute("data-risk"), "normal");
  assert.ok(shell.textContent.includes("批量读取项目文件 · src/bridge_overlay.js"));
  assert.equal(shell.querySelector(".gb-stop-pill"), null, "其他会话可停止的调用不得抢占本页状态");

  // 4C. 打开抽屉：下方光晕切为暂停静止状态
  overlay.openDrawer("settings");
  shell = getShell();
  assert.equal(shell.getAttribute("data-glow"), "on");
  assert.equal(shell.getAttribute("data-glow-paused"), "true");

  // 4D. 只为当前会话完成的调用点亮余韵；切换会话时也不能带过去。
  const finishedCall = {
    id: "call_2",
    action: "delete_file",
    projectId: "demo",
    status: "succeeded",
    createdAt: new Date().toISOString(),
    sessionPath: otherPath,
  };
  mockDash = {
    ...mockDash,
    activeCalls: [],
    lastToolCall: finishedCall,
  };
  await captureLivePoll(livePoll.callback);
  assert.equal(getShell().getAttribute("data-calling"), "false");
  assert.equal(getShell().querySelector(".gb-bar-live"), null);

  finishedCall.sessionPath = currentPath;
  await captureLivePoll(livePoll.callback);
  shell = getShell();
  assert.equal(shell.getAttribute("data-glow"), "on");
  assert.equal(shell.getAttribute("data-risk"), "high");
  assert.ok(shell.textContent.includes("删除文件"));
  navigate(otherPath);
  assert.equal(getShell().getAttribute("data-glow"), "off");
  assert.equal(getShell().querySelector(".gb-bar-live"), null);
  navigate(currentPath);

  // 4E. 命令行审批卡分裂放行按钮：默认「允许同类 (npm)」，点箭头可切换至「允许所有命令」并正确提交决策
  mockDash = {
    ...mockDash,
    capabilities: { command: true },
    pendingCount: 1,
    activeCalls: [],
    lastToolCall: null,
  };
  mockApprovals = [
    {
      id: "apr_cmd_1",
      connectionId: "c1",
      source: "工作电脑",
      action: "run_command",
      projectId: "demo",
      command: "npm run dev -- --port 5173",
      cwd: "/workspace/demo",
      targets: ["/workspace/demo"],
      allowOptions: [
        { decision: "allow_similar", label: "允许同类 (npm)", hint: "仅本项目内自动放行 npm 命令", prefix: "npm" },
        { decision: "allow_all", label: "允许所有命令", hint: "本项目内所有命令行自动放行" },
      ],
      impact: "启动本地开发服务器",
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 300000).toISOString(),
      status: "pending",
    },
  ];
  await overlay.refresh(false);
  const topHost = globalThis.document.querySelector('[data-gemini-bridge-host="top"]');
  assert.ok(topHost?._shadow?.querySelector(".gb-source")?.textContent.includes("工作电脑"), "审批详情应显示连接名称");
  const getSplitMain = () => topHost?._shadow?.querySelector(".gb-split-main");
  const getSplitCaret = () => topHost?._shadow?.querySelector(".gb-split-caret");
  assert.ok(topHost?._shadow?.querySelector(".gb-cmd-code")?.textContent.includes("npm run dev"), "应高亮渲染命令行");
  assert.equal(getSplitMain()?.textContent, "允许同类 (npm)");
  assert.equal(getSplitMain()?.getAttribute("data-decision"), "allow_similar");

  // 展开分裂菜单并切换为「允许所有命令」
  getSplitCaret().click();
  const menuOpts = topHost._shadow.querySelectorAll(".gb-split-opt");
  assert.equal(menuOpts.length, 2, "分裂菜单应有 2 个放行范围选项");
  const allowAllOpt = menuOpts.find((o) => o.getAttribute("data-decision") === "allow_all");
  assert.ok(allowAllOpt);
  allowAllOpt.click();
  assert.equal(getSplitMain()?.textContent, "允许所有命令");
  assert.equal(getSplitMain()?.getAttribute("data-decision"), "allow_all");

  // 点击主按钮提交决策
  getSplitMain().click();
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(decidedCalls, [{ id: "apr_cmd_1", decision: "allow_all" }]);

  // 页内卡与控制面板使用同一份后端选项；旧后端缺少该字段时不能凭空增加「允许全部」。
  const panel = new MockElement("section");
  for (const [options, expected] of [
    [{}, ["允许一次", "拒绝"]],
    [{ allowOptions: [] }, ["允许一次", "拒绝"]],
    [{ allowOptions: [{ decision: "allow_all", label: "总是允许写入" }] }, ["允许一次", "总是允许写入", "拒绝"]],
  ]) {
    mockApprovals = [{ id: "apr_write", action: "write_file", projectId: "demo", status: "pending", ...options }];
    await overlay.refresh(false);
    renderApprovalsPanel(panel, { dashboard: mockDash, approvals: mockApprovals, decidingIds: new Set() }, {});
    for (const group of [topHost._shadow.querySelector(".gb-apr-actions"), panel.querySelector(".btn-group")]) {
      assert.deepEqual(group.querySelectorAll("button").map((button) => button.textContent), expected);
    }
  }

  // 4F. 灵动岛本机一键停止按钮：非 stoppable 调用不显示，stoppable: true 时显示并触发 stopCall(id)
  mockApprovals = [];
  mockDash = {
    ...mockDash,
    pendingCount: 0,
    activeCalls: [{ id: "call_read", action: "read_project_files", projectId: "demo", startedAt: new Date().toISOString() }],
  };
  await overlay.refresh(false);
  shell = getShell();
  assert.ok(shell.querySelector(".gb-bar-live")?.textContent.includes("批量读取项目文件"), "旧后端未绑定会话的调用仍应显示");
  assert.equal(shell.querySelector(".gb-stop-pill"), null, "不可停止调用不应渲染停止按钮");

  mockDash = {
    ...mockDash,
    activeCalls: [
      { id: "call_cmd", action: "run_command", projectId: "demo", stoppable: true, startedAt: new Date().toISOString() },
    ],
  };
  await overlay.refresh(false);
  shell = getShell();
  const stopBtn = shell.querySelector(".gb-stop-pill");
  assert.ok(stopBtn, "带 stoppable: true 的进行中调用应渲染灵动岛停止按钮");
  assert.ok(stopBtn.getAttribute("aria-label")?.includes("停止"));
  assert.ok(stopBtn.querySelector(".gb-stop-sq"), "紧凑停止按钮应包含红方块图标");
  stopBtn.click();
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(stoppedCalls, ["call_cmd"], "点击灵动岛停止按钮应通过 transport.stopCall(id) 终止目标调用");

  // 4G. 运行中审批卡按 approvalId 精准绑定停止按钮，并发多调用时不串扰误停
  navigate(otherPath);
  mockApprovals = [
    {
      id: "apr_run_self",
      connectionId: "c1",
      source: "Gemini",
      action: "run_command",
      projectId: "demo",
      command: "sleep 30",
      cwd: "/workspace/demo",
      targets: ["/workspace/demo"],
      impact: "执行长时间命令",
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 300000).toISOString(),
      status: "running",
    },
  ];
  mockDash = {
    ...mockDash,
    pendingCount: 1,
    activeCalls: [
      { id: "call_other", action: "run_command", projectId: "demo", stoppable: true, approvalId: "apr_other", startedAt: new Date().toISOString(), sessionPath: currentPath },
      { id: "call_self", action: "run_command", projectId: "demo", stoppable: true, approvalId: "apr_run_self", startedAt: new Date().toISOString(), sessionPath: currentPath },
    ],
  };
  await overlay.refresh(false);
  assert.equal(getShell().getAttribute("data-calling"), "false", "全局审批卡不能让其他会话调用点亮本页状态");
  assert.equal(getShell().querySelector(".gb-stop-pill"), null);
  const aprStopBtn = topHost?._shadow?.querySelector(".gb-apr-actions")?.querySelector(".gb-btn-danger");
  assert.ok(aprStopBtn, "运行中审批卡命中自身 approvalId 时应渲染停止按钮");
  aprStopBtn.click();
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(stoppedCalls, ["call_cmd", "call_self"], "审批卡停止按钮必须只停止自身 approvalId 对应的调用");

  // 无匹配 approvalId 时，运行中审批卡绝不能错绑其他调用的停止按钮
  mockDash = {
    ...mockDash,
    activeCalls: [
      { id: "call_other", action: "run_command", projectId: "demo", stoppable: true, approvalId: "apr_other", startedAt: new Date().toISOString(), sessionPath: currentPath },
    ],
  };
  await overlay.refresh(false);
  assert.equal(
    topHost?._shadow?.querySelector(".gb-apr-actions")?.querySelector(".gb-btn-danger") ?? null,
    null,
    "未匹配自身 approvalId 时不应错绑别人的停止按钮"
  );

  // 4H. 未绑定会话的完成信号仍可显示，并在切换会话后保留。
  mockApprovals = [];
  mockDash = {
    ...mockDash,
    pendingCount: 0,
    activeCalls: [],
    lastToolCall: { id: "unscoped_finish", action: "read_project_files", summary: "unscoped.txt", createdAt: new Date().toISOString() },
  };
  await overlay.refresh(false);
  assert.ok(getShell().querySelector(".gb-bar-live")?.textContent.includes("unscoped.txt"));
  navigate(currentPath);
  assert.ok(getShell().querySelector(".gb-bar-live")?.textContent.includes("unscoped.txt"));

  overlay.destroy();
}
