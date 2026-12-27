import assert from "node:assert/strict";
import { renderOverviewPanel } from "../src/renderers.js";
import { mountGeminiBridgeOverlay } from "../src/bridge_overlay.js";
import { MockElement, makeDoc } from "./dom.mjs";

// ---------- 测试 7：配置工作区交互回归（0 / 1 / 多个工作区入口、错误透传、成功后重拉选中与旧宿主降级） ----------
{
  const emitEl = (node, type, extra = {}) => {
    const ev = { target: node, preventDefault() {}, stopPropagation() {}, ...extra };
    for (const fn of [...(node?._listeners?.get(type) ?? [])]) fn(ev);
  };

  function makeWsDoc() {
    const composer = new MockElement("div", { class: "gemini-composer", "data-gemini-bridge-composer": "1" });
    composer._rect = { left: 320, top: 760, width: 720, height: 80, right: 1040, bottom: 840 };
    const doc = makeDoc(composer);
    globalThis.window.location = { pathname: "/app/conv-ws-test" };
    globalThis.location = globalThis.window.location;
    return doc;
  }

  let projects = [];
  let dashCalls = 0;
  let savePolicyCalls = 0;
  const initialized = [];
  let workspaceAddEnabled = true;
  let workspacePickEnabled = true;
  let workspaceRemoveEnabled = true;
  const pickCalls = [];
  let nextPickReply = { path: "/workspace/picked-from-dialog", cancelled: false };
  const addCalls = [];
  const removeCalls = [];

  const wsTransport = {
    mode: "preview",
    getDashboard: async () => {
      dashCalls += 1;
      return {
        service: { state: "ready", version: "0.1.0", port: 47645 },
        registry: "ready",
        enforcement: "active",
        capabilities: {
          command: true,
          workspaceAdd: workspaceAddEnabled,
          workspacePick: workspacePickEnabled,
          workspaceRemove: workspaceRemoveEnabled,
        },
        projects: projects.map((p) => ({ ...p })),
        plugins: [],
        connections: [{ id: "conn_ws", label: "Gemini · ws" },
          ...(projects.length ? [{ id: "second", label: "Second" }] : []),
          ...(projects.length > 1 ? [{ id: "late", label: "Late" }] : [])],
        policies: projects.filter(p => p.id !== "video-kit" || initialized.length).map((p) => ({
          projectId: p.id,
          revision: 1,
          policy: {
            connectionId: "conn_ws",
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
        })),
        pendingCount: 0,
        activeCalls: [],
        lastToolCall: null,
      };
    },
    listApprovals: async () => ({ items: [] }),
    listActivity: async () => ({ items: [], nextCursor: null }),
    saveProjectPolicy: async (id, policy, revision) => {
      initialized.push({ id, policy, revision });
      savePolicyCalls += 1;
      return { revision: 2 };
    },
    pickWorkspaceDirectory: async (initialPath = "") => {
      pickCalls.push(initialPath);
      if (nextPickReply instanceof Error) throw nextPickReply;
      return nextPickReply;
    },
    addWorkspace: async (rawPath, rawName = "", makeDefault = false) => {
      addCalls.push({ path: rawPath, name: rawName, makeDefault });
      if (!String(rawPath).startsWith("/")) {
        throw Object.assign(new Error("目录路径必须为绝对路径"), { code: "invalid_path" });
      }
      const existing = projects.find((p) => p.path === rawPath);
      if (existing) {
        if (makeDefault) {
          for (const p of projects) p.isDefault = p.id === existing.id;
        }
        return { ...existing };
      }
      const id = rawName || rawPath.split("/").filter(Boolean).pop();
      if (projects.some((p) => p.id === id)) {
        throw Object.assign(new Error(`工作区「${id}」名称冲突`), { code: "project_conflict" });
      }
      const isDefault = Boolean(makeDefault) || projects.length === 0;
      if (isDefault) {
        for (const p of projects) p.isDefault = false;
      }
      const item = { id, path: rawPath, tasks: [], isDefault };
      projects.push(item);
      return { ...item };
    },
    removeWorkspace: async (projectId) => {
      removeCalls.push(projectId);
      const idx = projects.findIndex((p) => p.id === projectId);
      if (idx < 0) {
        throw Object.assign(new Error(`未知项目：${projectId}`), { code: "unknown_project" });
      }
      const [removed] = projects.splice(idx, 1);
      if (removed.isDefault && projects.length > 0) {
        projects[0].isDefault = true;
      }
      return {
        removedId: projectId,
        defaultProjectId: projects.find((p) => p.isDefault)?.id ?? projects[0]?.id ?? null,
        projectsCount: projects.length,
      };
    },
  };

  // 7A. 0 个工作区：底栏提示 + 设置抽屉展示「＋ 添加工作区」，非法路径回显错误，合法提交后重拉并自动选中
  const doc0 = makeWsDoc();
  const ov0 = mountGeminiBridgeOverlay({ transport: wsTransport, shadowMode: "open" });
  await new Promise((r) => setTimeout(r, 30));

  const bottom0 = doc0.querySelector('[data-gemini-bridge-host="bottom"]');
  const top0 = doc0.querySelector('[data-gemini-bridge-host="top"]');
  const settingsBtn0 = bottom0._shadow.querySelectorAll(".gb-bar-btn").find((b) => b.textContent.includes("添加工作区"));
  assert.ok(settingsBtn0, "0 工作区时底栏应直接提示「＋ 添加工作区」入口");
  settingsBtn0.click();

  const openAddBtns0 = top0._shadow.querySelectorAll('[data-action="open-workspace-add"]');
  assert.ok(openAddBtns0.length >= 2, "0 工作区时设置顶栏与空态卡均应提供「＋ 添加工作区」按钮");
  assert.equal(addCalls.length, 0, "未显式提交前绝不触发 projects.add");

  openAddBtns0[0].click();
  const wsForm0 = top0._shadow.querySelector(".gb-ws-box");
  assert.ok(wsForm0, "点击「＋ 添加工作区」后应渲染内嵌添加表单");
  const pathInput0 = wsForm0.querySelector('[data-field="workspace-path"]');
  const defCheck0 = wsForm0.querySelector('[data-field="workspace-default"]');
  assert.equal(defCheck0.checked, true, "0 工作区时默认勾选「设为默认工作区」");

  // 按键隔离与重绘保焦回归：在工作区输入框按普通字符键时必须阻止事件冒泡到宿主页，且重绘时保留焦点
  const topRoot0 = top0._shadow.querySelector(".gb-root");
  let keyStopped = false;
  topRoot0.dispatchEvent({
    type: "keydown",
    key: "D",
    target: pathInput0,
    composedPath: () => [pathInput0, wsForm0, topRoot0],
    stopPropagation() {
      keyStopped = true;
    },
  });
  assert.equal(keyStopped, true, "工作区输入框按下普通字符键时必须阻止冒泡到 Gemini 宿主页");

  pathInput0.selectionStart = 4;
  pathInput0.selectionEnd = 4;
  topRoot0.getRootNode = () => ({ activeElement: pathInput0 });
  const origMockFocus = MockElement.prototype.focus;
  let refocusedField = "";
  let restoredSel = null;
  MockElement.prototype.focus = function () {
    refocusedField = this.getAttribute?.("data-field") || "";
  };
  MockElement.prototype.setSelectionRange = function (s, e) {
    restoredSel = [s, e];
  };

  // 提交相对路径 -> 透传后端 invalid_path 错误文案，不关闭表单
  pathInput0.value = "relative/dir";
  emitEl(pathInput0, "input");
  emitEl(wsForm0, "submit");
  await new Promise((r) => setTimeout(r, 20));
  MockElement.prototype.focus = origMockFocus;
  delete MockElement.prototype.setSelectionRange;
  delete topRoot0.getRootNode;
  assert.equal(refocusedField, "workspace-path", "renderTop 重绘时应保留 workspace-path 输入框焦点");
  assert.deepEqual(restoredSel, [4, 4], "renderTop 重绘时应还原光标选区位置");
  const errBox0 = top0._shadow.querySelector(".gb-ws-error");
  assert.ok(errBox0?.textContent.includes("绝对路径"), "后端 invalid_path 错误应直接展示给用户");

  // 改为合法绝对路径并提交 -> 成功后重拉 dashboard 并选中 demo-app，且未自动改权限
  const wsForm0Retry = top0._shadow.querySelector(".gb-ws-box");
  const pathInput0Retry = wsForm0Retry.querySelector('[data-field="workspace-path"]');
  const nameInput0Retry = wsForm0Retry.querySelector('[data-field="workspace-name"]');
  pathInput0Retry.value = "/workspace/demo-app";
  emitEl(pathInput0Retry, "input");
  nameInput0Retry.value = "demo-app";
  emitEl(nameInput0Retry, "input");
  const dashBeforeAdd = dashCalls;
  emitEl(wsForm0Retry, "submit");
  await new Promise((r) => setTimeout(r, 30));

  assert.equal(addCalls.length, 2);
  assert.deepEqual(addCalls[1], { path: "/workspace/demo-app", name: "demo-app", makeDefault: true });
  assert.ok(dashCalls > dashBeforeAdd, "添加成功后必须重拉 dashboard");
  assert.equal(top0._shadow.querySelector(".gb-ws-box"), null, "添加成功后应关闭内嵌表单");
  assert.equal(savePolicyCalls, 0, "已有策略不应重置，新出现的连接不能追溯授权");

  // 7B. 1 个工作区（demo-app）：顶栏项目名必须是可点击下拉按钮，点开后可见「＋ 添加工作区」并成功添加第 2 个工作区
  const trigger1 = top0._shadow.querySelector(".gb-proj-trigger");
  assert.ok(trigger1 && trigger1.textContent.includes("demo-app"), "仅 1 个工作区时顶栏项目名也必须是可点击下拉触发器");
  trigger1.click();
  const menu1 = top0._shadow.querySelector(".gb-proj-menu");
  assert.ok(menu1, "点击单工作区触发器应展开下拉菜单");
  const addMenuItem1 = menu1.querySelector('[data-action="open-workspace-add"]');
  assert.ok(addMenuItem1 && addMenuItem1.textContent.includes("添加工作区"), "单工作区下拉菜单内应包含「＋ 添加工作区」");

  addMenuItem1.click();
  const wsForm1 = top0._shadow.querySelector(".gb-ws-box");
  const pathInput1 = wsForm1.querySelector('[data-field="workspace-path"]');
  const defCheck1 = wsForm1.querySelector('[data-field="workspace-default"]');
  assert.equal(defCheck1.checked, false, "已有工作区时默认不强行覆盖默认工作区");
  pathInput1.value = "/workspace/video-kit";
  emitEl(pathInput1, "input");
  emitEl(wsForm1, "submit");
  await new Promise((r) => setTimeout(r, 30));

  assert.deepEqual(addCalls[2], { path: "/workspace/video-kit", name: "", makeDefault: false });
  const trigger2 = top0._shadow.querySelector(".gb-proj-trigger");
  assert.ok(trigger2 && trigger2.textContent.includes("video-kit"), "添加第 2 个工作区后应自动选中返回的 id（video-kit）");

  // 7C. 多个工作区：下拉菜单列全所有工作区且仍含「＋ 添加工作区」；冲突报错可见；同目录 makeDefault:true 可设默认
  trigger2.click();
  const menu2 = top0._shadow.querySelector(".gb-proj-menu");
  const optionTexts = menu2.querySelectorAll('[role="option"]').map((x) => x.textContent);
  assert.ok(optionTexts.some((t) => t.includes("demo-app")) && optionTexts.some((t) => t.includes("video-kit")));
  assert.ok(!top0._shadow.textContent.includes("Independent mode") && !top0._shadow.textContent.includes("独立模式"));
  const changeDefault = menu2.querySelector('[data-action="set-default-workspace"]');
  assert.equal(changeDefault.getAttribute("data-project-id"), "video-kit");
  changeDefault.click();
  await new Promise(r => setTimeout(r, 25));
  assert.equal(projects.find(p => p.isDefault).id, "video-kit");
  top0._shadow.querySelector(".gb-proj-trigger").click();
  top0._shadow.querySelector('[data-action="set-default-workspace"]').click();
  await new Promise(r => setTimeout(r, 25));
  assert.equal(projects.find(p => p.isDefault).id, "demo-app");
  top0._shadow.querySelector(".gb-proj-trigger").click();
  const addMenuItem2 = top0._shadow.querySelector('[data-action="open-workspace-add"]');
  assert.ok(addMenuItem2, "多个工作区下拉菜单中也必须保留「＋ 添加工作区」");

  addMenuItem2.click();
  const wsForm2 = top0._shadow.querySelector(".gb-ws-box");
  const p2 = wsForm2.querySelector('[data-field="workspace-path"]');
  const n2 = wsForm2.querySelector('[data-field="workspace-name"]');
  p2.value = "/workspace/another-dir";
  emitEl(p2, "input");
  n2.value = "demo-app";
  emitEl(n2, "input");
  emitEl(wsForm2, "submit");
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(top0._shadow.querySelector(".gb-ws-error")?.textContent.includes("冲突"), "project_conflict 报错应直接显示给用户");

  // 同目录重复添加并勾选 makeDefault -> 将 video-kit 设为默认
  const wsForm2b = top0._shadow.querySelector(".gb-ws-box");
  const p2b = wsForm2b.querySelector('[data-field="workspace-path"]');
  const n2b = wsForm2b.querySelector('[data-field="workspace-name"]');
  const d2b = wsForm2b.querySelector('[data-field="workspace-default"]');
  p2b.value = "/workspace/video-kit";
  emitEl(p2b, "input");
  n2b.value = "";
  emitEl(n2b, "input");
  d2b.checked = true;
  emitEl(d2b, "change");
  emitEl(wsForm2b, "submit");
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(projects.find((p) => p.id === "video-kit")?.isDefault, true, "同目录重复添加且 makeDefault:true 应设为默认工作区");
  assert.equal(savePolicyCalls, 2, "重复添加或切换默认工作区不重置权限");
  assert.deepEqual(initialized.map(row => row.policy.connectionId), ["conn_ws", "second"]);
  for (const { id, policy, revision } of initialized) {
    assert.equal(id, "video-kit");
    assert.equal(revision, 0);
    assert.deepEqual(policy, {connectionId: policy.connectionId, read: "allow", write: "allow",
      command: "allow", commandAllowPrefixes: [], delete: "ask", push: "ask", power: "ask", tasks: {}, plugins: {}});
  }

  // 7C-2. 工作区目录浏览按钮（Native Host 选文件夹回填 + 取消保留原值 + 无能力时隐藏）
  top0._shadow.querySelector(".gb-proj-trigger").click();
  top0._shadow.querySelector('[data-action="open-workspace-add"]').click();
  const browseBtn0 = top0._shadow.querySelector('[data-action="pick-workspace-dir"]');
  assert.ok(browseBtn0, "支持 workspacePick 时应在路径旁显示「浏览…」按钮");
  nextPickReply = { path: "/workspace/picked-app", cancelled: false };
  browseBtn0.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(pickCalls.length, 1);
  assert.equal(top0._shadow.querySelector('[data-field="workspace-path"]')?.value, "/workspace/picked-app", "选中文件夹后应回填路径输入框");
  assert.equal(Boolean(top0._shadow.querySelector('[data-action="submit-workspace-add"]')?.disabled), false, "回填路径后提交按钮应变为可用");

  nextPickReply = { path: null, cancelled: true };
  top0._shadow.querySelector('[data-action="pick-workspace-dir"]').click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(top0._shadow.querySelector('[data-field="workspace-path"]')?.value, "/workspace/picked-app", "取消选择时应保留已有路径");
  ov0.destroy();

  // 7D. 旧宿主不支持 capabilities.workspaceAdd / workspaceRemove 时自动降级（单工作区静态标签，不渲染无效添加/移除按钮）
  workspaceAddEnabled = false;
  workspaceRemoveEnabled = false;
  projects = [{ id: "demo-app", path: "/workspace/demo-app", tasks: [], isDefault: true }];
  const docLegacy = makeWsDoc();
  const ovLegacy = mountGeminiBridgeOverlay({ transport: wsTransport, shadowMode: "open" });
  await new Promise((r) => setTimeout(r, 30));
  const bottomL = docLegacy.querySelector('[data-gemini-bridge-host="bottom"]');
  const topL = docLegacy.querySelector('[data-gemini-bridge-host="top"]');
  bottomL._shadow.querySelectorAll(".gb-bar-btn").find((b) => b.textContent.includes("demo-app")).click();
  assert.equal(topL._shadow.querySelector(".gb-proj-trigger"), null, "旧宿主单工作区时不应渲染添加下拉触发器");
  assert.equal(topL._shadow.querySelector('[data-action="open-workspace-add"]'), null, "旧宿主无 workspaceAdd 能力时不应显示添加按钮");
  assert.equal(topL._shadow.querySelector('[data-action="request-workspace-remove"]'), null, "旧宿主无 workspaceRemove 能力时不应显示移除按钮");
  ovLegacy.destroy();

  // 7E. 工作区移除（下拉菜单二次确认、取消不删、默认顺延、移空回到空态；及总览面板移除按钮）
  workspaceAddEnabled = true;
  workspaceRemoveEnabled = true;
  projects = [
    { id: "demo-app", path: "/workspace/demo-app", tasks: [], isDefault: true },
    { id: "video-kit", path: "/workspace/video-kit", tasks: [], isDefault: false },
  ];
  const docRm = makeWsDoc();
  const ovRm = mountGeminiBridgeOverlay({ transport: wsTransport, shadowMode: "open" });
  await new Promise((r) => setTimeout(r, 30));
  const bottomRm = docRm.querySelector('[data-gemini-bridge-host="bottom"]');
  const topRm = docRm.querySelector('[data-gemini-bridge-host="top"]');
  bottomRm._shadow.querySelectorAll(".gb-bar-btn").find((b) => b.textContent.includes("demo-app")).click();
  topRm._shadow.querySelector(".gb-proj-trigger").click();

  const reqDelBtns = topRm._shadow.querySelectorAll('[data-action="request-workspace-remove"]');
  assert.equal(reqDelBtns.length, 2, "每个工作区菜单项旁应有移除图标按钮");

  // 点击第一个默认工作区（demo-app）移除图标 -> 弹出确认条但尚未触发真实移除
  reqDelBtns[0].click();
  assert.equal(removeCalls.length, 0, "首次点击移除按钮必须二次确认，不能直接删除");
  const confirmOk = topRm._shadow.querySelector('[data-action="confirm-workspace-remove"]');
  const confirmCancel = topRm._shadow.querySelector('[data-action="cancel-workspace-remove"]');
  assert.ok(confirmOk && confirmCancel, "进入确认态应显示「确认移除」和「取消」按钮");

  // 点取消 -> 恢复原列表且未调用 removeWorkspace
  confirmCancel.click();
  assert.equal(topRm._shadow.querySelector('[data-action="confirm-workspace-remove"]'), null);
  assert.equal(removeCalls.length, 0);

  // 再次点 demo-app 移除并确认 -> 成功移除且默认/当前工作区顺延到 video-kit
  topRm._shadow
    .querySelectorAll('[data-action="request-workspace-remove"]')
    .find((b) => b.getAttribute("data-project-id") === "demo-app")
    .click();
  topRm._shadow
    .querySelectorAll('[data-action="confirm-workspace-remove"]')
    .find((b) => b.getAttribute("data-project-id") === "demo-app")
    .click();
  await new Promise((r) => setTimeout(r, 40));
  assert.deepEqual(removeCalls, ["demo-app"]);
  assert.equal(projects.length, 1);
  assert.equal(projects[0].id, "video-kit");
  assert.equal(projects[0].isDefault, true, "移除原默认工作区后应自动将顺延工作区设为默认");
  assert.ok(topRm._shadow.querySelector(".gb-proj-trigger")?.textContent.includes("video-kit"), "移除当前选中工作区后应切换到顺延工作区");

  // 总览面板（桌面伴侣/扩展侧栏）移除按钮与二次确认交互验证
  const ovDoc = makeDoc();
  globalThis.document = ovDoc;
  const ovContainer = ovDoc.createElement("div");
  const ovDash = await wsTransport.getDashboard();
  let ovState = {
    transportError: null,
    dashboard: ovDash,
    selectedConnectionId: "conn_ws",
    removingProjectConfirmId: null,
    removingProjectId: null,
  };
  let ovConfirmedId = null;
  const ovHandlers = {
    onOpenProjectPermissions() {},
    onRequestRemoveProject(pid) {
      ovState.removingProjectConfirmId = pid;
      renderOverviewPanel(ovContainer, ovState, ovHandlers);
    },
    onCancelRemoveProject() {
      ovState.removingProjectConfirmId = null;
      renderOverviewPanel(ovContainer, ovState, ovHandlers);
    },
    onConfirmRemoveProject(pid) {
      ovConfirmedId = pid;
    },
  };
  renderOverviewPanel(ovContainer, ovState, ovHandlers);
  const ovRemoveBtn = ovContainer
    .querySelectorAll('[data-action="remove-workspace"]')
    .find((b) => b.getAttribute("data-project-id") === "video-kit");
  assert.ok(ovRemoveBtn, "总览项目卡应显示移除按钮");
  ovRemoveBtn.click();
  assert.ok(ovContainer.textContent.includes("不删本地目录"), "总览确认态应明确提示不会删除本地目录");
  ovContainer
    .querySelectorAll('[data-action="confirm-remove-workspace"]')
    .find((b) => b.getAttribute("data-project-id") === "video-kit")
    .click();
  assert.equal(ovConfirmedId, "video-kit");
  ovRm.destroy();
}
