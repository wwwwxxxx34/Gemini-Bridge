import assert from "node:assert/strict";
import { mountGeminiBridgeOverlay } from "../src/bridge_overlay.js";
import { makeDoc } from "./dom.mjs";

// ============================================================================
// 21. 解耦回归：「完全放开」与「自动跳过网页权限确认」各自独立管控
// ============================================================================
{
  const doc = makeDoc();
  globalThis.document = doc;
  globalThis.location = { pathname: "/app/decouple-chat", href: "https://gemini.google.com/app/decouple-chat" };

  let skipVal = false;
  let savedPolicies = [];
  let dash = {
    service: { state: "ready", version: "0.1.9", port: 47645, origin: "https://example.trycloudflare.com" },
    projects: [{ id: "demo", path: "/tmp/demo", tasks: ["test"], isDefault: true }],
    plugins: [],
    capabilities: { command: true, sessionTickets: true, sessionModes: true },
    connections: [{ id: "conn_1", label: "Gemini · 1111" }],
    policies: [
      {
        projectId: "demo",
        revision: 1,
        policy: {
          connectionId: "conn_1",
          read: "allow",
          write: "ask",
          delete: "ask",
          push: "ask",
          power: "ask",
          command: "ask",
          commandAllowPrefixes: [],
          tasks: { test: "ask" },
          plugins: {},
        },
      },
    ],
    registry: "ready",
    enforcement: "active",
    pendingCount: 0,
    activeCalls: [],
    lastToolCall: null,
  };

  const ov = mountGeminiBridgeOverlay({
    shadowMode: "open",
    transport: {
      mode: "extension",
      browserKind: "chromium",
      getDashboard: async () => structuredClone(dash),
      listApprovals: async () => ({ items: [], nextCursor: null }),
      listActivity: async () => ({ items: [], nextCursor: null }),
      saveProjectPolicy: async (projectId, policy, revision) => {
        savedPolicies.push({ projectId, policy: structuredClone(policy), revision });
        dash.policies[0] = { projectId, revision: revision + 1, policy: structuredClone(policy) };
        return dash.policies[0];
      },
      getSkipWebConsent: async () => skipVal,
      setSkipWebConsent: async (v) => {
        skipVal = Boolean(v);
      },
      onSkipWebConsentChange: () => () => {},
    },
  });

  try {
    await new Promise((r) => setTimeout(r, 30));
    ov.openDrawer("settings");
    await new Promise((r) => setTimeout(r, 20));
    const topShadow = doc.querySelector('[data-gemini-bridge-host="top"]')._shadow;

    // 1) 点「完全放开」→ 风险确认框不展示网页自动跳过政策警告 → 勾选确认后 skipVal 仍为 false
    const autoBtn = topShadow.querySelector('[data-auto="true"]');
    assert.ok(autoBtn, "应渲染完全放开模式按钮");
    autoBtn.click();
    const riskBox = topShadow.querySelector(".gb-risk-confirm");
    assert.ok(riskBox, "点完全放开应弹出本机风险确认框");
    assert.equal(
      riskBox.querySelector(".gb-risk-warning"),
      null,
      "完全放开与网页确认解耦后，其弹窗不应展示自动跳过网页确认的平台政策告警块"
    );
    const cb = riskBox.querySelector("input");
    cb.checked = true;
    cb.dispatchEvent({ type: "change" });
    riskBox.querySelector(".gb-btn-danger-solid").click();
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(savedPolicies.length, 1);
    assert.equal(savedPolicies[0].policy.write, "allow");
    assert.equal(skipVal, false, "开启「完全放开」不得联动开启「自动跳过网页权限确认」");

    // 2) 单独开启「自动跳过网页权限确认」→ 弹窗应展示平台政策警告块 → 确认后 skipVal=true
    const skipToggle = topShadow.querySelector('[role="switch"]');
    assert.ok(skipToggle, "应渲染独立的自动跳过开关");
    skipToggle.click();
    const skipRiskBox = topShadow.querySelector(".gb-risk-confirm");
    assert.ok(skipRiskBox, "开启自动跳过应弹出风险确认框");
    assert.ok(skipRiskBox.querySelector(".gb-risk-warning"), "开启自动跳过弹窗必须展示平台政策风险提示块");
    const cb2 = skipRiskBox.querySelector("input");
    cb2.checked = true;
    cb2.dispatchEvent({ type: "change" });
    skipRiskBox.querySelector(".gb-btn-danger-solid").click();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(skipVal, true, "手动确认后应开启自动跳过网页确认");

    // 3) 切回「审批」→ 本机恢复审批预设，但 skipVal 保持 true 不被连带改动
    const approveBtn = topShadow.querySelectorAll(".gb-mode-card").find((b) => b.getAttribute("data-auto") !== "true");
    assert.ok(approveBtn, "应渲染审批模式按钮");
    approveBtn.click();
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(savedPolicies.length, 2);
    assert.equal(savedPolicies[1].policy.write, "allow");
    assert.equal(skipVal, true, "切回本机「审批」模式不应意外关闭用户单独开启的自动跳过开关");
  } finally {
    ov.destroy();
  }
}
