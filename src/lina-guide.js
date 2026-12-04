import { Rive, Fit, Layout, RuntimeLoader } from '@rive-app/canvas';

RuntimeLoader.setWasmUrl('./assets/rive.wasm');

export function exchangeExplanation(result, spreadBps, lang, format) {
  const increase = Math.round((result.effectiveQuoteBRL - result.quoteBRL) * 100) / 100;
  const spread = new Intl.NumberFormat(lang === 'pt' ? 'pt-BR' : 'en-US', {maximumFractionDigits: 2}).format(spreadBps / 100);
  return lang === 'pt'
    ? `A cotação base é ${format(result.quoteBRL)} por dólar. O spread fictício de ${spread}% acrescenta ${format(increase)} por dólar; por isso, o câmbio efetivo é ${format(result.effectiveQuoteBRL)} por dólar.`
    : `The base rate is ${format(result.quoteBRL)} per dollar. The fictional ${spread}% spread adds ${format(increase)} per dollar, so the effective rate is ${format(result.effectiveQuoteBRL)} per dollar.`;
}

export function mountLinaGuide({ result, spreadBps, lang, format, active = false, onActiveChange }) {
  const home = document.getElementById('lina-guide-home');
  const dock = document.getElementById('fx-guide-dock');
  const base = document.getElementById('fx-base-row');
  const effective = document.getElementById('fx-effective-row');
  if (!home || !dock || !base || !effective || !result) return null;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const guide = document.createElement('div');
  guide.className = 'lina-guide';
  guide.innerHTML = `<div class="lina-guide-art"><img src="./assets/lina-ola.webp" alt="" draggable="false"><canvas aria-hidden="true" hidden></canvas></div><div class="lina-guide-copy" hidden><div class="lina-guide-title"><b>Lina</b><button type="button" class="lina-guide-close" data-lina-close aria-label="${lang === 'pt' ? 'Dispensar explicação da Lina' : 'Dismiss Lina explanation'}">×</button></div><p role="status"></p><button type="button" class="lina-guide-speak" data-lina-speak>${lang === 'pt' ? 'Ouvir explicação' : 'Listen to explanation'}</button></div>`;
  const art = guide.querySelector('.lina-guide-art');
  const fallback = art.querySelector('img');
  const canvas = art.querySelector('canvas');
  const copy = guide.querySelector('.lina-guide-copy');
  const speechButton = guide.querySelector('[data-lina-speak]');
  const message = exchangeExplanation(result, spreadBps, lang, format);
  copy.querySelector('p').textContent = message;
  let rive = null;
  let animation = null;
  let disposed = false;
  let utterance = null;
  let open = active;

  function setPose(pointing) {
    fallback.src = pointing ? './assets/lina-explicando.webp' : './assets/lina-ola.webp';
    const property = rive?.viewModelInstance?.boolean('pointing');
    if (property) property.value = pointing;
  }
  function stopSpeech() {
    if (utterance) {
      speechSynthesis.cancel();
      utterance = null;
    }
    speechButton.textContent = lang === 'pt' ? 'Ouvir explicação' : 'Listen to explanation';
  }
  function move(to, animate) {
    animation?.cancel();
    animation = null;
    const first = guide.getBoundingClientRect();
    to.append(guide);
    if (!animate || reduced.matches || matchMedia('(max-width: 700px)').matches || first.width === 0) return;
    const last = guide.getBoundingClientRect();
    const dx = first.left - last.left;
    const dy = first.top - last.top;
    animation = guide.animate([
      {transform: `translate(${dx}px, ${dy}px)`},
      {transform: 'translate(0, 0)'}
    ], {duration: 520, easing: 'cubic-bezier(.2,.75,.25,1)'});
    animation.onfinish = animation.oncancel = () => { animation = null; };
  }
  function activate(animate = true) {
    if (disposed || open && guide.parentElement === dock) return;
    open = true;
    onActiveChange(true);
    base.classList.add('fx-rate-highlight');
    effective.classList.add('fx-rate-highlight');
    dock.hidden = false;
    copy.hidden = false;
    effective.scrollIntoView({block: 'center', behavior: reduced.matches ? 'instant' : 'smooth'});
    move(dock, animate);
    setPose(true);
  }
  function dismiss(animate = true) {
    const restoreFocus = guide.contains(document.activeElement);
    if (disposed || !open) return;
    open = false;
    onActiveChange(false);
    stopSpeech();
    base.classList.remove('fx-rate-highlight');
    effective.classList.remove('fx-rate-highlight');
    copy.hidden = true;
    move(home, animate);
    setPose(false);
    dock.hidden = true;
    if (restoreFocus) {
      const trigger = home.querySelector('button');
      if (!trigger && !base.hasAttribute('tabindex')) base.tabIndex = -1;
      (trigger ?? base).focus();
    }
  }
  function speak() {
    if (!('speechSynthesis' in window)) return;
    if (utterance) { stopSpeech(); return; }
    utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = lang === 'pt' ? 'pt-BR' : 'en-US';
    utterance.onend = utterance.onerror = () => {
      utterance = null;
      speechButton.textContent = lang === 'pt' ? 'Ouvir explicação' : 'Listen to explanation';
    };
    speechButton.textContent = lang === 'pt' ? 'Parar áudio' : 'Stop audio';
    setPose(true);
    speechSynthesis.speak(utterance);
  }
  guide.querySelector('[data-lina-close]').addEventListener('click', () => dismiss());
  speechButton.addEventListener('click', speak);
  guide.addEventListener('keydown', event => {
    if (event.key === 'Escape' && open && !event.defaultPrevented) {
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    }
  });
  (active ? dock : home).append(guide);
  if (active) {
    dock.hidden = false;
    copy.hidden = false;
    base.classList.add('fx-rate-highlight');
    effective.classList.add('fx-rate-highlight');
    setPose(true);
  } else {
    dock.hidden = true;
  }
  fetch('./assets/lina.riv', {method: 'HEAD'}).then(response => {
    if (!response.ok || disposed) return;
    rive = new Rive({
      src: './assets/lina.riv',
      canvas,
      artboard: 'Lina',
      stateMachine: 'Lina guide',
      autoplay: true,
      autoBind: true,
      layout: new Layout({fit: Fit.Contain}),
      onLoad: () => {
        if (disposed) return;
        setPose(open);
        canvas.hidden = false;
        fallback.hidden = true;
        rive.resizeDrawingSurfaceToCanvas();
      },
      onLoadError: error => console.warn('Lina Rive asset could not load', error)
    });
  }).catch(() => {});
  return {
    activate,
    dismiss,
    dispose() {
      disposed = true;
      animation?.cancel();
      stopSpeech();
      rive?.cleanup();
      guide.remove();
    }
  };
}
