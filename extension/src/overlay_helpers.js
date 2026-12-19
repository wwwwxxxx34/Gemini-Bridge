function connectionNameForm(connection, tr, save, done, prompt = false) {
  const form = document.createElement("form");
  form.className = "gb-connection-form";
  const input = document.createElement("input");
  input.className = "gb-ws-input";
  input.setAttribute("aria-label", typeof connection.id === "number" ? tr("session.label", { number: connection.id }) : tr("connection.label"));
  input.placeholder = connection.label || tr("connection.label");
  input.autocomplete = "off";
  input.required = true;
  const submit = document.createElement("button");
  submit.className = "gb-btn-primary";
  submit.textContent = tr("connection.save");
  const skip = document.createElement("button");
  skip.type = "button";
  skip.textContent = tr("connection.skip");
  const error = document.createElement("small");
  error.setAttribute("role", "alert");
  async function commit(value) {
    if (submit.disabled) return;
    skip.disabled = submit.disabled = true;
    try {
      await save(connection.id, value);
      input.value = "";
      await done();
    } catch (err) {
      error.textContent = err.message;
    } finally {
      skip.disabled = submit.disabled = false;
    }
  }
  form.addEventListener("submit", event => {
    event.preventDefault();
    commit(input.value);
  });
  skip.addEventListener("click", () => commit(""));
  form.append(input);
  if (prompt) form.append(skip);
  form.append(submit, error);
  return form;
}

function compareReleaseVersions(a, b) {
  const parse = (raw) => {
    const cleaned = String(raw ?? "").trim().replace(/^v/i, "");
    const m = cleaned.match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?/);
    if (!m) return null;
    return {
      major: Number(m[1] || 0),
      minor: Number(m[2] || 0),
      patch: Number(m[3] || 0),
      pre: m[4] || "",
    };
  };
  const pa = parse(a);
  const pb = parse(b);
  if (!pa || !pb) return 0;
  for (const key of ["major", "minor", "patch"]) {
    if (pa[key] !== pb[key]) return pa[key] > pb[key] ? 1 : -1;
  }
  if (!pa.pre && !pb.pre) return 0;
  if (!pa.pre) return 1;
  if (!pb.pre) return -1;
  return pa.pre === pb.pre ? 0 : pa.pre > pb.pre ? 1 : -1;
}

function sanitizeCommandPrefixes(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (typeof item !== "string") continue;
    const cleaned = item.trim();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
  }
  return out;
}

function supportsCommandPolicy(dash, rawPolicy = null) {
  return Boolean(
    dash?.capabilities?.command ||
      (rawPolicy && typeof rawPolicy === "object" && Object.prototype.hasOwnProperty.call(rawPolicy, "command"))
  );
}

function defaultPolicy(connectionId, project, installedPlugins = [], withCommand = false) {
  const tasks = {};
  for (const t of project?.tasks ?? []) tasks[t] = "deny";
  const plugins = {};
  for (const pl of installedPlugins) {
    if (pl?.permissionKey) plugins[pl.permissionKey] = "deny";
  }
  const base = {
    connectionId,
    read: "deny",
    write: "deny",
    delete: "deny",
    push: "deny",
    power: "deny",
    tasks,
    plugins,
  };
  if (withCommand) {
    base.command = "deny";
    base.commandAllowPrefixes = [];
  }
  return base;
}

function normalizePolicy(raw, connectionId, project, installedPlugins = [], withCommand = false) {
  const includeCommand = withCommand || Boolean(raw && Object.prototype.hasOwnProperty.call(raw, "command"));
  const base = defaultPolicy(connectionId, project, installedPlugins, includeCommand);
  if (!raw) return base;
  const pick = (v) => (v === "allow" || v === "ask" || v === "deny" ? v : "deny");
  const allowed = new Set(project?.tasks ?? []);
  const tasks = { ...base.tasks };
  if (raw.tasks && typeof raw.tasks === "object") {
    for (const [k, v] of Object.entries(raw.tasks)) {
      if (allowed.has(k)) tasks[k] = pick(v);
    }
  }
  const allowedPlugins = new Set(installedPlugins.map((pl) => pl?.permissionKey).filter(Boolean));
  const plugins = { ...base.plugins };
  if (raw.plugins && typeof raw.plugins === "object") {
    for (const [k, v] of Object.entries(raw.plugins)) {
      if (allowedPlugins.has(k)) plugins[k] = pick(v);
    }
  }
  const normalized = {
    connectionId: raw.connectionId || connectionId,
    read: pick(raw.read),
    write: pick(raw.write),
    delete: pick(raw.delete),
    push: pick(raw.push),
    power: pick(raw.power),
    tasks,
    plugins,
  };
  if (includeCommand) {
    normalized.command = pick(raw.command);
    normalized.commandAllowPrefixes = sanitizeCommandPrefixes(raw.commandAllowPrefixes);
  }
  return normalized;
}


function summarizeDiff(diffText) {
  const lines = diffText.split("\n");
  let add = 0;
  let del = 0;
  for (const l of lines) {
    if (l.startsWith("+") && !l.startsWith("+++")) add += 1;
    else if (l.startsWith("-") && !l.startsWith("---")) del += 1;
  }
  return { total: lines.length, add, del };
}

export {
  connectionNameForm, compareReleaseVersions, sanitizeCommandPrefixes, supportsCommandPolicy,
  normalizePolicy, summarizeDiff,
};
