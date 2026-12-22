import * as THREE from 'three';
import type { DreamPalette } from './palettes';

const CLOUD_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CLOUD_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uAspect;
  uniform float uOpacity;
  uniform float uDepthFade;
  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uShadowColor;
  uniform vec3 uRimColor;
  uniform vec3 uGlowColor;
  uniform vec4 uLobes[6];
  uniform vec2 uBrushUV;
  uniform vec2 uBrushVel;
  uniform float uBrushEnergy;
  uniform vec4 uRipples[3];

  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.53);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  const mat2 ROT = mat2(0.80, -0.60, 0.60, 0.80);

  float fbm3(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    for (int i = 0; i < 3; i++) {
      v += a * noise2(p);
      p = ROT * p * 2.03 + vec2(17.1, 31.7);
      a *= 0.48;
    }
    return v;
  }

  float fbm5(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * noise2(p);
      p = ROT * p * 2.04 + vec2(11.3, 23.9);
      a *= 0.5;
    }
    return v;
  }

  float evalMacroLobes(vec2 q) {
    float sum = 0.0;
    float peak = 0.0;
    for (int i = 0; i < 6; i++) {
      vec4 lobe = uLobes[i];
      vec2 rel = (q - lobe.xy) / max(lobe.zw, vec2(0.001));
      float d2 = dot(rel, rel);
      float w = exp(-d2 * 1.45);
      sum += w * 0.65;
      peak = max(peak, w);
    }
    // Smooth organic union avoids stacked-sphere seams or croissant arches
    float combined = mix(peak, min(1.0, sum), 0.42);
    // Gentle condensation-level flattening near the base
    float baseClip = smoothstep(-0.35, -0.05, q.y);
    return combined * (0.28 + 0.72 * baseClip);
  }

  float evalCloudDensity(vec2 q, float t, float detailHigh) {
    vec2 drift = vec2(t * 0.032, -t * 0.012) + vec2(uSeed * 3.17, uSeed * 1.91);
    float warpA = fbm3(q * 1.65 + drift) - 0.5;
    float warpB = fbm3(q * 1.65 + drift + vec2(4.7, -3.1)) - 0.5;
    vec2 warped = q + vec2(warpA, warpB) * 0.14;

    float macro = evalMacroLobes(warped);
    if (macro < 0.015) return 0.0;

    float n = detailHigh > 0.5
      ? fbm5(warped * 3.35 - drift * 0.65 + vec2(uSeed * 5.2, -uSeed * 2.4))
      : fbm3(warped * 3.15 - drift * 0.65 + vec2(uSeed * 5.2, -uSeed * 2.4));

    // Carve billowing cauliflower tufts and feathery tendrils from the macro envelope
    float tuft = smoothstep(0.18, 0.78, n);
    float density = macro * (0.42 + 0.92 * tuft) - (1.0 - macro) * 0.34;
    // Soft wispy halo around outer silhouette
    density += macro * (n - 0.42) * 0.32;
    return clamp(density, 0.0, 1.0);
  }

  void main() {
    vec2 aspectScale = vec2(uAspect, 1.0);
    vec2 p = (vUv - 0.5) * aspectScale;
    vec2 sampleP = p;

    // Hover brush: soft wind wake that parts, swirls, and shimmers the mist
    float brushParting = 0.0;
    float brushRimGlow = 0.0;
    if (uBrushEnergy > 0.002) {
      vec2 brushP = (uBrushUV - 0.5) * aspectScale;
      vec2 bDelta = p - brushP;
      float bDist = length(bDelta);
      float bMask = exp(-bDist * bDist * 8.5) * uBrushEnergy;
      vec2 radialDir = bDelta / max(bDist, 0.035);
      vec2 curlDir = vec2(-radialDir.y, radialDir.x);

      // Subtract displacement so vapor visibly parts outward and curls in the wake
      vec2 push = radialDir * 0.095 * bMask;
      vec2 wake = uBrushVel * aspectScale * 0.28 * bMask;
      vec2 swirl = curlDir * (0.045 * sin(bDist * 14.0 - uTime * 2.4)) * bMask;
      sampleP -= (push + wake + swirl);

      brushParting = exp(-bDist * bDist * 17.0) * uBrushEnergy * 0.26;
      float ringDist = bDist - 0.20;
      brushRimGlow = exp(-ringDist * ringDist * 46.0) * uBrushEnergy;
    }

    // Click puff & internal glow ripples
    float innerGlow = 0.0;
    float rippleRim = 0.0;
    for (int i = 0; i < 3; i++) {
      vec4 rip = uRipples[i];
      float age = rip.z;
      float strength = rip.w;
      if (age >= 0.0 && age < 2.4 && strength > 0.001) {
        vec2 ripP = (rip.xy - 0.5) * aspectScale;
        vec2 rDelta = p - ripP;
        float rDist = length(rDelta);
        vec2 rDir = rDelta / max(rDist, 0.03);

        float env = smoothstep(0.0, 0.08, age) * exp(-age * 1.18) * strength;
        float ringR = age * 0.34;
        float waveDiff = (rDist - ringR) / (0.11 + age * 0.035);
        float ringMask = exp(-waveDiff * waveDiff) * env;

        // Pull sampling inward slightly so the cloud billows outward along the ring
        float swirlWisp = sin(rDist * 18.0 - age * 6.5) * 0.018;
        sampleP -= rDir * (ringMask * 0.085 + swirlWisp * env);

        innerGlow += exp(-rDist * rDist * 4.2) * smoothstep(0.0, 0.10, age) * exp(-age * 1.4) * strength;
        rippleRim += ringMask * 0.72;
      }
    }

    // Generous border safety mask guarantees quad edges are always invisible
    float edgeX = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
    float edgeY = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
    float borderMask = edgeX * edgeY;

    float d = evalCloudDensity(sampleP, uTime, 1.0) - brushParting;
    d = max(0.0, d) * borderMask;

    float alpha = smoothstep(0.035, 0.68, d) * uOpacity * uDepthFade;
    if (alpha < 0.004) discard;

    // 2-tap directional self-shadowing from upper-left sunlight / moonlight
    vec2 lightDir = normalize(vec2(-0.56, 0.82));
    float dLight = evalCloudDensity(sampleP + lightDir * 0.095, uTime, 0.0) * borderMask;
    float dDeep = evalCloudDensity(sampleP + lightDir * 0.21, uTime, 0.0) * borderMask;

    float slopeLight = (d - dLight) * 2.0 + (d - dDeep) * 0.65;
    float heightBias = smoothstep(-0.32, 0.28, sampleP.y);
    float litFactor = clamp(0.42 + slopeLight + heightBias * 0.42, 0.0, 1.0);

    vec3 baseCol = mix(uShadowColor, uMidColor, smoothstep(0.08, 0.54, litFactor));
    baseCol = mix(baseCol, uTopColor, smoothstep(0.48, 0.94, litFactor));

    // Luminous backlit silver-lining rim focused on sunlit/moonlit upper wisps (no hard bottom ribbon)
    float upperEdge = smoothstep(-0.22, 0.24, sampleP.y) * smoothstep(0.26, 0.86, litFactor);
    float silver = pow(1.0 - smoothstep(0.06, 0.72, d), 2.15)
      * smoothstep(0.04, 0.30, d)
      * upperEdge;
    vec3 color = mix(baseCol, uRimColor, clamp(silver * 0.85, 0.0, 0.82));

    // Interactive inner luminescence (strongest through thinner cloud wisps)
    float translucency = 0.48 + 0.82 * (1.0 - d * 0.45);
    float totalGlow = (innerGlow + rippleRim * 0.68) * translucency + brushRimGlow * 0.36;
    color += uGlowColor * totalGlow * 0.68;

    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`;

const MIST_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const MIST_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uParallaxX;
  uniform vec3 uTopColor;
  uniform vec3 uBottomColor;

  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.53);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  const mat2 ROT = mat2(0.80, -0.60, 0.60, 0.80);

  float fbm4(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise2(p);
      p = ROT * p * 2.05 + vec2(9.2, 19.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = vec2(vUv.x * 4.8 + uTime * 0.022 + uParallaxX * 0.12, vUv.y * 2.2);
    float n1 = fbm4(p);
    float n2 = fbm4(p * 1.65 - vec2(uTime * 0.015, 0.0) + vec2(3.1, 7.4));
    float mist = mix(n1, n2, 0.45);

    // Undulating misty horizon crest dissolving smoothly to zero at top & edges
    float crest = 0.42 + (mist - 0.5) * 0.48;
    float topFade = 1.0 - smoothstep(crest - 0.18, min(0.86, crest + 0.34), vUv.y);
    float bottomFade = smoothstep(0.0, 0.16, vUv.y);
    float sideFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);

    float alpha = topFade * bottomFade * sideFade * (0.48 + 0.52 * smoothstep(0.2, 0.85, mist)) * uOpacity;
    if (alpha < 0.004) discard;

    float heightT = smoothstep(0.08, 0.72, vUv.y + (n2 - 0.5) * 0.16);
    vec3 color = mix(uBottomColor, uTopColor, heightT);

    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`;

interface CloudRipple {
  uvX: number;
  uvY: number;
  age: number;
  strength: number;
}

interface CloudBankSpec {
  id: string;
  baseX: number;
  baseY: number;
  baseZ: number;
  width: number;
  height: number;
  renderOrder: number;
  depthFade: number;
  seed: number;
  speed: number;
  phase: number;
  ampX: number;
  ampY: number;
  lobes: [
    [number, number, number, number],
    [number, number, number, number],
    [number, number, number, number],
    [number, number, number, number],
    [number, number, number, number],
    [number, number, number, number],
  ];
}

interface CloudBankState {
  spec: CloudBankSpec;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  material: THREE.ShaderMaterial;
  plane: THREE.Plane;
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  currentScale: number;
  offsetX: number;
  offsetY: number;
  velX: number;
  velY: number;
  scaleOffset: number;
  scaleVel: number;
  brushUV: THREE.Vector2;
  targetBrushUV: THREE.Vector2;
  brushVel: THREE.Vector2;
  brushEnergy: number;
  targetBrushEnergy: number;
  ripples: [CloudRipple, CloudRipple, CloudRipple];
  nextRippleIdx: number;
}

// Asymmetric organic cumulus banks (broad flattened base + off-center rising billows + feathery tails)
const CLOUD_BANKS: CloudBankSpec[] = [
  // 1. Left Hero Foreground Bank — cradles the Left Sanctuary base
  {
    id: 'left-hero',
    baseX: -5.35,
    baseY: -1.05,
    baseZ: -2.85,
    width: 8.4,
    height: 4.5,
    renderOrder: 5,
    depthFade: 1.0,
    seed: 1.3,
    speed: 0.21,
    phase: 0.4,
    ampX: 0.22,
    ampY: 0.11,
    lobes: [
      [-0.36, -0.1, 0.28, 0.16],
      [-0.08, 0.08, 0.29, 0.24],
      [0.2, -0.02, 0.25, 0.19],
      [0.44, -0.12, 0.22, 0.12],
      [-0.18, -0.13, 0.36, 0.13],
      [0.06, -0.12, 0.34, 0.13],
    ],
  },
  // 2. Right Hero Foreground Bank — cradles the Right Observatory & floating stairs
  {
    id: 'right-hero',
    baseX: 5.25,
    baseY: -1.15,
    baseZ: -2.55,
    width: 8.8,
    height: 4.6,
    renderOrder: 5,
    depthFade: 1.0,
    seed: 4.7,
    speed: 0.19,
    phase: 2.1,
    ampX: 0.24,
    ampY: 0.12,
    lobes: [
      [-0.45, -0.13, 0.24, 0.12],
      [-0.18, -0.01, 0.27, 0.19],
      [0.14, 0.09, 0.31, 0.25],
      [0.4, -0.08, 0.25, 0.16],
      [-0.06, -0.14, 0.36, 0.13],
      [0.22, -0.13, 0.33, 0.13],
    ],
  },
  // 3. Left Upper Airy Wisp Cloud (drifting above & behind Left Sanctuary cornice)
  {
    id: 'left-upper',
    baseX: -6.15,
    baseY: 3.15,
    baseZ: -5.0,
    width: 7.4,
    height: 3.8,
    renderOrder: 3,
    depthFade: 0.78,
    seed: 8.2,
    speed: 0.24,
    phase: 1.3,
    ampX: 0.28,
    ampY: 0.13,
    lobes: [
      [-0.38, -0.07, 0.25, 0.14],
      [-0.12, 0.05, 0.28, 0.2],
      [0.16, 0.01, 0.24, 0.15],
      [0.4, -0.08, 0.2, 0.1],
      [-0.02, -0.1, 0.34, 0.11],
      [0.24, -0.09, 0.26, 0.11],
    ],
  },
  // 4. Right Mid-Upper Cloud (framing behind & above Right Observatory)
  {
    id: 'right-upper',
    baseX: 6.45,
    baseY: 2.85,
    baseZ: -5.25,
    width: 7.6,
    height: 3.9,
    renderOrder: 3,
    depthFade: 0.78,
    seed: 12.6,
    speed: 0.22,
    phase: 3.7,
    ampX: 0.26,
    ampY: 0.12,
    lobes: [
      [-0.4, -0.09, 0.22, 0.12],
      [-0.14, 0.04, 0.26, 0.18],
      [0.15, 0.08, 0.28, 0.21],
      [0.39, -0.07, 0.23, 0.14],
      [0.0, -0.11, 0.35, 0.12],
      [0.22, -0.11, 0.3, 0.12],
    ],
  },
  // 5. Upper-Left High Distant Cloud
  {
    id: 'left-distant',
    baseX: -5.95,
    baseY: 2.85,
    baseZ: -5.55,
    width: 8.2,
    height: 4.3,
    renderOrder: 3,
    depthFade: 0.74,
    seed: 16.4,
    speed: 0.14,
    phase: 4.5,
    ampX: 0.34,
    ampY: 0.1,
    lobes: [
      [-0.42, -0.08, 0.25, 0.14],
      [-0.1, 0.07, 0.32, 0.22],
      [0.22, -0.01, 0.27, 0.17],
      [0.45, -0.1, 0.21, 0.11],
      [-0.16, -0.12, 0.36, 0.12],
      [0.14, -0.11, 0.34, 0.12],
    ],
  },
  // 6. Upper-Right High Distant Cloud
  {
    id: 'right-distant',
    baseX: 5.85,
    baseY: 2.95,
    baseZ: -5.85,
    width: 8.4,
    height: 4.4,
    renderOrder: 3,
    depthFade: 0.72,
    seed: 21.9,
    speed: 0.15,
    phase: 0.9,
    ampX: 0.32,
    ampY: 0.11,
    lobes: [
      [-0.44, -0.1, 0.22, 0.12],
      [-0.18, 0.01, 0.28, 0.18],
      [0.12, 0.08, 0.31, 0.22],
      [0.4, -0.07, 0.24, 0.14],
      [-0.04, -0.12, 0.36, 0.12],
      [0.24, -0.11, 0.31, 0.12],
    ],
  },
  // 7. Lower-Left Horizon Cushion
  {
    id: 'lower-cushion',
    baseX: -3.1,
    baseY: -3.4,
    baseZ: -5.35,
    width: 8.8,
    height: 4.1,
    renderOrder: 3,
    depthFade: 0.78,
    seed: 27.1,
    speed: 0.16,
    phase: 2.9,
    ampX: 0.3,
    ampY: 0.09,
    lobes: [
      [-0.46, -0.1, 0.26, 0.13],
      [-0.16, 0.04, 0.34, 0.21],
      [0.18, 0.02, 0.32, 0.19],
      [0.46, -0.11, 0.25, 0.12],
      [-0.02, -0.12, 0.42, 0.12],
      [0.26, -0.12, 0.35, 0.12],
    ],
  },
];

export interface CloudClickResult {
  hitCloud: boolean;
  emitWorldPos: THREE.Vector3;
  glowBoost: number;
}

export class CloudSystem {
  readonly group = new THREE.Group();
  private readonly sharedQuad = new THREE.PlaneGeometry(1, 1);
  private readonly mistGeo = new THREE.PlaneGeometry(34, 9.5);
  private readonly mistMat: THREE.ShaderMaterial;
  private readonly mistMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly banks: CloudBankState[];
  private readonly hitPoint = new THREE.Vector3();
  private readonly tempRay = new THREE.Ray();

  constructor(initialPalette: DreamPalette) {
    // Low horizon dream mist sea
    this.mistMat = new THREE.ShaderMaterial({
      vertexShader: MIST_VERTEX_SHADER,
      fragmentShader: MIST_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: initialPalette.mistOpacity },
        uParallaxX: { value: 0 },
        uTopColor: { value: initialPalette.mistTop.clone() },
        uBottomColor: { value: initialPalette.mistBottom.clone() },
      },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      side: THREE.FrontSide,
    });
    this.mistMesh = new THREE.Mesh(this.mistGeo, this.mistMat);
    this.mistMesh.position.set(0, -2.55, -8.6);
    this.mistMesh.renderOrder = 1;
    this.group.add(this.mistMesh);

    this.banks = CLOUD_BANKS.map((spec) => {
      const aspect = spec.width / spec.height;
      const lobeUniform = spec.lobes.map((l) => new THREE.Vector4(l[0], l[1], l[2], l[3]));
      const rippleUniform = [
        new THREE.Vector4(0.5, 0.5, -1, 0),
        new THREE.Vector4(0.5, 0.5, -1, 0),
        new THREE.Vector4(0.5, 0.5, -1, 0),
      ];

      const material = new THREE.ShaderMaterial({
        vertexShader: CLOUD_VERTEX_SHADER,
        fragmentShader: CLOUD_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uSeed: { value: spec.seed },
          uAspect: { value: aspect },
          uOpacity: { value: initialPalette.cloudOpacity },
          uDepthFade: { value: spec.depthFade },
          uTopColor: { value: initialPalette.cloudTop.clone() },
          uMidColor: { value: initialPalette.cloudMid.clone() },
          uShadowColor: { value: initialPalette.cloudShadow.clone() },
          uRimColor: { value: initialPalette.cloudRim.clone() },
          uGlowColor: { value: initialPalette.cloudGlow.clone() },
          uLobes: { value: lobeUniform },
          uBrushUV: { value: new THREE.Vector2(0.5, 0.5) },
          uBrushVel: { value: new THREE.Vector2(0, 0) },
          uBrushEnergy: { value: 0 },
          uRipples: { value: rippleUniform },
        },
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        side: THREE.FrontSide,
      });

      const mesh = new THREE.Mesh(this.sharedQuad, material);
      mesh.position.set(spec.baseX, spec.baseY, spec.baseZ);
      mesh.scale.set(spec.width, spec.height, 1);
      mesh.renderOrder = spec.renderOrder;
      mesh.frustumCulled = false;
      this.group.add(mesh);

      return {
        spec,
        mesh,
        material,
        plane: new THREE.Plane(new THREE.Vector3(0, 0, 1), -spec.baseZ),
        anchorX: spec.baseX,
        anchorY: spec.baseY,
        anchorZ: spec.baseZ,
        currentScale: 1,
        offsetX: 0,
        offsetY: 0,
        velX: 0,
        velY: 0,
        scaleOffset: 0,
        scaleVel: 0,
        brushUV: new THREE.Vector2(0.5, 0.5),
        targetBrushUV: new THREE.Vector2(0.5, 0.5),
        brushVel: new THREE.Vector2(0, 0),
        brushEnergy: 0,
        targetBrushEnergy: 0,
        ripples: [
          { uvX: 0.5, uvY: 0.5, age: -1, strength: 0 },
          { uvX: 0.5, uvY: 0.5, age: -1, strength: 0 },
          { uvX: 0.5, uvY: 0.5, age: -1, strength: 0 },
        ],
        nextRippleIdx: 0,
      };
    });
  }

  applyResponsiveLayout(spreadX: number, shiftY: number, cloudScale: number): void {
    for (const bank of this.banks) {
      bank.anchorX = bank.spec.baseX * spreadX;
      const ySign = bank.spec.baseY >= 0 ? 1 : -1;
      bank.anchorY = bank.spec.baseY + ySign * shiftY;
      bank.anchorZ = bank.spec.baseZ;
      bank.currentScale = cloudScale;
      bank.plane.constant = -bank.anchorZ;
    }
    this.mistMesh.position.y = -2.55 - shiftY * 0.45;
  }

  syncPalette(palette: DreamPalette): void {
    this.mistMat.uniforms.uTopColor.value.copy(palette.mistTop);
    this.mistMat.uniforms.uBottomColor.value.copy(palette.mistBottom);
    this.mistMat.uniforms.uOpacity.value = palette.mistOpacity;

    for (const bank of this.banks) {
      const u = bank.material.uniforms;
      u.uTopColor.value.copy(palette.cloudTop);
      u.uMidColor.value.copy(palette.cloudMid);
      u.uShadowColor.value.copy(palette.cloudShadow);
      u.uRimColor.value.copy(palette.cloudRim);
      u.uGlowColor.value.copy(palette.cloudGlow);
      u.uOpacity.value = palette.cloudOpacity;
    }
  }

  clearHover(): void {
    for (const bank of this.banks) {
      bank.targetBrushEnergy = 0;
    }
  }

  updateHover(
    rayOrigin: THREE.Vector3,
    rayDir: THREE.Vector3,
    pointerVelX: number,
    pointerVelY: number,
    dt: number,
  ): void {
    this.tempRay.origin.copy(rayOrigin);
    this.tempRay.direction.copy(rayDir);

    const safeDt = Math.max(dt, 0.001);
    for (const bank of this.banks) {
      bank.plane.constant = -bank.mesh.position.z;
      const hit = this.tempRay.intersectPlane(bank.plane, this.hitPoint);
      if (!hit) {
        bank.targetBrushEnergy = 0;
        continue;
      }
      const w = bank.mesh.scale.x;
      const h = bank.mesh.scale.y;
      const u = (this.hitPoint.x - bank.mesh.position.x) / w + 0.5;
      const v = (this.hitPoint.y - bank.mesh.position.y) / h + 0.5;

      const margin = 0.14;
      if (u >= -margin && u <= 1 + margin && v >= -margin && v <= 1 + margin) {
        const clampedU = Math.min(1, Math.max(0, u));
        const clampedV = Math.min(1, Math.max(0, v));
        const dx = Math.max(0, Math.abs(u - 0.5) - 0.36);
        const dy = Math.max(0, Math.abs(v - 0.5) - 0.36);
        const falloff = Math.exp(-(dx * dx + dy * dy) * 38);

        bank.targetBrushUV.set(clampedU, clampedV);
        bank.targetBrushEnergy = Math.min(1, 0.95 * falloff);

        // Nudge cloud slightly along swift cursor sweeps
        const speed = Math.hypot(pointerVelX, pointerVelY);
        if (speed > 0.02) {
          const nudge = Math.min(0.45, speed * 0.085) * falloff;
          bank.velX += Math.max(-1.2, Math.min(1.2, pointerVelX * 0.25)) * nudge * safeDt * 18;
          bank.velY += Math.max(-1.2, Math.min(1.2, pointerVelY * 0.25)) * nudge * safeDt * 18;
        }
      } else {
        bank.targetBrushEnergy = 0;
      }
    }
  }

  triggerClickPuff(rayOrigin: THREE.Vector3, rayDir: THREE.Vector3): CloudClickResult {
    this.tempRay.origin.copy(rayOrigin);
    this.tempRay.direction.copy(rayDir);

    let hitCloud = false;
    let emitPos = new THREE.Vector3(0, 0, -1.2);
    let nearestBank: CloudBankState | null = null;
    let nearestDist = Infinity;
    let nearestUVX = 0.5;
    let nearestUVY = 0.5;
    let nearestWorld = new THREE.Vector3();

    // Default sky burst plane if no cloud is nearby
    const fallbackPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 1.8);
    if (this.tempRay.intersectPlane(fallbackPlane, this.hitPoint)) {
      emitPos.copy(this.hitPoint);
    }

    let frontHitZ = -Infinity;

    for (const bank of this.banks) {
      bank.plane.constant = -bank.mesh.position.z;
      if (!this.tempRay.intersectPlane(bank.plane, this.hitPoint)) continue;

      const w = bank.mesh.scale.x;
      const h = bank.mesh.scale.y;
      const u = (this.hitPoint.x - bank.mesh.position.x) / w + 0.5;
      const v = (this.hitPoint.y - bank.mesh.position.y) / h + 0.5;

      const normDist = Math.hypot((u - 0.5) * 1.15, v - 0.5);
      if (normDist < nearestDist) {
        nearestDist = normDist;
        nearestBank = bank;
        nearestUVX = Math.min(0.92, Math.max(0.08, u));
        nearestUVY = Math.min(0.92, Math.max(0.08, v));
        nearestWorld.copy(this.hitPoint);
      }

      if (u >= -0.05 && u <= 1.05 && v >= -0.05 && v <= 1.05) {
        const clampedU = Math.min(0.94, Math.max(0.06, u));
        const clampedV = Math.min(0.94, Math.max(0.06, v));
        this.pushRipple(bank, clampedU, clampedV, 1.0, this.hitPoint);
        hitCloud = true;
        if (bank.mesh.position.z > frontHitZ) {
          frontHitZ = bank.mesh.position.z;
          emitPos.copy(this.hitPoint);
        }
      }
    }

    // Gentle fallback puff when clicking open sky close to a cloud bank
    if (!hitCloud && nearestBank && nearestDist < 0.88) {
      this.pushRipple(nearestBank, nearestUVX, nearestUVY, 0.72, nearestWorld);
      emitPos.copy(nearestWorld);
      return { hitCloud: true, emitWorldPos: emitPos, glowBoost: 0.72 };
    }

    return { hitCloud, emitWorldPos: emitPos, glowBoost: hitCloud ? 1.0 : 0.0 };
  }

  private pushRipple(
    bank: CloudBankState,
    u: number,
    v: number,
    strength: number,
    worldHit: THREE.Vector3,
  ): void {
    const rip = bank.ripples[bank.nextRippleIdx];
    bank.nextRippleIdx = (bank.nextRippleIdx + 1) % 3;
    rip.uvX = u;
    rip.uvY = v;
    rip.age = 0;
    rip.strength = strength;

    // Buoyant elastic puff & gentle recoil away from click
    bank.scaleVel += 0.34 * strength;
    const dx = bank.mesh.position.x - worldHit.x;
    const dy = bank.mesh.position.y - worldHit.y;
    const len = Math.max(0.4, Math.hypot(dx, dy));
    bank.velX += (dx / len) * 0.22 * strength;
    bank.velY += (dy / len) * 0.14 * strength + 0.1 * strength;
  }

  update(timeSec: number, dt: number, parallaxX: number, palette: DreamPalette): void {
    this.syncPalette(palette);

    this.mistMat.uniforms.uTime.value = timeSec;
    this.mistMat.uniforms.uParallaxX.value = parallaxX;

    const safeDt = Math.min(dt, 0.05);
    const brushFollow = 1 - Math.exp(-safeDt * 11);
    const energyFollow = 1 - Math.exp(-safeDt * (6.5));
    const velDecay = Math.exp(-safeDt * 9);

    for (const bank of this.banks) {
      // Spring-damper drift & puff physics
      const stiffness = 8.0;
      const damping = 4.2;
      bank.velX += (-bank.offsetX * stiffness - bank.velX * damping) * safeDt;
      bank.velY += (-bank.offsetY * stiffness - bank.velY * damping) * safeDt;
      bank.offsetX += bank.velX * safeDt;
      bank.offsetY += bank.velY * safeDt;

      const scaleStiffness = 18.0;
      const scaleDamping = 5.4;
      bank.scaleVel += (-bank.scaleOffset * scaleStiffness - bank.scaleVel * scaleDamping) * safeDt;
      bank.scaleOffset += bank.scaleVel * safeDt;
      const clampedScaleOff = Math.max(-0.06, Math.min(0.14, bank.scaleOffset));

      const s = bank.spec;
      const floatX = Math.sin(timeSec * s.speed + s.phase) * s.ampX;
      const floatY = Math.cos(timeSec * s.speed * 0.78 + s.phase) * s.ampY;

      bank.mesh.position.set(
        bank.anchorX + floatX + bank.offsetX,
        bank.anchorY + floatY + bank.offsetY,
        bank.anchorZ,
      );
      const totalScale = bank.currentScale * (1 + clampedScaleOff);
      bank.mesh.scale.set(s.width * totalScale, s.height * totalScale, 1);

      // Brush smoothing & velocity estimation
      const prevX = bank.brushUV.x;
      const prevY = bank.brushUV.y;
      bank.brushUV.lerp(bank.targetBrushUV, brushFollow);
      if (safeDt > 0.001) {
        const instVx = (bank.brushUV.x - prevX) / safeDt;
        const instVy = (bank.brushUV.y - prevY) / safeDt;
        const clampedVx = Math.max(-2.5, Math.min(2.5, instVx));
        const clampedVy = Math.max(-2.5, Math.min(2.5, instVy));
        bank.brushVel.x = bank.brushVel.x * velDecay + clampedVx * (1 - velDecay);
        bank.brushVel.y = bank.brushVel.y * velDecay + clampedVy * (1 - velDecay);
      }
      bank.brushEnergy += (bank.targetBrushEnergy - bank.brushEnergy) * energyFollow;

      // Advance click ripple ring buffer
      const u = bank.material.uniforms;
      u.uTime.value = timeSec;
      u.uBrushUV.value.copy(bank.brushUV);
      u.uBrushVel.value.copy(bank.brushVel);
      u.uBrushEnergy.value = bank.brushEnergy;

      const ripArr = u.uRipples.value as THREE.Vector4[];
      for (let i = 0; i < 3; i++) {
        const rip = bank.ripples[i];
        if (rip.age >= 0) {
          rip.age += safeDt;
          if (rip.age >= 2.4) {
            rip.age = -1;
            rip.strength = 0;
          }
        }
        ripArr[i].set(rip.uvX, rip.uvY, rip.age, rip.strength);
      }
    }
  }

  renderStatic(palette: DreamPalette): void {
    this.syncPalette(palette);
    this.mistMat.uniforms.uTime.value = 1.2;
    this.mistMat.uniforms.uParallaxX.value = 0;
    for (const bank of this.banks) {
      const s = bank.spec;
      bank.mesh.position.set(bank.anchorX, bank.anchorY, bank.anchorZ);
      bank.mesh.scale.set(s.width * bank.currentScale, s.height * bank.currentScale, 1);
      bank.material.uniforms.uTime.value = 1.2;
      bank.material.uniforms.uBrushEnergy.value = 0;
    }
  }

  dispose(): void {
    this.sharedQuad.dispose();
    this.mistGeo.dispose();
    this.mistMat.dispose();
    for (const bank of this.banks) {
      bank.material.dispose();
    }
  }
}
