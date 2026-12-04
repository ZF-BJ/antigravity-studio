/**
 * Antigravity Studio v2.1 — Structural Theme, Aurora Atmosphere & Frosted Wallpaper Engine
 * Makes translucent glass surfaces reveal animated aurora blobs, textures, and custom wallpapers
 * while preserving browser-hole transparency and native titlebar color syncing.
 */

export function createThemeEngine({ presets, wallpapers, accents, fontStacks, baseCss }) {
  const BASE_STYLE_ID = 'agy-studio-base-css';
  const THEME_STYLE_ID = 'agy-studio-theme-css';
  const BACKDROP_ID = 'agy-studio-backdrop';

  let currentConfig = null;
  let guardObserver = null;
  let syncing = false;

  function ensureStyleTag(id) {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('style');
      el.id = id;
      el.setAttribute('data-agy-studio', 'true');
      (document.head || document.documentElement).appendChild(el);
    }
    return el;
  }

  function ensureBackdropLayer() {
    if (!document.body) return null;
    let el = document.getElementById(BACKDROP_ID);
    if (!el) {
      el = document.createElement('div');
      el.id = BACKDROP_ID;
      el.className = 'agy-studio-backdrop-layer';
      el.setAttribute('data-agy-studio-root', 'true');
      el.innerHTML =
        '<div class="agy-studio-wallpaper-img"></div>' +
        '<div class="agy-studio-aurora-blob blob-1"></div>' +
        '<div class="agy-studio-aurora-blob blob-2"></div>' +
        '<div class="agy-studio-texture"></div>';
      document.body.prepend(el);
    }
    return el;
  }

  function hexToRgba(hex, alpha) {
    const clean = String(hex || '').replace('#', '').trim();
    if (clean.length !== 6) return hex;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function getContrastForeground(hex) {
    const clean = String(hex || '').replace('#', '').trim();
    if (clean.length !== 6) return '#FFFFFF';
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.62 ? '#090D16' : '#FFFFFF';
  }

  function resolveEffectiveWallpaper(config, preset) {
    if (!config || config.themeId === 'original') return null;
    const rawId = config.wallpaperPreset || 'auto';
    if (rawId === 'none') return null;
    const activePreset = preset || presets.find((p) => p.id === config.themeId) || presets[0];
    const fallbackId = (activePreset && activePreset.defaultWallpaper) || 'nebula';

    if (rawId === 'auto') {
      return (wallpapers || []).find((w) => w.id === fallbackId) || null;
    }

    const chosen = (wallpapers || []).find((w) => w.id === rawId);
    if (!chosen || !chosen.css) {
      return (wallpapers || []).find((w) => w.id === fallbackId) || null;
    }

    // If a dark wallpaper was left over on a light theme (or vice versa), or legacy default 'nebula' on another theme, pair smoothly
    if (
      activePreset &&
      ((chosen.mode && chosen.mode !== activePreset.mode) ||
        (rawId === 'nebula' && activePreset.id !== 'aurora-obsidian'))
    ) {
      return (wallpapers || []).find((w) => w.id === fallbackId) || chosen;
    }
    return chosen;
  }

  function hasActiveBackdrop(config) {
    if (!config || config.themeId === 'original') return false;
    const customUrl = (config.wallpaperCustomUrl || '').trim();
    const preset = presets.find((p) => p.id === config.themeId) || presets[0];
    const wpPreset = resolveEffectiveWallpaper(config, preset);
    const wpOn = Boolean(customUrl || (wpPreset && wpPreset.css)) && Number(config.wallpaperOpacity ?? 28) > 0;
    return Boolean(config.auroraBackdrop) || wpOn;
  }

  function buildThemeCss(config) {
    if (!config || config.themeId === 'original') return '';
    const preset = presets.find((p) => p.id === config.themeId) || presets[0];
    const accent = accents.find((a) => a.id === config.accentId);
    const font = fontStacks.find((f) => f.id === config.fontId) || fontStacks[0];

    const tokens = { ...preset.tokens };
    const hasCustomAccent = Boolean(accent && accent.color);
    if (hasCustomAccent) {
      const fg = getContrastForeground(accent.color);
      tokens['--primary'] = accent.color;
      tokens['--cta'] = accent.color;
      tokens['--primary-foreground'] = fg;
      tokens['--cta-foreground'] = fg;
      tokens['--home-glow'] = hexToRgba(accent.color, preset.mode === 'dark' ? 0.18 : 0.11);
      tokens['--sash-glow'] = hexToRgba(accent.color, 0.55);
    }

    const tokenLines = Object.entries(tokens)
      .map(([k, v]) => `  ${k}: ${v} !important;`)
      .join('\n');

    const radius = Number(config.radius ?? 18);
    const blur = Number(config.glassBlur ?? 24);
    const scale = Number(config.fontScale ?? 100);
    const primaryColor = tokens['--primary'];
    const accent2 = preset.ambient.accent2 || primaryColor;

    const topGlow = hasCustomAccent
      ? `radial-gradient(920px 340px at 52% -80px, ${hexToRgba(
          accent.color,
          preset.mode === 'dark' ? 0.20 : 0.11
        )}, transparent 72%)`
      : preset.ambient.topGlow;

    const composerGradient = hasCustomAccent
      ? `linear-gradient(125deg, ${accent.color}, ${accent2}, ${accent.color})`
      : preset.ambient.composerGradient;

    const composerGlow = hasCustomAccent
      ? `0 0 0 1px ${hexToRgba(accent.color, 0.42)}, 0 0 30px -6px ${hexToRgba(
          accent.color,
          0.30
        )}, 0 18px 42px -12px rgba(0,0,0,${preset.mode === 'dark' ? '0.68' : '0.14'})`
      : preset.ambient.composerGlow;

    const extraVars = [
      `  --agy-studio-radius: ${radius}px;`,
      `  --agy-studio-blur: ${blur}px;`,
      `  --agy-studio-accent-2: ${accent2};`,
      `  --agy-studio-top-glow: ${topGlow};`,
      `  --agy-studio-composer-gradient: ${composerGradient};`,
      `  --agy-studio-composer-glow: ${composerGlow};`,
      `  --agy-studio-user-bubble-bg: ${preset.ambient.userBubbleBg};`,
      `  --agy-studio-user-bubble-border: ${
        hasCustomAccent ? hexToRgba(accent.color, 0.36) : preset.ambient.userBubbleBorder
      };`,
      `  --agy-studio-code-bg: ${preset.ambient.codeBg || tokens['--muted']};`,
      `  --focus-ring-color: ${hexToRgba(primaryColor, 0.44)} !important;`,
    ];

    if (font && font.sans) {
      extraVars.push(`  --agy-studio-font-sans: ${font.sans};`);
      extraVars.push(`  --agy-studio-font-mono: ${font.mono};`);
    }

    const scaleCss =
      scale !== 100
        ? `\n:root[data-agy-studio-active="true"] {\n  font-size: ${(16 * scale) / 100}px !important;\n}\n`
        : '';

    return `
:root[data-agy-studio-active="true"],
:root[data-agy-studio-active="true"] body[data-agy-theme] {
${tokenLines}
${extraVars.join('\n')}
}
${scaleCss}
`;
  }

  function updateBackdrop(config, preset) {
    const layer = ensureBackdropLayer();
    if (!layer) return;

    if (!hasActiveBackdrop(config)) {
      layer.style.display = 'none';
      return;
    }

    layer.style.display = 'block';
    const showAurora = Boolean(config.auroraBackdrop);
    const wpEl = layer.querySelector('.agy-studio-wallpaper-img');
    const b1 = layer.querySelector('.blob-1');
    const b2 = layer.querySelector('.blob-2');
    const tex = layer.querySelector('.agy-studio-texture');

    const customUrl = (config.wallpaperCustomUrl || '').trim();
    const wpPreset = resolveEffectiveWallpaper(config, preset);
    const opacity = Math.max(0, Math.min(80, Number(config.wallpaperOpacity ?? 28))) / 100;

    if (customUrl) {
      const safeUrl = customUrl.replace(/["\\)]/g, '');
      wpEl.style.backgroundImage = `url("${safeUrl}")`;
      wpEl.style.opacity = String(opacity);
    } else if (wpPreset && wpPreset.css) {
      wpEl.style.backgroundImage = wpPreset.css;
      wpEl.style.opacity = String(opacity);
    } else {
      wpEl.style.backgroundImage = 'none';
      wpEl.style.opacity = '0';
    }

    b1.style.background = showAurora ? preset.ambient.blob1 : 'transparent';
    b2.style.background = showAurora ? preset.ambient.blob2 : 'transparent';
    b1.style.opacity = showAurora ? '0.92' : '0';
    b2.style.opacity = showAurora ? '0.82' : '0';

    tex.className =
      'agy-studio-texture' +
      (showAurora && preset.ambient.texture && preset.ambient.texture !== 'none'
        ? ' ' + preset.ambient.texture
        : '');
    tex.style.opacity = showAurora && preset.ambient.texture !== 'none' ? '0.6' : '0';
  }

  function syncColorScheme(preset) {
    if (!preset || syncing) return;
    syncing = true;
    try {
      const isDark = preset.mode === 'dark';
      const root = document.documentElement;
      if (root) {
        root.classList.toggle('dark', isDark);
        root.classList.toggle('light', !isDark);
        root.style.colorScheme = isDark ? 'dark' : 'light';
        root.setAttribute('data-theme', isDark ? 'dark' : 'light');
      }
      if (document.body) {
        document.body.classList.toggle('dark', isDark);
        document.body.classList.toggle('light', !isDark);
      }
    } finally {
      syncing = false;
    }
  }

  function apply(config) {
    currentConfig = config;
    const root = document.documentElement;
    if (!root) return;

    const baseStyle = ensureStyleTag(BASE_STYLE_ID);
    const themeStyle = ensureStyleTag(THEME_STYLE_ID);

    if (!config || config.themeId === 'original') {
      root.removeAttribute('data-agy-studio-active');
      root.removeAttribute('data-agy-studio-theme');
      root.removeAttribute('data-agy-studio-arch');
      root.removeAttribute('data-agy-studio-custom-font');
      root.removeAttribute('data-agy-studio-has-backdrop');
      root.removeAttribute('data-agy-studio-islands');
      root.removeAttribute('data-agy-studio-aurora');
      root.removeAttribute('data-agy-studio-glow-composer');
      root.removeAttribute('data-agy-studio-mac-code');
      root.removeAttribute('data-agy-studio-indicator');
      root.removeAttribute('data-agy-studio-bubbles');
      root.removeAttribute('data-agy-studio-compact');
      baseStyle.textContent = config && config.macOSMode ? baseCss : '';
      themeStyle.textContent = '';
      updateBackdrop(config, presets[0]);
      return;
    }

    const preset = presets.find((p) => p.id === config.themeId) || presets[0];
    const font = fontStacks.find((f) => f.id === config.fontId) || fontStacks[0];

    baseStyle.textContent = baseCss;
    themeStyle.textContent = buildThemeCss(config);

    root.setAttribute('data-agy-studio-active', 'true');
    root.setAttribute('data-agy-studio-theme', preset.id);
    root.setAttribute('data-agy-studio-arch', preset.archStyle || 'aurora');
    root.setAttribute('data-agy-studio-custom-font', font && font.sans ? 'true' : 'false');
    root.setAttribute('data-agy-studio-has-backdrop', hasActiveBackdrop(config) ? 'true' : 'false');
    root.setAttribute('data-agy-studio-islands', config.floatingIslands ? 'true' : 'false');
    root.setAttribute('data-agy-studio-aurora', config.auroraBackdrop ? 'true' : 'false');
    root.setAttribute('data-agy-studio-glow-composer', config.glowComposer ? 'true' : 'false');
    root.setAttribute('data-agy-studio-mac-code', config.macCodeChrome ? 'true' : 'false');
    root.setAttribute('data-agy-studio-indicator', config.sidebarIndicator ? 'true' : 'false');
    root.setAttribute('data-agy-studio-bubbles', config.bubblePolish ? 'true' : 'false');
    root.setAttribute('data-agy-studio-compact', config.compactSidebar ? 'true' : 'false');

    syncColorScheme(preset);
    updateBackdrop(config, preset);
  }

  function start() {
    if (guardObserver || typeof MutationObserver !== 'function') return;
    let timer = null;
    guardObserver = new MutationObserver(() => {
      if (syncing || !currentConfig || currentConfig.themeId === 'original') return;
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        if (!currentConfig || currentConfig.themeId === 'original') return;
        const preset = presets.find((p) => p.id === currentConfig.themeId);
        if (preset) syncColorScheme(preset);
      }, 120);
    });
    const observeTargets = () => {
      if (document.documentElement) {
        guardObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['class', 'data-theme'],
        });
      }
      if (document.body) {
        guardObserver.observe(document.body, {
          attributes: true,
          attributeFilter: ['class', 'data-agy-theme'],
        });
        if (currentConfig) {
          const preset = presets.find((p) => p.id === currentConfig.themeId) || presets[0];
          updateBackdrop(currentConfig, preset);
        }
      }
    };
    observeTargets();
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', observeTargets, { once: true });
    }
  }

  return { apply, start };
}
