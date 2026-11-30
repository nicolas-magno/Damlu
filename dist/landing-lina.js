// Public landing guide. The repository currently has whole-body artwork poses,
// not a rigged character or an exported .riv runtime file.
const POSES = Object.freeze({
  idle: 'ola',
  entering: 'ola',
  walking: 'ola',
  greeting: 'ola',
  listening: 'pensando',
  thinking: 'pensando',
  speaking: 'explicando',
  explaining: 'explicando',
  pointing: 'explicando',
  celebrating: 'comemorando',
  exiting: 'ola'
});

const CHAPTERS = Object.freeze({
  hero: ['entering', 'idle'],
  world: ['pointing', 'explaining'],
  conversion: ['thinking', 'explaining'],
  transparency: ['explaining', 'pointing'],
  lina: ['entering', 'greeting', 'idle'],
  final: ['greeting', 'celebrating']
});

const clamp = value => Math.max(0, Math.min(1, Number(value) || 0));
const url = pose => `./assets/lina-${pose}.webp`;

/**
 * Mount an illustrated Lina with transitions between the existing full-body poses.
 * The host must be a dedicated empty element. Speech is opt-in through setVoiceState;
 * this controller never asks for microphone access or plays sound.
 *
 * @param {HTMLElement} host
 * @param {{initialState?: keyof typeof POSES, onStateChange?: (state:string)=>void}} options
 * @returns {{setState: (state:string)=>void, setChapter:(chapter:string,progress:number)=>void,
 *   setProgress:(progress:number)=>void,
 *   setPointer:(x:number,y:number)=>void, setVoiceState:(state:string|null)=>void,
 *   getState:()=>string, dispose:()=>void}}
 */
export function mountLandingLina(host, options = {}) {
  if (!(host instanceof HTMLElement)) throw new TypeError('Lina needs an HTML host');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const stage = document.createElement('div');
  stage.className = 'landing-lina-stage';
  stage.setAttribute('aria-hidden', 'true');
  stage.innerHTML = '<div class="landing-lina-aura"></div><div class="landing-lina-figure"><img class="landing-lina-pose is-active" draggable="false" alt=""><img class="landing-lina-pose" draggable="false" alt=""></div>';
  const images = [...stage.querySelectorAll('.landing-lina-pose')];
  host.replaceChildren(stage);
  let current = POSES[options.initialState] ? options.initialState : 'idle';
  let visible = 0;
  let swapId = 0;
  let disposed = false;
  let voiceState = null;
  let currentChapter = 'lina';
  let chapterProgress = 0;
  images[0].src = url(POSES[current]);
  images[1].src = images[0].src;
  stage.dataset.state = current;
  stage.dataset.motion = reduced.matches ? 'reduced' : 'full';

  function present(state) {
    if (disposed || !Object.hasOwn(POSES, state) || state === current) return;
    current = state;
    stage.dataset.state = state;
    options.onStateChange?.(state);
    const nextPose = url(POSES[state]);
    const top = images[visible];
    if (top.getAttribute('src') === nextPose) return;
    const next = images[1 - visible];
    next.src = nextPose;
    const thisSwap = ++swapId;
    const show = () => {
      if (disposed || thisSwap !== swapId) return;
      next.classList.add('is-active');
      top.classList.remove('is-active');
      visible = 1 - visible;
    };
    if (reduced.matches || next.complete && next.naturalWidth > 0) show();
    else next.decode().then(show).catch(show);
  }

  function setState(state) { present(state); }

  function setChapter(chapter, progress = 0) {
    if (disposed) return;
    const steps = CHAPTERS[chapter];
    if (!steps) return;
    const p = clamp(progress);
    currentChapter = chapter;
    chapterProgress = p;
    stage.style.setProperty('--lina-chapter-progress', p);
    const index = Math.min(steps.length - 1, Math.floor(p * steps.length));
    present(voiceState || steps[index]);
  }

  function setProgress(progress) { setChapter(currentChapter, progress); }

  function setPointer(x = 0, y = 0) {
    if (disposed || reduced.matches) return;
    stage.style.setProperty('--lina-pointer-x', Math.max(-1, Math.min(1, Number(x) || 0)));
    stage.style.setProperty('--lina-pointer-y', Math.max(-1, Math.min(1, Number(y) || 0)));
  }

  function setVoiceState(state) {
    voiceState = state === 'listening' || state === 'speaking' ? state : null;
    if (voiceState) present(voiceState);
    else setChapter(currentChapter, chapterProgress);
  }

  function onMotionChange() {
    stage.dataset.motion = reduced.matches ? 'reduced' : 'full';
    if (reduced.matches) setPointer(0, 0);
  }
  reduced.addEventListener('change', onMotionChange);
  return {
    setState, setChapter, setProgress, setPointer, setVoiceState,
    getState: () => current,
    dispose() {
      if (disposed) return;
      disposed = true;
      swapId++;
      reduced.removeEventListener('change', onMotionChange);
      stage.remove();
    }
  };
}
