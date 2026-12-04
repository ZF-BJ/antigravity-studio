/**
 * Antigravity Studio v2.1 — Simulated macOS Traffic Lights Chrome (Windows Edition)
 *
 * Mounts authentic Red/Yellow/Green macOS window controls in a Shadow DOM at top-left,
 * wired directly to Antigravity's built-in Electron window IPCs.
 * Deterministically hides BOTH host element and shadow container when disabled.
 */

export function createMacOSChrome({ ipcRenderer }) {
  let hostEl = null;
  let shadow = null;
  let active = false;

  const CHROME_CSS = `
    :host {
      all: initial;
    }
    .mac-lights {
      position: fixed;
      top: 12px;
      left: 14px;
      z-index: 2147483050;
      display: none;
      align-items: center;
      gap: 8px;
      padding: 2px 3px;
      -webkit-app-region: no-drag;
      app-region: no-drag;
      user-select: none;
    }
    .mac-lights.visible {
      display: inline-flex;
    }
    .dot {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      border: 0.5px solid rgba(0, 0, 0, 0.24);
      padding: 0;
      margin: 0;
      display: grid;
      place-items: center;
      cursor: pointer;
      outline: none;
      transition: transform 110ms ease, background-color 160ms ease, border-color 160ms ease;
      box-shadow: inset 0 0.5px 0 rgba(255, 255, 255, 0.28);
    }
    .dot:active { transform: scale(0.88); }
    .dot.close { background: #ff5f57; }
    .dot.min   { background: #febc2e; }
    .dot.max   { background: #28c840; }

    .mac-lights.blurred:not(:hover) .dot {
      background: rgba(148, 154, 168, 0.34);
      border-color: rgba(148, 154, 168, 0.22);
      box-shadow: none;
    }

    .dot svg {
      width: 8px;
      height: 8px;
      opacity: 0;
      transition: opacity 110ms ease;
      stroke-width: 1.85;
      stroke-linecap: round;
      stroke-linejoin: round;
      fill: none;
      pointer-events: none;
    }
    .dot.close svg { stroke: rgba(77, 0, 0, 0.78); }
    .dot.min svg   { stroke: rgba(120, 68, 0, 0.78); }
    .dot.max svg   { stroke: rgba(0, 77, 15, 0.78); }

    .mac-lights:hover .dot svg { opacity: 1; }
  `;

  function invokeWindow(channel) {
    if (ipcRenderer && typeof ipcRenderer.invoke === 'function') {
      return Promise.resolve(ipcRenderer.invoke(channel)).catch(() => undefined);
    }
    return Promise.resolve(undefined);
  }

  function isRealMacOS() {
    try {
      const plat = (window.process && window.process.platform) || navigator.platform || '';
      return /darwin|mac/i.test(plat);
    } catch {
      return false;
    }
  }

  function syncVisibility() {
    const show = Boolean(active) && !isRealMacOS();
    if (document.documentElement) {
      document.documentElement.setAttribute('data-agy-studio-macos', show ? 'true' : 'false');
    }
    if (hostEl) {
      hostEl.style.display = show ? 'block' : 'none';
    }
    if (shadow) {
      const group = shadow.querySelector('.mac-lights');
      if (group) group.classList.toggle('visible', show);
    }
  }

  function mount() {
    if (hostEl || !document.body) return;
    hostEl = document.createElement('div');
    hostEl.setAttribute('data-agy-studio-root', 'true');
    hostEl.setAttribute('data-agy-studio-mac-chrome', 'true');
    shadow = hostEl.attachShadow({ mode: 'open' });

    shadow.innerHTML = `
      <style>${CHROME_CSS}</style>
      <div class="mac-lights" role="group" aria-label="窗口控制">
        <button class="dot close" type="button" title="关闭窗口" aria-label="关闭窗口">
          <svg viewBox="0 0 10 10"><path d="M2.5 2.5L7.5 7.5M7.5 2.5L2.5 7.5"/></svg>
        </button>
        <button class="dot min" type="button" title="最小化" aria-label="最小化">
          <svg viewBox="0 0 10 10"><path d="M2 5H8"/></svg>
        </button>
        <button class="dot max" type="button" title="最大化 / 还原" aria-label="最大化或还原">
          <svg viewBox="0 0 10 10"><path d="M2.4 6V2.4H6M7.6 4V7.6H4"/></svg>
        </button>
      </div>
    `;

    const group = shadow.querySelector('.mac-lights');
    shadow.querySelector('.dot.close').addEventListener('click', () => invokeWindow('window:close'));
    shadow.querySelector('.dot.min').addEventListener('click', () => invokeWindow('window:minimize'));
    shadow.querySelector('.dot.max').addEventListener('click', async () => {
      const isMax = await invokeWindow('window:is-maximized');
      await invokeWindow(isMax ? 'window:unmaximize' : 'window:maximize');
    });

    window.addEventListener('blur', () => group.classList.add('blurred'));
    window.addEventListener('focus', () => group.classList.remove('blurred'));
    if (!document.hasFocus()) group.classList.add('blurred');

    document.body.appendChild(hostEl);
    syncVisibility();
  }

  function apply(enabled) {
    active = Boolean(enabled);
    syncVisibility();
  }

  function start(initialEnabled) {
    active = Boolean(initialEnabled);
    syncVisibility();
    if (document.body) {
      mount();
    } else {
      document.addEventListener('DOMContentLoaded', mount, { once: true });
    }
  }

  return { start, apply };
}
