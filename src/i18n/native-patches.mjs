/**
 * Antigravity Studio v2.9 — Electron Main Process Patches
 * 1. WINDOW_CHROME_PATCHES:
 *    - Enables DOM window controls on Windows/Linux for zero-restart Windows <-> macOS switching
 *    - Captures Alt+S / Ctrl+Shift+T / Ctrl+Shift+L in Electron before-input-event (never swallowed!)
 *    - Adds "✦ 打开美化与汉化控制中心" permanently to the system tray menu (zero-lockout!)
 *    - Registers main-process GitHub Update Checker & One-Click Self-Updater IPCs in dist/ipcHandlers.js
 *      (uses electron.net.fetch so Windows/macOS system proxies work automatically & bypasses renderer CSP!)
 * 2. NATIVE_FILE_PATCHES:
 *    - Safely localizes native menus, system tray, updater & quit dialogs.
 */

const IPC_UPDATE_BRIDGE_SNIPPET = `    {
        const __agyFs = require('fs');
        const __agyPath = require('path');
        const __agyCp = require('child_process');
        const __agyCompareVer = (a, b) => {
            const pa = String(a || '0.0.0').replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
            const pb = String(b || '0.0.0').replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
            for (let i = 0; i < 3; i++) {
                if ((pa[i] || 0) > (pb[i] || 0)) return 1;
                if ((pa[i] || 0) < (pb[i] || 0)) return -1;
            }
            return 0;
        };
        const __agyReadMeta = () => {
            try {
                const mp = __agyPath.join(process.resourcesPath, 'app.asar.studio-meta.json');
                return __agyFs.existsSync(mp) ? JSON.parse(__agyFs.readFileSync(mp, 'utf8')) : null;
            } catch (_) {
                return null;
            }
        };
        const __agyFetchJson = async (url, timeoutMs = 8000) => {
            const fn = (electron_1.net && typeof electron_1.net.fetch === 'function')
                ? electron_1.net.fetch.bind(electron_1.net)
                : fetch;
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), timeoutMs);
            try {
                const res = await fn(url, {
                    headers: {
                        'User-Agent': 'Antigravity-Studio-Updater',
                        'Accept': 'application/vnd.github+json, application/json, */*',
                    },
                    signal: ctrl.signal,
                });
                const text = await res.text();
                return { status: res.status, text };
            } finally {
                clearTimeout(timer);
            }
        };
        try { electron_1.ipcMain.removeHandler('agy-studio:check-update'); } catch (_) {}
        electron_1.ipcMain.handle('agy-studio:check-update', async (_ev, opts) => {
            const meta = __agyReadMeta();
            const currentVersion = (opts && opts.currentVersion) || (meta && meta.studioVersion) || '2.9.0';
            const repoSlug = (opts && opts.repoSlug) || (meta && meta.repoSlug) || 'ZF-BJ/antigravity-studio';
            const repoUrl = 'https://github.com/' + repoSlug;
            const canSelfUpdate = Boolean(meta && meta.studioDir && __agyFs.existsSync(__agyPath.join(meta.studioDir, 'cli.mjs')));
            const urls = [
                { kind: 'api', url: 'https://api.github.com/repos/' + repoSlug + '/contents/package.json?ref=main' },
                { kind: 'raw', url: 'https://raw.githubusercontent.com/' + repoSlug + '/main/package.json' },
            ];
            let remotePkg = null;
            let saw404 = false;
            let lastErr = '';
            for (const item of urls) {
                try {
                    const r = await __agyFetchJson(item.url, 8000);
                    if (r.status === 404) { saw404 = true; continue; }
                    if (r.status >= 200 && r.status < 300) {
                        if (item.kind === 'api') {
                            const j = JSON.parse(r.text);
                            if (j && j.content) {
                                remotePkg = JSON.parse(Buffer.from(String(j.content).replace(/\\s+/g, ''), 'base64').toString('utf8'));
                                break;
                            }
                        } else {
                            remotePkg = JSON.parse(r.text);
                            break;
                        }
                    } else {
                        lastErr = 'HTTP ' + r.status;
                    }
                } catch (e) {
                    lastErr = e && e.message ? e.message : String(e);
                }
            }
            if (!remotePkg || !remotePkg.version) {
                return {
                    ok: false,
                    notPublishedYet: saw404,
                    currentVersion,
                    repoSlug,
                    repoUrl,
                    canSelfUpdate,
                    message: saw404
                        ? '远程仓库尚未发布公开版本（发布至 GitHub 后即可在线检测更新）'
                        : ('连接 GitHub 失败：' + (lastErr || '请检查网络')),
                };
            }
            const remoteVersion = String(remotePkg.version).trim();
            let latestSummary = '';
            try {
                const cr = await __agyFetchJson('https://api.github.com/repos/' + repoSlug + '/commits/main', 3500);
                if (cr.status === 200) {
                    const cj = JSON.parse(cr.text);
                    if (cj && cj.commit && cj.commit.message) {
                        latestSummary = String(cj.commit.message).split(/\\r?\\n/)[0].slice(0, 80);
                    }
                }
            } catch (_) {}
            return {
                ok: true,
                hasUpdate: __agyCompareVer(remoteVersion, currentVersion) > 0,
                currentVersion,
                remoteVersion,
                latestSummary,
                repoSlug,
                repoUrl,
                canSelfUpdate,
            };
        });
        try { electron_1.ipcMain.removeHandler('agy-studio:apply-update'); } catch (_) {}
        electron_1.ipcMain.handle('agy-studio:apply-update', async () => {
            const meta = __agyReadMeta();
            const repoSlug = (meta && meta.repoSlug) || 'ZF-BJ/antigravity-studio';
            const repoUrl = 'https://github.com/' + repoSlug;
            const studioDir = meta && meta.studioDir;
            const cliPath = studioDir ? __agyPath.join(studioDir, 'cli.mjs') : '';
            if (!cliPath || !__agyFs.existsSync(cliPath)) {
                return {
                    ok: false,
                    repoUrl,
                    message: '未找到本地插件源码目录，请前往 GitHub 下载最新版安装',
                };
            }
            const nodeBin = (meta && meta.nodePath && __agyFs.existsSync(meta.nodePath)) ? meta.nodePath : 'node';
            try {
                await new Promise((resolve, reject) => {
                    __agyCp.execFile(nodeBin, [cliPath, 'fetch-update'], { cwd: studioDir, timeout: 45000, windowsHide: true }, (err, stdout, stderr) => {
                        if (err) reject(new Error((stderr || stdout || err.message || '拉取失败').toString().trim()));
                        else resolve(stdout);
                    });
                });
            } catch (e) {
                return {
                    ok: false,
                    repoUrl,
                    message: '拉取最新源码失败：' + (e && e.message ? e.message : String(e)),
                };
            }
            try {
                const child = __agyCp.spawn(
                    nodeBin,
                    [cliPath, 'install', '--wait-pid', String(process.pid), '--path', process.resourcesPath, '--launch', '--quiet'],
                    { cwd: studioDir, detached: true, stdio: 'ignore', windowsHide: true }
                );
                child.unref();
                setTimeout(() => {
                    try { (0, utils_1.setShowQuitConfirmation)(false); } catch (_) {}
                    electron_1.app.quit();
                }, 320);
                return { ok: true, restarting: true };
            } catch (e) {
                return {
                    ok: false,
                    repoUrl,
                    message: '启动后台更新安装器失败：' + (e && e.message ? e.message : String(e)),
                };
            }
        });
        try { electron_1.ipcMain.removeHandler('agy-studio:open-external'); } catch (_) {}
        electron_1.ipcMain.handle('agy-studio:open-external', (_ev, targetUrl) => {
            if (typeof targetUrl === 'string' && /^https:\\/\\/github\\.com\\//i.test(targetUrl)) {
                return electron_1.shell.openExternal(targetUrl);
            }
        });
    }
    (0, wcvIpcHandlers_1.registerWcvIpcHandlers)(undefined, undefined, storageManager);`;

export const WINDOW_CHROME_PATCHES = {
  'dist/utils.js': [
    [
      'const customWindowControls = !isSshWindow && isCustomWindowControlsEnabled(storageManager);',
      'const customWindowControls = !isSshWindow && !isMacOS();',
    ],
  ],
  'dist/keybindings.js': [
    [
      `if (isCmdOrCtrl && input.shift && input.key.toLowerCase() === 'n') {\n                actions.createNewWindow();\n                event.preventDefault();\n            }`,
      `if (isCmdOrCtrl && input.shift && input.key.toLowerCase() === 'n') {\n                actions.createNewWindow();\n                event.preventDefault();\n            }\n            if ((isCmdOrCtrl && input.shift && (input.code === 'KeyT' || input.key.toLowerCase() === 't')) ||\n                (input.alt && !isCmdOrCtrl && !input.shift && (input.code === 'KeyS' || input.key.toLowerCase() === 's'))) {\n                hubContents?.send?.('agy-studio:toggle-panel');\n                event.preventDefault();\n            }\n            if (isCmdOrCtrl && input.shift && (input.code === 'KeyL' || input.key.toLowerCase() === 'l')) {\n                hubContents?.send?.('agy-studio:toggle-lang');\n                event.preventDefault();\n            }`,
    ],
  ],
  'dist/main.js': [
    [
      `            {\n                label: \`Open \${electron_1.app.getName()}\`,\n                click: () => (0, utils_1.showOrCreateWindow)((0, languageServer_1.getLsPort)()),\n            },`,
      `            {\n                label: \`打开 \${electron_1.app.getName()}\`,\n                click: () => (0, utils_1.showOrCreateWindow)((0, languageServer_1.getLsPort)()),\n            },\n            {\n                label: '✦ 打开美化与汉化控制中心',\n                click: () => {\n                    (0, utils_1.showOrCreateWindow)((0, languageServer_1.getLsPort)());\n                    const target = (0, utils_1.getFocusedHubWindow)() || (0, utils_1.getHubWindows)()[0];\n                    const wc = target && ((0, utils_1.getHubWebContents)(target) || target.webContents);\n                    wc?.send?.('agy-studio:open-panel');\n                },\n            },`,
    ],
  ],
  'dist/ipcHandlers.js': [
    [
      '    (0, wcvIpcHandlers_1.registerWcvIpcHandlers)(undefined, undefined, storageManager);',
      IPC_UPDATE_BRIDGE_SNIPPET,
    ],
  ],
};

export const NATIVE_FILE_PATCHES = {
  'dist/menu.js': [
    ["label: item.label || 'Toggle Developer Tools'", "label: item.label || '切换开发者工具'"],
    ["label: item.label || 'Actual Size'", "label: item.label || '实际大小'"],
    ["label: item.label || 'Zoom In'", "label: item.label || '放大'"],
    ["label: 'Zoom In'", "label: '放大'"],
    ["label: item.label || 'Zoom Out'", "label: item.label || '缩小'"],
    ["label: 'New Window'", "label: '新建窗口'"],
    ["label: 'Docs'", "label: '使用文档'"],
    ["label: 'Connect to WSL'", "label: '连接到 WSL'"],
    ["label: 'Reopen Locally'", "label: '在本地重新打开'"],
  ],
  'dist/tray.js': [
    [
      `(count > 0 ? \`\${count}\` : 'No') +\n                    ' agent' +\n                    (count === 1 ? '' : 's') +\n                    ' running'`,
      `(count > 0 ? \`\${count} 个智能体运行中\` : '暂无运行中的智能体')`,
    ],
  ],
  'dist/main.js': [
    ["label: 'No agents running',", "label: '暂无运行中的智能体',"],
    ["label: 'Quit'", "label: '退出 Antigravity'"],
    ["buttons: ['Cancel', 'Quit']", "buttons: ['取消', '确认退出']"],
    ["title: 'Confirm Quit'", "title: '确认退出'"],
    ["message: 'Are you sure you want to quit?'", "message: '确定要退出 Antigravity 吗？'"],
    [
      "detail: 'There may be agents or background tasks running.'",
      "detail: '当前可能仍有智能体或后台任务正在运行。'",
    ],
  ],
  'dist/updater.js': [
    ['MenuUpdateStep["CheckForUpdates"] = "Check for Updates"', 'MenuUpdateStep["CheckForUpdates"] = "检查更新"'],
    ['MenuUpdateStep["CheckingForUpdates"] = "Checking for Updates..."', 'MenuUpdateStep["CheckingForUpdates"] = "正在检查更新..."'],
    ['MenuUpdateStep["DownloadingUpdate"] = "Downloading Update..."', 'MenuUpdateStep["DownloadingUpdate"] = "正在下载更新..."'],
    ['MenuUpdateStep["RestartToUpdate"] = "Restart to Update"', 'MenuUpdateStep["RestartToUpdate"] = "重启以完成更新"'],
    ["title: 'Check for Updates'", "title: '检查更新'"],
    ["message: 'No updates available'", "message: '当前已是最新版本'"],
    ["buttons: ['OK']", "buttons: ['确定']"],
  ],
};
