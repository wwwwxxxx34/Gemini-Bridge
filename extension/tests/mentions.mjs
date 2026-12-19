import assert from "node:assert/strict";
import { activateGeminiConnector, extractConnectorMenuCandidates, hasConnectorMentionInEditor } from "../src/bridge_overlay.js";
import { MockElement, makeDoc } from "./dom.mjs";

// ============================================================================
// 20. Issue #22 回归：新版 @ 菜单顶部 skill 导航项防误跳 + 折叠连接器键入过滤 + 安全回滚
// ============================================================================
{
  const makeMenuEntry = (tag, attrs, text, child = null) => {
    const el = new MockElement(tag, { role: "menuitem", ...attrs }, child ? "" : text);
    if (child) el.append(child);
    el._rect = { left: 10, top: 10, width: 220, height: 34, right: 230, bottom: 44 };
    return el;
  };

  // 20A. 顶部 skill 导航行 & 底部 a[href] 链接不得被当成 customApps，也不得破坏 skillFooterIdx 分区
  {
    const doc = makeDoc();
    globalThis.document = doc;
    const menu = new MockElement("div", { role: "menu" });
    const topSkillRow = makeMenuEntry(
      "a",
      { href: "/customize/skills" },
      "skill\n可重复使用的指令，让 Gemini 按需遵循"
    );
    const keepItem = makeMenuEntry("button", {}, "Google Keep");
    const customSkillNamed = makeMenuEntry("button", {}, "Skill Runner");
    const bottomNavLink = makeMenuEntry("a", { href: "/apps" }, "管理扩展");
    menu.append(topSkillRow, keepItem, customSkillNamed, bottomNavLink);
    doc.body.append(menu);

    const parsed = extractConnectorMenuCandidates(doc);
    assert.deepEqual(
      parsed.apps.map((it) => it.name),
      ["Google Keep", "Skill Runner"],
      "底部 a[href] 不应把上方应用误归为 skill，名为 Skill Runner 的自定义连接器也不得被误杀"
    );
    assert.deepEqual(
      parsed.customApps.map((it) => it.name),
      ["Skill Runner"],
      "顶部 skill 导航行和底部链接均不得进入 customApps"
    );
  }

  // 20B. 裸 @ 菜单仅列内置应用 + 顶部 skill 行，键入连接器名后过滤出 Gemini Bridge 并选中，绝不误点 skill
  {
    const doc = makeDoc();
    globalThis.document = doc;
    const pill = new MockElement("div", { "data-gemini-bridge-composer": "1" });
    const ed = new MockElement("div", { contenteditable: "true", role: "textbox" });
    const p = new MockElement("p", {});
    ed.append(p);
    pill.append(ed);
    doc.body.children[0].append(pill);

    let skillClicked = false;
    let bridgeClicked = false;
    let menuEl = null;

    const rebuildMenu = () => {
      if (menuEl) menuEl.remove();
      menuEl = null;
      const txt = ed.textContent;
      if (!txt.startsWith("@")) return;
      menuEl = new MockElement("div", { role: "menu" });
      const topSkill = makeMenuEntry("a", { href: "/customize/skills" }, "skill 可重复使用的指令");
      topSkill.addEventListener("click", () => {
        skillClicked = true;
      });
      if (txt === "@") {
        menuEl.append(topSkill, makeMenuEntry("button", {}, "Google Keep"), makeMenuEntry("button", {}, "Google Drive"));
      } else if (txt.toLowerCase().includes("gemini bridge")) {
        const bridgeItem = makeMenuEntry("button", {}, "Gemini Bridge");
        bridgeItem.addEventListener("click", () => {
          bridgeClicked = true;
          p.textContent = "\ufeffGemini Bridge\ufeff ";
          menuEl?.remove();
          menuEl = null;
        });
        menuEl.append(topSkill, bridgeItem);
      } else {
        menuEl.append(topSkill);
      }
      doc.body.append(menuEl);
    };

    doc.execCommand = (cmd, _ui, val) => {
      if (cmd === "insertText") {
        p.textContent += String(val || "");
        rebuildMenu();
        return true;
      }
      if (cmd === "delete") {
        p.textContent = p.textContent.slice(0, -1);
        rebuildMenu();
        return true;
      }
      return false;
    };

    const res = await activateGeminiConnector({ doc, pillEl: pill, targetName: "Gemini Bridge", timeoutMs: 450, pollMs: 10 });
    assert.equal(res.status, "activated", `键入过滤后应命中折叠的 Gemini Bridge，实际: ${JSON.stringify(res)}`);
    assert.equal(skillClicked, false, "绝不能点击顶部 skill 导航项");
    assert.equal(bridgeClicked, true, "应点击过滤后的 Gemini Bridge 连接器");
    assert.equal(p.textContent, "\ufeffGemini Bridge\ufeff ");
  }

  // Lexical 按真实选区写入；把光标放到 p 的偏移 0 会得到「Linux Files Lisa@」。
  {
    const name = "Linux Files Lisa";
    const text = new MockElement("span", {}, "@");
    Object.defineProperty(text, "nodeType", { value: 3 });
    text.nodeValue = "@";
    const leaf = new MockElement("span", { "data-lexical-text": "true" }).append(text);
    const line = new MockElement("p").append(new MockElement("strong").append(leaf));
    const editor = new MockElement("div", {
      contenteditable: "true", role: "textbox", "data-lexical-editor": "true",
    }).append(line);
    const menu = new MockElement("div", { role: "menu" }).append(makeMenuEntry("button", {}, "Google Keep"));
    const doc = makeDoc(new MockElement("form").append(editor), menu);
    let caret = 0;
    doc.defaultView = { getSelection: () => ({ removeAllRanges() {}, addRange() {} }) };
    doc.createRange = () => ({
      setStart(node, offset) { caret = node === text ? offset : 0; },
      collapse() {},
      selectNodeContents() {},
    });
    let query;
    doc.execCommand = (cmd, _ui, value) => {
      if (cmd !== "insertText") return false;
      query = text.nodeValue.slice(0, caret) + value + text.nodeValue.slice(caret);
      text.textContent = text.nodeValue = query;
      if (query === "@" + name) {
        const item = makeMenuEntry("button", {}, name);
        item.addEventListener("click", () => {
          line.textContent = "\ufeff" + name + "\ufeff ";
          menu.remove();
        });
        menu.replaceChildren(item);
      }
      return true;
    };
    const result = await activateGeminiConnector({ doc, targetName: name, timeoutMs: 450, pollMs: 10 });
    assert.equal(query, "@Linux Files Lisa");
    assert.equal(result.status, "activated");
    assert.ok(hasConnectorMentionInEditor(editor, name));
  }

  // 20C. 复用用户手打的 '@' 过滤但未找到目标连接器时，仅回滚新键入的过滤后缀，保留用户原本的 '@'
  {
    const doc = makeDoc();
    globalThis.document = doc;
    const pill = new MockElement("div", { "data-gemini-bridge-composer": "1" });
    const ed = new MockElement("div", { contenteditable: "true", role: "textbox" });
    const p = new MockElement("p", {}, "@");
    ed.append(p);
    pill.append(ed);
    doc.body.children[0].append(pill);

    const menuEl = new MockElement("div", { role: "menu" });
    menuEl.append(makeMenuEntry("button", {}, "Google Keep"));
    doc.body.append(menuEl);

    doc.execCommand = (cmd, _ui, val) => {
      if (cmd === "insertText") {
        p.textContent += String(val || "");
        return true;
      }
      if (cmd === "delete") {
        p.textContent = p.textContent.slice(0, -1);
        return true;
      }
      return false;
    };

    const res = await activateGeminiConnector({ doc, pillEl: pill, targetName: "Missing Bridge", timeoutMs: 120, pollMs: 10 });
    assert.equal(res.status, "not_found");
    assert.equal(p.textContent, "@", "复用手打 '@' 失败回滚时只应移除本次键入的连接器名，保留用户手打的 '@'");
  }
}
