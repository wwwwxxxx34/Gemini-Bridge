# Gemini Bridge 模块地图

## 前端模块地图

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
| 文案、图标 | overlay_helpers、overlay_metadata、overlay_icons、locales/ | locales |
| 页内视觉、玻璃镜片 | overlay_styles 按顺序组合 overlay_css_base、approval、drawer、island、extras；overlay_page_styles 处理页面注入样式；qyin_glass.js | island、regressions；另见 [玻璃效果](GLASS.md) |
| 侧栏、桌面 WebView | index.html、panel.js、renderers.js、style.css、desktop_drawer.js | basics、notes、regressions |
| 打包或安装缺失文件 | extension/runtime_assets.mjs、extension/sync_assets.mjs | assets |

## 后端模块地图

以下后端路径相对于 `backend/gemini_bridge/`。测试名对应 `backend/tests/<名称>.py`，可单测：`python -m unittest backend/tests/<名称>.py`（需使用已安装项目依赖的 Python，且 `PYTHONPATH=backend`）。

| 修改目标 | 先看 | 关联测试 |
| --- | --- | --- |
| MCP 入口、OAuth/Secret URL、并发审批 | service.py、owner_auth.py、permission_engine.py、permission_scope.py | test_chat_tickets、test_secret_url_probes、test_session_concurrency、test_approval_wait、test_discovery_metadata |
| SQLite 状态、独立授权策略、自定义提示词 | control_store.py、settings.py、connection_diagnostics.py | test_independent_policy、test_connection_names、test_custom_prompts、test_connection_diagnostics |
| 工作区注册、嵌套项目、盘符根授权 | workspace_admin.py、project_registry.py | test_nested_projects、test_drive_roots、workspace_add_checks |
| 文件读写、编辑、搜索、回收站、文件卡 | files.py、project_edit.py、project_tree.py、project_trash.py、platform_files.py、windows_recycle.py、file_cards.py、path_reveal.py | test_adaptive_read、test_batch_project_files、test_project_search、test_read_image、test_path_reveal |
| Git 工具与预设任务 | git_tools.py、project_tasks.py | test_nested_projects、test_windows |
| 命令运行、取消、策略、子进程作业 | command_runtime.py、command_policy.py、command_cancellation.py、windows_jobs.py、windows_shell.py、agent_cli_adapters.py、local_runtime.py、reply_cli.py | test_command_handoff、test_command_policy、test_agent_cli_adapters、owner_stop_checks |
| 实时备注、轮次进度、调用摘要 | note_routing.py、island_activity.py | test_owner_notes、test_progress、test_call_summary、test_island_activity |
| CLI、Native Host、隧道、插件、多语言 | cli.py、native_host.py、install_host.py、tailscale_funnel.py、plugins.py、power_tools.py、i18n.py、locales/ | test_runtime_and_tunnel、test_tailscale_funnel、test_i18n |
| Windows 桌面伴侣、任务栏、灵动岛、抽屉 | desktop_ui.py、taskbar.py、desktop_island.py、desktop_toolbar.py、desktop_drawer.py、desktop_connector.py、desktop_notifications.py、chat_bar.py、island_view.py、island_motion.py、drawer_motion.py、native_glass.py | test_desktop、test_taskbar、test_desktop_island、test_desktop_toolbar、test_desktop_drawer、test_desktop_connector、test_desktop_notifications、test_native_glass |
| Windows 窗口截图 | window_screenshot.py | test_window_screenshot |
| 可选插件与安装/检查脚本 | plugins/web/、plugins/godot/、scripts/bootstrap.*、scripts/install.*、scripts/check.py | plugins/web/tests/test_web.py、backend/tests/smoke.py |

## 数据与状态

网页由 content_boot.js 动态导入 bridge_overlay.js。入口保持公开导出，向各 create* 工厂传入明确的依赖。state 存放当前挂载的 UI 数据，live 保存变化中的计时器、布局和延迟回调。dock 通过 getter 读取最新停靠位置。不要把这些值在初始化时解构成过期快照，也不要将它们提升为跨标签页或跨挂载的单例。

前端调用 transport，浏览器原生消息在 backend/gemini_bridge/native_host.py 分发，MCP 接口与 Native Messaging v1 见 [协议](PROTOCOL.md)。

## 上游同步与合规边界

本仓库已与上游主分支切割并独立演进，当前已完成与上游 **`v0.3.0`** 的功能同步（同步基线：`0.3.0`）。维护时应尽量保持现有文件组织稳定，避免无必要的大规模重命名或拆分，以降低后续按需移植补丁的冲突：

- **保留的本仓库定制**：前端 `overlay_*.js` 拆分与 `runtime_assets.mjs` 同步机制、Qyin Liquid Glass 视觉（见 [玻璃效果](GLASS.md)）、移除信任组改为按工作区独立授权、移除会话命名改为全局/工作区自定义提示词、自适应 UTF-8 分页与命令输出游标分页。
- **版本策略（已去版本化）**：已彻底移除运行时版本号展示、在线 GitHub 更新检查、CLI `--version`、Native Host `service.version` 与插件版本上限校验；仅在浏览器清单（`extension/manifest.*.json`）和 Python 打包配置（`pyproject.toml`）中保留规范必需的固定占位版本号 `1.0.0`。
- **刻意不合入的上游项**：不引入上游 `relay/` 服务及升级横幅、不恢复会话标题自动命名、不采用上游桌面端二级菜单重构，保持 MIT 许可。
- **账号与平台合规红线（不可放宽）**：仅使用官方远程 MCP 协议；*Auto-skip web consent* 保持默认关闭且需显式确认；绝不自动代发聊天消息或绕过登录/认证；`agent_cli_adapters.py` 的 `ADAPTERS` 保持空元组，不内置第三方 agent-to-agent 自动调度。

## 修改与验证

1. 优先运行对应单测（前端 `node extension/tests/<名称>.mjs`，后端 `python -m unittest backend/tests/<名称>.py`）。前端共享模拟 DOM 在 tests/dom.mjs，新增前端测试需登记到 extension/test_frontend.mjs。
2. 页内 CSS 是 ES 模块导出的字符串，保留 Shadow DOM 作用域和插值。可运行 `python -m http.server 8080 --bind 127.0.0.1 --directory extension/src`，用浏览器打开 http://127.0.0.1:8080/preview.html 。模拟预览不验证真实账号与原生消息。
3. 新增资源先判断分发范围。只有从页内导入链需要的模块才加入 overlay 清单。不要把测试或预览加入安装包。运行 `node extension/sync_assets.mjs` 生成清单和独立安装脚本中的资源区块。用 `node extension/sync_assets.mjs --check` 验证同步，`node extension/build.mjs` 构建两个 ZIP。
4. 运行 `python scripts/check.py`（Windows 上若默认 `TEMP`/`TMP` 位于受保护的 `AppData` 下，测试会因路径保护报假失败，运行前将 `TEMP`、`TMP` 临时指向非 `AppData` 目录即可）。检查实际执行的测试、跳过项和 ZIP。修改安装脚本时还要检查 PowerShell 和 Bash 语法。源码、GitHub 和用户安装目录的更新是独立操作。
