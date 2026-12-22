import * as THREE from 'three';
import { ArchitectureSystem } from './dream-scene/architecture';
import { CloudSystem } from './dream-scene/cloud-shader';
import {
  clonePalette,
  copyPaletteState,
  getThemeMode,
  lerpPaletteState,
  type ThemeMode,
} from './dream-scene/palettes';
import { ParticleSystem } from './dream-scene/particles';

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

  const initialPixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(initialPixelRatio);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 80);
  camera.position.set(0, 0, 11.5);

  const world = new THREE.Group();
  scene.add(world);

  const initialMode = getThemeMode();
  const current = clonePalette(initialMode);
  let targetMode: ThemeMode = initialMode;

  // Lighting for 3D star charms, translucent moon-orb, and twin halo rings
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

  // Scene subsystems
  const cloudSystem = new CloudSystem(current);
  const architectureSystem = new ArchitectureSystem(current);
  const particleSystem = new ParticleSystem(current, initialPixelRatio);

  world.add(cloudSystem.group);
  world.add(architectureSystem.group);
  world.add(particleSystem.group);

  // Pointer parallax & velocity state
  const pointer = {
    x: 0,
    y: 0,
    tx: 0,
    ty: 0,
    ndcX: 0,
    ndcY: 0,
    prevNdcX: 0,
    prevNdcY: 0,
    velX: 0,
    velY: 0,
    active: false,
  };
  const raycaster = new THREE.Raycaster();
  const ndcVec = new THREE.Vector2();
  const lookTarget = new THREE.Vector3(0, 0, -2.0);

  const syncLights = () => {
    hemiLight.color.copy(current.hemiSky);
    hemiLight.groundColor.copy(current.hemiGround);
    hemiLight.intensity = current.hemiIntensity;
    keyLight.color.copy(current.keyColor);
    keyLight.intensity = current.keyIntensity;
    rimLight.color.copy(current.rimColor);
    rimLight.intensity = current.rimIntensity;
  };

  // Layout responsiveness (keeps center copy serene on desktop, laptop, tablet, and mobile)
  const applyLayoutScale = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, 2);

    renderer.setSize(w, h, false);
    renderer.setPixelRatio(pr);
    particleSystem.setPixelRatio(pr);

    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    // Estimate visible half-width at midground z = -3.0 (distance ~14.5 from z = 11.5)
    const vFovRad = THREE.MathUtils.degToRad(camera.fov);
    const halfH = Math.tan(vFovRad / 2) * 14.5;
    const visibleHalfW = halfH * camera.aspect;

    const portrait = h > w * 1.05;
    const narrow = w < 640;

    // Smoothly tuck clouds & landmarks in on narrower screens while preserving wide airy framing on desktop
    const spreadX = narrow
      ? Math.max(0.54, Math.min(0.74, visibleHalfW / 5.4))
      : Math.max(0.76, Math.min(1.12, visibleHalfW / 8.8));
    const shiftY = portrait ? 1.15 : narrow ? 0.45 : 0;
    const cloudScale = narrow ? 0.8 : Math.min(1.06, Math.max(0.86, w / 1380));
    const archScale = narrow ? 0.62 : Math.min(1.04, Math.max(0.78, w / 1360));

    cloudSystem.applyResponsiveLayout(spreadX, shiftY, cloudScale);
    architectureSystem.applyResponsiveLayout(spreadX, shiftY, archScale);
    world.scale.setScalar(1);
  };
  applyLayoutScale();

  // Mark WebGL active so CSS hides duplicate static fallback layers
  document.documentElement.classList.add('webgl-ready');

  let rafId: number | null = null;
  let lastTime = performance.now();
  let elapsed = 0;
  let contextLost = false;
  let disposed = false;

  const renderFrame = (timeSec: number, dt: number) => {
    const safeDt = Math.min(dt, 0.05);
    const paletteLerp = 1 - Math.exp(-safeDt * 4.5);
    lerpPaletteState(current, targetMode, paletteLerp);
    syncLights();

    // Smooth pointer parallax
    const pk = 1 - Math.exp(-safeDt * 3.0);
    pointer.x += (pointer.tx - pointer.x) * pk;
    pointer.y += (pointer.ty - pointer.y) * pk;
    camera.position.x = pointer.x * 0.55;
    camera.position.y = pointer.y * 0.35;
    camera.lookAt(lookTarget);
    camera.updateMatrixWorld();

    // Feed live hover ray into clouds & architecture
    if (pointer.active && safeDt > 0.0005) {
      const instVx = (pointer.ndcX - pointer.prevNdcX) / safeDt;
      const instVy = (pointer.ndcY - pointer.prevNdcY) / safeDt;
      pointer.velX = pointer.velX * 0.7 + instVx * 0.3;
      pointer.velY = pointer.velY * 0.7 + instVy * 0.3;
      pointer.prevNdcX = pointer.ndcX;
      pointer.prevNdcY = pointer.ndcY;

      ndcVec.set(pointer.ndcX, pointer.ndcY);
      raycaster.setFromCamera(ndcVec, camera);
      cloudSystem.updateHover(
        raycaster.ray.origin,
        raycaster.ray.direction,
        pointer.velX,
        pointer.velY,
        safeDt,
      );
      architectureSystem.updateHover(pointer.ndcX);
    } else {
      cloudSystem.clearHover();
      architectureSystem.updateHover(0);
    }

    cloudSystem.update(timeSec, safeDt, pointer.x, current);
    architectureSystem.update(timeSec, safeDt, pointer.x, current);
    particleSystem.update(timeSec, safeDt, pointer.x, pointer.y, current);

    renderer.render(scene, camera);
  };

  const renderStatic = () => {
    copyPaletteState(current, targetMode);
    syncLights();
    camera.position.set(0, 0, 11.5);
    camera.lookAt(lookTarget);
    camera.updateMatrixWorld();
    cloudSystem.renderStatic(current);
    architectureSystem.renderStatic(current);
    particleSystem.renderStatic(current);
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
    renderFrame(0, 0.016);
    startLoop();
  }

  // Event listeners
  const onPointerMove = (e: PointerEvent) => {
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = -(e.clientY / window.innerHeight) * 2 + 1;
    if (!pointer.active) {
      pointer.prevNdcX = nx;
      pointer.prevNdcY = ny;
    }
    pointer.active = true;
    pointer.ndcX = nx;
    pointer.ndcY = ny;
    pointer.tx = nx;
    pointer.ty = ny;
  };
  const onPointerLeave = () => {
    pointer.active = false;
    pointer.tx = 0;
    pointer.ty = 0;
    pointer.velX = 0;
    pointer.velY = 0;
    cloudSystem.clearHover();
    architectureSystem.updateHover(0);
  };
  const onClick = (e: MouseEvent) => {
    if (reducedMotion) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('a, button, nav')) return;
    const selection = window.getSelection()?.toString();
    if (selection && selection.trim().length > 0) return;

    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = -(e.clientY / window.innerHeight) * 2 + 1;
    ndcVec.set(nx, ny);
    raycaster.setFromCamera(ndcVec, camera);

    const clickResult = cloudSystem.triggerClickPuff(raycaster.ray.origin, raycaster.ray.direction);
    architectureSystem.pulseNear(clickResult.emitWorldPos);
    particleSystem.spawnCloudPuff(clickResult.emitWorldPos, targetMode, clickResult.hitCloud);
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

    cloudSystem.dispose();
    architectureSystem.dispose();
    particleSystem.dispose();
    renderer.dispose();
    document.documentElement.classList.remove('webgl-ready');
  };

  window.addEventListener('pagehide', dispose, { once: true });
  return dispose;
}
