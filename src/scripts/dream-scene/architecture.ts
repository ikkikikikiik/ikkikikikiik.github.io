import * as THREE from 'three';
import type { DreamPalette } from './palettes';

const ARCH_VERTEX_SHADER = /* glsl */ `
  uniform float uGroupY;
  uniform float uGroupScale;

  varying vec3 vWorldNormal;
  varying vec3 vViewDir;
  varying float vLocalY;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    vLocalY = (worldPos.y - uGroupY) / max(uGroupScale, 0.001);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const ARCH_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uLitColor;
  uniform vec3 uShadowColor;
  uniform vec3 uRimColor;
  uniform vec3 uHazeColor;
  uniform vec3 uGlowColor;
  uniform float uOpacity;
  uniform float uHazeAmount;
  uniform float uGlowPulse;
  uniform float uDissolveMinY;
  uniform float uDissolveMaxY;
  uniform vec3 uLightDir;

  varying vec3 vWorldNormal;
  varying vec3 vViewDir;
  varying float vLocalY;

  void main() {
    // Melt bases gently into the surrounding cloud mist
    float dissolve = smoothstep(uDissolveMinY, uDissolveMaxY, vLocalY);
    float alpha = uOpacity * dissolve;
    if (alpha < 0.01) discard;

    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(vViewDir);
    vec3 L = normalize(uLightDir);

    // Soft wrap-diffuse + gentle upward sky fill for alabaster dreamstone
    float wrap = clamp((dot(N, L) + 0.45) / 1.45, 0.0, 1.0);
    float skyFill = 0.5 + 0.5 * N.y;
    float lightAmt = clamp(wrap * 0.72 + skyFill * 0.38, 0.0, 1.0);

    vec3 baseCol = mix(uShadowColor, uLitColor, lightAmt);

    // Delicate Fresnel catchlight rim
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.6);
    baseCol = mix(baseCol, uRimColor, fresnel * 0.45);

    // Atmospheric perspective haze
    baseCol = mix(baseCol, uHazeColor, uHazeAmount);

    // Sympathetic soft glow spill on nearby cloud clicks
    baseCol += uGlowColor * uGlowPulse * (0.25 + 0.75 * fresnel) * 0.65;

    gl_FragColor = vec4(baseCol, alpha);
    #include <colorspace_fragment>
  }
`;

const PORTAL_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PORTAL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  uniform vec3 uCoreColor;
  uniform vec3 uEdgeColor;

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

  void main() {
    vec2 centered = (vUv - vec2(0.5, 0.48)) * vec2(1.0, 0.92);
    float dist = length(centered);
    float softEdge = 1.0 - smoothstep(0.18, 0.52, dist);
    float bottomFade = smoothstep(0.02, 0.24, vUv.y);

    float shimmerA = noise2(vec2(vUv.x * 5.0, vUv.y * 4.0 - uTime * 0.28));
    float shimmerB = noise2(vec2(vUv.x * 9.0 + 3.4, vUv.y * 6.0 - uTime * 0.42));
    float shimmer = mix(shimmerA, shimmerB, 0.45);

    float coreMix = smoothstep(0.0, 0.72, 1.0 - dist * 1.9 + (shimmer - 0.5) * 0.28);
    vec3 color = mix(uEdgeColor, uCoreColor, coreMix);
    color += uCoreColor * uPulse * 0.35;

    float alpha = softEdge * bottomFade * (0.28 + 0.24 * shimmer + uPulse * 0.28);
    if (alpha < 0.005) discard;

    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`;

function createArchMaterial(
  palette: DreamPalette,
  hazeAmount: number,
  dissolveMinY: number,
  dissolveMaxY: number,
  opacityScale = 1.0,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: ARCH_VERTEX_SHADER,
    fragmentShader: ARCH_FRAGMENT_SHADER,
    uniforms: {
      uGroupY: { value: 0 },
      uGroupScale: { value: 1 },
      uLitColor: { value: palette.archLit.clone() },
      uShadowColor: { value: palette.archShadow.clone() },
      uRimColor: { value: palette.archRim.clone() },
      uHazeColor: { value: palette.archHaze.clone() },
      uGlowColor: { value: palette.cloudGlow.clone() },
      uOpacity: { value: palette.archOpacity * opacityScale },
      uHazeAmount: { value: hazeAmount },
      uGlowPulse: { value: 0 },
      uDissolveMinY: { value: dissolveMinY },
      uDissolveMaxY: { value: dissolveMaxY },
      uLightDir: { value: new THREE.Vector3(-0.48, 0.78, 0.42).normalize() },
    },
    transparent: true,
    depthWrite: true,
    toneMapped: false,
  });
}

function createRoundedArchGeometry(
  outerWidth: number,
  totalHeight: number,
  innerWidth: number,
  springY: number,
  depth: number,
): THREE.ExtrudeGeometry {
  const hw = outerWidth / 2;
  const ihw = innerWidth / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(-hw, totalHeight);
  shape.lineTo(hw, totalHeight);
  shape.lineTo(hw, 0);
  shape.lineTo(ihw, 0);
  shape.lineTo(ihw, springY);
  shape.absarc(0, springY, ihw, 0, Math.PI, false);
  shape.lineTo(-ihw, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 3,
    curveSegments: 28,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

function createPortalArchShape(innerWidth: number, springY: number): THREE.ShapeGeometry {
  const ihw = innerWidth / 2;
  const maxY = springY + ihw;
  const shape = new THREE.Shape();
  shape.moveTo(-ihw, 0);
  shape.lineTo(ihw, 0);
  shape.lineTo(ihw, springY);
  shape.absarc(0, springY, ihw, 0, Math.PI, false);
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape, 28);
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const uvAttr = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    uvAttr.setXY(i, (x + ihw) / innerWidth, y / maxY);
  }
  uvAttr.needsUpdate = true;
  return geo;
}

interface FloatingStair {
  mesh: THREE.Mesh;
  baseY: number;
  phase: number;
  waveOffset: number;
}

interface Landmark {
  group: THREE.Group;
  archMat: THREE.ShaderMaterial;
  stairMat?: THREE.ShaderMaterial;
  opacityScale: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  baseRotY: number;
  baseScale: number;
  anchorX: number;
  anchorY: number;
  anchorScale: number;
  glowPulse: number;
  floatPhase: number;
  stairs: FloatingStair[];
}

export class ArchitectureSystem {
  readonly group = new THREE.Group();
  private readonly landmarks: Landmark[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly portalMat: THREE.ShaderMaterial;
  private readonly ringMat: THREE.MeshStandardMaterial;
  private readonly orbMat: THREE.MeshStandardMaterial;
  private readonly outerRing: THREE.Mesh;
  private readonly innerRing: THREE.Mesh;
  private readonly moonOrb: THREE.Mesh;
  private readonly haloGroup = new THREE.Group();
  private portalPulse = 0;
  private stairWaveTimer = 99;
  private hoverBoost = 0;

  constructor(initialPalette: DreamPalette) {
    // 1. Left Cloud Sanctuary — slender arched doorway + portal veil + 7 floating stairs
    const leftGroup = new THREE.Group();
    const leftArchMat = createArchMaterial(initialPalette, 0.28, -0.05, 0.92, 1.0);
    const leftStairMat = createArchMaterial(initialPalette, 0.24, -1.65, -0.45, 0.92);
    this.materials.push(leftArchMat, leftStairMat);

    const archGeo = createRoundedArchGeometry(1.72, 2.58, 0.98, 1.56, 0.26);
    this.geometries.push(archGeo);
    const archMesh = new THREE.Mesh(archGeo, leftArchMat);
    archMesh.renderOrder = 4;
    leftGroup.add(archMesh);

    // Delicate cornice lintel
    const lintelGeo = new THREE.BoxGeometry(1.98, 0.1, 0.36);
    this.geometries.push(lintelGeo);
    const lintel = new THREE.Mesh(lintelGeo, leftArchMat);
    lintel.position.set(0, 2.6, 0);
    lintel.renderOrder = 4;
    leftGroup.add(lintel);

    // Subtle stepped plinth (lower portion melts into cloud)
    const plinthGeo = new THREE.BoxGeometry(2.04, 0.22, 0.44);
    this.geometries.push(plinthGeo);
    const plinth = new THREE.Mesh(plinthGeo, leftArchMat);
    plinth.position.set(0, 0.08, 0);
    plinth.renderOrder = 4;
    leftGroup.add(plinth);

    // Tiny slender detached ruin pillar slightly behind-left
    const ruinPillarGeo = new THREE.CylinderGeometry(0.085, 0.105, 1.58, 18);
    this.geometries.push(ruinPillarGeo);
    const ruinPillar = new THREE.Mesh(ruinPillarGeo, leftArchMat);
    ruinPillar.position.set(-1.32, 0.85, -0.42);
    ruinPillar.renderOrder = 4;
    leftGroup.add(ruinPillar);

    const ruinCapGeo = new THREE.BoxGeometry(0.28, 0.06, 0.28);
    this.geometries.push(ruinCapGeo);
    const ruinCap = new THREE.Mesh(ruinCapGeo, leftArchMat);
    ruinCap.position.set(-1.32, 1.66, -0.42);
    ruinCap.renderOrder = 4;
    leftGroup.add(ruinCap);

    // Inner pearlescent portal veil
    this.portalMat = new THREE.ShaderMaterial({
      vertexShader: PORTAL_VERTEX_SHADER,
      fragmentShader: PORTAL_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uPulse: { value: 0 },
        uCoreColor: { value: initialPalette.portalCore.clone() },
        uEdgeColor: { value: initialPalette.portalEdge.clone() },
      },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    this.materials.push(this.portalMat);
    const portalGeo = createPortalArchShape(0.98, 1.56);
    this.geometries.push(portalGeo);
    const portalMesh = new THREE.Mesh(portalGeo, this.portalMat);
    portalMesh.position.set(0, 0, -0.02);
    portalMesh.renderOrder = 4;
    leftGroup.add(portalMesh);

    // 7 slender floating marble stairs curving gently upward toward threshold
    const leftStepGeo = new THREE.BoxGeometry(0.56, 0.065, 0.24);
    this.geometries.push(leftStepGeo);
    const leftStairs: FloatingStair[] = [];
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const sx = -0.92 + Math.sin(t * Math.PI * 0.72) * 0.56 + t * 0.42;
      const sy = -1.08 + t * 1.12;
      const sz = 0.56 - t * 0.36;
      const step = new THREE.Mesh(leftStepGeo, leftStairMat);
      step.position.set(sx, sy, sz);
      step.rotation.y = (1 - t) * 0.32;
      step.scale.set(0.76 + t * 0.24, 1, 1);
      step.renderOrder = 4;
      leftGroup.add(step);
      leftStairs.push({ mesh: step, baseY: sy, phase: i * 0.72, waveOffset: i * 0.14 });
    }

    const leftLandmark: Landmark = {
      group: leftGroup,
      archMat: leftArchMat,
      stairMat: leftStairMat,
      opacityScale: 1.0,
      baseX: -5.25,
      baseY: -0.78,
      baseZ: -4.1,
      baseRotY: 0.24,
      baseScale: 0.96,
      anchorX: -5.25,
      anchorY: -0.78,
      anchorScale: 0.96,
      glowPulse: 0,
      floatPhase: 0.6,
      stairs: leftStairs,
    };
    leftGroup.position.set(leftLandmark.baseX, leftLandmark.baseY, leftLandmark.baseZ);
    leftGroup.rotation.y = leftLandmark.baseRotY;
    leftGroup.scale.setScalar(leftLandmark.baseScale);
    this.landmarks.push(leftLandmark);
    this.group.add(leftGroup);

    // 2. Right Celestial Observatory — open broken arch, slender columns, moon-orb, double halo, 5 stairs
    const rightGroup = new THREE.Group();
    const rightArchMat = createArchMaterial(initialPalette, 0.32, -0.45, 0.48, 1.0);
    const rightStairMat = createArchMaterial(initialPalette, 0.28, -1.75, -0.5, 0.9);
    this.materials.push(rightArchMat, rightStairMat);

    const colGeo = new THREE.CylinderGeometry(0.088, 0.115, 2.25, 20);
    const capGeo = new THREE.BoxGeometry(0.32, 0.075, 0.32);
    this.geometries.push(colGeo, capGeo);

    const leftCol = new THREE.Mesh(colGeo, rightArchMat);
    leftCol.position.set(-0.98, 1.06, 0);
    leftCol.renderOrder = 4;
    rightGroup.add(leftCol);

    const rightCol = new THREE.Mesh(colGeo, rightArchMat);
    rightCol.position.set(0.98, 1.06, 0);
    rightCol.renderOrder = 4;
    rightGroup.add(rightCol);

    const leftCap = new THREE.Mesh(capGeo, rightArchMat);
    leftCap.position.set(-0.98, 2.2, 0);
    leftCap.renderOrder = 4;
    rightGroup.add(leftCap);

    const rightCap = new THREE.Mesh(capGeo, rightArchMat);
    rightCap.position.set(0.98, 2.2, 0);
    rightCap.renderOrder = 4;
    rightGroup.add(rightCap);

    // Delicate open/broken celestial arch segments crowning the columns
    const leftArcGeo = new THREE.TorusGeometry(0.98, 0.085, 14, 28, Math.PI * 0.38);
    const rightArcGeo = new THREE.TorusGeometry(0.98, 0.085, 14, 28, Math.PI * 0.34);
    this.geometries.push(leftArcGeo, rightArcGeo);

    const leftArc = new THREE.Mesh(leftArcGeo, rightArchMat);
    leftArc.position.set(0, 2.2, 0);
    leftArc.rotation.z = Math.PI - Math.PI * 0.38;
    leftArc.renderOrder = 4;
    rightGroup.add(leftArc);

    const rightArc = new THREE.Mesh(rightArcGeo, rightArchMat);
    rightArc.position.set(0, 2.2, 0);
    rightArc.rotation.z = 0;
    rightArc.renderOrder = 4;
    rightGroup.add(rightArc);

    // Stepped elliptical floating balcony platform spanning cleanly beneath both columns
    const balconyGeo = new THREE.CylinderGeometry(1.36, 1.18, 0.16, 36);
    this.geometries.push(balconyGeo);
    const balcony = new THREE.Mesh(balconyGeo, rightArchMat);
    balcony.position.set(0, -0.05, 0);
    balcony.scale.set(1.0, 1.0, 0.42);
    balcony.renderOrder = 4;
    rightGroup.add(balcony);

    const balconyRimGeo = new THREE.CylinderGeometry(1.44, 1.38, 0.06, 36);
    this.geometries.push(balconyRimGeo);
    const balconyRim = new THREE.Mesh(balconyRimGeo, rightArchMat);
    balconyRim.position.set(0, 0.05, 0);
    balconyRim.scale.set(1.0, 1.0, 0.44);
    balconyRim.renderOrder = 4;
    rightGroup.add(balconyRim);

    // Cradled translucent moon-orb + double tilted halo rings
    const outerRingGeo = new THREE.TorusGeometry(0.92, 0.018, 16, 72);
    const innerRingGeo = new THREE.TorusGeometry(0.64, 0.013, 12, 64);
    const orbGeo = new THREE.SphereGeometry(0.41, 32, 24);
    this.geometries.push(outerRingGeo, innerRingGeo, orbGeo);

    this.ringMat = new THREE.MeshStandardMaterial({
      color: initialPalette.ringColor.clone(),
      emissive: initialPalette.ringColor.clone(),
      emissiveIntensity: 0.34,
      roughness: 0.32,
      metalness: 0.25,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.orbMat = new THREE.MeshStandardMaterial({
      color: initialPalette.orbColor.clone(),
      emissive: initialPalette.charmEmissive.clone(),
      emissiveIntensity: 0.26,
      roughness: 0.25,
      metalness: 0.08,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.materials.push(this.ringMat, this.orbMat);

    this.outerRing = new THREE.Mesh(outerRingGeo, this.ringMat);
    this.outerRing.rotation.set(1.18, -0.32, 0.24);
    this.outerRing.renderOrder = 4;
    this.innerRing = new THREE.Mesh(innerRingGeo, this.ringMat);
    this.innerRing.rotation.set(0.92, 0.48, -0.35);
    this.innerRing.renderOrder = 4;
    this.moonOrb = new THREE.Mesh(orbGeo, this.orbMat);
    this.moonOrb.renderOrder = 4;

    this.haloGroup.position.set(0, 1.56, 0.14);
    this.haloGroup.add(this.outerRing, this.innerRing, this.moonOrb);
    rightGroup.add(this.haloGroup);

    // 5 cantilevered floating stone steps descending toward lower-right cloud bank
    const rightStepGeo = new THREE.BoxGeometry(0.58, 0.068, 0.24);
    this.geometries.push(rightStepGeo);
    const rightStairs: FloatingStair[] = [];
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      const sx = -0.35 - t * 0.52;
      const sy = -0.22 - t * 0.94;
      const sz = 0.58 + t * 0.26;
      const step = new THREE.Mesh(rightStepGeo, rightStairMat);
      step.position.set(sx, sy, sz);
      step.rotation.y = -0.24 * t;
      step.scale.set(1 - t * 0.22, 1, 1);
      step.renderOrder = 4;
      rightGroup.add(step);
      rightStairs.push({ mesh: step, baseY: sy, phase: 2.0 + i * 0.85, waveOffset: i * 0.16 });
    }

    const rightLandmark: Landmark = {
      group: rightGroup,
      archMat: rightArchMat,
      stairMat: rightStairMat,
      opacityScale: 1.0,
      baseX: 5.15,
      baseY: -0.28,
      baseZ: -4.55,
      baseRotY: -0.26,
      baseScale: 0.96,
      anchorX: 5.15,
      anchorY: -0.28,
      anchorScale: 0.96,
      glowPulse: 0,
      floatPhase: 2.4,
      stairs: rightStairs,
    };
    rightGroup.position.set(rightLandmark.baseX, rightLandmark.baseY, rightLandmark.baseZ);
    rightGroup.rotation.y = rightLandmark.baseRotY;
    rightGroup.scale.setScalar(rightLandmark.baseScale);
    this.landmarks.push(rightLandmark);
    this.group.add(rightGroup);

    // 3. Far Horizon Misty Viaduct — delicate triple-arch distant dream viaduct
    const viaductGroup = new THREE.Group();
    const viaductMat = createArchMaterial(initialPalette, 0.78, 0.18, 1.15, 0.56);
    this.materials.push(viaductMat);

    const viaductShape = new THREE.Shape();
    const vHalf = 3.2;
    viaductShape.moveTo(-vHalf, 0);
    viaductShape.lineTo(-vHalf, 1.48);
    viaductShape.lineTo(vHalf, 1.48);
    viaductShape.lineTo(vHalf, 0);

    // Carve 3 delicate semicircular arches right-to-left
    const archCenters = [1.85, 0, -1.85];
    const archRadius = 0.62;
    const archSpring = 0.52;
    for (const cx of archCenters) {
      viaductShape.lineTo(cx + archRadius, 0);
      viaductShape.lineTo(cx + archRadius, archSpring);
      viaductShape.absarc(cx, archSpring, archRadius, 0, Math.PI, false);
      viaductShape.lineTo(cx - archRadius, 0);
    }
    viaductShape.closePath();

    const viaductGeo = new THREE.ExtrudeGeometry(viaductShape, {
      depth: 0.24,
      bevelEnabled: false,
      curveSegments: 20,
    });
    viaductGeo.translate(0, 0, -0.12);
    viaductGeo.computeVertexNormals();
    this.geometries.push(viaductGeo);

    const viaductMesh = new THREE.Mesh(viaductGeo, viaductMat);
    viaductMesh.renderOrder = 2;
    viaductGroup.add(viaductMesh);

    const deckGeo = new THREE.BoxGeometry(6.72, 0.09, 0.34);
    this.geometries.push(deckGeo);
    const deck = new THREE.Mesh(deckGeo, viaductMat);
    deck.position.set(0, 1.5, 0);
    deck.renderOrder = 2;
    viaductGroup.add(deck);

    const viaductLandmark: Landmark = {
      group: viaductGroup,
      archMat: viaductMat,
      opacityScale: 0.56,
      baseX: -1.35,
      baseY: -3.28,
      baseZ: -8.0,
      baseRotY: 0.12,
      baseScale: 0.56,
      anchorX: -1.35,
      anchorY: -3.28,
      anchorScale: 0.56,
      glowPulse: 0,
      floatPhase: 4.1,
      stairs: [],
    };
    viaductGroup.position.set(viaductLandmark.baseX, viaductLandmark.baseY, viaductLandmark.baseZ);
    viaductGroup.rotation.y = viaductLandmark.baseRotY;
    viaductGroup.scale.setScalar(viaductLandmark.baseScale);
    this.landmarks.push(viaductLandmark);
    this.group.add(viaductGroup);
  }

  applyResponsiveLayout(spreadX: number, shiftY: number, archScale: number): void {
    for (let i = 0; i < this.landmarks.length; i++) {
      const lm = this.landmarks[i];
      if (i < 2) {
        lm.anchorX = lm.baseX * spreadX;
        lm.anchorY = lm.baseY - shiftY * 0.4;
        lm.anchorScale = lm.baseScale * archScale;
      } else {
        lm.anchorX = lm.baseX * Math.min(1, spreadX);
        lm.anchorY = lm.baseY - shiftY * 0.55;
        lm.anchorScale = lm.baseScale * Math.max(0.75, archScale);
      }
      lm.group.scale.setScalar(lm.anchorScale);
      lm.archMat.uniforms.uGroupScale.value = lm.anchorScale;
      if (lm.stairMat) lm.stairMat.uniforms.uGroupScale.value = lm.anchorScale;
    }
  }

  syncPalette(palette: DreamPalette): void {
    for (const lm of this.landmarks) {
      const mats = lm.stairMat ? [lm.archMat, lm.stairMat] : [lm.archMat];
      for (const m of mats) {
        m.uniforms.uLitColor.value.copy(palette.archLit);
        m.uniforms.uShadowColor.value.copy(palette.archShadow);
        m.uniforms.uRimColor.value.copy(palette.archRim);
        m.uniforms.uHazeColor.value.copy(palette.archHaze);
        m.uniforms.uGlowColor.value.copy(palette.cloudGlow);
        m.uniforms.uOpacity.value =
          palette.archOpacity * (m === lm.stairMat ? 0.92 : lm.opacityScale);
      }
    }
    this.portalMat.uniforms.uCoreColor.value.copy(palette.portalCore);
    this.portalMat.uniforms.uEdgeColor.value.copy(palette.portalEdge);
    this.ringMat.color.copy(palette.ringColor);
    this.ringMat.emissive.copy(palette.ringColor);
    this.orbMat.color.copy(palette.orbColor);
    this.orbMat.emissive.copy(palette.charmEmissive);
  }

  updateHover(pointerNdcX: number): void {
    // Gently brighten portal veil when cursor drifts near the Left Sanctuary
    this.hoverBoost = pointerNdcX < -0.25 ? Math.min(1, (-pointerNdcX - 0.25) * 1.4) : 0;
  }

  pulseNear(worldPos: THREE.Vector3): void {
    for (const lm of this.landmarks) {
      const dist = Math.hypot(worldPos.x - lm.group.position.x, worldPos.y - lm.group.position.y);
      if (dist < 6.0) {
        const boost = 1 - dist / 6.0;
        lm.glowPulse = Math.min(1.0, lm.glowPulse + boost * 0.95);
        if (lm.stairs.length > 0) {
          this.stairWaveTimer = 0;
        }
      }
    }
    const leftPos = this.landmarks[0].group.position;
    if (Math.hypot(worldPos.x - leftPos.x, worldPos.y - leftPos.y) < 5.5) {
      this.portalPulse = 1.0;
    }
  }

  update(timeSec: number, dt: number, pointerX: number, palette: DreamPalette): void {
    this.syncPalette(palette);
    const safeDt = Math.min(dt, 0.05);

    this.portalPulse = Math.max(0, this.portalPulse - safeDt * 0.95);
    this.portalMat.uniforms.uTime.value = timeSec;
    const targetPortalPulse = Math.max(this.portalPulse, this.hoverBoost * 0.55);
    this.portalMat.uniforms.uPulse.value +=
      (targetPortalPulse - this.portalMat.uniforms.uPulse.value) * (1 - Math.exp(-safeDt * 4.5));

    this.stairWaveTimer += safeDt;

    for (const lm of this.landmarks) {
      lm.glowPulse = Math.max(0, lm.glowPulse - safeDt * 0.85);
      const floatY = Math.sin(timeSec * 0.36 + lm.floatPhase) * (lm.stairs.length ? 0.08 : 0.04);
      lm.group.position.set(lm.anchorX, lm.anchorY + floatY, lm.baseZ);
      lm.group.rotation.y = lm.baseRotY + pointerX * 0.04;
      lm.group.scale.setScalar(lm.anchorScale);

      lm.archMat.uniforms.uGroupY.value = lm.group.position.y;
      lm.archMat.uniforms.uGroupScale.value = lm.anchorScale;
      lm.archMat.uniforms.uGlowPulse.value = lm.glowPulse;

      if (lm.stairMat) {
        lm.stairMat.uniforms.uGroupY.value = lm.group.position.y;
        lm.stairMat.uniforms.uGroupScale.value = lm.anchorScale;
        lm.stairMat.uniforms.uGlowPulse.value = lm.glowPulse;
      }

      for (const stair of lm.stairs) {
        const gentleBob = Math.sin(timeSec * 0.65 + stair.phase) * 0.036;
        const tWave = this.stairWaveTimer - stair.waveOffset;
        const wave =
          tWave > 0 && tWave < 2.2 ? Math.sin(tWave * 4.2) * Math.exp(-tWave * 2.1) * 0.085 : 0;
        stair.mesh.position.y = stair.baseY + gentleBob + wave;
      }
    }

    // Animate observatory moon-orb & twin precessing halo rings
    this.haloGroup.position.y = 1.56 + Math.sin(timeSec * 0.45) * 0.09;
    this.outerRing.rotation.x = 1.18 + Math.sin(timeSec * 0.28) * 0.08;
    this.outerRing.rotation.y = -0.32 + Math.cos(timeSec * 0.22) * 0.06;
    this.outerRing.rotation.z = 0.24 + timeSec * 0.06;
    this.innerRing.rotation.x = 0.92 + Math.cos(timeSec * 0.34) * 0.1;
    this.innerRing.rotation.y = 0.48 - timeSec * 0.08;
  }

  renderStatic(palette: DreamPalette): void {
    this.syncPalette(palette);
    this.portalMat.uniforms.uTime.value = 1.1;
    this.portalMat.uniforms.uPulse.value = 0.15;
    for (const lm of this.landmarks) {
      lm.group.position.set(lm.anchorX, lm.anchorY, lm.baseZ);
      lm.group.rotation.y = lm.baseRotY;
      lm.group.scale.setScalar(lm.anchorScale);
      lm.archMat.uniforms.uGroupY.value = lm.anchorY;
      lm.archMat.uniforms.uGroupScale.value = lm.anchorScale;
      lm.archMat.uniforms.uGlowPulse.value = 0;
      if (lm.stairMat) {
        lm.stairMat.uniforms.uGroupY.value = lm.anchorY;
        lm.stairMat.uniforms.uGroupScale.value = lm.anchorScale;
        lm.stairMat.uniforms.uGlowPulse.value = 0;
      }
      for (const stair of lm.stairs) {
        stair.mesh.position.y = stair.baseY;
      }
    }
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
