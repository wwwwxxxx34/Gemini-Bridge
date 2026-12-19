const TRI_OPTIONS = [
  { value: "allow", labelKey: "overlay.tri.allow" },
  { value: "ask", labelKey: "overlay.tri.ask" },
  { value: "deny", labelKey: "overlay.tri.deny" },
];

const STATUS_META = {
  pending: { labelKey: "overlay.status.pending", tone: "cobalt" },
  approved: { labelKey: "overlay.status.approved", tone: "ok" },
  running: { labelKey: "overlay.status.running", tone: "cobalt" },
  succeeded: { labelKey: "overlay.status.succeeded", tone: "ok" },
  failed: { labelKey: "overlay.status.failed", tone: "danger" },
  denied: { labelKey: "overlay.status.denied", tone: "danger" },
  cancelled: { labelKey: "overlay.status.cancelled", tone: "neutral" },
  interrupted: { labelKey: "overlay.status.interrupted", tone: "neutral" },
  expired: { labelKey: "overlay.status.expired", tone: "neutral" },
  stale: { labelKey: "overlay.status.stale", tone: "neutral" },
};

const OWNER_NOTE_STATUS_META = {
  queued: { labelKey: "overlay.noteStatus.queued", tone: "cobalt" },
  unassigned: { labelKey: "overlay.noteStatus.unassigned", tone: "warn" },
  delivered: { labelKey: "overlay.noteStatus.delivered", tone: "ok" },
  cancelled: { labelKey: "overlay.noteStatus.cancelled", tone: "neutral" },
  expired: { labelKey: "overlay.noteStatus.expired", tone: "neutral" },
};

const PROGRESS_STAGE_META = {
  explore: { labelKey: "overlay.progressStage.explore", tone: "cobalt" },
  plan: { labelKey: "overlay.progressStage.plan", tone: "cobalt" },
  edit: { labelKey: "overlay.progressStage.edit", tone: "warn" },
  verify: { labelKey: "overlay.progressStage.verify", tone: "ok" },
  blocked: { labelKey: "overlay.progressStage.blocked", tone: "danger" },
};

const SESSION_MODE_OPTIONS = [
  { value: "inherit", labelKey: "overlay.sessionMode.inherit" },
  { value: "readonly", labelKey: "overlay.sessionMode.readonly" },
  { value: "ask", labelKey: "overlay.sessionMode.ask" },
  { value: "disabled", labelKey: "overlay.sessionMode.disabled" },
];

const SESSION_MODE_BADGE_KEYS = {
  readonly: "overlay.sessionBadge.readonly",
  ask: "overlay.sessionBadge.ask",
  disabled: "overlay.sessionBadge.disabled",
};

const POLICY_LINKS = [
  {
    labelKey: "overlay.policyLinkApps",
    href: "https://developers.google.com/connected-apps/connected-apps-policy",
  },
  {
    labelKey: "overlay.policyLinkGuidelines",
    href: "https://support.google.com/gemini/answer/18481641",
  },
];

export {
  TRI_OPTIONS, STATUS_META, OWNER_NOTE_STATUS_META, SESSION_MODE_OPTIONS,
  SESSION_MODE_BADGE_KEYS, POLICY_LINKS,
};
