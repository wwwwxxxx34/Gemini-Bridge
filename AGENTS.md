# Gemini Bridge 维护入口

先看 [模块地图](docs/ARCHITECTURE.md) 对应行，再用 `rg -n` 定位符号和调用方。通常只需读取目标模块、关联测试和必要的接口。构建产物在 dist，源码在 extension/src 和 backend/gemini_bridge。用户安装目录与源码分开。

- 前端只测一个功能，例如 `node extension/tests/workspace.mjs`，总入口为 `node extension/test_frontend.mjs`；后端单测设 `PYTHONPATH=backend` 后运行 `python -m unittest backend/tests/<名称>.py`。
- 新增或重命名运行时文件时，改 `extension/runtime_assets.mjs`，运行 `node extension/sync_assets.mjs`，核查清单和安装脚本差异。保留原生 ES 模块，不需要 npm install。
- 用已安装项目依赖的 Python 运行 `python scripts/check.py` 做全量检查。UI 预览使用 extension/src/preview.html 的模拟数据。避免在真实账号上发送测试消息或执行真实审批。
- 修改页面适配时，分别检查注入域名、自动点击、会话凭证和轮询。区分浏览器扩展权限、网页确认、本机审批和 MCP 会话授权。保留默认拒绝及一次性确认的现有边界，除非任务明确调整。
- 不把账号、凭证、隧道地址、真实配置或本机路径写进测试样本或提交。对发布、推送和替换安装版本以用户本次要求为准。
