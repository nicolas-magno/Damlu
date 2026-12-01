const PROTECTED_SELECTORS = [
  'dialog[open]',
  'input:not([type="hidden"])',
  'textarea',
  'select',
  'button',
  'h1',
  'p',
  '.surface',
  '.portfolio-chart',
  '.portfolio-donut',
  '.data-table'
].join(',');

function rectsOverlap(a, b, pad = 8) {
  return !(
    a.right + pad < b.left ||
    a.left - pad > b.right ||
    a.bottom + pad < b.top ||
    a.top - pad > b.bottom
  );
}

export function resolveSafeAnchor(preferredSpot = 'corner') {
  if (typeof window === 'undefined' || window.innerWidth < 1240) return 'corner';
  if (document.querySelector('dialog[open]')) return 'corner';
  if (preferredSpot !== 'guide') return 'corner';

  // Candidate "guide" safe zone: upper-right whitespace beside page header (x: right 595px, y: 80px..288px)
  const candidate = {
    left: window.innerWidth - 615,
    right: window.innerWidth - 20,
    top: 80,
    bottom: 372
  };
  const protectedNodes = document.querySelectorAll(`#investor-main :is(${PROTECTED_SELECTORS})`);
  for (const node of protectedNodes) {
    const rect = node.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && rectsOverlap(candidate, rect, 6)) {
      return 'corner';
    }
  }
  return 'guide';
}

export function renderLinaHelp({ id, question, answer, href }, { T, esc, image }) {
  return `<details id="lina-help-${esc(id)}" class="result">
    <summary>Lina · ${esc(question)}</summary>
    <div class="lina-panel"><img src="${esc(image("explicando"))}" alt="">
      <div><p>${esc(answer)}</p>
        <a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${T("Consultar fonte", "View source")} ↗</a>
        <button class="btn outline" type="button" data-action="open-lina-voice">${T("Conversar por voz", "Talk by voice")}</button>
      </div>
    </div>
  </details>`;
}

export class LinaPresenceController {
  constructor(language, updateWidget) {
    this.language = language;
    this.updateWidget = updateWidget;
    this.hint = null;
    this.spot = 'corner';
    this._tourCarry = null;
  }

  say(pose = 'explicando', pt, en = pt, { spot = 'guide' } = {}) {
    const message = this.language() === 'en' ? en : pt;
    if (!message) return;
    const inline = document.querySelector('dialog[open] [data-lina-presence]');
    if (inline) {
      inline.querySelector('img').src = './assets/lina-' + pose + '.webp';
      inline.querySelector('p').textContent = message;
      inline.hidden = false;
    }
    const nextSpot = resolveSafeAnchor(spot);
    if (this.hint?.message === message && this.hint.pose === pose && this.spot === nextSpot) return;
    this.hint = { pose, message };
    this.spot = nextSpot;
    this.updateWidget();
  }

  prepareTourStep(pt, en = pt) {
    this._tourCarry = { pt, en };
  }

  consumeTourStep() {
    if (!this._tourCarry) return false;
    const { pt, en } = this._tourCarry;
    this._tourCarry = null;
    requestAnimationFrame(() => {
      this.say('explicando', pt, en, { spot: 'guide' });
    });
    return true;
  }

  dismiss() {
    if (!this.hint && this.spot === 'corner') return;
    this.hint = null;
    this.spot = 'corner';
    this.updateWidget();
  }

  isOpen() {
    return Boolean(this.hint);
  }
}

export function installLinaPresence(getLanguage, updateWidget) {
  window.__lina = new LinaPresenceController(getLanguage, updateWidget);
  return window.__lina;
}

export const linaPanel = '<div class="lina-panel" data-lina-presence hidden role="status"><img alt=""><div><b>Lina</b><p></p></div></div>';

export function installLinaPortrait(host) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let portrait = null;
  let currentTarget = null;
  let currentMode = null;
  let loadingTarget = null;
  let generation = 0;

  function clear() {
    generation++;
    portrait?.dispose();
    portrait = null;
    currentTarget = null;
    currentMode = null;
    loadingTarget = null;
  }

  function sync() {
    const companion = host.querySelector('.lina-companion');
    const voice = document.querySelector('#voice-overlay[open] .voice-panel');
    const activeContainer = voice || companion;
    const target = activeContainer?.querySelector('.lina-portrait');
    const presence = companion?.dataset.presence || 'active';
    const mode = voice ? 'voice' : 'bust';

    if (!target || presence === 'hidden' || reduced.matches) {
      clear();
      return;
    }

    const paused = presence === 'paused' && !voice;
    const animation = activeContainer.dataset.animation || 'idle';

    if (portrait && currentTarget === target && currentMode === mode) {
      portrait.setPaused(paused);
      if (!paused) portrait.setState(animation);
      return;
    }

    if (loadingTarget === target) return;
    clear();

    const request = generation;
    loadingTarget = target;
    import('./landing-scene.js')
      .then(({ mountLinaPortrait }) => {
        if (request !== generation || !target.isConnected) return;
        portrait = mountLinaPortrait(target, { framed: mode });
        currentTarget = target;
        currentMode = mode;
        if (portrait) {
          portrait.setState(animation);
          portrait.setPaused(paused);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (request === generation) loadingTarget = null;
      });
  }

  reduced.addEventListener('change', sync);
  window.addEventListener('resize', () => {
    if (window.__lina?.hint) {
      const next = resolveSafeAnchor('guide');
      if (next !== window.__lina.spot) {
        window.__lina.spot = next;
        window.__lina.updateWidget?.();
      }
    }
  });
  window.addEventListener('pagehide', clear);
  window.addEventListener('pageshow', sync);
  return sync;
}
