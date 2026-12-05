import * as THREE from 'three';
import { mountLinaModel } from './lina-3d.js';
export { mountLinaPortrait } from './lina-3d.js';

const HUB_COORDS = [
  { name: 'São Paulo', lat: -23.55, lon: -46.63, code: 'BRL' },
  { name: 'Nova York', lat: 40.71, lon: -74.01, code: 'USD' },
  { name: 'Lisboa', lat: 38.72, lon: -9.14, code: 'EUR' },
  { name: 'Londres', lat: 51.51, lon: -0.13, code: 'GBP' },
  { name: 'Zurique', lat: 47.37, lon: 8.54, code: 'CHF' },
  { name: 'Tóquio', lat: 35.68, lon: 139.69, code: 'JPY' },
  { name: 'Singapura', lat: 1.35, lon: 103.82, code: 'SGD' }
];

const ARC_PAIRS = [
  [0, 1, 0xf6b98e],
  [0, 2, 0x80e5dc],
  [0, 3, 0xc7eadf],
  [1, 4, 0x8fd6cf],
  [2, 5, 0x7bc8c4],
  [4, 6, 0x9adfd5]
];

function latLonToVec3(lat, lon, radius = 2.0) {
  const phi = THREE.MathUtils.degToRad(lat);
  const theta = THREE.MathUtils.degToRad(lon);
  return new THREE.Vector3(
    radius * Math.cos(phi) * Math.sin(theta),
    radius * Math.sin(phi),
    radius * Math.cos(phi) * Math.cos(theta)
  );
}

function createStarfield(count, mobile) {
  const total = mobile ? Math.floor(count * 0.55) : count;
  const positions = new Float32Array(total * 3);
  const scales = new Float32Array(total);
  const phases = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    // Deterministic Halton-like distribution so scene is reproducible and balanced
    const u = ((i * 0.61803398875) % 1) * 2 - 1;
    const v = (((i * 0.38196601125) + 0.17) % 1) * 2 - 1;
    const depth = -14 + ((i * 0.271828) % 1) * 17.5;
    positions[i * 3] = u * 13.5;
    positions[i * 3 + 1] = v * 8.2;
    positions[i * 3 + 2] = depth;
    scales[i] = 0.6 + ((i * 0.754877) % 1) * 1.8;
    phases[i] = (i * 1.37) % (Math.PI * 2);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.75 },
      uPixelRatio: { value: 1 }
    },
    vertexShader: `
      attribute float aScale;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vAlpha;
      varying float vWarm;
      void main() {
        vec3 pos = position;
        pos.y += sin(uTime * 0.28 + aPhase) * 0.12;
        pos.x += cos(uTime * 0.21 + aPhase * 1.3) * 0.09;
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;
        float distAtten = clamp(14.0 / max(2.5, -mv.z), 0.35, 2.2);
        gl_PointSize = aScale * distAtten * uPixelRatio * 2.4;
        vAlpha = (0.32 + 0.38 * sin(uTime * 1.15 + aPhase)) * smoothstep(-22.0, -3.5, mv.z);
        vWarm = step(0.68, fract(aPhase * 0.3183));
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying float vAlpha;
      varying float vWarm;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        float glow = smoothstep(0.5, 0.04, d);
        vec3 cool = vec3(0.56, 0.90, 0.88);
        vec3 warm = vec3(0.98, 0.77, 0.58);
        vec3 col = mix(cool, warm, vWarm);
        gl_FragColor = vec4(col, glow * glow * vAlpha * uOpacity);
      }
    `
  });

  return new THREE.Points(geometry, material);
}

function createVolumetricBackdrop() {
  const geometry = new THREE.PlaneGeometry(18, 12, 1, 1);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uWarmth: { value: 0.35 },
      uIntensity: { value: 0.52 }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec2 uPointer;
      uniform float uWarmth;
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv - vec2(0.5 + uPointer.x * 0.06, 0.52 - uPointer.y * 0.05);
        float radial = exp(-dot(p * vec2(1.15, 1.45), p * vec2(1.15, 1.45)) * 5.2);
        // Subtle diagonal volumetric god-ray cone from upper-left
        vec2 rayOrigin = vUv - vec2(0.18 + uPointer.x * 0.04, 0.88);
        float angle = atan(rayOrigin.y, rayOrigin.x);
        float beam = pow(max(0.0, cos((angle + 0.68) * 3.4 + sin(uTime * 0.25) * 0.18)), 7.0);
        float beamFade = exp(-length(rayOrigin) * 1.45) * smoothstep(0.05, 0.55, length(rayOrigin));
        vec3 tealHalo = vec3(0.12, 0.48, 0.53);
        vec3 amberHalo = vec3(0.88, 0.54, 0.34);
        vec3 col = mix(tealHalo, amberHalo, uWarmth) * radial + mix(vec3(0.24, 0.68, 0.72), amberHalo, 0.45) * beam * beamFade * 0.72;
        float alpha = clamp((radial * 0.48 + beam * beamFade * 0.34) * uIntensity, 0.0, 0.65);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(0, 0.2, -5.2);
  return mesh;
}

function createCurrencyToken(symbol, accentHex) {
  const group = new THREE.Group();

  const ringMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    metalness: 0.78,
    roughness: 0.24
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x0d313b,
    metalness: 0.35,
    roughness: 0.32,
    transparent: true,
    opacity: 0.92
  });

  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.032, 16, 64), ringMat);
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.012, 12, 48), ringMat);
  innerRing.position.z = 0.02;
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.055, 48), coreMat);
  disc.rotation.x = Math.PI / 2;

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = '#ffe6ca';
  ctx.font = `800 ${symbol.length > 1 ? 94 : 132}px Manrope, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(244, 166, 114, 0.55)';
  ctx.shadowBlur = 16;
  ctx.fillText(symbol, 128, 130);

  const labelTex = new THREE.CanvasTexture(canvas);
  labelTex.colorSpace = THREE.SRGBColorSpace;
  const labelMat = new THREE.MeshBasicMaterial({ map: labelTex, transparent: true, depthWrite: false });
  const frontLabel = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), labelMat);
  frontLabel.position.z = 0.034;
  const backLabel = frontLabel.clone();
  backLabel.position.z = -0.034;
  backLabel.rotation.y = Math.PI;

  group.add(disc, outerRing, innerRing, frontLabel, backLabel);
  return { group, disposables: [ringMat, coreMat, labelMat, labelTex] };
}

function createTransparencyStage() {
  const group = new THREE.Group();
  const disposables = [];
  const steps = [];

  const stepColors = [0x6fdad3, 0x9be5d6, 0xf0b589, 0xf69256];
  const heights = [0.42, 0.72, 1.04, 1.38];

  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x0c2b35,
    metalness: 0.48,
    roughness: 0.34,
    transparent: true,
    opacity: 0.88
  });
  disposables.push(baseMat);

  const platform = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.55, 0.08, 64), baseMat);
  platform.position.set(0.2, -0.58, 0);
  platform.scale.set(1.25, 1, 0.58);
  group.add(platform);

  const curvePts = [];
  for (let i = 0; i < 4; i++) {
    const x = -1.65 + i * 1.18;
    const h = heights[i];
    const z = Math.sin((i / 3) * Math.PI) * 0.28;
    curvePts.push(new THREE.Vector3(x, -0.35 + h, z));

    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x164450,
      emissive: new THREE.Color(stepColors[i]),
      emissiveIntensity: 0.22,
      metalness: 0.35,
      roughness: 0.26,
      transparent: true,
      opacity: 0.88
    });
    const capMat = new THREE.MeshBasicMaterial({
      color: stepColors[i],
      transparent: true,
      opacity: 0.85
    });
    disposables.push(pillarMat, capMat);

    const stepGroup = new THREE.Group();
    stepGroup.position.set(x, -0.52, z);

    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, h, 32), pillarMat);
    column.position.y = h * 0.5;

    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.016, 12, 48), capMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = h + 0.04;

    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), capMat);
    orb.position.y = h + 0.16;

    stepGroup.add(column, halo, orb);
    group.add(stepGroup);
    column.userData.costIndex = i;
    steps.push({ stepGroup, column, pillarMat, capMat, orb, halo, baseHeight: h });
  }

  const flowCurve = new THREE.CatmullRomCurve3(curvePts);
  const flowMat = new THREE.MeshBasicMaterial({ color: 0xf4b688, transparent: true, opacity: 0.72 });
  disposables.push(flowMat);
  const flowTube = new THREE.Mesh(new THREE.TubeGeometry(flowCurve, 48, 0.018, 8, false), flowMat);
  group.add(flowTube);

  const flowPulseMat = new THREE.MeshBasicMaterial({ color: 0xfff0d8 });
  disposables.push(flowPulseMat);
  const flowPulse = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12), flowPulseMat);
  group.add(flowPulse);

  return { group, steps, flowCurve, flowPulse, disposables };
}

export function mountLandingScene(host, { linaSlots = [] } = {}) {
  const stage = host.closest('.cinematic-stage');
  const mobileAsset = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: true,
      powerPreference: 'high-performance'
    });
  } catch {
    canvas.remove();
    return null;
  }

  const maxDpr = mobileAsset ? 1.3 : 1.65;
  const gl = renderer.getContext();
  const rendererInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const software = rendererInfo && /swiftshader|llvmpipe|software/i.test(gl.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL));
  let pixelBudget = software ? 280_000 : 1_650_000;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.28;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 0, 11.2);

  // Studio + Spatial Lighting Rig
  const hemiLight = new THREE.HemisphereLight(0xdff5f0, 0x0b2a34, 1.45);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffe5c4, 2.1);
  keyLight.position.set(-4.2, 2.8, 7.2);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x52dce6, 1.15);
  rimLight.position.set(5.4, 2.2, -4.5);
  scene.add(rimLight);

  const fillLight = new THREE.PointLight(0xb5d5ff, 28, 18);
  fillLight.position.set(2.8, 0.5, 4.6);
  scene.add(fillLight);

  // Volumetric Backdrop & Multi-Plane Starfield
  const backdrop = createVolumetricBackdrop();
  scene.add(backdrop);
  const starfield = createStarfield(190, mobileAsset);
  scene.add(starfield);

  // Central Earth & Orbital Telemetry System
  const world = new THREE.Group();
  world.position.set(0, 0.12, 0);
  scene.add(world);

  let textureLoaded = false;
  const earthTex = new THREE.TextureLoader().load('./assets/earth-damlu.webp', () => {
    textureLoaded = true;
    bornAt = performance.now();
    schedule();
  }, undefined, showStaticScene);
  earthTex.colorSpace = THREE.SRGBColorSpace;
  earthTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  const earthMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: earthTex },
      uSunDir: { value: new THREE.Vector3(-0.55, 0.48, 0.68).normalize() },
      uTime: { value: 0 },
      uFocus: { value: 0 }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uFocus;
      varying vec2 vUv;
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      void main() {
        vec3 tex = texture2D(uMap, vUv).rgb;
        // earth-damlu.webp is decoded to linear space: land has higher G than B; ocean has higher B than G
        float landSignal = (tex.g - tex.b * 0.88) * 14.0;
        float landMask = smoothstep(-0.12, 0.32, landSignal);
        float coastEdge = smoothstep(0.08, 0.45, landMask) * (1.0 - smoothstep(0.45, 0.88, landMask));

        vec3 oceanDeep = vec3(0.012, 0.058, 0.092);
        vec3 oceanMid = vec3(0.024, 0.125, 0.175);
        vec3 landLow = vec3(0.055, 0.255, 0.235);
        vec3 landHigh = vec3(0.145, 0.435, 0.355);
        vec3 albedo = mix(
          mix(oceanDeep, oceanMid, clamp(tex.b * 4.2, 0.0, 1.0)),
          mix(landLow, landHigh, clamp(tex.g * 4.8, 0.0, 1.0)),
          landMask
        );

        float ndl = dot(vNormalWorld, normalize(uSunDir));
        float diffuse = smoothstep(-0.32, 0.90, ndl);
        vec3 halfVec = normalize(normalize(uSunDir) + vViewDir);
        float spec = pow(max(0.0, dot(vNormalWorld, halfVec)), 32.0) * (1.0 - landMask * 0.78) * max(0.0, ndl);

        float fresnel = pow(1.0 - max(0.0, dot(vNormalWorld, vViewDir)), 3.4);
        float latGrid = smoothstep(0.988, 1.0, cos(vUv.y * 3.14159 * 18.0));
        float lonGrid = smoothstep(0.990, 1.0, cos(vUv.x * 6.28318 * 24.0));
        float grid = (latGrid + lonGrid) * (0.035 + uFocus * 0.045);

        vec3 lit = albedo * (0.34 + 0.92 * diffuse)
          + vec3(0.36, 0.86, 0.76) * coastEdge * (0.32 + uFocus * 0.25)
          + vec3(0.96, 0.76, 0.56) * spec * 0.28
          + vec3(0.22, 0.72, 0.78) * fresnel * 0.36
          + vec3(0.42, 0.82, 0.78) * grid;

        float night = smoothstep(0.18, -0.35, ndl) * landMask;
        float citySpark = smoothstep(0.68, 0.94, sin(vUv.x * 210.0) * cos(vUv.y * 145.0));
        lit += vec3(0.96, 0.64, 0.36) * night * citySpark * 0.24;

        gl_FragColor = vec4(lit, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });

  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(1.96, mobileAsset ? 48 : 64, mobileAsset ? 32 : 48),
    earthMat
  );
  // Align Three.js SphereGeometry equirectangular UVs exactly with latLonToVec3 (+Z = 0° lon)
  earth.rotation.y = -Math.PI / 2;
  world.add(earth);

  const atmosphereMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uWarmth: { value: 0.25 }
    },
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewPos = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uWarmth;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        float ndv = max(0.0, dot(normalize(vNormalView), normalize(vViewPos)));
        float rim = pow(1.0 - ndv, 4.2);
        vec3 col = mix(vec3(0.20, 0.74, 0.80), vec3(0.94, 0.64, 0.42), uWarmth);
        gl_FragColor = vec4(col, rim * 0.56);
      }
    `
  });
  const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(2.03, 48, 32), atmosphereMat);
  world.add(atmosphere);

  // Precision Spatial Telemetry Rings around Globe
  const orbital = new THREE.Group();
  world.add(orbital);

  const orbitRingMat1 = new THREE.MeshBasicMaterial({ color: 0x79d3cd, transparent: true, opacity: 0.26 });
  const orbitRingMat2 = new THREE.MeshBasicMaterial({ color: 0xf0ae7e, transparent: true, opacity: 0.20 });
  const orbitRing1 = new THREE.Mesh(new THREE.TorusGeometry(2.42, 0.0065, 8, 128), orbitRingMat1);
  orbitRing1.rotation.set(1.18, 0.28, -0.35);
  const orbitRing2 = new THREE.Mesh(new THREE.TorusGeometry(2.62, 0.005, 8, 128), orbitRingMat2);
  orbitRing2.rotation.set(-1.05, -0.42, 0.48);
  orbital.add(orbitRing1, orbitRing2);

  // Interactive Hub Markers (São Paulo, Nova York, Lisboa, Londres + secondary hubs)
  const interactiveIndices = [0, 1, 2, 3];
  const hubMarkers = [];
  const hitTargets = [];

  HUB_COORDS.forEach((hub, idx) => {
    const pos = latLonToVec3(hub.lat, hub.lon, 1.985);
    const isInteractive = interactiveIndices.includes(idx);

    const markerGroup = new THREE.Group();
    markerGroup.position.copy(pos);
    markerGroup.lookAt(pos.clone().multiplyScalar(2));

    const dotMat = new THREE.MeshBasicMaterial({
      color: isInteractive ? 0xffcfa0 : 0x8adbd4
    });
    const dot = new THREE.Mesh(new THREE.SphereGeometry(isInteractive ? 0.048 : 0.028, 14, 10), dotMat);

    const ringMat = new THREE.MeshBasicMaterial({
      color: isInteractive ? 0xf5ab78 : 0x77cfc8,
      transparent: true,
      opacity: isInteractive ? 0.72 : 0.35,
      side: THREE.DoubleSide
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.068, 0.092, 32), ringMat);
    markerGroup.add(dot, ring);

    {
      // The pick sphere includes the visible marker and its halo.
      const hitSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.19, 10, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitSphere.userData.hubIndex = idx;
      markerGroup.add(hitSphere);
      hitTargets.push(hitSphere);
    }

    world.add(markerGroup);
    hubMarkers.push({ markerGroup, dot, ring, ringMat, dotMat, isInteractive });
  });

  // Geodesic Corridor Tubes & Travelling Light Pulses
  const arcGroups = [];
  for (const [a, b, hexColor] of ARC_PAIRS) {
    const p = latLonToVec3(HUB_COORDS[a].lat, HUB_COORDS[a].lon, 1.98);
    const q = latLonToVec3(HUB_COORDS[b].lat, HUB_COORDS[b].lon, 1.98);
    const dist = p.distanceTo(q);
    const lift = 0.24 + dist * 0.16;

    const pts = Array.from({ length: 17 }, (_, k) => {
      const u = k / 16;
      return p.clone().lerp(q, u).normalize().multiplyScalar(1.985 + Math.sin(u * Math.PI) * lift);
    });
    const curve = new THREE.CatmullRomCurve3(pts);
    const arcMat = new THREE.MeshBasicMaterial({
      color: hexColor,
      transparent: true,
      opacity: 0.45
    });
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 44, 0.011, 6, false), arcMat);
    world.add(tube);

    const pulseMat = new THREE.MeshBasicMaterial({ color: 0xfff1dc, transparent: true, opacity: 0.95 });
    const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), pulseMat);
    world.add(pulse);

    arcGroups.push({ a, b, curve, arcMat, pulse, pulseMat });
  }

  // Sculptural 3D Currency Medallions & Stepped Transparency Architecture
  const tokenBRL = createCurrencyToken('R$', 0xe6a16d);
  const tokenUSD = createCurrencyToken('$', 0x7cd8d1);
  const tokenEUR = createCurrencyToken('€', 0xd9c29c);
  const tokens = [tokenBRL, tokenUSD, tokenEUR];
  tokens.forEach(t => scene.add(t.group));

  const transparencyStage = createTransparencyStage();
  scene.add(transparencyStage.group);

  // Lina 3D Hero Instance inside Shared Scene + Ground Aura Halo
  let introPlayed = false;
  const linaAuraMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uOpacity: { value: 0.42 } },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float core = exp(-d * d * 13.0);
        float glow = exp(-d * d * 5.6);
        vec3 tint = mix(vec3(0.27, 0.68, 0.67), vec3(0.015, 0.05, 0.07), core);
        gl_FragColor = vec4(tint, glow * uOpacity);
      }
    `
  });
  const linaAura = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), linaAuraMat);
  linaAura.rotation.x = -Math.PI / 2;
  linaAura.position.y = -0.012;

  const lina = mountLinaModel(scene, {
    mobile: mobileAsset,
    reducedMotion: motion.matches,
    onGestureFinished(gesture) {
      if (gesture === 'entering') introPlayed = true;
    },
    onReady(ready) {
      if (ready && !lostContext) {
        lina.group.add(linaAura);
        stage.dataset.lina3d = 'ready';
        schedule();
      }
    }
  });

  function resizeBuffer() {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const ratio = Math.min(maxDpr, Math.sqrt(pixelBudget / (width * height)));
    renderer.setDrawingBufferSize(width, height, ratio);
    starfield.material.uniforms.uPixelRatio.value = ratio;
  }
  const resizeObserver = new ResizeObserver(resizeBuffer);
  resizeBuffer();
  resizeObserver.observe(host);

  // Five-Chapter Reversible Choreography Keyframes (world[4] = +0.62 centers Brazil & Atlantic!)
  const CHAPTER_FRAMES = [
    // 0: Mundo — Americas & Atlantic centered, orbital telemetry, Lina floating beside R$/$ tokens
    {
      cam: [0, 0.04, 10.9],
      world: [0, 0.05, 0, 1.24, 0.58],
      brl: [-3.15, 1.28, 1.25, 0.78],
      usd: [3.15, 1.4, 1.05, 0.86],
      eur: [2.55, 2.14, -0.6, 0.56],
      transp: [1.5, -3.2, -1.5, 0.01],
      light: 3.2,
      warmth: 0.25
    },
    // 1: Brasil — Zoom into Atlantic corridor (São Paulo -> NY / Lisboa / London), Lina pointing
    {
      cam: [0, 0.06, 9.35],
      world: [-0.15, 0.02, 0.25, 1.12, 0.66],
      brl: [-4.6, 1.13, -0.8, 0.58],
      usd: [4.5, 2.0, -0.8, 0.62],
      eur: [4.3, 1.16, -0.9, 0.58],
      transp: [1.5, -3.2, -1.5, 0.01],
      light: 3.65,
      warmth: 0.38
    },
    // 2: Transparência — Globe shifts left, 4 luminous cost-step pedestals rise center-right, Lina explains
    {
      cam: [0.15, 0.05, 10.8],
      world: [-2.65, 0.64, -1.1, 0.70, 0.52],
      brl: [-0.85, 1.8, 1.4, 0.62],
      usd: [0.55, 1.98, 1.2, 0.62],
      eur: [-3.95, 1.16, -0.8, 0.46],
      transp: [0.10, -0.80, 0.85, 0.89],
      light: 3.15,
      warmth: 0.52
    },
    // 3: Lina — Hero Portrait foreground, globe warm-lit in soft background, Lina waves warmly
    {
      cam: [0, 0.06, 10.4],
      world: [-0.35, 0.20, -4.0, 0.47, 0.64],
      brl: [-4.8, 0.97, -2.2, 0.42],
      usd: [4.8, 0.97, -2.2, 0.42],
      eur: [4.4, 2.27, -2.5, 0.38],
      transp: [0.35, -3.4, -2.0, 0.01],
      light: 2.85,
      warmth: 0.68
    },
    // 4: Convite Final — Grand horizon Earth vista, Lina celebrating
    {
      cam: [0, 0.02, 10.8],
      world: [0, -0.32, -0.6, 0.92, 0.58],
      brl: [-3.25, 1.16, 0.4, 0.72],
      usd: [3.45, 1.16, 0.4, 0.72],
      eur: [-2.65, 2.11, -0.8, 0.52],
      transp: [0, -3.4, -2.0, 0.01],
      light: 3.55,
      warmth: 0.46
    }
  ];

  const mix = (a, b, p) => a + (b - a) * p;
  function sampleTrack(key, p) {
    const idx = Math.min(3, Math.max(0, Math.floor(p)));
    const f = THREE.MathUtils.smoothstep(p - idx, 0, 1);
    const v0 = CHAPTER_FRAMES[idx][key];
    const v1 = CHAPTER_FRAMES[idx + 1][key];
    return Array.isArray(v0) ? v0.map((val, j) => mix(val, v1[j], f)) : mix(v0, v1, f);
  }

  const linaGestures = ['floating', 'pointing', 'explaining', 'greeting', 'celebrating'];
  const projected = new THREE.Vector3();
  const coinProjection = new THREE.Vector3();
  const mobileCoinCenters = [-0.65, 0.65, 0];
  const cameraRay = new THREE.Ray();
  const linaPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -2.2);
  const linaScreenCenter = new THREE.Vector3();
  let linaScreenSize = 0;
  const raycaster = new THREE.Raycaster();
  const cursor = new THREE.Vector2();

  let selectedPoint = -1;
  let hoveredPoint = -1;
  let activeCostStep = -1;
  let lostContext = false;
  let visible = true;
  let raf = 0;
  let elapsed = 0;
  let lastNow = performance.now();
  let bornAt = lastNow;
  let progress = 0;
  let targetProgress = 0;
  let pointerX = 0;
  let pointerY = 0;
  let targetX = 0;
  let targetY = 0;
  let displayedGesture = 'entering';
  let renderSampleStart = lastNow;
  let renderedFrames = 0;
  let framesInSample = 0;

  function updateFrameBudget(now) {
    stage.dataset.renderFrames = String(++renderedFrames);
    framesInSample++;
    const sampleDuration = now - renderSampleStart;
    if (sampleDuration < 1_500) return;
    const fps = 1_000 * framesInSample / sampleDuration;
    if (fps < 24 && pixelBudget > 140_000) {
      pixelBudget = Math.max(140_000, Math.floor(pixelBudget * 0.7));
      resizeBuffer();
    }
    renderSampleStart = now;
    framesInSample = 0;
  }
  let linaInteraction = null;
  let exiting = false;

  lina.setState(displayedGesture);

  let manualRotation = null;
  let ambientYaw = 0;
  const globeSpin = 0.08;
  const costTargets = transparencyStage.steps.map(step => step.column);
  function aimRay(x, y) {
    cursor.set(2 * x / host.clientWidth - 1, 1 - 2 * y / host.clientHeight);
    raycaster.setFromCamera(cursor, camera);
  }

  function onPointerMove(event) {
    if (event.pointerType === 'touch') return;
    targetX = (event.clientX / window.innerWidth - 0.5) * 2;
    targetY = (event.clientY / window.innerHeight - 0.5) * 2;
  }

  function onPointerLeave() {
    targetX = targetY = 0;
  }

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerleave', onPointerLeave);

  function slotFrame(slot) {
    const bounds = slot.getBoundingClientRect();
    const chapter = slot.closest('[data-chapter]').getBoundingClientRect();
    const pixels = Math.min(bounds.height * 0.86, bounds.width);
    return [bounds.left + bounds.width / 2, bounds.top - chapter.top + (bounds.height + pixels) / 2, pixels];
  }

  function positionLina(p, yaw) {
    const index = Math.min(linaSlots.length - 2, Math.floor(p));
    const amount = THREE.MathUtils.smoothstep(p - index, 0, 1);
    const from = slotFrame(linaSlots[index]), to = slotFrame(linaSlots[index + 1]);
    const [x, y, pixels] = from.map((value, i) => mix(value, to[i], amount));
    const width = host.clientWidth;
    const height = host.clientHeight;
    lina.group.visible = pixels > 0;
    projected.set(x / width * 2 - 1, 1 - y / height * 2, 0.5).unproject(camera);
    cameraRay.set(camera.position, projected.sub(camera.position).normalize());
    cameraRay.intersectPlane(linaPlane, lina.group.position);
    const viewHeight = (camera.position.z - 2.2) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 2;
    lina.group.scale.setScalar(viewHeight * pixels / height / 1.93);
    lina.group.rotation.y = yaw;
    linaScreenCenter.set(x / width * 2 - 1, 1 - (y - pixels / 2) / height * 2, 0);
    linaScreenSize = pixels / height;
  }

  function tick() {
    raf = 0;
    if (!visible || document.hidden || lostContext) return;
    const reduced = motion.matches;
    if (!reduced) raf = requestAnimationFrame(tick);

    const now = performance.now();
    const dt = Math.min(0.25, (now - lastNow) / 1000);
    lastNow = now;
    if (!reduced) elapsed += dt;

    const firstFrame = !stage.classList.contains('scene-ready');
    progress = firstFrame || reduced ? targetProgress : THREE.MathUtils.damp(progress, targetProgress, 5.2, dt);
    stage.dataset.renderProgress = progress.toFixed(3);
    pointerX = reduced ? 0 : THREE.MathUtils.damp(pointerX, targetX, 3.2, dt);
    pointerY = reduced ? 0 : THREE.MathUtils.damp(pointerY, targetY, 3.2, dt);

    const entrance = reduced || targetProgress > 0.12 ? 1 : THREE.MathUtils.smoothstep((now - bornAt) / 1000, 0, 1.15);
    const cam = sampleTrack('cam', progress);
    const w = sampleTrack('world', progress);
    const bState = sampleTrack('brl', progress);
    const uState = sampleTrack('usd', progress);
    const eState = sampleTrack('eur', progress);
    const trState = sampleTrack('transp', progress);
    const warmth = sampleTrack('warmth', progress);

    const mobile = window.innerWidth < 760;
    const tablet = window.innerWidth < 1060;
    const brazilFocus = Math.max(0, 1 - Math.abs(progress - 1) * 1.8);
    const transpFocus = Math.max(0, 1 - Math.abs(progress - 2) * 1.8);
    const linaFocus = Math.max(0, 1 - Math.abs(progress - 3));

    camera.position.set(
      cam[0] + pointerX * 0.16,
      cam[1] - pointerY * 0.12,
      cam[2] + (mobile ? 5.2 : tablet ? 1.9 : 0) + (mobile ? 2.4 * brazilFocus : 0)
    );
    camera.lookAt(pointerX * 0.06, pointerY * -0.04, 0);

    // Backdrop & Starfield Parallax
    backdrop.material.uniforms.uTime.value = elapsed;
    backdrop.material.uniforms.uPointer.value.set(pointerX, pointerY);
    backdrop.material.uniforms.uWarmth.value = warmth;
    backdrop.material.uniforms.uIntensity.value = mix(0.28, 0.62, entrance);

    starfield.material.uniforms.uTime.value = elapsed;
    starfield.rotation.y = pointerX * 0.045;
    starfield.rotation.x = pointerY * 0.03;

    // Globe Position, Rotation & Focus
    world.position.set(w[0] - pointerX * 0.08 - (mobile ? 1.8 * linaFocus : 0), w[1] + pointerY * 0.05, w[2]);
    world.scale.setScalar(w[3] * mix(0.86, 1, entrance));

    const activeHub = hoveredPoint >= 0 ? hoveredPoint : selectedPoint;
    if (!reduced && activeHub < 0) ambientYaw += dt * globeSpin;
    const hubLon = activeHub >= 0 ? -HUB_COORDS[activeHub].lon : null;
    const targetLonRad = hubLon !== null ? THREE.MathUtils.degToRad(hubLon) - 0.12 : 0.68 + ambientYaw;
    const desiredRotY = mix(w[4] + ambientYaw, targetLonRad, brazilFocus);
    if (manualRotation && !reduced) manualRotation.y += dt * globeSpin;
    world.rotation.y = manualRotation?.y ?? (reduced ? desiredRotY : THREE.MathUtils.damp(world.rotation.y, desiredRotY, 4.2, dt));
    world.rotation.x = manualRotation?.x ?? 0.08;
    stage.dataset.globeYaw = world.rotation.y.toFixed(3);

    earthMat.uniforms.uTime.value = elapsed;
    earthMat.uniforms.uFocus.value = brazilFocus;
    atmosphereMat.uniforms.uWarmth.value = warmth;

    orbital.rotation.z = elapsed * 0.05;
    orbital.rotation.y = -elapsed * 0.035;

    // Hub Markers & Geodesic Arcs Pulse
    hubMarkers.forEach((m, idx) => {
      const highlighted = idx === activeHub;
      const pulseScale = 1 + 0.22 * Math.sin(elapsed * 3.4 + idx);
      m.dot.scale.setScalar(highlighted ? 1.55 : 1.0);
      m.ring.scale.setScalar((highlighted ? 1.85 : 1.0 + brazilFocus * 0.25) * pulseScale);
      m.ringMat.opacity = highlighted ? 0.98 : (m.isInteractive ? 0.45 + brazilFocus * 0.35 : 0.25) * entrance;
    });

    arcGroups.forEach((arc, i) => {
      const connected = activeHub >= 0 && (arc.a === activeHub || arc.b === activeHub);
      arc.arcMat.opacity = (connected ? 0.92 : 0.28 + brazilFocus * 0.38) * entrance;
      const u = (elapsed * (connected ? 0.34 : 0.19) + i * 0.19) % 1;
      arc.pulse.position.copy(arc.curve.getPoint(u));
      arc.pulse.scale.setScalar(connected ? 1.35 : 0.95);
    });

    // Dynamic Key Light Response
    keyLight.intensity = sampleTrack('light', progress) * mix(0.30, 0.65, entrance);
    keyLight.position.set(-4.2 + pointerX * 1.4, 2.8 - pointerY * 0.55, 7.2);

    // Lina Choreography across all 5 Chapters
    const chapter = Math.round(progress);
    if (chapter !== 0) introPlayed = true;
    const isIntro = !reduced && !introPlayed && chapter === 0;
    const nextGesture = exiting ? 'exiting' : linaInteraction ||
      (isIntro ? 'entering' : reduced && chapter === 0 ? 'idle' : linaGestures[chapter]);
    stage.dataset.linaGesture = nextGesture;
    if (nextGesture !== displayedGesture) {
      lina.setState(nextGesture);
      displayedGesture = nextGesture;
    }

    camera.updateMatrixWorld();
    positionLina(progress, 0.08 + pointerX * 0.08);
    linaAuraMat.uniforms.uOpacity.value = 0.26 + 0.22 * linaFocus;
    const rimIntensity = linaInteraction ? 1.55 : 1.05;
    rimLight.intensity = reduced ? rimIntensity : THREE.MathUtils.damp(rimLight.intensity, rimIntensity, 7, dt);
    const focusX = activeHub >= 0 && chapter === 1 ? -0.36 : 0;
    lina.update(Math.min(dt, 0.075), pointerX + focusX, pointerY);

    // Sculptural Currency Medallions
    const tokenStates = [bState, uState, eState];
    const mobileCoinFloor = 0.54 + 0.14 * THREE.MathUtils.smoothstep(1 - Math.abs(progress - 3), 0, 1);
    tokens.forEach((tok, idx) => {
      tok.group.visible = progress >= 0.5 && Math.abs(progress - 2) > 0.4;
      const st = tokenStates[idx];
      tok.group.position.set(
        st[0] + pointerX * (idx % 2 ? -0.14 : 0.14),
        st[1] + Math.sin(elapsed * 1.25 + idx * 2.1) * 0.08,
        st[2]
      );
      tok.group.scale.setScalar(st[3] * mix(0.6, 1, entrance) * mix(1, 0.65, linaFocus));
      // Keep the complete medallion above Lina throughout chapter interpolation.
      // 0.46 encloses the coin, including its rim, at every rotation.
      const radius = 0.46 * tok.group.scale.x;
      const depth = camera.position.z - st[2];
      const halfHeight = depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const margin = radius / (halfHeight * (1 - radius / depth));
      const linaTop = linaScreenSize ? linaScreenCenter.y + linaScreenSize : -1;
      coinProjection.copy(tok.group.position).project(camera);
      const padding = 0.93 - margin / camera.aspect;
      const horizontal = mobile ? mobileCoinCenters[idx] + coinProjection.x * 0.15 : coinProjection.x;
      coinProjection.x = THREE.MathUtils.clamp(horizontal, -padding, padding);
      const floor = Math.max(mobile ? mobileCoinFloor : -1, linaTop + margin + 0.09);
      coinProjection.y = THREE.MathUtils.clamp(coinProjection.y, floor, 0.94 - margin);
      tok.group.position.copy(coinProjection.unproject(camera));
      tok.group.rotation.y = (idx === 0 ? 0.36 : -0.36) + Math.sin(elapsed * 0.65 + idx) * 0.24 + pointerX * 0.18;
      tok.group.rotation.x = Math.cos(elapsed * 0.5 + idx) * 0.08 - pointerY * 0.1;
    });

    // Chapter 3 Transparency Stepped Architecture
    transparencyStage.group.position.set(trState[0], trState[1], trState[2]);
    transparencyStage.group.scale.setScalar(trState[3] * mix(0.75, 1, entrance));
    transparencyStage.group.visible = trState[3] > 0.05;
    if (transparencyStage.group.visible) {
      transparencyStage.group.rotation.y = -0.22 + pointerX * 0.1;
      transparencyStage.flowPulse.position.copy(transparencyStage.flowCurve.getPoint((elapsed * 0.24) % 1));
      transparencyStage.steps.forEach((step, idx) => {
        const active = activeCostStep === idx || (activeCostStep < 0 && !reduced && Math.floor((elapsed * 0.9) % 4) === idx);
        const intensity = active ? 0.78 : 0.22 + transpFocus * 0.12;
        step.pillarMat.emissiveIntensity = reduced ? intensity : THREE.MathUtils.damp(step.pillarMat.emissiveIntensity, intensity, 6, dt);
        step.orb.position.y = step.baseHeight + 0.16 + Math.sin(elapsed * 2.4 + idx) * 0.035;
        step.halo.scale.setScalar(active ? 1.18 : 1.0);
      });
    }

    renderer.render(scene, camera);
    updateFrameBudget(now);
    if (firstFrame) stage.classList.add('scene-ready');
  }

  function schedule() {
    if (!raf && textureLoaded && visible && !document.hidden && !lostContext) {
      lastNow = renderSampleStart = performance.now();
      framesInSample = 0;
      raf = requestAnimationFrame(tick);
    }
  }

  function updatePlayback() {
    if (!visible || document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else {
      schedule();
    }
  }

  function onMotionChange() {
    lina.setReducedMotion(motion.matches);
    schedule();
  }

  const intersectionObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updatePlayback();
  });
  intersectionObserver.observe(host);
  document.addEventListener('visibilitychange', updatePlayback);
  motion.addEventListener('change', onMotionChange);
  schedule();

  function showStaticScene() {
    if (lostContext) return;
    lostContext = true;
    cancelAnimationFrame(raf);
    raf = 0;
    stage.classList.remove('scene-ready');
    delete stage.dataset.lina3d;
    stage.classList.add('scene-unavailable');
  }

  function onContextLost(event) {
    event.preventDefault();
    showStaticScene();
  }
  canvas.addEventListener('webglcontextlost', onContextLost);

  return {
    setProgress(value) {
      targetProgress = THREE.MathUtils.clamp(Number(value) || 0, 0, 4);
      if (motion.matches) schedule();
    },
    hitGlobe(x, y) {
      aimRay(x, y);
      return raycaster.intersectObject(earth, false).length > 0;
    },
    hitPoint(x, y) {
      aimRay(x, y);
      const hit = raycaster.intersectObjects(hitTargets, false)[0];
      const surface = raycaster.intersectObject(earth, false)[0];
      if (!hit || surface && hit.distance > surface.distance) return -1;
      return hit.object.userData.hubIndex;
    },
    hitCost(x, y) {
      if (Math.abs(progress - 2) > 0.42) return -1;
      aimRay(x, y);
      return raycaster.intersectObjects(costTargets, false)[0]?.object.userData.costIndex ?? -1;
    },
    rotateGlobe(dx, dy) {
      manualRotation ??= { x: world.rotation.x, y: world.rotation.y };
      manualRotation.y += dx * 0.009;
      manualRotation.x = THREE.MathUtils.clamp(manualRotation.x + dy * 0.009, -1.45, 1.45);
      if (motion.matches) schedule();
    },
    setHoveredPoint(index) {
      if (hoveredPoint === index) return;
      hoveredPoint = index;
      if (motion.matches) schedule();
    },
    setPoint(index) {
      selectedPoint = index;
      manualRotation = index >= 0 ? {
        x: THREE.MathUtils.degToRad(HUB_COORDS[index].lat),
        y: THREE.MathUtils.degToRad(-HUB_COORDS[index].lon)
      } : null;
      if (motion.matches) schedule();
    },
    setCostStep(index) {
      activeCostStep = index;
      if (motion.matches) schedule();
    },
    setLinaInteraction(state) {
      linaInteraction = state;
      if (motion.matches) schedule();
    },
    hitLina(x, y) {
      if (stage.dataset.lina3d !== 'ready' || !linaScreenSize) return false;
      const dx = (2 * x / window.innerWidth - 1 - linaScreenCenter.x) * camera.aspect;
      const dy = 1 - 2 * y / window.innerHeight - linaScreenCenter.y;
      const size = linaScreenSize;
      return (dx / (size * 0.5)) ** 2 + (dy / size) ** 2 < 1;
    },
    exit() {
      exiting = true;
    },
    dispose() {
      lostContext = true;
      cancelAnimationFrame(raf);
      raf = 0;
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', updatePlayback);
      motion.removeEventListener('change', onMotionChange);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      host.style.cursor = '';

      linaAura.geometry.dispose();
      linaAuraMat.dispose();
      lina.dispose();

      const materials = new Set([earthMat, atmosphereMat, orbitRingMat1, orbitRingMat2]);
      tokens.forEach(tok => tok.disposables.forEach(d => d.dispose?.()));
      transparencyStage.disposables.forEach(d => d.dispose?.());

      scene.traverse(obj => {
        obj.geometry?.dispose();
        if (obj.material) {
          const list = Array.isArray(obj.material) ? obj.material : [obj.material];
          list.forEach(m => materials.add(m));
        }
      });
      for (const mat of materials) {
        mat.map?.dispose();
        mat.dispose?.();
      }
      earthTex.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      stage.classList.remove('scene-ready');
      delete stage.dataset.lina3d;
    }
  };
}
