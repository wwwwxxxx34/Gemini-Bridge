import fs from "node:fs";

// Explicit allowlist: tests, mock fixtures and previews must stay out of packages.
// Run node extension/sync_assets.mjs after changing it.
const overlay = [
  "bridge_overlay.js", "turn_progress.js", "island_motion.js", "qyin_glass.js",
  "consent_detector.js", "i18n.js", "locales/en.js", "locales/zh-CN.js", "renderers.js",
  ...[
    "approvals", "bar", "connectors", "consent", "controls", "drawer", "files",
    "icons", "metadata", "page", "actions", "helpers", "progress", "shuttle",
    "updates", "web_cards", "workspace", "styles", "page_styles", "css_base",
    "css_approval", "css_drawer", "css_island", "css_extras",
  ].map(name => "overlay_" + name + ".js"),
];
const icons = ["icons/icon.svg", "icons/icon-48.png"];
const shared = [
  ...overlay, "api.js", "client.js", "index.html", "panel.js", "style.css",
  ...icons, "icons/icon-16.png", "icons/icon-32.png", "icons/icon-128.png",
];
export const webResources = [...overlay, ...icons];
export const browserFiles = [...shared, "background.js", "content_boot.js"];
export const desktopFiles = [...shared, "desktop_drawer.js", "icons/icon.ico", "icons/icon-256.png"];

// Validate local static ES imports in each distribution, including the narrower
// allowlist Chrome and Firefox enforce when loading the injected overlay.
for (const files of [webResources, browserFiles, desktopFiles]) {
  for (const file of files) {
    const url = new URL("./src/" + file, import.meta.url);
    if (!fs.existsSync(url)) throw new Error("Missing asset: " + file);
    if (!file.endsWith(".js")) continue;
    const source = fs.readFileSync(url, "utf8");
    for (const [,dep] of source.matchAll(/^import\s+(?:[^;]*?\sfrom\s+)?["']\.\/([^"']+)["']/gm)) {
      if (!files.includes(dep)) throw new Error(file + " imports unlisted asset " + dep);
    }
  }
}
