import assert from "node:assert/strict";
import { extractRevealableLocalPath, isBridgeConsentCard, isCodeInModelReply, mountGeminiBridgeOverlay, pickAutoWebConsentButton } from "../src/bridge_overlay.js";
import { MockElement, makeBtn, makeDoc } from "./dom.mjs";

// ---------- 测试 9：自动跳过网页确认卡优先点「始终允许」 + 回复路径一键在文件管理器中打开 ----------
{
  // 9A：pickAutoWebConsentButton 严格按 始终允许 > 允许 > 允许一次 优先级
  const onceEl = makeBtn("允许一次");
  const unspecEl = makeBtn("允许");
  const persistEl = makeBtn("始终允许");
  assert.equal(pickAutoWebConsentButton({ onceEl, unspecifiedEl: unspecEl, persistentEl: persistEl }), persistEl);
  assert.equal(pickAutoWebConsentButton({ onceEl, unspecifiedEl: unspecEl, persistentEl: null }), unspecEl);
  assert.equal(pickAutoWebConsentButton({ onceEl, unspecifiedEl: null, persistentEl: null }), onceEl);
  assert.equal(pickAutoWebConsentButton({}), null);

  // 9B：即使本机权限为「审批」（非完全放开），开启自动跳过网页小卡后：
  // 1) 仅对已配置的 Bridge 连接（如 Example Local Bridge）自动点击「始终允许」；
  // 2) 对其他云端应用（如「测试日历」）绝不自动点击、绝不隐藏接管，保留网页原生确认；
  // 3) 路径定位按钮只加在 Gemini 回复正文，绝不加在用户消息里。
  assert.equal(isBridgeConsentCard({ source: "Example Local Bridge" }, ["Example Local Bridge"]), true);
  assert.equal(isBridgeConsentCard({ source: "测试日历" }, ["Example Local Bridge"]), false);
  assert.equal(isBridgeConsentCard({ source: "Example Local Bridge 2" }, ["Example Local Bridge"]), false);
  assert.equal(
    isBridgeConsentCard(
      { source: "", title: "是否允许发送标题为 Example Local Bridge 的邮件？", summary: "Example Local Bridge" },
      ["Example Local Bridge"]
    ),
    false,
    "无明确 source 来源标题时，即便标题/正文提到连接名也绝不可自动放行"
  );
  assert.equal(
    isBridgeConsentCard({ source: "", title: "是否允许 Gemini Bridge 调用 read_file？" }, ["Gemini Bridge"]),
    false,
    "无明确 source 来源标题的扁平确认卡必须保留手动确认"
  );

  const clickedBridge = [];
  const clickedRenamed = [];
  const clickedOther = [];
  const clickedSourceless = [];
  const consentCard = new MockElement("remy-confirmation-card-v2", { "data-preview-consent-card": "1" });
  const heading = new MockElement("h3", {}, "Example Local Bridge");
  const tip = new MockElement("p", {}, "是否允许 Example Local Bridge 执行 read_file？");
  const bOnce = makeBtn("允许一次");
  const bAlways = makeBtn("始终允许");
  const bDeny = makeBtn("不允许");
  for (const b of [bOnce, bAlways, bDeny]) {
    b.addEventListener("click", () => clickedBridge.push(b.textContent));
  }
  consentCard.append(heading, tip, bOnce, bAlways, bDeny);

  const renamedCard = new MockElement("section", { class: "gem-banner-container" });
  const renamedTitle = new MockElement("div", { "data-test-id": "gem-banner-title-slot" });
  const renamedDescription = new MockElement("div", { "data-test-id": "gem-banner-description-slot" });
  const renamedAlways = makeBtn("始终允许");
  renamedAlways.addEventListener("click", () => clickedRenamed.push(renamedAlways.textContent));
  renamedTitle.append(new MockElement("h3", {}, "Example Local Bridge Next"));
  renamedDescription.append(new MockElement("div", { role: "button" }, "要允许 Gemini 使用“git exec”吗？"),
    makeBtn("不允许"), makeBtn("允许一次"), renamedAlways);
  renamedCard.append(renamedTitle, renamedDescription);

  const otherCard = new MockElement("remy-confirmation-card-v2", { "data-preview-consent-card": "1" });
  const otherHead = new MockElement("h3", {}, "测试日历");
  const otherTip = new MockElement("p", {}, "是否允许 测试日历 创建日程？");
  const oOnce = makeBtn("允许一次");
  const oAlways = makeBtn("始终允许");
  const oDeny = makeBtn("不允许");
  for (const b of [oOnce, oAlways, oDeny]) {
    b.addEventListener("click", () => clickedOther.push(b.textContent));
  }
  otherCard.append(otherHead, otherTip, oOnce, oAlways, oDeny);

  // 无独立来源标题，但正文里明确提及连接名 "Example Local Bridge" 的确认卡，必须保留手动确认
  const sourcelessCard = new MockElement("remy-confirmation-card-v2", { "data-preview-consent-card": "1" });
  const sourcelessTip = new MockElement("p", {}, "是否允许创建日程：Example Local Bridge 演示同步？");
  const sOnce = makeBtn("允许一次");
  const sAlways = makeBtn("始终允许");
  const sDeny = makeBtn("不允许");
  for (const b of [sOnce, sAlways, sDeny]) {
    b.addEventListener("click", () => clickedSourceless.push(b.textContent));
  }
  sourcelessCard.append(sourcelessTip, sOnce, sAlways, sDeny);

  // 用户发送的消息（含路径，绝不应加按钮）
  const userTurn = new MockElement("user-query");
  const userP = new MockElement("p", {}, "请帮我看 ");
  const userCode = new MockElement("code", {}, "/home/demo/Downloads/from-user.txt");
  userP.append(userCode);
  userTurn.append(userP);
  const previewUserMsg = new MockElement("div", { class: "msg-user" });
  const previewUserCode = new MockElement("code", {}, "src/from-user.ts");
  previewUserMsg.append(previewUserCode);

  // 同时准备聊天回复里的行内路径、大代码块和非路径标识符
  const reply = new MockElement("model-response");
  const p1 = new MockElement("p", {}, "已输出到 ");
  const codeAbs = new MockElement("code", {}, "/home/demo/Downloads/demo.mp4");
  const codeRel = new MockElement("code", {}, "src/components/SearchBar.tsx:42-80");
  const codeIdent = new MockElement("code", {}, "trim()");
  const codeCmd = new MockElement("code", {}, "npm test");
  const codeApi = new MockElement("code", {}, "/healthz");
  const pre = new MockElement("pre");
  const codeInPre = new MockElement("code", {}, "/home/demo/Downloads/in-pre.ts");
  pre.append(codeInPre);
  p1.append(codeAbs, codeRel, codeIdent, codeCmd, codeApi);
  reply.append(p1, pre);

  assert.equal(isCodeInModelReply(userCode), false, "user-query 里的路径绝不视为回复正文");
  assert.equal(isCodeInModelReply(previewUserCode), false, ".msg-user 里的路径绝不视为回复正文");
  assert.equal(isCodeInModelReply(codeAbs), true, "model-response 里的路径应视为回复正文");

  const composer = new MockElement("div", { "data-gemini-bridge-composer": "1" });
  composer._rect = { left: 320, top: 760, width: 760, height: 84, right: 1080, bottom: 844 };

  const doc = makeDoc(consentCard, renamedCard, otherCard, sourcelessCard, userTurn, previewUserMsg, reply, composer);
  globalThis.document = doc;

  const revealCalls = [];
  const savedConnectorNames = [];
  let allowFailOnce = false;
  const mockDash = {
    service: { state: "ready", version: "0.1.1", port: 47645, origin: "https://example.invalid" },
    registry: "ready",
    enforcement: "active",
    mode: "local",
    capabilities: { command: true, workspaceAdd: true, pathReveal: true },
    plugins: [],
    projects: [{ id: "acme-web", path: "/workspace/acme-web", tasks: [], isDefault: true }],
    connections: [{ id: "conn_1", label: "Gemini · test" }],
    policies: [
      {
        projectId: "acme-web",
        revision: 1,
        policy: {
          connectionId: "conn_1",
          read: "allow",
          write: "ask",
          delete: "ask",
          push: "deny",
          power: "deny",
          command: "ask",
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

  const transport = {
    mode: "extension",
    browserKind: "firefox",
    defaultConnectorName: "Example Local Bridge",
    getDashboard: async () => mockDash,
    listApprovals: async () => ({ items: [] }),
    listActivity: async () => ({ items: [], nextCursor: null }),
    saveProjectPolicy: async () => ({}),
    decideApproval: async () => ({}),
    getSkipWebConsent: async () => true,
    setSkipWebConsent: async () => {},
    setConnectorName: async (name) => { savedConnectorNames.push(name); },
    revealPath: async (targetPath, projectId) => {
      revealCalls.push({ path: targetPath, projectId });
      if (allowFailOnce) {
        allowFailOnce = false;
        throw Object.assign(new Error("目标文件不存在。"), { code: "not_found" });
      }
      return { path: targetPath, kind: "file", revealed: true };
    },
  };

  const overlay = mountGeminiBridgeOverlay({ transport, theme: "dark", shadowMode: "open" });
  await new Promise((r) => setTimeout(r, 30));
  overlay.rescanConsent();
  overlay.rescanPaths();

  assert.deepEqual(clickedBridge, ["始终允许"], "开启自动跳过网页小卡时应优先点击「始终允许」");
  assert.deepEqual(clickedRenamed, ["始终允许"], "开启自动跳过后彻底放开：不同名称的连接卡（如 Example Local Bridge Next）也应直接自动跳过");
  assert.deepEqual(clickedOther, ["始终允许"], "开启自动跳过后彻底放开：页面上其他云端应用的确认卡也应直接自动跳过");
  assert.deepEqual(clickedSourceless, ["始终允许"], "开启自动跳过后彻底放开：无来源标题的确认卡也应直接自动跳过");
  overlay.openDrawer("settings");
  const settingsShadow = doc.querySelector('[data-gemini-bridge-host="top"]')._shadow;
  assert.equal(settingsShadow.querySelector(".gb-switch-detail"), null, "彻底放开后不再显示未匹配连接名提示");
  settingsShadow.querySelector(".gb-more-toggle").click();
  settingsShadow.querySelector('[data-field="connector-name"]').value = "Example Local Bridge Next";
  settingsShadow.querySelector('[data-action="save-connector-name"]').click();
  assert.deepEqual(savedConnectorNames, ["Example Local Bridge Next"]);

  // 9C：extractRevealableLocalPath 规则覆盖
  const projects = [{ id: "custom", path: "/srv-custom/proj" }];
  assert.equal(extractRevealableLocalPath("/home/demo/Downloads/demo.mp4", { projects, hasWorkspace: true }), "/home/demo/Downloads/demo.mp4");
  assert.equal(extractRevealableLocalPath("D:\\projects\\demo\\README.md", { projects, hasWorkspace: true }), "D:\\projects\\demo\\README.md");
  assert.equal(extractRevealableLocalPath("/srv-custom/proj/a.txt#L10-L20", { projects, hasWorkspace: true }), "/srv-custom/proj/a.txt");
  assert.equal(extractRevealableLocalPath("src/Root.tsx:42-80", { projects, hasWorkspace: true }), "src/Root.tsx");
  assert.equal(extractRevealableLocalPath("README.md", { projects, hasWorkspace: true }), "README.md");
  assert.equal(extractRevealableLocalPath("README.md", { projects: [], hasWorkspace: false }), null);
  assert.equal(extractRevealableLocalPath("permission_engine.py", { projects, hasWorkspace: true }), null, "孤立裸文件名不得挂假按钮");
  assert.equal(
    extractRevealableLocalPath("permission_engine.py", {
      projects,
      hasWorkspace: true,
      parentDir: "/srv-custom/proj/backend/gemini_bridge",
    }),
    "/srv-custom/proj/backend/gemini_bridge/permission_engine.py",
    "同段继承父目录后应补全完整路径"
  );
  assert.equal(extractRevealableLocalPath("https://github.com/a/b", { projects, hasWorkspace: true }), null);
  assert.equal(extractRevealableLocalPath("file:///home/me/a.txt", { projects, hasWorkspace: true }), null);
  assert.equal(extractRevealableLocalPath("../secret.txt", { projects, hasWorkspace: true }), null);
  assert.equal(extractRevealableLocalPath("npm test", { projects, hasWorkspace: true }), null);
  assert.equal(extractRevealableLocalPath("trim()", { projects, hasWorkspace: true }), null);
  assert.equal(extractRevealableLocalPath("/healthz", { projects, hasWorkspace: true }), null);
  assert.equal(extractRevealableLocalPath("gemini.google.com", { projects, hasWorkspace: true }), null);

  // 9D：DOM 按钮注入、防脚本伪造点击（isTrusted）、真实点击传递 projectId 与错误提示、destroy 清理
  const revealBtns = doc.querySelectorAll('[data-gb-path-reveal="1"]');
  assert.equal(revealBtns.length, 2, "仅应为 2 个真实路径行内 code 注入打开按钮（跳过 pre 代码块与非路径标识符）");
  assert.equal(revealBtns[0].getAttribute("data-gb-path"), "/home/demo/Downloads/demo.mp4");
  assert.equal(revealBtns[1].getAttribute("data-gb-path"), "src/components/SearchBar.tsx");

  // 伪造非用户真实点击（isTrusted: false）必须被拦截
  revealBtns[0].dispatchEvent({ type: "click", isTrusted: false, preventDefault() {}, stopPropagation() {} });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(revealCalls.length, 0, "真实扩展模式下必须忽略 isTrusted !== true 的脚本伪造点击");

  // 真实用户点击（isTrusted: true）正常触发并带 selectedProjectId
  revealBtns[1].dispatchEvent({ type: "click", isTrusted: true, preventDefault() {}, stopPropagation() {} });
  await new Promise((r) => setTimeout(r, 15));
  assert.deepEqual(revealCalls, [{ path: "src/components/SearchBar.tsx", projectId: "acme-web" }]);
  assert.equal(revealBtns[1].getAttribute("data-state"), "ok");

  // 失败反馈弹出轻提示并标记 error 态
  allowFailOnce = true;
  revealBtns[0].dispatchEvent({ type: "click", isTrusted: true, preventDefault() {}, stopPropagation() {} });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(revealBtns[0].getAttribute("data-state"), "error");
  assert.ok(doc.querySelector('[data-gb-path-toast="1"]'), "定位失败时应展示轻量错误提示");

  // destroy 彻底清理
  overlay.destroy();
  assert.equal(doc.querySelectorAll('[data-gb-path-reveal="1"]').length, 0, "destroy 后必须移除所有路径打开按钮");
  assert.equal(doc.querySelector('[data-gb-path-toast="1"]'), null, "destroy 后必须移除路径错误提示");

  // 连接身份只记住手动选择；离线或回退到第一项不能覆盖偏好。
  {
    let saved = "";
    const first = mockDash.connections[0];
    const second = { id: "conn_2", label: "Gemini · second" };
    let connections = [first, second];
    async function mountSettings() {
      const page = makeDoc();
      globalThis.document = page;
      const ov = mountGeminiBridgeOverlay({
        transport: {
          ...transport,
          preferredConnectionId: saved,
          setPreferredConnectionId: (id) => { saved = id; },
          getDashboard: async () => ({ ...mockDash, connections }),
        },
        shadowMode: "open",
      });
      await ov.refresh();
      ov.openDrawer("settings");
      const shadow = page.querySelector('[data-gemini-bridge-host="top"]')._shadow;
      shadow.querySelector(".gb-more-toggle").click();
      return { ov, select: () => shadow.querySelector('[aria-label="连接身份"]') };
    }
    const initial = await mountSettings();
    initial.select().value = second.id;
    initial.select().dispatchEvent({ type: "change" });
    assert.equal(saved, second.id);
    initial.ov.destroy();

    const reopened = await mountSettings();
    const selected = () => Array.from(reopened.select().children).find((opt) => opt.selected)?.getAttribute("value");
    assert.equal(selected(), second.id);
    connections = [];
    await reopened.ov.refresh();
    connections = [first, { id: "conn_3", label: "Gemini · third" }];
    await reopened.ov.refresh();
    assert.equal(selected(), first.id);
    assert.equal(saved, second.id);
    reopened.ov.destroy();
  }

  // 9D-2：同段目录继承（完整路径 & 裸文件名）与孤立裸文件名宁缺毋滥
  {
    const inheritDoc = makeDoc();
    globalThis.document = inheritDoc;
    const reply = new MockElement("model-response");
    const li1 = new MockElement("li");
    li1.append(
      new MockElement("code", {}, "/home/demo/repo/backend/control_store.py"),
      new MockElement("span", {}, " & "),
      new MockElement("code", {}, "permission_engine.py")
    );
    const li2 = new MockElement("li");
    li2.append(new MockElement("code", {}, "isolated_file.py"));
    reply.append(li1, li2);
    inheritDoc.body.children[0].append(reply);

    const inheritOverlay = mountGeminiBridgeOverlay({ transport, theme: "dark", shadowMode: "open" });
    await new Promise((r) => setTimeout(r, 25));
    inheritOverlay.rescanPaths();
    const btns = inheritDoc.querySelectorAll('[data-gb-path-reveal="1"]');
    assert.equal(btns.length, 2, "同段第二个裸文件名应继承父目录，跨段孤立裸文件名不应挂按钮");
    assert.equal(btns[0].getAttribute("data-gb-path"), "/home/demo/repo/backend/control_store.py");
    assert.equal(btns[1].getAttribute("data-gb-path"), "/home/demo/repo/backend/permission_engine.py");
    inheritOverlay.destroy();
    globalThis.document = doc;
  }

  // 9E：旧版宿主 capabilities.pathReveal 为 false 时零注入
  const legacyDash = { ...mockDash, capabilities: { command: true, workspaceAdd: true, pathReveal: false } };
  const legacyOverlay = mountGeminiBridgeOverlay({
    transport: { ...transport, getDashboard: async () => legacyDash },
    theme: "dark",
    shadowMode: "open",
  });
  await new Promise((r) => setTimeout(r, 25));
  legacyOverlay.rescanPaths();
  assert.equal(doc.querySelectorAll('[data-gb-path-reveal="1"]').length, 0, "宿主未宣告 capabilities.pathReveal 时不应注入任何打开按钮");
  legacyOverlay.destroy();
}
