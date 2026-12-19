# Gemini Bridge 模块地图

以下前端路径相对于 `extension/src/`。表内 `overlay_*` 均为 .js 文件。测试名对应 `extension/tests/<名称>.mjs`，可以单独用 Node 运行。

| 修改目标 | 先看 | 关联测试 |
| --- | --- | --- |
| 挂载、销毁、刷新、可见性、轮询 | content_boot.js → bridge_overlay.js 的 mountGeminiBridgeOverlay、refreshAll、destroyOverlay | island、regressions |
| 工作区增删、初始权限 | overlay_workspace、overlay_controls | workspace |
| 会话绑定、默认项目、授权写入 | overlay_actions、overlay_drawer | binding、sessions、policy |
| 允许一次、停止命令、审批卡 | overlay_approvals、overlay_actions | approvals、notes |
| 网页确认识别与点击 | consent_detector.js、overlay_web_cards、overlay_consent | banner、consent、policy |
| Gemini 编辑器、连接器、会话凭证 | overlay_page、overlay_connectors、入口内 fillCurrentChatTicket | connectors、mentions、lexical、activation |
| 灵动岛、停靠、飞行 | overlay_bar、overlay_shuttle、island_motion.js | island、approvals |
| 轮次、进度、通知 | turn_progress.js、overlay_progress、入口内 updateBackgroundCompletionTracker | progress、timeline、completion、extension/test_notifications.mjs |
| 文件卡、路径定位 | overlay_files、overlay_web_cards | files、regressions |
| 版本提醒、文案、图标 | overlay_updates、overlay_helpers、overlay_metadata、overlay_icons、locales/ | updates、locales |
| 页内视觉 | overlay_styles 按顺序组合 overlay_css_base、approval、drawer、island、extras；overlay_page_styles 只处理页面注入样式 | island、regressions；另见 [玻璃效果](GLASS.md) |
| 侧栏、桌面 WebView | index.html、panel.js、renderers.js、style.css、desktop_drawer.js | basics、notes、regressions |
| 打包或安装缺失文件 | extension/runtime_assets.mjs、extension/sync_assets.mjs | assets |

## 数据与状态

网页由 content_boot.js 动态导入 bridge_overlay.js。入口保持公开导出，向各 create* 工厂传入明确的依赖。state 存放当前挂载的 UI 数据，live 保存变化中的计时器、布局和延迟回调。dock 通过 getter 读取最新停靠位置。不要把这些值在初始化时解构成过期快照，也不要将它们提升为跨标签页或跨挂载的单例。

前端调用 transport，浏览器原生消息在 backend/gemini_bridge/native_host.py 分发。后端工具和权限看 permission_engine.py、permission_scope.py，持久化看 control_store.py，项目管理看 workspace_admin.py、project_registry.py。MCP 接口见 [协议](PROTOCOL.md)。桌面启动与 WebView 资源加载看 desktop_ui.py。后端测试在 backend/tests/。

## 修改与验证

1. 从仓库根目录执行 `node extension/tests/approvals.mjs` 等对应测试。共享模拟 DOM 在 tests/dom.mjs。新增测试也要登记到 extension/test_frontend.mjs。
2. 页内 CSS 是 ES 模块导出的字符串，保留 Shadow DOM 作用域和插值。可运行 `python -m http.server 8080 --bind 127.0.0.1 --directory extension/src`，用浏览器打开 http://127.0.0.1:8080/preview.html 。模拟预览不验证真实账号与原生消息。
3. 新增资源先判断分发范围。只有从页内导入链需要的模块才加入 overlay 清单。不要把测试或预览加入安装包。运行 `node extension/sync_assets.mjs` 生成清单和独立安装脚本中的资源区块。用 `node extension/sync_assets.mjs --check` 验证同步，`node extension/build.mjs` 构建两个 ZIP。
4. 运行 `python scripts/check.py`。检查实际执行的测试、跳过项和 ZIP。修改安装脚本时还要检查 PowerShell 和 Bash 语法。源码、GitHub 和用户安装目录的更新是独立操作。
