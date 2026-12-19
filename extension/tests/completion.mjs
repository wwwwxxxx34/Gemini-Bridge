import assert from "node:assert/strict";
import { setLangPref as setUiLangPref } from "../src/i18n.js";
import { mountGeminiBridgeOverlay } from "../src/bridge_overlay.js";
import { MockElement, makeBtn, makeDoc } from "./dom.mjs";

// ============================================================
// 23. 后台标签页完成桌面提醒
// ============================================================
{
  setUiLangPref("zh-CN", { persistLocal: false, silent: true });
  const composer = new MockElement("div", { "data-gemini-bridge-composer": "1" });
  composer._rect = { left: 320, top: 760, width: 720, height: 64, right: 1040, bottom: 824 };
  const doc = makeDoc(composer);
  const stopBtn = new MockElement("button", { "aria-label": "Stop generating" });
  stopBtn._rect = { left: 980, top: 770, width: 32, height: 32, right: 1012, bottom: 802 };
  doc.body.append(stopBtn);
  let generating = true;
  const origQS = doc.querySelector.bind(doc);
  doc.querySelector = (sel) => (generating && String(sel).includes("Stop") ? stopBtn : origQS(sel));
  const notified = [];
  const prevDoc = globalThis.document;
  const prevPath = globalThis.location.pathname;
  const prevTitle = doc.title;
  doc.title = "mhstudy 测试 - Google Gemini";
  doc.hidden = false;
  doc.hasFocus = () => true;
  globalThis.document = doc;
  globalThis.location.pathname = "/app/bg-notify-chat";

  const savedSettings = [];
  let onSettingChanged;
  let scopes = [];
  let calls = [];
  const ov = mountGeminiBridgeOverlay({
    transport: {
      mode: "extension",
      defaultConnectorName: "Gemini Bridge",
      setCompletionNotifications: async (enabled) => { savedSettings.push(enabled); },
      onCompletionNotificationsChange: (listener) => {
        onSettingChanged = listener;
        return () => { onSettingChanged = null; };
      },
      getDashboard: async () => ({
        service: { state: "ready", version: "0.2.3", port: 47645 },
        enforcement: "active",
        mode: "local",
        plugins: [],
        connections: [{ id: "conn_1", label: "Gemini" }],
        projects: [{ id: "demo", path: "/tmp/demo", tasks: [], isDefault: true }],
        policies: [
          {
            projectId: "demo",
            revision: 1,
            policy: { connectionId: "conn_1", read: "allow", write: "ask", delete: "ask", push: "deny", power: "deny", tasks: {}, plugins: {} },
          },
        ],
        pendingCount: scopes.length,
        activeApprovalScopes: structuredClone(scopes),
        activeCalls: structuredClone(calls),
        lastToolCall: null,
      }),
      listApprovals: async () => ({
        items: scopes.map(({ connectionId }, i) => ({
          connectionId, id: String(i), status: "pending", action: "write_file", targets: ["a.txt"],
        })),
      }),
      listActivity: async () => ({ items: [], nextCursor: null }),
      notifyCompletion: async (payload) => {
        notified.push(payload);
        return { notified: true };
      },
    },
  });

  try {
    await new Promise((r) => setTimeout(r, 30));
    ov.openDrawer("settings");
    const shadow = doc.querySelector('[data-gemini-bridge-host="top"]')._shadow;
    shadow.querySelector(".gb-more-toggle").click();
    const toggle = () => shadow.querySelector('[data-action="toggle-completion-notify"]');
    assert.equal(toggle().getAttribute("aria-checked"), "false", "默认不发送含对话标题的通知");
    shadow.querySelector('[data-action="test-completion-notify"]').click();
    assert.equal(notified.length, 1);
    assert.ok(!notified.pop().message.includes("mhstudy"), "手动测试不应包含当前对话标题");
    toggle().click();
    await Promise.resolve();
    assert.deepEqual(savedSettings, [true]);
    assert.equal(toggle().getAttribute("aria-checked"), "true");
    doc.hidden = true;
    for (const fn of doc._listeners.get("visibilitychange") || []) fn();
    await new Promise((r) => setTimeout(r, 1100));
    stopBtn.remove();
    generating = false;
    await new Promise((r) => setTimeout(r, 2900));
    assert.equal(notified.length, 1, "后台生成结束后应触发一次完成通知");
    assert.ok(notified[0].message.includes("mhstudy 测试"), "通知正文应包含对话标题");

    doc.hidden = false;
    doc.hasFocus = () => true;
    for (const fn of doc._listeners.get("visibilitychange") || []) fn();
    const stopBtn2 = new MockElement("button", { "aria-label": "停止生成" });
    stopBtn2._rect = { left: 980, top: 770, width: 32, height: 32, right: 1012, bottom: 802 };
    doc.body.append(stopBtn2);
    generating = true;
    ov.rescanPaths();
    await ov.refresh(false);
    await new Promise((r) => setTimeout(r, 1100));
    stopBtn2.remove();
    generating = false;
    await ov.refresh(false);
    await new Promise((r) => setTimeout(r, 1400));
    assert.equal(notified.length, 1, "前台聚焦状态下不应触发后台完成通知");

    const sendBtn = new MockElement("button", { "aria-label": "发送" });
    doc.body.append(sendBtn);
    for (const fn of doc._listeners.get("click") || []) fn({ target: sendBtn });
    doc.hidden = true;
    for (const fn of doc._listeners.get("visibilitychange") || []) fn();
    await new Promise((r) => setTimeout(r, 1100));
    const finishedReply = () => new MockElement("model-response", { "aria-busy": "false" }, "已完成");
    const newResp = new MockElement("model-response");
    doc.body.append(newResp);

    const send = () => {
      for (const fn of doc._listeners.get("click") || []) fn({ target: sendBtn });
    };
    // Drive the debounce deterministically to change the backend between scheduling and delivery.
    const captureCompletion = async (refresh = () => ov.refresh(false)) => {
      const original = globalThis.setTimeout;
      let deliver;
      globalThis.setTimeout = (callback, delay, ...args) => {
        if (delay !== 1200) return original(callback, delay, ...args);
        deliver = callback;
        return callback;
      };
      try {
        await refresh();
        return deliver;
      } finally {
        globalThis.setTimeout = original;
      }
    };
    assert.equal(await captureCompletion(), undefined, "回复占位节点不代表生成结束");
    const body = new MockElement("message-content", {}, "正在生成");
    newResp.append(body);
    assert.equal(await captureCompletion(), undefined, "漏掉停止按钮时不能仅凭流式正文通知");
    const actions = new MockElement("message-actions");
    actions.append(makeBtn("复制"));
    newResp.append(actions);
    const earlyDelivery = await captureCompletion();
    assert.equal(typeof earlyDelivery, "function");
    body.textContent = "正在生成的完整回复";
    const settledDelivery = await captureCompletion(earlyDelivery);
    assert.equal(notified.length, 1, "投递前正文发生变化时应重新等待");
    await settledDelivery();
    assert.equal(notified.length, 2, "短回复完成后也应触发完成通知");

    globalThis.location.pathname = "/u/1/app";
    newResp.remove();
    send();
    globalThis.location.pathname = "/u/1/app/new-chat";
    doc.body.append(new MockElement("user-query", {}, "第一条消息"), finishedReply());
    scopes = [{ connectionId: "conn_1", sessionPath: "/u/1/app/other" }];
    const firstChat = await captureCompletion();
    await firstChat();
    assert.equal(notified.length, 3, "首页首条消息跳转后应继续跟踪，其他会话的审批不应阻塞提醒");

    send();
    doc.body.append(finishedReply());
    const beforeApproval = await captureCompletion();
    // A new approval appears after the completion timer starts, before the next live poll.
    scopes = [{ connectionId: "conn_1", sessionPath: globalThis.location.pathname }];
    await beforeApproval();
    assert.equal(notified.length, 3, "发通知前应重新检查本会话刚出现的审批");
    calls = [{ id: "approved", action: "write_file", sessionPath: globalThis.location.pathname }];
    scopes = [];
    assert.equal(await captureCompletion(), undefined, "审批通过但本会话仍有调用时不应通知");
    calls = [];
    const afterCall = await captureCompletion();
    await afterCall();
    await afterCall();
    assert.equal(notified.length, 4, "审批和调用结束后只通知一次");

    send();
    doc.body.append(finishedReply());
    const cancelled = await captureCompletion();
    onSettingChanged(false);
    assert.equal(toggle().getAttribute("aria-checked"), "false");
    await cancelled();
    assert.equal(notified.length, 4, "其他标签页关闭提醒后应取消已排队的通知");
    onSettingChanged(true);
    send();
    globalThis.location.pathname = "/u/1/app/unrelated";
    doc.body.append(finishedReply());
    assert.equal(await captureCompletion(), undefined, "切到其他会话不能沿用上一轮的发送记录");
  } finally {
    ov.destroy();
    doc.title = prevTitle;
    globalThis.document = prevDoc;
    globalThis.location.pathname = prevPath;
  }
  assert.equal(onSettingChanged, null);
}
