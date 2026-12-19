#!/usr/bin/env node
// Each suite also runs directly: node extension/tests/workspace.mjs
await import("./tests/assets.mjs");
await import("./tests/basics.mjs");
await import("./tests/approvals.mjs");
await import("./tests/island.mjs");
await import("./tests/workspace.mjs");
await import("./tests/connectors.mjs");
await import("./tests/consent.mjs");
await import("./tests/notes.mjs");
await import("./tests/sessions.mjs");
await import("./tests/banner.mjs");
await import("./tests/updates.mjs");
await import("./tests/activation.mjs");
await import("./tests/locales.mjs");
await import("./tests/files.mjs");
await import("./tests/mentions.mjs");
await import("./tests/policy.mjs");
await import("./tests/binding.mjs");
await import("./tests/regressions.mjs");
await import("./tests/completion.mjs");
await import("./tests/lexical.mjs");
await import("./tests/progress.mjs");
await import("./tests/timeline.mjs");
await import("./test_notifications.mjs");
console.log("[test_frontend] ALL PASSED");
