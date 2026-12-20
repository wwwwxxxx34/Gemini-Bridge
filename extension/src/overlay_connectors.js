import { t as tr } from "./i18n.js";
import { findPromptEditor } from "./overlay_page.js";

const BUILTIN_GEMINI_APPS = new Set([
  "google keep",
  "google tasks",
  "google drive",
  "google 云端硬盘",
  "google calendar",
  "google 日历",
  "google contacts",
  "contacts",
  "联系人",
  "google photos",
  "google 相册",
  "gemini notebook",
  "notebook",
  "gmail",
  "google docs",
  "google 文档",
  "google sheets",
  "google 表格",
  "google slides",
  "google 幻灯片",
  "google workspace",
  "workspace",
  "google maps",
  "google 地图",
  "google flights",
  "google 机票",
  "google hotels",
  "google 酒店",
  "youtube",
  "youtube music",
  "verify ai",
  "spotify",
  "whatsapp",
  "messages",
  "phone",
  "utilities",
  "openstax",
  "github",
]);

function normalizeConnectorName(value) {
  return String(value ?? "")
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/^@+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isSkillFooterText(text) {
  const s = String(text ?? "").trim().toLowerCase();
  return (
    /^查看所有\s*skill/.test(s) ||
    /^view all\s*skills?/.test(s) ||
    /^see all\s*skills?/.test(s) ||
    /^(?:skills?|技能)$/.test(s) ||
    /^(?:skills?|技能)[\s\u00a0]+(?:可重复使用的指令|reusable\s+instructions)/.test(s)
  );
}

function isAppFooterText(text) {
  const s = String(text ?? "").trim().toLowerCase();
  return (
    /^查看所有关联应用/.test(s) ||
    /^查看所有应用/.test(s) ||
    /^view all\s*(connected\s*)?(apps|extensions)/.test(s) ||
    /^manage\s*(connected\s*)?(apps|extensions)/.test(s)
  );
}

// Gemini 输入框「+」附件/工具菜单常驻项（非 @ 连接器，绝不能当成自定义 MCP 候选）
const NON_CONNECTOR_MENU_RE =
  /^(?:上传文件|上传图片|上传照片|从云端硬盘添加|从\s*google\s*云端硬盘添加|添加文件|导入代码|拍照|截图|upload\s+files?|upload\s+(?:image|photo)s?|add\s+from\s+(?:google\s+)?drive|import\s+code|take\s+photo|attach\s+files?)(?:[\s.,，。:：]|$)/i;

function isNonConnectorMenuText(text) {
  return NON_CONNECTOR_MENU_RE.test(String(text ?? "").trim());
}

function parseMentionMenuItem(elNode) {
  if (!elNode) return null;
  const aria = (elNode.getAttribute?.("aria-label") || "").trim();
  const rawInner = (elNode.innerText ?? elNode.textContent ?? "").trim();
  const rawText = rawInner || aria;
  if (!rawText) return null;

  // 导航型条目（链接 / 设置 / 技能管理）一律标记为页脚导航，绝不能当成可点击的连接器候选；
  // 独立保留 isNavLink 而不混入 isSkillFooter，避免列表底部的 <a> 链接破坏 skillFooterIdx 分区锚点。
  const isNavLink = Boolean(
    elNode.closest?.("a[href]") ||
      elNode.querySelector?.("a[href]") ||
      elNode.getAttribute?.("href") ||
      elNode.getAttribute?.("role") === "link"
  );

  // 标题优先取显式标题元素，否则取首行（若首行含逗号描述，如 aria-label "Google Keep, This tool..." 则切首段）
  let titleText = "";
  const titleNode = elNode.querySelector?.(
    '[class*="title"], [class*="name"], [data-test-id*="title"], [data-test-id*="name"], strong, h3, h4'
  );
  if (titleNode) {
    titleText = normalizeConnectorName(titleNode.textContent || "");
  }
  if (!titleText) {
    const firstLine = (rawInner || aria)
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find(Boolean) || "";
    const commaIdx = firstLine.search(/[,，]/);
    titleText = normalizeConnectorName(commaIdx > 0 ? firstLine.slice(0, commaIdx) : firstLine);
  }
  if (!titleText) return null;

  const isSkillFooter =
    isSkillFooterText(rawText) || isSkillFooterText(aria) || isSkillFooterText(titleText);
  const isAppFooter =
    isAppFooterText(rawText) || isAppFooterText(aria) || isAppFooterText(titleText);

  return {
    el: elNode,
    name: titleText,
    rawText,
    isSkillFooter,
    isAppFooter,
    isNavLink,
    isFooterNav: isSkillFooter || isAppFooter || isNavLink,
  };
}

function isElementVisibleForMention(elNode) {
  if (!elNode || !elNode.isConnected) return false;
  if (elNode.closest?.("[data-gemini-bridge-host]")) return false;
  if (elNode.getAttribute?.("aria-hidden") === "true" || elNode.hidden) return false;
  const rect = elNode.getBoundingClientRect?.();
  if (rect && (rect.width === 0 || rect.height === 0)) {
    // 兼容无布局测试 DOM（所有元素 rect 全 0 且无 innerWidth 约束时跳过纯 0 判定）
    const style = typeof getComputedStyle === "function" ? getComputedStyle(elNode) : null;
    if (style && (style.display === "none" || style.visibility === "hidden")) return false;
    if (typeof window !== "undefined" && window.innerWidth > 0 && rect.width === 0 && rect.height === 0 && !elNode.hasAttribute?.("data-gb-test-visible")) {
      return false;
    }
  }
  return true;
}

function querySelectorAllDeep(root, selector) {
  const out = [];
  const visit = (node) => {
    if (!node || typeof node.querySelectorAll !== "function") return;
    for (const found of node.querySelectorAll(selector)) {
      out.push(found);
    }
    for (const child of node.querySelectorAll("*")) {
      if (child.shadowRoot && !child.hasAttribute?.("data-gemini-bridge-host")) {
        visit(child.shadowRoot);
      }
    }
  };
  visit(root);
  return out;
}

function extractConnectorMenuCandidates(doc, { excludeNodes = null } = {}) {
  // 优先极速直查 Light DOM（Gemini @ 菜单位于 cdk-overlay-container 中），仅在无结果时再深度兜底 Shadow DOM
  const filterNode = (node) => (!excludeNodes || !excludeNodes.has(node)) && isElementVisibleForMention(node);
  let rawNodes = [...doc.querySelectorAll('[role="menuitem"], [role="option"]')].filter(filterNode);
  if (rawNodes.length === 0) {
    rawNodes = querySelectorAllDeep(doc, '[role="menuitem"], [role="option"]').filter(filterNode);
  }
  const parsed = rawNodes
    .map(parseMentionMenuItem)
    .filter((p) => p && !isNonConnectorMenuText(p.name) && !isNonConnectorMenuText(p.rawText));
  if (parsed.length === 0) {
    return { all: [], apps: [], customApps: [], skills: [] };
  }

  // 根据 Gemini 官方 @ 菜单锚点（查看所有 skill / 查看所有关联应用）切分区段
  const skillFooterIdx = parsed.findIndex((p) => p.isSkillFooter);
  const appFooterIdx = parsed.findIndex((p) => p.isAppFooter);

  const items = [];
  for (let i = 0; i < parsed.length; i++) {
    const p = parsed[i];
    if (p.isFooterNav) continue;
    let section = "app";
    if (skillFooterIdx >= 0 && i < skillFooterIdx) {
      section = "skill";
    } else if (appFooterIdx >= 0 && i > appFooterIdx) {
      section = "other";
    }
    items.push({ ...p, section });
  }

  const apps = items.filter((it) => it.section === "app");
  const skills = items.filter((it) => it.section === "skill");
  const customApps = apps.filter((it) => !BUILTIN_GEMINI_APPS.has(it.name.toLowerCase()));
  return { all: items, apps, customApps, skills };
}

function findComposerEditor(doc, pillEl = null) {
  const selectors = [
    '[contenteditable="true"][role="textbox"]',
    'rich-textarea [contenteditable="true"]',
    '[contenteditable="true"]',
    "textarea",
  ];
  const scopes = pillEl && pillEl.isConnected ? [pillEl, doc] : [doc];
  for (const scope of scopes) {
    const prompt = findPromptEditor(scope);
    if (prompt) return prompt;
    for (const sel of selectors) {
      for (const candidate of scope.querySelectorAll(sel)) {
        if (candidate.closest?.("[data-gemini-bridge-host]")) continue;
        const aria = (candidate.getAttribute?.("aria-label") || "").toLowerCase();
        if (aria.includes("搜索") || aria.includes("search")) continue;
        const rect = candidate.getBoundingClientRect?.();
        if (rect && rect.width === 0 && rect.height === 0 && !candidate.hasAttribute?.("data-gb-test-visible")) {
          continue;
        }
        return candidate;
      }
    }
  }
  return null;
}

// 新版 Gemini 的锁形图标由 mention-chip-icon 样式绘制；工具名本身仍是普通 Lexical 文本节点。
// 不能只匹配名称或 @查询串，否则尚未点选工具就会申请会话凭证。
const MENTION_CHIP_SELECTOR = [
  '[data-at-mention-chip="true"]',
  "[data-mention-tool-name]",
  '[data-lexical-text="true"][style*="mention-chip-icon"]',
  '[data-lexical-decorator="true"]',
  '[contenteditable="false"]',
  '[class*="mention"]',
  '[class*="chip"]',
  "[data-mention]",
  "[data-extension-name]",
].join(", ");

function mentionChipName(node) {
  return normalizeConnectorName(
    node.textContent?.trim() || node.getAttribute("data-extension-name") || node.getAttribute("data-mention") ||
    node.getAttribute("aria-label") || node.getAttribute("data-mention-tool-name") || ""
  ).toLowerCase();
}

function hasConnectorMentionInEditor(editor, name) {
  const norm = normalizeConnectorName(name).toLowerCase();
  if (!editor || !norm) return false;
  if (getEditorPlainText(editor).toLowerCase().includes(`\ufeff${norm}\ufeff`)) return true;
  for (const chip of editor.querySelectorAll?.(MENTION_CHIP_SELECTOR) || []) {
    if (mentionChipName(chip) === norm) return true;
  }
  return false;
}

function getEditorPlainText(editor) {
  if (!editor) return "";
  if (editor.tagName === "TEXTAREA" || editor.tagName === "INPUT") return String(editor.value ?? "");
  return String(editor.textContent ?? "");
}

function isLexicalEditor(editor) {
  return editor.getAttribute?.("data-lexical-editor") === "true";
}

// Lexical 异步提交编辑，连续两次读到预期内容才算稳定；不能因 DOM 尚未更新而立即补写。
async function waitForStableEditor(editor, ready, timeoutMs = 600) {
  const deadline = Date.now() + timeoutMs;
  let previous = null;
  while (true) {
    if (!editor.isConnected) return false;
    const text = getEditorPlainText(editor);
    const current = ready(text) ? text : null;
    if (current !== null && current === previous) return true;
    // Firefox 后台计时器可能一次就超过超时值。醒来先检查实际结果，刚读到目标时再确认一次。
    if (Date.now() >= deadline && (current === null || previous !== null)) return false;
    previous = current;
    await new Promise((resolve) => setTimeout(resolve, 16));
  }
}

function insertLexicalText(editor, doc, text) {
  // 用一次纯文本粘贴保留换行。数据只附在事件上，不读写系统剪贴板。
  const { DataTransfer, ClipboardEvent } = doc.defaultView || globalThis;
  if (typeof DataTransfer === "function" && typeof ClipboardEvent === "function") {
    const data = new DataTransfer();
    data.setData("text/plain", text);
    const options = { bubbles: true, cancelable: true, composed: true };
    let event = new ClipboardEvent("paste", { ...options, clipboardData: data });
    // Firefox 会忽略传入的 clipboardData，生成空的粘贴事件。先核实事件载荷，再交给 Lexical。
    if (event.clipboardData?.getData("text/plain") !== text) {
      event = new ClipboardEvent("paste", { ...options, dataType: "text/plain", data: text });
    }
    if (event.clipboardData?.getData("text/plain") === text) {
      const before = getEditorPlainText(editor);
      editor.dispatchEvent(event);
      if (event.defaultPrevented || getEditorPlainText(editor) !== before) return;
    }
  }
  // 没有粘贴处理器的编辑框走原生插入，不再补 DOM 节点或 input 事件。
  doc.execCommand?.("insertText", false, text);
}

function insertLexicalBeforeInput(editor, doc, text) {
  const { DataTransfer, InputEvent } = doc.defaultView || globalThis;
  if (typeof DataTransfer !== "function" || typeof InputEvent !== "function") return false;
  const dataTransfer = new DataTransfer();
  dataTransfer.setData("text/plain", text);
  const event = new InputEvent("beforeinput", {
    inputType: "insertText", dataTransfer, bubbles: true, cancelable: true, composed: true,
  });
  if (event.dataTransfer?.getData("text/plain") !== text) return false;
  editor.dispatchEvent(event);
  return true;
}

function makeKeyEvent(type, key, code, shiftKey = false) {
  const Ctor = typeof globalThis.KeyboardEvent === "function" ? globalThis.KeyboardEvent : globalThis.Event;
  if (!Ctor) return null;
  try {
    return new Ctor(type, {
      key,
      code,
      shiftKey,
      bubbles: true,
      cancelable: true,
      composed: true,
    });
  } catch {
    return new Event(type, { bubbles: true, cancelable: true });
  }
}

function makeInputEvent(type, inputType, data) {
  const Ctor = typeof globalThis.InputEvent === "function" ? globalThis.InputEvent : globalThis.Event;
  if (!Ctor) return null;
  try {
    return new Ctor(type, {
      inputType,
      data,
      bubbles: true,
      cancelable: type === "beforeinput",
      composed: true,
    });
  } catch {
    return new Event(type, { bubbles: true });
  }
}

function findFirstEditableBlock(editor) {
  let target = editor;
  const children = editor?.children;
  if (children && children.length > 0) {
    const first = children[0];
    const tag = first?.tagName?.toLowerCase();
    if (tag === "p" || tag === "div") target = first;
  }
  return target;
}

function findLastEditableBlock(editor) {
  let target = editor;
  const children = editor?.children;
  if (children && children.length > 0) {
    const last = children[children.length - 1];
    const tag = last?.tagName?.toLowerCase();
    if (tag === "p" || tag === "div") target = last;
  }
  return target;
}

function findTextNodeAtOffset(root, offset) {
  if (!root) return null;
  let remaining = Math.max(0, offset);
  let lastText = null;
  const walk = (node) => {
    for (const ch of node.childNodes || node.children || []) {
      if (ch.nodeType === 3) {
        const len = String(ch.nodeValue || "").length;
        lastText = ch;
        if (remaining <= len) {
          return { node: ch, offset: remaining };
        }
        remaining -= len;
      } else if (ch.getAttribute?.("contenteditable") !== "false") {
        const hit = walk(ch);
        if (hit) return hit;
      }
    }
    return null;
  };
  const found = walk(root);
  if (found) return found;
  if (lastText) return { node: lastText, offset: String(lastText.nodeValue || "").length };
  return null;
}

function moveCaretToStart(editor, doc, offset = 0) {
  if (!editor) return;
  editor.focus?.();
  if (editor.tagName === "TEXTAREA" || editor.tagName === "INPUT") {
    const len = String(editor.value ?? "").length;
    const pos = Math.max(0, Math.min(offset, len));
    try {
      editor.setSelectionRange?.(pos, pos);
    } catch {}
    return;
  }
  const sel = globalThis.getSelection?.() || doc.defaultView?.getSelection?.();
  if (!sel || typeof doc.createRange !== "function") return;
  const range = doc.createRange();
  const block = findFirstEditableBlock(editor) || editor;
  // Lexical 把 @ 放在文本叶子里，外层还可能有格式节点。段落偏移 0 会把名称写成「名称@」。
  const hit = findTextNodeAtOffset(block, offset);
  range.setStart(hit?.node ?? block, hit?.offset ?? 0);
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
}

function moveCaretToEnd(editor, doc) {
  if (!editor) return;
  editor.focus?.();
  if (editor.tagName === "TEXTAREA" || editor.tagName === "INPUT") {
    const len = String(editor.value ?? "").length;
    try {
      editor.setSelectionRange?.(len, len);
    } catch {}
    return;
  }
  const sel = globalThis.getSelection?.() || doc.defaultView?.getSelection?.();
  if (!sel || typeof doc.createRange !== "function") return;
  const range = doc.createRange();
  const block = findLastEditableBlock(editor) || editor;
  // 空 Quill 段落形如 <p><br></p>：光标应落在 <p> 偏移 0（<br> 之前），避免落在 <br> 之后偏位
  const hasRealText = String(block.textContent || "").length > 0;
  if (!hasRealText && block.firstChild && block.firstChild.nodeType === 1 && block.firstChild.tagName?.toLowerCase() === "br") {
    range.setStart(block, 0);
    range.collapse(true);
  } else {
    range.selectNodeContents(block);
    range.collapse(false);
  }
  sel.removeAllRanges();
  sel.addRange(range);
}

const TICKET_ID_PATTERN =
  "(?:GB-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}|[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})";
const TICKET_VALUE_RE = new RegExp(`^${TICKET_ID_PATTERN}$`, "i");
const TICKET_MARKER = new RegExp(
  `(?:会话编号[：:]\\s*(${TICKET_ID_PATTERN})|\\[Gemini Bridge · session_token=(${TICKET_ID_PATTERN})\\])`,
  "gi"
);

function formatTicketMarker(token) {
  return `会话编号：${token}`;
}

function normalizeCustomPrompt(text) {
  return String(text ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
}

function resolveInsertedCustomPrompt(before, customText) {
  const clean = normalizeCustomPrompt(customText);
  if (!clean) return "";
  const normalizedBefore = String(before ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  return normalizedBefore.includes(clean) ? "" : clean;
}

function ticketAddition(before, token, headerMode, customText = "") {
  const marker = formatTicketMarker(token);
  const cleanCustom = resolveInsertedCustomPrompt(before, customText);
  const block = cleanCustom ? `${marker}\n${cleanCustom}` : marker;
  if (!headerMode && before.trim()) {
    return `${block}\n\n`;
  }
  return (before.trim() ? "\n" : "") + block + (headerMode || cleanCustom ? "\n\n" : "");
}

function extractTicketTokens(text) {
  const out = [];
  const raw = String(text ?? "");
  TICKET_MARKER.lastIndex = 0;
  let m;
  while ((m = TICKET_MARKER.exec(raw)) !== null) {
    const val = m[1] || m[2];
    if (val) out.push(val);
  }
  TICKET_MARKER.lastIndex = 0;
  return out;
}

function appendParagraphBreak(editor, doc, { blank = false } = {}) {
  const beforeBlocks = editor.children?.length ?? 0;
  let broke = false;
  if (typeof doc.execCommand === "function") {
    try {
      broke = Boolean(doc.execCommand("insertParagraph", false));
    } catch {}
  }
  const afterBlocks = editor.children?.length ?? 0;
  if (!broke || afterBlocks <= beforeBlocks) {
    const p = doc.createElement("p");
    if (blank) p.append(doc.createElement("br"));
    editor.append(p);
    moveCaretToEnd(editor, doc);
    return true;
  }
  return false;
}

function appendPlainLine(editor, doc, line) {
  if (!line) return false;
  let lineInserted = false;
  if (typeof doc.execCommand === "function") {
    try {
      const beforeLen = getEditorPlainText(editor).length;
      if (doc.execCommand("insertText", false, line)) {
        lineInserted = getEditorPlainText(editor).length > beforeLen;
      }
    } catch {}
  }
  if (!lineInserted) {
    const lastBlock = findLastEditableBlock(editor) || editor;
    if (lastBlock.firstChild && lastBlock.firstChild.nodeType === 1 && lastBlock.firstChild.tagName?.toLowerCase() === "br") {
      lastBlock.firstChild.remove?.();
    }
    lastBlock.append(doc.createTextNode(line));
    return true;
  }
  return false;
}

function fillChatTicketDraft(editor, token, doc = document, { headerMode = false, customText = "" } = {}) {
  const cleanToken = String(token ?? "").trim();
  if (!TICKET_VALUE_RE.test(cleanToken)) throw new Error(tr("overlay.errInvalidToken"));
  const before = getEditorPlainText(editor);
  const existingTokens = extractTicketTokens(before);
  if (existingTokens.some((value) => value.toLowerCase() !== cleanToken.toLowerCase())) {
    throw new Error(tr("overlay.errOtherToken"));
  }
  if (existingTokens.length) return;
  const prependStandalone = !headerMode && before.trim().length > 0;
  if (prependStandalone) moveCaretToStart(editor, doc);
  else moveCaretToEnd(editor, doc);
  const lexical = isLexicalEditor(editor);
  if (lexical || editor.tagName === "TEXTAREA" || editor.tagName === "INPUT") {
    const addition = ticketAddition(before, cleanToken, headerMode, customText);
    if (lexical) return insertLexicalText(editor, doc, addition);
    const pos = prependStandalone ? 0 : before.length;
    editor.setRangeText(addition, pos, pos, "end");
    editor.dispatchEvent(makeInputEvent("input", "insertText", addition));
    return;
  }
  const marker = formatTicketMarker(cleanToken);
  const cleanCustom = resolveInsertedCustomPrompt(before, customText);
  const customLines = cleanCustom ? cleanCustom.split("\n") : [];
  // 方案 3 自然多行抬头：
  // - headerMode（紧随 @工具芯片 后）：芯片换行 -> 「会话编号：...」 -> [自定义文字] -> 空一行 -> 正文起始行
  // - 普通模式（单独点「填入凭证」）：若有草稿则在草稿最前插入「会话编号：...」与[自定义文字]并空一行
  if (headerMode) {
    const break1Fallback = before.trim().length > 0 ? appendParagraphBreak(editor, doc) : false;
    let lineFallback = appendPlainLine(editor, doc, marker);
    for (const line of customLines) {
      appendParagraphBreak(editor, doc, { blank: !line });
      if (line) lineFallback = appendPlainLine(editor, doc, line) || lineFallback;
    }
    const break2Fallback = appendParagraphBreak(editor, doc, { blank: true });
    const break3Fallback = appendParagraphBreak(editor, doc);
    if (lineFallback) {
      const inp = makeInputEvent("input", "insertText", cleanCustom ? `${marker}\n${cleanCustom}` : marker);
      if (inp) editor.dispatchEvent(inp);
    } else if (break1Fallback || break2Fallback || break3Fallback) {
      const inp = makeInputEvent("input", "insertParagraph", null);
      if (inp) editor.dispatchEvent(inp);
    }
    moveCaretToEnd(editor, doc);
    return;
  }
  if (prependStandalone && typeof doc.createElement === "function" && typeof editor.insertBefore === "function") {
    const frag = doc.createDocumentFragment ? doc.createDocumentFragment() : null;
    const makeLine = (text) => {
      const p = doc.createElement("p");
      if (text) p.append(doc.createTextNode(text));
      else p.append(doc.createElement("br"));
      return p;
    };
    const nodes = [makeLine(marker), ...customLines.map(makeLine), makeLine("")];
    const ref = editor.firstChild || null;
    if (frag) {
      for (const n of nodes) frag.append(n);
      editor.insertBefore(frag, ref);
    } else {
      for (const n of nodes) editor.insertBefore(n, ref);
    }
    const inp = makeInputEvent("input", "insertText", cleanCustom ? `${marker}\n${cleanCustom}` : marker);
    if (inp) editor.dispatchEvent(inp);
    moveCaretToEnd(editor, doc);
    return;
  }
  let anyDomFallback = false;
  if (before.trim().length > 0) {
    anyDomFallback = appendParagraphBreak(editor, doc) || anyDomFallback;
  }
  const beforeInsertLen = getEditorPlainText(editor).length;
  anyDomFallback = appendPlainLine(editor, doc, marker) || anyDomFallback;
  for (const line of customLines) {
    anyDomFallback = appendParagraphBreak(editor, doc, { blank: !line }) || anyDomFallback;
    if (line) anyDomFallback = appendPlainLine(editor, doc, line) || anyDomFallback;
  }
  if (cleanCustom) {
    anyDomFallback = appendParagraphBreak(editor, doc, { blank: true }) || anyDomFallback;
    anyDomFallback = appendParagraphBreak(editor, doc) || anyDomFallback;
  }
  if (getEditorPlainText(editor).length <= beforeInsertLen) {
    throw new Error(tr("overlay.errCannotInsert"));
  }
  if (anyDomFallback) {
    const inp = makeInputEvent("input", "insertText", cleanCustom ? `${marker}\n${cleanCustom}` : marker);
    if (inp) editor.dispatchEvent(inp);
  }
  moveCaretToEnd(editor, doc);
}

function extractBlockTextWithBreaks(node) {
  if (!node) return "";
  if (node.nodeType === 3) {
    return String(node.nodeValue ?? "").replace(/\u200b/g, "");
  }
  const tag = node.tagName?.toLowerCase();
  if (tag === "br") return "\n";
  const children = node.childNodes;
  if (!children || children.length === 0) {
    return String(node.textContent ?? "").replace(/\u200b/g, "");
  }
  let out = "";
  for (let i = 0; i < children.length; i++) {
    const ch = children[i];
    // Quill 空段落形如 <p><br></p>，或段落末尾用于占位的单个尾随 <br> 不应多产生额外换行
    if (ch.nodeType === 1 && ch.tagName?.toLowerCase() === "br" && i === children.length - 1) {
      continue;
    }
    out += extractBlockTextWithBreaks(ch);
  }
  return out;
}

function extractEditorDraftText(editor) {
  if (!editor) return "";
  if (editor.tagName === "TEXTAREA" || editor.tagName === "INPUT") {
    return String(editor.value ?? "").replace(/\r\n?/g, "\n");
  }
  const children = editor.children;
  if (children && children.length > 0) {
    const blocks = [];
    let hasBlockEl = false;
    const collectBlocks = (parent) => {
      for (const child of parent.children || []) {
        const tag = child?.tagName?.toLowerCase();
        if (tag === "ul" || tag === "ol") {
          hasBlockEl = true;
          collectBlocks(child);
        } else if (
          tag === "p" ||
          tag === "div" ||
          tag === "li" ||
          tag === "pre" ||
          tag === "blockquote" ||
          /^h[1-6]$/.test(tag || "")
        ) {
          hasBlockEl = true;
          blocks.push(extractBlockTextWithBreaks(child));
        }
      }
    };
    collectBlocks(editor);
    if (hasBlockEl) {
      return blocks.join("\n").replace(/\r\n?/g, "\n");
    }
  }
  return String(editor.innerText ?? editor.textContent ?? "")
    .replace(/\u200b/g, "")
    .replace(/\r\n?/g, "\n");
}

async function clearEditorContent(editor, doc, assertCurrentEditor) {
  if (!editor) return;
  editor.focus?.();
  if (editor.tagName === "TEXTAREA" || editor.tagName === "INPUT") {
    editor.value = "";
    try {
      editor.setSelectionRange?.(0, 0);
    } catch {}
    const inp = makeInputEvent("input", "deleteContentBackward", null);
    if (inp) editor.dispatchEvent(inp);
    return;
  }

  const sel = globalThis.getSelection?.() || doc.defaultView?.getSelection?.();
  if (isLexicalEditor(editor)) {
    // 直接移除 DOM 不会清空 Lexical 的内部草稿，选完工具后会把旧正文再还原一遍。
    const before = getEditorPlainText(editor);
    if (!before) return;
    if (!sel) throw new Error(tr("overlay.errCannotInsert"));
    sel.selectAllChildren(editor);
    await new Promise((resolve) => setTimeout(resolve, 25));
    assertCurrentEditor();
    if (sel.isCollapsed || !editor.contains(sel.anchorNode) || !editor.contains(sel.focusNode) ||
        getEditorPlainText(editor) !== before || sel.getRangeAt(0).toString() !== before) {
      throw new Error(tr("overlay.errCannotInsert"));
    }
    const deletion = makeInputEvent("beforeinput", "deleteContentBackward", null);
    if (editor.dispatchEvent(deletion)) doc.execCommand?.("delete", false);
    const cleared = await waitForStableEditor(editor, (text) => !text);
    assertCurrentEditor();
    if (!cleared) throw new Error(tr("overlay.errCannotInsert"));
    return;
  }
  if (sel && typeof doc.createRange === "function" && typeof doc.execCommand === "function") {
    try {
      const range = doc.createRange();
      range.selectNodeContents(editor);
      sel.removeAllRanges();
      sel.addRange(range);
      doc.execCommand("delete", false);
    } catch {}
  }

  if (getEditorPlainText(editor).replace(/[\u200b-\u200d\ufeff]/g, "").length > 0 && typeof doc.execCommand === "function") {
    try {
      doc.execCommand("selectAll", false);
      doc.execCommand("delete", false);
    } catch {}
  }

  if (getEditorPlainText(editor).replace(/[\u200b-\u200d\ufeff]/g, "").length > 0) {
    while (editor.firstChild) {
      editor.firstChild.remove?.();
    }
    const p = doc.createElement("p");
    p.append(doc.createElement("br"));
    editor.append(p);
    const inp = makeInputEvent("input", "deleteContentBackward", null);
    if (inp) editor.dispatchEvent(inp);
  }

  moveCaretToStart(editor, doc, 0);
}

function restoreEditorDraftText(editor, doc, draftText, { afterChip = false } = {}) {
  if (!editor || !draftText) return;
  const normalizedDraft = String(draftText).replace(/\r\n?/g, "\n");
  editor.focus?.();
  if (editor.tagName === "TEXTAREA" || editor.tagName === "INPUT") {
    const cur = String(editor.value ?? "");
    const needsSpace = afterChip && cur.length > 0 && !/\s$/.test(cur) && !/^\s/.test(normalizedDraft);
    const addition = (needsSpace ? " " : "") + normalizedDraft;
    editor.value = afterChip ? cur + addition : normalizedDraft;
    const end = editor.value.length;
    try {
      editor.setSelectionRange?.(end, end);
    } catch {}
    const inp = makeInputEvent("input", "insertText", addition);
    if (inp) editor.dispatchEvent(inp);
    return;
  }

  moveCaretToEnd(editor, doc);
  const lexical = isLexicalEditor(editor);
  const lastBlockText = lexical
    ? extractEditorDraftText(editor)
    : String((findLastEditableBlock(editor) || editor).textContent ?? "");
  const needsSpace = afterChip && lastBlockText.length > 0 && !/\s$/.test(lastBlockText) && !/^\s/.test(normalizedDraft);
  const textToInsert = (needsSpace ? " " : "") + normalizedDraft;
  if (lexical) return insertLexicalText(editor, doc, textToInsert);
  const lines = textToInsert.split("\n");

  // 逐行写入：Firefox + Quill 下若一次性 execCommand("insertText", "a\nb")，Quill 会吞掉文本节点里的 '\n'；
  // 改用逐行 insertText + insertParagraph（失败时 DOM 建 <p> 兜底），保证每一段和空行都转成真实 <p> 段落。
  let anyDomFallback = false;
  for (let i = 0; i < lines.length; i++) {
    if (i > 0) {
      anyDomFallback = appendParagraphBreak(editor, doc, { blank: lines[i].length === 0 }) || anyDomFallback;
    }
    const line = lines[i];
    if (line.length > 0) {
      anyDomFallback = appendPlainLine(editor, doc, line) || anyDomFallback;
    }
  }
  if (anyDomFallback) {
    const inp = makeInputEvent("input", "insertText", textToInsert);
    if (inp) editor.dispatchEvent(inp);
  }

  moveCaretToEnd(editor, doc);
}

function fireAtMentionPoke(editor, doc) {
  if (!isLexicalEditor(editor)) {
    const inp = makeInputEvent("input", "insertText", "@");
    if (inp) editor.dispatchEvent(inp);
  }
  try {
    doc.dispatchEvent?.(new Event("selectionchange"));
  } catch {}
  const ku = makeKeyEvent("keyup", "@", "Digit2", true);
  if (ku) editor.dispatchEvent(ku);
}

function insertAtTrigger(editor, doc) {
  moveCaretToStart(editor, doc, 0);
  const before = getEditorPlainText(editor);
  const needsTrailSpace = before.trim().length > 0 && !/^\s/.test(before);
  const insertedText = needsTrailSpace ? "@ " : "@";

  if (editor.tagName === "TEXTAREA" || editor.tagName === "INPUT") {
    editor.value = insertedText + before;
    editor.setSelectionRange?.(1, 1);
    const inp = makeInputEvent("input", "insertText", "@");
    if (inp) editor.dispatchEvent(inp);
    return { method: "textarea", insertedText };
  }

  if (isLexicalEditor(editor)) {
    doc.execCommand?.("insertText", false, insertedText);
    return { method: "execCommand", insertedText };
  }

  // Gemini 网页端仅识别输入头部的 @ 工具调用：先在头部补分隔空格（若有正文），再把光标移回 0 插入 '@'，确保 '@' 位于第 0 位且光标紧跟其后
  const execInsert = (text) => {
    if (typeof doc.execCommand !== "function") return false;
    try {
      return Boolean(doc.execCommand("insertText", false, text));
    } catch {
      return false;
    }
  };

  let method = "none";
  if (needsTrailSpace) {
    const preSpace = getEditorPlainText(editor);
    if (execInsert(" ") && getEditorPlainText(editor) !== preSpace) {
      moveCaretToStart(editor, doc, 0);
    }
  }

  // 严禁在 execCommand 之前同时派发 beforeinput，否则 Quill 会响应 beforeinput 插入一次、execCommand 再插一次变成 "@@"
  const preAt = getEditorPlainText(editor);
  if (execInsert("@")) {
    method = "execCommand";
  }

  let current = getEditorPlainText(editor);
  if (current === preAt) {
    // 第 2 顺位：若 execCommand 未生效，再通过 beforeinput 让富文本框架自行插入
    moveCaretToStart(editor, doc, 0);
    const bi = makeInputEvent("beforeinput", "insertText", "@");
    if (bi) editor.dispatchEvent(bi);
    current = getEditorPlainText(editor);
    if (current !== preAt) method = "beforeinput";
  }

  if (current === preAt) {
    // 第 3 顺位：兜底在首段头部插入文本节点并派发 input
    const block = findFirstEditableBlock(editor) || editor;
    const domText = needsTrailSpace && !/^\s/.test(preAt) ? "@ " : "@";
    const node = doc.createTextNode(domText);
    if (block.firstChild) {
      block.insertBefore(node, block.firstChild);
    } else {
      block.append(node);
    }
    moveCaretToStart(editor, doc, 1);
    const inp = makeInputEvent("input", "insertText", "@");
    if (inp) editor.dispatchEvent(inp);
    method = "dom";
  }

  // 防双重 "@@" 保险：若意外多插了一个 "@"，立即删掉多余那个
  current = getEditorPlainText(editor);
  if (!before.startsWith("@") && current.startsWith("@@") && typeof doc.execCommand === "function") {
    try {
      moveCaretToStart(editor, doc, 2);
      doc.execCommand("delete", false);
    } catch {}
  }

  moveCaretToStart(editor, doc, 1);
  return { method, insertedText };
}

function revertAtTrigger(editor, doc, insertedText = "@") {
  if (!editor) return;
  const prefix = insertedText || "@";
  if (editor.tagName === "TEXTAREA" || editor.tagName === "INPUT") {
    const cur = String(editor.value ?? "");
    if (cur.startsWith(prefix)) {
      editor.value = cur.slice(prefix.length);
      editor.dispatchEvent(new Event("input", { bubbles: true }));
    } else if (cur.startsWith("@")) {
      editor.value = cur.slice(1);
      editor.dispatchEvent(new Event("input", { bubbles: true }));
    }
    return;
  }

  const beforeRevert = getEditorPlainText(editor);
  const removeLen = beforeRevert.startsWith(prefix) ? prefix.length : beforeRevert.startsWith("@") ? 1 : 0;
  if (removeLen === 0) return;

  if (typeof doc.execCommand === "function") {
    try {
      moveCaretToStart(editor, doc, removeLen);
      for (let i = 0; i < removeLen; i++) {
        doc.execCommand("delete", false);
      }
      if (getEditorPlainText(editor).length <= beforeRevert.length - removeLen) {
        return;
      }
    } catch {}
  }

  // DOM 兜底清理头部刚插入的 '@' 或 '@ '
  const block = findFirstEditableBlock(editor) || editor;
  const firstNode = block?.firstChild;
  if (firstNode && firstNode.nodeType === 3) {
    const val = String(firstNode.nodeValue || "");
    let rest = null;
    if (val.startsWith(prefix)) rest = val.slice(prefix.length);
    else if (val.startsWith("@")) rest = val.slice(1);
    if (rest !== null) {
      if (rest.length > 0) firstNode.nodeValue = rest;
      else firstNode.remove();
      const inp = makeInputEvent("input", "deleteContentBackward", null);
      if (inp) editor.dispatchEvent(inp);
    }
  }
}

function dispatchSafeClick(elNode) {
  if (!elNode) return;
  const opts = { bubbles: true, cancelable: true, composed: true };
  try {
    if (typeof globalThis.PointerEvent === "function") {
      elNode.dispatchEvent(new globalThis.PointerEvent("pointerdown", opts));
    }
  } catch {}
  try {
    if (typeof globalThis.MouseEvent === "function") {
      elNode.dispatchEvent(new globalThis.MouseEvent("mousedown", opts));
      elNode.dispatchEvent(new globalThis.MouseEvent("mouseup", opts));
    }
  } catch {}
  // 兜底：若点击目标是带 href 的跳转链接，阻止触发页面导航
  const ownerDoc = elNode.ownerDocument || (typeof document !== "undefined" ? document : null);
  const guard = (ev) => {
    const a = ev?.target?.closest?.("a[href]") || (elNode.matches?.("a[href]") ? elNode : null);
    if (a) ev.preventDefault?.();
  };
  ownerDoc?.addEventListener?.("click", guard, true);
  try {
    elNode.click();
  } finally {
    ownerDoc?.removeEventListener?.("click", guard, true);
  }
}

function dismissFloatingMenus(doc) {
  const esc = makeKeyEvent("keydown", "Escape", "Escape", false);
  if (esc) {
    const target = doc.activeElement || doc.body;
    target?.dispatchEvent?.(esc);
  }
}

function findMentionChipNode(editor, name) {
  const norm = normalizeConnectorName(name).toLowerCase();
  if (!editor || !norm) return null;
  const candidates = editor.querySelectorAll?.(isLexicalEditor(editor) ? MENTION_CHIP_SELECTOR : MENTION_CHIP_SELECTOR + ", span");
  if (!candidates) return null;
  let best = null;
  for (const node of candidates) {
    const tag = node.tagName?.toLowerCase();
    const isNonEditable = node.getAttribute?.("contenteditable") === "false";
    if ((tag === "p" || tag === "div") && !isNonEditable) continue;
    if (mentionChipName(node) !== norm) continue;
    best = node;
    // 向上取完整的 inline blot 包装（如 Quill 外层 span），避免留下空的不可编辑外壳
    let cur = node;
    while (cur.parentElement && cur.parentElement !== editor) {
      const p = cur.parentElement;
      const pTag = p.tagName?.toLowerCase();
      if ((pTag === "p" || pTag === "div") && p.getAttribute?.("contenteditable") !== "false") break;
      const pText = normalizeConnectorName(p.textContent || "").toLowerCase();
      if (pText !== norm) break;
      cur = p;
    }
    return cur;
  }
  return best;
}

function findFirstTicketTextNode(root) {
  if (!root) return null;
  const children = root.childNodes || root.children || [];
  for (const ch of children) {
    if (ch.nodeType === 3) {
      const val = String(ch.nodeValue ?? "");
      TICKET_MARKER.lastIndex = 0;
      const m = TICKET_MARKER.exec(val);
      TICKET_MARKER.lastIndex = 0;
      if (m) return { node: ch, index: m.index, length: m[0].length };
    } else if (ch.nodeType === 1 || ch.children) {
      const found = findFirstTicketTextNode(ch);
      if (found) return found;
    }
  }
  return null;
}

function stripTicketMarkersFromText(text) {
  return String(text ?? "").replace(new RegExp(`[ \\t]*${TICKET_MARKER.source}[ \\t]*`, "gi"), (m, _g1, _g2, offset, full) => {
    const beforeCh = offset > 0 ? full[offset - 1] : "";
    const afterCh = offset + m.length < full.length ? full[offset + m.length] : "";
    return beforeCh && afterCh && !/\s/.test(beforeCh) && !/\s/.test(afterCh) ? " " : "";
  });
}

function removeTicketMarkersFromEditor(editor, doc) {
  let removedAny = false;
  for (let guard = 0; guard < 6; guard++) {
    const hit = findFirstTicketTextNode(editor);
    if (!hit) break;
    removedAny = true;
    const { node, index, length } = hit;
    const val = String(node.nodeValue ?? "");
    let start = index;
    let end = index + length;
    // 顺手收掉凭证紧邻的一侧多余空格（优先收尾随空格，其次收前导空格）
    if (end < val.length && /[ \t]/.test(val[end])) {
      end += 1;
    } else if (start > 0 && /[ \t]/.test(val[start - 1])) {
      start -= 1;
    }
    let deletedByExec = false;
    const sel = globalThis.getSelection?.() || doc.defaultView?.getSelection?.();
    if (sel && typeof doc.createRange === "function" && typeof doc.execCommand === "function") {
      try {
        const range = doc.createRange();
        range.setStart(node, start);
        range.setEnd(node, end);
        sel.removeAllRanges();
        sel.addRange(range);
        deletedByExec = Boolean(doc.execCommand("delete", false));
      } catch {
        deletedByExec = false;
      }
    }
    if (
      !deletedByExec ||
      (node.isConnected !== false && extractTicketTokens(node.nodeValue).length > 0)
    ) {
      const nextVal = val.slice(0, start) + val.slice(end);
      if (nextVal.length > 0) node.nodeValue = nextVal;
      else node.remove?.();
      const inp = makeInputEvent("input", "deleteContentBackward", null);
      if (inp) editor.dispatchEvent(inp);
    }
  }
  const stillRaw = getEditorPlainText(editor);
  TICKET_MARKER.lastIndex = 0;
  if (TICKET_MARKER.test(stillRaw)) {
    TICKET_MARKER.lastIndex = 0;
    const blocks = editor.children && editor.children.length > 0 ? [...editor.children] : [editor];
    for (const b of blocks) {
      const txt = String(b.textContent ?? "");
      TICKET_MARKER.lastIndex = 0;
      if (!TICKET_MARKER.test(txt)) continue;
      TICKET_MARKER.lastIndex = 0;
      b.textContent = stripTicketMarkersFromText(txt);
      removedAny = true;
    }
    const inp = makeInputEvent("input", "deleteContentBackward", null);
    if (inp) editor.dispatchEvent(inp);
  }
  TICKET_MARKER.lastIndex = 0;
  return removedAny;
}

function deactivateGeminiConnector({ doc = document, pillEl = null, targetName = "" } = {}) {
  const editor = findComposerEditor(doc, pillEl);
  const wanted = normalizeConnectorName(targetName);
  if (!editor || !wanted) {
    return { status: "deactivated", removedFromEditor: false, name: wanted };
  }
  const hasMention = hasConnectorMentionInEditor(editor, wanted);
  TICKET_MARKER.lastIndex = 0;
  const hasTicket = TICKET_MARKER.test(getEditorPlainText(editor));
  TICKET_MARKER.lastIndex = 0;
  if (!hasMention && !hasTicket) {
    return { status: "deactivated", removedFromEditor: false, name: wanted };
  }

  if (editor.tagName === "TEXTAREA" || editor.tagName === "INPUT") {
    const escaped = wanted.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const nextVal = stripTicketMarkersFromText(
      String(editor.value ?? "").replace(new RegExp(`\\s*\\ufeff${escaped}\\ufeff\\s*`, "gi"), " ")
    ).replace(/^[ \t]+|[ \t]+$/g, "");
    editor.value = nextVal;
    const inp = makeInputEvent("input", "deleteContentBackward", null);
    if (inp) editor.dispatchEvent(inp);
    return { status: "deactivated", removedFromEditor: true, name: wanted };
  }

  editor.focus?.();
  let removed = false;
  for (let guard = 0; guard < 6; guard++) {
    const chip = findMentionChipNode(editor, wanted);
    if (!chip) break;
    removed = true;
    const sel = globalThis.getSelection?.() || doc.defaultView?.getSelection?.();
    let deletedByExec = false;
    if (sel && typeof doc.createRange === "function" && typeof doc.execCommand === "function") {
      try {
        const range = doc.createRange();
        range.selectNode(chip);
        // 若芯片前后紧邻多余分隔空格（如「文字 <芯片> 」），一并收掉避免留下孤立空格
        const nextSib = chip.nextSibling;
        const prevSib = chip.previousSibling;
        if (nextSib && nextSib.nodeType === 3 && /^\s/.test(String(nextSib.nodeValue || ""))) {
          range.setEnd(nextSib, 1);
        }
        if (prevSib && prevSib.nodeType === 3 && /\s$/.test(String(prevSib.nodeValue || ""))) {
          const prevVal = String(prevSib.nodeValue || "");
          if (prevVal.length > 0 && (!nextSib || !String(nextSib.nodeValue || "").trim())) {
            range.setStart(prevSib, prevVal.length - 1);
          }
        }
        sel.removeAllRanges();
        sel.addRange(range);
        deletedByExec = Boolean(doc.execCommand("delete", false));
      } catch {
        deletedByExec = false;
      }
    }
    if (!deletedByExec || chip.isConnected) {
      const nextSib = chip.nextSibling;
      chip.remove();
      if (nextSib && nextSib.nodeType === 3) {
        const cleaned = String(nextSib.nodeValue || "").replace(/^[\u200b-\u200d\ufeff]*\s?/, "");
        if (cleaned) nextSib.nodeValue = cleaned;
        else nextSib.remove();
      }
      const inp = makeInputEvent("input", "deleteContentBackward", null);
      if (inp) editor.dispatchEvent(inp);
    }
  }

  // 清理残留的纯零宽字符或芯片删除后遗留的孤立空白，方便恢复占位提示
  const escaped = wanted.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rawAfter = getEditorPlainText(editor);
  if (rawAfter.toLowerCase().includes(`\ufeff${wanted.toLowerCase()}\ufeff`)) {
    const mentionRe = new RegExp(`\\s*\\ufeff${escaped}\\ufeff\\s*`, "gi");
    const blocks = editor.children && editor.children.length > 0 ? [...editor.children] : [editor];
    for (const block of blocks) {
      let cleanedChild = false;
      for (const ch of [...(block.childNodes || [])]) {
        if (ch.nodeType === 3 && String(ch.nodeValue || "").toLowerCase().includes(`\ufeff${wanted.toLowerCase()}\ufeff`)) {
          const cleaned = String(ch.nodeValue).replace(mentionRe, " ").trim();
          if (cleaned) ch.nodeValue = cleaned;
          else ch.remove();
          cleanedChild = true;
          removed = true;
        }
      }
      if (!cleanedChild && String(block.textContent || "").toLowerCase().includes(`\ufeff${wanted.toLowerCase()}\ufeff`)) {
        block.textContent = String(block.textContent).replace(mentionRe, " ").trim();
        removed = true;
      }
    }
    const inp = makeInputEvent("input", "deleteContentBackward", null);
    if (inp) editor.dispatchEvent(inp);
  }

  // 一并移除草稿中注入的会话编号 / 旧格式凭证标记
  if (removeTicketMarkersFromEditor(editor, doc)) {
    removed = true;
  }

  // 清除因移除头部芯片与「会话编号：...」抬头而留下的顶部空白段落（保留用户正文内部的空行）
  if (removed && editor.children && editor.children.length > 1) {
    let trimmedLeading = false;
    while (editor.children.length > 1) {
      const first = editor.children[0];
      const tag = first?.tagName?.toLowerCase();
      if (tag !== "p" && tag !== "div") break;
      const firstClean = String(first.textContent ?? "").replace(/[\u200b-\u200d\ufeff]/g, "").trim();
      if (firstClean.length > 0) break;
      first.remove?.();
      trimmedLeading = true;
    }
    if (trimmedLeading) {
      const inp = makeInputEvent("input", "deleteContentBackward", null);
      if (inp) editor.dispatchEvent(inp);
    }
  }

  // 若清空后仅剩空白空格且无其他芯片，顺手删空让 Quill 恢复空态 placeholder
  const plainNow = getEditorPlainText(editor).replace(/[\u200b-\u200d\ufeff]/g, "");
  if (plainNow.length > 0 && plainNow.trim().length === 0 && typeof doc.execCommand === "function") {
    try {
      doc.execCommand("selectAll", false);
      doc.execCommand("delete", false);
    } catch {}
  }

  moveCaretToEnd(editor, doc);
  return { status: "deactivated", removedFromEditor: removed, name: wanted };
}

async function activateGeminiConnector({
  doc = document,
  pillEl = null,
  targetName = "",
  timeoutMs = 1500,
  pollMs = 16,
  beforeRestore = null,
  isCurrent = () => true,
} = {}) {
  const editor = findComposerEditor(doc, pillEl);
  if (!editor) {
    return { status: "no_editor" };
  }
  const wanted = normalizeConnectorName(targetName);
  if (wanted && hasConnectorMentionInEditor(editor, wanted)) {
    moveCaretToEnd(editor, doc);
    return { status: "already_active", name: wanted };
  }
  const lexical = isLexicalEditor(editor);
  const assertCurrentEditor = () => {
    if (!isCurrent() || !editor.isConnected || editor !== findComposerEditor(doc, pillEl)) {
      throw new Error(tr("overlay.errChatOrEditorSwitched"));
    }
  };

  // 只有输入框头部本来就有 '@' 且菜单已打开时，才复用当前已打开的 @ 菜单；否则页面上已有的 menuitem/option 必为无关菜单，绝不复用
  const initialText = getEditorPlainText(editor);
  const hasLeadingAt = /^@(?:\s|$)/.test(initialText);
  let menu = hasLeadingAt
    ? extractConnectorMenuCandidates(doc)
    : { all: [], apps: [], customApps: [], skills: [] };
  let inserted = { method: "reused", insertedText: "" };
  let typedFilterOnReusedAt = "";
  let preExistingNodes = null;
  let stashedDraft = "";
  const rootEl = doc.documentElement;
  let suppressedOverlay = false;

  const rollbackStashedOrAt = async () => {
    if (lexical && inserted.insertedText) {
      const current = getEditorPlainText(editor);
      // 只撤回本次插入的临时查询，不能清掉等待菜单时用户另写的内容。
      if (current === inserted.insertedText || current === "@") {
        await clearEditorContent(editor, doc, assertCurrentEditor);
      }
      if (stashedDraft) restoreEditorDraftText(editor, doc, stashedDraft);
      return;
    }
    if (stashedDraft) {
      await clearEditorContent(editor, doc, assertCurrentEditor);
      restoreEditorDraftText(editor, doc, stashedDraft, { afterChip: false });
      stashedDraft = "";
      return;
    }
    if (inserted.insertedText) {
      revertAtTrigger(editor, doc, inserted.insertedText);
      return;
    }
    if (typedFilterOnReusedAt) {
      const targetPrefix = "@" + typedFilterOnReusedAt;
      const cur = getEditorPlainText(editor);
      if (cur.startsWith(targetPrefix)) {
        if (typeof doc.execCommand === "function") {
          try {
            moveCaretToStart(editor, doc, targetPrefix.length);
            for (let i = 0; i < typedFilterOnReusedAt.length; i++) {
              doc.execCommand("delete", false);
            }
          } catch {}
        }
        const afterExec = getEditorPlainText(editor);
        if (afterExec.startsWith(targetPrefix)) {
          const block = findFirstEditableBlock(editor) || editor;
          const firstNode = block?.firstChild;
          if (firstNode && firstNode.nodeType === 3) {
            const val = String(firstNode.nodeValue || "");
            if (val.startsWith(targetPrefix)) {
              firstNode.nodeValue = "@" + val.slice(targetPrefix.length);
              const inp = makeInputEvent("input", "deleteContentBackward", null);
              if (inp) editor.dispatchEvent(inp);
            }
          }
        }
      }
      typedFilterOnReusedAt = "";
    }
  };

  try {
    if (menu.all.length === 0) {
      // 若页面上有残留的无关菜单（如「上传和工具」子菜单），先发 Escape 关闭避免遮挡 @ 列表
      const openMenus = [...doc.querySelectorAll('[role="menu"]')].filter(isElementVisibleForMention);
      if (openMenus.length > 0) {
        dismissFloatingMenus(doc);
        await new Promise((r) => setTimeout(r, 36));
      }

      // 记录插入 '@' 前页面上已存在的常驻 menuitem/option（如上传文件/云端硬盘项），轮询时严格排除
      preExistingNodes = new Set(
        [...doc.querySelectorAll('[role="menuitem"], [role="option"]')].filter(isElementVisibleForMention)
      );

      // 静默隐身即将弹出的原生 @ 菜单（保持真实几何与可点击性，仅肉眼 opacity:0 零闪烁）
      if (rootEl?.setAttribute) {
        rootEl.setAttribute("data-gb-activating-mention", "1");
        suppressedOverlay = true;
      }

      // 先点击并聚焦输入框，等一帧让焦点完全脱离 Shadow DOM 按钮、Quill/Angular 激活编辑态
      editor.click?.();
      editor.focus?.();
      if (lexical) {
        const focused = await waitForStableEditor(editor, () => !doc.activeElement || doc.activeElement === editor);
        if (!focused) throw new Error(tr("overlay.errCannotInsert"));
      } else {
        await new Promise((r) => setTimeout(r, 50));
      }
      assertCurrentEditor();

      // Gemini 网页端在已有正文的首部原地插 '@' 易受 Quill 选区异步影响而无法唤起菜单；
      // 若输入框已有正文，先暂存多段正文并清空，在空框里稳定挂载头部工具芯片后再回填正文。
      const rawDraft = extractEditorDraftText(editor);
      const trimmedDraft = rawDraft.trim();
      if (trimmedDraft) {
        if (!/^@+$/.test(trimmedDraft)) stashedDraft = rawDraft;
        await clearEditorContent(editor, doc, assertCurrentEditor);
        if (!lexical) await new Promise((r) => setTimeout(r, 25));
      }

      assertCurrentEditor();
      inserted = insertAtTrigger(editor, doc);

      const startedAt = Date.now();
      const deadline = startedAt + timeoutMs;
      let poked = false;
      while (Date.now() <= deadline) {
        menu = extractConnectorMenuCandidates(doc, { excludeNodes: preExistingNodes });
        if (menu.all.length > 0) break;
        if (!poked && Date.now() - startedAt >= 240) {
          poked = true;
          if (getEditorPlainText(editor).startsWith("@")) {
            assertCurrentEditor();
            moveCaretToStart(editor, doc, 1);
            fireAtMentionPoke(editor, doc);
          }
        }
        await new Promise((r) => setTimeout(r, pollMs));
      }
    }

    assertCurrentEditor();
    if (menu.all.length === 0) {
      await rollbackStashedOrAt();
      dismissFloatingMenus(doc);
      return { status: "menu_timeout" };
    }

    const wantedLower = wanted.toLowerCase();
    let matched = null;
    let autoDetected = false;

    const findWanted = (m) =>
      m.apps.find((it) => it.name.toLowerCase() === wantedLower) ||
      m.all.find((it) => it.name.toLowerCase() === wantedLower) ||
      m.customApps.find((it) => it.name.toLowerCase().includes(wantedLower)) ||
      null;

    if (wantedLower) {
      matched = findWanted(menu);
      // 未过滤的 @ 菜单常折叠自定义连接器：在 @ 后键入目标名称让 Gemini 过滤出对应候选
      if (
        !matched &&
        editor.tagName !== "TEXTAREA" &&
        editor.tagName !== "INPUT" &&
        typeof doc.execCommand === "function"
      ) {
        try {
          moveCaretToStart(editor, doc, 1);
          if (doc.execCommand("insertText", false, wanted)) {
            if (inserted.insertedText) {
              inserted = {
                ...inserted,
                insertedText: "@" + wanted + inserted.insertedText.slice(1),
              };
            } else {
              typedFilterOnReusedAt = wanted;
            }
            const filterDeadline = Date.now() + Math.min(Math.max(timeoutMs, 400), 1800);
            const extractOpts = preExistingNodes ? { excludeNodes: preExistingNodes } : undefined;
            while (Date.now() <= filterDeadline) {
              await new Promise((r) => setTimeout(r, pollMs));
              menu = extractConnectorMenuCandidates(doc, extractOpts);
              matched = findWanted(menu);
              if (matched) break;
            }
          }
        } catch {}
      }
    }

    assertCurrentEditor();
    if (!matched) {
      if (menu.customApps.length === 1) {
        matched = menu.customApps[0];
        autoDetected = true;
      } else if (menu.customApps.length > 1) {
        await rollbackStashedOrAt();
        dismissFloatingMenus(doc);
        return {
          status: "needs_choice",
          candidates: menu.customApps.map((it) => it.name),
        };
      } else {
        await rollbackStashedOrAt();
        dismissFloatingMenus(doc);
        return {
          status: "not_found",
          wanted,
          availableApps: menu.apps.map((it) => it.name),
        };
      }
    }

    dispatchSafeClick(matched.el);
    // 等待官方菜单彻底卸载再摘除透明遮罩，避免收尾闪出一帧残影
    const closeDeadline = Date.now() + 180;
    while (Date.now() < closeDeadline) {
      if (!matched.el.isConnected || extractConnectorMenuCandidates(doc).all.length === 0) break;
      await new Promise((r) => setTimeout(r, 16));
    }
    if (lexical) {
      // 菜单卸载可能早于 Lexical 提交芯片，不能在临时的 @ 后面填凭证。
      const attached = await waitForStableEditor(editor, () => hasConnectorMentionInEditor(editor, matched.name));
      assertCurrentEditor();
      if (!attached) {
        await rollbackStashedOrAt();
        dismissFloatingMenus(doc);
        throw new Error(tr("overlay.errMentionNotAttached", { name: matched.name }));
      }
    } else {
      await new Promise((r) => setTimeout(r, 25));
      assertCurrentEditor();
    }
    if (suppressedOverlay && rootEl?.removeAttribute) {
      rootEl.removeAttribute("data-gb-activating-mention");
      suppressedOverlay = false;
    }
    // 旧版过滤失败可能只留下「连接器名@」。仅在该连接器已挂载后丢弃这一整条残留。
    if (lexical && matched.name === wanted && stashedDraft.trim() === wanted + "@") stashedDraft = "";
    let beforeRestoreError = null;
    if (typeof beforeRestore === "function") {
      try {
        await beforeRestore({ editor, stashedDraft, name: matched.name, autoDetected });
      } catch (err) {
        beforeRestoreError = err;
      }
    }
    assertCurrentEditor();
    if (stashedDraft) {
      let textToRestore = stashedDraft;
      const editorNow = getEditorPlainText(editor);
      if (extractTicketTokens(editorNow).length > 0) {
        textToRestore = stripTicketMarkersFromText(textToRestore).replace(/^(?:[ \t]*\n)+/, "").replace(/^[ \t]+/, "");
      }
      if (textToRestore.trim().length > 0) {
        restoreEditorDraftText(editor, doc, textToRestore, { afterChip: true });
      } else {
        moveCaretToEnd(editor, doc);
      }
      stashedDraft = "";
    } else {
      moveCaretToEnd(editor, doc);
    }
    if (beforeRestoreError) throw beforeRestoreError;

    return {
      status: "activated",
      name: matched.name,
      autoDetected,
    };
  } finally {
    if (suppressedOverlay && rootEl?.removeAttribute) {
      rootEl.removeAttribute("data-gb-activating-mention");
    }
  }
}

export {
  BUILTIN_GEMINI_APPS, normalizeConnectorName, isNonConnectorMenuText, parseMentionMenuItem,
  extractConnectorMenuCandidates, findComposerEditor, hasConnectorMentionInEditor,
  getEditorPlainText, isLexicalEditor, waitForStableEditor, insertLexicalBeforeInput,
  moveCaretToEnd, TICKET_MARKER, formatTicketMarker, ticketAddition, extractTicketTokens,
  fillChatTicketDraft, deactivateGeminiConnector, activateGeminiConnector,
};
