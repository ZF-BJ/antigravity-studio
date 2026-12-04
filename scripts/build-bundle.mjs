/**
 * Antigravity Studio v2.0 — Zero-Dependency Bundle Builder
 * Compiles themes, wallpapers, structural CSS, Chinese dictionaries, macOS chrome,
 * and runtime engines into a single sandbox-safe JS payload for Antigravity preload.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  THEME_PRESETS,
  WALLPAPER_PRESETS,
  ACCENT_OPTIONS,
  FONT_STACKS,
  DEFAULT_CONFIG,
} from '../src/themes/presets.mjs';
import { DICT_CORE } from '../src/i18n/dict-core.mjs';
import { DICT_SETTINGS } from '../src/i18n/dict-settings.mjs';
import { DICT_PANELS } from '../src/i18n/dict-panels.mjs';
import { DICT_SHORTCUTS } from '../src/i18n/dict-shortcuts.mjs';
import { DICT_EXTRA } from '../src/i18n/dict-models-extra.mjs';
import { DICT_COMPLETE } from '../src/i18n/dict-complete.mjs';
import { DICT_JSX_EXTRA } from '../src/i18n/dict-jsx-extra.mjs';
import { DYNAMIC_PATTERNS } from '../src/i18n/dict-patterns.mjs';
import { SPONSOR_QR_DATA_URL } from '../src/assets/sponsor.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

export const MARKER_START = '// ===== [ANTIGRAVITY_STUDIO_START] =====';
export const MARKER_END = '// ===== [ANTIGRAVITY_STUDIO_END] =====';

function stripModuleSyntax(src) {
  return src
    .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/\bexport\s+(?=(?:function|const|let|var|class)\b)/g, '');
}

export function buildPreloadSnippet(overrides = {}) {
  const baseCss = fs.readFileSync(path.join(ROOT, 'src/themes/base-polish.css'), 'utf8');
  const themeEngineSrc = stripModuleSyntax(
    fs.readFileSync(path.join(ROOT, 'src/runtime/theme-engine.mjs'), 'utf8')
  );
  const macOSChromeSrc = stripModuleSyntax(
    fs.readFileSync(path.join(ROOT, 'src/runtime/macos-chrome.mjs'), 'utf8')
  );
  const i18nEngineSrc = stripModuleSyntax(
    fs.readFileSync(path.join(ROOT, 'src/runtime/i18n-engine.mjs'), 'utf8')
  );
  const studioPanelSrc = stripModuleSyntax(
    fs.readFileSync(path.join(ROOT, 'src/runtime/studio-panel.mjs'), 'utf8')
  );
  const entrySrc = stripModuleSyntax(
    fs.readFileSync(path.join(ROOT, 'src/runtime/entry.mjs'), 'utf8')
  );

  const exactDict = {
    ...DICT_CORE,
    ...DICT_SETTINGS,
    ...DICT_PANELS,
    ...DICT_SHORTCUTS,
    ...DICT_EXTRA,
    ...DICT_COMPLETE,
    ...DICT_JSX_EXTRA,
  };

  const serializedPatterns = DYNAMIC_PATTERNS.map(([re, rep]) => [[re.source, re.flags], rep]);
  const defaultConfig = {
    ...DEFAULT_CONFIG,
    ...overrides,
  };

  const pkgJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const studioVersion = pkgJson.version || '2.9.0';
  const repoSlug = 'ZF-BJ/antigravity-studio';

  const payload = {
    studioVersion,
    repoSlug,
    presets: THEME_PRESETS,
    wallpapers: WALLPAPER_PRESETS,
    accents: ACCENT_OPTIONS,
    fontStacks: FONT_STACKS,
    defaultConfig,
    sponsorQrUrl: SPONSOR_QR_DATA_URL,
    baseCss,
    exactDict,
    patterns: serializedPatterns,
  };

  const snippet = `
${MARKER_START}
// Antigravity Studio v${studioVersion} — Structural UI Overhaul + Simulated macOS Mode + Full Chinese i18n (MIT)
// Hotkeys: Alt+S / Ctrl+Shift+T (Studio Panel) | Ctrl+Shift+L (Chinese / English Toggle)
;(function () {
  'use strict';
  try {
    var __agyStudioIpc = null;
    try {
      if (typeof electron_1 !== 'undefined' && electron_1 && electron_1.ipcRenderer) {
        __agyStudioIpc = electron_1.ipcRenderer;
      } else if (typeof require === 'function') {
        var __el = require('electron');
        if (__el && __el.ipcRenderer) __agyStudioIpc = __el.ipcRenderer;
      }
    } catch (_) {}

    var __AGY_STUDIO_PAYLOAD__ = ${JSON.stringify(payload)};

${themeEngineSrc}

${macOSChromeSrc}

${i18nEngineSrc}

${studioPanelSrc}

${entrySrc}

    bootAntigravityStudio(__AGY_STUDIO_PAYLOAD__, { ipcRenderer: __agyStudioIpc });
  } catch (err) {
    try { console.error('[Antigravity Studio] Boot error:', err); } catch (_) {}
  }
})();
${MARKER_END}
`;

  return {
    snippet,
    stats: {
      themes: THEME_PRESETS.length,
      wallpapers: WALLPAPER_PRESETS.length,
      exactStrings: Object.keys(exactDict).length,
      dynamicPatterns: serializedPatterns.length,
      bytes: Buffer.byteLength(snippet, 'utf8'),
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { snippet, stats } = buildPreloadSnippet();
  const outDir = path.join(ROOT, 'dist');
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, 'studio-preload.js');
  fs.writeFileSync(outFile, snippet, 'utf8');
  console.log(
    `[Antigravity Studio v2.9] Built ${outFile}\n` +
      `  Themes: ${stats.themes} | Wallpapers: ${stats.wallpapers} | Dict: ${stats.exactStrings} | Patterns: ${stats.dynamicPatterns} | Size: ${(
        stats.bytes / 1024
      ).toFixed(1)} KB`
  );
}
