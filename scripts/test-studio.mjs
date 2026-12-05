/**
 * Antigravity Studio v2.0 — Automated Self-Test Suite
 * Validates bundle compilation, JS syntax, i18n safety, macOS window chrome patch,
 * and pure-JS ASAR surgical round-trip integrity.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildPreloadSnippet, MARKER_START } from './build-bundle.mjs';
import { readFileFromAsar, patchAsar } from './asar.mjs';
import { createI18nEngine } from '../src/runtime/i18n-engine.mjs';
import { DICT_CORE } from '../src/i18n/dict-core.mjs';
import { DICT_SETTINGS } from '../src/i18n/dict-settings.mjs';
import { DICT_PANELS } from '../src/i18n/dict-panels.mjs';
import { DICT_SHORTCUTS } from '../src/i18n/dict-shortcuts.mjs';
import { DICT_EXTRA } from '../src/i18n/dict-models-extra.mjs';
import { DICT_COMPLETE } from '../src/i18n/dict-complete.mjs';
import { DICT_JSX_EXTRA } from '../src/i18n/dict-jsx-extra.mjs';
import { DYNAMIC_PATTERNS } from '../src/i18n/dict-patterns.mjs';
import { THEME_PRESETS, WALLPAPER_PRESETS } from '../src/themes/presets.mjs';
import { WINDOW_CHROME_PATCHES, NATIVE_FILE_PATCHES } from '../src/i18n/native-patches.mjs';
import {
  STUDIO_BACKUP_NAME,
  STUDIO_META_NAME,
  inspectAsarState,
  resolveVersionSafeCleanBackup,
  performRestore,
} from '../cli.mjs';
import {
  compareVersions,
  resolveRepoSlug,
  parsePaxExtendedHeader,
  extractTarBuffer,
} from '../scripts/updater.mjs';
import { QR_IMAGE_PATH, APP_ICON_PATH, WPF_LAUNCHER_CSHARP, ensureGuiLauncherExe } from '../scripts/gui-launcher.mjs';

console.log('Running Antigravity Studio v2.0 self-tests...\n');

// 1. Validate bundle build & JS syntax
const { snippet, stats } = buildPreloadSnippet();
assert.ok(snippet.includes(MARKER_START), 'Snippet must include start marker');
assert.ok(snippet.includes('createMacOSChrome'), 'Snippet must include macOS chrome module');
assert.ok(stats.themes >= 6, 'Should include at least 6 themes');
assert.ok(stats.wallpapers >= 5, 'Should include built-in wallpaper presets');
assert.ok(stats.exactStrings >= 500, `Expected >=500 dictionary entries, got ${stats.exactStrings}`);
new Function(snippet);
console.log(
  `  [PASS] Bundle syntax & metrics (${stats.themes} themes, ${stats.wallpapers} wallpapers, ${stats.exactStrings} entries, ${(
    stats.bytes / 1024
  ).toFixed(1)} KB)`
);

// 2. Validate theme presets completeness
const requiredTokens = ['--background', '--foreground', '--primary', '--sidebar', '--card', '--border', '--shell'];
for (const preset of THEME_PRESETS) {
  for (const tok of requiredTokens) {
    assert.ok(preset.tokens[tok], `Theme ${preset.id} missing token ${tok}`);
  }
  assert.ok(preset.ambient && preset.ambient.composerGradient, `Theme ${preset.id} missing ambient craft tokens`);
  assert.ok(preset.defaultWallpaper, `Theme ${preset.id} must define a 1-to-1 defaultWallpaper`);
  const matchedWp = WALLPAPER_PRESETS.find((w) => w.id === preset.defaultWallpaper);
  assert.ok(matchedWp && matchedWp.css, `Theme ${preset.id} defaultWallpaper ${preset.defaultWallpaper} missing in WALLPAPER_PRESETS`);
  assert.equal(matchedWp.mode, preset.mode, `Theme ${preset.id} wallpaper mode must match theme mode`);
}
assert.ok(WALLPAPER_PRESETS.length >= 5, 'Should define wallpaper presets');
console.log(`  [PASS] All ${THEME_PRESETS.length} v2 architectural themes & ${WALLPAPER_PRESETS.length} wallpapers validated`);

// 3. Validate i18n exact + dynamic pattern translation + safety guards
const i18n = createI18nEngine({
  exactDict: { ...DICT_CORE, ...DICT_SETTINGS, ...DICT_PANELS, ...DICT_SHORTCUTS, ...DICT_EXTRA, ...DICT_COMPLETE, ...DICT_JSX_EXTRA },
  patterns: DYNAMIC_PATTERNS,
});
assert.equal(i18n.translateText('New Conversation'), '新建对话');
assert.equal(i18n.translateText('Window'), '窗口');
assert.equal(i18n.translateText('Reset Zoom'), '重置缩放');
assert.equal(i18n.translateText('Open Conversation Picker'), '打开对话选择器');
assert.equal(i18n.translateText('Seasonal touches'), '节日氛围彩蛋');
assert.equal(i18n.translateText('Local Checkout'), '本地检出');
assert.equal(i18n.translateText('Ask anything, @ to mention, / for actions'), '输入任何问题，@ 提及上下文，/ 执行操作');
assert.equal(i18n.translateText('Models & Usage'), '模型与用量');
assert.equal(i18n.translateText('Your plan: Google AI Ultra'), '当前套餐：Google AI Ultra');
assert.equal(
  i18n.translateText('You have used some of your weekly limit, it will fully refresh in 6 days, 5 hours.'),
  '已使用部分本周配额，将在 6 天 5 小时 后完全刷新。'
);
assert.equal(i18n.translateText('Show 5 More'), '展开其余 5 条');
assert.equal(i18n.translateText('Worked for 5m'), '已处理 5 分钟');
assert.equal(i18n.translateText('3/4 steps'), '第 3/4 步');
assert.equal(i18n.translateText('Review'), '审查变更');
assert.equal(i18n.translateText('% left'), '% 剩余');
assert.equal(i18n.translateText('Usage'), '配额用量');
assert.equal(i18n.translateText('Hide snow'), '关闭飘雪');
assert.equal(i18n.translateText('Interface Layout'), '界面布局模式');
assert.equal(i18n.translateText('Knowledge Work'), '知识办公模式');
assert.equal(i18n.translateText('Software Engineering'), '软件工程模式');
assert.equal(i18n.translateText('Send Immediately'), '立即发送');
assert.equal(i18n.translateText('Voice mode'), '语音模式');
assert.equal(i18n.translateText("How loud Antigravity's voice is."), '调节 Antigravity 语音播报的音量大小。');
assert.equal(i18n.translateText('Network secrets'), '网络密钥');
assert.equal(i18n.translateText('+ Add secret'), '+ 添加密钥');
assert.equal(i18n.translateText('Environment variables'), '环境变量');
assert.equal(i18n.translateText('+ Add variable'), '+ 添加变量');
assert.equal(i18n.translateText('Browser actuation rules'), '浏览器操控规则');
assert.equal(i18n.translateText('Files'), '文件');
const rawBaseCss = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/themes/base-polish.css'), 'utf8');
assert.ok(
  !/\[data-testid="conversation-list-sidebar"\]\s*>\s*:first-child\s*\{[^}]*padding-top/i.test(rawBaseCss),
  'Must never add padding-top to virtualized conversation-list-sidebar > :first-child!'
);
assert.equal(i18n.translateText('Change...'), '更改...');
assert.equal(i18n.translateText('  Settings  '), '  设置  ');
assert.equal(i18n.translateText('3 agents running'), '3 个智能体运行中');
assert.equal(i18n.translateText('5 files changed'), '共变更 5 个文件');
assert.equal(i18n.translateText('Thought for 4.2s'), '已思考 4.2 秒');
assert.equal(i18n.translateText('Step 2 of 6'), '第 2 / 6 步');
assert.equal(i18n.translateText('https://github.com/test'), null);
assert.equal(i18n.translateText('C:\\Users\\test\\file.txt'), null);
assert.equal(i18n.translateText('已经是中文'), null);
console.log('  [PASS] i18n exact match, dynamic patterns, and safety isolation');

// 4. Validate ASAR surgical patch round-trip (including dist/utils.js macOS window chrome patch)
const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
const resDir = path.join(localAppData, 'Programs', 'antigravity', 'resources');
const cleanBak = [
  path.join(resDir, 'app.asar.studio-orig.bak'),
  path.join(resDir, 'app.asar.bak'),
].find((p) => fs.existsSync(p));

if (cleanBak) {
  const tmpOut = path.join(os.tmpdir(), `agy-studio-v2-test-${Date.now()}.asar`);
  try {
    const origPreload = readFileFromAsar(cleanBak, 'dist/preload.js');
    assert.ok(origPreload && origPreload.length > 10000);

    const replacements = new Map();
    replacements.set('dist/preload.js', Buffer.concat([origPreload, Buffer.from('\n' + snippet, 'utf8')]));

    for (const map of [WINDOW_CHROME_PATCHES, NATIVE_FILE_PATCHES]) {
      for (const [relFile, rules] of Object.entries(map)) {
        const buf = replacements.get(relFile) || readFileFromAsar(cleanBak, relFile);
        assert.ok(buf, `Expected ${relFile} inside ASAR`);
        let txt = buf.toString('utf8');
        let matched = 0;
        for (const [findStr, repStr] of rules) {
          if (txt.includes(findStr)) {
            txt = txt.split(findStr).join(repStr);
            matched++;
          }
        }
        assert.ok(matched > 0, `Expected at least one rule match in ${relFile}`);
        new Function(txt); // Verify patched main-process file parses cleanly
        replacements.set(relFile, Buffer.from(txt, 'utf8'));
      }
    }

    const res = patchAsar(cleanBak, tmpOut, replacements);
    assert.ok(res.replacedCount >= 6, 'Should replace preload + utils + native files');

    const patchedPreload = readFileFromAsar(tmpOut, 'dist/preload.js').toString('utf8');
    assert.ok(patchedPreload.includes(MARKER_START));
    new Function(patchedPreload);

    const patchedUtils = readFileFromAsar(tmpOut, 'dist/utils.js').toString('utf8');
    assert.ok(
      patchedUtils.includes('const customWindowControls = !isSshWindow && !isMacOS();'),
      'dist/utils.js must enable DOM window controls for zero-restart macOS toggle'
    );

    const patchedIpc = readFileFromAsar(tmpOut, 'dist/ipcHandlers.js').toString('utf8');
    assert.ok(
      patchedIpc.includes('agy-studio:check-update') && patchedIpc.includes('agy-studio:apply-update'),
      'dist/ipcHandlers.js must register GitHub update check & self-update IPC handlers'
    );

    const origPkg = readFileFromAsar(cleanBak, 'package.json').toString('utf8');
    const newPkg = readFileFromAsar(tmpOut, 'package.json').toString('utf8');
    assert.equal(newPkg, origPkg);

    console.log(
      `  [PASS] ASAR surgical patch round-trip, dist/utils.js macOS chrome hook & merged preload syntax verified (${res.replacedCount} files patched)`
    );
  } finally {
    if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
  }
  // 5. Simulate Official Antigravity Auto-Update (2.38.0 -> 99.1.0) & Anti-Downgrade Guards!
  const sandboxDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-studio-upgrade-sim-'));
  try {
    const sbAsar = path.join(sandboxDir, 'app.asar');
    const sbBak = path.join(sandboxDir, STUDIO_BACKUP_NAME);

    // Step 5A: Copy clean 2.38.0 as initial app.asar & verify backup creation
    fs.copyFileSync(cleanBak, sbAsar);
    const initialVer = inspectAsarState(sbAsar).version;
    const r1 = resolveVersionSafeCleanBackup(sandboxDir, { quiet: true });
    assert.equal(r1.appVersion, initialVer);
    assert.equal(inspectAsarState(sbBak).version, initialVer);

    // Step 5B: Simulate official Antigravity updating app.asar to clean v99.1.0 while old backup is still v2.38.0!
    const origPkgJson = JSON.parse(readFileFromAsar(cleanBak, 'package.json').toString('utf8'));
    const upgradedPkgBuf = Buffer.from(JSON.stringify({ ...origPkgJson, version: '99.1.0' }, null, 2), 'utf8');
    const simUpgradeTmp = path.join(sandboxDir, 'upgraded-clean.asar');
    patchAsar(cleanBak, simUpgradeTmp, new Map([['package.json', upgradedPkgBuf]]));
    fs.copyFileSync(simUpgradeTmp, sbAsar);
    fs.unlinkSync(simUpgradeTmp);

    assert.equal(inspectAsarState(sbAsar).version, '99.1.0');
    assert.equal(inspectAsarState(sbAsar).isClean, true);
    assert.equal(inspectAsarState(sbBak).version, initialVer); // Old backup before auto-refresh!

    const r2 = resolveVersionSafeCleanBackup(sandboxDir, { quiet: true });
    assert.equal(r2.appVersion, '99.1.0', 'Must adopt newly updated v99.1.0 instead of downgrading!');
    assert.equal(r2.updatedFromVersion, initialVer, 'Must detect upgrade from previous version');
    assert.equal(inspectAsarState(sbBak).version, '99.1.0', 'Must refresh studio-orig.bak to v99.1.0!');

    // Step 5C: Restore on an already-clean v99.1.0 must be a safe no-op
    const resClean = performRestore(sandboxDir);
    assert.equal(resClean.alreadyClean, true);
    assert.equal(inspectAsarState(sbAsar).version, '99.1.0');

    // Step 5D: Mismatched backup version on patched ASAR must throw anti-downgrade error on restore!
    const origPl = readFileFromAsar(sbAsar, 'dist/preload.js');
    const patchedTmp = path.join(sandboxDir, 'patched-99.asar');
    patchAsar(sbAsar, patchedTmp, new Map([['dist/preload.js', Buffer.concat([origPl, Buffer.from('\n' + snippet)])]]));
    fs.copyFileSync(patchedTmp, sbAsar);
    fs.unlinkSync(patchedTmp);
    fs.copyFileSync(cleanBak, sbBak); // Force stale 2.38.0 backup under patched 99.1.0 app.asar
    assert.throws(
      () => performRestore(sandboxDir),
      /不匹配|拒绝覆盖/,
      'Must block restoring a stale older backup over a newer client!'
    );

    console.log('  [PASS] Official update auto-refresh (2.38 -> 99.1) & anti-downgrade restore guards verified');
  } finally {
    fs.rmSync(sandboxDir, { recursive: true, force: true });
  }
} else {
  console.log('  [SKIP] Local clean ASAR backup not found');
}

// 6. Validate GitHub Updater: Semver comparison, Repo Slug resolution & Pure-JS PAX UTF-8 Tar extractor!
assert.equal(compareVersions('2.9.0', '2.8.0'), 1);
assert.equal(compareVersions('v2.10.0', 'v2.9.9'), 1);
assert.equal(compareVersions('2.9.0', '2.9.0'), 0);
assert.equal(compareVersions('2.9.0-beta.1', '2.9.0'), -1);
assert.equal(resolveRepoSlug(null, 'ZF-BJ/antigravity-studio'), 'ZF-BJ/antigravity-studio');

// Build a synthetic POSIX tar buffer containing a PAX UTF-8 Chinese filename ("Antigravity-Studio控制台.bat") & traversal test
function makeTarBlock(name, typeChar, contentBuf) {
  const hdr = Buffer.alloc(512, 0);
  hdr.write(name.slice(0, 99), 0, 'utf8');
  hdr.write('0000644\0', 100, 'ascii');
  hdr.write(contentBuf.length.toString(8).padStart(11, '0') + '\0', 124, 'ascii');
  hdr[156] = typeChar.charCodeAt(0);
  const padLen = Math.ceil(contentBuf.length / 512) * 512;
  const padded = Buffer.alloc(padLen, 0);
  contentBuf.copy(padded);
  return Buffer.concat([hdr, padded]);
}
const paxPathVal = 'antigravity-studio-main/Antigravity-Studio控制台.bat';
let paxRecLen = 30;
for (let lenGuess = 10; lenGuess < 120; lenGuess++) {
  const candidate = `${lenGuess} path=${paxPathVal}\n`;
  if (Buffer.byteLength(candidate, 'utf8') === lenGuess) {
    paxRecLen = lenGuess;
    break;
  }
}
const paxPayload = Buffer.from(`${paxRecLen} path=${paxPathVal}\n`, 'utf8');
const parsedPax = parsePaxExtendedHeader(paxPayload);
assert.equal(parsedPax.path, paxPathVal, 'PAX header UTF-8 byte length parser must decode Chinese filenames accurately');

const tarSandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-tar-test-'));
try {
  const fileBody = Buffer.from('@echo off\r\nnode cli.mjs update\r\n', 'utf8');
  const syntheticTar = Buffer.concat([
    makeTarBlock('PaxHeader/bat', 'x', paxPayload),
    makeTarBlock('antigravity-studio-main/placeholder.bat', '0', fileBody),
    Buffer.alloc(1024, 0),
  ]);
  const ex = extractTarBuffer(syntheticTar, tarSandbox);
  assert.equal(ex.extractedFiles, 1);
  assert.equal(
    fs.readFileSync(path.join(tarSandbox, 'Antigravity-Studio控制台.bat'), 'utf8'),
    fileBody.toString('utf8')
  );

  // Verify path traversal is strictly blocked
  const evilTar = Buffer.concat([
    makeTarBlock('antigravity-studio-main/../../evil.txt', '0', Buffer.from('nope')),
    Buffer.alloc(1024, 0),
  ]);
  assert.throws(() => extractTarBuffer(evilTar, tarSandbox), /不安全/);
  console.log('  [PASS] GitHub updater semver, PAX UTF-8 Chinese filename tar extraction & path-traversal guard verified');
} finally {
  fs.rmSync(tarSandbox, { recursive: true, force: true });
}

assert.ok(fs.existsSync(QR_IMAGE_PATH), 'Sponsor QR image must exist');
assert.ok(fs.existsSync(APP_ICON_PATH), 'Multi-res app-icon.ico must exist');
assert.ok(WPF_LAUNCHER_CSHARP.includes('StudioLauncherWindow') && WPF_LAUNCHER_CSHARP.includes('ShowHomeView'), 'Integrated WPF dark launcher source must exist');
if (os.platform() === 'win32') {
  const guiExe = ensureGuiLauncherExe();
  assert.ok(guiExe && fs.existsSync(guiExe), 'Integrated WPF Dark Desktop Console EXE must compile cleanly on Windows');
}

// Ensure Windows .bat launcher is 100% pure 7-bit ASCII + CRLF so cmd.exe never corrupts offsets after chcp 65001!
const batPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '../Antigravity-Studio控制台.bat');
const batBuf = fs.readFileSync(batPath);
assert.ok(batBuf.every((b) => b < 128), '.bat file MUST contain only pure 7-bit ASCII bytes');
assert.ok(batBuf.toString('ascii').includes('\r\n') && !/(?<!\r)\n/.test(batBuf.toString('ascii')), '.bat file MUST use CRLF line endings');

console.log('\nAll Antigravity Studio v2.9 tests passed!');
