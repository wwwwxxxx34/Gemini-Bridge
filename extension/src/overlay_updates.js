import { t as tr } from "./i18n.js";
import { el } from "./renderers.js";
import { compareReleaseVersions } from "./overlay_helpers.js";

export function createUpdates({ transport, desktop, state, showToast, renderTop, live }) {
  const DEFAULT_REPO_URL = "https://github.com/Sword-New-New/Gemini-Bridge";
  const DEFAULT_RELEASES_URL = `${DEFAULT_REPO_URL}/releases/latest`;
  const DISMISSED_UPDATE_KEY = "gemini_bridge_dismissed_update_v1";

  function localExtensionVersion() {
    const fromTransport = String(transport.extensionVersion ?? "").trim();
    if (fromTransport) return fromTransport;
    try {
      const ext = globalThis.browser ?? globalThis.chrome;
      return String(ext?.runtime?.getManifest?.()?.version ?? "").trim();
    } catch {
      return "";
    }
  }

  function callCheckUpdate(force = false) {
    if (typeof transport.checkUpdate === "function") {
      return Promise.resolve(transport.checkUpdate(Boolean(force)));
    }
    if (transport.mode !== "extension") return Promise.resolve(null);
    const ext = globalThis.browser ?? globalThis.chrome;
    const payload = { channel: "gemini-bridge-v1", op: "update.check", force: Boolean(force) };
    if (globalThis.browser?.runtime?.sendMessage) {
      return ext.runtime.sendMessage(payload).then((reply) => (reply?.ok ? reply.data : null)).catch(() => null);
    }
    if (globalThis.chrome?.runtime?.sendMessage) {
      return new Promise((resolve) => {
        try {
          globalThis.chrome.runtime.sendMessage(payload, (reply) => {
            if (globalThis.chrome?.runtime?.lastError || !reply?.ok) return resolve(null);
            resolve(reply.data);
          });
        } catch {
          resolve(null);
        }
      });
    }
    return Promise.resolve(null);
  }

  function loadDismissedUpdateVersion() {
    if (typeof transport.getDismissedUpdateVersion === "function") {
      return Promise.resolve(transport.getDismissedUpdateVersion()).then((v) => String(v ?? "").trim()).catch(() => "");
    }
    const ext = globalThis.browser ?? globalThis.chrome;
    const area = ext?.storage?.local;
    if (area) {
      if (globalThis.browser?.storage?.local?.get) {
        return area.get(DISMISSED_UPDATE_KEY).then((r) => String(r?.[DISMISSED_UPDATE_KEY] ?? "").trim()).catch(() => "");
      }
      return new Promise((resolve) => {
        try {
          area.get([DISMISSED_UPDATE_KEY], (r) => resolve(String(r?.[DISMISSED_UPDATE_KEY] ?? "").trim()));
        } catch {
          resolve("");
        }
      });
    }
    try {
      return Promise.resolve(String(localStorage.getItem(DISMISSED_UPDATE_KEY) || "").trim());
    } catch {
      return Promise.resolve("");
    }
  }

  function saveDismissedUpdateVersion(ver) {
    const cleaned = String(ver ?? "").trim();
    state.dismissedUpdateVersion = cleaned;
    if (typeof transport.setDismissedUpdateVersion === "function") {
      Promise.resolve(transport.setDismissedUpdateVersion(cleaned)).catch(() => {});
      return;
    }
    const ext = globalThis.browser ?? globalThis.chrome;
    const area = ext?.storage?.local;
    if (area) {
      try {
        area.set({ [DISMISSED_UPDATE_KEY]: cleaned });
      } catch {}
      return;
    }
    try {
      localStorage.setItem(DISMISSED_UPDATE_KEY, cleaned);
    } catch {}
  }

  function hasPendingUpdateBanner() {
    const info = state.updateInfo;
    if (!info || !info.hasUpdate || !info.latestVersion) return false;
    return info.latestVersion !== state.dismissedUpdateVersion;
  }

  async function checkForRepoUpdate({ force = false, quiet = true } = {}) {
    if (state.updateChecking) return state.updateInfo;
    state.updateChecking = true;
    if (!quiet) renderTop();
    try {
      const info = await callCheckUpdate(force);
      if (live.destroyed) return null;
      if (info && typeof info === "object") {
        const curVer = String(info.currentVersion || localExtensionVersion() || "").trim();
        const latestVer = String(info.latestVersion || "").trim().replace(/^v/i, "");
        const hasUpdate =
          typeof info.hasUpdate === "boolean"
            ? info.hasUpdate
            : Boolean(curVer && latestVer && compareReleaseVersions(latestVer, curVer) > 0);
        state.updateInfo = {
          ...info,
          currentVersion: curVer,
          latestVersion: latestVer,
          latestTag: info.latestTag || (latestVer ? `v${latestVer}` : ""),
          hasUpdate,
          repoUrl: info.repoUrl || DEFAULT_REPO_URL,
          releaseUrl: info.releaseUrl || DEFAULT_RELEASES_URL,
        };
        if (!quiet) {
          if (info.ok === false) {
            showToast(info.error || tr("overlay.updateCheckFailed"), "error");
          } else if (hasUpdate) {
            if (state.dismissedUpdateVersion === latestVer) {
              saveDismissedUpdateVersion("");
            }
            showToast(tr("overlay.updateFound", { tag: state.updateInfo.latestTag }), "ok");
          } else {
            showToast(tr("overlay.updateLatest"), "ok");
          }
        }
      } else if (!quiet) {
        showToast(tr("overlay.updateUnsupported"), "info");
      }
      live.renderBottom();
      if (state.drawerTab === "settings") renderTop();
      return state.updateInfo;
    } finally {
      state.updateChecking = false;
      if (!live.destroyed && state.drawerTab === "settings") renderTop();
    }
  }

  function renderUpdateBannerNode() {
    if (!hasPendingUpdateBanner()) return null;
    const info = state.updateInfo;
    const latestLabel = info.latestTag || `v${info.latestVersion}`;
    const curLabel = info.currentVersion ? tr("overlay.updateCurrentVer", { ver: info.currentVersion }) : "";
    const dismissBtn = el("button", {
      type: "button",
      class: "gb-btn-ghost",
      "data-action": "dismiss-update",
      text: tr("overlay.updateDismiss"),
    });
    dismissBtn.addEventListener("click", () => {
      saveDismissedUpdateVersion(info.latestVersion);
      live.renderBottom();
      renderTop();
    });
    return el("div", { class: "gb-update-banner", "data-section": "repo-update-banner" }, [
      el("div", { class: "gb-update-banner-head" }, [
        el("h4", { class: "gb-update-banner-title", text: tr("overlay.updateFound", { tag: latestLabel }) }),
        curLabel ? el("span", { class: "gb-update-banner-ver", text: curLabel }) : null,
      ]),
      info.summary ? el("p", { class: "gb-update-banner-sub", text: info.summary }) : null,
      el("div", { class: "gb-update-banner-actions" }, [
        el("a", {
          class: "gb-update-link-btn",
          "data-action": "open-release",
          href: info.releaseUrl || DEFAULT_RELEASES_URL,
          target: "_blank",
          rel: "noopener noreferrer",
          text: tr("overlay.updateGoGithub"),
        }),
        dismissBtn,
      ]),
    ]);
  }

  function renderVersionFooterNode() {
    const info = state.updateInfo;
    const curVer = info?.currentVersion || localExtensionVersion();
    const verLabel = curVer ? `v${curVer}` : tr("overlay.verLocal");
    let statusText = "";
    if (state.updateChecking) {
      statusText = tr("overlay.verChecking");
    } else if (info?.hasUpdate && info.latestVersion) {
      statusText = tr("overlay.verNewAvailable", { tag: info.latestTag || `v${info.latestVersion}` });
    } else if (info?.ok === true) {
      statusText = tr("overlay.verUpToDate");
    } else if (info?.ok === false) {
      statusText = tr("overlay.verFailed");
    }

    const checkBtn = el("button", {
      type: "button",
      class: "gb-version-link",
      "data-action": "check-repo-update",
      disabled: state.updateChecking,
      text: state.updateChecking ? tr("overlay.verChecking") : tr("overlay.verCheckBtn"),
    });
    checkBtn.addEventListener("click", () => {
      checkForRepoUpdate({ force: true, quiet: false });
    });

    const repoLink = el("a", {
      class: "gb-version-link",
      href: info?.hasUpdate ? info.releaseUrl || DEFAULT_RELEASES_URL : info?.repoUrl || DEFAULT_REPO_URL,
      target: "_blank",
      rel: "noopener noreferrer",
      text: info?.hasUpdate ? tr("overlay.verDownloadBtn") : "GitHub",
    });

    return el("div", { class: "gb-version-foot", "data-section": "repo-version-footer" }, [
      el("span", {
        class: "gb-version-meta",
        text: statusText ? `Gemini Bridge ${verLabel} · ${statusText}` : `Gemini Bridge ${verLabel}`,
      }),
      el("span", { class: "gb-version-actions" }, [
        desktop ? el("a", {
          class: "gb-version-link", href: DEFAULT_RELEASES_URL, target: "_blank",
          rel: "noopener noreferrer", text: tr("overlay.verDownloadBtn"),
        }) : checkBtn,
        repoLink,
      ]),
    ]);
  }

  loadDismissedUpdateVersion().then((ver) => {
    if (live.destroyed || !ver) return;
    state.dismissedUpdateVersion = ver;
    live.renderBottom();
    if (state.drawerTab === "settings") renderTop();
  });

  return { hasPendingUpdateBanner, checkForRepoUpdate, renderUpdateBannerNode, renderVersionFooterNode };
}
