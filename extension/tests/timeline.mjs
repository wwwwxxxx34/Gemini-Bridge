import assert from "node:assert/strict";
import { mountGeminiBridgeOverlay } from "../src/bridge_overlay.js";
import { MockElement, makeDoc } from "./dom.mjs";

// ============================================================
// 35. 进度卡片高密度滚动窗 + 进行中步骤动效 + 中途插话滚动入流
// ============================================================
{
  const tickerDoc = makeDoc();
  const tickerResp = new MockElement("model-response", { "aria-busy": "true" });
  const tickerPanel = new MockElement("div", { class: "markdown-main-panel" }, "处理中…");
  tickerResp.append(tickerPanel);
  tickerDoc.body.append(new MockElement("user-query", {}, "给我加上滚动动效"), tickerResp);
  globalThis.document = tickerDoc;
  globalThis.location = { pathname: "/app/ticker-live-chat" };

  const baseNow = Date.now();
  let noteStatus = "queued";
  let step2Status = "in_progress";
  let liveCalls = [
    {
      id: "call_live_1",
      sessionPath: "/app/ticker-live-chat",
      action: "run_command",
      summary: "node extension/test_frontend.mjs",
      startedAt: new Date(baseNow - 3500).toISOString(),
    },
  ];
  let liveActivities = [
    {
      id: "act_read_1",
      sessionPath: "/app/ticker-live-chat",
      action: "read_lines",
      summary: "extension/src/turn_progress.js",
      status: "succeeded",
      createdAt: new Date(baseNow - 3800).toISOString(),
    },
    {
      id: "act_read_2",
      sessionPath: "/app/ticker-live-chat",
      action: "read_lines",
      summary: "extension/src/bridge_overlay.js",
      status: "succeeded",
      createdAt: new Date(baseNow - 3700).toISOString(),
    },
  ];
  const tickerOverlay = mountGeminiBridgeOverlay({
    transport: {
      mode: "extension",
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
        activeCalls: liveCalls,
        lastToolCall: null,
        ownerNotes: [
          {
            id: "note_live_1",
            sessionPath: "/app/ticker-live-chat",
            scope: "session",
            text: "顺便把插话也滚进进度条里",
            status: noteStatus,
            mode: "note",
            createdAt: new Date(baseNow - 1500).toISOString(),
          },
        ],
        progressUpdates: [
          {
            id: "tk_1",
            sessionPath: "/app/ticker-live-chat",
            stage: "explore",
            summary: "查看当前进度卡片代码",
            plan: [
              { item: "查看代码", status: "done" },
              { item: "加上滚动窗和动效", status: "in_progress" },
            ],
            needAttention: false,
            createdAt: new Date(baseNow - 4000).toISOString(),
          },
          {
            id: "tk_2",
            sessionPath: "/app/ticker-live-chat",
            stage: "edit",
            summary: "修改 bridge_overlay.js 与 turn_progress.js",
            plan: [
              { item: "查看代码", status: "done" },
              { item: "加上滚动窗和动效", status: step2Status },
            ],
            needAttention: false,
            createdAt: new Date(baseNow - 2500).toISOString(),
          },
        ],
      }),
      listApprovals: async () => ({ items: [] }),
      listActivity: async () => ({ items: liveActivities, nextCursor: null }),
    },
    theme: "dark",
    shadowMode: "open",
  });
  await new Promise((r) => setTimeout(r, 60));

  const card = tickerResp.querySelector('[data-gb-inline-progress="1"]');
  assert.ok(card, "应渲染进行中的进度卡片");
  assert.equal(card.getAttribute("data-ticker"), "true", "进行中默认开启紧凑滚动窗");
  assert.equal(card.getAttribute("data-ticker-overflow"), "true", "超过 3 条记录时应标记可滚动遮罩");
  assert.ok(card.querySelector('[data-gb-inline-progress-viewport="1"]'), "应挂载滚动视口容器");

  const noteRow = card.querySelector('[data-gb-inline-progress-note="1"]');
  assert.ok(noteRow, "中途插话应直接滚入本轮时间线");
  assert.equal(noteRow.getAttribute("data-status"), "queued", "未送达插话初始应显示 queued 状态");
  assert.ok(noteRow.textContent.includes("顺便把插话也滚进进度条里"), "插话行应展示插话正文");

  const runningMeta = card.querySelector('[data-gb-inline-progress-tool-elapsed="1"]');
  assert.ok(runningMeta, "运行中工具应挂载实时耗时节点");
  assert.match(runningMeta.textContent, /·\s*\d+s$/, "工具耗时应为整秒展示，不带小数点");

  const tickerToggle = card.querySelector('[data-gb-inline-progress-ticker-toggle="1"]');
  assert.equal(tickerToggle, null, "顶栏不再额外放展开全部文字按钮，改为点击顶部标题切换");
  const convToggle = card.querySelector('[data-gb-inline-progress-conv-toggle="1"]');
  convToggle.dispatchEvent({ type: "click" });
  assert.equal(card.getAttribute("data-ticker"), "false", "点击顶部标题后应从滚动窗展开为全量视图");
  assert.equal(card.getAttribute("data-conv-expanded"), "true", "全量展开态箭头应处于展开状态");
  card.querySelector('[data-gb-inline-progress-conv-toggle="1"]').dispatchEvent({ type: "click" });
  assert.equal(card.getAttribute("data-ticker"), "true", "再次点击顶部标题应回到紧凑滚动窗");

  // 模拟插话被 AI 消费、第二步刚完成、且耗时命令结束（从 activeCalls 消失并出现在 listActivity）
  noteStatus = "delivered";
  step2Status = "done";
  liveCalls = [];
  liveActivities = [
    ...liveActivities,
    {
      id: "call_live_1",
      sessionPath: "/app/ticker-live-chat",
      action: "run_command",
      summary: "node extension/test_frontend.mjs",
      status: "succeeded",
      createdAt: new Date(baseNow + 200).toISOString(),
    },
  ];
  await tickerOverlay.refresh(false);
  const deliveredNoteRow = tickerResp.querySelector('[data-gb-inline-progress-note="1"]');
  assert.equal(deliveredNoteRow?.getAttribute("data-status"), "delivered", "插话送达后时间线状态应切换为 delivered");
  assert.ok(tickerResp.querySelector('[data-tool-group="1"]'), "批量只读工具应归并展示为只读分组行");
  const finishedCmdRow = tickerResp.querySelector('[data-tool-id="call_live_1"]');
  assert.equal(finishedCmdRow?.getAttribute("data-status"), "succeeded", "耗时命令完成后应从 running 切为 succeeded");
  const morphIcons = tickerResp.querySelectorAll('[data-morph-done="1"]');
  assert.equal(morphIcons.length, 1, "仅刚从进行中变为完成的步骤应触发缩合展开完成动画");

  // 验证无 sessionPath 的其他会话命令不会漏入具体聊天页
  liveCalls = [
    {
      id: "call_unscoped_leak",
      sessionPath: "",
      action: "run_command",
      summary: "echo leaked from other chat",
      startedAt: new Date(baseNow + 300).toISOString(),
    },
  ];
  await tickerOverlay.refresh(false);
  assert.equal(
    tickerResp.querySelector('[data-tool-id="call_unscoped_leak"]'),
    null,
    "具体聊天页不得认领缺少 sessionPath 的其他会话命令"
  );

  tickerOverlay.destroy();

  // 验证 turnIndex 撞车时不同 queryHash 的旧存档不会硬贴到新槽位，且历史残留 running 会自动收敛
  const { matchArchivedTurnsToResponses, sanitizeTurnRecord } = await import("../src/turn_progress.js");
  const archivedOld = sanitizeTurnRecord({
    turnKey: "0:aaaa1111",
    turnIndex: 0,
    queryHash: "aaaa1111",
    status: "finished",
    startedAt: baseNow - 5000,
    endedAt: baseNow - 1000,
    timeline: [
      { id: "old_run", type: "tool", ts: baseNow - 4000, startedAtMs: baseNow - 4000, action: "run_command", status: "running", summary: "old cmd" },
    ],
  });
  assert.equal(archivedOld.timeline[0].status, "succeeded", "已结束存档里残留的 running 工具恢复时应收敛为 succeeded");
  const mismatched = matchArchivedTurnsToResponses(
    [archivedOld],
    [{ turnIndex: 0, queryHash: "bbbb2222", turnKey: "0:bbbb2222", isBusy: true }]
  );
  assert.equal(mismatched.size, 0, "提问指纹不同的新槽位不得被旧存档按 turnIndex 硬贴占用");
}
