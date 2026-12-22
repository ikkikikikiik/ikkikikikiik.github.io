import * as THREE from 'three';

type ThemeMode = 'light' | 'dark';

interface ThemePalette {
  cloudMain: THREE.Color;
  cloudAlt: THREE.Color;
  cloudEmissive: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  keyColor: THREE.Color;
  keyIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
  charmColors: THREE.Color[];
  charmEmissive: THREE.Color;
  charmEmissiveIntensity: number;
  ringColor: THREE.Color;
  orbColor: THREE.Color;
  moteColors: THREE.Color[];
  sparkleColors: THREE.Color[];
}

const PALETTES: Record<ThemeMode, ThemePalette> = {
  light: {
    cloudMain: new THREE.Color('#fffdff'),
    cloudAlt: new THREE.Color('#f4ebff'),
    cloudEmissive: new THREE.Color('#efe4fb'),
    hemiSky: new THREE.Color('#ffffff'),
    hemiGround: new THREE.Color('#dccbf0'),
    hemiIntensity: 1.55,
    keyColor: new THREE.Color('#fff3fc'),
    keyIntensity: 1.15,
    rimColor: new THREE.Color('#c8d8ff'),
    rimIntensity: 0.9,
    charmColors: [
      new THREE.Color('#d8b8f2'),
      new THREE.Color('#f1bdd6'),
      new THREE.Color('#b9ccf7'),
    ],
    charmEmissive: new THREE.Color('#e6d2f8'),
    charmEmissiveIntensity: 0.35,
    ringColor: new THREE.Color('#ceb6e8'),
    orbColor: new THREE.Color('#e9dcf8'),
    moteColors: [
      new THREE.Color('#c6b1df'),
      new THREE.Color('#e4bdd6'),
      new THREE.Color('#b8c8f0'),
    ],
    sparkleColors: [
      new THREE.Color('#b79bd6'),
      new THREE.Color('#d9a5c7'),
      new THREE.Color('#9db5eb'),
    ],
  },
  dark: {
    cloudMain: new THREE.Color('#4a3e6b'),
    cloudAlt: new THREE.Color('#393c69'),
    cloudEmissive: new THREE.Color('#2f2247'),
    hemiSky: new THREE.Color('#a48ed0'),
    hemiGround: new THREE.Color('#261f3d'),
    hemiIntensity: 1.4,
    keyColor: new THREE.Color('#edd1ff'),
    keyIntensity: 1.15,
    rimColor: new THREE.Color('#9ab4ff'),
    rimIntensity: 1.25,
    charmColors: [
      new THREE.Color('#d9b6ff'),
      new THREE.Color('#f2b8dd'),
      new THREE.Color('#a6c2ff'),
    ],
    charmEmissive: new THREE.Color('#9f72d4'),
    charmEmissiveIntensity: 0.55,
    ringColor: new THREE.Color('#bfa1e8'),
    orbColor: new THREE.Color('#7564a8'),
    moteColors: [
      new THREE.Color('#d4b8f5'),
      new THREE.Color('#f0c2e0'),
      new THREE.Color('#b7cdff'),
    ],
    sparkleColors: [
      new THREE.Color('#f6e7ff'),
      new THREE.Color('#ffd3eb'),
      new THREE.Color('#cce0ff'),
    ],
  },
};

function getThemeMode(): ThemeMode {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function createSoftCircleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.7)');
  grad.addColorStop(0.7, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function createSparkleTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  const halo = ctx.createRadialGradient(c, c, 0, c, c, c * 0.45);
  halo.addColorStop(0, 'rgba(255,255,255,0.95)');
  halo.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.45, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,1)';
  ctx.beginPath();
  const outer = c * 0.92;
  const inner = c * 0.14;
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const angle = (i * Math.PI) / 4;
    const x = c + Math.cos(angle) * r;
    const y = c + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function createStarCharmGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const outer = 0.28;
  const inner = 0.085;
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i * Math.PI) / 4;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geom.center();
  return geom;
}

interface PuffSpec {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
}

interface CloudInstance {
  group: THREE.Group;
  baseX: number;
  baseY: number;
  baseZ: number;
  speed: number;
  phase: number;
  ampX: number;
  ampY: number;
  rotZ: number;
}

interface CharmInstance {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  speed: number;
  phase: number;
  spinX: number;
  spinY: number;
  colorIndex: number;
}

interface BurstParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  color: THREE.Color;
}

export function initDreamScene(): () => void {
  const canvas = document.querySelector<HTMLCanvasElement>('#dream-canvas');
  if (!canvas) return () => {};

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
    });
  } catch {
    return () => {};
  }

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = reducedMotionQuery.matches;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 60);
  camera.position.set(0, 0, 10.5);

  const world = new THREE.Group();
  scene.add(world);

  const initialMode = getThemeMode();
  const current = {
    cloudMain: PALETTES[initialMode].cloudMain.clone(),
    cloudAlt: PALETTES[initialMode].cloudAlt.clone(),
    cloudEmissive: PALETTES[initialMode].cloudEmissive.clone(),
    hemiSky: PALETTES[initialMode].hemiSky.clone(),
    hemiGround: PALETTES[initialMode].hemiGround.clone(),
    hemiIntensity: PALETTES[initialMode].hemiIntensity,
    keyColor: PALETTES[initialMode].keyColor.clone(),
    keyIntensity: PALETTES[initialMode].keyIntensity,
    rimColor: PALETTES[initialMode].rimColor.clone(),
    rimIntensity: PALETTES[initialMode].rimIntensity,
    charmColors: PALETTES[initialMode].charmColors.map((c) => c.clone()),
    charmEmissive: PALETTES[initialMode].charmEmissive.clone(),
    charmEmissiveIntensity: PALETTES[initialMode].charmEmissiveIntensity,
    ringColor: PALETTES[initialMode].ringColor.clone(),
    orbColor: PALETTES[initialMode].orbColor.clone(),
  };

  let targetMode: ThemeMode = initialMode;

  // Lighting
  const hemiLight = new THREE.HemisphereLight(
    current.hemiSky,
    current.hemiGround,
    current.hemiIntensity,
  );
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(current.keyColor, current.keyIntensity);
  keyLight.position.set(-4.5, 5.5, 7);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(current.rimColor, current.rimIntensity);
  rimLight.position.set(6, -2.5, 4);
  scene.add(rimLight);

  // Soft sculptural clouds
  const sphereGeo = new THREE.SphereGeometry(1, 24, 18);
  const cloudMatMain = new THREE.MeshStandardMaterial({
    color: current.cloudMain,
    emissive: current.cloudEmissive,
    emissiveIntensity: 0.48,
    roughness: 0.94,
    metalness: 0.0,
  });
  const cloudMatAlt = new THREE.MeshStandardMaterial({
    color: current.cloudAlt,
    emissive: current.cloudEmissive,
    emissiveIntensity: 0.42,
    roughness: 0.96,
    metalness: 0.0,
  });

  const makeCloud = (puffs: PuffSpec[], material: THREE.Material): THREE.Group => {
    const group = new THREE.Group();
    for (const p of puffs) {
      const m = new THREE.Mesh(sphereGeo, material);
      m.position.set(p.x, p.y, p.z);
      m.scale.set(p.sx, p.sy, p.sz);
      group.add(m);
    }
    return group;
  };

  const cloudLayouts: Array<{
    pos: [number, number, number];
    scale: number;
    rotZ: number;
    speed: number;
    phase: number;
    ampX: number;
    ampY: number;
    alt?: boolean;
    puffs: PuffSpec[];
  }> = [
    // Left upper floating cloud
    {
      pos: [-5.6, 1.55, -2.2],
      scale: 0.98,
      rotZ: -0.09,
      speed: 0.24,
      phase: 0.2,
      ampX: 0.28,
      ampY: 0.16,
      puffs: [
        { x: -1.35, y: -0.1, z: 0, sx: 1.05, sy: 0.65, sz: 0.68 },
        { x: -0.45, y: 0.42, z: 0.12, sx: 1.2, sy: 0.82, sz: 0.76 },
        { x: 0.65, y: 0.18, z: -0.08, sx: 1.08, sy: 0.72, sz: 0.68 },
        { x: 1.45, y: -0.18, z: -0.18, sx: 0.85, sy: 0.52, sz: 0.56 },
        { x: 0.0, y: -0.22, z: -0.14, sx: 1.75, sy: 0.56, sz: 0.64 },
      ],
    },
    // Right lower floating cloud
    {
      pos: [5.5, -1.65, -1.9],
      scale: 1.06,
      rotZ: 0.08,
      speed: 0.2,
      phase: 2.1,
      ampX: 0.32,
      ampY: 0.18,
      puffs: [
        { x: -1.4, y: -0.15, z: -0.1, sx: 0.9, sy: 0.56, sz: 0.6 },
        { x: -0.45, y: 0.28, z: 0.1, sx: 1.18, sy: 0.78, sz: 0.74 },
        { x: 0.58, y: 0.45, z: -0.05, sx: 1.12, sy: 0.8, sz: 0.7 },
        { x: 1.42, y: -0.12, z: -0.15, sx: 0.96, sy: 0.58, sz: 0.62 },
        { x: 0.1, y: -0.26, z: -0.12, sx: 1.85, sy: 0.54, sz: 0.62 },
      ],
    },
    // Distant soft lower-left puff
    {
      pos: [-4.4, -2.95, -5.4],
      scale: 1.25,
      rotZ: 0.04,
      speed: 0.15,
      phase: 4.1,
      ampX: 0.38,
      ampY: 0.14,
      alt: true,
      puffs: [
        { x: -1.1, y: 0, z: 0, sx: 1.2, sy: 0.68, sz: 0.68 },
        { x: 0.15, y: 0.35, z: 0.1, sx: 1.35, sy: 0.82, sz: 0.75 },
        { x: 1.25, y: -0.08, z: -0.1, sx: 1.05, sy: 0.6, sz: 0.62 },
      ],
    },
    // Distant soft upper-right puff
    {
      pos: [5.4, 2.75, -6.2],
      scale: 1.15,
      rotZ: -0.06,
      speed: 0.17,
      phase: 1.1,
      ampX: 0.35,
      ampY: 0.12,
      alt: true,
      puffs: [
        { x: -1.0, y: -0.05, z: 0, sx: 1.05, sy: 0.58, sz: 0.6 },
        { x: 0.1, y: 0.32, z: 0.1, sx: 1.28, sy: 0.76, sz: 0.72 },
        { x: 1.15, y: -0.1, z: -0.08, sx: 0.95, sy: 0.55, sz: 0.58 },
      ],
    },
  ];

  const clouds: CloudInstance[] = cloudLayouts.map((spec) => {
    const group = makeCloud(spec.puffs, spec.alt ? cloudMatAlt : cloudMatMain);
    group.position.set(...spec.pos);
    group.rotation.z = spec.rotZ;
    group.scale.setScalar(spec.scale);
    world.add(group);
    return {
      group,
      baseX: spec.pos[0],
      baseY: spec.pos[1],
      baseZ: spec.pos[2],
      speed: spec.speed,
      phase: spec.phase,
      ampX: spec.ampX,
      ampY: spec.ampY,
      rotZ: spec.rotZ,
    };
  });

  // Delicate tilted halo ring + translucent floating moon-orb for depth
  const ringGeo = new THREE.TorusGeometry(0.92, 0.022, 16, 64);
  const ringMat = new THREE.MeshStandardMaterial({
    color: current.ringColor,
    emissive: current.ringColor,
    emissiveIntensity: 0.3,
    roughness: 0.35,
    metalness: 0.25,
    transparent: true,
    opacity: 0.55,
  });
  const haloRing = new THREE.Mesh(ringGeo, ringMat);
  haloRing.position.set(3.85, 1.55, -3.4);
  haloRing.rotation.set(1.18, -0.32, 0.25);
  world.add(haloRing);

  const orbGeo = new THREE.SphereGeometry(0.46, 32, 24);
  const orbMat = new THREE.MeshStandardMaterial({
    color: current.orbColor,
    emissive: current.charmEmissive,
    emissiveIntensity: 0.22,
    roughness: 0.25,
    metalness: 0.1,
    transparent: true,
    opacity: 0.42,
  });
  const moonOrb = new THREE.Mesh(orbGeo, orbMat);
  moonOrb.position.set(3.85, 1.55, -3.4);
  world.add(moonOrb);

  // Floating 4-point star charms framing the corners
  const starGeo = createStarCharmGeometry();
  const charmMats = current.charmColors.map(
    (c) =>
      new THREE.MeshStandardMaterial({
        color: c,
        emissive: current.charmEmissive,
        emissiveIntensity: current.charmEmissiveIntensity,
        roughness: 0.35,
        metalness: 0.15,
        transparent: true,
        opacity: 0.85,
      }),
  );

  const charmSpecs: Array<{
    pos: [number, number, number];
    scale: number;
    speed: number;
    phase: number;
    spinX: number;
    spinY: number;
    colorIndex: number;
  }> = [
    { pos: [-3.3, 1.85, -1.2], scale: 0.88, speed: 0.55, phase: 0.4, spinX: 0.18, spinY: 0.32, colorIndex: 0 },
    { pos: [2.85, 0.95, -0.8], scale: 0.46, speed: 0.72, phase: 2.0, spinX: 0.25, spinY: -0.28, colorIndex: 1 },
    { pos: [-3.85, -1.35, -1.4], scale: 0.62, speed: 0.48, phase: 3.7, spinX: -0.2, spinY: 0.24, colorIndex: 1 },
    { pos: [2.45, -2.15, -1.6], scale: 0.72, speed: 0.42, phase: 1.5, spinX: 0.14, spinY: -0.22, colorIndex: 2 },
    { pos: [-1.8, 2.65, -3.2], scale: 0.52, speed: 0.6, phase: 5.0, spinX: 0.22, spinY: 0.19, colorIndex: 2 },
    { pos: [4.65, 0.15, -2.6], scale: 0.42, speed: 0.68, phase: 4.3, spinX: -0.26, spinY: 0.2, colorIndex: 0 },
  ];

  const charms: CharmInstance[] = charmSpecs.map((spec) => {
    const mesh = new THREE.Mesh(starGeo, charmMats[spec.colorIndex]);
    mesh.position.set(...spec.pos);
    mesh.scale.setScalar(spec.scale);
    world.add(mesh);
    return {
      mesh,
      baseX: spec.pos[0],
      baseY: spec.pos[1],
      baseZ: spec.pos[2],
      speed: spec.speed,
      phase: spec.phase,
      spinX: spec.spinX,
      spinY: spec.spinY,
      colorIndex: spec.colorIndex,
    };
  });

  // Textures for procedural particles
  const softCircleTex = createSoftCircleTexture();
  const sparkleTex = createSparkleTexture();

  // Layered ambient soft motes
  const MOTE_COUNT = 75;
  const moteBase = new Float32Array(MOTE_COUNT * 3);
  const motePos = new Float32Array(MOTE_COUNT * 3);
  const moteColors = new Float32Array(MOTE_COUNT * 3);
  const motePhase = new Float32Array(MOTE_COUNT);
  const moteSpeed = new Float32Array(MOTE_COUNT);
  const moteColorIdx = new Uint8Array(MOTE_COUNT);

  for (let i = 0; i < MOTE_COUNT; i++) {
    const i3 = i * 3;
    const x = (Math.random() - 0.5) * 16;
    const y = (Math.random() - 0.5) * 9.5;
    const z = -6.5 + Math.random() * 8;
    moteBase[i3] = motePos[i3] = x;
    moteBase[i3 + 1] = motePos[i3 + 1] = y;
    moteBase[i3 + 2] = motePos[i3 + 2] = z;
    motePhase[i] = Math.random() * Math.PI * 2;
    moteSpeed[i] = 0.25 + Math.random() * 0.45;
    const ci = i % 3;
    moteColorIdx[i] = ci;
    const c = PALETTES[initialMode].moteColors[ci];
    moteColors[i3] = c.r;
    moteColors[i3 + 1] = c.g;
    moteColors[i3 + 2] = c.b;
  }

  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('color', new THREE.BufferAttribute(moteColors, 3));
  const moteMat = new THREE.PointsMaterial({
    size: 0.28,
    map: softCircleTex,
    transparent: true,
    opacity: initialMode === 'dark' ? 0.72 : 0.6,
    depthWrite: false,
    vertexColors: true,
    sizeAttenuation: true,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  world.add(motes);

  // Twinkling 4-point sparkle stars using a lightweight shader
  const SPARKLE_COUNT = 52;
  const sparkleBase = new Float32Array(SPARKLE_COUNT * 3);
  const sparkleColors = new Float32Array(SPARKLE_COUNT * 3);
  const sparkleSizes = new Float32Array(SPARKLE_COUNT);
  const sparklePhases = new Float32Array(SPARKLE_COUNT);
  const sparkleColorIdx = new Uint8Array(SPARKLE_COUNT);

  for (let i = 0; i < SPARKLE_COUNT; i++) {
    const i3 = i * 3;
    let x = (Math.random() - 0.5) * 15;
    let y = (Math.random() - 0.5) * 8.8;
    // Keep center text area softly clearer
    if (Math.abs(x) < 2.1 && Math.abs(y) < 1.3) {
      x += x >= 0 ? 2.4 : -2.4;
    }
    const z = -5.5 + Math.random() * 6.5;
    sparkleBase[i3] = x;
    sparkleBase[i3 + 1] = y;
    sparkleBase[i3 + 2] = z;
    sparkleSizes[i] = 16 + Math.random() * 24;
    sparklePhases[i] = Math.random() * Math.PI * 2;
    const ci = i % 3;
    sparkleColorIdx[i] = ci;
    const c = PALETTES[initialMode].sparkleColors[ci];
    sparkleColors[i3] = c.r;
    sparkleColors[i3 + 1] = c.g;
    sparkleColors[i3 + 2] = c.b;
  }

  const sparkleGeo = new THREE.BufferGeometry();
  sparkleGeo.setAttribute('position', new THREE.BufferAttribute(sparkleBase, 3));
  sparkleGeo.setAttribute('color', new THREE.BufferAttribute(sparkleColors, 3));
  sparkleGeo.setAttribute('aSize', new THREE.BufferAttribute(sparkleSizes, 1));
  sparkleGeo.setAttribute('aPhase', new THREE.BufferAttribute(sparklePhases, 1));

  const sparkleUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    uMap: { value: sparkleTex },
    uOpacity: { value: initialMode === 'dark' ? 0.92 : 0.72 },
  };

  const sparkleMat = new THREE.ShaderMaterial({
    uniforms: sparkleUniforms,
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      varying vec3 vColor;
      varying float vAlpha;
      uniform float uTime;
      uniform float uPixelRatio;
      void main() {
        vColor = color;
        float twinkle = 0.5 + 0.5 * sin(uTime * 1.4 + aPhase);
        vAlpha = 0.22 + 0.78 * pow(twinkle, 1.8);
        vec3 p = position;
        p.y += sin(uTime * 0.45 + aPhase) * 0.16;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * (0.75 + 0.45 * twinkle) * uPixelRatio * (10.0 / max(1.0, -mvPosition.z));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float a = tex.a * vAlpha * uOpacity;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vColor, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
  });

  const sparkles = new THREE.Points(sparkleGeo, sparkleMat);
  world.add(sparkles);

  // Interactive click/tap sparkle burst pool
  const MAX_BURST = 64;
  const burstParticles: BurstParticle[] = [];
  const burstPos = new Float32Array(MAX_BURST * 3);
  const burstColors = new Float32Array(MAX_BURST * 3);
  const burstAlpha = new Float32Array(MAX_BURST);
  const burstSize = new Float32Array(MAX_BURST);

  const burstGeo = new THREE.BufferGeometry();
  burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
  burstGeo.setAttribute('color', new THREE.BufferAttribute(burstColors, 3));
  burstGeo.setAttribute('aAlpha', new THREE.BufferAttribute(burstAlpha, 1));
  burstGeo.setAttribute('aSize', new THREE.BufferAttribute(burstSize, 1));

  const burstMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: sparkleTex },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: `
      attribute float aAlpha;
      attribute float aSize;
      varying vec3 vColor;
      varying float vAlpha;
      uniform float uPixelRatio;
      void main() {
        vColor = color;
        vAlpha = aAlpha;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio * (10.0 / max(1.0, -mvPosition.z));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float a = tex.a * vAlpha;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vColor, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
  });

  const burstPoints = new THREE.Points(burstGeo, burstMat);
  burstPoints.frustumCulled = false;
  world.add(burstPoints);

  // Pointer parallax state
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const rayVec = new THREE.Vector3();

  const spawnBurst = (clientX: number, clientY: number) => {
    if (reducedMotion) return;
    const ndcX = (clientX / window.innerWidth) * 2 - 1;
    const ndcY = -(clientY / window.innerHeight) * 2 + 1;
    rayVec.set(ndcX, ndcY, 0.5).unproject(camera);
    const dir = rayVec.sub(camera.position).normalize();
    const distance = -camera.position.z / dir.z;
    const origin = camera.position.clone().add(dir.multiplyScalar(distance));

    const palette = PALETTES[targetMode].sparkleColors;
    const count = 9;
    for (let i = 0; i < count; i++) {
      if (burstParticles.length >= MAX_BURST) burstParticles.shift();
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 0.65 + Math.random() * 1.15;
      burstParticles.push({
        x: origin.x,
        y: origin.y,
        z: (Math.random() - 0.5) * 0.6,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed + 0.35,
        vz: (Math.random() - 0.5) * 0.4,
        age: 0,
        life: 0.9 + Math.random() * 0.55,
        size: 18 + Math.random() * 18,
        color: palette[i % palette.length].clone(),
      });
    }
  };

  // Layout responsiveness (scales world softly on narrow/mobile screens)
  const applyLayoutScale = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    const pr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pr);
    sparkleUniforms.uPixelRatio.value = pr;
    burstMat.uniforms.uPixelRatio.value = pr;

    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    const narrow = w < 640;
    const scaleFactor = narrow ? 0.72 : Math.min(1.08, Math.max(0.84, w / 1280));
    world.scale.setScalar(scaleFactor);
  };
  applyLayoutScale();

  // Apply palette immediately or smoothly
  const applyPaletteInstant = (mode: ThemeMode) => {
    const p = PALETTES[mode];
    current.cloudMain.copy(p.cloudMain);
    current.cloudAlt.copy(p.cloudAlt);
    current.cloudEmissive.copy(p.cloudEmissive);
    current.hemiSky.copy(p.hemiSky);
    current.hemiGround.copy(p.hemiGround);
    current.hemiIntensity = p.hemiIntensity;
    current.keyColor.copy(p.keyColor);
    current.keyIntensity = p.keyIntensity;
    current.rimColor.copy(p.rimColor);
    current.rimIntensity = p.rimIntensity;
    current.charmEmissive.copy(p.charmEmissive);
    current.charmEmissiveIntensity = p.charmEmissiveIntensity;
    current.ringColor.copy(p.ringColor);
    current.orbColor.copy(p.orbColor);

    cloudMatMain.color.copy(current.cloudMain);
    cloudMatAlt.color.copy(current.cloudAlt);
    cloudMatMain.emissive.copy(current.cloudEmissive);
    cloudMatAlt.emissive.copy(current.cloudEmissive);
    hemiLight.color.copy(current.hemiSky);
    hemiLight.groundColor.copy(current.hemiGround);
    hemiLight.intensity = current.hemiIntensity;
    keyLight.color.copy(current.keyColor);
    keyLight.intensity = current.keyIntensity;
    rimLight.color.copy(current.rimColor);
    rimLight.intensity = current.rimIntensity;
    ringMat.color.copy(current.ringColor);
    ringMat.emissive.copy(current.ringColor);
    orbMat.color.copy(current.orbColor);
    orbMat.emissive.copy(current.charmEmissive);
    moteMat.opacity = mode === 'dark' ? 0.72 : 0.6;
    sparkleUniforms.uOpacity.value = mode === 'dark' ? 0.92 : 0.72;

    charmMats.forEach((mat, idx) => {
      current.charmColors[idx].copy(p.charmColors[idx]);
      mat.color.copy(p.charmColors[idx]);
      mat.emissive.copy(p.charmEmissive);
      mat.emissiveIntensity = p.charmEmissiveIntensity;
    });

    const mAttr = moteGeo.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < MOTE_COUNT; i++) {
      const c = p.moteColors[moteColorIdx[i]];
      mAttr.setXYZ(i, c.r, c.g, c.b);
    }
    mAttr.needsUpdate = true;

    const sAttr = sparkleGeo.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const c = p.sparkleColors[sparkleColorIdx[i]];
      sAttr.setXYZ(i, c.r, c.g, c.b);
    }
    sAttr.needsUpdate = true;
  };

  const lerpPalette = (dt: number) => {
    const p = PALETTES[targetMode];
    const k = 1 - Math.exp(-dt * 4.5);

    current.cloudMain.lerp(p.cloudMain, k);
    current.cloudAlt.lerp(p.cloudAlt, k);
    current.cloudEmissive.lerp(p.cloudEmissive, k);
    current.hemiSky.lerp(p.hemiSky, k);
    current.hemiGround.lerp(p.hemiGround, k);
    current.hemiIntensity += (p.hemiIntensity - current.hemiIntensity) * k;
    current.keyColor.lerp(p.keyColor, k);
    current.keyIntensity += (p.keyIntensity - current.keyIntensity) * k;
    current.rimColor.lerp(p.rimColor, k);
    current.rimIntensity += (p.rimIntensity - current.rimIntensity) * k;
    current.charmEmissive.lerp(p.charmEmissive, k);
    current.charmEmissiveIntensity += (p.charmEmissiveIntensity - current.charmEmissiveIntensity) * k;
    current.ringColor.lerp(p.ringColor, k);
    current.orbColor.lerp(p.orbColor, k);

    cloudMatMain.color.copy(current.cloudMain);
    cloudMatAlt.color.copy(current.cloudAlt);
    cloudMatMain.emissive.copy(current.cloudEmissive);
    cloudMatAlt.emissive.copy(current.cloudEmissive);
    hemiLight.color.copy(current.hemiSky);
    hemiLight.groundColor.copy(current.hemiGround);
    hemiLight.intensity = current.hemiIntensity;
    keyLight.color.copy(current.keyColor);
    keyLight.intensity = current.keyIntensity;
    rimLight.color.copy(current.rimColor);
    rimLight.intensity = current.rimIntensity;
    ringMat.color.copy(current.ringColor);
    ringMat.emissive.copy(current.ringColor);
    orbMat.color.copy(current.orbColor);
    orbMat.emissive.copy(current.charmEmissive);

    const targetMoteOpacity = targetMode === 'dark' ? 0.72 : 0.6;
    moteMat.opacity += (targetMoteOpacity - moteMat.opacity) * k;
    const targetSparkleOpacity = targetMode === 'dark' ? 0.92 : 0.72;
    sparkleUniforms.uOpacity.value += (targetSparkleOpacity - sparkleUniforms.uOpacity.value) * k;

    charmMats.forEach((mat, idx) => {
      current.charmColors[idx].lerp(p.charmColors[idx], k);
      mat.color.copy(current.charmColors[idx]);
      mat.emissive.copy(current.charmEmissive);
      mat.emissiveIntensity = current.charmEmissiveIntensity;
    });

    const mAttr = moteGeo.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < MOTE_COUNT; i++) {
      const target = p.moteColors[moteColorIdx[i]];
      const i3 = i * 3;
      moteColors[i3] += (target.r - moteColors[i3]) * k;
      moteColors[i3 + 1] += (target.g - moteColors[i3 + 1]) * k;
      moteColors[i3 + 2] += (target.b - moteColors[i3 + 2]) * k;
    }
    mAttr.needsUpdate = true;

    const sAttr = sparkleGeo.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const target = p.sparkleColors[sparkleColorIdx[i]];
      const i3 = i * 3;
      sparkleColors[i3] += (target.r - sparkleColors[i3]) * k;
      sparkleColors[i3 + 1] += (target.g - sparkleColors[i3 + 1]) * k;
      sparkleColors[i3 + 2] += (target.b - sparkleColors[i3 + 2]) * k;
    }
    sAttr.needsUpdate = true;
  };

  // Mark WebGL active so CSS hides duplicate static fallback layers
  document.documentElement.classList.add('webgl-ready');

  let rafId: number | null = null;
  let lastTime = performance.now();
  let elapsed = 0;
  let contextLost = false;
  let disposed = false;

  const renderFrame = (timeSec: number, dt: number) => {
    lerpPalette(dt);

    // Smooth pointer parallax
    const pk = 1 - Math.exp(-dt * 3.0);
    pointer.x += (pointer.tx - pointer.x) * pk;
    pointer.y += (pointer.ty - pointer.y) * pk;
    camera.position.x = pointer.x * 0.55;
    camera.position.y = pointer.y * 0.35;
    camera.lookAt(0, 0, -1.5);

    // Animate clouds
    for (const c of clouds) {
      c.group.position.x = c.baseX + Math.sin(timeSec * c.speed + c.phase) * c.ampX;
      c.group.position.y = c.baseY + Math.cos(timeSec * c.speed * 0.8 + c.phase) * c.ampY;
      c.group.rotation.z = c.rotZ + Math.sin(timeSec * c.speed * 0.6 + c.phase) * 0.025;
    }

    // Animate halo & moon-orb
    const floatY = Math.sin(timeSec * 0.45) * 0.14;
    haloRing.position.y = 1.55 + floatY;
    moonOrb.position.y = 1.55 + floatY;
    haloRing.rotation.x = 1.18 + Math.sin(timeSec * 0.28) * 0.08;
    haloRing.rotation.y = -0.32 + Math.cos(timeSec * 0.22) * 0.06;
    haloRing.rotation.z = 0.25 + timeSec * 0.06;

    // Animate star charms (gentle sway keeps the 4-point silhouette visible)
    for (const ch of charms) {
      ch.mesh.position.y = ch.baseY + Math.sin(timeSec * ch.speed + ch.phase) * 0.18;
      ch.mesh.rotation.x = Math.sin(timeSec * ch.spinX + ch.phase) * 0.26;
      ch.mesh.rotation.y = Math.sin(timeSec * ch.spinY + ch.phase) * 0.42;
      ch.mesh.rotation.z = Math.sin(timeSec * ch.speed * 0.65 + ch.phase) * 0.18;
    }

    // Animate ambient motes
    const mPosAttr = moteGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < MOTE_COUNT; i++) {
      const i3 = i * 3;
      const ph = motePhase[i];
      const sp = moteSpeed[i];
      motePos[i3] = moteBase[i3] + Math.sin(timeSec * sp * 0.6 + ph) * 0.28;
      motePos[i3 + 1] = moteBase[i3 + 1] + Math.cos(timeSec * sp + ph) * 0.32;
    }
    mPosAttr.needsUpdate = true;

    // Animate sparkle shader
    sparkleUniforms.uTime.value = timeSec;

    // Update interactive burst pool
    const bPos = burstGeo.getAttribute('position') as THREE.BufferAttribute;
    const bCol = burstGeo.getAttribute('color') as THREE.BufferAttribute;
    const bAlp = burstGeo.getAttribute('aAlpha') as THREE.BufferAttribute;
    const bSz = burstGeo.getAttribute('aSize') as THREE.BufferAttribute;
    for (let i = burstParticles.length - 1; i >= 0; i--) {
      const bp = burstParticles[i];
      bp.age += dt;
      if (bp.age >= bp.life) {
        burstParticles.splice(i, 1);
        continue;
      }
      bp.x += bp.vx * dt;
      bp.y += bp.vy * dt;
      bp.z += bp.vz * dt;
      bp.vx *= 1 - dt * 1.8;
      bp.vy *= 1 - dt * 1.4;
      bp.vy -= dt * 0.25;
    }
    for (let i = 0; i < MAX_BURST; i++) {
      if (i < burstParticles.length) {
        const bp = burstParticles[i];
        const t = bp.age / bp.life;
        bPos.setXYZ(i, bp.x, bp.y, bp.z);
        bCol.setXYZ(i, bp.color.r, bp.color.g, bp.color.b);
        bAlp.setX(i, (1 - t) * (1 - t) * 0.9);
        bSz.setX(i, bp.size * (0.65 + 0.55 * (1 - t)));
      } else {
        bAlp.setX(i, 0);
      }
    }
    bPos.needsUpdate = true;
    bCol.needsUpdate = true;
    bAlp.needsUpdate = true;
    bSz.needsUpdate = true;

    renderer.render(scene, camera);
  };

  const renderStatic = () => {
    applyPaletteInstant(targetMode);
    camera.position.set(0, 0, 10.5);
    camera.lookAt(0, 0, -1.5);
    sparkleUniforms.uTime.value = 0.6;
    renderer.render(scene, camera);
  };

  const stopLoop = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const tick = (now: number) => {
    if (disposed || reducedMotion || contextLost || document.hidden) {
      rafId = null;
      return;
    }
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    elapsed += dt;
    renderFrame(elapsed, dt);
    rafId = requestAnimationFrame(tick);
  };

  const startLoop = () => {
    if (disposed || reducedMotion || contextLost || document.hidden || rafId !== null) return;
    lastTime = performance.now();
    rafId = requestAnimationFrame(tick);
  };

  // Initial draw
  if (reducedMotion) {
    renderStatic();
  } else {
    renderFrame(0, 0);
    startLoop();
  }

  // Event listeners
  const onPointerMove = (e: PointerEvent) => {
    pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = -(e.clientY / window.innerHeight) * 2 + 1;
  };
  const onPointerLeave = () => {
    pointer.tx = 0;
    pointer.ty = 0;
  };
  const onClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('a, button, nav')) return;
    spawnBurst(e.clientX, e.clientY);
  };
  const onResize = () => {
    applyLayoutScale();
    if (reducedMotion) renderStatic();
  };
  const onVisibilityChange = () => {
    if (document.hidden) stopLoop();
    else if (!reducedMotion) startLoop();
  };
  const onReducedMotionChange = () => {
    reducedMotion = reducedMotionQuery.matches;
    if (reducedMotion) {
      stopLoop();
      renderStatic();
    } else {
      startLoop();
    }
  };
  const onContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
    stopLoop();
    document.documentElement.classList.remove('webgl-ready');
  };
  const onContextRestored = () => {
    contextLost = false;
    document.documentElement.classList.add('webgl-ready');
    if (reducedMotion) renderStatic();
    else startLoop();
  };

  const observer = new MutationObserver(() => {
    const next = getThemeMode();
    if (next !== targetMode) {
      targetMode = next;
      if (reducedMotion) renderStatic();
    }
  });
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('pointerleave', onPointerLeave, { passive: true });
  window.addEventListener('click', onClick);
  window.addEventListener('resize', onResize, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);
  reducedMotionQuery.addEventListener('change', onReducedMotionChange);
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    stopLoop();
    observer.disconnect();
    window.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerleave', onPointerLeave);
    window.removeEventListener('click', onClick);
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    reducedMotionQuery.removeEventListener('change', onReducedMotionChange);
    canvas.removeEventListener('webglcontextlost', onContextLost);
    canvas.removeEventListener('webglcontextrestored', onContextRestored);

    sphereGeo.dispose();
    ringGeo.dispose();
    orbGeo.dispose();
    starGeo.dispose();
    moteGeo.dispose();
    sparkleGeo.dispose();
    burstGeo.dispose();
    cloudMatMain.dispose();
    cloudMatAlt.dispose();
    ringMat.dispose();
    orbMat.dispose();
    charmMats.forEach((m) => m.dispose());
    moteMat.dispose();
    sparkleMat.dispose();
    burstMat.dispose();
    softCircleTex.dispose();
    sparkleTex.dispose();
    renderer.dispose();
    document.documentElement.classList.remove('webgl-ready');
  };

  window.addEventListener('pagehide', dispose, { once: true });
  return dispose;
}
