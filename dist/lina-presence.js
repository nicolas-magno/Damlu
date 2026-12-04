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
    this.guidance = null;
    this._hintRevision = 0;
    this._hintTimer = null;
    this._tourCarry = null;
  }

  say(pose = 'explicando', pt, en = pt, { spot = 'guide', reveal = false, repeat = false, duration = 0 } = {}) {
    const message = this.language() === 'en' ? en : pt;
    if (!message) return;
    const inline = document.querySelector('dialog[open] [data-lina-presence]');
    if (inline) {
      inline.querySelector('img').src = './assets/lina-' + pose + '.webp';
      inline.querySelector('p').textContent = message;
      inline.hidden = false;
    }
    const nextSpot = resolveSafeAnchor(spot);
    if (!repeat && this.hint?.message === message && this.hint.pose === pose && this.hint.reveal === reveal && this.spot === nextSpot) return;
    clearTimeout(this._hintTimer);
    this._hintTimer = duration > 0 ? setTimeout(() => this.dismiss(), duration) : null;
    this.hint = { pose, message, reveal, revision: ++this._hintRevision };
    this.spot = nextSpot;
    this.updateWidget();
  }

  guide(target) {
    if (this.guidance === target) return;
    this.guidance = target;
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
    clearTimeout(this._hintTimer);
    this._hintTimer = null;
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

const FIELD = 'input:not([type="hidden"], [type="password"], :disabled, [readonly]), textarea:not(:disabled, [readonly]), select:not(:disabled)';
const HELP = '[data-lina-help], .invest-explain > summary, .policy-question > summary';

export function bindLinaGuidance(screen, presence) {
  let focused = null;
  let hovered = null;
  const targetInScreen = (target, selector) => {
    const control = target?.closest?.(selector);
    return control && screen.contains(control) ? control : null;
  };
  const sync = () => presence.guide((hovered?.isConnected && hovered) || (focused?.isConnected && focused) || null);

  screen.addEventListener('focusin', event => {
    focused = targetInScreen(event.target, `${FIELD}, ${HELP}`);
    sync();
  });
  screen.addEventListener('focusout', event => {
    focused = targetInScreen(event.relatedTarget, `${FIELD}, ${HELP}`);
    sync();
  });
  screen.addEventListener('pointerover', event => {
    if (event.pointerType === 'touch') return;
    hovered = targetInScreen(event.target, HELP);
    sync();
  });
  screen.addEventListener('pointerout', event => {
    if (!hovered || event.pointerType === 'touch') return;
    hovered = targetInScreen(event.relatedTarget, HELP);
    sync();
  });
  return () => {
    hovered = focused = null;
    presence.guide(null);
  };
}

const FALLBACK_POSES = {
  pointing: 'explicando',
  explaining: 'explicando',
  listening: 'pensando',
  thinking: 'pensando',
  speaking: 'explicando',
  celebrating: 'comemorando',
  unavailable: 'alerta'
};

export const linaPanel = '<div class="lina-panel" data-lina-presence hidden role="status"><img alt=""><div><b>Lina</b><p></p></div></div>';

export function installLinaPortrait(host, presenceController) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let portrait = null;
  let currentTarget = null;
  let currentMode = null;
  let loadingTarget = null;
  let generation = 0;
  let desired = null;
  let lastCelebration = null;

  function clear() {
    generation++;
    portrait?.dispose();
    portrait = null;
    currentTarget = null;
    currentMode = null;
    loadingTarget = null;
    lastCelebration = null;
  }

  function applyPortraitState() {
    if (!portrait || !desired) return;
    portrait.setPaused(desired.paused);
    if (desired.paused) return;
    const celebration = desired.animation === 'celebrating' ? desired.revision : null;
    const restart = celebration !== null && celebration !== lastCelebration;
    lastCelebration = celebration;
    portrait.setState(desired.animation, { restart });
    const field = desired.guidance;
    if (field?.isConnected) {
      const from = currentTarget.getBoundingClientRect();
      const to = field.getBoundingClientRect();
      const clamp = value => Math.max(-1, Math.min(1, value));
      portrait.setFocus?.(
        clamp((to.left + to.width / 2 - from.left - from.width / 2) / (innerWidth / 2)),
        clamp((to.top + to.height / 2 - from.top - from.height / 2) / (innerHeight / 2))
      );
    } else {
      portrait.setFocus?.(null);
    }
  }

  function sync() {
    const companion = host.querySelector('.lina-companion');
    const voice = document.querySelector('#voice-overlay[open] .voice-panel');
    const activeContainer = voice || companion;
    const target = activeContainer?.querySelector('.lina-portrait');
    const presence = companion?.dataset.presence || 'active';
    const mode = voice ? 'voice' : 'bust';

    if (!target || presence === 'hidden') {
      clear();
      return;
    }

    const paused = presence === 'paused' && !voice;
    const animation = activeContainer.dataset.animation || 'idle';
    desired = {
      paused, animation,
      guidance: voice ? null : presenceController?.guidance,
      revision: presenceController?.hint?.revision ?? null
    };
    const fallback = target.querySelector('img');
    const gentle = paused || reduced.matches;
    const hint = presenceController?.hint;
    const pose = gentle ? 'ola' : animation === 'listening' && hint?.pose === 'alerta' ? 'alerta' : FALLBACK_POSES[animation] || 'ola';
    const source = './assets/lina-' + pose + '.webp';
    if (fallback?.getAttribute('src') !== source) fallback?.setAttribute('src', source);
    if (reduced.matches) {
      clear();
      return;
    }

    if (currentTarget === target && currentMode === mode) {
      applyPortraitState();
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
        applyPortraitState();
      })
      .catch(() => {})
      .finally(() => {
        if (request === generation) loadingTarget = null;
      });
  }

  reduced.addEventListener('change', sync);
  window.addEventListener('resize', () => {
    if (presenceController?.hint) {
      const next = resolveSafeAnchor('guide');
      if (next !== presenceController.spot) {
        presenceController.spot = next;
        presenceController.updateWidget?.();
      }
    }
  });
  window.addEventListener('pagehide', clear);
  window.addEventListener('pageshow', sync);
  return sync;
}
