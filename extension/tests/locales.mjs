import assert from "node:assert/strict";
import { describePolicySummary, formatAction, renderActivityPanel } from "../src/renderers.js";
import { mountGeminiBridgeOverlay } from "../src/bridge_overlay.js";
import { MockElement, makeDoc } from "./dom.mjs";

// ============================================================
// 14. 审批通过（approved）状态在灵动岛记录抽屉与侧边栏活动列表的中文映射
// ============================================================
{
  const approvedItem = {
    id: "act_approved_1",
    approvalId: "appr_1",
    action: "run_command",
    status: "approved",
    projectId: "demo",
    connectionId: "conn_1",
    summary: "已批准（仅本次）。",
    createdAt: new Date().toISOString(),
  };

  // 14A. 灵动岛「记录」抽屉：approved 应渲染为「已批准」且 data-tone="ok"，不回退英文
  const composer = new MockElement("div", { "data-gemini-bridge-composer": "1" });
  composer._rect = { left: 260, top: 640, width: 760, height: 96, right: 1020, bottom: 736 };
  const doc = makeDoc(composer);
  globalThis.document = doc;
  globalThis.location = { origin: "https://gemini.google.com", pathname: "/app/chat-approved" };
  globalThis.window = {
    innerWidth: 1280,
    innerHeight: 800,
    location: globalThis.location,
    addEventListener() {},
    removeEventListener() {},
  };

  const ov = mountGeminiBridgeOverlay({
    transport: {
      mode: "extension",
      browserKind: "firefox",
      getDashboard: async () => ({
        service: { state: "ready", version: "0.1.4", port: 47645 },
        enforcement: "active",
        capabilities: { command: true, workspaceAdd: true, pathReveal: true },
        connections: [{ id: "conn_1", label: "Gemini Web" }],
        projects: [{ id: "demo", path: "/tmp/demo", isDefault: true, tasks: [] }],
        plugins: [],
        policies: [],
        pendingCount: 0,
        activeCalls: [],
        lastToolCall: null,
        ownerNotes: [],
      }),
      listApprovals: async () => ({ items: [] }),
      listActivity: async () => ({ items: [approvedItem], nextCursor: null }),
    },
    theme: "dark",
    shadowMode: "open",
  });

  try {
    await new Promise((r) => setTimeout(r, 35));
    const bottomShadow = doc.querySelector('[data-gemini-bridge-host="bottom"]')?. _shadow;
    const topShadow = doc.querySelector('[data-gemini-bridge-host="top"]')?. _shadow;
    assert.ok(bottomShadow && topShadow, "应成功挂载灵动岛顶/底 Shadow DOM");

    const settingsBtn = bottomShadow.querySelector('[data-action="open-settings"]');
    assert.ok(settingsBtn, "底部条应包含设置入口按钮");
    settingsBtn.click();
    await new Promise((r) => setTimeout(r, 25));

    const recordsBtn = topShadow.querySelector('[data-action="open-records-drawer"]');
    assert.ok(recordsBtn, "抽屉标题栏应包含「查看最近记录」切换按钮");
    recordsBtn.click();
    await new Promise((r) => setTimeout(r, 35));

    const row = topShadow.querySelector(".gb-list-row");
    assert.ok(row, "灵动岛记录抽屉应渲染出活动记录行");
    const chip = row.querySelector(".gb-chip");
    assert.equal(chip?.textContent, "已批准", "灵动岛记录抽屉应将 approved 映射为「已批准」");
    assert.equal(chip?.getAttribute("data-tone"), "ok", "approved 状态芯片应使用 ok 色调");
    assert.ok(!row.textContent.includes("approved"), "灵动岛记录抽屉不应泄露英文 approved");
  } finally {
    ov.destroy();
  }

  // 14B. 侧边栏活动列表 renderActivityPanel：approved 应渲染为「已批准」且 data-tone="allow"
  const sideDoc = makeDoc();
  globalThis.document = sideDoc;
  const sideContainer = new MockElement("div");
  renderActivityPanel(
    sideContainer,
    {
      transportError: null,
      activityUnsupported: false,
      activityError: null,
      activities: [approvedItem],
      expandedActivityIds: new Set(),
      activityNextCursor: null,
      loadingMoreActivity: false,
    },
    {}
  );
  const sideCard = sideContainer.querySelector(".activity-item");
  assert.ok(sideCard, "侧边栏活动列表应渲染出活动卡片");
  const sideTag = sideCard.querySelector(".tag");
  assert.equal(sideTag?.textContent, "已批准", "侧边栏活动列表应将 approved 映射为「已批准」");
  assert.equal(sideTag?.getAttribute("data-tone"), "allow", "侧边栏 approved 标签应使用 allow 色调");
  assert.ok(!sideCard.textContent.includes("approved"), "侧边栏活动列表不应泄露英文 approved");
}

// 15. i18n 模块与多语言词条键名一致性校验（确保新增语种 PR 不漏翻）
{
  const i18n = await import("../src/i18n.js");
  const enKeys = Object.keys(i18n.LOCALES.en).sort();
  assert.ok(enKeys.length >= 30, "en 词条库应包含核心基础词条");
  for (const code of i18n.SUPPORTED_LANGS) {
    const keys = Object.keys(i18n.LOCALES[code]).sort();
    assert.deepEqual(keys, enKeys, `词条文件 locales/${code}.js 的键集合必须与 locales/en.js 严格一致`);
    for (const k of keys) {
      assert.ok(
        typeof i18n.LOCALES[code][k] === "string" && i18n.LOCALES[code][k].length > 0,
        `词条 ${code}.${k} 必须为非空字符串`
      );
    }
  }
  i18n.setLangPref("en", { persistLocal: false, silent: true });
  assert.equal(i18n.getLang(), "en");
  assert.equal(i18n.t("status.pendingCount", { count: 3 }), "3 pending");
  assert.equal(i18n.t("action.list_windows"), "List desktop windows");
  assert.equal(formatAction("list_windows"), "List desktop windows");
  assert.equal(i18n.t("action.window_screenshot"), "Capture Windows window");
  assert.equal(formatAction("window_screenshot"), "Capture Windows window");
  assert.equal(formatAction("apply_patch"), "Patch file");
  const enSummary = describePolicySummary(
    { read: "allow", write: "ask", delete: "allow", push: "deny", power: "deny", tasks: {}, plugins: {} },
    { id: "demo", tasks: [] },
    []
  );
  assert.equal(enSummary.mode, "custom");
  assert.ok(enSummary.label.includes("Delete"), `英文模式摘要应包含 Delete，实际为：${enSummary.label}`);
  const enActBox = new MockElement("div");
  renderActivityPanel(
    enActBox,
    {
      transportError: null,
      activityUnsupported: false,
      activityError: null,
      activities: [{ id: "a1", action: "apply_patch", status: "approved", projectId: "demo", createdAt: "2026-12-08T00:00:00Z", summary: "ok" }],
      expandedActivityIds: new Set(),
      activityNextCursor: null,
      loadingMoreActivity: false,
    },
    {}
  );
  assert.equal(enActBox.querySelector(".tag")?.textContent, "Approved", "英文模式活动列表应渲染 Approved");
  assert.equal(enActBox.querySelector(".activity-action")?.textContent, "Patch file", "英文模式活动动作名应渲染 Patch file");

  // 15B. 灵动岛 overlay 英文模式与语言切换回调验证
  {
    const doc = makeDoc();
    globalThis.document = doc;
    globalThis.location.pathname = "/app/i18n-test";
    const pill = new MockElement("div", { class: "text-input-field" });
    doc.body.append(pill);
    let savedLang = null;
    const ov = mountGeminiBridgeOverlay({
      shadowMode: "open",
      transport: {
        mode: "demo",
        setLanguage: async (lang) => {
          savedLang = lang;
          return { pref: lang, effective: lang === "auto" ? "en" : lang };
        },
        getDashboard: async () => ({
          service: { state: "ready", version: "0.1.7", port: 47645 },
          enforcement: "active",
          uiLanguage: { pref: "en", effective: "en", supported: ["en", "zh-CN"] },
          capabilities: { workspaceAdd: true },
          projects: [{ id: "demo-app", path: "/workspace/demo-app", tasks: [], isDefault: true }],
          connections: [{ id: "conn-1", label: "Gemini · demo" }],
          policies: [{ projectId: "demo-app", connectionId: "conn-1", revision: 1, policy: { read: "allow", write: "ask", delete: "ask", push: "deny", power: "deny", command: "ask", commandAllowPrefixes: [], tasks: {}, plugins: {} } }],
          plugins: [],
          pendingCount: 0,
          activeCalls: [],
          lastToolCall: null,
        }),
        listApprovals: async () => ({ items: [] }),
        listActivity: async () => ({ items: [{ id: "a-en", action: "apply_patch", status: "approved", projectId: "demo-app", createdAt: "2026-12-08T00:00:00Z", summary: "ok" }], nextCursor: null }),
      },
    });
    try {
      await new Promise((r) => setTimeout(r, 35));
      const bottomShadow = doc.querySelector('[data-gemini-bridge-host="bottom"]')._shadow;
      const topShadow = doc.querySelector('[data-gemini-bridge-host="top"]')._shadow;
      const settingsBtn = bottomShadow.querySelector('[data-action="open-settings"]');
      assert.ok(settingsBtn, "英文模式灵动岛应渲染设置按钮");
      assert.ok(
        !/[\u4e00-\u9fff]/.test(settingsBtn.getAttribute("title") || ""),
        `英文模式设置按钮 title 不应包含中文，实际为：${settingsBtn.getAttribute("title")}`
      );
      settingsBtn.click();
      await new Promise((r) => setTimeout(r, 25));
      assert.ok(topShadow.textContent.includes("Permissions & Settings"), "英文模式抽屉标题应为 Permissions & Settings");
      const moreBtn = [...topShadow.querySelectorAll("button")].find((b) => b.textContent.includes("More settings"));
      assert.ok(moreBtn, "英文模式应包含 More settings 折叠按钮");
      moreBtn.click();
      await new Promise((r) => setTimeout(r, 25));
      const langSel = topShadow.querySelector('[data-field="ui-language"]');
      assert.ok(langSel, "更多设置中应包含界面语言选择器");
      const langOpts = langSel.querySelectorAll("option");
      assert.equal(langOpts.length, 3, "界面语言选择器应包含 3 个选项");
      assert.equal(langOpts[0].getAttribute("value"), "auto");
      assert.equal(langOpts[0].textContent, "Auto (System)");
      assert.equal(langOpts[1].getAttribute("value"), "en");
      assert.equal(langOpts[1].textContent, "English");
      assert.equal(langOpts[2].getAttribute("value"), "zh-CN");
      assert.equal(langOpts[2].textContent, "简体中文");
      langSel.value = "zh-CN";
      langSel.dispatchEvent({ type: "change" });
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(savedLang, "zh-CN", "在灵动岛切换语言时应调用 transport.setLanguage");
      assert.equal(i18n.getLang(), "zh-CN");
      assert.ok(topShadow.textContent.includes("权限设置"), "切回中文后灵动岛抽屉应即时重绘为中文");
    } finally {
      ov.destroy();
    }
  }

  i18n.syncLangFromDashboard({ pref: "zh-CN", effective: "zh-CN", supported: ["en", "zh-CN"] });
  assert.equal(i18n.getLang(), "zh-CN");
  assert.equal(i18n.t("status.pendingCount", { count: 3 }), "3 项待审批");
  assert.equal(i18n.t("action.list_windows"), "列出 Windows 窗口");
  assert.equal(formatAction("list_windows"), "列出 Windows 窗口");
  assert.equal(i18n.t("action.window_screenshot"), "截取 Windows 窗口");
  assert.equal(formatAction("window_screenshot"), "截取 Windows 窗口");
  i18n.setLangPref("auto", { persistLocal: false, silent: true });
}
