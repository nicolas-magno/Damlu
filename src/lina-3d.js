import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

let sharedDecoder = null;
let activeUsers = 0;
let pendingLoads = 0;

const STATE_CLIPS = {
  idle: 'Idle',
  entering: 'Enter',
  floating: 'Float',
  greeting: 'Wave',
  pointing: 'Point',
  listening: 'Listen',
  thinking: 'Think',
  speaking: 'Speak',
  explaining: 'Explain',
  celebrating: 'Celebrate',
  exiting: 'Exit',
  unavailable: 'Listen'
};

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
  root.traverse(node => {
    if (node.skeleton) disposables.add(node.skeleton);
    if (node.geometry) disposables.add(node.geometry);
    if (node.material) {
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of mats) {
        disposables.add(mat);
        if (mat.map) disposables.add(mat.map);
      }
    }
  });
  for (const item of disposables) item.dispose?.();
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

export function mountLinaModel(parent, { mobile = false, onReady = () => {} } = {}) {
  const group = new THREE.Group();
  parent.add(group);
  activeUsers++;

  let disposed = false;
  let gltf = null;
  let mixer = null;
  let currentAction = null;
  let currentState = 'idle';
  let desiredState = 'idle';
  let headBone = null;
  let chestBone = null;
  let jawBone = null;
  let gazeX = 0;
  let gazeY = 0;
  let speechClock = 0;

  const actions = new Map();

  function applyState(nextState, immediate = false) {
    desiredState = STATE_CLIPS[nextState] ? nextState : 'idle';
    if (!mixer) return;
    const clipName = STATE_CLIPS[desiredState];
    const nextAction = actions.get(clipName) || actions.get('Idle');
    if (!nextAction || (currentAction === nextAction && currentState === desiredState)) return;

    const prevAction = currentAction;
    currentAction = nextAction;
    currentState = desiredState;

    nextAction.reset();
    nextAction.enabled = true;
    nextAction.setEffectiveTimeScale(1);
    nextAction.setEffectiveWeight(1);

    if (desiredState === 'entering' || desiredState === 'exiting') {
      nextAction.setLoop(THREE.LoopOnce, 1);
      nextAction.clampWhenFinished = true;
    } else {
      nextAction.setLoop(THREE.LoopRepeat, Infinity);
      nextAction.clampWhenFinished = false;
    }

    if (prevAction && prevAction !== nextAction && !immediate) {
      prevAction.fadeOut(0.26);
      nextAction.fadeIn(0.26);
    }
    nextAction.play();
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

      headBone = gltf.scene.getObjectByName('Head');
      chestBone = gltf.scene.getObjectByName('Chest');
      jawBone = gltf.scene.getObjectByName('Jaw');

      mixer = new THREE.AnimationMixer(gltf.scene);
      for (const clip of gltf.animations) {
        actions.set(clip.name, mixer.clipAction(clip));
      }
      mixer.addEventListener('finished', event => {
        if (event.action === actions.get('Enter') && desiredState === 'entering') {
          applyState('idle');
        }
      });

      applyState(desiredState, true);
      mixer.update(0.016);
      onReady(true);
    })
    .catch(() => {
      if (!disposed) onReady(false);
    });

  return {
    group,
    setState(state) {
      applyState(state, false);
    },
    getState() {
      return desiredState;
    },
    update(dt, pointerX = 0, pointerY = 0) {
      if (!mixer) return;
      mixer.update(dt);

      gazeX = THREE.MathUtils.damp(gazeX, THREE.MathUtils.clamp(pointerX, -1, 1), 5.2, dt);
      gazeY = THREE.MathUtils.damp(gazeY, THREE.MathUtils.clamp(pointerY, -1, 1), 5.2, dt);

      if (chestBone) {
        chestBone.rotateY(gazeX * 0.08);
        chestBone.rotateX(gazeY * 0.03);
      }
      if (headBone) {
        // Head bone runs vertically (+Y local = up): rotateY turns left/right, rotateX nods up/down, rotateZ tilts
        headBone.rotateY(gazeX * 0.24);
        headBone.rotateX(gazeY * 0.13);
        headBone.rotateZ(gazeX * -0.06);
      }
      if (jawBone && currentState === 'speaking') {
        speechClock += dt * 13.5;
        const syllable = Math.max(0, Math.sin(speechClock) * 0.6 + Math.sin(speechClock * 1.9) * 0.4);
        jawBone.rotateX(syllable * -0.08);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      activeUsers--;
      releaseSharedDecoder();
      if (gltf) {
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

  const fillLight = new THREE.PointLight(0xffb98a, 1.6, 7);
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

  const model = mountLinaModel(scene, {
    mobile: true,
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
    model.update(0.016, pointerX, pointerY);
    renderer.render(scene, camera);
  }

  function schedule() {
    if (!raf && visible && !paused && !document.hidden && !lost && host.dataset.lina3d === 'ready') {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }

  function tick(now) {
    raf = 0;
    if (!visible || paused || document.hidden || lost) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    keyLight.position.x = -2.1 + pointerX * 0.65;
    keyLight.position.y = 2.9 - pointerY * 0.45;
    model.update(dt, pointerX, pointerY);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(tick);
  }

  const resizeObserver = new ResizeObserver(() => {
    syncSize();
    if (paused) renderOnce();
  });
  resizeObserver.observe(host);

  const intersectionObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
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

  canvas.addEventListener('webglcontextlost', onContextLost);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerleave', onPointerLeave);
  document.addEventListener('visibilitychange', schedule);
  syncSize();

  return {
    setState(state) {
      model.setState(state);
      if (paused) renderOnce();
      else schedule();
    },
    setPaused(nextPaused) {
      paused = Boolean(nextPaused);
      host.dataset.paused = String(paused);
      if (paused) {
        cancelAnimationFrame(raf);
        raf = 0;
        model.setState('idle');
        renderOnce();
      } else {
        schedule();
      }
    },
    dispose() {
      cancelAnimationFrame(raf);
      raf = 0;
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', schedule);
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
