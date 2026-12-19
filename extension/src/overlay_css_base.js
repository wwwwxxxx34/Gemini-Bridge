import { orbitStops } from "./island_motion.js";

export function orbitGradient(high) {
  const stops = orbitStops(high).map(([degree, ...rgba]) => `rgba(${rgba.join(", ")}) ${degree}deg`);
  return `conic-gradient(from 0deg, ${stops.join(", ")})`;
}

export const BASE_CSS = `:host {
  all: initial;
  display: block;
  width: 100%;
  font: 13px/1.5 "StyreneB", "Inter", "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", system-ui, -apple-system, sans-serif;
  color: var(--ink);
  -webkit-font-smoothing: antialiased;
}

@keyframes gb-enter {
  from {
    opacity: 0;
    transform: translateY(5px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes gb-spin {
  to { transform: rotate(360deg); }
}

@keyframes gb-orbit {
  from { transform: translate(-50%, -50%) rotate(0deg); }
  to { transform: translate(-50%, -50%) rotate(360deg); }
}

.gb-root {
  --bg: #181715;
  --bg-deep: #141413;
  --bg-elev: #252320;
  --bg-hover: #35322d;
  --border: rgba(255, 255, 255, 0.075);
  --border-strong: rgba(255, 255, 255, 0.145);
  --inner-highlight: inset 0 1px 0 rgba(255, 255, 255, 0.065);
  --ink: #faf9f5;
  --ink-sec: #d6cfc5;
  --ink-muted: #aca69c;
  --accent: #cc785c;
  --accent-hover: #a9583e;
  --accent-soft: rgba(204, 120, 92, 0.14);
  --accent-ink: #f1b49e;
  --ok: #6fd8a0;
  --ok-soft: rgba(111, 216, 160, 0.14);
  --warn: #f5c96e;
  --warn-soft: rgba(245, 201, 110, 0.14);
  --auto: #e6b76c;
  --auto-ink: #f3d299;
  --auto-soft: rgba(230, 183, 108, 0.12);
  --auto-border: rgba(230, 183, 108, 0.30);
  --auto-glow: rgba(230, 183, 108, 0.24);
  --danger: #f48c84;
  --danger-soft: rgba(244, 140, 132, 0.13);
  --danger-soft-grad: linear-gradient(155deg, rgba(238, 96, 86, 0.19) 0%, rgba(217, 48, 37, 0.08) 100%);
  --danger-solid: linear-gradient(180deg, #e5493f 0%, #c92d23 100%);
  --code-accent: #f4cd78;
  --diff-add-bg: rgba(111, 216, 160, 0.11);
  --diff-add-ink: #82e3af;
  --diff-del-bg: rgba(244, 140, 132, 0.12);
  --diff-del-ink: #f89f97;
  --diff-hunk-bg: rgba(204, 120, 92, 0.1);
  --diff-hunk-ink: #f1b49e;
  --shadow: 0 18px 44px -12px rgba(0, 0, 0, 0.62), 0 2px 8px rgba(0, 0, 0, 0.28);
  --shadow-bar: 0 6px 20px -8px rgba(0, 0, 0, 0.45);
  --mono: "JetBrains Mono", "Roboto Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;

  color: var(--ink);
  width: 100%;
  box-sizing: border-box;
}

.gb-root[data-theme="light"] {
  --bg: #faf9f5;
  --bg-deep: #f5f0e8;
  --bg-elev: #efe9de;
  --bg-hover: #e8e0d2;
  --border: rgba(48, 38, 28, 0.085);
  --border-strong: rgba(48, 38, 28, 0.16);
  --inner-highlight: inset 0 1px 0 rgba(255, 255, 255, 0.9);
  --ink: #141413;
  --ink-sec: #3d3d3a;
  --ink-muted: #6c6a64;
  --accent: #cc785c;
  --accent-hover: #a9583e;
  --accent-soft: rgba(204, 120, 92, 0.1);
  --accent-ink: #91452f;
  --ok: #1d7a4a;
  --ok-soft: rgba(29, 122, 74, 0.11);
  --warn: #9f5900;
  --warn-soft: rgba(217, 130, 14, 0.13);
  --auto: #9c6a18;
  --auto-ink: #7d530e;
  --auto-soft: rgba(168, 114, 24, 0.10);
  --auto-border: rgba(168, 114, 24, 0.28);
  --auto-glow: rgba(168, 114, 24, 0.18);
  --danger: #c6352e;
  --danger-soft: rgba(198, 53, 46, 0.1);
  --danger-soft-grad: linear-gradient(155deg, rgba(217, 48, 37, 0.12) 0%, rgba(217, 48, 37, 0.04) 100%);
  --danger-solid: linear-gradient(180deg, #df3f35 0%, #c1281e 100%);
  --code-accent: #8f4f00;
  --diff-add-bg: rgba(29, 122, 74, 0.1);
  --diff-add-ink: #17603b;
  --diff-del-bg: rgba(198, 53, 46, 0.1);
  --diff-del-ink: #a5241e;
  --diff-hunk-bg: rgba(204, 120, 92, 0.08);
  --diff-hunk-ink: #a9583e;
  --shadow: 0 14px 36px -10px rgba(48, 38, 28, 0.15), 0 2px 8px rgba(48, 38, 28, 0.06);
  --shadow-bar: 0 4px 14px -6px rgba(48, 38, 28, 0.1);
}

*, *::before, *::after { box-sizing: border-box; }
button, select, input { font: inherit; color: inherit; }
button { cursor: pointer; }
button:disabled { cursor: not-allowed; opacity: 0.42; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

.gb-stack {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.gb-stack > * {
  pointer-events: auto;
}

`;
