import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

let decoder, modelUsers = 0, pendingModels = 0;
const clips = {
  idle: 'Idle', entering: 'Enter', floating: 'Float', greeting: 'Wave',
  pointing: 'Point', listening: 'Listen', thinking: 'Think', speaking: 'Speak',
  explaining: 'Explain', celebrating: 'Celebrate', exiting: 'Exit', unavailable: 'Think'
};

function releaseDecoder() {
  if (modelUsers || pendingModels) return;
  decoder?.dispose();
  decoder = null;
}

function loadModel(mobile) {
  const url = mobile ? './assets/lina-mobile.glb' : './assets/lina.glb';
  decoder ??= new DRACOLoader().setDecoderPath('./assets/draco/').setWorkerLimit(1);
  pendingModels++;
  return new GLTFLoader().setDRACOLoader(decoder).loadAsync(url).finally(() => {
    pendingModels--;
    releaseDecoder();
  });
}

function release(root) {
  const resources = new Set();
  root.traverse(object => {
    if (object.skeleton) resources.add(object.skeleton);
    if (object.geometry) resources.add(object.geometry);
    if (object.material) {
      resources.add(object.material);
      if (object.material.map) resources.add(object.material.map);
    }
  });
  for (const resource of resources) resource.dispose();
}

export function mountLinaModel(parent, { mobile, onReady = () => {} }) {
  const group = new THREE.Group();
  parent.add(group);
  modelUsers++;
  let disposed = false;
  let model, mixer, active, head;
  let wanted = 'idle';
  let gazeX = 0, gazeY = 0;

  function setState(state) {
    wanted = state;
    const clip = model?.animations.find(item => item.name === clips[state]);
    if (!clip || active?.getClip() === clip) return;
    active?.fadeOut(.22);
    active = mixer.clipAction(clip);
    active.reset().setEffectiveWeight(1).fadeIn(.22).play();
    if (state === 'entering' || state === 'exiting') {
      active.setLoop(THREE.LoopOnce, 1);
      active.clampWhenFinished = true;
    }
  }

  loadModel(mobile).then(gltf => {
    if (disposed) { release(gltf.scene); return; }
    model = gltf;
    group.add(model.scene);
    head = model.scene.getObjectByName('Head');
    mixer = new THREE.AnimationMixer(model.scene);
    setState(wanted);
    onReady(true);
  }).catch(() => { if (!disposed) onReady(false); });

  return {
    group,
    setState,
    update(dt, pointerX = 0, pointerY = 0) {
      mixer?.update(dt);
      gazeX = THREE.MathUtils.damp(gazeX, pointerX, 4, dt);
      gazeY = THREE.MathUtils.damp(gazeY, pointerY, 4, dt);
      if (head) {
        head.rotateZ(gazeX * -.16);
        head.rotateX(gazeY * .09);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      modelUsers--;
      releaseDecoder();
      if (model) { mixer.uncacheRoot(model.scene); release(model.scene); }
      group.clear();
      group.removeFromParent();
    }
  };
}

export function mountLinaPortrait(host) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch {
    return null;
  }
  host.append(canvas);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.35));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffeacb, 0x86a9bb, 2.35));
  const key = new THREE.DirectionalLight(0xffe4c4, 2.5);
  key.position.set(-2, 3, 4);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(35, 1, .1, 20);
  camera.position.set(0, 1.05, 3.7);
  camera.lookAt(0, 1.02, 0);
  let frame = 0, visible = false, lost = false, last = performance.now();
  let x = 0, y = 0;
  const model = mountLinaModel(scene, {
    mobile: true,
    onReady(ready) {
      if (ready && !lost) {
        host.dataset.lina3d = 'ready';
        schedule();
      }
    }
  });

  function schedule() {
    if (!frame && visible && !document.hidden && host.dataset.lina3d === 'ready') {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  function tick(now) {
    frame = 0;
    if (!visible || document.hidden || lost) return;
    model.update(Math.min(.05, (now-last)/1000), x, y);
    renderer.render(scene, camera);
    last = now;
    frame = requestAnimationFrame(tick);
  }

  const size = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  });
  size.observe(host);
  const intersection = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); });
  intersection.observe(host);

  function pointer(event) {
    const bounds = host.getBoundingClientRect();
    x = (event.clientX - bounds.left) / bounds.width * 2 - 1;
    y = (event.clientY - bounds.top) / bounds.height * 2 - 1;
  }
  function resetPointer() { x = y = 0; }
  function contextLost(event) {
    event.preventDefault();
    lost = true;
    delete host.dataset.lina3d;
  }
  canvas.addEventListener('webglcontextlost', contextLost);
  host.addEventListener('pointermove', pointer);
  host.addEventListener('pointerleave', resetPointer);
  document.addEventListener('visibilitychange', schedule);

  return {
    setState: model.setState,
    dispose() {
      cancelAnimationFrame(frame);
      size.disconnect();
      intersection.disconnect();
      document.removeEventListener('visibilitychange', schedule);
      host.removeEventListener('pointermove', pointer);
      host.removeEventListener('pointerleave', resetPointer);
      canvas.removeEventListener('webglcontextlost', contextLost);
      model.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      delete host.dataset.lina3d;
    }
  };
}
