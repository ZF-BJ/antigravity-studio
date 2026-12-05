<div align="center">

# ✦ Antigravity Studio

**Google Antigravity 2.0 深度视觉重构 · Windows 模拟苹果 macOS 模式 · 全界面中文汉化开源套件**

[![Version](https://img.shields.io/badge/version-3.0.2-6366f1?style=flat-square)](CHANGELOG.md)
[![License](https://img.shields.io/badge/license-MIT-10b981?style=flat-square)](LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-f59e0b?style=flat-square)](#)
[![Node](https://img.shields.io/badge/node-%3E%3D18-22c55e?style=flat-square)](https://nodejs.org/)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-0ea5e9?style=flat-square)](#)

**[🇺🇸 English Documentation (README.en.md)](README.en.md) · [🇨🇳 简体中文](README.md) · [贡献指南](CONTRIBUTING.md) · [更新日志](CHANGELOG.md)**

<br/>

<img src="assets/promo/x-card-1-hero.png" width="100%" alt="Antigravity Studio Showcase" />

</div>

---

## 📖 项目简介

**Antigravity Studio** 是一套专为 **Antigravity 2.0 桌面端** 打造的**零依赖**开源视觉增强与全量中文本地化套件。

它不仅提供 **1,546+ 条精确人工精译中文词库 + 75 条动态语法规则**，还从底层语义变量与布局结构出发，内置 **8 套精雕深/浅架构主题**、**Windows 一键模拟苹果 macOS 红黄绿交通灯窗口栏**、**自定义磨砂壁纸**、**应用内实时控制中心 (`Alt + S`)** 以及 **官方版本自动更新防降级自愈引擎**。安装一次，平时直接点击桌面原版 Antigravity 图标即可自动生效！

---

## ✨ 核心特性

### 1.  Windows 专属：真·模拟苹果 macOS 窗口栏（零重启秒切）
- **真实可交互三色交通灯**：开启后自动隐藏右上角 Windows `─ ☐ ✕` 按钮，左上角呈现与 macOS 原生一致的 **红 / 黄 / 绿三色圆点**（鼠标悬停同步浮现 `× − ⤢` 符号、窗口失焦自动变灰，直连 Electron 原生 `window:close / minimize / maximize` IPC）。
- **零重启丝滑互切**：在应用内控制中心点击开关即可 **实时在  macOS 风格 ⇄ Windows 原生窗口栏之间切换**，同时完整保留 Windows 原生拖拽贴边分屏与边缘缩放体验。

### 2. 🎨 8 套架构级深/浅主题 + 7 项结构级美化模块
拒绝简单的纯色替换！所有主题均支持独立开关 **悬浮玻璃岛分层、呼吸极光与点阵/网格底纹、流光聚焦输入框、代码块顶部三点装饰、侧边栏发光指示条、单层通透磨砂气泡**，并严格避开 Chromium `backdrop-filter` 包含块陷阱与内置浏览器透出层（`data-has-browser-hole`）：

| 主题 ID | 主题名称 | 模式 | 视觉定位与特色 |
| :--- | :--- | :---: | :--- |
| `aurora-obsidian` | **极光液态浮岛** (Aurora Glass) | 深色 | 深空曜石底色 + 呼吸极光 + 悬浮毛玻璃岛（默认推荐） |
| `cyber-neon` | **赛博全息指挥舱** (Cyber HUD) | 深色 | 午夜科技网格底纹 + 锐利切角边框 + 青紫双色霓虹光束 |
| `liquid-glass-dark` | **苹果液态琉璃** (Liquid Glass) | 深色 | macOS Tahoe / visionOS 风格黑曜琉璃与镜面顶边高光 |
| `catppuccin-mocha` | **摩卡慕斯** (Catppuccin Mocha) | 深色 | 社区经典暖暗低对比配色，柔和丁香紫与薰衣草蓝 |
| `everforest-dark` | **松林夜色** (Everforest Dark) | 深色 | 温润低饱和暗夜松林底色 + 苔藓绿点缀，夜间写码最护眼 |
| `sage-eyecare` | **青瓷护眼** (Sage Eyecare) | 浅色 | 低饱和莫兰迪豆沙青绿 + 深松针墨绿文字，缓解日间眼疲劳 |
| `frost-porcelain` | **苹果瓷白 Bento** (Apple Bento) | 浅色 | 清透磨砂瓷白分层卡片 + 柔和自然过渡 + 钴蓝点缀 |
| `warm-ivory` | **暖纸禅意工坊** (Warm Ivory) | 浅色 | 米白纸质书质感 + 赤陶棕强调色，长篇阅读零刺眼 |

<p align="center">
  <img src="assets/promo/x-card-2-themes-bento.png" width="100%" alt="8 Handcrafted Themes Preview" />
</p>

### 3. 🖼️ 自定义磨砂壁纸 & 配置方案一键导入/导出
- 内置 **8 套与各款主题一对一同色系定制的平滑柔光壁纸**（切换主题时默认自动跟随切换为同色系壁纸，零色差丝滑过渡），同时支持粘贴网络图片 URL 或 **上传本地任意壁纸图片**。
- 支持 **一键复制配置 JSON / 粘贴导入配置**，方便与社区好友分享你的专属配色与壁纸方案。

### 4. 🌐 全界面深度中文汉化 + 漏翻英文雷达
- 覆盖 **侧边栏、对话画布、输入框、通用设置、界面布局、本地与云端权限、终端沙盒、语音模式、模型与配额、运行环境密钥、浏览器操控规则、快捷键、插件市场、MCP 服务、Git/Diff** 及 **Electron 原生菜单/系统托盘/更新器/退出确认弹窗**。
- **严格物理隔离**：绝不触碰代码块、终端输出、输入框内容、文件路径、URL 与用户消息正文。
- **实时双语切换**：按 `Ctrl + Shift + L` **零重启瞬间切换 简体中文 ⇄ English**（英文用户安装时也可通过 `--lang en` 默认保持英文仅使用主题美化）。
- **🔍 内置漏翻扫描雷达**：若未来官方新版本新增了少量英文按钮，打开控制中心点「扫描当前页」即可当场填入中文实时生效！

### 5. 🔄 GitHub 在线检测更新 + 官方升级防降级保护
- **双端一键在线更新**：无论是 `git clone` 用户还是直接下载 `.zip` 压缩包的普通用户（哪怕电脑没装 Git），都可以在 **应用内 `Alt + S` 控制中心右上角点击「🔄 检查更新 → 🚀 一键更新并重启」**，或双击打开统一的 **`Antigravity-Studio控制台.bat`** 选择 `[3]`，自动从 GitHub 拉取最新词库与主题并无损重启生效！
- **零依赖版本防降级自愈**：内置纯 Node.js ASAR 解析与 SHA256 完整性重建器（无需 `npm install`）。当 Antigravity 官方自动升级（如 `2.38.0 → 2.39.0`）时，自动刷新为新版纯净备份再注入，**绝不会拿旧备份降级损坏新版客户端**！

---

## 🚀 快速安装与使用

> **前置要求**：本机已安装 [Node.js](https://nodejs.org/) (`>= 18.0.0`)。无需执行 `npm install`！

### 方式一：打开「青瓷护眼」一体化桌面总控台（推荐）

告别黑底命令行框！所有功能（**一键安装、英文美化模式、检测 GitHub 更新与升级、官方更新自动自愈、主题查看、浏览器预览、一键无损还原**）均已集成在**原生 DirectX 硬件加速的「青瓷护眼」清新桌面总控台窗口**中：

- **Windows 用户**：双击打开 **`Antigravity-Studio控制台.bat`**，直接弹出高颜值豆沙青绿护眼桌面窗口，鼠标一点即可执行全部操作！
- **macOS / Linux 用户**：双击 **`Antigravity-Studio.command`**（或终端运行 `node cli.mjs tui`）即可进入交互式总菜单。
- **日常使用**：安装一次后，平时**直接点击桌面原本的 Antigravity 图标打开即可自动生效**！

### 方式二：命令行子命令直达（适合自动化或快捷方式）

```bash
# 打开统一交互式总菜单控制台
node cli.mjs
# 1. 一键安装美化 + 模拟 macOS + 中文汉化（若软件运行中可加 --force-close 自动关闭后安装）
node cli.mjs install

# 2. 检查 GitHub 是否有新版词库/主题，并一键拉取更新 + 自动重装生效
node cli.mjs check-update
node cli.mjs update

# 3. 仅使用主题美化，默认保持英文原版界面 (English UI + Beautifier only)
node cli.mjs install --lang en

# 4. 极速自检自愈并启动客户端（未掉补丁时 <30ms 直接启动，官方更新后自动重打补丁）
node cli.mjs ensure --launch

# 5. 查看当前版本与备份匹配状态 / 查看所有内置主题
node cli.mjs status
node cli.mjs themes

# 6. 免安装在浏览器中交互式预览效果
node scripts/build-bundle.mjs && node cli.mjs preview

# 7. 安全校验版本后一键无损还原官方原版
node cli.mjs restore
```

---

## ⌨️ 快捷键与入口（四重防锁死设计）

| 触发方式 | 快捷键 / 入口 | 功能说明 |
| :--- | :--- | :--- |
| **全局主进程快捷键 1** | `Alt + S` | 随时打开 / 关闭 **Antigravity Studio 控制中心**（推荐，无冲突） |
| **全局主进程快捷键 2** | `Ctrl + Shift + T` (`Cmd + Shift + T`) | 打开 / 关闭 **Antigravity Studio 控制中心** |
| **双语秒切快捷键** | `Ctrl + Shift + L` (`Cmd + Shift + L`) | **零重启**实时切换 **简体中文 ⇄ English** |
| **系统托盘菜单** | 右键任务栏 Antigravity 图标 | 点击 **「✦ 打开美化与汉化控制中心」** 直接唤出 |
| **右下角悬浮胶囊** | 界面右下角 ` 美化 · 汉化` | 点击打开面板；即使关闭常驻也会收起为边缘微光小条，悬停即出 |

---

## 🏗️ 项目架构

```text
antigravity-studio/
├── Antigravity-Studio控制台.bat          # Windows 统一交互式管理总窗口（安装/更新/自愈/还原全合一）
├── Antigravity-Studio.command           # macOS / Linux 统一交互式管理总窗口
├── cli.mjs                              # 零依赖交互式控制台 & 自动化 CLI 核心入口
├── assets/
│   └── sponsor-qr.jpg                   # 赞赏码图片资源
├── scripts/
│   ├── asar.mjs                         # 零依赖纯 Node.js ASAR 解析与 SHA256 重建器
│   ├── updater.mjs                      # 零依赖 GitHub 远端版本检测与 Git/Tarball 双模更新引擎
│   ├── build-bundle.mjs                 # 零依赖前端运行时打包脚本
│   └── test-studio.mjs                  # 自动化自测套件（含模拟跨版本升级与在线更新引擎测试）
├── src/
│   ├── themes/
│   │   ├── presets.mjs                  # 8 套深/浅架构主题、6 套壁纸、强调色与中文字体栈
│   │   └── base-polish.css              # 结构级美化样式（零 backdrop-filter 包含块陷阱）
│   ├── i18n/                            # 1,546+ 条分类精译词库 + 75 条动态规则 + 原生菜单补丁
│   └── runtime/                         # 主题引擎、macOS 交通灯 IPC 组件、可逆翻译引擎与控制中心
└── preview/
    └── showcase.html                    # 独立浏览器交互式预览页
```

---

## 🤝 贡献与反馈

非常欢迎大家提交 Issue 或 Pull Request 一起把这个开源插件越做越好！
- 发现未翻译的新词条？可以直接在应用内 `Alt + S` → **「漏翻英文雷达」** 扫描验证后，提交 Issue 或修改 `src/i18n/` 发 PR。
- 想分享你调出的神仙配色？详见 [CONTRIBUTING.md](CONTRIBUTING.md)。

---

## ☕ 赞赏支持 (Sponsor)

如果这个开源项目让你的 Antigravity 用起来更顺手、更赏心悦目，欢迎扫码请作者 **蛋维尼亚** 喝杯咖啡，也欢迎点亮右上角的 **⭐ Star** 分享给更多朋友！

<div align="center">
  <img src="assets/sponsor-qr.jpg" width="280" alt="蛋维尼亚的赞赏码" />
  <p><em>“感谢各位大佬的馈赠，大佬 2027 年铁定是崛起势不可挡”</em></p>
</div>

---

## 📄 开源协议

本项目基于 [MIT License](LICENSE) 开源，可自由使用、修改与分发。
