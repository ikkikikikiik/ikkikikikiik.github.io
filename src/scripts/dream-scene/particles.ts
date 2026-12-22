import * as THREE from 'three';
import { PALETTES, type DreamPalette, type ThemeMode } from './palettes';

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

function createWispTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const puffs = [
    { x: 64, y: 64, r: 44, a: 0.46 },
    { x: 46, y: 58, r: 30, a: 0.34 },
    { x: 82, y: 68, r: 32, a: 0.3 },
    { x: 58, y: 46, r: 26, a: 0.28 },
    { x: 72, y: 80, r: 25, a: 0.24 },
  ];
  for (const puff of puffs) {
    const grad = ctx.createRadialGradient(puff.x, puff.y, 0, puff.x, puff.y, puff.r);
    grad.addColorStop(0, `rgba(255,255,255,${puff.a})`);
    grad.addColorStop(0.5, `rgba(255,255,255,${puff.a * 0.42})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function createStarCharmGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const outer = 0.27;
  const inner = 0.082;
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
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.022,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geom.center();
  return geom;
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
}

interface WispParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  baseSize: number;
  rot: number;
  rotSpeed: number;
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

const MOTE_COUNT = 70;
const SPARKLE_COUNT = 52;
const MAX_WISPS = 56;
const MAX_BURST = 72;

export class ParticleSystem {
  readonly group = new THREE.Group();
  private readonly softCircleTex = createSoftCircleTexture();
  private readonly sparkleTex = createSparkleTexture();
  private readonly wispTex = createWispTexture();

  private readonly starGeo = createStarCharmGeometry();
  private readonly charmMats: THREE.MeshStandardMaterial[];
  private readonly charms: CharmInstance[];

  private readonly moteGeo = new THREE.BufferGeometry();
  private readonly moteMat: THREE.PointsMaterial;
  private readonly moteBase = new Float32Array(MOTE_COUNT * 3);
  private readonly motePos = new Float32Array(MOTE_COUNT * 3);
  private readonly moteColors = new Float32Array(MOTE_COUNT * 3);
  private readonly motePhase = new Float32Array(MOTE_COUNT);
  private readonly moteSpeed = new Float32Array(MOTE_COUNT);
  private readonly moteColorIdx = new Uint8Array(MOTE_COUNT);

  private readonly sparkleGeo = new THREE.BufferGeometry();
  private readonly sparkleMat: THREE.ShaderMaterial;
  private readonly sparkleColors = new Float32Array(SPARKLE_COUNT * 3);
  private readonly sparkleColorIdx = new Uint8Array(SPARKLE_COUNT);

  private readonly wispGeo = new THREE.BufferGeometry();
  private readonly wispMat: THREE.ShaderMaterial;
  private readonly wispParticles: WispParticle[] = [];
  private readonly wispPos = new Float32Array(MAX_WISPS * 3);
  private readonly wispAlpha = new Float32Array(MAX_WISPS);
  private readonly wispSize = new Float32Array(MAX_WISPS);
  private readonly wispRot = new Float32Array(MAX_WISPS);

  private readonly burstGeo = new THREE.BufferGeometry();
  private readonly burstMat: THREE.ShaderMaterial;
  private readonly burstParticles: BurstParticle[] = [];
  private readonly burstPos = new Float32Array(MAX_BURST * 3);
  private readonly burstColors = new Float32Array(MAX_BURST * 3);
  private readonly burstAlpha = new Float32Array(MAX_BURST);
  private readonly burstSize = new Float32Array(MAX_BURST);

  constructor(initialPalette: DreamPalette, pixelRatio: number) {
    // 5 floating 3D 4-point star charms framing the corners cleanly away from arches & center text
    this.charmMats = initialPalette.charmColors.map(
      (c) =>
        new THREE.MeshStandardMaterial({
          color: c.clone(),
          emissive: initialPalette.charmEmissive.clone(),
          emissiveIntensity: initialPalette.charmEmissiveIntensity,
          roughness: 0.35,
          metalness: 0.14,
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
      { pos: [-3.25, 2.3, -1.6], scale: 0.78, speed: 0.52, phase: 0.4, spinX: 0.18, spinY: 0.3, colorIndex: 0 },
      { pos: [3.15, 2.05, -1.5], scale: 0.5, speed: 0.68, phase: 2.0, spinX: 0.24, spinY: -0.26, colorIndex: 1 },
      { pos: [-3.55, -1.95, -1.6], scale: 0.58, speed: 0.46, phase: 3.7, spinX: -0.2, spinY: 0.22, colorIndex: 1 },
      { pos: [2.75, -2.35, -1.8], scale: 0.66, speed: 0.42, phase: 1.5, spinX: 0.14, spinY: -0.22, colorIndex: 2 },
      { pos: [-0.95, 2.95, -3.8], scale: 0.44, speed: 0.58, phase: 5.0, spinX: 0.22, spinY: 0.18, colorIndex: 2 },
    ];

    this.charms = charmSpecs.map((spec) => {
      const mesh = new THREE.Mesh(this.starGeo, this.charmMats[spec.colorIndex]);
      mesh.position.set(...spec.pos);
      mesh.scale.setScalar(spec.scale);
      mesh.renderOrder = 6;
      this.group.add(mesh);
      return {
        mesh,
        baseX: spec.pos[0],
        baseY: spec.pos[1],
        baseZ: spec.pos[2],
        speed: spec.speed,
        phase: spec.phase,
        spinX: spec.spinX,
        spinY: spec.spinY,
      };
    });

    // Ambient soft motes
    for (let i = 0; i < MOTE_COUNT; i++) {
      const i3 = i * 3;
      const x = (Math.random() - 0.5) * 16.5;
      const y = (Math.random() - 0.5) * 9.5;
      const z = -6.8 + Math.random() * 8.0;
      this.moteBase[i3] = this.motePos[i3] = x;
      this.moteBase[i3 + 1] = this.motePos[i3 + 1] = y;
      this.moteBase[i3 + 2] = this.motePos[i3 + 2] = z;
      this.motePhase[i] = Math.random() * Math.PI * 2;
      this.moteSpeed[i] = 0.22 + Math.random() * 0.42;
      const ci = i % 3;
      this.moteColorIdx[i] = ci;
      const c = initialPalette.moteColors[ci];
      this.moteColors[i3] = c.r;
      this.moteColors[i3 + 1] = c.g;
      this.moteColors[i3 + 2] = c.b;
    }

    this.moteGeo.setAttribute('position', new THREE.BufferAttribute(this.motePos, 3));
    this.moteGeo.setAttribute('color', new THREE.BufferAttribute(this.moteColors, 3));
    this.moteMat = new THREE.PointsMaterial({
      size: 0.26,
      map: this.softCircleTex,
      transparent: true,
      opacity: initialPalette.moteOpacity,
      depthWrite: false,
      vertexColors: true,
      sizeAttenuation: true,
    });
    const motes = new THREE.Points(this.moteGeo, this.moteMat);
    motes.renderOrder = 6;
    this.group.add(motes);

    // Twinkling 4-point sparkle stars (keeping center text area softer/clearer)
    const sparkleBase = new Float32Array(SPARKLE_COUNT * 3);
    const sparkleSizes = new Float32Array(SPARKLE_COUNT);
    const sparklePhases = new Float32Array(SPARKLE_COUNT);
    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const i3 = i * 3;
      let x = (Math.random() - 0.5) * 15.6;
      let y = (Math.random() - 0.5) * 9.0;
      if (Math.abs(x) < 2.8 && Math.abs(y) < 1.65) {
        x += x >= 0 ? 3.05 : -3.05;
      }
      const z = -5.6 + Math.random() * 6.5;
      sparkleBase[i3] = x;
      sparkleBase[i3 + 1] = y;
      sparkleBase[i3 + 2] = z;
      sparkleSizes[i] = 15 + Math.random() * 22;
      sparklePhases[i] = Math.random() * Math.PI * 2;
      const ci = i % 3;
      this.sparkleColorIdx[i] = ci;
      const c = initialPalette.sparkleColors[ci];
      this.sparkleColors[i3] = c.r;
      this.sparkleColors[i3 + 1] = c.g;
      this.sparkleColors[i3 + 2] = c.b;
    }

    this.sparkleGeo.setAttribute('position', new THREE.BufferAttribute(sparkleBase, 3));
    this.sparkleGeo.setAttribute('color', new THREE.BufferAttribute(this.sparkleColors, 3));
    this.sparkleGeo.setAttribute('aSize', new THREE.BufferAttribute(sparkleSizes, 1));
    this.sparkleGeo.setAttribute('aPhase', new THREE.BufferAttribute(sparklePhases, 1));

    this.sparkleMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uMap: { value: this.sparkleTex },
        uOpacity: { value: initialPalette.sparkleOpacity },
      },
      vertexShader: /* glsl */ `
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
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uOpacity;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          float a = tex.a * vAlpha * uOpacity;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vColor, a);
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      vertexColors: true,
    });
    const sparkles = new THREE.Points(this.sparkleGeo, this.sparkleMat);
    sparkles.renderOrder = 6;
    this.group.add(sparkles);

    // Interactive drifting vapor wisps pool
    this.wispGeo.setAttribute('position', new THREE.BufferAttribute(this.wispPos, 3));
    this.wispGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.wispAlpha, 1));
    this.wispGeo.setAttribute('aSize', new THREE.BufferAttribute(this.wispSize, 1));
    this.wispGeo.setAttribute('aRot', new THREE.BufferAttribute(this.wispRot, 1));
    this.wispMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.wispTex },
        uColor: { value: initialPalette.wispColor.clone() },
        uPixelRatio: { value: pixelRatio },
      },
      vertexShader: /* glsl */ `
        attribute float aAlpha;
        attribute float aSize;
        attribute float aRot;
        varying float vAlpha;
        varying float vRot;
        uniform float uPixelRatio;
        void main() {
          vAlpha = aAlpha;
          vRot = aRot;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (10.5 / max(1.0, -mvPosition.z));
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uColor;
        varying float vAlpha;
        varying float vRot;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float cs = cos(vRot);
          float sn = sin(vRot);
          vec2 uv = vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs) + 0.5;
          vec4 tex = texture2D(uMap, uv);
          float a = tex.a * vAlpha;
          if (a < 0.008) discard;
          gl_FragColor = vec4(uColor, a);
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const wisps = new THREE.Points(this.wispGeo, this.wispMat);
    wisps.frustumCulled = false;
    wisps.renderOrder = 6;
    this.group.add(wisps);

    // Interactive click sparkle burst pool
    this.burstGeo.setAttribute('position', new THREE.BufferAttribute(this.burstPos, 3));
    this.burstGeo.setAttribute('color', new THREE.BufferAttribute(this.burstColors, 3));
    this.burstGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.burstAlpha, 1));
    this.burstGeo.setAttribute('aSize', new THREE.BufferAttribute(this.burstSize, 1));
    this.burstMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.sparkleTex },
        uPixelRatio: { value: pixelRatio },
      },
      vertexShader: /* glsl */ `
        attribute float aAlpha;
        attribute float aSize;
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uPixelRatio;
        void main() {
          vColor = color;
          vAlpha = aAlpha;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (10.5 / max(1.0, -mvPosition.z));
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          float a = tex.a * vAlpha;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vColor, a);
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      vertexColors: true,
    });
    const bursts = new THREE.Points(this.burstGeo, this.burstMat);
    bursts.frustumCulled = false;
    bursts.renderOrder = 7;
    this.group.add(bursts);
  }

  setPixelRatio(pixelRatio: number): void {
    this.sparkleMat.uniforms.uPixelRatio.value = pixelRatio;
    this.wispMat.uniforms.uPixelRatio.value = pixelRatio;
    this.burstMat.uniforms.uPixelRatio.value = pixelRatio;
  }

  spawnCloudPuff(origin: THREE.Vector3, mode: ThemeMode, isDirectCloudHit: boolean): void {
    const wispCount = isDirectCloudHit ? 10 : 4;
    for (let i = 0; i < wispCount; i++) {
      if (this.wispParticles.length >= MAX_WISPS) this.wispParticles.shift();
      const angle = (Math.PI * 2 * i) / wispCount + (Math.random() - 0.5) * 0.55;
      const speed = (isDirectCloudHit ? 0.55 : 0.35) + Math.random() * 0.72;
      this.wispParticles.push({
        x: origin.x + (Math.random() - 0.5) * 0.32,
        y: origin.y + (Math.random() - 0.5) * 0.24,
        z: origin.z + 0.25 + (Math.random() - 0.5) * 0.35,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.72 + 0.28,
        vz: (Math.random() - 0.5) * 0.2,
        age: 0,
        life: 1.4 + Math.random() * 1.0,
        baseSize: (isDirectCloudHit ? 64 : 46) + Math.random() * 44,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.65,
      });
    }

    const palette = PALETTES[mode].sparkleColors;
    const sparkleCount = isDirectCloudHit ? 14 : 10;
    for (let i = 0; i < sparkleCount; i++) {
      if (this.burstParticles.length >= MAX_BURST) this.burstParticles.shift();
      const angle = (Math.PI * 2 * i) / sparkleCount + (Math.random() - 0.5) * 0.4;
      const speed = 0.68 + Math.random() * 1.2;
      this.burstParticles.push({
        x: origin.x + (Math.random() - 0.5) * 0.12,
        y: origin.y + (Math.random() - 0.5) * 0.12,
        z: origin.z + 0.38 + (Math.random() - 0.5) * 0.3,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed + 0.35,
        vz: (Math.random() - 0.5) * 0.35,
        age: 0,
        life: 0.95 + Math.random() * 0.6,
        size: 18 + Math.random() * 18,
        color: palette[i % palette.length].clone(),
      });
    }
  }

  syncPalette(palette: DreamPalette): void {
    this.moteMat.opacity = palette.moteOpacity;
    this.sparkleMat.uniforms.uOpacity.value = palette.sparkleOpacity;
    this.wispMat.uniforms.uColor.value.copy(palette.wispColor);

    this.charmMats.forEach((mat, idx) => {
      mat.color.copy(palette.charmColors[idx]);
      mat.emissive.copy(palette.charmEmissive);
      mat.emissiveIntensity = palette.charmEmissiveIntensity;
    });

    const mAttr = this.moteGeo.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < MOTE_COUNT; i++) {
      const c = palette.moteColors[this.moteColorIdx[i]];
      mAttr.setXYZ(i, c.r, c.g, c.b);
    }
    mAttr.needsUpdate = true;

    const sAttr = this.sparkleGeo.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const c = palette.sparkleColors[this.sparkleColorIdx[i]];
      sAttr.setXYZ(i, c.r, c.g, c.b);
    }
    sAttr.needsUpdate = true;
  }

  update(timeSec: number, dt: number, pointerX: number, pointerY: number, palette: DreamPalette): void {
    this.syncPalette(palette);
    const safeDt = Math.min(dt, 0.05);

    // Floating star charms with subtle cursor proximity tilt
    for (const ch of this.charms) {
      ch.mesh.position.y = ch.baseY + Math.sin(timeSec * ch.speed + ch.phase) * 0.16;
      ch.mesh.rotation.x = Math.sin(timeSec * ch.spinX + ch.phase) * 0.24 - pointerY * 0.14;
      ch.mesh.rotation.y = Math.sin(timeSec * ch.spinY + ch.phase) * 0.38 + pointerX * 0.18;
      ch.mesh.rotation.z = Math.sin(timeSec * ch.speed * 0.65 + ch.phase) * 0.16;
    }

    // Ambient motes
    const mPosAttr = this.moteGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < MOTE_COUNT; i++) {
      const i3 = i * 3;
      const ph = this.motePhase[i];
      const sp = this.moteSpeed[i];
      this.motePos[i3] = this.moteBase[i3] + Math.sin(timeSec * sp * 0.6 + ph) * 0.28;
      this.motePos[i3 + 1] = this.moteBase[i3 + 1] + Math.cos(timeSec * sp + ph) * 0.32;
    }
    mPosAttr.needsUpdate = true;

    this.sparkleMat.uniforms.uTime.value = timeSec;

    // Update drifting vapor wisps
    const wPos = this.wispGeo.getAttribute('position') as THREE.BufferAttribute;
    const wAlp = this.wispGeo.getAttribute('aAlpha') as THREE.BufferAttribute;
    const wSz = this.wispGeo.getAttribute('aSize') as THREE.BufferAttribute;
    const wRot = this.wispGeo.getAttribute('aRot') as THREE.BufferAttribute;
    for (let i = this.wispParticles.length - 1; i >= 0; i--) {
      const wp = this.wispParticles[i];
      wp.age += safeDt;
      if (wp.age >= wp.life) {
        this.wispParticles.splice(i, 1);
        continue;
      }
      wp.x += wp.vx * safeDt;
      wp.y += wp.vy * safeDt;
      wp.z += wp.vz * safeDt;
      wp.vx *= 1 - safeDt * 1.15;
      wp.vy *= 1 - safeDt * 0.85;
      wp.vy += safeDt * 0.08;
      wp.rot += wp.rotSpeed * safeDt;
    }
    for (let i = 0; i < MAX_WISPS; i++) {
      if (i < this.wispParticles.length) {
        const wp = this.wispParticles[i];
        const t = wp.age / wp.life;
        const fadeIn = Math.min(1, t / 0.16);
        const fadeOut = (1 - t) * (1 - t);
        wPos.setXYZ(i, wp.x, wp.y, wp.z);
        wAlp.setX(i, fadeIn * fadeOut * 0.62);
        wSz.setX(i, wp.baseSize * (0.72 + t * 0.95));
        wRot.setX(i, wp.rot);
      } else {
        wAlp.setX(i, 0);
      }
    }
    wPos.needsUpdate = true;
    wAlp.needsUpdate = true;
    wSz.needsUpdate = true;
    wRot.needsUpdate = true;

    // Update interactive sparkle bursts
    const bPos = this.burstGeo.getAttribute('position') as THREE.BufferAttribute;
    const bCol = this.burstGeo.getAttribute('color') as THREE.BufferAttribute;
    const bAlp = this.burstGeo.getAttribute('aAlpha') as THREE.BufferAttribute;
    const bSz = this.burstGeo.getAttribute('aSize') as THREE.BufferAttribute;
    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const bp = this.burstParticles[i];
      bp.age += safeDt;
      if (bp.age >= bp.life) {
        this.burstParticles.splice(i, 1);
        continue;
      }
      bp.x += bp.vx * safeDt;
      bp.y += bp.vy * safeDt;
      bp.z += bp.vz * safeDt;
      bp.vx *= 1 - safeDt * 1.7;
      bp.vy *= 1 - safeDt * 1.35;
      bp.vy -= safeDt * 0.22;
    }
    for (let i = 0; i < MAX_BURST; i++) {
      if (i < this.burstParticles.length) {
        const bp = this.burstParticles[i];
        const t = bp.age / bp.life;
        bPos.setXYZ(i, bp.x, bp.y, bp.z);
        bCol.setXYZ(i, bp.color.r, bp.color.g, bp.color.b);
        bAlp.setX(i, (1 - t) * (1 - t) * 0.92);
        bSz.setX(i, bp.size * (0.65 + 0.55 * (1 - t)));
      } else {
        bAlp.setX(i, 0);
      }
    }
    bPos.needsUpdate = true;
    bCol.needsUpdate = true;
    bAlp.needsUpdate = true;
    bSz.needsUpdate = true;
  }

  renderStatic(palette: DreamPalette): void {
    this.syncPalette(palette);
    this.sparkleMat.uniforms.uTime.value = 0.6;
  }

  dispose(): void {
    this.starGeo.dispose();
    this.moteGeo.dispose();
    this.sparkleGeo.dispose();
    this.wispGeo.dispose();
    this.burstGeo.dispose();
    this.charmMats.forEach((m) => m.dispose());
    this.moteMat.dispose();
    this.sparkleMat.dispose();
    this.wispMat.dispose();
    this.burstMat.dispose();
    this.softCircleTex.dispose();
    this.sparkleTex.dispose();
    this.wispTex.dispose();
  }
}
