import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

let sharedDecoder = null;
let activeUsers = 0;
let pendingLoads = 0;

const STATE_CLIPS = {
  idle: ['idle', 'Idle'],
  entering: ['wave_hello', 'Enter'],
  float: ['walk_float', 'Float'],
  wave: ['wave_hello', 'Wave'],
  point: ['point_focus', 'Point'],
  listen: ['listen', 'Listen'],
  think: ['think', 'Think'],
  talk: ['talk', 'Speak'],
  explain: ['explain_open_hands', 'Explain'],
  celebrate: ['celebrate', 'Celebrate'],
  exiting: ['Exit'],
  unavailable: ['listen', 'Listen'],
  curious: ['listen', 'Listen']
};
const STATE_ALIASES = {
  floating: 'float', greeting: 'wave', pointing: 'point', listening: 'listen',
  thinking: 'think', speaking: 'talk', explaining: 'explain', celebrating: 'celebrate'
};
const ONE_SHOTS = new Set(['entering', 'wave', 'point', 'explain', 'celebrate', 'exiting']);
const FADE_SECONDS = 0.45;

function releaseSharedDecoder() {
  if (activeUsers > 0 || pendingLoads > 0) return;
  sharedDecoder?.dispose();
  sharedDecoder = null;
}

function loadLinaGLB(mobile) {
  const url = mobile ? './assets/lina-mobile.glb' : './assets/lina.glb';
  sharedDecoder ??= new DRACOLoader().setDecoderPath('./assets/draco/').setWorkerLimit(1);
  pendingLoads++;
  return new GLTFLoader()
    .setDRACOLoader(sharedDecoder)
    .loadAsync(url)
    .finally(() => {
      pendingLoads--;
      releaseSharedDecoder();
    });
}

function disposeHierarchy(root) {
  const disposables = new Set();
  const bitmaps = new Set();
  root.traverse(node => {
    if (node.skeleton) disposables.add(node.skeleton);
    if (node.geometry) disposables.add(node.geometry);
    if (node.material) {
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of mats) {
        if (!mat) continue;
        disposables.add(mat);
        for (const value of Object.values(mat)) {
          if (!value?.isTexture) continue;
          disposables.add(value);
          const image = value.source?.data;
          if (typeof image?.close === 'function') bitmaps.add(image);
        }
      }
    }
  });
  for (const item of disposables) item.dispose?.();
  for (const bitmap of bitmaps) bitmap.close();
}

function tuneMaterials(root) {
  root.traverse(node => {
    if (!node.isMesh) return;
    node.frustumCulled = false;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      if (!mat) continue;
      if ('envMapIntensity' in mat) mat.envMapIntensity = 0.85;
      mat.needsUpdate = true;
    }
  });
}

export function mountLinaModel(parent, {
  mobile = false,
  reducedMotion = false,
  onGestureFinished = () => {},
  onReady = () => {}
} = {}) {
  const group = new THREE.Group();
  parent.add(group);
  activeUsers++;

  let disposed = false;
  let gltf = null;
  let mixer = null;
  let currentAction = null;
  let finishedAction = null;
  let transition = null;
  let requested = 'idle';
  let current = 'idle';
  let repeatGesture = false;
  let gazeX = 0;
  let gazeY = 0;
  let elapsed = 0;
  let blinkAt = 2.5 + Math.random() * 2.5;
  let idleHasBlinks = false;
  let speech = 0;
  let curiosity = 0;
  let smile = 0;

  const actions = new Map();
  const gaze = [];
  const face = [];
  const chestBreath = { bone: null, base: new THREE.Vector3() };

  function actionFor(state) {
    return STATE_CLIPS[state].map(name => actions.get(name)).find(Boolean);
  }

  function transitionWeight(action, blend) {
    const progress = blend.elapsed / FADE_SECONDS;
    return THREE.MathUtils.lerp(blend.weights.get(action) ?? 0, Number(action === blend.target), progress);
  }

  function play(state, immediate = false) {
    current = state;
    if (!mixer) return;
    const next = actionFor(state) || actionFor('idle');
    if (!next) return;
    const previous = currentAction;
    if (next === previous && !immediate) return;
    const interrupted = transition;
    const blendNow = previous && !immediate && !reducedMotion;
    const weights = new Map();
    if (blendNow) {
      if (interrupted) {
        for (const action of interrupted.weights.keys()) weights.set(action, transitionWeight(action, interrupted));
      } else {
        weights.set(previous, 1);
      }
    }
    const reuse = weights.has(next) && next.isScheduled();
    if (!weights.has(next)) weights.set(next, 0);

    currentAction = next;
    if (!reuse) next.reset();
    next.paused = false;
    next.setEffectiveTimeScale(1).setEffectiveWeight(1);
    const once = ONE_SHOTS.has(state);
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    if (reducedMotion) {
      next.time = state === 'idle' ? 0 : next.getClip().duration * 0.38;
      next.paused = true;
    }
    next.play();

    if (!blendNow) {
      for (const action of interrupted?.weights.keys() ?? [previous]) {
        if (action && action !== next) action.stop();
      }
      transition = null;
      return;
    }
    transition = { target: next, weights, elapsed: 0, manual: Boolean(interrupted) };
    if (interrupted) {
      // A native crossfade starts its outgoing action at full weight. On
      // interruption, continue from the mixture already visible on screen.
      for (const [action, weight] of weights) action.setEffectiveWeight(weight);
    } else {
      previous.crossFadeTo(next, FADE_SECONDS, false);
    }
  }

  function onFinished({ action }) {
    if (action === currentAction) finishedAction = action;
  }

  function restoreProceduralPose() {
    for (const { bone, base } of gaze) bone.quaternion.copy(base);
    if (chestBreath.bone) chestBreath.bone.scale.copy(chestBreath.base);
    for (const target of face) target.values[target.index] = target.base;
  }

  loadLinaGLB(mobile)
    .then(loaded => {
      if (disposed) {
        disposeHierarchy(loaded.scene);
        return;
      }
      gltf = loaded;
      tuneMaterials(gltf.scene);
      group.add(gltf.scene);

      gltf.scene.traverse(node => {
        const names = node.morphTargetDictionary;
        if (!names) return;
        for (const name of ['blink_L', 'blink_R', 'smile', 'curious', 'mouth_open', 'mouth_o', 'mouth_e']) {
          if (!(name in names)) continue;
          const values = node.morphTargetInfluences;
          const index = names[name];
          face.push({ name, values, index, base: values[index] });
        }
      });

      for (const [names, horizontal, vertical, eye = false] of [
        [['Chest'], 0.075, 0.035],
        [['Head'], 0.21, 0.12],
        [['Eye.L', 'EyeL', 'Eye_L'], 0.12, 0.075, true],
        [['Eye.R', 'EyeR', 'Eye_R'], 0.12, 0.075, true]
      ]) {
        const bone = names.map(name => gltf.scene.getObjectByName(name)).find(Boolean);
        if (bone) gaze.push({ bone, horizontal, vertical, eye, base: bone.quaternion.clone() });
      }
      chestBreath.bone = gltf.scene.getObjectByName('Chest');
      if (chestBreath.bone) chestBreath.base.copy(chestBreath.bone.scale);

      mixer = new THREE.AnimationMixer(gltf.scene);
      for (const clip of gltf.animations) actions.set(clip.name, mixer.clipAction(clip));
      idleHasBlinks = Boolean(actionFor('idle')?.getClip().tracks.some(track => /^Lid.*\.scale$/.test(track.name)));
      mixer.addEventListener('finished', onFinished);
      play(requested, true);
      mixer.update(0);
      for (const { bone, base } of gaze) base.copy(bone.quaternion);
      if (chestBreath.bone) chestBreath.base.copy(chestBreath.bone.scale);
      for (const target of face) target.base = target.values[target.index];
      onReady(true);
    })
    .catch(() => {
      if (!disposed) onReady(false);
    });

  return {
    group,
    setState(state, { restart = false } = {}) {
      const canonical = Object.hasOwn(STATE_ALIASES, state) ? STATE_ALIASES[state] : state;
      const next = Object.hasOwn(STATE_CLIPS, canonical) ? canonical : 'idle';
      if (requested === next) {
        if (!restart) return;
        if (current === next) {
          repeatGesture = !reducedMotion && ONE_SHOTS.has(next);
          return;
        }
      }
      repeatGesture = false;
      requested = next;
      play(next);
    },
    setReducedMotion(value) {
      if (reducedMotion === value) return;
      reducedMotion = value;
      if (!mixer) return;
      restoreProceduralPose();
      repeatGesture = false;
      play(current, true);
    },
    update(dt, pointerX = 0, pointerY = 0) {
      if (!mixer) return;
      restoreProceduralPose();
      if (transition) {
        transition.elapsed = Math.min(FADE_SECONDS, transition.elapsed + dt);
        if (transition.manual) {
          for (const action of transition.weights.keys()) action.setEffectiveWeight(transitionWeight(action, transition));
        }
      }
      mixer.update(reducedMotion ? 0 : dt);
      if (transition?.elapsed === FADE_SECONDS) {
        for (const action of transition.weights.keys()) {
          if (action !== currentAction) action.stop();
        }
        transition = null;
      }
      if (finishedAction) {
        if (finishedAction === currentAction && current !== 'exiting') {
          const completed = current;
          if (repeatGesture) play(current, true);
          else play('idle');
          repeatGesture = false;
          onGestureFinished(completed);
        }
        finishedAction = null;
      }

      const clamp = value => THREE.MathUtils.clamp(value, -1, 1);
      gazeX = reducedMotion ? 0 : THREE.MathUtils.damp(gazeX, clamp(pointerX), 5.2, dt);
      gazeY = reducedMotion ? 0 : THREE.MathUtils.damp(gazeY, clamp(pointerY), 5.2, dt);
      for (const { bone, base, horizontal, vertical, eye } of gaze) {
        base.copy(bone.quaternion);
        if (eye) {
          // The eye bone's local Y follows its forward axis.
          bone.rotateZ(gazeX * horizontal);
          bone.rotateX(-gazeY * vertical);
        } else {
          bone.rotateY(gazeX * horizontal);
          bone.rotateX(gazeY * vertical);
        }
      }

      if (!reducedMotion) elapsed += dt;
      if (chestBreath.bone) {
        chestBreath.base.copy(chestBreath.bone.scale);
        if (!reducedMotion) chestBreath.bone.scale.y *= 1 + 0.006 * Math.sin(elapsed * 2.2);
      }

      const blinkPhase = (elapsed - blinkAt) / 0.17;
      const proceduralBlink = !reducedMotion && !(current === 'idle' && idleHasBlinks);
      const blink = proceduralBlink && blinkPhase >= 0 && blinkPhase <= 1 ? Math.sin(Math.PI * blinkPhase) : 0;
      if (blinkPhase > 1) blinkAt = elapsed + 2.5 + Math.random() * 2.5;
      const talking = !reducedMotion && current === 'talk';
      speech = THREE.MathUtils.damp(speech, talking ? 1 : 0, 20, dt);
      curiosity = THREE.MathUtils.damp(curiosity, current === 'curious' ? 0.8 : 0, 10, dt);
      smile = THREE.MathUtils.damp(smile, current === 'wave' || current === 'celebrate' ? 0.45 : 0, 9, dt);
      const syllable = Math.max(0, Math.sin(elapsed * 17) * 0.58 + Math.sin(elapsed * 28) * 0.42);
      const round = 0.5 + 0.5 * Math.sin(elapsed * 5);
      const articulation = reducedMotion ? 0 : speech * syllable;
      const expression = {
        blink_L: blink,
        blink_R: blink,
        smile: reducedMotion ? 0 : smile,
        curious: reducedMotion ? (current === 'curious' ? 0.65 : 0) : curiosity,
        mouth_open: articulation * 0.72,
        mouth_o: articulation * round * 0.58,
        mouth_e: articulation * (1 - round) * 0.52
      };
      for (const target of face) {
        target.base = target.values[target.index];
        target.values[target.index] = Math.max(target.base, expression[target.name]);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      activeUsers--;
      releaseSharedDecoder();
      if (gltf) {
        mixer?.removeEventListener('finished', onFinished);
        mixer?.stopAllAction();
        mixer?.uncacheRoot(gltf.scene);
        disposeHierarchy(gltf.scene);
      }
      group.clear();
      group.removeFromParent();
    }
  };
}

export function mountLinaPortrait(host, { framed = 'bust' } = {}) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'low-power'
    });
  } catch {
    return null;
  }

  host.append(canvas);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff1de, 0x24555e, 1.95));

  const keyLight = new THREE.DirectionalLight(0xffe6cc, 2.45);
  keyLight.position.set(-2.1, 2.9, 3.8);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x64e2ec, 1.55);
  rimLight.position.set(2.3, 2.1, -2.6);
  scene.add(rimLight);

  const fillLight = new THREE.PointLight(0xb9d8ff, 1.35, 7);
  fillLight.position.set(1.5, 1.1, 2.4);
  scene.add(fillLight);

  const camera = new THREE.PerspectiveCamera(framed === 'voice' ? 28 : 30, 1, 0.1, 20);
  if (framed === 'voice') {
    camera.position.set(0.0, 1.34, 2.12);
    camera.lookAt(-0.02, 1.30, 0.0);
  } else {
    camera.position.set(0.0, 1.31, 2.26);
    camera.lookAt(-0.02, 1.27, 0.0);
  }

  let raf = 0;
  let visible = true;
  let paused = false;
  let lost = false;
  let last = performance.now();
  let pointerX = 0;
  let pointerY = 0;
  let focus = null;

  const model = mountLinaModel(scene, {
    mobile: true,
    reducedMotion: motion.matches,
    onReady(ready) {
      if (ready && !lost) {
        model.group.rotation.y = 0.08;
        host.dataset.lina3d = 'ready';
        renderOnce();
        schedule();
      }
    }
  });

  function syncSize() {
    const width = host.clientWidth || 116;
    const height = host.clientHeight || 136;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  function renderOnce() {
    if (lost || host.dataset.lina3d !== 'ready') return;
    syncSize();
    model.update(0, focus?.x ?? pointerX, focus?.y ?? pointerY);
    renderer.render(scene, camera);
  }

  function schedule() {
    if (!raf && visible && !paused && !motion.matches && !document.hidden && !lost && host.dataset.lina3d === 'ready') {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }

  function tick(now) {
    raf = 0;
    if (!visible || paused || motion.matches || document.hidden || lost) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    keyLight.position.x = -2.1 + pointerX * 0.65;
    keyLight.position.y = 2.9 - pointerY * 0.45;
    model.update(dt, focus?.x ?? pointerX, focus?.y ?? pointerY);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(tick);
  }

  const resizeObserver = new ResizeObserver(() => {
    syncSize();
    if (paused || motion.matches) renderOnce();
  });
  resizeObserver.observe(host);

  const intersectionObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updatePlayback();
  });
  intersectionObserver.observe(host);

  function onPointerMove(event) {
    const bounds = host.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    pointerX = THREE.MathUtils.clamp(((event.clientX - bounds.left) / bounds.width) * 2 - 1, -1.2, 1.2);
    pointerY = THREE.MathUtils.clamp(((event.clientY - bounds.top) / bounds.height) * 2 - 1, -1.2, 1.2);
  }

  function onPointerLeave() {
    pointerX = 0;
    pointerY = 0;
  }

  function onContextLost(event) {
    event.preventDefault();
    lost = true;
    cancelAnimationFrame(raf);
    raf = 0;
    delete host.dataset.lina3d;
  }

  function updatePlayback() {
    if (!visible || paused || document.hidden || motion.matches) {
      cancelAnimationFrame(raf);
      raf = 0;
      if (visible && !document.hidden && motion.matches) renderOnce();
    } else {
      schedule();
    }
  }

  function onMotionChange() {
    model.setReducedMotion(motion.matches);
    updatePlayback();
  }

  canvas.addEventListener('webglcontextlost', onContextLost);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerleave', onPointerLeave);
  document.addEventListener('visibilitychange', updatePlayback);
  motion.addEventListener('change', onMotionChange);
  syncSize();

  return {
    setState(state, options) {
      model.setState(state, options);
      if (paused || motion.matches) renderOnce();
      else schedule();
    },
    setFocus(x, y) {
      focus = Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
    },
    setPaused(nextPaused) {
      paused = Boolean(nextPaused);
      host.dataset.paused = String(paused);
      if (paused) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else {
        schedule();
      }
    },
    dispose() {
      cancelAnimationFrame(raf);
      raf = 0;
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', updatePlayback);
      motion.removeEventListener('change', onMotionChange);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      model.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      delete host.dataset.lina3d;
      delete host.dataset.paused;
    }
  };
}
