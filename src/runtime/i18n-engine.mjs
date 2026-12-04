/**
 * Antigravity Studio — Reversible, Zero-Jank Live DOM Localization Engine
 *
 * Design principles:
 * 1. Instant bilingual switching (zh-CN <-> en) with zero page reload via WeakMap originals.
 * 2. Strict isolation of code blocks, terminals, inputs, chat messages, artifacts & file paths.
 * 3. Microtask / rAF batched MutationObserver processing with re-entrancy protection.
 * 4. Defensive try/catch around all DOM hooks so host app stability is never affected.
 */

const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEXTAREA',
  'INPUT',
  'CODE',
  'PRE',
  'KBD',
  'SAMP',
  'SVG',
  'MATH',
  'CANVAS',
  'VIDEO',
  'AUDIO',
  'IFRAME',
  'WEBVIEW',
]);

const SKIP_SELECTOR = [
  '[data-agy-studio-root]',
  '[contenteditable="true"]',
  '.monaco-editor',
  '.xterm',
  '.cm-editor',
  '.katex',
  '[data-testid="user-message-content"]',
  '[data-testid="terminal-surface"]',
  '[data-testid="terminal-tab-surface"]',
  '[data-testid="artifact-view"]',
  '[data-testid="file-title-name"]',
  '[data-testid="vcs-commit-message"]',
  '[data-testid="code-gutter"]',
  '[data-testid="diff-gutter-strip"]',
].join(',');

const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label'];

export function createI18nEngine({ exactDict, patterns, initialCustomDict = {} }) {
  const baseExactMap = new Map();
  const baseLowerMap = new Map();
  for (const [k, v] of Object.entries(exactDict || {})) {
    baseExactMap.set(k, v);
    const low = k.toLowerCase();
    if (!baseLowerMap.has(low)) baseLowerMap.set(low, v);
  }

  let exactMap = new Map(baseExactMap);
  let lowerMap = new Map(baseLowerMap);

  function rebuildMaps(customObj) {
    exactMap = new Map(baseExactMap);
    lowerMap = new Map(baseLowerMap);
    if (customObj && typeof customObj === 'object') {
      for (const [k, v] of Object.entries(customObj)) {
        if (!k || !v) continue;
        exactMap.set(k.trim(), String(v).trim());
        lowerMap.set(k.trim().toLowerCase(), String(v).trim());
      }
    }
  }
  rebuildMaps(initialCustomDict);

  const compiledPatterns = (patterns || []).map(([re, rep]) => [
    re instanceof RegExp ? re : new RegExp(re[0], re[1]),
    rep,
  ]);

  const cache = new Map();
  const originalTextMap = new WeakMap();
  const originalAttrMap = new WeakMap();
  const trackedTextNodes = new Set();
  const trackedAttrElements = new Set();

  let enabled = true;
  let observer = null;
  let isMutating = false;
  let pendingRoots = new Set();
  let flushScheduled = false;

  function looksNonTranslatable(trimmed) {
    if (!trimmed || trimmed.length > 260) return true;
    // Skip strings that already contain CJK characters
    if (/[\u4e00-\u9fff]/.test(trimmed)) return true;
    // Skip URLs, paths, emails, pure numbers/symbols
    if (/^(https?:\/\/|file:\/\/|\/[a-zA-Z0-9._-]+|[A-Za-z]:\\|\d+[\d.,:%\s-]*$)/.test(trimmed)) {
      return true;
    }
    // Must contain at least one ASCII letter
    if (!/[A-Za-z]/.test(trimmed)) return true;
    return false;
  }

  function translateText(raw) {
    if (!raw) return null;
    const match = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw);
    if (!match) return null;
    const [, lead, core, trail] = match;
    if (looksNonTranslatable(core)) return null;

    if (cache.has(core)) {
      const hit = cache.get(core);
      return hit === null ? null : lead + hit + trail;
    }

    let translated = exactMap.get(core);
    if (translated === undefined) {
      translated = lowerMap.get(core.toLowerCase());
    }
    if (translated === undefined) {
      for (let i = 0; i < compiledPatterns.length; i++) {
        const [re, rep] = compiledPatterns[i];
        if (re.test(core)) {
          translated = core.replace(re, rep);
          if (translated.includes('{{DUR:')) {
            translated = translated.replace(/\{\{DUR:([^}]+)\}\}/g, (_m, dur) =>
              dur
                .replace(/\b(\d+)\s*days?\b/gi, '$1 天')
                .replace(/\b(\d+)\s*hours?\b/gi, '$1 小时')
                .replace(/\b(\d+)\s*minutes?\b/gi, '$1 分钟')
                .replace(/\b(\d+)\s*seconds?\b/gi, '$1 秒')
                .replace(/,\s*/g, ' ')
            );
          }
          break;
        }
      }
    }

    if (cache.size > 4000) cache.clear();
    cache.set(core, translated ?? null);
    return translated !== undefined ? lead + translated + trail : null;
  }

  function isSkippedElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (SKIP_TAGS.has(el.tagName)) return true;
    try {
      if (el.closest && el.closest(SKIP_SELECTOR)) return true;
    } catch {
      return false;
    }
    return false;
  }

  function processTextNode(node) {
    if (!node || !node.parentElement) return;
    if (isSkippedElement(node.parentElement)) return;

    const currentVal = node.nodeValue;
    if (!currentVal) return;

    if (enabled) {
      const next = translateText(currentVal);
      if (next !== null && next !== currentVal) {
        if (!originalTextMap.has(node)) {
          originalTextMap.set(node, currentVal);
          trackedTextNodes.add(node);
        }
        node.nodeValue = next;
      }
    } else if (originalTextMap.has(node)) {
      const orig = originalTextMap.get(node);
      if (node.nodeValue !== orig) {
        node.nodeValue = orig;
      }
    }
  }

  function processAttributes(el) {
    if (!el || el.nodeType !== 1) return;
    // Allow placeholder/aria-label on inputs while still skipping studio panel & editors
    if (el.closest) {
      try {
        if (el.closest('[data-agy-studio-root], .monaco-editor, .xterm, .cm-editor')) return;
      } catch {
        // ignore
      }
    }

    let saved = originalAttrMap.get(el);
    for (let i = 0; i < TRANSLATABLE_ATTRS.length; i++) {
      const attr = TRANSLATABLE_ATTRS[i];
      if (!el.hasAttribute(attr)) continue;
      const val = el.getAttribute(attr);
      if (!val) continue;

      if (enabled) {
        const next = translateText(val);
        if (next !== null && next !== val) {
          if (!saved) {
            saved = new Map();
            originalAttrMap.set(el, saved);
            trackedAttrElements.add(el);
          }
          if (!saved.has(attr)) saved.set(attr, val);
          el.setAttribute(attr, next);
        }
      } else if (saved && saved.has(attr)) {
        const orig = saved.get(attr);
        if (val !== orig) el.setAttribute(attr, orig);
      }
    }
  }

  function walkTree(root) {
    if (!root) return;
    if (root.nodeType === 3) {
      processTextNode(root);
      return;
    }
    if (root.nodeType === 1) {
      if (root.hasAttribute && root.hasAttribute('data-agy-studio-root')) return;
      processAttributes(root);
      if (isSkippedElement(root)) return;
    }

    try {
      const walker = document.createTreeWalker(
        root,
        NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
        {
          acceptNode(node) {
            if (node.nodeType === 1) {
              if (node.hasAttribute && node.hasAttribute('data-agy-studio-root')) {
                return NodeFilter.FILTER_REJECT;
              }
              if (SKIP_TAGS.has(node.tagName)) {
                // Still inspect attributes on INPUT/TEXTAREA for placeholders
                if (node.tagName === 'INPUT' || node.tagName === 'TEXTAREA') {
                  processAttributes(node);
                }
                return NodeFilter.FILTER_REJECT;
              }
              return NodeFilter.FILTER_ACCEPT;
            }
            return NodeFilter.FILTER_ACCEPT;
          },
        }
      );

      let current = walker.nextNode();
      let budget = 3500;
      while (current && budget-- > 0) {
        if (current.nodeType === 3) {
          processTextNode(current);
        } else if (current.nodeType === 1) {
          processAttributes(current);
        }
        current = walker.nextNode();
      }
    } catch {
      // Never propagate walker errors
    }
  }

  function flushPending() {
    flushScheduled = false;
    if (!enabled || pendingRoots.size === 0) {
      pendingRoots.clear();
      return;
    }
    const roots = Array.from(pendingRoots);
    pendingRoots.clear();

    isMutating = true;
    try {
      for (let i = 0; i < roots.length; i++) {
        const node = roots[i];
        if (node && node.isConnected) {
          walkTree(node);
        }
      }
    } finally {
      isMutating = false;
    }
  }

  function scheduleWalk(node) {
    if (!enabled || !node) return;
    if (pendingRoots.size > 160) {
      pendingRoots.clear();
      pendingRoots.add(document.body || document.documentElement);
    } else {
      pendingRoots.add(node);
    }
    if (!flushScheduled) {
      flushScheduled = true;
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(flushPending);
      } else {
        setTimeout(flushPending, 16);
      }
    }
  }

  function restoreAllToEnglish() {
    isMutating = true;
    try {
      for (const node of trackedTextNodes) {
        if (node.isConnected && originalTextMap.has(node)) {
          node.nodeValue = originalTextMap.get(node);
        } else if (!node.isConnected) {
          trackedTextNodes.delete(node);
        }
      }
      for (const el of trackedAttrElements) {
        if (el.isConnected && originalAttrMap.has(el)) {
          const map = originalAttrMap.get(el);
          for (const [attr, orig] of map.entries()) {
            el.setAttribute(attr, orig);
          }
        } else if (!el.isConnected) {
          trackedAttrElements.delete(el);
        }
      }
    } finally {
      isMutating = false;
    }
  }

  function setEnabled(nextEnabled) {
    const flag = Boolean(nextEnabled);
    if (flag === enabled && observer) {
      if (flag && document.body) {
        isMutating = true;
        try {
          walkTree(document.body);
        } finally {
          isMutating = false;
        }
      }
      return;
    }
    enabled = flag;
    if (!enabled) {
      restoreAllToEnglish();
    } else if (document.body) {
      isMutating = true;
      try {
        walkTree(document.body);
      } finally {
        isMutating = false;
      }
    }
  }

  function start(initialEnabled = true) {
    enabled = Boolean(initialEnabled);
    const boot = () => {
      if (!document.body) return;
      if (enabled) {
        isMutating = true;
        try {
          walkTree(document.body);
        } finally {
          isMutating = false;
        }
      }
      if (!observer && typeof MutationObserver === 'function') {
        observer = new MutationObserver((mutations) => {
          if (isMutating || !enabled) return;
          for (let i = 0; i < mutations.length; i++) {
            const m = mutations[i];
            if (m.type === 'childList') {
              for (let j = 0; j < m.addedNodes.length; j++) {
                scheduleWalk(m.addedNodes[j]);
              }
            } else if (m.type === 'characterData') {
              scheduleWalk(m.target);
            } else if (m.type === 'attributes') {
              scheduleWalk(m.target);
            }
          }
        });
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          characterData: true,
          attributes: true,
          attributeFilter: TRANSLATABLE_ATTRS,
        });
      }
    };

    if (document.body) {
      boot();
    } else {
      document.addEventListener('DOMContentLoaded', boot, { once: true });
    }
  }

  function setCustomDict(customObj) {
    rebuildMaps(customObj);
    cache.clear();
    if (enabled && document.body) {
      restoreAllToEnglish();
      isMutating = true;
      try {
        walkTree(document.body);
      } finally {
        isMutating = false;
      }
    }
  }

  function scanUntranslated(limit = 25) {
    const found = new Set();
    if (!document.body || typeof document.createTreeWalker !== 'function') return [];
    try {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node && found.size < limit) {
        const p = node.parentElement;
        if (p && !isSkippedElement(p)) {
          const val = (node.nodeValue || '').trim();
          if (
            val.length >= 2 &&
            val.length <= 80 &&
            !looksNonTranslatable(val) &&
            translateText(val) === null &&
            !/^[0-9.,:%+\-/()\s]+$/.test(val)
          ) {
            found.add(val);
          }
        }
        node = walker.nextNode();
      }
    } catch {}
    return Array.from(found);
  }

  return { start, setEnabled, setCustomDict, scanUntranslated, translateText };
}
