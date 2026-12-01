export class LinaPresenceController {
  constructor(language, updateWidget) {
    this.language = language;
    this.updateWidget = updateWidget;
  }

  say(pose = "explicando", pt, en = pt) {
    const message = this.language() === "en" ? en : pt;
    if (!message) return;
    const inline = document.querySelector("dialog[open] [data-lina-presence]");
    if (inline) {
      inline.querySelector("img").src = "./assets/lina-" + pose + ".webp";
      inline.querySelector("p").textContent = message;
      inline.hidden = false;
    }
    if (this.hint?.message === message && this.hint.pose === pose) return;
    this.hint = { pose, message };
    this.updateWidget();
  }

  dismiss() {
    if (!this.hint) return;
    this.hint = null;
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
  let portrait, currentTarget, loadingTarget;
  let generation = 0;
  function clear() {
    generation++;
    portrait?.dispose();
    portrait = currentTarget = loadingTarget = null;
  }

  function sync() {
    const dock = host.querySelector('.lina-dock');
    const voice = document.querySelector('#voice-overlay[open] .voice-panel');
    const container = voice || dock;
    const target = container?.querySelector('.lina-portrait');
    if (!target || dock.dataset.presence !== 'active' || reduced.matches) {
      clear();
      return;
    }
    if (portrait && currentTarget === target) {
      portrait.setState(container.dataset.animation);
      return;
    }
    if (loadingTarget === target) return;
    clear();
    const request = generation;
    loadingTarget = target;
    import('./landing-scene.js').then(({ mountLinaPortrait }) => {
      if (request !== generation || !target.isConnected) return;
      portrait = mountLinaPortrait(target);
      currentTarget = target;
      portrait?.setState(container.dataset.animation);
    }).catch(() => {}).finally(() => {
      if (request === generation) loadingTarget = null;
    });
  }

  reduced.addEventListener('change', sync);
  window.addEventListener('pagehide', clear);
  window.addEventListener('pageshow', sync);
  return sync;
}
