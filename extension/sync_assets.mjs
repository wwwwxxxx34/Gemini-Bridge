// Standalone installers must keep working without Node and on older checkouts.
import fs from "node:fs";
import { browserFiles, desktopFiles, webResources } from "./runtime_assets.mjs";

function sync(path, transform) {
  const url = new URL(path, import.meta.url);
  const before = fs.readFileSync(url, "utf8");
  const after = transform(before.replaceAll("\r\n", "\n"));
  if (after === before.replaceAll("\r\n", "\n")) return;
  if (process.argv.includes("--check")) throw new Error(path + " is stale. Run node extension/sync_assets.mjs");
  fs.writeFileSync(url, before.includes("\r\n") ? after.replaceAll("\n", "\r\n") : after);
}

for (const target of ["chromium", "firefox"]) {
  sync("./manifest." + target + ".json", source => {
    const manifest = JSON.parse(source);
    const resources = manifest.web_accessible_resources[0].resources;
    const next = source.replace(/"resources": \[[^\]]*\]/, '"resources": [\n' +
      webResources.map(file => "        " + JSON.stringify(file)).join(",\n") + "\n      ]");
    manifest.web_accessible_resources[0].resources = webResources;
    if (!resources || JSON.stringify(JSON.parse(next)) !== JSON.stringify(manifest)) throw new Error(target);
    return next;
  });
}
for (const name of ["bootstrap.ps1", "install.ps1", "bootstrap.sh"]) {
  sync("../scripts/" + name, source => {
    const targets = name === "bootstrap.ps1" ? ["desktop","browser"] : [name.endsWith(".sh") ? "browser" : "desktop"];
    for (const target of targets) {
      const files = target === "desktop" ? desktopFiles : browserFiles;
      const start = "        # BEGIN generated " + target + " assets\n";
      const end = "        # END generated assets";
      const i = source.indexOf(start), j = source.indexOf(end, i);
      if (i < 0 || j < 0) throw new Error("Missing asset markers in " + name);
      const ps = name.endsWith(".ps1");
      const rows = files.map(file => "        " + (ps ? "'" + file.replaceAll("/", "\\") + "'" : file));
      source = source.slice(0,i) + start + rows.join(ps ? ",\n" : "\n") + "\n" + source.slice(j);
    }
    return source;
  });
}
