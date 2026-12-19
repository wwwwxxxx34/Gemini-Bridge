import assert from "node:assert/strict";
import { parseFileCardsBlock, mountGeminiBridgeOverlay } from "../src/bridge_overlay.js";
import { MockElement, makeDoc } from "./dom.mjs";

// ============================================================================
// 16. 文件卡片（GB_FILES_V1）：严格解析、逐条校验后渲染、真实点击定位、失败保留原文且不退回路径扫描
// ============================================================================
{
  const ref1 = "gbf_" + "a".repeat(32);
  const ref2 = "gbf_" + "b".repeat(32);
  const refBad = "gbf_" + "A".repeat(32); // 大写非法

  // 16A. parseFileCardsBlock 严格校验
  assert.equal(parseFileCardsBlock("const x = 1;\n"), null, "非 GB_FILES_V1 代码块应返回 null");
  assert.deepEqual(
    parseFileCardsBlock(`GB_FILES_V1\n{"files":[{"label":"README.md","fileRef":"${ref1}"}]}`),
    { valid: true, files: [{ label: "README.md", fileRef: ref1 }] }
  );
  assert.deepEqual(parseFileCardsBlock("GB_FILES_V1\n{not-json}"), { valid: false });
  assert.deepEqual(parseFileCardsBlock(`GB_FILES_V1\n{"files":[]}`), { valid: false });
  assert.deepEqual(parseFileCardsBlock(`GB_FILES_V1\n{"files":[{"label":"a","fileRef":"${refBad}"}]}`), { valid: false });
  assert.deepEqual(
    parseFileCardsBlock(`GB_FILES_V1\n{"files":[{"label":"a","fileRef":"${ref1}"},{"label":"b","fileRef":"${ref1}"}]}`),
    { valid: false },
    "重复 fileRef 必须拒绝"
  );
  const nineFiles = Array.from({ length: 9 }, (_, i) => ({
    label: `f${i}.txt`,
    fileRef: "gbf_" + String(i).padStart(32, "0"),
  }));
  assert.deepEqual(
    parseFileCardsBlock(`GB_FILES_V1\n${JSON.stringify({ files: nineFiles })}`),
    { valid: false },
    "超过 8 条必须拒绝"
  );

  // 16B. 端到端 DOM 渲染、点击定位、未生成完跳过、失败保留原文不重试、无回退路径扫描
  const doc = makeDoc();
  globalThis.document = doc;
  globalThis.location.pathname = "/app/file-cards-chat";

  const pill = new MockElement("div", { class: "input-area-container" }, "", {
    left: 200, top: 680, width: 700, height: 60,
  });
  const editor = new MockElement("div", { contenteditable: "true", role: "textbox" }, "", {
    left: 210, top: 690, width: 660, height: 40,
  });
  pill.append(editor);
  doc.body.append(pill);

  // 回复 1：仅含正文和行内路径（README 验收样例），无 GB_FILES_V1 块
  const respProseOnly = new MockElement("model-response", {}, "");
  const proseP = new MockElement("p", {}, "");
  proseP.append(new MockElement("code", {}, "/mnt/data/Projects/gemini-bridge/README.md"));
  respProseOnly.append(proseP);
  doc.body.append(respProseOnly);

  // 回复 2：有效 GB_FILES_V1 块 + 正文（已生成完）
  const respValid = new MockElement("model-response", {}, "");
  const validText = new MockElement("p", {}, "已读取两个文件。");
  const validCodeBlock = new MockElement("code-block", {}, "");
  const validPre = new MockElement("pre", {}, "");
  validPre.append(
    new MockElement(
      "code",
      {},
      `GB_FILES_V1\n{"files":[{"label":"README.md","fileRef":"${ref1}"},{"label":"src","fileRef":"${ref2}"}]}`
    )
  );
  validCodeBlock.append(validPre);
  respValid.append(validText, validCodeBlock);
  doc.body.append(respValid);

  // 回复 3：有效语法但后端 resolve 失败 -> 保留原文且不重试
  const refMissing = "gbf_" + "c".repeat(32);
  const respFail = new MockElement("model-response", {}, "");
  const failPre = new MockElement("pre", {}, "");
  failPre.append(new MockElement("code", {}, `GB_FILES_V1\n{"files":[{"label":"gone.md","fileRef":"${refMissing}"}]}`));
  respFail.append(failPre);
  doc.body.append(respFail);

  // 回复 4：正在生成中的回复（aria-busy="true"）-> 必须跳过
  const refBusy = "gbf_" + "d".repeat(32);
  const respBusy = new MockElement("model-response", { "aria-busy": "true" }, "");
  const busyPre = new MockElement("pre", {}, "");
  busyPre.append(new MockElement("code", {}, `GB_FILES_V1\n{"files":[{"label":"busy.md","fileRef":"${refBusy}"}]}`));
  respBusy.append(busyPre);
  doc.body.append(respBusy);

  const resolveCalls = [];
  const revealCalls = [];
  const legacyRevealCalls = [];
  const ov = mountGeminiBridgeOverlay({
    transport: {
      mode: "extension",
      getDashboard: async () => ({
        service: { state: "ready", version: "0.1.8", port: 47645 },
        enforcement: "active",
        capabilities: { fileCards: true, pathReveal: true },
        projects: [{ id: "demo", path: "/mnt/data/Projects/gemini-bridge", tasks: [], isDefault: true }],
        connections: [{ id: "conn-1", label: "Gemini · demo" }],
        policies: [],
        plugins: [],
        pendingCount: 0,
        activeCalls: [],
        ownerNotes: [],
        chatSessions: [],
      }),
      listApprovals: async () => ({ items: [] }),
      listActivity: async () => ({ items: [], nextCursor: null }),
      revealPath: async (p) => {
        legacyRevealCalls.push(p);
        return { revealed: true };
      },
      resolveFileCard: async (fileRef, chatPath) => {
        resolveCalls.push({ fileRef, chatPath });
        if (fileRef === ref1) return { path: "/mnt/data/Projects/gemini-bridge/README.md", kind: "file" };
        if (fileRef === ref2) return { path: "/mnt/data/Projects/gemini-bridge/extension/src", kind: "directory" };
        throw Object.assign(new Error("not found"), { code: "not_found" });
      },
      revealFileCard: async (fileRef, chatPath) => {
        revealCalls.push({ fileRef, chatPath });
        return { revealed: true };
      },
    },
  });

  try {
    await new Promise((r) => setTimeout(r, 40));
    // 1) 正文-only README 回复不得渲染文件卡片，也不得退回旧路径扫描按钮
    assert.equal(doc.querySelectorAll('[data-gb-path-reveal="1"]').length, 0, "fileCards=true 时不应退回旧正文路径扫描");
    // 2) 有效回复的代码块被原位隐藏并替换为文件卡片，正文保持不变
    assert.equal(validText.textContent, "已读取两个文件。");
    assert.equal(validCodeBlock.getAttribute("data-gb-file-cards-hidden"), "1", "有效 GB_FILES_V1 代码块应原位隐藏");
    const cards = respValid.querySelectorAll('[data-gb-file-card="1"]');
    assert.equal(cards.length, 2, "应渲染 2 张文件卡片");
    assert.equal(cards[0].getAttribute("data-gb-file-ref"), ref1);
    assert.equal(cards[1].getAttribute("data-gb-file-ref"), ref2);
    // 2B) 模拟 Angular 发送新消息时重建 code-block，应命中已校验缓存 0ms 同步恢复且不重复请求 resolve
    const resolveCountBeforeRemount = resolveCalls.length;
    const remountBlock = new MockElement("code-block", {}, "");
    const remountPre = new MockElement("pre", {}, "");
    remountPre.append(
      new MockElement(
        "code",
        {},
        `GB_FILES_V1\n{"files":[{"label":"README.md","fileRef":"${ref1}"},{"label":"src","fileRef":"${ref2}"}]}`
      )
    );
    remountBlock.append(remountPre);
    respValid.append(remountBlock);
    ov.rescanPaths();
    assert.equal(remountBlock.getAttribute("data-gb-file-cards-hidden"), "1", "重建后的代码块应同步隐藏");
    assert.equal(resolveCalls.length, resolveCountBeforeRemount, "已校验缓存命中不应重复调用 resolve");
    // 3) 校验时传入的 chatPath 必须来自当前标签页 pathname
    assert.ok(resolveCalls.some((c) => c.fileRef === ref1 && c.chatPath === "/app/file-cards-chat"));
    assert.ok(resolveCalls.some((c) => c.fileRef === ref2 && c.chatPath === "/app/file-cards-chat"));
    // 4) 正在生成中的回复不触发 resolve 也不替换
    assert.ok(!resolveCalls.some((c) => c.fileRef === refBusy), "生成中的回复不应触发 resolve");
    assert.equal(respBusy.querySelectorAll("pre").length, 1);
    // 5) resolve 失败的块保留原文，再次 rescanPaths 也不重试
    assert.equal(respFail.querySelectorAll("pre").length, 1, "校验失败的代码块必须保留原文");
    const failCountBefore = resolveCalls.filter((c) => c.fileRef === refMissing).length;
    assert.equal(failCountBefore, 1);
    ov.rescanPaths();
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(resolveCalls.filter((c) => c.fileRef === refMissing).length, 1, "失败块不得重试");
    // 6) 伪造点击不触发 revealFileCard，真实点击才用相同参数调用 fileCards.reveal
    cards[0].dispatchEvent({ type: "click", isTrusted: false });
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(revealCalls.length, 0, "非真实点击不得触发定位");
    cards[0].dispatchEvent({ type: "click", isTrusted: true });
    await new Promise((r) => setTimeout(r, 15));
    assert.deepEqual(revealCalls, [{ fileRef: ref1, chatPath: "/app/file-cards-chat" }]);
    assert.equal(legacyRevealCalls.length, 0, "不得退回旧 path.reveal");
  } finally {
    ov.destroy();
  }
}
