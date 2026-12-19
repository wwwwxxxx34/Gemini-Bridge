import assert from "node:assert/strict";
import fs from "node:fs";
import { browserFiles, desktopFiles, webResources } from "../runtime_assets.mjs";
import * as overlay from "../src/bridge_overlay.js";

const gemini = ["https://gemini.google.com/*"];
for (const target of ["chromium", "firefox"]) {
  const url = new URL("../manifest." + target + ".json", import.meta.url);
  const manifest = JSON.parse(fs.readFileSync(url, "utf8"));
  assert.deepEqual(manifest.host_permissions, gemini);
  const permissions = ["nativeMessaging", "notifications", "storage"];
  if (target === "chromium") permissions.push("sidePanel");
  assert.deepEqual(manifest.permissions.sort(), permissions.sort());
  assert.deepEqual(manifest.web_accessible_resources, [{ resources: webResources, matches: gemini }]);
  assert.deepEqual(manifest.content_scripts, [{
    matches: gemini, js: ["content_boot.js"], run_at: "document_idle", all_frames: false,
  }]);
}
for (const files of [browserFiles, desktopFiles]) {
  assert.equal(new Set(files).size, files.length);
  for (const asset of webResources) assert.ok(files.includes(asset), asset);
  for (const excluded of ["preview.html", "preview.js", "mock_fixtures.js"]) {
    assert.ok(!files.includes(excluded), excluded);
  }
}
assert.equal(typeof overlay.mountGeminiBridgeOverlay, "function");
assert.ok(!webResources.includes("background.js"));
assert.ok(!webResources.includes("api.js"));
