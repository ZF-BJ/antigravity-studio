#!/usr/bin/env node
/**
 * Antigravity Studio v2.9 — Unified Interactive Console & CLI
 *
 * Interactive Menu Mode (Default when launched with no arguments / double-clicked):
 *   node cli.mjs
 *
 * Subcommand Mode (For scripts, CI & background in-app self-updater):
 *   node cli.mjs install      [--path <dir>] [--theme <id>] [--lang zh-CN|en] [--no-macos] [--force-close] [--launch] [--wait-pid <pid>]
 *   node cli.mjs check-update [--repo <owner/repo>] [--json]
 *   node cli.mjs update       [--repo <owner/repo>] [--path <dir>] [--force] [--force-close] [--launch]
 *   node cli.mjs ensure       [--path <dir>] [--launch]
 *   node cli.mjs restore      [--path <dir>] [--force-close]
 *   node cli.mjs status       [--path <dir>]
 *   node cli.mjs themes
 *   node cli.mjs preview
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { execSync, spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { readFileFromAsar, patchAsar } from './scripts/asar.mjs';
import { buildPreloadSnippet, MARKER_START } from './scripts/build-bundle.mjs';
import {
  DEFAULT_REPO_SLUG,
  resolveRepoSlug,
  checkRemoteUpdate,
  downloadStudioUpdate,
} from './scripts/updater.mjs';
import { launchDesktopGuiConsole } from './scripts/gui-launcher.mjs';
import { THEME_PRESETS } from './src/themes/presets.mjs';
import { WINDOW_CHROME_PATCHES, NATIVE_FILE_PATCHES } from './src/i18n/native-patches.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const STUDIO_VERSION = '3.0.2';
export const STUDIO_BACKUP_NAME = 'app.asar.studio-orig.bak';
export const STUDIO_META_NAME = 'app.asar.studio-meta.json';

const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  magenta: '\x1b[35m',
};

function banner(subtitle = '深度视觉重构 · 模拟 macOS · 在线热更新') {
  console.log(
    `\n${C.cyan}${C.bold}  ✦ Antigravity Studio v${STUDIO_VERSION}${C.reset} ${C.dim}— ${subtitle}${C.reset}\n` +
      `${C.dim}  ────────────────────────────────────────────────────────────────────────${C.reset}`
  );
}

function parseArgs(argv) {
  const args = { cmd: argv[0] || (os.platform() === 'win32' ? 'gui' : 'menu'), flags: {} };
  for (let i = 1; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        args.flags[key] = next;
        i++;
      } else {
        args.flags[key] = true;
      }
    }
  }
  return args;
}

function sleepMs(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function waitForPidExit(pid, maxWaitMs = 20000) {
  const numPid = parseInt(String(pid), 10);
  if (!numPid || numPid <= 0) return;
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    try {
      process.kill(numPid, 0);
      sleepMs(250);
    } catch {
      sleepMs(400);
      return;
    }
  }
}

function copyFileWithRetry(src, dest, retries = 14, intervalMs = 400) {
  let lastErr = null;
  for (let i = 0; i <= retries; i++) {
    try {
      fs.copyFileSync(src, dest);
      return;
    } catch (err) {
      lastErr = err;
      if ((err.code === 'EBUSY' || err.code === 'EPERM' || err.code === 'EACCES') && i < retries) {
        sleepMs(intervalMs);
        continue;
      }
      throw err;
    }
  }
  if (lastErr) throw lastErr;
}

export function detectResourcesDir(customPath) {
  const candidates = [];
  if (customPath) {
    const resolved = path.resolve(customPath);
    candidates.push(resolved);
    candidates.push(path.join(resolved, 'resources'));
    candidates.push(path.join(resolved, 'Contents', 'Resources'));
  }

  const platform = os.platform();
  if (platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    candidates.push(path.join(localAppData, 'Programs', 'antigravity', 'resources'));
    candidates.push(path.join(localAppData, 'Programs', 'Antigravity', 'resources'));
    candidates.push('C:\\Program Files\\Antigravity\\resources');
    candidates.push('C:\\Program Files (x86)\\Antigravity\\resources');
  } else if (platform === 'darwin') {
    candidates.push('/Applications/Antigravity.app/Contents/Resources');
    candidates.push(path.join(os.homedir(), 'Applications', 'Antigravity.app', 'Contents', 'Resources'));
  } else {
    candidates.push('/opt/Antigravity/resources');
    candidates.push('/usr/lib/antigravity/resources');
    candidates.push(path.join(os.homedir(), '.local', 'share', 'antigravity', 'resources'));
  }

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'app.asar'))) return dir;
  }
  return null;
}

function detectAppExecutable(resDir) {
  const platform = os.platform();
  if (platform === 'win32') {
    const exe = path.resolve(resDir, '..', 'Antigravity.exe');
    return fs.existsSync(exe) ? exe : null;
  }
  if (platform === 'darwin') {
    const appBundle = path.resolve(resDir, '..', '..');
    return appBundle.endsWith('.app') && fs.existsSync(appBundle) ? appBundle : null;
  }
  const linuxBin = path.resolve(resDir, '..', 'antigravity');
  return fs.existsSync(linuxBin) ? linuxBin : null;
}

function launchAntigravityApp(resDir) {
  const target = detectAppExecutable(resDir);
  if (!target) return false;
  const platform = os.platform();
  if (platform === 'darwin') {
    spawn('open', ['-a', target], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn(target, [], { detached: true, stdio: 'ignore', windowsHide: false }).unref();
  }
  return true;
}

export function inspectAsarState(asarPath) {
  if (!fs.existsSync(asarPath)) return { exists: false };
  const preloadBuf = readFileFromAsar(asarPath, 'dist/preload.js');
  const pkgBuf = readFileFromAsar(asarPath, 'package.json');
  const preloadText = preloadBuf ? preloadBuf.toString('utf8') : '';
  let version = 'unknown';
  try {
    version = JSON.parse(pkgBuf.toString('utf8')).version || 'unknown';
  } catch {}
  const hasStudio = preloadText.includes(MARKER_START);
  const studioVerMatch = /Antigravity Studio v([\d.]+)/.exec(preloadText);
  const studioVersion = studioVerMatch ? studioVerMatch[1] : null;
  const hasThirdParty = !hasStudio && /AGY_ZH_ENGINE_START|localize\.py/i.test(preloadText);
  return {
    exists: true,
    version,
    size: fs.statSync(asarPath).size,
    hasStudio,
    studioVersion,
    hasThirdParty,
    isClean: !hasStudio && !hasThirdParty,
  };
}

function computeFileSha256(filePath) {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.allocUnsafe(1024 * 1024);
  try {
    let bytesRead = 0;
    while ((bytesRead = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(buf.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

function readStudioMeta(resDir) {
  const metaPath = path.join(resDir, STUDIO_META_NAME);
  if (!fs.existsSync(metaPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  } catch {
    return null;
  }
}

function writeStudioMeta(resDir, data) {
  const metaPath = path.join(resDir, STUDIO_META_NAME);
  fs.writeFileSync(metaPath, JSON.stringify(data, null, 2), 'utf8');
}

/**
 * Resolves and maintains a version-matched, guaranteed-clean original ASAR backup.
 * Prevents stale backups from an older Antigravity release (e.g. 2.38.0) from ever
 * downgrading a newly auto-updated Antigravity release (e.g. 2.39.0)!
 */
export function resolveVersionSafeCleanBackup(resDir, { quiet = false } = {}) {
  const asarPath = path.join(resDir, 'app.asar');
  const studioBakPath = path.join(resDir, STUDIO_BACKUP_NAME);
  const legacyBakPath = path.join(resDir, 'app.asar.bak');

  const cur = inspectAsarState(asarPath);
  const sb = inspectAsarState(studioBakPath);
  const lb = inspectAsarState(legacyBakPath);

  if (!cur.exists) {
    throw new Error(`未找到 app.asar: ${asarPath}`);
  }

  if (cur.isClean) {
    if (sb.exists && sb.isClean && sb.version === cur.version) {
      if (!quiet) {
        console.log(`  ${C.green}✔${C.reset} 校验通过：备份版本与当前客户端一致 (v${cur.version})`);
      }
      return { cleanBasePath: studioBakPath, appVersion: cur.version, updatedFromVersion: null };
    }

    const prevVer = sb.exists ? sb.version : null;
    fs.copyFileSync(asarPath, studioBakPath);
    if (!quiet) {
      if (prevVer && prevVer !== cur.version) {
        console.log(
          `  ${C.yellow}↻${C.reset} 检测到 Antigravity 官方已升级 (${C.dim}v${prevVer}${C.reset} → ${C.green}${C.bold}v${cur.version}${C.reset})，已自动刷新纯净备份！`
        );
      } else {
        console.log(`  ${C.green}✔${C.reset} 已创建 v${cur.version} 官方纯净备份: ${STUDIO_BACKUP_NAME}`);
      }
    }
    return { cleanBasePath: studioBakPath, appVersion: cur.version, updatedFromVersion: prevVer };
  }

  if (sb.exists && sb.isClean && sb.version === cur.version) {
    if (!quiet) {
      console.log(`  ${C.green}✔${C.reset} 使用版本匹配的纯净备份: ${STUDIO_BACKUP_NAME} (v${sb.version})`);
    }
    return { cleanBasePath: studioBakPath, appVersion: cur.version, updatedFromVersion: null };
  }

  if (lb.exists && lb.isClean && lb.version === cur.version) {
    fs.copyFileSync(legacyBakPath, studioBakPath);
    if (!quiet) {
      console.log(`  ${C.green}✔${C.reset} 从匹配的 app.asar.bak 同步纯净备份: ${STUDIO_BACKUP_NAME} (v${lb.version})`);
    }
    return { cleanBasePath: studioBakPath, appVersion: cur.version, updatedFromVersion: null };
  }

  if (sb.exists && sb.version !== cur.version) {
    throw new Error(
      `备份版本 (v${sb.version}) 与当前 app.asar 版本 (v${cur.version}) 不一致，已拦截写入以防客户端降级损坏！`
    );
  }

  throw new Error('当前 app.asar 已包含其他补丁且未找到同版本纯净备份，请重新安装官方 Antigravity 后重试。');
}

function closeRunningAntigravity() {
  const platform = os.platform();
  try {
    if (platform === 'win32') {
      execSync('taskkill /IM Antigravity.exe /F', { stdio: 'ignore' });
      sleepMs(1500);
    } else if (platform === 'darwin') {
      execSync('osascript -e \'quit app "Antigravity"\'', { stdio: 'ignore' });
      sleepMs(1500);
    } else {
      execSync('pkill -f antigravity || true', { stdio: 'ignore' });
      sleepMs(1500);
    }
    return true;
  } catch {
    return false;
  }
}

function applyRuleMap(cleanBasePath, ruleMap, replacements) {
  let count = 0;
  for (const [relFile, rules] of Object.entries(ruleMap)) {
    const existing = replacements.get(relFile) || readFileFromAsar(cleanBasePath, relFile);
    if (!existing) continue;
    let text = existing.toString('utf8');
    let changed = false;
    for (const [findStr, repStr] of rules) {
      if (text.includes(findStr)) {
        text = text.split(findStr).join(repStr);
        changed = true;
        count++;
      }
    }
    if (changed) {
      replacements.set(relFile, Buffer.from(text, 'utf8'));
    }
  }
  return count;
}

export function performInstall(resDir, options = {}) {
  const themeId = options.themeId || 'aurora-obsidian';
  const language = options.language === 'en' ? 'en' : 'zh-CN';
  const macOSMode = options.macOSMode !== false;
  const includeNative = options.includeNative !== false;
  const forceClose = Boolean(options.forceClose);
  const waitPid = options.waitPid || null;
  const quiet = Boolean(options.quiet);
  const repoSlug = resolveRepoSlug(__dirname, options.repoSlug);

  if (waitPid) {
    waitForPidExit(waitPid, 20000);
  }

  const asarPath = path.join(resDir, 'app.asar');
  const { cleanBasePath, appVersion, updatedFromVersion } = resolveVersionSafeCleanBackup(resDir, { quiet });

  const { snippet, stats } = buildPreloadSnippet({ themeId, language, macOSMode });
  if (!quiet) {
    console.log(
      `  ${C.cyan}→${C.reset} 构建 v${STUDIO_VERSION} 视觉重构引擎: ${stats.themes} 套主题 · ${stats.wallpapers} 套壁纸 · ${stats.exactStrings} 条词典 (${(
        stats.bytes / 1024
      ).toFixed(1)} KB)`
    );
  }

  const replacements = new Map();
  for (const targetPreload of ['dist/preload.js', 'dist/ideInstall/wizardPreload.js']) {
    const origBuf = readFileFromAsar(cleanBasePath, targetPreload);
    if (origBuf) {
      replacements.set(targetPreload, Buffer.concat([origBuf, Buffer.from('\n' + snippet, 'utf8')]));
    }
  }

  const chromeCount = applyRuleMap(cleanBasePath, WINDOW_CHROME_PATCHES, replacements);
  const nativeCount = includeNative ? applyRuleMap(cleanBasePath, NATIVE_FILE_PATCHES, replacements) : 0;

  const tmpAsarPath = path.join(resDir, `app.asar.studio-tmp-${process.pid}-${Date.now()}`);
  patchAsar(cleanBasePath, tmpAsarPath, replacements);

  if (forceClose) {
    if (!quiet) console.log(`  ${C.yellow}→${C.reset} 正在关闭运行中的 Antigravity...`);
    closeRunningAntigravity();
  }

  try {
    copyFileWithRetry(tmpAsarPath, asarPath, waitPid || forceClose ? 18 : 2, 400);
    fs.unlinkSync(tmpAsarPath);
  } catch (err) {
    try { fs.unlinkSync(tmpAsarPath); } catch {}
    throw err;
  }

  writeStudioMeta(resDir, {
    appVersion,
    studioVersion: STUDIO_VERSION,
    repoSlug,
    studioDir: __dirname,
    nodePath: process.execPath,
    backupFile: STUDIO_BACKUP_NAME,
    backupSize: fs.statSync(cleanBasePath).size,
    backupSha256: computeFileSha256(cleanBasePath),
    updatedFromVersion,
    installedAt: new Date().toISOString(),
  });

  return { appVersion, updatedFromVersion, replacementsCount: replacements.size, chromeCount, nativeCount, stats };
}

export function performRestore(resDir, { forceClose = false } = {}) {
  const asarPath = path.join(resDir, 'app.asar');
  const studioBakPath = path.join(resDir, STUDIO_BACKUP_NAME);
  const legacyBakPath = path.join(resDir, 'app.asar.bak');

  const cur = inspectAsarState(asarPath);
  if (cur.exists && cur.isClean) {
    return { alreadyClean: true, version: cur.version };
  }

  const candidates = [studioBakPath, legacyBakPath];
  let matchedBak = null;
  let mismatchedVer = null;

  for (const cand of candidates) {
    const st = inspectAsarState(cand);
    if (!st.exists || !st.isClean) continue;
    if (st.version === cur.version) {
      matchedBak = cand;
      break;
    }
    mismatchedVer = st.version;
  }

  if (!matchedBak) {
    if (mismatchedVer) {
      throw new Error(
        `检测到备份版本 (v${mismatchedVer}) 与当前客户端版本 (v${cur.version}) 不匹配，已拒绝覆盖以保护新版客户端！`
      );
    }
    throw new Error('未找到同版本的官方原版备份文件。');
  }

  if (forceClose) closeRunningAntigravity();
  copyFileWithRetry(matchedBak, asarPath, forceClose ? 12 : 2, 400);
  return { alreadyClean: false, version: cur.version, restoredFrom: path.basename(matchedBak) };
}

function printStatusSummary(resDir, repoSlug) {
  if (!resDir) {
    console.log(`  📂 客户端目录 : ${C.red}未自动检测到（启动时可通过 --path 指定）${C.reset}`);
    return;
  }
  const asarPath = path.join(resDir, 'app.asar');
  const studioBak = path.join(resDir, STUDIO_BACKUP_NAME);
  const meta = readStudioMeta(resDir);
  const cur = inspectAsarState(asarPath);
  const sb = inspectAsarState(studioBak);

  console.log(`  客户端目录 : ${C.cyan}${resDir}${C.reset}`);
  console.log(`  客户端版本 : ${C.bold}Antigravity v${cur.version}${C.reset}`);
  console.log(
    `  当前状态   : ${
      cur.hasStudio
        ? `${C.green}已激活 Antigravity Studio v${cur.studioVersion || STUDIO_VERSION}${C.reset}`
        : cur.isClean && sb.exists && sb.version !== cur.version
          ? `${C.yellow}官方刚升级至 v${cur.version}（选 [1] 或 [4] 即可一键恢复美化与汉化）${C.reset}`
          : cur.hasThirdParty
            ? `${C.yellow}检测到其他第三方补丁${C.reset}`
            : `${C.dim}官方纯净原版（未注入）${C.reset}`
    }`
  );
  if (sb.exists) {
    const matchTag =
      sb.version === cur.version
        ? `${C.green}版本一致 v${sb.version}${C.reset}`
        : `${C.yellow}旧备份 v${sb.version}（安装时自动刷新为 v${cur.version}）${C.reset}`;
    console.log(
      `  纯净备份   : ${C.green}${STUDIO_BACKUP_NAME}${C.reset} (${(sb.size / 1024 / 1024).toFixed(1)} MB · ${matchTag})`
    );
  } else {
    console.log(`  纯净备份   : ${C.dim}尚未创建（首次安装时自动生成）${C.reset}`);
  }
  console.log(`  开源仓库   : ${C.cyan}https://github.com/${repoSlug}${C.reset}`);
  if (meta && meta.installedAt) {
    console.log(`  最近注入   : ${C.dim}${meta.installedAt}${C.reset}`);
  }
}

function printThemesList() {
  console.log(`\n${C.bold}  内置架构级主题套装 (${THEME_PRESETS.length} 套深/浅重构风格 + 原版默认):${C.reset}\n`);
  for (const t of THEME_PRESETS) {
    const modeTag = t.mode === 'dark' ? `${C.magenta}深色${C.reset}` : `${C.yellow}浅色${C.reset}`;
    console.log(`  ${C.cyan}${t.id.padEnd(20)}${C.reset} ${C.bold}${t.name}${C.reset} (${t.nameEn})  [${modeTag} · ${t.tag}]`);
    console.log(`  ${' '.repeat(20)} ${C.dim}${t.description}${C.reset}\n`);
  }
}

function openBrowserPreview() {
  const htmlPath = path.join(__dirname, 'preview', 'showcase.html');
  if (!fs.existsSync(htmlPath)) {
    console.log(`\n  ${C.red}✖ 未找到预览文件: ${htmlPath}${C.reset}\n`);
    return false;
  }
  console.log(`\n  ${C.cyan}→${C.reset} 正在默认浏览器中打开交互式预览页:\n    ${htmlPath}\n`);
  const platform = os.platform();
  if (platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', htmlPath], { detached: true, stdio: 'ignore' }).unref();
  } else if (platform === 'darwin') {
    spawn('open', [htmlPath], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('xdg-open', [htmlPath], { detached: true, stdio: 'ignore' }).unref();
  }
  return true;
}

/**
 * Unified Interactive Console Menu (Default entry when double-clicking launcher or running `node cli.mjs`)
 */
async function cmdMenu(flags) {
  if (process.stdout.isTTY) {
    process.stdout.write(`\x1b]0;Antigravity Studio v${STUDIO_VERSION} - 统一管理控制台\x07`);
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  let customPath = flags.path || null;
  const repoSlug = resolveRepoSlug(__dirname, flags.repo);

  const pause = async (msg = '按回车键返回主菜单...') => {
    await rl.question(`\n  ${C.dim}${msg}${C.reset}`);
  };

  const ensureResDirInteractive = async () => {
    let dir = detectResourcesDir(customPath);
    if (dir) return dir;
    console.log(`\n  ${C.yellow}⚠ 未在默认路径找到 Antigravity 安装目录。${C.reset}`);
    const input = (await rl.question(`  请输入 Antigravity 安装目录路径（直接回车取消）: `)).trim().replace(/^["']|["']$/g, '');
    if (!input) return null;
    dir = detectResourcesDir(input);
    if (!dir) {
      console.log(`  ${C.red}✖ 在该路径下未找到 resources/app.asar，请确认路径后重试。${C.reset}`);
      return null;
    }
    customPath = dir;
    return dir;
  };

  const runInstallInteractive = async ({ language = 'zh-CN' } = {}) => {
    const resDir = await ensureResDirInteractive();
    if (!resDir) return;
    console.log('');
    try {
      const res = performInstall(resDir, { language, forceClose: false, repoSlug });
      console.log(
        `\n  ${C.green}${C.bold}✔ 安装成功！(Antigravity Studio v${STUDIO_VERSION} → 客户端 v${res.appVersion})${C.reset}\n` +
          `  • 应用内按 ${C.bold}Alt+S${C.reset} 或 ${C.bold}Ctrl+Shift+T${C.reset} 打开控制中心（右上角亦可在线检查更新）\n` +
          `  • 应用内按 ${C.bold}Ctrl+Shift+L${C.reset} 实时秒切 简体中文 / English`
      );
    } catch (err) {
      if (err.code === 'EBUSY' || err.code === 'EPERM' || err.code === 'EACCES') {
        const ans = (
          await rl.question(
            `\n  ${C.yellow}⚠ 检测到 Antigravity 正在运行并占用文件，是否自动关闭并重新启动完成注入？(Y/n): ${C.reset}`
          )
        ).trim().toLowerCase();
        if (ans === '' || ans === 'y' || ans === 'yes') {
          try {
            const res = performInstall(resDir, { language, forceClose: true, repoSlug });
            launchAntigravityApp(resDir);
            console.log(
              `\n  ${C.green}${C.bold}✔ 已自动重启客户端并完成 v${STUDIO_VERSION} 注入 (客户端 v${res.appVersion})！${C.reset}`
            );
          } catch (e2) {
            console.log(`\n  ${C.red}✖ 安装失败: ${e2.message}${C.reset}`);
          }
        }
      } else {
        console.log(`\n  ${C.red}✖ 安装失败: ${err.message}${C.reset}`);
      }
    }
  };

  try {
    if (process.stdout.isTTY) {
      process.stdout.write(`\x1b]0;Antigravity Studio v${STUDIO_VERSION} - 统一管理控制台\x07`);
    }
    while (true) {
      if (process.stdout.isTTY) {
        console.clear();
      }
      banner('统一交互式管理控制台（安装 · 检测更新 · 在线升级 · 自愈 · 还原）');
      const resDir = detectResourcesDir(customPath);
      printStatusSummary(resDir, repoSlug);
      console.log(`${C.dim}  ────────────────────────────────────────────────────────────────────────${C.reset}`);
      console.log(`
  ${C.bold}请选择要执行的操作（输入数字后按回车）:${C.reset}

    ${C.cyan}[1]${C.reset} 一键安装 / 重新注入（8套主题 + 模拟 macOS + 全界面中文汉化）
    ${C.cyan}[2]${C.reset} 仅安装主题美化与 macOS 模式（保持原版 English 英文界面）
    ${C.cyan}[3]${C.reset} 检测 GitHub 更新 & 一键拉取升级插件
    ${C.cyan}[4]${C.reset} 极速自检并启动 Antigravity（官方更新冲掉补丁后秒级自动修复）
    ${C.cyan}[5]${C.reset} 查看全部内置深/浅主题列表
    ${C.cyan}[6]${C.reset} 在浏览器中打开交互式效果预览页
    ${C.cyan}[7]${C.reset} 一键无损还原为 Antigravity 官方纯净原版
    ${C.cyan}[0]${C.reset} 退出控制台
`);

      const choice = (await rl.question(`  ${C.cyan}❯ 请输入选项 [0-7]: ${C.reset}`)).trim().toLowerCase();

      if (choice === '0' || choice === 'q' || choice === 'exit') {
        console.log(`\n  ${C.dim}已退出 Antigravity Studio 控制台。${C.reset}\n`);
        break;
      }

      switch (choice) {
        case '1': {
          await runInstallInteractive({ language: 'zh-CN' });
          await pause();
          break;
        }
        case '2': {
          await runInstallInteractive({ language: 'en' });
          await pause();
          break;
        }
        case '3': {
          console.log(`\n  ${C.cyan}→${C.reset} 正在连接 GitHub (${C.bold}${repoSlug}${C.reset}) 检测最新版本...`);
          const info = await checkRemoteUpdate({
            currentVersion: STUDIO_VERSION,
            studioDir: __dirname,
            repoSlug,
          });
          if (!info.ok) {
            console.log(`  ${C.yellow}⚠ ${info.message}${C.reset}`);
            await pause();
            break;
          }
          console.log(`  • 本地当前版本: ${C.bold}v${info.currentVersion}${C.reset}`);
          console.log(
            `  • 远程最新版本: ${
              info.hasUpdate
                ? `${C.green}${C.bold}v${info.remoteVersion} (发现新版本!)${C.reset}`
                : `${C.green}v${info.remoteVersion} (已是最新)${C.reset}`
            }`
          );
          if (info.latestCommit) {
            console.log(`  • 远端最近提交: ${C.dim}[${info.latestCommit.sha}] ${info.latestCommit.summary}${C.reset}`);
          }

          let shouldPull = false;
          if (info.hasUpdate) {
            const ans = (
              await rl.question(`\n  ${C.green}🎉 是否立即从 GitHub 拉取 v${info.remoteVersion} 并自动升级生效？(Y/n): ${C.reset}`)
            ).trim().toLowerCase();
            shouldPull = ans === '' || ans === 'y' || ans === 'yes';
          } else {
            const ans = (
              await rl.question(`\n  ${C.dim}当前已是最新版本。是否仍要强制从 GitHub 重新同步最新提交？(y/N): ${C.reset}`)
            ).trim().toLowerCase();
            shouldPull = ans === 'y' || ans === 'yes';
          }

          if (shouldPull) {
            try {
              console.log(`  ${C.cyan}→${C.reset} 正在从 GitHub 拉取最新源码...`);
              const dl = await downloadStudioUpdate({ studioDir: __dirname, repoSlug });
              console.log(
                `  ${C.green}✔${C.reset} 已通过 ${dl.method === 'git' ? 'Git Pull' : 'GitHub 压缩包直连'} 更新至 ${C.bold}v${dl.updatedVersion}${C.reset}！正在重新注入客户端...`
              );
              const targetDir = detectResourcesDir(customPath);
              const installArgs = [path.join(__dirname, 'cli.mjs'), 'install'];
              if (targetDir) installArgs.push('--path', targetDir);
              let run = spawnSync(process.execPath, installArgs, { cwd: __dirname, stdio: 'inherit' });
              if (run.status === 2) {
                const closeAns = (
                  await rl.question(`\n  ${C.yellow}⚠ 客户端正在运行，是否自动重启客户端完成新版本生效？(Y/n): ${C.reset}`)
                ).trim().toLowerCase();
                if (closeAns === '' || closeAns === 'y' || closeAns === 'yes') {
                  spawnSync(process.execPath, [...installArgs, '--force-close', '--launch'], {
                    cwd: __dirname,
                    stdio: 'inherit',
                  });
                }
              }
            } catch (err) {
              console.log(`\n  ${C.red}✖ 在线升级失败: ${err.message}${C.reset}`);
            }
          }
          await pause();
          break;
        }
        case '4': {
          const targetDir = await ensureResDirInteractive();
          if (targetDir) {
            const cur = inspectAsarState(path.join(targetDir, 'app.asar'));
            if (cur.hasStudio && cur.studioVersion === STUDIO_VERSION) {
              console.log(`\n  ${C.green}✔ Antigravity Studio v${cur.studioVersion} 状态完好，正在直接启动客户端...${C.reset}`);
              launchAntigravityApp(targetDir);
            } else {
              console.log(`\n  ${C.yellow}↻ 检测到补丁未激活或官方刚完成版本升级 (v${cur.version})，正在自动修复并启动...${C.reset}`);
              try {
                try {
                  performInstall(targetDir, { forceClose: false, repoSlug });
                } catch (e) {
                  if (e.code === 'EBUSY' || e.code === 'EPERM') {
                    performInstall(targetDir, { forceClose: true, repoSlug });
                  } else {
                    throw e;
                  }
                }
                launchAntigravityApp(targetDir);
                console.log(`  ${C.green}${C.bold}✔ 自动修复完成并已启动 Antigravity！${C.reset}`);
              } catch (err) {
                console.log(`  ${C.red}✖ 自动修复失败: ${err.message}${C.reset}`);
              }
            }
          }
          await pause();
          break;
        }
        case '5': {
          printThemesList();
          await pause();
          break;
        }
        case '6': {
          openBrowserPreview();
          await pause();
          break;
        }
        case '7': {
          const targetDir = await ensureResDirInteractive();
          if (targetDir) {
            try {
              const res = performRestore(targetDir, { forceClose: false });
              if (res.alreadyClean) {
                console.log(`\n  ${C.green}✔ 当前已是官方纯净原版 (v${res.version})，无需还原。${C.reset}`);
              } else {
                console.log(`\n  ${C.green}${C.bold}✔ 已从 ${res.restoredFrom} 无损还原为官方纯净原版 (v${res.version})！${C.reset}`);
              }
            } catch (err) {
              if (err.code === 'EBUSY' || err.code === 'EPERM' || err.code === 'EACCES') {
                const ans = (
                  await rl.question(
                    `\n  ${C.yellow}⚠ Antigravity 正在运行并占用文件，是否自动关闭软件完成原版还原？(Y/n): ${C.reset}`
                  )
                ).trim().toLowerCase();
                if (ans === '' || ans === 'y' || ans === 'yes') {
                  try {
                    const res = performRestore(targetDir, { forceClose: true });
                    console.log(`\n  ${C.green}${C.bold}✔ 已无损还原官方纯净原版 (v${res.version})！${C.reset}`);
                  } catch (e2) {
                    console.log(`\n  ${C.red}✖ 还原失败: ${e2.message}${C.reset}`);
                  }
                }
              } else {
                console.log(`\n  ${C.red}✖ 还原中止: ${err.message}${C.reset}`);
              }
            }
          }
          await pause();
          break;
        }
        default: {
          console.log(`\n  ${C.yellow}请输入有效的数字选项 (0 - 7)。${C.reset}`);
          sleepMs(900);
          break;
        }
      }
    }
  } finally {
    rl.close();
  }
}

// ─── Non-Interactive CLI Subcommands (For CI, Automation & In-App Updater) ───

function cmdThemes() {
  banner();
  printThemesList();
}

function cmdStatus(flags) {
  const resDir = detectResourcesDir(flags.path);
  const repoSlug = resolveRepoSlug(__dirname, flags.repo);
  if (flags.json) {
    if (!resDir) {
      console.log(JSON.stringify({ exists: false, repoSlug }));
      return;
    }
    const cur = inspectAsarState(path.join(resDir, 'app.asar'));
    const sb = inspectAsarState(path.join(resDir, STUDIO_BACKUP_NAME));
    console.log(
      JSON.stringify({
        exists: Boolean(cur.exists),
        resDir,
        appVersion: cur.version || 'unknown',
        hasStudio: Boolean(cur.hasStudio),
        studioVersion: cur.studioVersion || STUDIO_VERSION,
        backupExists: Boolean(sb.exists),
        backupMatches: Boolean(sb.exists && sb.version === cur.version),
        repoSlug,
      })
    );
    return;
  }
  banner();
  if (!resDir) {
    console.log(`${C.red}✖ 未找到 Antigravity 安装目录。请通过 --path 指定路径。${C.reset}\n`);
    process.exit(1);
  }
  console.log('');
  printStatusSummary(resDir, repoSlug);
  console.log('');
}

function cmdInstall(flags) {
  const quiet = Boolean(flags.quiet);
  if (!quiet) banner();
  const resDir = detectResourcesDir(flags.path);
  if (!resDir) {
    if (!quiet) {
      console.log(`${C.red}✖ 未自动检测到 Antigravity 安装目录。${C.reset}`);
      console.log(`  请使用: ${C.cyan}node cli.mjs install --path "<Antigravity安装目录>"${C.reset}\n`);
    }
    process.exit(1);
  }

  const themeId = flags.theme || 'aurora-obsidian';
  if (themeId !== 'original' && !THEME_PRESETS.some((t) => t.id === themeId)) {
    console.log(`${C.red}✖ 未知主题 ID: ${themeId}${C.reset}。运行 ${C.cyan}node cli.mjs themes${C.reset} 查看全部主题。\n`);
    process.exit(1);
  }

  if (!quiet) console.log(`\n  ${C.cyan}→${C.reset} 目标目录: ${resDir}`);

  try {
    const res = performInstall(resDir, {
      themeId,
      language: flags.lang,
      macOSMode: !flags['no-macos'],
      includeNative: !flags['no-native'],
      forceClose: Boolean(flags['force-close']),
      waitPid: flags['wait-pid'] || null,
      repoSlug: flags.repo,
      quiet,
    });

    if (!quiet) {
      console.log(
        `  ${C.green}✔${C.reset} ASAR 构建完成（注入 ${res.replacementsCount} 个模块 · 零重启 macOS 窗口栏/热更新钩子 ${res.chromeCount} 处 · 原生菜单/托盘汉化 ${res.nativeCount} 处）`
      );
      console.log(
        `\n${C.green}${C.bold}  ✔ Antigravity Studio v${STUDIO_VERSION} 安装成功！(适配客户端 v${res.appVersion})${C.reset}\n` +
          `  • 应用内按 ${C.bold}Alt+S${C.reset} 或 ${C.bold}Ctrl+Shift+T${C.reset} 随时打开控制中心（支持应用内一键检测更新）\n` +
          `  • 应用内按 ${C.bold}Ctrl+Shift+L${C.reset} 随时一键秒切 简体中文 / English\n`
      );
    }

    if (flags.launch) {
      launchAntigravityApp(resDir);
    }
  } catch (err) {
    if (err.code === 'EBUSY' || err.code === 'EPERM' || err.code === 'EACCES') {
      if (!quiet) {
        console.log(
          `\n${C.yellow}⚠ 无法写入 app.asar：Antigravity 当前正在运行并占用文件。${C.reset}\n` +
            `  1. 先退出 Antigravity，再运行: ${C.cyan}node cli.mjs install${C.reset}\n` +
            `  2. 或自动重启安装: ${C.cyan}node cli.mjs install --force-close --launch${C.reset}\n`
        );
      }
      process.exit(2);
    }
    if (!quiet) console.log(`\n${C.red}✖ 安装失败: ${err.message}${C.reset}\n`);
    process.exit(1);
  }
}

async function cmdCheckUpdate(flags) {
  if (!flags.json) banner();
  const repoSlug = resolveRepoSlug(__dirname, flags.repo);
  if (!flags.json) {
    console.log(`\n  ${C.cyan}→${C.reset} 正在连接 GitHub 检测更新 (${C.bold}${repoSlug}${C.reset})...`);
  }

  const info = await checkRemoteUpdate({
    currentVersion: STUDIO_VERSION,
    studioDir: __dirname,
    repoSlug,
  });

  if (flags.json) {
    console.log(JSON.stringify(info, null, 2));
    return;
  }

  if (!info.ok) {
    console.log(`  ${C.yellow}⚠ ${info.message}${C.reset}`);
    console.log(`  本地版本: ${C.bold}v${STUDIO_VERSION}${C.reset} | 仓库地址: ${C.cyan}${info.repoUrl}${C.reset}\n`);
    process.exit(info.notPublishedYet ? 0 : 1);
  }

  console.log(`  本地版本: ${C.bold}v${info.currentVersion}${C.reset}`);
  console.log(
    `  远程版本: ${info.hasUpdate ? `${C.green}${C.bold}v${info.remoteVersion} (发现新版本!)${C.reset}` : `${C.green}v${info.remoteVersion}${C.reset}`}`
  );
  if (info.latestCommit) {
    console.log(`  最近提交: ${C.dim}[${info.latestCommit.sha}] ${info.latestCommit.summary}${C.reset}`);
  }

  if (info.hasUpdate) {
    console.log(
      `\n  ${C.green}🚀 检测到新版本 v${info.remoteVersion}！运行 ${C.cyan}node cli.mjs update${C.reset} 或打开控制台选 [3] 即可一键升级！${C.reset}\n`
    );
  } else {
    console.log(`\n  ${C.green}✔ 当前已是最新版本 (v${info.currentVersion})，无需更新。${C.reset}\n`);
  }
}

async function cmdFetchUpdate(flags) {
  const res = await downloadStudioUpdate({
    studioDir: __dirname,
    repoSlug: flags.repo,
  });
  console.log(JSON.stringify({ ok: true, ...res }));
}

async function cmdUpdate(flags) {
  banner();
  const repoSlug = resolveRepoSlug(__dirname, flags.repo);
  console.log(`\n  ${C.cyan}→${C.reset} 正在从 GitHub (${C.bold}${repoSlug}${C.reset}) 检查更新...`);

  const info = await checkRemoteUpdate({
    currentVersion: STUDIO_VERSION,
    studioDir: __dirname,
    repoSlug,
  });

  if (!info.ok) {
    console.log(`\n  ${C.yellow}⚠ ${info.message}${C.reset}\n`);
    process.exit(1);
  }

  if (!info.hasUpdate && !flags.force) {
    console.log(`  ${C.green}✔ 插件源码已是最新版本 (v${STUDIO_VERSION})。${C.reset}`);
    const resDir = detectResourcesDir(flags.path);
    if (resDir) {
      const cur = inspectAsarState(path.join(resDir, 'app.asar'));
      if (!cur.hasStudio || cur.studioVersion !== STUDIO_VERSION) {
        console.log(`  ${C.yellow}↻ 检测到客户端尚未应用 v${STUDIO_VERSION} 补丁，正在自动同步注入...${C.reset}`);
        cmdInstall({ ...flags, quiet: false });
        return;
      }
    }
    console.log(`  ${C.dim}（如需强制重新拉取远端最新提交，可追加 --force 参数）${C.reset}\n`);
    return;
  }

  console.log(
    `  ${C.cyan}→${C.reset} 正在拉取最新版本 ${C.green}${C.bold}v${info.remoteVersion}${C.reset}` +
      (info.latestCommit ? ` ${C.dim}(${info.latestCommit.sha}: ${info.latestCommit.summary})${C.reset}` : '') +
      ` ...`
  );

  try {
    const dl = await downloadStudioUpdate({
      studioDir: __dirname,
      repoSlug,
    });
    console.log(
      `  ${C.green}✔${C.reset} 源码已通过 ${dl.method === 'git' ? 'Git Pull' : 'GitHub 压缩包直连'} 升级至 ${C.bold}v${dl.updatedVersion}${C.reset}！`
    );

    const childArgs = [path.join(__dirname, 'cli.mjs'), 'install'];
    if (flags.path) childArgs.push('--path', flags.path);
    if (flags['force-close']) childArgs.push('--force-close');
    if (flags.launch) childArgs.push('--launch');

    let run = spawnSync(process.execPath, childArgs, { cwd: __dirname, stdio: 'inherit' });
    if (run.status === 2 && !flags['force-close']) {
      console.log(`  ${C.yellow}↻ 检测到 Antigravity 正在运行，正在自动重启客户端以完成新版本注入...${C.reset}`);
      run = spawnSync(process.execPath, [...childArgs, '--force-close', '--launch'], {
        cwd: __dirname,
        stdio: 'inherit',
      });
    }
    process.exit(run.status || 0);
  } catch (err) {
    console.log(`\n${C.red}✖ 更新失败: ${err.message}${C.reset}\n`);
    process.exit(1);
  }
}

function cmdEnsure(flags) {
  const resDir = detectResourcesDir(flags.path);
  if (!resDir) {
    console.log(`${C.red}✖ 未找到 Antigravity 安装目录。${C.reset}`);
    process.exit(1);
  }

  const asarPath = path.join(resDir, 'app.asar');
  const cur = inspectAsarState(asarPath);

  if (cur.hasStudio && cur.studioVersion === STUDIO_VERSION) {
    console.log(`${C.green}✔ Antigravity Studio v${cur.studioVersion} 状态完好 (客户端 v${cur.version})，无需重装。${C.reset}`);
    if (flags.launch) {
      launchAntigravityApp(resDir);
    }
    return;
  }

  banner();
  console.log(`\n  ${C.yellow}↻ 检测到美化/汉化未激活或客户端刚完成官方升级 (v${cur.version})，正在自动自愈恢复...${C.reset}`);

  try {
    try {
      performInstall(resDir, { forceClose: false });
    } catch (err) {
      if (err.code === 'EBUSY' || err.code === 'EPERM') {
        performInstall(resDir, { forceClose: true });
      } else {
        throw err;
      }
    }
    console.log(`${C.green}${C.bold}  ✔ 自动恢复完成！所有你之前的主题、壁纸与偏好设置均已完整保留。${C.reset}\n`);
    if (flags.launch) {
      launchAntigravityApp(resDir);
    }
  } catch (err) {
    console.log(`${C.red}✖ 自动恢复失败: ${err.message}${C.reset}\n`);
    process.exit(1);
  }
}

function cmdRestore(flags) {
  banner();
  const resDir = detectResourcesDir(flags.path);
  if (!resDir) {
    console.log(`${C.red}✖ 未找到 Antigravity 安装目录。${C.reset}\n`);
    process.exit(1);
  }

  try {
    const res = performRestore(resDir, { forceClose: Boolean(flags['force-close']) });
    if (res.alreadyClean) {
      console.log(`\n${C.green}  ✔ 当前已经是官方纯净原版 (v${res.version})，无需还原。${C.reset}\n`);
    } else {
      console.log(`\n${C.green}${C.bold}  ✔ 已从 ${res.restoredFrom} 无损还原官方原版 (v${res.version})！${C.reset}`);
      console.log(`  重启 Antigravity 即可生效。\n`);
    }
  } catch (err) {
    if (err.code === 'EBUSY' || err.code === 'EPERM') {
      console.log(`\n${C.yellow}⚠ app.asar 被占用，请先完全退出 Antigravity，或追加 --force-close 参数。${C.reset}\n`);
      process.exit(2);
    }
    console.log(`\n${C.red}✖ 还原中止: ${err.message}${C.reset}\n`);
    process.exit(1);
  }
}

function cmdPreview() {
  banner();
  if (!openBrowserPreview()) process.exit(1);
}

function cmdHelp() {
  banner();
  console.log(`
${C.bold}交互式总控制台（推荐）:${C.reset}
  node cli.mjs                  打开可视化菜单总窗口（安装、检测更新、一键升级、自愈启动、原版还原全集成）
  双击 ${C.cyan}Antigravity-Studio控制台.bat${C.reset} (Windows) 或 ${C.cyan}Antigravity-Studio.command${C.reset} (macOS/Linux)

${C.bold}自动化子命令:${C.reset}
  node cli.mjs ${C.cyan}install${C.reset}        一键安装美化重构 +  模拟 macOS + 全界面中文汉化
  node cli.mjs ${C.cyan}check-update${C.reset}   连接 GitHub 检测是否有新版本更新
  node cli.mjs ${C.cyan}update${C.reset}         从 GitHub 一键拉取最新词库/主题并自动重装生效
  node cli.mjs ${C.cyan}ensure${C.reset}         极速自检：官方更新冲掉补丁后自动刷新备份并重装（支持 --launch）
  node cli.mjs ${C.cyan}restore${C.reset}        安全校验版本后一键无损还原官方原版
  node cli.mjs ${C.cyan}status${C.reset}         查看当前安装路径、版本指纹与备份匹配状态
  node cli.mjs ${C.cyan}themes${C.reset}         列出所有内置深/浅架构主题
  node cli.mjs ${C.cyan}preview${C.reset}        在浏览器中打开独立交互式预览页

${C.bold}常用参数:${C.reset}
  --launch            配合 ensure / install / update 使用：完成后直接启动 Antigravity
  --force             配合 update 使用：即使版本号相同也强制同步远端最新提交
  --repo <owner/repo> 指定自定义或 Fork 的 GitHub 仓库（默认: ${DEFAULT_REPO_SLUG}）
  --theme <id>        指定默认主题（默认: aurora-obsidian）
  --lang <zh-CN|en>   指定默认语言（默认: zh-CN）
  --no-macos          默认保持 Windows 窗口栏（仍可在应用内随时开启  模式）
  --path <dir>        手动指定 Antigravity 安装目录
  --force-close       写入前自动结束运行中的 Antigravity 进程
`);
}

function cmdGui(flags) {
  if (os.platform() === 'win32') {
    try {
      if (launchDesktopGuiConsole()) {
        return;
      }
    } catch {}
  }
  void cmdMenu(flags);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { cmd, flags } = parseArgs(process.argv.slice(2));
  if (flags.help || flags.h) {
    cmdHelp();
  } else {
    switch (cmd) {
      case 'gui': cmdGui(flags); break;
      case 'menu':
      case 'tui': void cmdMenu(flags); break;
      case 'install': cmdInstall(flags); break;
      case 'check-update': void cmdCheckUpdate(flags); break;
      case 'fetch-update': void cmdFetchUpdate(flags); break;
      case 'update': void cmdUpdate(flags); break;
      case 'ensure': cmdEnsure(flags); break;
      case 'restore': cmdRestore(flags); break;
      case 'status': cmdStatus(flags); break;
      case 'themes': cmdThemes(); break;
      case 'preview': cmdPreview(); break;
      case 'help': cmdHelp(); break;
      default: cmdHelp(); break;
    }
  }
}
