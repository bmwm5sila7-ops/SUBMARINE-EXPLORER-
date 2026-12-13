import * as THREE from 'three';
import {
  AnimatedEntity,
  createAmphoraRelicModel,
  createAnglerfishModel,
  createBrainCoralLOD,
  createEnergyCrystalModel,
  createFishSchoolModel,
  createHydrothermalVentModel,
  createJellyfishModel,
  createKelpClusterModel,
  createMantaRayModel,
  createSeaTurtleModel,
  createSharkModel,
  createSunkenShipModel,
} from './models';
import { ProceduralTextures } from './textures';
import { ObjectCategory } from './types';

export const WORLD_RADIUS = 135;

export interface SphereCollider {
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface WorldDiscoverable {
  instanceId: string;
  specId: string;
  name: string;
  category: ObjectCategory;
  group: THREE.Object3D;
  basePos: THREE.Vector3;
  isMoving: boolean;
  orbitRadius?: number;
  orbitSpeed?: number;
  orbitPhase?: number;
  bobAmp?: number;
  isRechargeSource?: boolean;
  update?: (time: number, dt: number) => void;
}

export interface OceanWorld {
  colliders: SphereCollider[];
  discoverables: WorldDiscoverable[];
  animatedDecor: AnimatedEntity[];
  marineSnow: THREE.Points;
  bubbles: THREE.Points;
  godRays: THREE.Mesh[];
  waterSurface: THREE.Mesh;
  causticPlane: THREE.Mesh;
  applyQuality: (quality: 'high' | 'lite') => void;
  update: (time: number, dt: number, subPos: THREE.Vector3) => void;
  dispose: () => void;
}

/**
 * Deterministic procedural seabed height at (x, z).
 * Shallower sunlit reef plateau around (-35, -20) at ~-48m,
 * deeper central/eastern abyssal canyon down to ~-142m,
 * rising natural basalt perimeter cliffs beyond r > 118m.
 */
export function groundHeightAt(x: number, z: number): number {
  const r = Math.sqrt(x * x + z * z);

  // Smooth reef shelf vs deep trench gradient
  const trenchFactor = THREE.MathUtils.smoothstep(x, -45, 70);
  let y = THREE.MathUtils.lerp(-52, -134, trenchFactor);

  // Organic seabed ridges and sand dunes
  y += Math.sin(x * 0.045) * Math.cos(z * 0.045) * 6.5;
  y += Math.sin(x * 0.11 + z * 0.09) * 2.2;

  // Deep abyssal pit pocket near (65, 35)
  const pitDist = Math.hypot(x - 65, z - 35);
  if (pitDist < 42) {
    y -= (1 - pitDist / 42) * 18;
  }

  // Natural perimeter volcanic rim rising beyond r = 115
  if (r > 115) {
    const rim = Math.min((r - 115) / 48, 1);
    y += rim * rim * 68;
  }

  return y;
}

export function buildOceanWorld(
  scene: THREE.Scene,
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
): OceanWorld {
  const colliders: SphereCollider[] = [];
  const discoverables: WorldDiscoverable[] = [];
  const animatedDecor: AnimatedEntity[] = [];
  const godRays: THREE.Mesh[] = [];
  const disposables: { dispose: () => void }[] = [];

  // 1. Seafloor Terrain Mesh (extends well beyond playable perimeter so no void edges)
  const terrainGeo = new THREE.PlaneGeometry(360, 360, 110, 110);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cShallow = new THREE.Color(0x285a78);
  const cMid = new THREE.Color(0x163850);
  const cDeep = new THREE.Color(0x0b1c2e);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = groundHeightAt(vx, vz);
    posAttr.setY(i, vy);

    if (vy > -68) {
      tmpColor.copy(cShallow).lerp(cMid, THREE.MathUtils.clamp((-50 - vy) / 25, 0, 1));
    } else {
      tmpColor.copy(cMid).lerp(cDeep, THREE.MathUtils.clamp((-75 - vy) / 60, 0, 1));
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    map: textures.sandAlbedo,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.05,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = !isSoftwareGl;
  scene.add(terrainMesh);
  disposables.push(terrainGeo, terrainMat);

  // Subtle caustic shimmer plane hovering slightly above reef plateau
  const causticGeo = new THREE.PlaneGeometry(240, 240);
  causticGeo.rotateX(-Math.PI / 2);
  const causticMat = new THREE.MeshBasicMaterial({
    map: textures.causticOverlay,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const causticPlane = new THREE.Mesh(causticGeo, causticMat);
  causticPlane.position.y = -45;
  scene.add(causticPlane);
  disposables.push(causticGeo, causticMat);

  // 2. Ocean Surface Ceiling at Y = 0 (viewed from underneath)
  const surfaceGeo = new THREE.PlaneGeometry(380, 380, 32, 32);
  surfaceGeo.rotateX(Math.PI / 2);
  const surfaceMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.18,
    metalness: 0.1,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  const waterSurface = new THREE.Mesh(surfaceGeo, surfaceMat);
  waterSurface.position.y = 0;
  scene.add(waterSurface);
  disposables.push(surfaceGeo, surfaceMat);

  // 3. Volumetric Sun Light Rays (God Rays) descending from surface
  const rayGeo = new THREE.ConeGeometry(8.5, 82, 16, 1, true);
  const rayMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.065,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(rayGeo, rayMat);

  const rayPositions = [
    [-25, -40, -15],
    [15, -42, -30],
    [-45, -38, 25],
    [35, -40, 18],
    [-10, -40, 48],
    [5, -41, 0],
    [-65, -38, -20],
    [55, -42, -15],
  ];
  rayPositions.forEach(([rx, ry, rz], idx) => {
    const ray = new THREE.Mesh(rayGeo, rayMat);
    ray.position.set(rx, ry, rz);
    ray.rotation.z = 0.16 + (idx % 3) * 0.04;
    ray.rotation.x = -0.08;
    scene.add(ray);
    godRays.push(ray);
  });

  // 4. Instanced Underwater Rock Spires & Perimeter Basalt Pillars
  const rockGeo = new THREE.DodecahedronGeometry(1, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.rockSurface,
    roughness: 0.88,
    metalness: 0.08,
  });
  disposables.push(rockGeo, rockMat);

  const rockConfigs: { x: number; z: number; sx: number; sy: number; sz: number; collide: boolean }[] = [];
  // Deterministic pseudo-random rocks across the basin + perimeter cliffs
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 65; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 24 + rand() * 112;
    const rx = Math.cos(angle) * dist;
    const rz = Math.sin(angle) * dist;
    // Keep spawn area clear
    if (Math.hypot(rx, rz) < 18) continue;
    const sx = 2.4 + rand() * 4.5;
    const sy = 3.2 + rand() * 9.5;
    const sz = 2.4 + rand() * 4.5;
    rockConfigs.push({ x: rx, z: rz, sx, sy, sz, collide: true });
  }
  // Outer basalt perimeter spires
  for (let i = 0; i < 42; i++) {
    const angle = (i / 42) * Math.PI * 2;
    const dist = 142 + rand() * 14;
    rockConfigs.push({
      x: Math.cos(angle) * dist,
      z: Math.sin(angle) * dist,
      sx: 7 + rand() * 6,
      sy: 24 + rand() * 22,
      sz: 7 + rand() * 6,
      collide: false,
    });
  }

  const rockInstanced = new THREE.InstancedMesh(rockGeo, rockMat, rockConfigs.length);
  const dummy = new THREE.Object3D();
  const rockTint = new THREE.Color();
  rockConfigs.forEach((rc, idx) => {
    const gy = groundHeightAt(rc.x, rc.z);
    dummy.position.set(rc.x, gy + rc.sy * 0.4, rc.z);
    dummy.rotation.set(rand() * 0.3, rand() * Math.PI * 2, rand() * 0.3);
    dummy.scale.set(rc.sx, rc.sy, rc.sz);
    dummy.updateMatrix();
    rockInstanced.setMatrixAt(idx, dummy.matrix);
    rockTint.setHSL(0.56, 0.22, 0.18 + rand() * 0.14);
    rockInstanced.setColorAt(idx, rockTint);

    if (rc.collide) {
      colliders.push({
        x: rc.x,
        y: gy + rc.sy * 0.35,
        z: rc.z,
        radius: Math.max(rc.sx, rc.sz) * 0.85,
      });
    }
  });
  rockInstanced.instanceMatrix.needsUpdate = true;
  if (rockInstanced.instanceColor) rockInstanced.instanceColor.needsUpdate = true;
  rockInstanced.computeBoundingSphere();
  scene.add(rockInstanced);

  // 5. Instanced Ambient Coral Clusters & Seaweed Blades (visual richness with low draw calls)
  const smallCoralGeo = new THREE.ConeGeometry(0.55, 1.4, 6);
  const smallCoralMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.7,
  });
  disposables.push(smallCoralGeo, smallCoralMat);
  const smallCoralCount = 120;
  const coralInst = new THREE.InstancedMesh(smallCoralGeo, smallCoralMat, smallCoralCount);
  const coralPalette = [0xf43f5e, 0xfb923c, 0xa855f7, 0x14b8a6, 0xfacc15];
  for (let i = 0; i < smallCoralCount; i++) {
    const a = rand() * Math.PI * 2;
    const d = 12 + rand() * 100;
    const cx = Math.cos(a) * d;
    const cz = Math.sin(a) * d;
    const gy = groundHeightAt(cx, cz);
    const sc = 0.7 + rand() * 1.3;
    dummy.position.set(cx, gy + sc * 0.5, cz);
    dummy.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI, (rand() - 0.5) * 0.3);
    dummy.scale.set(sc, sc * (0.9 + rand() * 0.8), sc);
    dummy.updateMatrix();
    coralInst.setMatrixAt(i, dummy.matrix);
    coralInst.setColorAt(i, tmpColor.setHex(coralPalette[i % coralPalette.length]));
  }
  coralInst.instanceMatrix.needsUpdate = true;
  if (coralInst.instanceColor) coralInst.instanceColor.needsUpdate = true;
  coralInst.computeBoundingSphere();
  scene.add(coralInst);

  // Helper to place discoverables on seabed or swimming paths
  const registerDiscoverable = (
    instanceId: string,
    specId: string,
    name: string,
    category: ObjectCategory,
    group: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    opts?: Partial<WorldDiscoverable>,
  ) => {
    group.position.set(x, y, z);
    scene.add(group);
    discoverables.push({
      instanceId,
      specId,
      name,
      category,
      group,
      basePos: new THREE.Vector3(x, y, z),
      isMoving: false,
      ...opts,
    });
  };

  // --- CREATURES (Animated) ---
  // Manta Rays (2)
  [
    { id: 'manta_1', x: -18, y: -26, z: -32, r: 22, s: 0.16 },
    { id: 'manta_2', x: 24, y: -44, z: 38, r: 26, s: 0.14 },
  ].forEach((m, idx) => {
    const ent = createMantaRayModel();
    registerDiscoverable(m.id, 'manta_ray', 'Bahaybat Manta Rayi', 'creature', ent.group, m.x, m.y, m.z, {
      isMoving: true,
      orbitRadius: m.r,
      orbitSpeed: m.s,
      orbitPhase: idx * 2.1,
      bobAmp: 2.2,
      update: ent.update,
    });
  });

  // Reef Sharks (2)
  [
    { id: 'shark_1', x: 10, y: -38, z: -48, r: 24, s: 0.25 },
    { id: 'shark_2', x: -55, y: -46, z: 18, r: 20, s: 0.28 },
  ].forEach((s, idx) => {
    const ent = createSharkModel();
    registerDiscoverable(s.id, 'reef_shark', 'Rif Akulasi', 'creature', ent.group, s.x, s.y, s.z, {
      isMoving: true,
      orbitRadius: s.r,
      orbitSpeed: s.s,
      orbitPhase: idx * 1.7,
      bobAmp: 1.5,
      update: ent.update,
    });
  });

  // Sea Turtles (2)
  [
    { id: 'turtle_1', x: -24, y: -22, z: -12, r: 14, s: 0.15 },
    { id: 'turtle_2', x: -48, y: -32, z: -40, r: 16, s: 0.13 },
  ].forEach((t, idx) => {
    const ent = createSeaTurtleModel();
    registerDiscoverable(t.id, 'sea_turtle', 'Yashil Dengiz Toshbaqasi', 'creature', ent.group, t.x, t.y, t.z, {
      isMoving: true,
      orbitRadius: t.r,
      orbitSpeed: t.s,
      orbitPhase: idx * 3.1,
      bobAmp: 1.4,
      update: ent.update,
    });
  });

  // Bioluminescent Jellyfish (3 in Twilight Zone)
  [
    { id: 'jelly_1', x: 25, y: -74, z: -20 },
    { id: 'jelly_2', x: 42, y: -88, z: 18 },
    { id: 'jelly_3', x: 12, y: -96, z: 42 },
  ].forEach((j, idx) => {
    const ent = createJellyfishModel();
    const light = new THREE.PointLight(0x22d3ee, 4, 18);
    ent.group.add(light);
    registerDiscoverable(j.id, 'moon_jellyfish', 'Biolyuminessent Meduza', 'creature', ent.group, j.x, j.y, j.z, {
      isMoving: true,
      orbitRadius: 6,
      orbitSpeed: 0.12,
      orbitPhase: idx * 2.0,
      bobAmp: 3.5,
      update: ent.update,
    });
  });

  // Deep-Sea Anglerfish (2 in Abyssal Zone)
  [
    { id: 'angler_1', x: 64, y: -124, z: 34 },
    { id: 'angler_2', x: 82, y: -118, z: -26 },
  ].forEach((a, idx) => {
    const ent = createAnglerfishModel();
    const lureLight = new THREE.PointLight(0xfbbf24, 5, 22);
    lureLight.position.set(0, 0.7, -1.6);
    ent.group.add(lureLight);
    registerDiscoverable(a.id, 'anglerfish', 'Chuqurlik Chiroqbalig‘i', 'creature', ent.group, a.x, a.y, a.z, {
      isMoving: true,
      orbitRadius: 11,
      orbitSpeed: 0.2,
      orbitPhase: idx * 2.4,
      bobAmp: 1.8,
      update: ent.update,
    });
  });

  // Reef Fish Schools (2 near spawn & reef)
  [
    { id: 'school_1', x: -12, y: -25, z: -18 },
    { id: 'school_2', x: -38, y: -36, z: 14 },
  ].forEach((sc, idx) => {
    const ent = createFishSchoolModel();
    registerDiscoverable(sc.id, 'reef_school', 'Oltin Antiaslar To‘dasi', 'creature', ent.group, sc.x, sc.y, sc.z, {
      isMoving: false,
      bobAmp: 0.8,
      orbitPhase: idx,
      update: ent.update,
    });
  });

  // --- CORAL & FLORA ---
  [
    { id: 'coral_1', x: -28, z: -24 },
    { id: 'coral_2', x: -46, z: 8 },
    { id: 'coral_3', x: -14, z: 28 },
  ].forEach((c) => {
    const lod = createBrainCoralLOD();
    const gy = groundHeightAt(c.x, c.z);
    registerDiscoverable(c.id, 'brain_coral', 'Qizil Stol Marjoni', 'flora', lod, c.x, gy, c.z);
    colliders.push({ x: c.x, y: gy + 1.2, z: c.z, radius: 2.0 });
  });

  [
    { id: 'kelp_1', x: -34, z: -8 },
    { id: 'kelp_2', x: -58, z: -26 },
    { id: 'kelp_3', x: -20, z: -48 },
  ].forEach((k) => {
    const ent = createKelpClusterModel();
    const gy = groundHeightAt(k.x, k.z);
    registerDiscoverable(k.id, 'giant_kelp', 'Ulkan Laminariya O‘rmoni', 'flora', ent.group, k.x, gy, k.z, {
      update: ent.update,
    });
  });

  // --- RELICS & GEOLOGY ---
  // Sunken Research Ship
  {
    const sx = 32;
    const sz = -10;
    const gy = groundHeightAt(sx, sz);
    const ship = createSunkenShipModel();
    registerDiscoverable('ship_1', 'sunken_ship', 'Cho‘kkan Tadqiqot Kemasi', 'relic', ship, sx, gy - 0.3, sz);
    colliders.push({ x: sx, y: gy + 2.2, z: sz, radius: 5.5 });
    colliders.push({ x: sx, y: gy + 2.0, z: sz - 5, radius: 3.4 });
  }

  // Ancient Amphorae
  {
    const ax = -22;
    const az = 48;
    const gy = groundHeightAt(ax, az);
    const amphora = createAmphoraRelicModel();
    registerDiscoverable('amphora_1', 'ancient_amphora', 'Qadimiy Amfora Majmuasi', 'relic', amphora, ax, gy, az);
    colliders.push({ x: ax, y: gy + 1.0, z: az, radius: 1.8 });
  }

  // Hydrothermal Vents (2 - also recharge submarine energy!)
  [
    { id: 'vent_1', x: 58, z: 32 },
    { id: 'vent_2', x: 84, z: -12 },
  ].forEach((v) => {
    const ent = createHydrothermalVentModel();
    const gy = groundHeightAt(v.x, v.z);
    const warmLight = new THREE.PointLight(0xf97316, 6, 26);
    warmLight.position.y = 4.2;
    ent.group.add(warmLight);
    registerDiscoverable(v.id, 'hydrothermal_vent', 'Gidrotermal Qora Tutunchi', 'geology', ent.group, v.x, gy, v.z, {
      isRechargeSource: true,
      update: ent.update,
    });
    colliders.push({ x: v.x, y: gy + 2.2, z: v.z, radius: 2.3 });
  });

  // Energy Crystals (3 - recharge submarine energy!)
  [
    { id: 'crystal_1', x: 6, z: 14 },
    { id: 'crystal_2', x: 46, z: -48 },
    { id: 'crystal_3', x: -40, z: 54 },
  ].forEach((c) => {
    const ent = createEnergyCrystalModel();
    const gy = groundHeightAt(c.x, c.z);
    const cLight = new THREE.PointLight(0x06b6d4, 5, 22);
    cLight.position.y = 1.6;
    ent.group.add(cLight);
    registerDiscoverable(c.id, 'energy_crystal', 'Kvant Gidrat Kristali', 'geology', ent.group, c.x, gy, c.z, {
      isRechargeSource: true,
      update: ent.update,
    });
    colliders.push({ x: c.x, y: gy + 1.1, z: c.z, radius: 1.6 });
  });

  // 6. Water Particles: Marine Snow + Rising Bubbles
  const snowCount = 900;
  const snowGeo = new THREE.BufferGeometry();
  const snowPositions = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowPositions[i * 3] = (Math.random() - 0.5) * 90;
    snowPositions[i * 3 + 1] = (Math.random() - 0.5) * 55;
    snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
  const snowMat = new THREE.PointsMaterial({
    map: textures.particleGlow,
    color: 0xbaf2ff,
    size: 0.42,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const marineSnow = new THREE.Points(snowGeo, snowMat);
  scene.add(marineSnow);
  disposables.push(snowGeo, snowMat);

  // Propeller / Ambient Bubbles
  const bubbleCount = 140;
  const bubbleGeo = new THREE.BufferGeometry();
  const bubblePositions = new Float32Array(bubbleCount * 3);
  for (let i = 0; i < bubbleCount; i++) {
    bubblePositions[i * 3] = (Math.random() - 0.5) * 20;
    bubblePositions[i * 3 + 1] = -Math.random() * 40;
    bubblePositions[i * 3 + 2] = (Math.random() - 0.5) * 20;
  }
  bubbleGeo.setAttribute('position', new THREE.BufferAttribute(bubblePositions, 3));
  const bubbleMat = new THREE.PointsMaterial({
    map: textures.particleGlow,
    color: 0xe0f7ff,
    size: 0.35,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const bubbles = new THREE.Points(bubbleGeo, bubbleMat);
  scene.add(bubbles);
  disposables.push(bubbleGeo, bubbleMat);

  const _tmpVec = new THREE.Vector3();

  return {
    colliders,
    discoverables,
    animatedDecor,
    marineSnow,
    bubbles,
    godRays,
    waterSurface,
    causticPlane,
    applyQuality: (quality: 'high' | 'lite') => {
      const isLite = quality === 'lite';
      godRays.forEach((ray, i) => {
        ray.visible = isLite ? i < 3 : true;
      });
      causticPlane.visible = !isLite;
      marineSnow.visible = true;
      snowMat.opacity = isLite ? 0.28 : 0.48;
      smallCoralMat.roughness = isLite ? 0.9 : 0.7;
    },
    update: (time: number, dt: number, subPos: THREE.Vector3) => {
      // Shimmer caustics & surface
      textures.causticOverlay.offset.x = (time * 0.018) % 1;
      textures.causticOverlay.offset.y = (time * 0.012) % 1;
      waterSurface.position.y = Math.sin(time * 0.8) * 0.25;

      // Sway god rays softly
      godRays.forEach((ray, idx) => {
        if (!ray.visible) return;
        ray.rotation.z = 0.16 + Math.sin(time * 0.35 + idx) * 0.03;
      });

      // Keep marine snow centered around submarine
      marineSnow.position.set(
        Math.round(subPos.x / 20) * 20,
        Math.round(subPos.y / 20) * 20,
        Math.round(subPos.z / 20) * 20,
      );
      marineSnow.position.y = Math.min(marineSnow.position.y, -26);

      // Float bubbles upward near submarine
      const bAttr = bubbleGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < bubbleCount; i++) {
        let bx = bAttr.getX(i);
        let by = bAttr.getY(i) + dt * (2.6 + (i % 4) * 0.5);
        let bz = bAttr.getZ(i);
        if (by > -1 || by < subPos.y - 25) {
          bx = subPos.x + (Math.random() - 0.5) * 18;
          by = subPos.y - 2 - Math.random() * 14;
          bz = subPos.z + (Math.random() - 0.5) * 18;
        }
        bAttr.setXYZ(i, bx, by, bz);
      }
      bAttr.needsUpdate = true;

      // Update animated discoverables & orbits
      for (let i = 0; i < discoverables.length; i++) {
        const d = discoverables[i];
        if (d.update) d.update(time, dt);
        if (d.isMoving && d.orbitRadius && d.orbitSpeed) {
          const angle = time * d.orbitSpeed + (d.orbitPhase ?? 0);
          const nx = d.basePos.x + Math.cos(angle) * d.orbitRadius;
          const nz = d.basePos.z + Math.sin(angle) * d.orbitRadius;
          const ny =
            d.basePos.y +
            Math.sin(time * 0.9 + (d.orbitPhase ?? 0)) * (d.bobAmp ?? 1.2);

          // Orient along tangent
          _tmpVec.set(
            d.basePos.x + Math.cos(angle + 0.05) * d.orbitRadius,
            ny,
            d.basePos.z + Math.sin(angle + 0.05) * d.orbitRadius,
          );
          d.group.position.set(nx, ny, nz);
          d.group.lookAt(_tmpVec);
        } else if (d.bobAmp) {
          d.group.position.y =
            d.basePos.y + Math.sin(time * 1.1 + (d.orbitPhase ?? 0)) * d.bobAmp;
        }
      }

      for (let i = 0; i < animatedDecor.length; i++) {
        animatedDecor[i].update(time, dt);
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
