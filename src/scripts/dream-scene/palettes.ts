import * as THREE from 'three';

export type ThemeMode = 'light' | 'dark';

export interface DreamPalette {
  cloudTop: THREE.Color;
  cloudMid: THREE.Color;
  cloudShadow: THREE.Color;
  cloudRim: THREE.Color;
  cloudGlow: THREE.Color;
  cloudOpacity: number;
  mistTop: THREE.Color;
  mistBottom: THREE.Color;
  mistOpacity: number;
  archLit: THREE.Color;
  archShadow: THREE.Color;
  archRim: THREE.Color;
  archHaze: THREE.Color;
  archOpacity: number;
  portalCore: THREE.Color;
  portalEdge: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  keyColor: THREE.Color;
  keyIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
  charmColors: [THREE.Color, THREE.Color, THREE.Color];
  charmEmissive: THREE.Color;
  charmEmissiveIntensity: number;
  ringColor: THREE.Color;
  orbColor: THREE.Color;
  moteColors: [THREE.Color, THREE.Color, THREE.Color];
  sparkleColors: [THREE.Color, THREE.Color, THREE.Color];
  wispColor: THREE.Color;
  moteOpacity: number;
  sparkleOpacity: number;
}

export const PALETTES: Record<ThemeMode, DreamPalette> = {
  light: {
    cloudTop: new THREE.Color('#ffffff'),
    cloudMid: new THREE.Color('#f5ecff'),
    cloudShadow: new THREE.Color('#d8c9ee'),
    cloudRim: new THREE.Color('#fff4fa'),
    cloudGlow: new THREE.Color('#f7c8eb'),
    cloudOpacity: 0.92,
    mistTop: new THREE.Color('#f6efff'),
    mistBottom: new THREE.Color('#e9e4fc'),
    mistOpacity: 0.72,
    archLit: new THREE.Color('#fbf8ff'),
    archShadow: new THREE.Color('#d8c9ea'),
    archRim: new THREE.Color('#ffffff'),
    archHaze: new THREE.Color('#f4ecfd'),
    archOpacity: 0.78,
    portalCore: new THREE.Color('#fff9ff'),
    portalEdge: new THREE.Color('#e3cbf8'),
    hemiSky: new THREE.Color('#ffffff'),
    hemiGround: new THREE.Color('#dccbf0'),
    hemiIntensity: 1.55,
    keyColor: new THREE.Color('#fff3fc'),
    keyIntensity: 1.15,
    rimColor: new THREE.Color('#c8d8ff'),
    rimIntensity: 0.92,
    charmColors: [
      new THREE.Color('#d8b8f2'),
      new THREE.Color('#f1bdd6'),
      new THREE.Color('#b9ccf7'),
    ],
    charmEmissive: new THREE.Color('#e6d2f8'),
    charmEmissiveIntensity: 0.36,
    ringColor: new THREE.Color('#ceb6e8'),
    orbColor: new THREE.Color('#efe4fb'),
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
    wispColor: new THREE.Color('#fffaff'),
    moteOpacity: 0.55,
    sparkleOpacity: 0.72,
  },
  dark: {
    cloudTop: new THREE.Color('#70619c'),
    cloudMid: new THREE.Color('#493d6f'),
    cloudShadow: new THREE.Color('#251e3f'),
    cloudRim: new THREE.Color('#d8c0f5'),
    cloudGlow: new THREE.Color('#cfaeff'),
    cloudOpacity: 0.92,
    mistTop: new THREE.Color('#3b2f5a'),
    mistBottom: new THREE.Color('#1f1834'),
    mistOpacity: 0.72,
    archLit: new THREE.Color('#8675b5'),
    archShadow: new THREE.Color('#2f264c'),
    archRim: new THREE.Color('#e9d6ff'),
    archHaze: new THREE.Color('#221b38'),
    archOpacity: 0.8,
    portalCore: new THREE.Color('#f2e0ff'),
    portalEdge: new THREE.Color('#97b4ff'),
    hemiSky: new THREE.Color('#a48ed0'),
    hemiGround: new THREE.Color('#261f3d'),
    hemiIntensity: 1.4,
    keyColor: new THREE.Color('#edd1ff'),
    keyIntensity: 1.15,
    rimColor: new THREE.Color('#9ab4ff'),
    rimIntensity: 1.28,
    charmColors: [
      new THREE.Color('#d9b6ff'),
      new THREE.Color('#f2b8dd'),
      new THREE.Color('#a6c2ff'),
    ],
    charmEmissive: new THREE.Color('#9f72d4'),
    charmEmissiveIntensity: 0.55,
    ringColor: new THREE.Color('#c8aef0'),
    orbColor: new THREE.Color('#7b6ab0'),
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
    wispColor: new THREE.Color('#8b79ba'),
    moteOpacity: 0.72,
    sparkleOpacity: 0.94,
  },
};

export function getThemeMode(): ThemeMode {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export function clonePalette(mode: ThemeMode): DreamPalette {
  const p = PALETTES[mode];
  return {
    cloudTop: p.cloudTop.clone(),
    cloudMid: p.cloudMid.clone(),
    cloudShadow: p.cloudShadow.clone(),
    cloudRim: p.cloudRim.clone(),
    cloudGlow: p.cloudGlow.clone(),
    cloudOpacity: p.cloudOpacity,
    mistTop: p.mistTop.clone(),
    mistBottom: p.mistBottom.clone(),
    mistOpacity: p.mistOpacity,
    archLit: p.archLit.clone(),
    archShadow: p.archShadow.clone(),
    archRim: p.archRim.clone(),
    archHaze: p.archHaze.clone(),
    archOpacity: p.archOpacity,
    portalCore: p.portalCore.clone(),
    portalEdge: p.portalEdge.clone(),
    hemiSky: p.hemiSky.clone(),
    hemiGround: p.hemiGround.clone(),
    hemiIntensity: p.hemiIntensity,
    keyColor: p.keyColor.clone(),
    keyIntensity: p.keyIntensity,
    rimColor: p.rimColor.clone(),
    rimIntensity: p.rimIntensity,
    charmColors: [
      p.charmColors[0].clone(),
      p.charmColors[1].clone(),
      p.charmColors[2].clone(),
    ],
    charmEmissive: p.charmEmissive.clone(),
    charmEmissiveIntensity: p.charmEmissiveIntensity,
    ringColor: p.ringColor.clone(),
    orbColor: p.orbColor.clone(),
    moteColors: [
      p.moteColors[0].clone(),
      p.moteColors[1].clone(),
      p.moteColors[2].clone(),
    ],
    sparkleColors: [
      p.sparkleColors[0].clone(),
      p.sparkleColors[1].clone(),
      p.sparkleColors[2].clone(),
    ],
    wispColor: p.wispColor.clone(),
    moteOpacity: p.moteOpacity,
    sparkleOpacity: p.sparkleOpacity,
  };
}

export function copyPaletteState(current: DreamPalette, mode: ThemeMode): void {
  const p = PALETTES[mode];
  current.cloudTop.copy(p.cloudTop);
  current.cloudMid.copy(p.cloudMid);
  current.cloudShadow.copy(p.cloudShadow);
  current.cloudRim.copy(p.cloudRim);
  current.cloudGlow.copy(p.cloudGlow);
  current.cloudOpacity = p.cloudOpacity;
  current.mistTop.copy(p.mistTop);
  current.mistBottom.copy(p.mistBottom);
  current.mistOpacity = p.mistOpacity;
  current.archLit.copy(p.archLit);
  current.archShadow.copy(p.archShadow);
  current.archRim.copy(p.archRim);
  current.archHaze.copy(p.archHaze);
  current.archOpacity = p.archOpacity;
  current.portalCore.copy(p.portalCore);
  current.portalEdge.copy(p.portalEdge);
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
  current.wispColor.copy(p.wispColor);
  current.moteOpacity = p.moteOpacity;
  current.sparkleOpacity = p.sparkleOpacity;
  for (let i = 0; i < 3; i++) {
    current.charmColors[i].copy(p.charmColors[i]);
    current.moteColors[i].copy(p.moteColors[i]);
    current.sparkleColors[i].copy(p.sparkleColors[i]);
  }
}

export function lerpPaletteState(current: DreamPalette, targetMode: ThemeMode, k: number): void {
  const p = PALETTES[targetMode];
  current.cloudTop.lerp(p.cloudTop, k);
  current.cloudMid.lerp(p.cloudMid, k);
  current.cloudShadow.lerp(p.cloudShadow, k);
  current.cloudRim.lerp(p.cloudRim, k);
  current.cloudGlow.lerp(p.cloudGlow, k);
  current.cloudOpacity += (p.cloudOpacity - current.cloudOpacity) * k;
  current.mistTop.lerp(p.mistTop, k);
  current.mistBottom.lerp(p.mistBottom, k);
  current.mistOpacity += (p.mistOpacity - current.mistOpacity) * k;
  current.archLit.lerp(p.archLit, k);
  current.archShadow.lerp(p.archShadow, k);
  current.archRim.lerp(p.archRim, k);
  current.archHaze.lerp(p.archHaze, k);
  current.archOpacity += (p.archOpacity - current.archOpacity) * k;
  current.portalCore.lerp(p.portalCore, k);
  current.portalEdge.lerp(p.portalEdge, k);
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
  current.wispColor.lerp(p.wispColor, k);
  current.moteOpacity += (p.moteOpacity - current.moteOpacity) * k;
  current.sparkleOpacity += (p.sparkleOpacity - current.sparkleOpacity) * k;
  for (let i = 0; i < 3; i++) {
    current.charmColors[i].lerp(p.charmColors[i], k);
    current.moteColors[i].lerp(p.moteColors[i], k);
    current.sparkleColors[i].lerp(p.sparkleColors[i], k);
  }
}
