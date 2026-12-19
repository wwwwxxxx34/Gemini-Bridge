import assert from "node:assert/strict";
import { activateGeminiConnector, deactivateGeminiConnector, fillChatTicketDraft, hasConnectorMentionInEditor, mountGeminiBridgeOverlay } from "../src/bridge_overlay.js";
import { MockElement, makeDoc } from "./dom.mjs";

// ============================================================================
// 29. React + Lexical 新版 Gemini DOM 适配回归（Issue #34）
// ============================================================================
{
  // 29A. [data-test-id="user-query"] / [data-test-id="model-response"] 识别与填入凭证
  const doc = makeDoc();
  globalThis.document = doc;
  const prevPath = globalThis.location.pathname;
  globalThis.location.pathname = "/app/react-lexical-chat";
  const pill = new MockElement("div", { "data-gemini-bridge-composer": "1" });
  const ed = new MockElement("textarea", { "data-test-id": "prompt-input", role: "textbox" });
  ed.value = "";
  ed.setSelectionRange = () => {};
  ed.setRangeText = function (value, start, end) {
    this.value = this.value.slice(0, start) + value + this.value.slice(end);
  };
  pill.append(ed);
  const userTurn = new MockElement("section", { "data-test-id": "user-query", "aria-label": "你" }, "历史消息");
  const modelTurn = new MockElement(
    "section",
    { "data-test-id": "model-response", "aria-label": "Gemini", "data-turn-status": "settled" },
    "旧回复"
  );
  doc.body.children[0].append(userTurn, modelTurn, pill);

  const ticketRequests = [];
  const token = "GB-1234-5678-9ABC";
  const ov = mountGeminiBridgeOverlay({
    shadowMode: "open",
    transport: {
      mode: "extension",
      getDashboard: async () => ({
        service: { state: "ready", version: "0.2.4", port: 47645, origin: "https://example.trycloudflare.com" },
        enforcement: "active",
        projects: [{ id: "demo", path: "/tmp/demo", tasks: [], isDefault: true }],
        plugins: [],
        capabilities: { command: true, sessionTickets: true, sessionModes: true },
        connections: [{ id: "conn_react", label: "Gemini · react" }],
        policies: [],
        pendingCount: 0,
        activeCalls: [],
        ownerNotes: [],
        chatSessions: [],
      }),
      listApprovals: async () => ({ items: [] }),
      listActivity: async () => ({ items: [], nextCursor: null }),
      chatTicket: async (cid, path, draftToken, lookupOnly) => {
        ticketRequests.push({ cid, path, draftToken, lookupOnly });
        return lookupOnly ? { sessionToken: null } : { sessionToken: token, mode: "inherit", revision: 1 };
      },
    },
  });
  try {
    await new Promise((r) => setTimeout(r, 40));
    // 预先挂上 Lexical [data-at-mention-chip="true"] 芯片后再点「填入凭证」
    const bottom = doc.querySelector('[data-gemini-bridge-host="bottom"]')._shadow;
    const chipEd = new MockElement("div", { contenteditable: "true", role: "textbox" });
    const chipP = new MockElement("p");
    const lexChip = new MockElement(
      "span",
      { "data-at-mention-chip": "true", "data-mention-tool-name": "custom_mcp__demo", "data-lexical-text": "true" },
      "Gemini Bridge"
    );
    const lexTrail = new MockElement("span", { "data-lexical-text": "true" }, " 检查项目");
    chipP.append(lexChip, lexTrail);
    chipEd.append(chipP);
    assert.equal(hasConnectorMentionInEditor(chipEd, "Gemini Bridge"), true, "应识别 Lexical data-at-mention-chip 芯片");
    const deRes = deactivateGeminiConnector({ doc, pillEl: new MockElement("div").append(chipEd), targetName: "Gemini Bridge" });
    assert.equal(deRes.removedFromEditor, true);
    assert.equal(hasConnectorMentionInEditor(chipEd, "Gemini Bridge"), false, "应能移除 Lexical @ 工具芯片");
    assert.equal(chipEd.textContent.trim(), "检查项目");

    const actBtn = bottom.querySelector('[data-action="activate-connector"]');
    actBtn.dispatchEvent({ type: "click", isTrusted: true });
    await new Promise((r) => setTimeout(r, 2100));
    assert.ok(
      ticketRequests.some((r) => r.cid === "conn_react" && r.path === "/app/react-lexical-chat" && !r.lookupOnly),
      "存在 [data-test-id='user-query'] 时不应卡在等待聊天记录，必须签发会话凭证"
    );
    assert.ok(ed.value.includes("会话编号：" + token), "草稿应成功填入会话编号");
  } finally {
    ov.destroy();
    globalThis.location.pathname = prevPath;
  }

  // 29B. Lexical 嵌套 <span> 文本节点：moveCaretToStart(offset=1) 必须落进 Text 节点偏移 1
  {
    const doc = makeDoc();
    globalThis.document = doc;
    const ed = new MockElement("div", { contenteditable: "true", role: "textbox" });
    const p = new MockElement("p");
    const span = new MockElement("span", { "data-lexical-text": "true" });
    const textNode = {
      nodeType: 3,
      nodeValue: "@",
      parentElement: span,
      remove() {},
    };
    span.childNodes = [textNode];
    span._ownText = "@";
    p.childNodes = [span];
    p.append(span);
    ed.append(p);
    doc.body.children[0].append(ed);

    let caretSet = null;
    const prevSel = globalThis.getSelection;
    globalThis.getSelection = () => ({
      removeAllRanges() {},
      addRange(r) {
        caretSet = r;
      },
    });
    doc.createRange = () => {
      const r = {
        startContainer: null,
        startOffset: 0,
        setStart(node, off) {
          this.startContainer = node;
          this.startOffset = off;
        },
        selectNodeContents() {},
        collapse() {},
      };
      return r;
    };
    doc.execCommand = (cmd, _ui, val) => {
      if (cmd === "insertText") {
        assert.equal(caretSet?.startContainer, textNode, "光标必须落在 Lexical 嵌套 Text 节点内，而非停在 <p> 偏移 0");
        assert.equal(caretSet?.startOffset, 1, "过滤词应插在 '@' 后面（offset=1）");
        textNode.nodeValue += String(val || "");
        span._ownText = textNode.nodeValue;
        return true;
      }
      return false;
    };

    try {
      const pill = new MockElement("div", { "data-gemini-bridge-composer": "1" }).append(ed);
      doc.body.children[0].append(pill);
      const menuEl = new MockElement("div", { role: "menu" });
      const makeMenuBtn = (label) => {
        const el = new MockElement("button", { role: "menuitem" }, label);
        el._rect = { left: 10, top: 10, width: 220, height: 34, right: 230, bottom: 44 };
        return el;
      };
      const keepItem = makeMenuBtn("Google Keep");
      const bridgeItem = makeMenuBtn("Gemini Bridge");
      let bridgeClicked = false;
      bridgeItem.click = () => {
        bridgeClicked = true;
        menuEl.remove();
      };
      menuEl.append(keepItem, bridgeItem);
      doc.body.append(menuEl);

      const res = await activateGeminiConnector({ doc, pillEl: pill, targetName: "Gemini Bridge", timeoutMs: 250, pollMs: 10 });
      assert.equal(res.status, "activated");
      assert.equal(bridgeClicked, true);
    } finally {
      globalThis.getSelection = prevSel;
    }
  }

  // 29C. Lexical headerMode：execCommand("insertText") 成功且 insertParagraph 回退时，绝不重发带凭证的 insertText 事件
  {
    const doc = makeDoc();
    globalThis.document = doc;
    const ed = new MockElement("div", { contenteditable: "true", role: "textbox" });
    const p = new MockElement("p");
    p.append(new MockElement("span", { "data-at-mention-chip": "true" }, "Gemini Bridge"));
    ed.append(p);
    const dispatched = [];
    const origDispatch = ed.dispatchEvent.bind(ed);
    ed.dispatchEvent = (ev) => {
      dispatched.push({ type: ev?.type, inputType: ev?.inputType, data: ev?.data });
      return origDispatch(ev);
    };
    doc.execCommand = (cmd, _ui, val) => {
      if (cmd === "insertText") {
        p.append(new MockElement("span", { "data-lexical-text": "true" }, String(val || "")));
        return true;
      }
      if (cmd === "insertParagraph") return false;
      return false;
    };
    const token = "GB-AAAA-BBBB-CCCC";
    fillChatTicketDraft(ed, token, doc, { headerMode: true });
    const matches = ed.textContent.match(new RegExp(token, "g")) || [];
    assert.equal(matches.length, 1, "headerMode 下会话编号只能写入一次");
    assert.equal(
      dispatched.some((e) => e.type === "input" && e.inputType === "insertText" && String(e.data || "").includes(token)),
      false,
      "execCommand 已写入凭证时，绝不能再派发含凭证的 InputEvent('input', insertText) 导致 Lexical 二次插入"
    );
  }
}
