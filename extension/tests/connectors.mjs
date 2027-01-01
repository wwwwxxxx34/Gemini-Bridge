import assert from "node:assert/strict";
import { MockWorkbenchBackend } from "../src/mock_fixtures.js";
import { activateGeminiConnector, deactivateGeminiConnector, extractConnectorMenuCandidates, fillChatTicketDraft, hasConnectorMentionInEditor, mountGeminiBridgeOverlay } from "../src/bridge_overlay.js";
import { MockElement, makeDoc } from "./dom.mjs";

// 8. 灵动岛「激活工具」一键挂载 MCP 连接测试（菜单分区识名 / 保留已输入文字 / 防重复 / 自动识名 / 多候选弹窗 / 失败撤回 / 设置保存）
{
  const makeMenuItem = (label) => {
    const item = new MockElement("div", { role: "menuitem", "aria-label": label }, label);
    item._rect = { left: 420, top: 360, width: 280, height: 34, right: 700, bottom: 394 };
    return item;
  };

  function makeGeminiMentionScene(menuSpecs, initialValue = "") {
    const doc = makeDoc();
    globalThis.document = doc;
    globalThis.location = { pathname: "/app/demo-chat" };

    const pill = new MockElement("div", { "data-gemini-bridge-composer": "1" });
    pill._rect = { left: 320, top: 760, width: 760, height: 64, right: 1080, bottom: 824 };
    const editor = new MockElement("textarea", { "aria-label": "为 Gemini 输入提示" });
    editor.value = initialValue;
    editor._rect = { left: 360, top: 770, width: 620, height: 40, right: 980, bottom: 810 };
    pill.append(editor);
    doc.body.children[0].append(pill);

    let menuEl = null;
    const picked = [];
    let suppressedWhileMenuOpened = false;
    const closeMenu = () => {
      if (menuEl) {
        menuEl.remove();
        menuEl = null;
      }
    };

    editor.addEventListener("input", () => {
      const val = String(editor.value || "");
      if (/^@(?:\s|$)/.test(val) && !menuEl) {
        if (doc.documentElement.getAttribute("data-gb-activating-mention") === "1") {
          suppressedWhileMenuOpened = true;
        }
        menuEl = new MockElement("div", { role: "menu" });
        menuEl._rect = { left: 360, top: 420, width: 320, height: 280, right: 680, bottom: 700 };
        for (const label of menuSpecs) {
          const item = makeMenuItem(label);
          item.addEventListener("click", () => {
            const cleanTitle = label.split(/[,，]/)[0].trim();
            picked.push(cleanTitle);
            // 模拟 Gemini 将头部 '@' 替换为官方 \ufeff<Name>\ufeff 芯片并保留原文字
            editor.value = String(editor.value || "").replace(/^@\s?/, `\ufeff${cleanTitle}\ufeff `);
            closeMenu();
          });
          menuEl.append(item);
        }
        doc.body.append(menuEl);
      }
    });

    return { doc, pill, editor, picked, closeMenu, wasSuppressed: () => suppressedWhileMenuOpened };
  }

  // 8A. 菜单分区解析：正确隔离 Skill、内置 Google 应用与自定义 MCP
  {
    const scene = makeGeminiMentionScene([
      "local-code-helper, Access local code",
      "查看所有 skill",
      "Google Keep, Notes app",
      "Google 云端硬盘, Drive files",
      "Gmail, Email",
      "Workspace, Retrieve info",
      "Gemini Bridge",
      "查看所有关联应用, Connect apps",
    ]);
    scene.editor.value = "@";
    scene.editor.dispatchEvent({ type: "input" });
    const parsed = extractConnectorMenuCandidates(scene.doc);
    assert.deepEqual(parsed.skills.map((s) => s.name), ["local-code-helper"], "Skill 应归入 skills 分区");
    assert.deepEqual(parsed.customApps.map((c) => c.name), ["Gemini Bridge"], "应过滤 Google 内置应用，只剩自定义 MCP");
    scene.closeMenu();
  }

  // 8B. 灵动岛点击「激活工具」：精准命中默认连接名、保留用户已写文字、二次点击不重复插入
  {
    const scene = makeGeminiMentionScene(
      [
        "local-code-helper, Access local code",
        "查看所有 skill",
        "Gmail, Email",
        "Google Keep, Notes",
        "Gemini Bridge",
        "查看所有关联应用",
      ],
      "帮我扫描本地项目文件"
    );
    let savedName = "";
    const transport = {
      mode: "extension",
      defaultConnectorName: "Gemini Bridge",
      getConnectorName: async () => savedName,
      setConnectorName: async (v) => {
        savedName = v;
      },
      getDashboard: async () => ({
        service: { state: "ready", version: "0.1.1", port: 47645 },
        enforcement: "active",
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
      listActivity: async () => ({ items: [], nextCursor: null }),
    };
    const ov = mountGeminiBridgeOverlay({ transport, shadowMode: "open" });
    await new Promise((r) => setTimeout(r, 30));
    const bottom = scene.doc.querySelector('[data-gemini-bridge-host="bottom"]');
    const actBtn = bottom._shadow.querySelector('[data-action="activate-connector"]');
    assert.ok(actBtn, "服务就绪时灵动岛应显示「激活」按钮");
    assert.ok(actBtn.textContent.includes("激活"));

    actBtn.click();
    await new Promise((r) => setTimeout(r, 240));
    assert.deepEqual(scene.picked, ["Gemini Bridge"], "应选中 Gemini Bridge 菜单项");
    assert.equal(scene.wasSuppressed(), true, "触发 @ 菜单瞬间应已挂上静默防闪烁标记");
    assert.equal(scene.doc.documentElement.getAttribute("data-gb-activating-mention"), null, "激活完成后应清理防闪烁标记");
    assert.equal(scene.editor.value, "\ufeffGemini Bridge\ufeff 帮我扫描本地项目文件", "应在输入头部注入官方芯片并完整保留用户已有输入");
    assert.equal(hasConnectorMentionInEditor(scene.editor, "Gemini Bridge"), true);
    const glowShell = bottom._shadow.querySelector(".gb-bar-shell");
    assert.equal(glowShell?.getAttribute("data-glow"), "on", "激活完成后灵动岛应亮起旋转流光光晕");
    assert.ok(bottom._shadow.querySelector(".gb-bar-orbit"), "激活完成后应挂载流光旋转轨道层");
    const activatedBtn = bottom._shadow.querySelector('[data-action="activate-connector"]');
    assert.equal(activatedBtn?.getAttribute("data-activated"), "true", "激活后按钮应保持已激活状态");
    assert.ok(activatedBtn?.className.includes("gb-bar-icon-btn"), "激活后按钮应收紧为紧凑绿勾芯片");
    assert.ok((activatedBtn?.querySelector("svg")?.children.length ?? 0) > 0, "已激活按钮的 check 对勾图标应包含真实 SVG path");

    // 再次点击「已激活」绿色按钮 -> 不再取消激活，而是保持激活态（用于重发凭证/重挂工具）；通过 API 调用 deactivateConnector 仍可移除芯片并恢复未激活
    const reclickBtn = bottom._shadow.querySelector('[data-action="activate-connector"]');
    reclickBtn.click();
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(bottom._shadow.querySelector('[data-action="activate-connector"]')?.getAttribute("data-activated"), "true", "点击绿色按钮应保持已激活状态而不是取消激活");
    ov.deactivateConnector();
    assert.equal(scene.editor.value, "帮我扫描本地项目文件", "取消激活应移除芯片并完整保留用户原本文字");
    const afterOffBtn = bottom._shadow.querySelector('[data-action="activate-connector"]');
    assert.equal(afterOffBtn?.getAttribute("data-activated"), "false", "取消激活后按钮应恢复为未激活态");
    assert.ok(afterOffBtn?.textContent.includes("激活"), "取消激活后文案应恢复「激活」");
    assert.notEqual(bottom._shadow.querySelector(".gb-bar-shell")?.getAttribute("data-glow"), "on", "取消激活后流光应停止常亮");

    // 再次点击仅写入草稿、未真正发送 -> 切走再切回该会话不应误判为已激活
    afterOffBtn.click();
    await new Promise((r) => setTimeout(r, 240));
    assert.equal(bottom._shadow.querySelector('[data-action="activate-connector"]')?.getAttribute("data-activated"), "true");

    // 切回新对话首页且清空输入框 -> 按钮应自动恢复回「激活」，光晕切入 fading 熄灭
    scene.editor.value = "";
    globalThis.location = { pathname: "/app" };
    ov.refresh(false);
    await new Promise((r) => setTimeout(r, 30));
    const resetBtn = bottom._shadow.querySelector('[data-action="activate-connector"]');
    assert.equal(resetBtn?.getAttribute("data-activated"), "false", "切到空的新对话后应恢复未激活状态");
    assert.ok(resetBtn?.textContent.includes("激活"), "切到新对话后文案应恢复「激活」");
    assert.notEqual(bottom._shadow.querySelector(".gb-bar-shell")?.getAttribute("data-glow"), "on", "未激活状态下流光不应继续常亮");

    // 切回刚才仅点激活但未发送的会话 -> 应保持未激活，不能误报已激活
    globalThis.location = { pathname: "/app/demo-chat" };
    ov.refresh(false);
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(
      bottom._shadow.querySelector('[data-action="activate-connector"]')?.getAttribute("data-activated"),
      "false",
      "仅在草稿点了激活但未发送，切回来后不应显示已激活"
    );

    // 重新激活并按 Enter 真正发出消息 -> 即使清空输入框切走再切回，该会话持久保持「已激活」并持续流转光晕
    bottom._shadow.querySelector('[data-action="activate-connector"]').click();
    await new Promise((r) => setTimeout(r, 240));
    for (const fn of [...(scene.doc._listeners.get("keydown") ?? [])]) {
      fn({ key: "Enter", shiftKey: false, isComposing: false, target: scene.editor, composedPath: () => [scene.editor] });
    }
    scene.editor.value = "";
    globalThis.location = { pathname: "/app" };
    ov.refresh(false);
    await new Promise((r) => setTimeout(r, 30));
    globalThis.location = { pathname: "/app/demo-chat" };
    ov.refresh(false);
    await new Promise((r) => setTimeout(r, 30));
    const backBtn = bottom._shadow.querySelector('[data-action="activate-connector"]');
    assert.equal(backBtn?.getAttribute("data-activated"), "true", "真正发出消息后回到该会话应持续保持「已激活」");
    assert.equal(bottom._shadow.querySelector(".gb-bar-shell")?.getAttribute("data-glow"), "on", "已激活会话下流光应持续保持旋转");

    // 重新填回芯片验证调用 activateConnector 不重复插入
    scene.editor.value = "\ufeffGemini Bridge\ufeff ";
    const prevPickLen = scene.picked.length;
    const secondRes = await ov.activateConnector();
    assert.equal(secondRes.status, "already_active");
    assert.equal(scene.picked.length, prevPickLen, "已挂载时不应重复点击菜单");

    // 验证 contenteditable 内不可编辑芯片节点（Quill Blot 形态）可被 deactivateGeminiConnector 干净移除
    const ceDoc = makeDoc();
    const cePill = new MockElement("div", { "data-gemini-bridge-composer": "1" });
    const ceEd = new MockElement("div", { contenteditable: "true", role: "textbox" });
    const ceP = new MockElement("p");
    const chipWrap = new MockElement("span", { class: "ql-mention-blot", contenteditable: "false" });
    chipWrap.append(new MockElement("span", {}, "\ufeffGemini Bridge\ufeff"));
    const userSpan = new MockElement("span", {}, "检查目录");
    ceP.append(chipWrap, userSpan);
    ceEd.append(ceP);
    cePill.append(ceEd);
    ceDoc.body.children[0].append(cePill);
    assert.equal(hasConnectorMentionInEditor(ceEd, "Gemini Bridge"), true);
    const deRes = deactivateGeminiConnector({ doc: ceDoc, pillEl: cePill, targetName: "Gemini Bridge" });
    assert.equal(deRes.removedFromEditor, true);
    assert.equal(hasConnectorMentionInEditor(ceEd, "Gemini Bridge"), false, "芯片 DOM 节点应被彻底移除");
    assert.equal(ceEd.textContent.trim(), "检查目录", "移除芯片后应保留用户原文字");
    ov.destroy();

    const ticketScene = makeGeminiMentionScene(["Gmail, Email", "Gemini Bridge"], "保留这句");
    globalThis.location.pathname = "/app";
    ticketScene.editor.setRangeText = function (value, start, end) {
      this.value = this.value.slice(0, start) + value + this.value.slice(end);
    };
    const token = "70000000-0000-4000-a000-000000000002";
    const ticketRequests = [];
    const dashboard = await transport.getDashboard();
    dashboard.capabilities.sessionTickets = true;
    dashboard.capabilities.sessionProjects = true;
    dashboard.projects.push({ id: "draft-project", path: "/workspace/draft-project", tasks: [] });
    const projectRequests = [];
    const ticketOverlay = mountGeminiBridgeOverlay({ shadowMode: "open", transport: {
      ...transport, getDashboard: async () => dashboard,
      chatTicket: async (...args) => { ticketRequests.push(args); return { sessionToken: token, project: "demo-app" }; },
      setSessionProject: async (cid, path, project) => {
        projectRequests.push({ cid, path, project });
        if (projectRequests.length === 1) throw new Error("Workspace save unavailable");
        return { cid, path, project, mode: "inherit", revision: 2 };
      },
    }});
    await new Promise(resolve => setTimeout(resolve, 40));
    const ticketBottom = ticketScene.doc.querySelector('[data-gemini-bridge-host="bottom"]')._shadow;
    const ticketTop = ticketScene.doc.querySelector('[data-gemini-bridge-host="top"]')._shadow;
    ticketBottom.querySelector('[data-action="open-settings"]').click();
    ticketTop.querySelector(".gb-proj-trigger").click();
    ticketTop.querySelectorAll(".gb-proj-item").find((el) => el.textContent.includes("draft-project")).click();
    await ticketOverlay.activateConnector();
    assert.equal(projectRequests.length, 1);
    assert.ok(!ticketScene.editor.value.includes(token), "未保存工作区时不能填入凭证");
    const activated = await ticketOverlay.activateConnector();
    assert.equal(projectRequests.length, 2);
    assert.deepEqual(projectRequests[0], projectRequests[1]);
    assert.equal(projectRequests[1].project, "draft-project");
    assert.equal(activated.status, "already_active");
    assert.equal(ticketRequests[0][0], "conn-1");
    assert.match(ticketRequests[0][1], /^draft:/);
    assert.ok(ticketScene.editor.value.includes("保留这句"));
    assert.ok(ticketScene.editor.value.includes(token));
    ticketScene.doc.body.append(new MockElement("user-query", {}, ticketScene.editor.value));
    ticketScene.editor.value = "这是新草稿";
    globalThis.location.pathname = "/app/new-chat";
    await ticketOverlay.refresh(false);
    assert.ok(ticketRequests.some(([cid, path, proof]) => cid === "conn-1" && path === "/app/new-chat" && proof === token));
    assert.equal(ticketScene.editor.value, "这是新草稿");
    const ticketShadow = ticketScene.doc.querySelector('[data-gemini-bridge-host="bottom"]')._shadow;
    assert.equal(ticketShadow.querySelector('[data-action="fill-chat-ticket"]'), null, "底栏不再单独渲染小钥匙按钮");
    const greenBtn = ticketShadow.querySelector('[data-action="activate-connector"]');
    greenBtn.dispatchEvent({ type: "click", isTrusted: true, shiftKey: false });
    await new Promise(resolve => setTimeout(resolve, 180));
    assert.ok(ticketScene.editor.value.includes("\ufeffGemini Bridge\ufeff"), "点击绿色按钮应挂载工具芯片");
    assert.ok(!ticketScene.editor.value.includes("会话编号：" + token), "已绑定对话页普通点击绿色按钮应仅挂工具，不再重注会话凭证");
    assert.ok(ticketScene.editor.value.includes("这是新草稿"), "点击绿色按钮应保留原有草稿内容");
    ticketScene.editor.value = "这是新草稿";
    const greenBtn2 = ticketScene.doc.querySelector('[data-gemini-bridge-host="bottom"]')._shadow.querySelector('[data-action="activate-connector"]');
    greenBtn2.dispatchEvent({ type: "click", isTrusted: true, shiftKey: true });
    await new Promise(resolve => setTimeout(resolve, 180));
    assert.ok(ticketScene.editor.value.includes("\ufeffGemini Bridge\ufeff"), "Shift+点击绿色按钮应挂载工具芯片");
    assert.ok(ticketScene.editor.value.includes("会话编号：" + token), "Shift+点击绿色按钮应强制重注会话凭证");
    assert.ok(ticketScene.editor.value.includes("这是新草稿"), "Shift+点击绿色按钮应保留原有草稿内容");
    ticketOverlay.destroy();
  }

  // 8B-2. 输入框草稿里已残留孤立 '@' 或 '@@' 时点击激活，也能自动清理残留并成功激活
  {
    const scene = makeGeminiMentionScene(["Gmail, Email", "Gemini Bridge", "查看所有关联应用"], "@");
    const res = await activateGeminiConnector({
      doc: scene.doc,
      pillEl: scene.pill,
      targetName: "Gemini Bridge",
      timeoutMs: 300,
    });
    assert.equal(res.status, "activated", "输入框已有残留 '@' 时应自动清理重触发并成功激活");
    assert.equal(scene.editor.value, "\ufeffGemini Bridge\ufeff ", "激活后不应残留多余 '@'");
  }

  // 8C. 用户起名非默认值，但菜单中恰好仅有 1 个自定义 MCP -> 自动识别、选中并持久记住
  {
    const scene = makeGeminiMentionScene(
      ["Gmail, Email", "Google Docs, Docs", "My Workstation MCP", "查看所有关联应用"],
      ""
    );
    let savedName = "";
    const transport = {
      mode: "extension",
      defaultConnectorName: "Gemini Bridge",
      getConnectorName: async () => savedName,
      setConnectorName: async (v) => {
        savedName = v;
      },
      getDashboard: async () => ({
        service: { state: "ready", version: "0.1.1", port: 47645 },
        enforcement: "active",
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
      listActivity: async () => ({ items: [], nextCursor: null }),
    };
    const ov = mountGeminiBridgeOverlay({ transport, shadowMode: "open" });
    await new Promise((r) => setTimeout(r, 30));
    const res = await ov.activateConnector();
    assert.equal(res.status, "activated");
    assert.equal(res.autoDetected, true);
    assert.equal(res.name, "My Workstation MCP");
    assert.equal(savedName, "My Workstation MCP", "自动识别成功后应自动记住连接名");
    assert.equal(scene.editor.value, "\ufeffMy Workstation MCP\ufeff ");
    ov.destroy();
  }

  // 8D. 多个自定义连接且无精确匹配 -> 撤回临时 '@' 不污染原输入，弹出候选选择卡，点选后记住并激活
  {
    const scene = makeGeminiMentionScene(
      ["Gmail, Email", "Workstation Alpha", "Workstation Beta", "查看所有关联应用"],
      "检查当前目录"
    );
    let savedName = "";
    const transport = {
      mode: "extension",
      defaultConnectorName: "Gemini Bridge",
      getConnectorName: async () => savedName,
      setConnectorName: async (v) => {
        savedName = v;
      },
      getDashboard: async () => ({
        service: { state: "ready", version: "0.1.1", port: 47645 },
        enforcement: "active",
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
      listActivity: async () => ({ items: [], nextCursor: null }),
    };
    const ov = mountGeminiBridgeOverlay({ transport, shadowMode: "open" });
    await new Promise((r) => setTimeout(r, 30));
    const res = await ov.activateConnector();
    assert.equal(res.status, "needs_choice");
    assert.deepEqual(res.candidates, ["Workstation Alpha", "Workstation Beta"]);
    assert.equal(scene.editor.value, "检查当前目录", "多候选未选定时应干净撤回临时 '@'，保留用户原文字");

    const top = scene.doc.querySelector('[data-gemini-bridge-host="top"]');
    const picker = top._shadow.querySelector('[data-card="connector-picker"]');
    assert.ok(picker, "应弹出自定义连接选择卡");
    const betaBtn = picker.querySelector('[data-connector-choice="Workstation Beta"]');
    assert.ok(betaBtn);
    scene.closeMenu();
    betaBtn.click();
    await new Promise((r) => setTimeout(r, 240));
    assert.equal(savedName, "Workstation Beta", "点选候选后应持久化保存连接名");
    assert.equal(scene.editor.value, "\ufeffWorkstation Beta\ufeff 检查当前目录", "点选后应立即在头部完成芯片挂载并保留原文字");
    ov.destroy();
  }

  // 8E. 菜单仅含官方内置应用（无自定义 MCP）-> 撤回 ' @' 返回 not_found，且绝不在 Quill 风格编辑器下产生双重 '@@'
  {
    const scene = makeGeminiMentionScene(["Gmail, Email", "Google Keep, Notes", "查看所有关联应用"], "hello");
    const direct = await activateGeminiConnector({
      doc: scene.doc,
      pillEl: scene.pill,
      targetName: "Gemini Bridge",
      timeoutMs: 200,
    });
    assert.equal(direct.status, "not_found");
    assert.equal(scene.editor.value, "hello", "未找到目标连接时必须干净撤回临时 ' @'");
    assert.equal(scene.doc.documentElement.getAttribute("data-gb-activating-mention"), null, "未找到连接退出时也必须清理防闪烁标记");

    // 模拟 Quill：execCommand 与 beforeinput 都会各自插入文本，确认不会同时触发造成 '@@'
    const qDoc = makeDoc();
    globalThis.document = qDoc;
    const qPill = new MockElement("div", { "data-gemini-bridge-composer": "1" });
    const qEd = new MockElement("div", { contenteditable: "true", role: "textbox" });
    const qP = new MockElement("p", {}, "");
    qEd.append(qP);
    qPill.append(qEd);
    qDoc.body.children[0].append(qPill);
    let qMenu = null;
    const openIfSingleAt = () => {
      if (qEd.textContent === "@" && !qMenu) {
        qMenu = new MockElement("div", { role: "menu" });
        const item = makeMenuItem("Gemini Bridge");
        item.addEventListener("click", () => {
          qP.textContent = "\ufeffGemini Bridge\ufeff ";
          qMenu.remove();
          qMenu = null;
        });
        qMenu.append(item);
        qDoc.body.append(qMenu);
      }
    };
    qEd.addEventListener("beforeinput", (ev) => {
      if (ev?.inputType === "insertText" && ev?.data) {
        qP.textContent += ev.data;
        openIfSingleAt();
      }
    });
    qDoc.execCommand = (cmd, _ui, val) => {
      if (cmd === "insertText") {
        qP.textContent += String(val || "");
        openIfSingleAt();
        return true;
      }
      if (cmd === "delete") {
        qP.textContent = qP.textContent.slice(0, -1);
        return true;
      }
      return false;
    };
    const qRes = await activateGeminiConnector({ doc: qDoc, pillEl: qPill, targetName: "Gemini Bridge", timeoutMs: 300 });
    assert.equal(qRes.status, "activated", "Quill 编辑器下应只插入单个 '@' 并成功激活，绝不产生 '@@'");
    assert.equal(qP.textContent, "\ufeffGemini Bridge\ufeff ");
  }

  // 8F. Quill 多段正文暂存-清空-空框挂芯片-回填正文（以及超时还原）
  {
    const makeQuillMultiScene = (allowMenu) => {
      const qDoc = makeDoc();
      globalThis.document = qDoc;
      const qPill = new MockElement("div", { "data-gemini-bridge-composer": "1" });
      const qEd = new MockElement("div", { contenteditable: "true", role: "textbox" });
      const blankP = new MockElement("p", {});
      blankP.append(new MockElement("br", {}));
      qEd.append(new MockElement("p", {}, "第一段说明"), blankP, new MockElement("p", {}, "第二段补充"));
      qPill.append(qEd);
      qDoc.body.children[0].append(qPill);
      let qMenu = null;
      let selectedAll = false;
      const openOnlyWhenEmptyAt = () => {
        if (allowMenu && qEd.textContent === "@" && !qMenu) {
          qMenu = new MockElement("div", { role: "menu" });
          const item = makeMenuItem("Gemini Bridge");
          item.addEventListener("click", () => {
            while (qEd.firstChild) qEd.firstChild.remove();
            qEd.append(new MockElement("p", {}, "\ufeffGemini Bridge\ufeff "));
            qMenu.remove();
            qMenu = null;
          });
          qMenu.append(item);
          qDoc.body.append(qMenu);
        }
      };
      qDoc.execCommand = (cmd, _ui, val) => {
        if (cmd === "selectAll") {
          selectedAll = true;
          return true;
        }
        if (cmd === "delete") {
          if (selectedAll) {
            while (qEd.firstChild) qEd.firstChild.remove();
            qEd.append(new MockElement("p", {}, ""));
            selectedAll = false;
            return true;
          }
          const last = qEd.children[qEd.children.length - 1];
          if (last) last.textContent = String(last.textContent || "").slice(0, -1);
          return true;
        }
        if (cmd === "insertParagraph") {
          selectedAll = false;
          qEd.append(new MockElement("p", {}, ""));
          return true;
        }
        if (cmd === "insertText") {
          selectedAll = false;
          // 模拟真实 Firefox + Quill 行为：单次 insertText 里的 '\n' 会被吞掉，必须依赖 insertParagraph 分段
          const stripped = String(val || "").replace(/\r?\n/g, "");
          let last = qEd.children[qEd.children.length - 1];
          if (!last) {
            last = new MockElement("p", {}, "");
            qEd.append(last);
          }
          last.textContent += stripped;
          openOnlyWhenEmptyAt();
          return true;
        }
        return false;
      };
      return { qDoc, qPill, qEd };
    };

    const okScene = makeQuillMultiScene(true);
    const okRes = await activateGeminiConnector({
      doc: okScene.qDoc,
      pillEl: okScene.qPill,
      targetName: "Gemini Bridge",
      timeoutMs: 300,
    });
    assert.equal(okRes.status, "activated", "已有含空行的多段正文时，通过暂存清空后空框触发 @ 应稳定激活");
    const okParagraphs = okScene.qEd.children.map((p) => p.textContent);
    assert.deepEqual(
      okParagraphs,
      ["\ufeffGemini Bridge\ufeff 第一段说明", "", "第二段补充"],
      "芯片应注入头部并无损保留每一段换行与空行"
    );

    const failScene = makeQuillMultiScene(false);
    const failRes = await activateGeminiConnector({
      doc: failScene.qDoc,
      pillEl: failScene.qPill,
      targetName: "Gemini Bridge",
      timeoutMs: 120,
    });
    assert.equal(failRes.status, "menu_timeout", "无菜单时应返回 menu_timeout");
    const restoredParagraphs = failScene.qEd.children.map((p) => p.textContent);
    assert.deepEqual(restoredParagraphs, ["第一段说明", "", "第二段补充"], "激活失败时必须原样还原含空行的多段正文");

    // 8G. 带会话编号时，通过 beforeRestore + headerMode 渲染自然多行抬头（芯片 -> 会话编号 -> 空行 -> 多段正文）
    const ticketScene = makeQuillMultiScene(true);
    const demoToken = "GB-4F8A-9C2E-1B7D";
    const ticketRes = await activateGeminiConnector({
      doc: ticketScene.qDoc,
      pillEl: ticketScene.qPill,
      targetName: "Gemini Bridge",
      timeoutMs: 300,
      beforeRestore: async ({ editor }) => {
        fillChatTicketDraft(editor, demoToken, ticketScene.qDoc, { headerMode: true });
      },
    });
    assert.equal(ticketRes.status, "activated");
    assert.deepEqual(
      ticketScene.qEd.children.map((p) => p.textContent),
      ["\ufeffGemini Bridge\ufeff ", `会话编号：${demoToken}`, "", "第一段说明", "", "第二段补充"],
      "应按「工具芯片 / 会话编号 / 空行 / 多段正文」自然抬头格式填入"
    );

    // 取消激活时，工具芯片、会话编号与抬头空行应一并清除，完整保留多段正文与中间空行
    const deactRes = deactivateGeminiConnector({
      doc: ticketScene.qDoc,
      pillEl: ticketScene.qPill,
      targetName: "Gemini Bridge",
    });
    assert.equal(deactRes.removedFromEditor, true, "取消激活应同时清理芯片和会话编号");
    assert.deepEqual(
      ticketScene.qEd.children.map((p) => p.textContent.trim()),
      ["第一段说明", "", "第二段补充"],
      "取消激活后不应残留会话编号或抬头空行，且应完整保留用户正文与中间空行"
    );
  }

  // Firefox 实页：锁形图标在内联样式中，名称和尾随空格都是 Lexical 文本，没有不可编辑外壳或 BOM。
  {
    const name = "Linux Files Lisa";
    const token = "GB-ABCD-0123-FADE";
    const leaf = (text) => new MockElement("span", { "data-lexical-text": "true" }, text);
    const chip = leaf(name);
    const line = new MockElement("p").append(chip, leaf(" "));
    const editor = new MockElement("div", {
      contenteditable: "true", role: "textbox", "data-lexical-editor": "true",
    }).append(line);
    const form = new MockElement("form").append(editor);
    const user = new MockElement("section", { "aria-label": "你" }, "你好");
    const doc = makeDoc(new MockElement("article").append(user), form);
    globalThis.location = { pathname: "/app/lexical-mention" };
    assert.equal(hasConnectorMentionInEditor(editor, name), false, "同名普通文字不是工具");
    chip.setAttribute("style", "--test-mention-chip-icon-source: url(icon.png)");
    assert.equal(hasConnectorMentionInEditor(editor, "Linux Files"), false, "工具名必须完整匹配");
    assert.equal(hasConnectorMentionInEditor(editor, name), true);
    line.replaceChildren();
    let selected = 0;
    doc.execCommand = (cmd, _ui, value) => {
      if (cmd !== "insertText") return false;
      line.append(leaf(value));
      if (value === "@") {
        const item = makeMenuItem(name);
        item.addEventListener("click", () => {
          selected++;
          item.remove();
          line.replaceChildren(chip, leaf(" "));
        });
        doc.body.append(item);
      }
      return true;
    };
    const dashboard = await new MockWorkbenchBackend("single_workspace").getDashboard();
    dashboard.capabilities.sessionTickets = true;
    const requests = [];
    const ov = mountGeminiBridgeOverlay({ shadowMode: "open", transport: {
      mode: "extension", defaultConnectorName: name,
      getDashboard: async () => dashboard,
      listApprovals: async () => ({ items: [] }),
      listActivity: async () => ({ items: [] }),
      chatTicket: async (_cid, _path, _proof, lookupOnly) => {
        requests.push(lookupOnly ? "lookup" : "issue");
        return { sessionToken: lookupOnly && requests.length === 1 ? null : token };
      },
    }});
    try {
      await ov.refresh();
      assert.equal((await ov.activateConnector(name)).status, "activated");
      assert.deepEqual(requests, ["lookup", "issue"]);
      assert.equal((await ov.activateConnector(name)).status, "already_active");
      assert.equal(selected, 1, "重试不能重复选择工具");
      assert.equal(line.firstChild, chip, "写入凭证时必须保留原生工具标签");
      assert.equal(editor.textContent.split("会话编号：" + token).length, 2, "凭证应写入且只写入一次");
    } finally {
      ov.destroy();
    }
  }

  // #34：新版 Gemini 的历史消息是带轮次标签的 section，Lexical 在下一次更新才提交输入。
  for (const [mode, label] of [["initial", "你"], ["reattach", "你（第 2 轮）"]]) {
    const token = "GB-1234-5678-9ABC";
    const wrong = "会话编号：GB-FFFF-FFFF-FFFF";
    const user = new MockElement("section", { "aria-label": label }, "你好");
    const article = new MockElement("article").append(
      new MockElement("section", { "aria-label": "Gemini（第 1 轮）" }, wrong),
      new MockElement("section", { "aria-label": "你的回复" }, wrong),
      user
    );
    const editor = new MockElement("div", { contenteditable: "true", role: "textbox", "data-lexical-editor": "true" });
    const line = new MockElement("p");
    editor.append(line);
    const pill = new MockElement("div", { "data-gemini-bridge-composer": "1" }).append(editor);
    const doc = makeDoc(article, pill, new MockElement("section", { "aria-label": "你" }, wrong));
    globalThis.location = { pathname: "/app/issue-34-" + mode };
    const inserts = [];
    const chip = "\ufeffGemini Bridge\ufeff ";
    function commitLater(text) {
      inserts.push(text);
      setTimeout(() => {
        line.textContent += text;
        if (text !== "@") return;
        const item = makeMenuItem("Gemini Bridge");
        item.addEventListener("click", () => {
          item.remove();
          setTimeout(() => { line.textContent = chip; }, 65);
        });
        doc.body.append(item);
      }, 10);
    }
    doc.execCommand = (cmd, _ui, text) => {
      if (cmd !== "insertText") return false;
      commitLater(text);
      return true;
    };
    // Firefox 忽略 ClipboardEventInit.clipboardData，只把 dataType/data 放进粘贴事件。
    if (mode === "initial") {
      doc.defaultView = {
        DataTransfer: class extends Map {
          setData(type, value) { this.set(type, value); }
          getData(type) { return this.get(type); }
        },
        ClipboardEvent: class extends Event {
          constructor(type, init) {
            super(type, init);
            this.clipboardData = new doc.defaultView.DataTransfer();
            if (init.dataType) this.clipboardData.setData(init.dataType, init.data);
          }
        },
      };
      editor.addEventListener("paste", (event) => {
        event.preventDefault();
        const text = event.clipboardData.getData("text/plain");
        assert.ok(text, "不能向编辑器发送空的粘贴事件");
        commitLater(text);
      });
    }
    const dashboard = await new MockWorkbenchBackend("single_workspace").getDashboard();
    dashboard.capabilities.sessionTickets = true;
    const requests = [];
    let afterIssue;
    const ov = mountGeminiBridgeOverlay({ shadowMode: "open", transport: {
      mode: "extension",
      getDashboard: async () => dashboard,
      listApprovals: async () => ({ items: [] }),
      listActivity: async () => ({ items: [] }),
      chatTicket: async (_cid, _path, proof, lookupOnly) => {
        requests.push({ proof, lookupOnly });
        if (!lookupOnly && afterIssue) setTimeout(afterIssue, 0);
        return { sessionToken: lookupOnly ? null : token };
      },
    }});
    try {
      if (mode === "initial") {
        // 刷新时总览已返回、审批和活动还在加载，工具栏提前重绘后立刻点击。
        await Promise.resolve();
        ov.openDrawer("settings");
      } else {
        await ov.refresh();
      }
      const bar = doc.querySelector('[data-gemini-bridge-host="bottom"]')._shadow;
      const activate = () => bar.querySelector('[data-action="activate-connector"]');
      assert.equal(activate().getAttribute("data-activated"), "false", "模型回复里的编号不是用户凭证");
      activate().dispatchEvent({ type: "click", isTrusted: true });
      const deadline = Date.now() + 2000;
      while (activate().disabled && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10));
      assert.deepEqual(requests, [{ proof: null, lookupOnly: true }, { proof: undefined, lookupOnly: undefined }]);
      assert.equal(editor.textContent.trimEnd(), chip + "\n会话编号：" + token);
      assert.equal(activate().getAttribute("data-activated"), "true");
      user.textContent = "会话编号：" + token;
      await ov.activateConnector();
      assert.equal(requests.at(-1).proof, token, "只从真实用户消息恢复已有编号");
      assert.equal(inserts.length, 2, "重复激活不得再次插入 @ 或编号");
      user.remove();
      const empty = await ov.activateConnector();
      assert.match(empty.message, /请等聊天记录加载/);
      assert.equal(requests.at(-1).lookupOnly, true, "没有用户历史时禁止签发");

      article.append(new MockElement("section", { "aria-label": "You (Turn 3)" }, "Hello"));
      line.textContent = chip;
      if (mode === "reattach") {
        const originalExecCommand = doc.execCommand;
        doc.execCommand = () => true;
        const ignored = await ov.activateConnector();
        assert.match(ignored.message, /无法填入/, "浏览器返回成功但没有写入，不能提示成功");
        doc.execCommand = originalExecCommand;
      }
      afterIssue = () => {
        if (mode === "initial") location.pathname = "/app/switched";
        else editor.remove();
      };
      const switched = await ov.activateConnector();
      assert.match(switched.message, /切换/, "等待选区稳定期间切换会话或编辑器必须中止");
      assert.equal(inserts.length, 2, "不向切换后的聊天写入凭证");
    } finally {
      ov.destroy();
    }
  }

  // 私人助理的固定路径没有普通聊天的 article。必须使用原路径，不生成草稿键或借用其他聊天的凭证。
  for (const pathname of ["/agent", "/u/2/agent"]) {
    const scene = makeGeminiMentionScene(["Gemini Bridge"]);
    globalThis.location.pathname = pathname;
    scene.editor.setRangeText = function (text, start, end) {
      this.value = this.value.slice(0, start) + text + this.value.slice(end);
    };
    const dashboard = await new MockWorkbenchBackend("single_workspace").getDashboard();
    dashboard.capabilities.sessionTickets = true;
    dashboard.chatSessions = [{ cid: "other", path: pathname, mode: "disabled" }];
    const requests = [];
    const ov = mountGeminiBridgeOverlay({ shadowMode: "open", transport: {
      mode: "extension", getDashboard: async () => dashboard,
      listApprovals: async () => ({ items: [] }),
      listActivity: async () => ({ items: [] }),
      chatTicket: async (_cid, path, proof, lookupOnly) => {
        requests.push({ path, proof, lookupOnly });
        return { sessionToken: "GB-ABCD-1234-ABCD" };
      },
    }});
    try {
      await ov.refresh();
      const bar = scene.doc.querySelector('[data-gemini-bridge-host="bottom"]')._shadow;
      assert.equal(bar.querySelector('[data-action="activate-connector"]').getAttribute("data-activated"), "false");
      assert.equal((await ov.activateConnector("Gemini Bridge")).status, "activated");
      assert.deepEqual(requests, [{ path: pathname, proof: undefined, lookupOnly: undefined }]);
      assert.match(scene.editor.value, /会话编号：GB-ABCD-1234-ABCD/);
    } finally {
      ov.destroy();
    }
  }
}
