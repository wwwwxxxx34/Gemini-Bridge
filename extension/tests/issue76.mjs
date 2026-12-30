import assert from "node:assert/strict";
import fs from "node:fs";

// Issue #70 & #76: drawer DPI/dedupe checks, follow-up turn resurrection and global-note filtering.
{
  const { TurnProgressTracker } = await import("../src/turn_progress.js");
  const makeResp = (id, busy = false) => ({
    getAttribute: (k) => (k === "data-turn-id" ? id : k === "aria-busy" && busy ? "true" : null),
  });
  const makeUser = (text) => ({ textContent: text });
  const tracker = new TurnProgressTracker({ finishDebounceMs: 0, storage: null });
  const t0 = Date.parse("2026-12-28T00:00:00.000Z");

  // 1) 首轮正常开始并结束（耗时 10s）
  tracker.sync({
    curPath: "/app/chat1",
    responses: [makeResp("r1")],
    userTurns: [makeUser("first")],
    generating: true,
    progressUpdates: [{ id: "p1", sessionPath: "/app/chat1", summary: "done step", stage: "explore", createdAt: new Date(t0 + 1000).toISOString() }],
    activeCalls: [],
    activities: [],
    ownerNotes: [],
    now: t0,
  });
  tracker.sync({
    curPath: "/app/chat1",
    responses: [makeResp("r1")],
    userTurns: [makeUser("first")],
    generating: false,
    progressUpdates: [],
    activeCalls: [],
    activities: [],
    ownerNotes: [],
    now: t0 + 10000,
  });
  assert.equal(tracker.turns.length, 1);
  assert.equal(tracker.turns[0].status, "finished");
  assert.equal(tracker.turns[0].elapsedMs, 10000);
  assert.equal(tracker.turns[0].timeline.length, 1);

  // 2) 隔 20 分钟追问，新 model-response 尚未挂载：绝不复活、绝不清空旧轮，也不提前消费 pendingTurnStart
  const tFollowUp = t0 + 20 * 60 * 1000;
  tracker.markPendingSend(tFollowUp);
  tracker.sync({
    curPath: "/app/chat1",
    responses: [makeResp("r1")],
    userTurns: [makeUser("first"), makeUser("second")],
    generating: true,
    progressUpdates: [],
    activeCalls: [],
    activities: [],
    ownerNotes: [],
    now: tFollowUp + 1000,
  });
  assert.equal(tracker.activeTurn, null);
  assert.equal(tracker.turns[0].status, "finished");
  assert.equal(tracker.turns[0].elapsedMs, 10000);
  assert.equal(tracker.turns[0].timeline.length, 1);
  assert.equal(tracker.pendingTurnStart, tFollowUp);

  // 3) 隔 5 分钟追问（≤15min）同样绝不复活旧轮
  const tShortFollowUp = t0 + 5 * 60 * 1000;
  tracker.pendingTurnStart = null;
  tracker.sync({
    curPath: "/app/chat1",
    responses: [makeResp("r1")],
    userTurns: [makeUser("first"), makeUser("second")],
    generating: true,
    progressUpdates: [],
    activeCalls: [],
    activities: [],
    ownerNotes: [],
    now: tShortFollowUp,
  });
  assert.equal(tracker.activeTurn, null);
  assert.equal(tracker.turns[0].elapsedMs, 10000);

  // 4) 同一回复 30s 内合法续传（aria-busy="true"）：按增量累加耗时，不计 20s 空闲
  tracker.sync({
    curPath: "/app/chat1",
    responses: [makeResp("r1", true)],
    userTurns: [makeUser("first")],
    generating: true,
    progressUpdates: [],
    activeCalls: [],
    activities: [],
    ownerNotes: [],
    now: t0 + 30000,
  });
  assert.equal(tracker.activeTurn, tracker.turns[0]);
  tracker.sync({
    curPath: "/app/chat1",
    responses: [makeResp("r1")],
    userTurns: [makeUser("first")],
    generating: false,
    progressUpdates: [],
    activeCalls: [],
    activities: [],
    ownerNotes: [],
    now: t0 + 35000,
  });
  assert.equal(tracker.turns[0].elapsedMs, 15000);

  // 5) 全局 note 过滤：拒绝 expired/unassigned、超 30min TTL 及 deliveredAt 越界的历史广播
  const t2 = t0 + 40 * 60 * 1000;
  tracker.sync({
    curPath: "/app/chat1",
    responses: [makeResp("r1"), makeResp("r2")],
    userTurns: [makeUser("first"), makeUser("second")],
    generating: true,
    progressUpdates: [],
    activeCalls: [],
    activities: [],
    ownerNotes: [
      { id: "n_exp", scope: "global", status: "expired", text: "old expired", createdAt: new Date(t2).toISOString() },
      { id: "n_una", scope: "global", status: "unassigned", text: "unassigned", createdAt: new Date(t2).toISOString() },
      { id: "n_ttl", scope: "global", status: "queued", text: "too old", createdAt: new Date(t2 - 31 * 60 * 1000).toISOString() },
      { id: "n_old_del", scope: "global", status: "delivered", text: "old delivered", createdAt: new Date(t2 - 1000).toISOString(), deliveredAt: new Date(t2 - 60000).toISOString() },
      { id: "n_ok", scope: "global", status: "delivered", text: "fresh note", createdAt: new Date(t2).toISOString(), deliveredAt: new Date(t2 + 500).toISOString() },
    ],
    now: t2 + 1000,
  });
  const claimedNotes = tracker.turns[1].timeline.filter((x) => x.type === "note").map((x) => x.id);
  assert.deepEqual(claimedNotes, ["n_ok"]);

  // 6) Issue #70: drawer CSS 与 desktop_drawer.js 去重检查
  const css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  assert.match(css, /html\[data-drawer="island"\],[\s\S]*?overflow:\s*hidden;/);
  const drawerJs = fs.readFileSync(new URL("../src/desktop_drawer.js", import.meta.url), "utf8");
  assert.ok(drawerJs.includes("getBoundingClientRect().height") && drawerJs.includes("height !== lastFitHeight"));
}
