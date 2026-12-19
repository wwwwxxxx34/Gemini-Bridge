import assert from "node:assert/strict";
import { findComposerEditor, mountGeminiBridgeOverlay } from "../src/bridge_overlay.js";
import { MockElement, makeBtn, makeDoc } from "./dom.mjs";

// ---------- 测试 5：首页顶部灵动岛默认对称收拢（仅图标 + 名称），点击/有活动自动展开 ----------
{
  const pill = new MockElement("input-area-v2", { class: "text-input-field" });
  pill._rect = { left: 320, top: 420, width: 720, height: 64, right: 1040, bottom: 484 };
  pill.append(new MockElement("div", { role: "textbox", contenteditable: "true" }));

  const chatModeBtn = new MockElement("button", { type: "button" }, "对话");
  chatModeBtn._rect = { left: 560, top: 510, width: 64, height: 34, right: 624, bottom: 544 };
  const taskModeBtn = new MockElement("button", { type: "button" }, "任务");
  taskModeBtn._rect = { left: 632, top: 510, width: 64, height: 34, right: 696, bottom: 544 };
  const modeBar = new MockElement("div", { class: "modes" }).append(chatModeBtn, taskModeBtn);
  modeBar._rect = { left: 556, top: 506, width: 144, height: 42, right: 700, bottom: 548 };

  makeDoc(pill, modeBar);
  globalThis.window.location = { pathname: "/app" };
  globalThis.location = globalThis.window.location;

  let homeDash = {
    service: { state: "ready", version: "0.1.0", port: 47645 },
    enforcement: "active",
    mode: "local",
    plugins: [],
    connections: [{ id: "conn_1", label: "Gemini" }],
    projects: [{ id: "pwqa", path: "/tmp/pwqa", tasks: [], isDefault: true }],
    policies: [
      {
        projectId: "pwqa",
        revision: 1,
        policy: {
          connectionId: "conn_1",
          read: "allow",
          write: "ask",
          delete: "ask",
          push: "deny",
          power: "deny",
          command: "allow",
          commandAllowPrefixes: [],
          tasks: {},
          plugins: {},
        },
      },
    ],
    pendingCount: 0,
    activeCalls: [],
    lastToolCall: null,
  };

  const homeTransport = {
    mode: "extension",
    iconUrl: "moz-extension://test/icon.svg",
    getDashboard: async () => structuredClone(homeDash),
    listApprovals: async () => ({ items: [] }),
    listActivity: async () => ({ items: [], nextCursor: null }),
    saveProjectPolicy: async () => ({}),
    decideApproval: async () => ({}),
    stopCall: async () => ({ stopped: true }),
    getSkipWebConsent: async () => false,
    setSkipWebConsent: async () => {},
    onSkipWebConsentChange: () => () => {},
  };

  const origHomeRaf = globalThis.requestAnimationFrame;
  const homeRafs = [];
  globalThis.requestAnimationFrame = (fn) => {
    homeRafs.push(fn);
    return homeRafs.length;
  };
  const homeOverlay = mountGeminiBridgeOverlay({ transport: homeTransport, shadowMode: "open" });
  try {
    await new Promise((r) => setTimeout(r, 25));
    while (homeRafs.length) {
      const fn = homeRafs.shift();
      fn(performance.now());
    }

  const getHomeBar = () => {
    const bottomHost = globalThis.document.querySelector('[data-gemini-bridge-host="bottom"]');
    return bottomHost?._shadow?.querySelector(".gb-bar");
  };
  const getHomeHost = () => globalThis.document.querySelector('[data-gemini-bridge-host="bottom"]');

  // 5A. 首页初次挂载即进入对称紧凑灵动岛：右侧抽屉区保留在 DOM 中但默认收拢隐藏（供双向抽屉过渡），不向对话/任务旁插破坏对称的浮动 Bridge 按钮
  let bar = getHomeBar();
  const initialBarRef = bar;
  assert.ok(bar, "首页应渲染灵动岛");
  assert.equal(bar.getAttribute("data-island"), "true", "首页应处于顶部灵动岛态");
  assert.equal(bar.getAttribute("data-island-compact"), "true", "首页空闲时灵动岛应默认收拢");
  const brandEl = bar.querySelector(".gb-brand-pill");
  const extraEl = bar.querySelector(".gb-island-extra");
  assert.equal(brandEl?.querySelector("img"), null, "收拢灵动岛不应渲染项目图标");
  assert.equal(brandEl.textContent.trim(), "Gemini Bridge", `品牌区应严格为名称（不含图标与状态点），实际: ${brandEl.textContent}`);
  assert.equal(brandEl.querySelector(".gb-dot"), null, "品牌区内部不应挂状态点，避免收拢态偏左");
  assert.ok(extraEl, "右侧抽屉区应采用同节点结构挂载在灵动岛内");
  assert.equal(extraEl.getAttribute("aria-hidden"), "true", "收拢态右侧抽屉区应对外隐藏");
  assert.equal(
    globalThis.document.querySelector("[data-gb-bridge-mode-btn]"),
    null,
    "首页不应在对话/任务旁额外挂载破坏居中对称的 Bridge 浮动按钮"
  );

  // 5B. 点击收拢灵动岛：同节点原位展开显示记录和项目权限设置（不销毁重建 .gb-bar）
  const compactWidth = parseFloat(getHomeHost().style.width);
  bar.click();
  bar = getHomeBar();
  assert.equal(bar, initialBarRef, "展开灵动岛应复用同一个 .gb-bar 节点，保证 CSS 抽屉过渡连续");
  assert.equal(bar.getAttribute("data-island-compact"), "false", "点击后灵动岛应展开");
  assert.equal(bar.querySelector(".gb-island-extra")?.getAttribute("aria-hidden"), "false", "展开后右侧抽屉区应显露");
  assert.ok(bar.querySelector(".gb-bar-right"), "展开后应显示右侧按钮栏");
  assert.equal(bar.querySelector('[data-action="open-records"]'), null, "底栏已移除重复的最近记录时钟按钮");
  assert.ok(bar.querySelector('[data-action="open-settings"]') && bar.textContent.includes("pwqa"), "展开后应显示项目权限设置入口");
  const expandedWidth = parseFloat(getHomeHost().style.width);
  assert.ok(expandedWidth > compactWidth, `展开宽度应大于收拢宽度（${expandedWidth} vs ${compactWidth}）`);

  // 5B-2. 鼠标移出收回：同样复用同一个 .gb-bar 节点且保留右侧抽屉区在 DOM 内完成平滑收合，绝不瞬间删除 DOM
  const bottomRoot = getHomeHost()._shadow?.querySelector(".gb-root");
  for (const fn of [...(bottomRoot?._listeners?.get("mouseleave") ?? [])]) fn({ type: "mouseleave" });
  await new Promise((r) => setTimeout(r, 380));
  bar = getHomeBar();
  assert.equal(bar, initialBarRef, "鼠标移开收回时必须保留同一个 .gb-bar 节点以播放抽屉收合动画");
  assert.equal(bar.getAttribute("data-island-compact"), "true", "移开后应切回收拢态");
  assert.ok(bar.querySelector(".gb-island-extra"), "收回后右侧抽屉区仍留在 DOM 中供平滑淡出与收合，不能瞬间删除");
  assert.equal(bar.querySelector(".gb-island-extra").getAttribute("aria-hidden"), "true", "收回后右侧抽屉区应标记隐藏");
  const collapsedWidth = parseFloat(getHomeHost().style.width);
  assert.equal(collapsedWidth, compactWidth, `收回宽度应平滑回到原收拢宽度（${collapsedWidth} vs ${compactWidth}）`);
  assert.ok(
    (getHomeHost().style.transition || "").includes("320ms"),
    `收回过渡应使用无下冲抽屉收合缓动，实际: ${getHomeHost().style.transition}`
  );

  // 5C. 打开设置抽屉再关闭并移出 -> 活跃调用自动撑开并带停止按钮
  homeOverlay.openDrawer("settings");
  bar = getHomeBar();
  assert.equal(bar.getAttribute("data-island-compact"), "false", "抽屉打开期间灵动岛保持展开");

  homeDash = {
    ...homeDash,
    activeCalls: [
      { id: "call_home_1", action: "run_command", projectId: "pwqa", stoppable: true, startedAt: new Date().toISOString() },
    ],
  };
  await homeOverlay.refresh(false);
  bar = getHomeBar();
  assert.equal(bar.getAttribute("data-island-compact"), "false", "有运行中调用时灵动岛应自动展开");
    assert.ok(bar.querySelector(".gb-stop-pill"), "运行中调用展开的灵动岛应露出停止按钮");
  } finally {
    homeOverlay.destroy();
    globalThis.requestAnimationFrame = origHomeRaf;
  }
}

// ---------- 测试 6：首页 ↔ 对话页往返穿梭动画（含隐藏旧节点过滤与跨刷新坐标接力） ----------
{
  const origRaf = globalThis.requestAnimationFrame;
  const origCancelRaf = globalThis.cancelAnimationFrame;
  const origSessionStorage = globalThis.sessionStorage;
  const origGetCS = globalThis.getComputedStyle;
  const origWinAdd = globalThis.window.addEventListener;
  const origWinRem = globalThis.window.removeEventListener;

  const ssMap = new Map();
  globalThis.sessionStorage = {
    getItem: (k) => (ssMap.has(k) ? ssMap.get(k) : null),
    setItem: (k, v) => ssMap.set(k, String(v)),
    removeItem: (k) => ssMap.delete(k),
  };

  let rafSeq = 1;
  const rafQueue = new Map();
  let fakeNow = 1000;
  globalThis.requestAnimationFrame = (fn) => {
    const id = rafSeq++;
    rafQueue.set(id, fn);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => {
    rafQueue.delete(id);
  };
  const stepFrames = (count, dtMs = 16.67) => {
    for (let i = 0; i < count; i++) {
      fakeNow += dtMs;
      const batch = [...rafQueue.entries()];
      rafQueue.clear();
      for (const [, fn] of batch) fn(fakeNow);
    }
  };

  const winListeners = new Map();
  globalThis.window.addEventListener = (type, fn) => {
    if (!winListeners.has(type)) winListeners.set(type, new Set());
    winListeners.get(type).add(fn);
  };
  globalThis.window.removeEventListener = (type, fn) => {
    winListeners.get(type)?.delete(fn);
  };
  const emitWin = (type) => {
    for (const fn of [...(winListeners.get(type) ?? [])]) fn({ type });
  };

  globalThis.getComputedStyle = (node) => ({
    display: node?.getAttribute?.("data-mock-hidden") === "1" ? "none" : "block",
    marginBottom: node?.style.marginBottom || "0px",
    visibility: "visible",
    opacity: "1",
    backgroundColor: "rgb(14, 16, 21)",
  });

  const parseTranslateY = (host) => {
    const t = host?.style?.transform || "";
    const m = t.match(/translate3d\([^,]+,\s*([-\d.]+)px/);
    return m ? Number(m[1]) : NaN;
  };
  const parseWidth = (host) => {
    const w = host?.style?.width || "";
    const m = w.match(/([-\d.]+)px/);
    return m ? Number(m[1]) : NaN;
  };

  const pill = new MockElement("input-area-v2", { class: "text-input-field" });
  pill._rect = { left: 320, top: 420, width: 720, height: 64, right: 1040, bottom: 484 };
  pill.append(new MockElement("div", { role: "textbox", contenteditable: "true" }));

  const chatModeBtn = new MockElement("button", { type: "button" }, "对话");
  chatModeBtn._rect = { left: 560, top: 510, width: 64, height: 34, right: 624, bottom: 544 };
  const taskModeBtn = new MockElement("button", { type: "button" }, "任务");
  taskModeBtn._rect = { left: 632, top: 510, width: 64, height: 34, right: 696, bottom: 544 };
  const modeBar = new MockElement("div", { class: "modes" }).append(chatModeBtn, taskModeBtn);
  modeBar._rect = { left: 556, top: 506, width: 144, height: 42, right: 700, bottom: 548 };

  const doc = makeDoc(pill, modeBar);
  globalThis.window.location = { pathname: "/app" };
  globalThis.location = globalThis.window.location;

  const shuttleTransport = {
    mode: "extension",
    iconUrl: "moz-extension://test/icon.svg",
    getDashboard: async () => ({
      service: { state: "ready", version: "0.1.0", port: 47645 },
      enforcement: "active",
      mode: "local",
      plugins: [],
      connections: [{ id: "conn_1", label: "Gemini" }],
      projects: [{ id: "pwqa", path: "/tmp/pwqa", tasks: [], isDefault: true }],
      policies: [],
      pendingCount: 0,
      activeCalls: [],
      lastToolCall: null,
    }),
    listApprovals: async () => ({ items: [] }),
    listActivity: async () => ({ items: [], nextCursor: null }),
    saveProjectPolicy: async () => ({}),
    decideApproval: async () => ({}),
    stopCall: async () => ({ stopped: true }),
    getSkipWebConsent: async () => false,
    setSkipWebConsent: async () => {},
    onSkipWebConsentChange: () => () => {},
  };

  try {
    const ov = mountGeminiBridgeOverlay({ transport: shuttleTransport, shadowMode: "open" });
    await new Promise((r) => setTimeout(r, 15));
    stepFrames(4); // 让 hasInitialAnchor 就位

    const bottomHost = doc.querySelector('[data-gemini-bridge-host="bottom"]');
    assert.equal(parseTranslateY(bottomHost), 14, "首页应停泊在顶部 14px");

    for (const shift of [144, -144]) {
      pill._rect.left += shift;
      pill._rect.right += shift;
      emitWin("resize");
      stepFrames(8);
      const drift = parseFloat(bottomHost.style.translate);
      assert.ok(drift * shift < 0 && Math.abs(drift) < 144, "sidebar shifts should animate in either direction");
      const shell = bottomHost._shadow.querySelector(".gb-bar-shell");
      assert.equal(shell.getAttribute("data-liquid"), "true");
      stepFrames(65);
      assert.equal(bottomHost.style.translate, "");
      assert.equal(shell.getAttribute("data-liquid"), null);
    }

    // 6A. 首页 -> 开始新会话：应向下展开穿梭至底部
    modeBar.remove();
    const userTurn = new MockElement("user-query", {}, "你好");
    userTurn._rect = { left: 320, top: 120, width: 720, height: 48, right: 1040, bottom: 168 };
    doc.body.children[0].append(userTurn);
    pill._rect = { left: 320, top: 790, width: 720, height: 64, right: 1040, bottom: 854 };
    globalThis.location.pathname = "/app/chat-1";
    emitWin("popstate");

    const downYs = [];
    for (let i = 0; i < 65; i++) {
      stepFrames(1);
      downYs.push(parseTranslateY(bottomHost));
    }
    assert.ok(downYs.some((y) => y > 80 && y < 780), `去程应有清晰中间飞行帧，实测: ${downYs.slice(0, 12).join(",")}`);
    assert.ok(parseTranslateY(bottomHost) >= 840, `去程落地应在底部，实际: ${parseTranslateY(bottomHost)}`);
    assert.equal(parseWidth(bottomHost), 720, "去程落地宽度应对齐输入框");

    // #36：Agent 输入条贴底，且不一定有可垫高的 input-container。
    pill._rect = { ...pill._rect, top: 812, bottom: 876 };
    globalThis.location.pathname = "/agent";
    emitWin("popstate");
    stepFrames(3);
    assert.ok(parseTranslateY(bottomHost) + 40 <= pill._rect.top - 6, "下方放不下时工具栏应避开输入框");
    const jump = new MockElement("button");
    jump._rect = { left: 663, top: 766, width: 34, height: 34, right: 697, bottom: 800 };
    doc.elementsFromPoint = (x, y) => jump._rect.left <= x && x <= jump._rect.right &&
      jump._rect.top <= y && y <= jump._rect.bottom ? [jump] : [];
    bottomHost.offsetHeight = 44;
    emitWin("resize");
    stepFrames(3);
    const barTop = parseTranslateY(bottomHost);
    assert.ok(barTop + 44 <= jump._rect.top - 6, "工具栏也应让开原生回到底部按钮");
    const topHost = doc.querySelector('[data-gemini-bridge-host="top"]');
    const drawerBottom = Number(topHost.style.cssText.match(/bottom:(\d+)px/)[1]);
    assert.ok(window.innerHeight - drawerBottom < barTop, "审批卡和设置应在工具栏上面");
    delete doc.elementsFromPoint;
    delete bottomHost.offsetHeight;
    pill._rect = { ...pill._rect, top: 764, bottom: 828 };
    emitWin("resize");
    stepFrames(3);
    assert.equal(parseTranslateY(bottomHost), 834, "同一会话恢复底部空间后应停回输入框下方");

    // 6B. 对话页 -> 返回首页（并故意保留一个 display:none 的隐藏 user-query 退场节点）
    userTurn.setAttribute("data-mock-hidden", "1");
    pill._rect = { left: 320, top: 420, width: 720, height: 64, right: 1040, bottom: 484 };
    globalThis.location.pathname = "/app";
    emitWin("popstate");

    let sawReturningAttr = false;
    const upYs = [];
    const upWs = [];
    for (let i = 0; i < 65; i++) {
      stepFrames(1);
      const y = parseTranslateY(bottomHost);
      const w = parseWidth(bottomHost);
      upYs.push(y);
      upWs.push(w);
      const curBar = bottomHost._shadow?.querySelector(".gb-bar");
      if (curBar?.getAttribute("data-shuttle-returning") === "true") {
        sawReturningAttr = true;
      }
    }
    assert.ok(upYs.some((y) => y > 80 && y < 780), `返程应有清晰中间上飞帧，实测: ${upYs.slice(0, 14).join(",")}`);
    assert.ok(sawReturningAttr, "返程前半段应开启平滑淡出态 data-shuttle-returning=true");
    assert.equal(parseTranslateY(bottomHost), 14, `返程落地应精确回到顶部 14px，实际: ${parseTranslateY(bottomHost)}`);
    const landedBar = bottomHost._shadow?.querySelector(".gb-bar");
    assert.equal(landedBar?.getAttribute("data-island"), "true", "返程落地后应为灵动岛态");
    assert.equal(landedBar?.getAttribute("data-island-compact"), "true", "返程落地后应切回对称紧凑小药丸");
    assert.equal(landedBar?.getAttribute("data-shuttle-returning"), null, "返程落地后应清除 returning 过渡标记");

    // 6C. 模拟对话页跨文档重载返回首页（sessionStorage 坐标接力）：新挂载即从底部飞回顶部
    globalThis.sessionStorage.setItem(
      "gemini_bridge_dock_handoff_v1",
      JSON.stringify({ left: 320, top: 858, width: 720, isHome: false, ts: Date.now() })
    );
    ov.destroy();

    const pill2 = new MockElement("input-area-v2", { class: "text-input-field" });
    pill2._rect = { left: 320, top: 420, width: 720, height: 64, right: 1040, bottom: 484 };
    pill2.append(new MockElement("div", { role: "textbox", contenteditable: "true" }));
    const doc2 = makeDoc(pill2);
    globalThis.location.pathname = "/app";

    const ov2 = mountGeminiBridgeOverlay({ transport: shuttleTransport, shadowMode: "open" });
    const bottomHost2 = doc2.querySelector('[data-gemini-bridge-host="bottom"]');
    assert.equal(parseTranslateY(bottomHost2), 858, "跨刷新返回首页首帧应从保存的底部位置起飞");
    const reloadUpYs = [];
    for (let i = 0; i < 65; i++) {
      stepFrames(1);
      reloadUpYs.push(parseTranslateY(bottomHost2));
    }
    assert.ok(reloadUpYs.some((y) => y > 80 && y < 780), "跨刷新返回首页应完整播放中间飞行帧");
    assert.equal(parseTranslateY(bottomHost2), 14, "跨刷新返回首页最终应落位顶部 14px");

    // 同态刷新（首页 -> 首页）不应误触发穿梭动画
    ov2.destroy();
    const pill3 = new MockElement("input-area-v2", { class: "text-input-field" });
    pill3._rect = { left: 320, top: 420, width: 720, height: 64, right: 1040, bottom: 484 };
    const doc3 = makeDoc(pill3);
    const ov3 = mountGeminiBridgeOverlay({ transport: shuttleTransport, shadowMode: "open" });
    const bottomHost3 = doc3.querySelector('[data-gemini-bridge-host="bottom"]');
    assert.equal(parseTranslateY(bottomHost3), 14, "首页同态刷新应直接落位顶部，不误触发穿梭");
    ov3.destroy();

    const nativeDoc = makeDoc();
    let closed = 0;
    const authChanges = [];
    const native = mountGeminiBridgeOverlay({
      transport: {
        ...shuttleTransport, mode: "desktop", closeDrawer: () => closed++,
        getDashboard: async () => ({
          ...await shuttleTransport.getDashboard(),
          capabilities: { desktopSecretUrl: authChanges.at(-1) ?? false },
        }),
        setDesktopSecretUrl: async (enabled) => { authChanges.push(enabled); return { enabled }; },
      },
      shadowMode: "open",
    });
    native.openDrawer("settings");
    await new Promise((r) => setTimeout(r, 20));
    const nativeTop = nativeDoc.querySelector('[data-gemini-bridge-host="top"]')._shadow;
    assert.equal(nativeDoc.querySelector('[data-gemini-bridge-host="bottom"]'), null, "桌面设置不重复挂载原生底栏");
    assert.ok(nativeTop.querySelector(".gb-drawer-body"));
    assert.equal(nativeTop.querySelector("slot"), null);
    nativeTop.querySelector(".gb-more-toggle").click();
    const authClick = (isTrusted) => nativeTop.querySelector('[data-action="desktop-auth"]')
      .dispatchEvent({ type: "click", isTrusted });
    authClick(false);
    authClick(true);
    assert.deepEqual(authChanges, []);
    authClick(true);
    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(authChanges, [true]);
    native.openDrawer("records");
    assert.equal(nativeDoc.querySelector('[data-gemini-bridge-host="bottom"]'), null);
    const controls = nativeTop.querySelector(".gb-drawer-head").querySelectorAll("button");
    controls.at(-1).click();
    assert.equal(closed, 1);
    native.destroy();

    const toolbarDoc = makeDoc();
    const tabs = [], toggles = [];
    let paired = false, attached = false, sent = false;
    const chatPath = "/app/dcba12";
    const toolbar = mountGeminiBridgeOverlay({
      shadowMode: "open",
      transport: {
        ...shuttleTransport, mode: "desktop", toolbarOnly: true, supportsTickets: true,
        openTab: tab => tabs.push(tab),
        enqueueNote: async () => {},
        getDashboard: async () => ({
          ...await shuttleTransport.getDashboard(),
          connections: paired ? [{ id: "conn_1", label: "Gemini" }] : [],
          chatSessions: [{ cid: "conn_1", path: chatPath }],
          capabilities: { sessionTickets: true },
        }),
        connectorState: async () => ({ available: true, active: attached, chatPath, sent }),
        setConnector: async (name, active, cid) => {
          toggles.push([name, active, cid]);
          attached = active;
          return { available: true, active, ticketFilled: active, chatPath };
        },
      },
    });
    await new Promise(r => setTimeout(r, 20));
    assert.equal(toolbarDoc.querySelector('[data-gemini-bridge-host="top"]'), null);
    const bar = toolbarDoc.querySelector('[data-gemini-bridge-host="bottom"]')._shadow;
    const action = name => bar.querySelector(`[data-action="${name}"]`);
    assert.ok(bar.querySelector('[data-s="waiting"]'));
    action("open-setup").click();
    assert.equal(action("activate-connector"), null);
    paired = true;
    await toolbar.refresh();
    assert.equal(bar.querySelector('[data-s="waiting"]'), null);
    assert.equal(action("activate-connector").getAttribute("data-activated"), "false");
    sent = true;
    await toolbar.refresh();
    assert.equal(action("activate-connector").getAttribute("data-activated"), "true");
    sent = false;
    await toolbar.refresh();
    action("open-settings").click();
    action("open-notes").click();
    bar.querySelector(".gb-bar-left").click();
    assert.deepEqual(tabs, ["setup", "settings", "notes", "records"]);
    const nativeLayout = {left:12, right:788, cx:400, top:50, width:660, motion:false};
    toolbar.setToolbarLayout({ ...nativeLayout, home:true });
    assert.equal(bar.querySelector(".gb-bar").getAttribute("data-island"), "true");
    action("activate-connector").dispatchEvent({ type: "click", isTrusted: false });
    assert.deepEqual(toggles, []);
    assert.equal(action("fill-chat-ticket"), null, "小钥匙按钮已合并到绿色激活按钮，不再单独渲染");
    for (let i = 0; i < 2; i++) {
      action("activate-connector").dispatchEvent({ type: "click", isTrusted: true });
      await new Promise(r => setTimeout(r, 10));
      assert.equal(action("activate-connector").getAttribute("data-activated"), "true");
      assert.deepEqual(toggles.at(-1), ["Gemini Bridge", true, "conn_1"]);
    }
    await toolbar.deactivateConnector();
    assert.equal(action("activate-connector").getAttribute("data-activated"), "false");
    assert.deepEqual(toggles.at(-1), ["Gemini Bridge", false, "conn_1"]);
    toolbar.setToolbarLayout({ ...nativeLayout, home:false, top:580 });
    assert.equal(bar.querySelector(".gb-bar").getAttribute("data-island"), "false");
    sent = true;
    await toolbar.refresh();
    assert.equal(action("activate-connector").getAttribute("data-activated"), "false");
    attached = true;
    await toolbar.refresh();
    assert.equal(action("activate-connector").getAttribute("data-activated"), "true");
    toolbar.destroy();

    const reviewDoc = makeDoc();
    const queue = ["one"].map(id => ({
      id, status: "pending", source: id, projectId: "pwqa", action: "write_file", targets: ["a"],
    }));
    let dismissals = 0;
    let fail = true;
    const review = mountGeminiBridgeOverlay({
      transport: {
        ...shuttleTransport, mode: "desktop", reviewOnly: true, closeDrawer: () => dismissals++,
        getDashboard: async () => ({
          ...await shuttleTransport.getDashboard(), pendingCount: 2, // Deliberately stale after both decisions.
        }),
        listApprovals: async () => ({ items: queue.map(a => ({ ...a })) }),
        decideApproval: async id => {
          if (fail) throw new Error("try again");
          const item = queue.find(a => a.id === id);
          item.status = "running";
          return { ...item };
        },
      }, shadowMode: "open",
    });
    review.openDrawer("settings", "one");
    await review.refresh();
    const reviewRoot = reviewDoc.querySelector('[data-gemini-bridge-host="top"]')._shadow;
    queue.unshift({ ...queue[0], id: "two", source: "two" });
    await review.refresh();
    assert.ok(reviewRoot.querySelector(".gb-source").textContent.includes("one"), "新请求不能替换正在看的审批");
    assert.equal(reviewRoot.querySelector(".gb-pager-num").textContent, "1/2");
    const allow = async () => {
      reviewRoot.querySelector(".gb-btn-primary").click();
      await new Promise(r => setTimeout(r, 20));
    };
    await allow();
    assert.equal(dismissals, 0, "审批失败时卡片保留");
    fail = false;
    await allow();
    assert.equal(dismissals, 0, "还有待审批请求时保留弹窗");
    assert.ok(reviewRoot.querySelector(".gb-source").textContent.includes("two"));
    await allow();
    await review.refresh();
    assert.equal(dismissals, 1, "审批完成自动关闭一次，运行中任务不阻止关闭");
    review.destroy();

    const staleDoc = makeDoc();
    const staleReview = mountGeminiBridgeOverlay({
      transport: { ...shuttleTransport, mode: "desktop", reviewOnly: true, closeDrawer: () => dismissals++ },
      shadowMode: "open",
    });
    staleReview.openDrawer("settings", "already-handled");
    await staleReview.refresh();
    assert.equal(dismissals, 2, "通知已过期时关闭，不留下空审批卡");
    assert.ok(!staleDoc.body.textContent.includes("当前没有待审批请求"));
    staleReview.destroy();

    const webDoc = makeDoc();
    const web = mountGeminiBridgeOverlay({ transport: shuttleTransport, shadowMode: "open" });
    await web.refresh();
    web.openDrawer("settings");
    const host = webDoc.querySelector('[data-gemini-bridge-host="top"]');
    const clickPage = target => {
      for (const listener of webDoc._listeners.get("click")) listener({ target, isTrusted: true });
    };
    clickPage(host);
    assert.ok(host._shadow.querySelector(".gb-drawer-body"));
    clickPage(webDoc.body);
    assert.equal(host._shadow.querySelector(".gb-drawer-body"), null);
    web.destroy();

    // 6D. Agent 的「跳过」卡先于主表单。可挪动时只给工具栏补足缺口，不能挤到独立固定的卡片。
    for (const fixedCard of [false, true]) {
      ssMap.clear();
      globalThis.location.pathname = "/agent";
      const answer = new MockElement("textarea");
      const card = new MockElement("section").append(answer, makeBtn("跳过"));
      const prompt = new MockElement("div", {
        contenteditable: "true", role: "textbox", "data-lexical-editor": "true", "aria-label": "问问 Gemini",
      });
      const form = new MockElement("form").append(prompt);
      form.style.marginBottom = "3px";
      const lift = () => parseFloat(form.style.marginBottom) - 3;
      form.getBoundingClientRect = () => ({
        left: 320, top: 812 - lift(), width: 720, height: 64, right: 1040, bottom: 876 - lift(),
      });
      prompt.getBoundingClientRect = form.getBoundingClientRect;
      card.getBoundingClientRect = () => {
        const top = 723 - (fixedCard ? 0 : lift());
        return { left: 280, top, width: 575, height: 64, right: 855, bottom: top + 64 };
      };
      answer.getBoundingClientRect = card.getBoundingClientRect;
      const agentDoc = makeDoc(card, form);
      agentDoc.elementsFromPoint = (_x, y) => {
        const r = card.getBoundingClientRect();
        return y >= r.top && y <= r.bottom ? [answer, card] : [];
      };
      const agent = mountGeminiBridgeOverlay({ transport: shuttleTransport, shadowMode: "open" });
      stepFrames(6);
      const bar = agentDoc.querySelector('[data-gemini-bridge-host="bottom"]');
      assert.equal(findComposerEditor(agentDoc), prompt, "不能向补充回答框输入连接器名");
      assert.equal(parseWidth(bar), 720, "工具栏以主表单为准，不跟随补充回答框");
      if (fixedCard) {
        assert.equal(lift(), 0, "上移会撞到独立回答框时必须撤回");
        assert.ok(parseTranslateY(bar) + 40 <= card.getBoundingClientRect().top - 6);
        const hitCard = agentDoc.elementsFromPoint;
        agentDoc.elementsFromPoint = () => [];
        emitWin("resize");
        stepFrames(3);
        assert.equal(lift(), 24, "卡片被跳过后工具栏应回到主输入框下方");
        agentDoc.elementsFromPoint = hitCard;
        emitWin("resize");
        stepFrames(3);
        assert.equal(lift(), 0, "后出现的卡片也不能压住已经抬起的输入框");
      } else {
        assert.equal(lift(), 24, "只补缺少的 24px，多帧不累加");
        assert.equal(parseTranslateY(bar), form.getBoundingClientRect().bottom + 6);
      }
      agent.destroy();
      assert.equal(form.style.marginBottom, "3px", "卸载时还原原生表单间距");
    }
  } finally {
    globalThis.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = origCancelRaf;
    globalThis.sessionStorage = origSessionStorage;
    globalThis.getComputedStyle = origGetCS;
    globalThis.window.addEventListener = origWinAdd;
    globalThis.window.removeEventListener = origWinRem;
  }
}
