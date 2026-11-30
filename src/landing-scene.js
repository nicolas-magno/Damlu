import * as THREE from 'three';

const gold = new THREE.MeshStandardMaterial({ color: 0xd4a655, metalness: .83, roughness: .22 });
const goldEdge = new THREE.MeshStandardMaterial({ color: 0x916432, metalness: .8, roughness: .28 });
const white = new THREE.MeshBasicMaterial({ color: 0xc8e9e0 });
const network = new THREE.LineBasicMaterial({ color: 0x93c4bf, transparent: true, opacity: .43 });

function line(points, material = network) {
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material);
}
function globePoint(lat, lon, radius = 2.1) {
  const a = THREE.MathUtils.degToRad(lat), b = THREE.MathUtils.degToRad(lon);
  return new THREE.Vector3(radius * Math.cos(a) * Math.sin(b), radius * Math.sin(a), radius * Math.cos(a) * Math.cos(b));
}
function coin(symbol, x, y, z, scale = 1) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.48, .48, .105, 72, 1), gold);
  body.rotation.x = Math.PI / 2;
  group.add(body);
  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.405, .026, 8, 72), goldEdge);
    rim.position.z = side * .059;
    group.add(rim);
    const inset = new THREE.Mesh(new THREE.CircleGeometry(.365, 72), new THREE.MeshStandardMaterial({ color: 0xe8bf70, metalness: .7, roughness: .27, side: THREE.DoubleSide }));
    inset.position.z = side * .056;
    group.add(inset);
  }
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f9e5ae'; ctx.font = `700 ${symbol.length > 1 ? 102 : 150}px Arial`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.shadowColor = '#795020'; ctx.shadowBlur = 10;
  ctx.fillText(symbol, 128, 128);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(.64, .64), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
  label.position.z = .068; group.add(label);
  const ridges = 64;
  const ridgeGeometry = new THREE.BoxGeometry(.012, .015, .09);
  const ridgeMesh = new THREE.InstancedMesh(ridgeGeometry, goldEdge, ridges);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < ridges; i++) {
    const a = i / ridges * Math.PI * 2;
    dummy.position.set(Math.cos(a)*.483, Math.sin(a)*.483, 0);
    dummy.rotation.z = a;
    dummy.updateMatrix(); ridgeMesh.setMatrixAt(i,dummy.matrix);
  }
  group.add(ridgeMesh);
  group.position.set(x,y,z); group.scale.setScalar(scale); group.rotation.y = x < 0 ? .38 : -.38;
  group.userData.baseY = y;
  return group;
}
function chart() {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(5.9, .12, 2.15), new THREE.MeshStandardMaterial({ color: 0x112c36, metalness: .45, roughness: .38 }));
  base.position.y = -.2; group.add(base);
  const gridMaterial = new THREE.LineBasicMaterial({ color: 0x477076, transparent: true, opacity: .45 });
  for (let i=-5;i<=5;i++) group.add(line([new THREE.Vector3(i*.51,-.13,-.94),new THREE.Vector3(i*.51,-.13,.94)],gridMaterial));
  for (let i=-2;i<=2;i++) group.add(line([new THREE.Vector3(-2.75,-.13,i*.43),new THREE.Vector3(2.75,-.13,i*.43)],gridMaterial));
  const closes = [.45,.58,.5,.83,.72,.94,.87,1.1,1.02,1.35,1.22,1.5,1.42,1.68,1.56,1.82,1.77];
  closes.forEach((v,i) => {
    const prev = i ? closes[i-1] : .38;
    const up = v >= prev;
    const color = up ? 0xe0ede5 : 0xd59772;
    const x = -2.55+i*.315;
    const lo = Math.min(v,prev), hi = Math.max(v,prev);
    const body = new THREE.Mesh(new THREE.BoxGeometry(.13,Math.max(.055,(hi-lo)*.65),.09),new THREE.MeshBasicMaterial({ color }));
    body.position.set(x,.06+(hi+lo)*.32,.05); group.add(body);
    const wick = line([new THREE.Vector3(x,.04+(lo-.13)*.65,.05),new THREE.Vector3(x,.04+(hi+.16)*.65,.05)],new THREE.LineBasicMaterial({ color }));
    group.add(wick);
  });
  group.position.set(0,-2.48,0); group.rotation.x = -.23;
  return group;
}

export function mountLandingScene(host) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden','true'); host.append(canvas);
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' }); }
  catch { canvas.remove(); return () => {}; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.6;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35,1,.1,100); camera.position.set(0,.1,12.9);
  scene.add(new THREE.AmbientLight(0x88b7bb,1.3));
  const key = new THREE.DirectionalLight(0xffe7c0,3.5); key.position.set(-4,6,7); scene.add(key);
  const rim = new THREE.DirectionalLight(0x52c4cf,2.1); rim.position.set(5,1,-4); scene.add(rim);
  const fill = new THREE.PointLight(0xc59562,80); fill.position.set(3,-1,4); scene.add(fill);
  const world = new THREE.Group(); world.position.y = .8; scene.add(world);
  const texture = new THREE.TextureLoader().load('./assets/earth-damlu.webp'); texture.colorSpace = THREE.SRGBColorSpace;
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1.95,64,48),new THREE.MeshStandardMaterial({ map:texture, metalness:.08, roughness:.8 }));
  earth.rotation.y = -.65; world.add(earth);
  const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(2.025,48,32),new THREE.MeshBasicMaterial({ color:0x5bb8cc, transparent:true, opacity:.07, side:THREE.BackSide })); world.add(atmosphere);
  const orbital = new THREE.Group(); world.add(orbital);
  const nodePositions=[];
  for (const lat of [-62,-36,-10,17,44,69]) {
    const pts=[]; for (let lon=-180;lon<=180;lon+=5) pts.push(globePoint(lat,lon,2.22));
    orbital.add(line(pts));
  }
  for (let lon=-180;lon<180;lon+=24) {
    const pts=[]; for (let lat=-78;lat<=78;lat+=4) pts.push(globePoint(lat,lon,2.22));
    orbital.add(line(pts));
    for (let lat=-62;lat<=69;lat+=27) nodePositions.push(globePoint(lat,lon,2.22));
  }
  const nodes=new THREE.InstancedMesh(new THREE.SphereGeometry(.035,8,8),white,nodePositions.length);
  const nodeDummy=new THREE.Object3D();
  nodePositions.forEach((position,i)=>{nodeDummy.position.copy(position);nodeDummy.updateMatrix();nodes.setMatrixAt(i,nodeDummy.matrix);});
  orbital.add(nodes);
  const city = [[-23.55,-46.63],[-22.9,-43.2],[40.71,-74],[51.5,-.12],[38.7,-9.1],[35.68,139.69],[1.35,103.82]];
  const arcs = [[0,2],[0,3],[1,4],[2,5],[3,6]];
  const pulseGroups=[];
  for (const [a,b] of arcs) {
    const p=globePoint(...city[a],2.03),q=globePoint(...city[b],2.03);
    const mid=p.clone().add(q).normalize().multiplyScalar(2.6);
    const curve=new THREE.QuadraticBezierCurve3(p,mid,q);
    const arc=line(curve.getPoints(50),new THREE.LineBasicMaterial({color:0xb9d6c5,transparent:true,opacity:.6})); world.add(arc);
    const pulse=new THREE.Mesh(new THREE.SphereGeometry(.055,10,10),new THREE.MeshBasicMaterial({color:0xffd599})); world.add(pulse);
    pulseGroups.push({pulse,curve});
  }
  scene.add(chart());
  const coins=[coin('R$',-3.05,-1.08,1.3,.82),coin('$',3.0,-.7,1.0,.95)]; coins.forEach(c=>scene.add(c));
  const observer=new ResizeObserver(()=>{ const w=host.clientWidth,h=host.clientHeight; if(w&&h){camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);} }); observer.observe(host);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let active=true,raf=0, t=0, pointerX=0;
  const pointer=e=>{ const rect=host.getBoundingClientRect();pointerX=(e.clientX-rect.left)/rect.width-.5; };
  host.addEventListener('pointermove',pointer);
  const tick=()=>{
    raf=requestAnimationFrame(tick);
    if(document.hidden || !active) return;
    if(!reduced.matches) t+=.006;
    world.rotation.y = -.1+t*.16+pointerX*.08;
    orbital.rotation.z=t*.055;
    coins.forEach((c,i)=>{c.position.y=c.userData.baseY+Math.sin(t*1.6+i*2)*.08;c.rotation.y+=(reduced.matches?0:.0025);});
    pulseGroups.forEach(({pulse,curve},i)=>pulse.position.copy(curve.getPoint((t*.17+i*.23)%1)));
    renderer.render(scene,camera);
    host.closest('.scene-frame')?.classList.add('scene-ready');
  }; tick();
  const visibility=()=>{active=!document.hidden;}; document.addEventListener('visibilitychange',visibility);
  const lost=e=>{e.preventDefault();active=false;host.closest('.scene-frame')?.classList.remove('scene-ready');host.closest('.scene-frame')?.classList.add('scene-unavailable');};
  canvas.addEventListener('webglcontextlost',lost);
  return ()=>{ cancelAnimationFrame(raf); observer.disconnect(); document.removeEventListener('visibilitychange',visibility); host.removeEventListener('pointermove',pointer); scene.traverse(obj=>{obj.geometry?.dispose(); if(obj.material && obj.material!==gold && obj.material!==goldEdge && obj.material!==white && obj.material!==network){const m=obj.material; m.map?.dispose();m.dispose();}}); texture.dispose(); renderer.dispose(); canvas.remove(); };
}
