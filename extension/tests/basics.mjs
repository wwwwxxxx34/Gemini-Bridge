import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scanGeminiConsentCards } from "../src/consent_detector.js";
import { buildPresetPolicy, describePolicySummary, formatAction, formatInstallCommand, isWindowsPlatform, renderDesktopStopButton, sampleProjectPath } from "../src/renderers.js";
import { fillChatTicketDraft } from "../src/bridge_overlay.js";
import { MockElement, makeBtn, makeDoc } from "./dom.mjs";

{
  const button = { dataset: {} };
  const poll = { id: "poll", action: "command_status" };
  renderDesktopStopButton(button, [poll, { id: "job", action: "run_command", stoppable: true }]);
  assert.equal(button.hidden, false);
  assert.equal(button.dataset.callId, "job");
  assert.equal(button.textContent, "停止运行中命令（1）");
  renderDesktopStopButton(button, [poll]);
  assert.equal(button.hidden, true);
  assert.equal(button.dataset.callId, undefined);
}

// 轻量 DOM 模拟，用于无浏览器依赖快速回归 DOM 识别器逻辑
{
  const events = [];
  const editor = {
    tagName: "TEXTAREA", value: "原有草稿",
    setRangeText(text, start, end) { this.value = this.value.slice(0, start) + text + this.value.slice(end); },
    dispatchEvent(event) { events.push(event.type); },
  };
  const ticket = "GB-4F8A-9C2E-1B7D";
  fillChatTicketDraft(editor, ticket, {});
  fillChatTicketDraft(editor, ticket, {});
  assert.equal(editor.value, "会话编号：" + ticket + "\n\n原有草稿");
  assert.throws(() => fillChatTicketDraft(editor, "GB-4F8A-9C2E-1B7E", {}), /其他会话凭证/);
  assert.deepEqual(events, ["input"]);
  // 自定义文字：独立点击前置到现有草稿之前
  const customEd = {
    tagName: "TEXTAREA", value: "请帮我修复 bug",
    setRangeText(text, start, end) { this.value = this.value.slice(0, start) + text + this.value.slice(end); },
    dispatchEvent() {},
  };
  fillChatTicketDraft(customEd, ticket, {}, { customText: "先看 README\r\n再改代码" });
  assert.equal(customEd.value, "会话编号：" + ticket + "\n先看 README\n再改代码\n\n请帮我修复 bug");
  // 自定义文字去重：草稿中已包含（兼容 CRLF/LF）时不再重复插入
  const dedupEd = {
    tagName: "TEXTAREA", value: "先看 README\r\n再改代码\n正文",
    setRangeText(text, start, end) { this.value = this.value.slice(0, start) + text + this.value.slice(end); },
    dispatchEvent() {},
  };
  fillChatTicketDraft(dedupEd, ticket, {}, { customText: "先看 README\n再改代码" });
  assert.equal(dedupEd.value, "会话编号：" + ticket + "\n\n先看 README\r\n再改代码\n正文");
  // headerMode（激活连接器）紧随 @连接器 后插入
  const headerEd = {
    tagName: "TEXTAREA", value: "@Gemini Bridge",
    setRangeText(text, start, end) { this.value = this.value.slice(0, start) + text + this.value.slice(end); },
    dispatchEvent() {},
  };
  fillChatTicketDraft(headerEd, ticket, {}, { headerMode: true, customText: "全局规则" });
  assert.equal(headerEd.value, "@Gemini Bridge\n会话编号：" + ticket + "\n全局规则\n\n");
  // 兼容旧 UUIDv4 凭证格式
  const legacyEd = {
    tagName: "TEXTAREA", value: "",
    setRangeText(text, start, end) { this.value = this.value.slice(0, start) + text + this.value.slice(end); },
    dispatchEvent() {},
  };
  const legacyUuid = "70000000-0000-4000-a000-000000000001";
  fillChatTicketDraft(legacyEd, legacyUuid, {});
  assert.equal(legacyEd.value, "会话编号：" + legacyUuid);
}

// ---------- 测试 1：确认卡扁平布局与嵌套布局 ----------
{
  // 1A. 扁平布局：标题和按钮直接挂在卡片根节点下（hideEl === match.cardEl）
  const flatCard = new MockElement("div", { class: "consent-card" }).append(
    new MockElement("h3", {}, "Gemini Bridge"),
    makeBtn("要允许 Gemini 使用“write_file”吗？"),
    makeBtn("不允许"),
    makeBtn("允许一次"),
    makeBtn("始终允许")
  );
  const flatFound = scanGeminiConsentCards(makeDoc(flatCard));
  assert.equal(flatFound.length, 1, "扁平布局确认卡必须识别到 1 张");
  assert.equal(flatFound[0].hideEl, flatCard);
  assert.equal(flatFound[0].source, "Gemini Bridge");
  assert.ok(flatFound[0].buttons.denyEl && flatFound[0].buttons.onceEl && flatFound[0].buttons.persistentEl);

  // 1B. 嵌套布局：按钮外多包一层 actions 容器（如 remy-confirmation-card-v2）
  const nestedCard = new MockElement("remy-confirmation-card-v2").append(
    new MockElement("h3", {}, "Gemini Bridge"),
    makeBtn("要允许 Gemini 使用“delete_file”吗？"),
    new MockElement("div", { class: "actions" }).append(
      makeBtn("不允许"),
      makeBtn("允许一次"),
      makeBtn("始终允许")
    )
  );
  const nestedFound = scanGeminiConsentCards(makeDoc(nestedCard));
  assert.equal(nestedFound.length, 1, "嵌套布局确认卡必须识别到 1 张");
  assert.equal(nestedFound[0].hideEl, nestedCard);
  assert.equal(nestedFound[0].risky, true, "包含 delete_file 应标记高危");

  // 1C. 同时出现扁平 + 嵌套两张卡，互不误去重
  const bothFound = scanGeminiConsentCards(makeDoc(flatCard, nestedCard));
  assert.equal(bothFound.length, 2, "同页扁平与嵌套两张确认卡应识别为 2 张");

  // 1D. 被隐藏接管（data-gb-hijacked="1"）的卡片仍能持续识别
  const hijackedCard = new MockElement("remy-confirmation-card-v2", { "data-gb-hijacked": "1" }).append(
    new MockElement("h3", {}, "Gemini Bridge"),
    makeBtn("不允许"),
    makeBtn("允许一次")
  );
  hijackedCard._rect = { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 };
  for (const b of hijackedCard.querySelectorAll("button")) {
    b._rect = { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 };
  }
  const hijackedFound = scanGeminiConsentCards(makeDoc(hijackedCard));
  assert.equal(hijackedFound.length, 1, "隐藏接管中的确认卡应保持可识别");
}

// ---------- 测试 2：权限摘要严格判定 ----------
{
  const project = { id: "demo", tasks: ["build", "test"] };
  const plugins = [{ permissionKey: "godot", name: "Godot 试玩" }];

  const disk = buildPresetPolicy("approve", "cid", {driveRoot:true}, [], true);
  assert.equal(disk.write, "ask");
  assert.equal(disk.command, "ask");
  const regular = buildPresetPolicy("approve", "cid", {tasks:["build"]}, [{permissionKey:"web"}], true);
  assert.deepEqual(regular.tasks, {build:"ask"});
  assert.deepEqual(regular.plugins, {web:"ask"});
  assert.equal(regular.command, "allow");
  assert.equal(describePolicySummary({...regular, write:"ask", command:"ask"}, project, plugins).mode, "custom");
  // 2A. 严格审批模式
  const approveSummary = describePolicySummary(
    {
      read: "allow", write: "allow", delete: "ask", push: "ask", power: "ask",
      tasks: { build: "ask", test: "ask" }, plugins: { godot: "ask" },
    },
    project,
    plugins
  );
  assert.equal(approveSummary.mode, "approve");
  assert.equal(approveSummary.barLabel, "审批");
  assert.equal(approveSummary.elevated, false);

  // 2B. 单独放开删除：绝不能再报“审批”，必须显示自定义例外与高权限标记
  const deleteAllowSummary = describePolicySummary(
    {
      read: "allow",
      write: "ask",
      delete: "allow",
      push: "ask",
      power: "deny",
      tasks: { build: "ask", test: "ask" },
      plugins: { godot: "ask" },
    },
    project,
    plugins
  );
  assert.equal(deleteAllowSummary.mode, "custom");
  assert.equal(deleteAllowSummary.barLabel, "自定义 · 删除自动放行");
  assert.equal(deleteAllowSummary.elevated, true);

  // 2C. 单独放开插件权限：也必须报自定义并展示插件名
  const pluginAllowSummary = describePolicySummary(
    {
      read: "allow",
      write: "ask",
      delete: "ask",
      push: "ask",
      power: "deny",
      tasks: { build: "ask", test: "ask" },
      plugins: { godot: "allow" },
    },
    project,
    plugins
  );
  assert.equal(pluginAllowSummary.mode, "custom");
  assert.equal(pluginAllowSummary.barLabel, "自定义 · Godot 试玩自动放行");
  assert.equal(pluginAllowSummary.elevated, false);

  // 2D. 多项放开（JSON 字符串基线直接传入）
  const multiAllowSummary = describePolicySummary(
    JSON.stringify({
      read: "allow",
      write: "ask",
      delete: "allow",
      push: "allow",
      power: "allow",
      tasks: { build: "ask", test: "ask" },
      plugins: { godot: "ask" },
    }),
    project,
    plugins
  );
  assert.equal(multiAllowSummary.mode, "custom");
  assert.equal(multiAllowSummary.barLabel, "自定义 · 删除、推送 等 3 项自动放行");
  assert.equal(multiAllowSummary.elevated, true);

  // 2E. 完全放开
  const autoSummary = describePolicySummary(
    {
      read: "allow",
      write: "allow",
      delete: "allow",
      push: "allow",
      power: "allow",
      tasks: { build: "allow", test: "allow" },
      plugins: { godot: "allow" },
    },
    project,
    plugins
  );
  assert.equal(autoSummary.mode, "auto");
  assert.equal(autoSummary.barLabel, "完全放开");
  assert.equal(autoSummary.elevated, true);

  // 2F. Web 预览与截图可选插件与看图工具动作标签校验
  const webSummary = describePolicySummary(
    {
      read: "allow",
      write: "ask",
      delete: "ask",
      push: "deny",
      power: "deny",
      tasks: {},
      plugins: { web: "allow" },
    },
    { id: "webapp", tasks: [] },
    [{ permissionKey: "web", name: "Web 预览与截图" }]
  );
  assert.equal(webSummary.mode, "custom");
  assert.equal(webSummary.barLabel, "自定义 · Web 预览与截图自动放行");

  // 2F-b. 声明 defaultMode: "allow" 的插件在审批预设与存量缺省策略下保持默认允许，其他插件保持默认拒绝/询问
  const mixedPlugins = [
    { permissionKey: "web", name: "Web 预览与截图", defaultMode: "allow" },
    { permissionKey: "godot", name: "Godot" },
  ];
  const approveWithWeb = buildPresetPolicy("approve", "conn_1", { id: "webapp", tasks: [] }, mixedPlugins, true);
  assert.equal(approveWithWeb.plugins.web, "allow");
  assert.equal(approveWithWeb.plugins.godot, "ask");
  const approveWebSummary = describePolicySummary(approveWithWeb, { id: "webapp", tasks: [] }, mixedPlugins);
  assert.equal(approveWebSummary.mode, "approve");
  assert.equal(approveWebSummary.barLabel, "审批");
  const legacyApproveSummary = describePolicySummary(
    { read: "allow", write: "allow", delete: "ask", push: "ask", power: "ask", command: "allow", commandAllowPrefixes: [], tasks: {}, plugins: { godot: "ask" } },
    { id: "webapp", tasks: [] },
    mixedPlugins
  );
  assert.equal(legacyApproveSummary.mode, "approve");
  const explicitDenyWebSummary = describePolicySummary(
    { read: "allow", write: "allow", delete: "ask", push: "ask", power: "ask", command: "allow", commandAllowPrefixes: [], tasks: {}, plugins: { web: "deny", godot: "ask" } },
    { id: "webapp", tasks: [] },
    mixedPlugins
  );
  assert.equal(explicitDenyWebSummary.mode, "custom");
  assert.equal(formatAction("read_image"), "查看项目图片");
  assert.equal(formatAction("web_screenshot"), "本机网页截图检查");
  assert.equal(formatAction("web_interact"), "本机网页交互与截图");
  assert.equal(formatAction("web_screenshot", "后端自定义标题"), "后端自定义标题");
  assert.equal(formatAction("run_command"), "运行命令行");
  assert.equal(formatAction("command_status"), "查看命令日志与状态");
  assert.equal(formatAction("stop_command"), "停止运行中的命令");
  assert.equal(formatAction("write_project_files"), "批量写入项目文件");
  assert.equal(formatAction("patch_project_files"), "批量修改项目文件（补丁）");

  // 2G. Explicit command permissions
  const cmdApprove = describePolicySummary(
    {
      read: "allow",
      write: "allow", delete: "ask", push: "ask", power: "ask", command: "allow",
      commandAllowPrefixes: [],
      tasks: {},
      plugins: {},
    },
    { id: "webapp", tasks: [] },
    []
  );
  assert.equal(cmdApprove.mode, "approve");
  assert.equal(cmdApprove.barLabel, "审批");

  const cmdPrefixAllow = describePolicySummary(
    {
      read: "allow",
      write: "ask",
      delete: "ask",
      push: "deny",
      power: "deny",
      command: "ask",
      commandAllowPrefixes: ["npm"],
      tasks: {},
      plugins: {},
    },
    { id: "webapp", tasks: [] },
    []
  );
  assert.equal(cmdPrefixAllow.mode, "custom");
  assert.equal(cmdPrefixAllow.barLabel, "自定义 · npm 命令自动放行");
  assert.equal(cmdPrefixAllow.elevated, false);

  const cmdAllAllow = describePolicySummary(
    {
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
    { id: "webapp", tasks: [] },
    []
  );
  assert.equal(cmdAllAllow.mode, "custom");
  assert.equal(cmdAllAllow.barLabel, "自定义 · 命令行自动放行");
  assert.equal(cmdAllAllow.elevated, true);

  // 2H. 跨平台安装引导命令与路径示例校验（Windows / Linux）
  assert.equal(isWindowsPlatform({ platform: "Win32" }), true);
  assert.equal(isWindowsPlatform({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" }), true);
  assert.equal(isWindowsPlatform({ platform: "Linux x86_64" }), false);
  assert.equal(
    formatInstallCommand({ isWindows: true, extId: "abcdefghijklmnopabcdefghijklmnop" }),
    "powershell -ExecutionPolicy Bypass -File scripts\\install.ps1 -ChromeId abcdefghijklmnopabcdefghijklmnop"
  );
  assert.equal(
    formatInstallCommand({ isWindows: true, extId: "emacdnjklablpggjeffmmnmjpfdjieal" }),
    "powershell -ExecutionPolicy Bypass -File scripts\\install.ps1"
  );
  assert.equal(formatInstallCommand({ isWindows: true }), "powershell -ExecutionPolicy Bypass -File scripts\\install.ps1");
  assert.equal(
    formatInstallCommand({ isWindows: false, extId: "emacdnjklablpggjeffmmnmjpfdjieal" }),
    "bash scripts/install.sh"
  );
  assert.equal(sampleProjectPath(true), "D:\\path\\to\\project");
  assert.equal(sampleProjectPath(false), "/path/to/project");
}

// ---------- 测试 3：双端 manifest 权限校验 ----------
{
  const extDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const ff = JSON.parse(fs.readFileSync(path.join(extDir, "manifest.firefox.json"), "utf8"));
  const cr = JSON.parse(fs.readFileSync(path.join(extDir, "manifest.chromium.json"), "utf8"));
  assert.ok(ff.permissions.includes("storage"), "Firefox manifest 应包含 storage 权限");
  assert.ok(cr.permissions.includes("storage"), "Chromium manifest 应包含 storage 权限");
  assert.ok(ff.permissions.includes("notifications"), "Firefox manifest 应包含 notifications 权限");
  assert.ok(cr.permissions.includes("notifications"), "Chromium manifest 应包含 notifications 权限");
}
