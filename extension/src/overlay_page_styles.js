export const PAGE_CSS =
  '[data-gb-hijacked="1"]{display:none !important;}' +
  '[data-gb-file-cards-hidden="1"]{display:none !important;}' +
  '[data-gb-native-steps-hidden="1"]{display:none !important;}' +
  '[data-gb-hijacked="clicking"]{position:fixed !important;left:-9999px !important;top:-9999px !important;opacity:0 !important;pointer-events:none !important;}' +
  '[data-gb-chat-scroller="1"]::after{content:"";display:block;width:100%;height:var(--gb-chat-clearance,0px);flex:0 0 auto;pointer-events:none;}' +
  '[data-gb-activating-mention="1"] .cdk-overlay-container,[data-gb-activating-mention="1"] .cdk-overlay-pane,[data-gb-activating-mention="1"] [role="menu"],[data-gb-activating-mention="1"] [role="listbox"]{opacity:0 !important;pointer-events:none !important;transition:none !important;animation:none !important;}' +
  '.gb-path-reveal-btn{display:inline-flex;align-items:center;justify-content:center;vertical-align:middle;width:19px;height:19px;margin:0 2px 0 4px;padding:0;border-radius:5px;border:1px solid color-mix(in srgb,currentColor 18%,transparent);background:color-mix(in srgb,currentColor 7%,transparent);color:inherit;opacity:.68;cursor:pointer;line-height:1;transition:opacity .15s ease,background-color .15s ease,border-color .15s ease,color .15s ease,transform .12s ease;}' +
  '.gb-path-reveal-btn:hover{opacity:1;color:#3367e8;border-color:rgba(51, 103, 232,.48);background:rgba(51, 103, 232,.14);}' +
  '.gb-path-reveal-btn:active{transform:scale(.94);}' +
  '.gb-path-reveal-btn[data-state="busy"]{opacity:.48;cursor:wait;}' +
  '.gb-path-reveal-btn[data-state="ok"]{opacity:1;color:#1ea362;border-color:rgba(30,163,98,.48);background:rgba(30,163,98,.14);}' +
  '.gb-path-reveal-btn[data-state="error"]{opacity:1;color:#d93829;border-color:rgba(217,56,41,.48);background:rgba(217,56,41,.14);}' +
  '.gb-path-reveal-toast{position:fixed;z-index:2147483645;max-width:340px;padding:6px 10px;border-radius:8px;font-size:12px;line-height:1.4;font-family:system-ui,-apple-system,sans-serif;color:#fff;background:rgba(19, 23, 34,.92);border:1px solid rgba(255,255,255,.14);box-shadow:0 8px 24px rgba(0,0,0,.28);pointer-events:none;}' +
  '.gb-path-reveal-toast[data-tone="error"]{background:rgba(166,34,26,.95);border-color:rgba(255,180,170,.3);}' +
  '.gb-file-cards{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;margin:8px 0 2px;padding:0;font-family:"Google Sans","Inter","Noto Sans CJK SC",system-ui,-apple-system,sans-serif;}' +
  '.gb-file-card-btn{display:inline-flex;align-items:center;gap:5px;max-width:100%;padding:2px 7px 2px 5px;border-radius:6px;border:none;background:transparent;color:#1e4ec4;font:500 13.5px/1.45 "Google Sans","Inter","Noto Sans CJK SC",system-ui,-apple-system,sans-serif;cursor:pointer;transition:background-color .14s ease,color .14s ease,opacity .14s ease;}' +
  ':root[data-gb-theme="dark"] .gb-file-card-btn,body.dark-theme .gb-file-card-btn{color:#a8c7fa;}' +
  '.gb-file-card-btn:hover{background:rgba(51, 103, 232,.10);}' +
  ':root[data-gb-theme="dark"] .gb-file-card-btn:hover,body.dark-theme .gb-file-card-btn:hover{background:rgba(138, 180, 248,.13);}' +
  '.gb-file-card-btn:hover .gb-file-card-label{text-decoration:underline;text-underline-offset:2px;}' +
  '.gb-file-card-btn[data-state="busy"]{opacity:.55;cursor:wait;}' +
  '.gb-file-card-btn[data-state="ok"]{color:#1ea362 !important;}' +
  '.gb-file-card-btn[data-state="error"]{color:#d93829 !important;}' +
  '.gb-file-card-icon{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;flex:0 0 auto;}' +
  '.gb-file-card-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:300px;}' +
  '.gb-inline-progress{box-sizing:border-box;width:100%;max-width:100%;margin:0 0 14px;--gb-plan-accent:#3367e8;color:#3c4043;font-family:"Google Sans","Inter","Noto Sans CJK SC",system-ui,-apple-system,sans-serif;font-size:13px;line-height:1.5;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress,body.dark-theme .gb-inline-progress{--gb-plan-accent:#8ab4f8;color:#e3e3e3;}' +
  '.gb-inline-progress-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-height:28px;}' +
  '.gb-inline-progress-conv-btn{display:inline-flex;align-items:center;gap:5px;padding:3px 4px 3px 0;border:none;border-radius:8px;background:transparent;color:inherit;opacity:.62;cursor:pointer;font:400 13px/1.4 inherit;transition:opacity .15s ease;}' +
  '.gb-inline-progress-conv-btn:hover{opacity:.92;}' +
  '.gb-inline-progress[data-conv-open="true"] .gb-inline-progress-conv-btn{opacity:.82;}' +
  '.gb-inline-progress-chevron{display:inline-block;font-size:13px;line-height:1;transition:transform .22s cubic-bezier(.22,1,.36,1);}' +
  '.gb-inline-progress[data-conv-expanded="true"] .gb-inline-progress-chevron{transform:rotate(90deg);}' +
  '.gb-inline-progress-steps-btn{display:inline-flex;align-items:center;gap:6px;padding:3px 10px 3px 8px;border-radius:10px;border:1px solid rgba(15, 23, 42,.14);background:transparent;color:inherit;opacity:.78;cursor:pointer;font:450 12.5px/1.35 inherit;transition:background-color .16s ease,border-color .16s ease,opacity .16s ease;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-steps-btn,body.dark-theme .gb-inline-progress-steps-btn{border-color:rgba(255,255,255,.14);}' +
  '.gb-inline-progress-steps-btn:hover{opacity:1;background:rgba(15, 23, 42,.05);}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-steps-btn:hover,body.dark-theme .gb-inline-progress-steps-btn:hover{background:rgba(255,255,255,.06);}' +
  '.gb-inline-progress[data-steps-open="true"] .gb-inline-progress-steps-btn{opacity:1;background:rgba(15, 23, 42,.07);border-color:rgba(15, 23, 42,.22);}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress[data-steps-open="true"] .gb-inline-progress-steps-btn,body.dark-theme .gb-inline-progress[data-steps-open="true"] .gb-inline-progress-steps-btn{background:rgba(255,255,255,.09);border-color:rgba(255,255,255,.22);}' +
  '.gb-inline-progress-ring{width:9px;height:9px;border-radius:999px;border:2px solid #3367e8;box-sizing:border-box;flex:0 0 auto;transition:border-color .2s ease;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-ring,body.dark-theme .gb-inline-progress-ring{border-color:#8ab4f8;}' +
  '.gb-inline-progress[data-all-done="true"] .gb-inline-progress-ring{border-color:#34a853;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress[data-all-done="true"] .gb-inline-progress-ring,body.dark-theme .gb-inline-progress[data-all-done="true"] .gb-inline-progress-ring{border-color:#4ade80;}' +
  '.gb-inline-progress[data-attention="true"] .gb-inline-progress-ring,.gb-inline-progress[data-stage="blocked"] .gb-inline-progress-ring{border-color:#f59e0b;}' +
  '.gb-inline-progress-attn{display:inline-flex;align-items:center;padding:1px 7px;border-radius:999px;font-size:11.5px;font-weight:500;background:rgba(217,119,6,.15);color:#b45309;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-attn,body.dark-theme .gb-inline-progress-attn{background:rgba(245,158,11,.18);color:#fbbf24;}' +
  '.gb-inline-progress-native-btn{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border-radius:7px;border:none;background:transparent;color:inherit;opacity:.52;cursor:pointer;transition:opacity .15s ease,background-color .15s ease,color .15s ease;}' +
  '.gb-inline-progress-native-btn:hover{opacity:.92;background:rgba(15, 23, 42,.06);}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-native-btn:hover,body.dark-theme .gb-inline-progress-native-btn:hover{background:rgba(255,255,255,.08);}' +
  '.gb-inline-progress-native-btn[aria-pressed="true"]{opacity:1;color:#1e4ec4;background:rgba(51, 103, 232,.12);}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-native-btn[aria-pressed="true"],body.dark-theme .gb-inline-progress-native-btn[aria-pressed="true"]{color:#a8c7fa;background:rgba(138, 180, 248,.16);}' +
  '.gb-inline-progress-steps-card .gb-inline-progress-native-btn{position:absolute;top:8px;right:8px;}' +
  '.gb-inline-progress-section{display:grid;grid-template-rows:0fr;opacity:0;pointer-events:none;transition:grid-template-rows .24s cubic-bezier(.22,1,.36,1),opacity .18s ease,margin-top .24s cubic-bezier(.22,1,.36,1);}' +
  '.gb-inline-progress-section-inner{overflow:hidden;min-height:0;}' +
  '.gb-inline-progress[data-steps-open="true"] .gb-inline-progress-steps-sec{grid-template-rows:1fr;opacity:1;pointer-events:auto;margin-top:8px;}' +
  '.gb-inline-progress[data-conv-open="true"] .gb-inline-progress-conv-sec{grid-template-rows:1fr;opacity:1;pointer-events:auto;margin-top:10px;}' +
  '.gb-inline-progress-steps-card{position:relative;overflow:hidden;padding:11px 14px;border-radius:14px;border:1px solid rgba(15, 23, 42,.11);background:rgba(15, 23, 42,.022);box-shadow:inset 0 1px 0 rgba(255,255,255,.65);}' +
  '.gb-inline-progress-steps-card::after{content:"";position:absolute;left:12%;right:12%;bottom:0;height:1px;pointer-events:none;background:linear-gradient(90deg,transparent 0%,rgba(51, 103, 232,.32) 50%,transparent 100%);opacity:.45;transition:opacity .25s ease;}' +
  '.gb-inline-progress-steps-card[data-has-native-btn="1"]{padding-right:38px;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-steps-card,body.dark-theme .gb-inline-progress-steps-card{border-color:rgba(255,255,255,.11);background:linear-gradient(180deg,rgba(255,255,255,.036) 0%,rgba(255,255,255,.018) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.07);}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress[data-live="true"] .gb-inline-progress-steps-card::after,body.dark-theme .gb-inline-progress[data-live="true"] .gb-inline-progress-steps-card::after{background:linear-gradient(90deg,transparent 0%,rgba(138, 180, 248,.55) 50%,transparent 100%);opacity:.85;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress[data-all-done="true"] .gb-inline-progress-steps-card::after,body.dark-theme .gb-inline-progress[data-all-done="true"] .gb-inline-progress-steps-card::after{background:linear-gradient(90deg,transparent 0%,rgba(74,222,128,.45) 50%,transparent 100%);opacity:.7;}' +
  '.gb-inline-progress-plan{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px;}' +
  '.gb-inline-progress-plan-item{display:flex;align-items:flex-start;gap:9px;font-size:13.5px;line-height:1.45;color:inherit;opacity:.86;}' +
  '.gb-inline-progress-plan-item[data-status="done"]{opacity:.62;}' +
  '.gb-inline-progress-plan-item[data-status="in_progress"]{opacity:1;font-weight:500;}' +
  '.gb-inline-progress-plan-item[data-status="blocked"]{color:#f28b82;opacity:1;}' +
  '.gb-inline-progress-plan-ico{position:relative;width:16px;height:16px;margin-top:2px;flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;}' +
  '.gb-inline-progress-conv-list{display:flex;flex-direction:column;gap:10px;padding:2px 0 4px;}' +
  '.gb-inline-progress-msg{margin:0;font-size:14px;line-height:1.68;color:inherit;opacity:.9;word-break:break-word;}' +
  '.gb-inline-progress-msg code{padding:1px 5px;border-radius:5px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.9em;background:rgba(15, 23, 42,.07);color:inherit;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-msg code,body.dark-theme .gb-inline-progress-msg code{background:rgba(255,255,255,.09);color:#a8c7fa;}' +
  '.gb-inline-progress-tool{border-radius:10px;border:1px solid rgba(15, 23, 42,.1);background:rgba(15, 23, 42,.018);transition:border-color .16s ease,background-color .16s ease;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-tool,body.dark-theme .gb-inline-progress-tool{border-color:rgba(255,255,255,.11);background:rgba(255,255,255,.022);}' +
  '.gb-inline-progress-tool-head{width:100%;display:flex;align-items:center;gap:8px;padding:6px 10px;border:none;border-radius:10px;background:transparent;color:inherit;cursor:pointer;text-align:left;font:400 12.5px/1.4 inherit;transition:background-color .14s ease;}' +
  '.gb-inline-progress-tool-head:hover{background:rgba(15, 23, 42,.04);}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-tool-head:hover,body.dark-theme .gb-inline-progress-tool-head:hover{background:rgba(255,255,255,.045);}' +
  '.gb-inline-progress-tool-dot{width:7px;height:7px;border-radius:999px;flex:0 0 auto;background:#34a853;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-tool-dot,body.dark-theme .gb-inline-progress-tool-dot{background:#4ade80;}' +
  '.gb-inline-progress-tool[data-status="running"] .gb-inline-progress-tool-dot{background:#3367e8;box-shadow:0 0 0 3px rgba(51, 103, 232,.22);}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-tool[data-status="running"] .gb-inline-progress-tool-dot,body.dark-theme .gb-inline-progress-tool[data-status="running"] .gb-inline-progress-tool-dot{background:#8ab4f8;box-shadow:0 0 0 3px rgba(138, 180, 248,.22);}' +
  '.gb-inline-progress-tool[data-status="failed"] .gb-inline-progress-tool-dot,.gb-inline-progress-tool[data-status="denied"] .gb-inline-progress-tool-dot{background:#ea4335;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-tool[data-status="failed"] .gb-inline-progress-tool-dot,body.dark-theme .gb-inline-progress-tool[data-status="failed"] .gb-inline-progress-tool-dot,:root[data-gb-theme="dark"] .gb-inline-progress-tool[data-status="denied"] .gb-inline-progress-tool-dot,body.dark-theme .gb-inline-progress-tool[data-status="denied"] .gb-inline-progress-tool-dot{background:#f87171;}' +
  '.gb-inline-progress-tool[data-status="cancelled"] .gb-inline-progress-tool-dot,.gb-inline-progress-tool[data-status="interrupted"] .gb-inline-progress-tool-dot{background:currentColor;opacity:.4;}' +
  '.gb-inline-progress-tool-title{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:.86;}' +
  '.gb-inline-progress-tool[data-status="running"] .gb-inline-progress-tool-title{opacity:1;font-weight:500;}' +
  '.gb-inline-progress-tool-meta{flex:0 0 auto;font-size:11.5px;opacity:.55;white-space:nowrap;}' +
  '.gb-inline-progress-tool-chev{flex:0 0 auto;font-size:12px;line-height:1;opacity:.55;transition:transform .2s cubic-bezier(.22,1,.36,1);}' +
  '.gb-inline-progress-tool[data-open="true"] .gb-inline-progress-tool-chev{transform:rotate(90deg);}' +
  '.gb-inline-progress-tool-body{display:grid;grid-template-rows:0fr;opacity:0;pointer-events:none;transition:grid-template-rows .22s cubic-bezier(.22,1,.36,1),opacity .16s ease;}' +
  '.gb-inline-progress-tool[data-open="true"] .gb-inline-progress-tool-body{grid-template-rows:1fr;opacity:1;pointer-events:auto;}' +
  '.gb-inline-progress-tool-body-inner{overflow:hidden;min-height:0;}' +
  '.gb-inline-progress-tool-detail{padding:0 10px 8px 25px;font-size:12px;line-height:1.5;opacity:.75;word-break:break-word;display:flex;flex-direction:column;gap:4px;}' +
  '.gb-inline-progress-tool-detail-meta{font-size:11.5px;opacity:.72;}' +
  '.gb-inline-progress-tool-sublist{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px;}' +
  '.gb-inline-progress-tool-subitem{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-size:12px;line-height:1.45;}' +
  '@keyframes gbProgPulse{0%{box-shadow:0 0 0 0 rgba(51, 103, 232,.46);}70%{box-shadow:0 0 0 6px rgba(51, 103, 232,0);}100%{box-shadow:0 0 0 0 rgba(51, 103, 232,0);}}' +
  '@keyframes gbProgPulseDark{0%{box-shadow:0 0 0 0 rgba(138, 180, 248,.5);}70%{box-shadow:0 0 0 6px rgba(138, 180, 248,0);}100%{box-shadow:0 0 0 0 rgba(138, 180, 248,0);}}' +
  '@keyframes gbProgSlideIn{0%{opacity:0;transform:translateY(8px);}100%{opacity:1;transform:translateY(0);}}' +
  '@keyframes gbProgDotBreathe{0%,100%{transform:scale(.76);opacity:.62;}50%{transform:scale(1.18);opacity:1;}}' +
  '@keyframes gbProgRingBreathe{0%,100%{transform:scale(.94);opacity:.48;}50%{transform:scale(1.04);opacity:1;}}' +
  '@keyframes gbProgMorphShrink{0%{transform:scale(1);opacity:1;}100%{transform:scale(.12);opacity:0;}}' +
  '@keyframes gbProgMorphExpand{0%{transform:scale(.15);opacity:0;}68%{transform:scale(1.08);opacity:1;}100%{transform:scale(1);opacity:1;}}' +
  '@keyframes gbProgCheckDraw{0%{stroke-dashoffset:14;}100%{stroke-dashoffset:0;}}' +
  '@keyframes gbProgHorizonPulse{0%{opacity:.55;transform:scaleX(.92);}32%{opacity:1;transform:scaleX(1);}100%{opacity:.68;transform:scaleX(1);}}' +
  '.gb-inline-progress[data-live="true"] .gb-inline-progress-ring{animation:gbProgPulse 1.8s ease-out infinite;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress[data-live="true"] .gb-inline-progress-ring,body.dark-theme .gb-inline-progress[data-live="true"] .gb-inline-progress-ring{animation:gbProgPulseDark 1.8s ease-out infinite;}' +
  '.gb-inline-progress-plan-item[data-status="in_progress"]{padding:4px 8px;margin:-4px -8px;border-radius:8px;background:rgba(51, 103, 232,.07);transition:background-color .2s ease;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-plan-item[data-status="in_progress"],body.dark-theme .gb-inline-progress-plan-item[data-status="in_progress"]{background:rgba(138, 180, 248,.11);}' +
  '.gb-inline-progress-plan-item[data-status="in_progress"] .gb-plan-dot{transform-box:fill-box;transform-origin:center;animation:gbProgDotBreathe 1.9s ease-in-out infinite;}' +
  '.gb-inline-progress-plan-item[data-status="in_progress"] .gb-plan-ring{transform-box:fill-box;transform-origin:center;animation:gbProgRingBreathe 1.9s ease-in-out infinite;}' +
  '.gb-inline-progress-plan-item[data-status="in_progress"] .gb-inline-progress-plan-ico svg{filter:drop-shadow(0 0 4px rgba(66, 133, 244,.42));}' +
  '.gb-inline-progress-plan-ico[data-morph-done="1"] .gb-plan-morph-out{position:absolute;inset:0;margin:auto;transform-origin:center;animation:gbProgMorphShrink .2s cubic-bezier(.4,0,.85,.35) forwards;}' +
  '.gb-inline-progress-plan-ico[data-morph-done="1"] .gb-plan-morph-in{transform-origin:center;animation:gbProgMorphExpand .34s cubic-bezier(.18,.89,.32,1.18) .16s both;}' +
  '.gb-inline-progress-plan-ico[data-morph-done="1"] .gb-plan-check{stroke-dasharray:14;stroke-dashoffset:14;animation:gbProgCheckDraw .26s cubic-bezier(.22,1,.36,1) .24s forwards;}' +
  '.gb-inline-progress-tool[data-status="running"]{border-color:rgba(51, 103, 232,.34);background:rgba(51, 103, 232,.045);}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-tool[data-status="running"],body.dark-theme .gb-inline-progress-tool[data-status="running"]{border-color:rgba(138, 180, 248,.36);background:rgba(138, 180, 248,.065);}' +
  '.gb-inline-progress-tool[data-status="running"] .gb-inline-progress-tool-dot{animation:gbProgPulse 1.6s ease-out infinite;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-tool[data-status="running"] .gb-inline-progress-tool-dot,body.dark-theme .gb-inline-progress-tool[data-status="running"] .gb-inline-progress-tool-dot{animation:gbProgPulseDark 1.6s ease-out infinite;}' +
  '.gb-inline-progress-conv-viewport{position:relative;}' +
  '.gb-inline-progress[data-ticker="true"] .gb-inline-progress-conv-viewport{max-height:216px;overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;}' +
  '.gb-inline-progress[data-ticker="true"][data-ticker-overflow="true"] .gb-inline-progress-conv-viewport{-webkit-mask-image:linear-gradient(to bottom,transparent 0%,#000 28px,#000 calc(100% - 10px),rgba(0,0,0,.72) 100%);mask-image:linear-gradient(to bottom,transparent 0%,#000 28px,#000 calc(100% - 10px),rgba(0,0,0,.72) 100%);padding-top:8px;padding-bottom:6px;}' +
  '.gb-inline-progress-horizon{position:relative;height:1px;margin-top:2px;pointer-events:none;background:linear-gradient(90deg,transparent 0%,rgba(15, 23, 42,.12) 22%,rgba(15, 23, 42,.22) 50%,rgba(15, 23, 42,.12) 78%,transparent 100%);opacity:.42;transform-origin:center;transition:opacity .28s ease;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-horizon,body.dark-theme .gb-inline-progress-horizon{background:linear-gradient(90deg,transparent 0%,rgba(255,255,255,.11) 20%,rgba(255,255,255,.24) 50%,rgba(255,255,255,.11) 80%,transparent 100%);}' +
  '.gb-inline-progress-horizon::before{content:"";position:absolute;left:8%;right:8%;bottom:0;height:16px;pointer-events:none;background:radial-gradient(ellipse 68% 100% at 50% 100%,rgba(51, 103, 232,.14),transparent 74%);opacity:0;transition:opacity .28s ease;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-horizon::before,body.dark-theme .gb-inline-progress-horizon::before{background:radial-gradient(ellipse 68% 100% at 50% 100%,rgba(138, 180, 248,.2),transparent 74%);}' +
  '.gb-inline-progress[data-live="true"] .gb-inline-progress-horizon{background:linear-gradient(90deg,transparent 0%,rgba(51, 103, 232,.22) 22%,rgba(51, 103, 232,.52) 50%,rgba(51, 103, 232,.22) 78%,transparent 100%);opacity:.75;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress[data-live="true"] .gb-inline-progress-horizon,body.dark-theme .gb-inline-progress[data-live="true"] .gb-inline-progress-horizon{background:linear-gradient(90deg,transparent 0%,rgba(138, 180, 248,.24) 20%,rgba(138, 180, 248,.62) 50%,rgba(138, 180, 248,.24) 80%,transparent 100%);}' +
  '.gb-inline-progress[data-live="true"] .gb-inline-progress-horizon::before{opacity:.85;}' +
  '.gb-inline-progress[data-all-done="true"][data-live="false"] .gb-inline-progress-horizon{background:linear-gradient(90deg,transparent 0%,rgba(52,168,83,.16) 22%,rgba(52,168,83,.38) 50%,rgba(52,168,83,.16) 78%,transparent 100%);opacity:.55;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress[data-all-done="true"][data-live="false"] .gb-inline-progress-horizon,body.dark-theme .gb-inline-progress[data-all-done="true"][data-live="false"] .gb-inline-progress-horizon{background:linear-gradient(90deg,transparent 0%,rgba(74,222,128,.18) 20%,rgba(74,222,128,.44) 50%,rgba(74,222,128,.18) 80%,transparent 100%);}' +
  '.gb-inline-progress[data-all-done="true"][data-live="false"] .gb-inline-progress-horizon::before{background:radial-gradient(ellipse 68% 100% at 50% 100%,rgba(74,222,128,.12),transparent 74%);opacity:.5;}' +
  '.gb-inline-progress-horizon[data-pulse="1"]{animation:gbProgHorizonPulse .42s cubic-bezier(.22,1,.36,1) both;}' +
  '.gb-inline-progress[data-ticker="true"] .gb-inline-progress-item[data-history="true"]{opacity:.68;transition:opacity .2s ease;}' +
  '.gb-inline-progress[data-ticker="true"] .gb-inline-progress-item[data-history="true"]:hover{opacity:1;}' +
  '.gb-inline-progress-item[data-enter="1"]{animation:gbProgSlideIn .24s cubic-bezier(.22,1,.36,1) both;}' +
  '.gb-inline-progress-note{display:flex;align-items:flex-start;gap:8px;padding:6px 10px;border-radius:10px;border:1px solid rgba(51, 103, 232,.22);border-left:3px solid #3367e8;background:rgba(51, 103, 232,.055);font-size:12.5px;line-height:1.45;transition:border-color .2s ease,background-color .2s ease;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-note,body.dark-theme .gb-inline-progress-note{border-color:rgba(138, 180, 248,.24);border-left-color:#8ab4f8;background:rgba(138, 180, 248,.08);}' +
  '.gb-inline-progress-note[data-status="delivered"]{border-color:rgba(52,168,83,.22);border-left-color:#34a853;background:rgba(52,168,83,.05);}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-note[data-status="delivered"],body.dark-theme .gb-inline-progress-note[data-status="delivered"]{border-color:rgba(74,222,128,.24);border-left-color:#4ade80;background:rgba(74,222,128,.07);}' +
  '.gb-inline-progress-note-badge{flex:0 0 auto;padding:1px 6px;border-radius:6px;font-size:11px;font-weight:500;background:rgba(51, 103, 232,.14);color:#1e4ec4;white-space:nowrap;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-note-badge,body.dark-theme .gb-inline-progress-note-badge{background:rgba(138, 180, 248,.18);color:#a8c7fa;}' +
  '.gb-inline-progress-note[data-status="delivered"] .gb-inline-progress-note-badge{background:rgba(52,168,83,.14);color:#188038;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-note[data-status="delivered"] .gb-inline-progress-note-badge,body.dark-theme .gb-inline-progress-note[data-status="delivered"] .gb-inline-progress-note-badge{background:rgba(74,222,128,.16);color:#86efac;}' +
  '.gb-inline-progress-note-text{flex:1 1 auto;min-width:0;word-break:break-word;opacity:.92;}' +
  '.gb-inline-progress-note-status{flex:0 0 auto;display:inline-flex;align-items:center;gap:4px;font-size:11px;opacity:.7;white-space:nowrap;}' +
  '.gb-inline-progress-note-dot{width:6px;height:6px;border-radius:999px;background:#3367e8;flex:0 0 auto;animation:gbProgPulse 1.6s ease-out infinite;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-note-dot,body.dark-theme .gb-inline-progress-note-dot{background:#8ab4f8;animation:gbProgPulseDark 1.6s ease-out infinite;}' +
  '.gb-inline-progress-note[data-status="delivered"] .gb-inline-progress-note-dot{background:#34a853;animation:none;}' +
  ':root[data-gb-theme="dark"] .gb-inline-progress-note[data-status="delivered"] .gb-inline-progress-note-dot,body.dark-theme .gb-inline-progress-note[data-status="delivered"] .gb-inline-progress-note-dot{background:#4ade80;}' +
  '@media (prefers-reduced-motion:reduce){.gb-inline-progress[data-live="true"] .gb-inline-progress-ring,.gb-inline-progress-plan-item[data-status="in_progress"] .gb-plan-dot,.gb-inline-progress-plan-item[data-status="in_progress"] .gb-plan-ring,.gb-inline-progress-plan-ico[data-morph-done="1"] .gb-plan-morph-in,.gb-inline-progress-plan-ico[data-morph-done="1"] .gb-plan-check,.gb-inline-progress-tool[data-status="running"] .gb-inline-progress-tool-dot,.gb-inline-progress-note-dot,.gb-inline-progress-item[data-enter="1"],.gb-inline-progress-horizon[data-pulse="1"]{animation:none !important;}.gb-inline-progress-plan-ico[data-morph-done="1"] .gb-plan-morph-out{display:none !important;}.gb-inline-progress-plan-ico[data-morph-done="1"] .gb-plan-check{stroke-dashoffset:0 !important;}.gb-inline-progress[data-ticker="true"] .gb-inline-progress-conv-viewport{scroll-behavior:auto !important;}}';
