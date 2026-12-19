# Bridge 玻璃效果

使用 Qyin Liquid Glass 2.0.0。extension/src/qyin_glass.js 保留原 MIT 许可，使用 optics.js 的 WebGL 镜片和 core.js 的 Spring、Press。按控件圆角计算边缘，单个文档共用渲染器。默认 standard 画质、crystal 反光，refraction 1.36、thickness 1.24、frost 0.46。镜片采样本地绘制的渐变和光带，网页正文不参与纹理取样。

- bridge_overlay.js 挂载上下两个 Shadow DOM。飞行动画期间隐藏灵动岛镜片，交还给原来的轮廓动画。
- panel.js 挂载侧栏及桌面 WebView。Gemini 原生星光配色和轻量玻璃保留在 style.css 和 overlay_css_extras.js。WebGL 不可用时保留 CSS 外观。
- 选中卡片降低镜片不透明度以突出权限色。开关保留点击确认，未接入拖动授权。所有光学图层忽略指针，键盘和审批仍由原控件处理。
- 减少动态效果时停止跟随和弹性反馈。减少透明度或强制颜色时卸载镜片。

验证时用本地静态服务器打开 extension/src/preview.html，在浅色和深色分别检查审批卡、灵动岛和权限面板。移动指针后观察反光，静止后确认没有连续绘制。测试回车、点按、拖出取消和开关确认，再禁用 WebGL 重试。发布时确认浏览器清单、构建文件和桌面安装列表均包含 qyin_glass.js。
