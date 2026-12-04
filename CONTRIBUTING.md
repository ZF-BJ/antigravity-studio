# 贡献指南 · Contributing Guide

感谢你对 **Antigravity Studio** 开源项目的关注与支持！无论是新增好看的主题配色、补充新版本出现的英文词条，还是改进交互体验，都非常欢迎提交 Issue 或 Pull Request。

Thank you for contributing to **Antigravity Studio**! New themes, localization entries, bug fixes, and UX refinements are all welcome.

---

## 1. 本地开发与自测 / Local Development & Testing

本项目**零外部依赖**（无需 `npm install`），仅需 Node.js `>= 18`：

```bash
# 1. 重新编译注入包 dist/studio-preload.js
node scripts/build-bundle.mjs

# 2. 运行全套自动化验证测试（语法校验 + 词库安全隔离 + ASAR 完整性 + 跨版本防降级模拟）
node scripts/test-studio.mjs

# 3. 在浏览器中免安装预览效果
node cli.mjs preview
```

---

## 2. 如何新增一套主题 / Adding a New Theme

打开 `src/themes/presets.mjs`，在 `THEME_PRESETS` 数组中参考现有格式新增一个对象（包含 `id`、`name`、`nameEn`、`mode: 'dark' | 'light'`、`swatches`、`tokens` 与 `ambient`），然后运行 `node scripts/build-bundle.mjs && node scripts/test-studio.mjs` 即可自动出现在控制中心与 CLI 主题列表中！

---

## 3. 如何补充或修正汉化词条 / Adding Translations

1. 你可以在应用内按 `Alt + S` 打开控制中心，使用底部的 **「🔍 漏翻英文雷达」** 点击 `扫描当前页` 快速抓取英文原文并当场测试效果。
2. 按所属模块将词条添加到对应的字典文件中：
   - `src/i18n/dict-core.mjs`：侧边栏、导航、输入框与通用操作按钮
   - `src/i18n/dict-settings.mjs` / `dict-complete.mjs`：设置页、权限、沙盒与语音
   - `src/i18n/dict-models-extra.mjs`：模型、配额与编排器
   - `src/i18n/dict-shortcuts.mjs`：快捷键与顶栏菜单
   - `src/i18n/dict-jsx-extra.mjs`：运行环境、浏览器规则、弹窗与空状态
   - `src/i18n/dict-patterns.mjs`：带数字或时间的动态正则模板
3. 运行 `node scripts/test-studio.mjs` 确保所有测试通过后提交 PR。

---

## 4. 安全与设计准则 / Design Principles

- **绝不污染用户内容**：翻译引擎必须保持对 `code`、`pre`、`textarea`、终端、文件路径以及用户对话内容的严格物理隔离。
- **零包含块陷阱**：请勿在 `.surface-glass` 等宿主弹窗父容器上添加 `backdrop-filter`，以免破坏 Chromium 下 `position: fixed` 子菜单的弹出定位。
- **保护内置浏览器透出层**：所有背景层必须保留 `body[data-has-browser-hole="true"]` 避让规则。
