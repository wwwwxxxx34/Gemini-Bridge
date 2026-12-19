import assert from "node:assert/strict";
import { compareReleaseVersions, mountGeminiBridgeOverlay } from "../src/bridge_overlay.js";
import { MockElement, makeDoc } from "./dom.mjs";

// 13. 仓库版本更新检查与提醒（semver 比较 + 底栏小红点 + 设置抽屉横幅 + 暂不提醒 + 手动重查）
{
  assert.equal(compareReleaseVersions("0.1.3", "0.1.2"), 1);
  assert.equal(compareReleaseVersions("v0.1.2", "0.1.2"), 0);
  assert.equal(compareReleaseVersions("0.1.2-rc1", "0.1.2"), -1);
  assert.equal(compareReleaseVersions("0.2.0", "0.1.9"), 1);

  const updPill = new MockElement("div", { "data-gemini-bridge-composer": "1" });
  updPill._rect = { left: 320, top: 760, width: 760, height: 64, right: 1080, bottom: 824 };
  const updDoc = makeDoc(updPill);
  globalThis.document = updDoc;
  globalThis.window.location = { pathname: "/app/update-test" };
  globalThis.location = globalThis.window.location;

  let dismissedVer = "";
  let checkCalls = 0;
  let lastForce = false;
  const updDash = {
    service: { state: "ready", origin: "https://bridge.local" },
    enforcement: "active",
    registry: "ready",
    connections: [{ id: "conn-1", label: "Gemini Bridge" }],
    projects: [{ id: "demo", path: "/tmp/demo", isDefault: true, tasks: [] }],
    plugins: [],
    policies: [],
    pendingCount: 0,
    capabilities: {},
    activeCalls: [],
    lastToolCall: null,
    ownerNotes: [],
    chatSessions: [],
  };
  const updOverlay = mountGeminiBridgeOverlay({
    transport: {
      mode: "mock",
      extensionVersion: "0.1.2",
      getDashboard: async () => updDash,
      listApprovals: async () => ({ items: [] }),
      listActivity: async () => ({ items: [], nextCursor: null }),
      checkUpdate: async (force = false) => {
        checkCalls += 1;
        lastForce = Boolean(force);
        return {
          ok: true,
          currentVersion: "0.1.2",
          latestVersion: "0.1.3",
          latestTag: "v0.1.3",
          hasUpdate: true,
          repoUrl: "https://github.com/Sword-New-New/Gemini-Bridge",
          releaseUrl: "https://github.com/Sword-New-New/Gemini-Bridge/releases/tag/v0.1.3",
          summary: "新增中途插话与实时工具摘要",
        };
      },
      getDismissedUpdateVersion: async () => dismissedVer,
      setDismissedUpdateVersion: async (v) => {
        dismissedVer = v;
      },
    },
    shadowMode: "open",
  });

  await new Promise((r) => setTimeout(r, 40));
  assert.ok(checkCalls >= 1, "挂载后应自动触发仓库版本检查");
  const updBottom = updDoc.querySelector('[data-gemini-bridge-host="bottom"]')._shadow;
  const updTop = updDoc.querySelector('[data-gemini-bridge-host="top"]')._shadow;
  const settingsBtn = updBottom.querySelector('[data-action="open-settings"]');
  assert.equal(settingsBtn?.getAttribute("data-has-update"), "true", "有新版本时设置按钮应标记 data-has-update");
  assert.ok(settingsBtn?.querySelector(".gb-update-dot"), "有新版本时设置按钮应展示轻量更新圆点");

  updOverlay.openDrawer("settings");
  const banner = updTop.querySelector('[data-section="repo-update-banner"]');
  assert.ok(banner && banner.textContent.includes("v0.1.3"), "打开设置抽屉应在顶部展示新版本更新横幅");
  assert.ok(
    updTop.querySelector('[data-action="open-release"]')?.getAttribute("href")?.includes("/releases/tag/v0.1.3"),
    "更新按钮应指向 GitHub Release 页面"
  );
  const foot = updTop.querySelector('[data-section="repo-version-footer"]');
  assert.ok(foot && foot.textContent.includes("v0.1.2"), "设置抽屉底部应展示当前版本与手动检查入口");

  // 点击「暂不提醒」后隐藏横幅与底栏更新点
  updTop.querySelector('[data-action="dismiss-update"]').click();
  assert.equal(dismissedVer, "0.1.3", "暂不提醒应持久化忽略的版本号");
  assert.equal(updTop.querySelector('[data-section="repo-update-banner"]'), null, "忽略后横幅应消失");
  assert.equal(
    updBottom.querySelector('[data-action="open-settings"]')?.querySelector(".gb-update-dot"),
    null,
    "忽略后底栏更新圆点应隐藏"
  );

  // 点击「检查更新」应强制刷新并重新展示更新横幅
  updTop.querySelector('[data-action="check-repo-update"]').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(lastForce, true, "手动点击检查更新应传 force=true 绕过缓存");
  assert.ok(updTop.querySelector('[data-section="repo-update-banner"]'), "手动查到新版本应重新显示更新横幅");

  updOverlay.destroy();
}
