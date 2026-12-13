import * as THREE from 'three';
import { ProceduralTextures } from './textures';

export interface SubmarineAssembly {
  root: THREE.Group;
  propeller: THREE.Group;
  spotlightLeft: THREE.SpotLight;
  spotlightRight: THREE.SpotLight;
  cockpitFrame: THREE.Group;
  hullMeshes: THREE.Object3D[];
}

export function createSubmarineModel(
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
): SubmarineAssembly {
  const root = new THREE.Group();

  const yellowHullMat = new THREE.MeshStandardMaterial({
    map: textures.hullPanels,
    color: 0xfacc15,
    roughness: 0.32,
    metalness: 0.35,
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.52,
    metalness: 0.85,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.25,
    metalness: 0.92,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xa5f3fc,
    roughness: 0.06,
    metalness: 0.05,
    transmission: isSoftwareGl ? 0 : 0.82,
    transparent: true,
    opacity: isSoftwareGl ? 0.38 : 0.92,
    ior: 1.52,
    thickness: 0.6,
    clearcoat: 1.0,
    depthWrite: false,
  });

  const glowCyanMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });

  const hullMeshes: THREE.Object3D[] = [];

  // 1. Primary torpedo hull via LatheGeometry (aligned along Z axis, nose at -Z)
  const hullProfile = [
    new THREE.Vector2(0.01, -2.5),
    new THREE.Vector2(0.55, -2.2),
    new THREE.Vector2(1.05, -1.55),
    new THREE.Vector2(1.22, -0.6),
    new THREE.Vector2(1.22, 0.85),
    new THREE.Vector2(1.02, 1.75),
    new THREE.Vector2(0.58, 2.55),
    new THREE.Vector2(0.22, 2.85),
    new THREE.Vector2(0.01, 2.9),
  ];
  const hullGeo = new THREE.LatheGeometry(hullProfile, 28);
  hullGeo.rotateX(Math.PI / 2);
  const mainHull = new THREE.Mesh(hullGeo, yellowHullMat);
  mainHull.castShadow = !isSoftwareGl;
  mainHull.receiveShadow = true;
  root.add(mainHull);
  hullMeshes.push(mainHull);

  // 2. Reinforced pressure structural rings
  [-1.25, 0.0, 1.25].forEach((zPos, idx) => {
    const ringRadius = idx === 2 ? 1.1 : 1.24;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(ringRadius, 0.065, 12, 32),
      darkSteelMat,
    );
    ring.position.z = zPos;
    root.add(ring);
  });

  // 3. Lower ventral keel sled (skid rails)
  const keelGeo = new THREE.BoxGeometry(0.95, 0.22, 3.1);
  const keel = new THREE.Mesh(keelGeo, darkSteelMat);
  keel.position.set(0, -1.16, 0.15);
  root.add(keel);
  hullMeshes.push(keel);

  // 4. Conning tower (extruded streamlined fin)
  const towerShape = new THREE.Shape();
  towerShape.moveTo(-0.75, -0.32);
  towerShape.quadraticCurveTo(-0.95, 0, -0.75, 0.32);
  towerShape.lineTo(0.85, 0.22);
  towerShape.quadraticCurveTo(1.05, 0, 0.85, -0.22);
  towerShape.closePath();

  const towerGeo = new THREE.ExtrudeGeometry(towerShape, {
    depth: 0.92,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  towerGeo.rotateX(-Math.PI / 2);
  towerGeo.rotateY(Math.PI / 2);
  const tower = new THREE.Mesh(towerGeo, darkSteelMat);
  tower.position.set(0, 1.0, 0.15);
  tower.castShadow = !isSoftwareGl;
  root.add(tower);
  hullMeshes.push(tower);

  // 5. Dorsal mast & sonar beacon
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.075, 0.8, 12),
    brassMat,
  );
  mast.position.set(0, 2.25, 0.2);
  root.add(mast);

  const beaconTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 12, 12),
    glowCyanMat,
  );
  beaconTip.position.set(0, 2.68, 0.2);
  root.add(beaconTip);

  // 6. Forward armored observation dome (acrylic canopy)
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 24, 20, 0, Math.PI * 2, 0, Math.PI * 0.65),
    glassMat,
  );
  canopy.rotation.x = -Math.PI / 2;
  canopy.position.set(0, 0.08, -1.78);
  canopy.renderOrder = 2;
  root.add(canopy);

  // Interior pilot seat & illuminated console (visible through dome)
  const pilotSeat = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.6, 0.5),
    darkSteelMat,
  );
  pilotSeat.position.set(0, -0.1, -1.55);
  root.add(pilotSeat);

  const interiorDash = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.24, 0.3),
    glowCyanMat,
  );
  interiorDash.position.set(0, -0.15, -2.02);
  root.add(interiorDash);

  // 7. Twin side thruster pods + diving planes
  [-1.38, 1.38].forEach((xSide) => {
    const pod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.24, 1.6, 16),
      darkSteelMat,
    );
    pod.rotation.x = Math.PI / 2;
    pod.position.set(xSide, -0.15, 0.3);
    root.add(pod);

    const podAccent = new THREE.Mesh(
      new THREE.TorusGeometry(0.27, 0.04, 10, 20),
      brassMat,
    );
    podAccent.position.set(xSide, -0.15, -0.45);
    root.add(podAccent);

    // Diving fin
    const fin = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.07, 0.55),
      yellowHullMat,
    );
    fin.position.set(xSide * 1.12, 0.02, -0.55);
    fin.rotation.z = xSide > 0 ? -0.1 : 0.1;
    root.add(fin);
  });

  // 8. Rear cruciform tail stabilizers + propeller shroud
  const vStabilizer = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 1.75, 0.65),
    yellowHullMat,
  );
  vStabilizer.position.set(0, 0, 2.35);
  root.add(vStabilizer);

  const hStabilizer = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.08, 0.65),
    yellowHullMat,
  );
  hStabilizer.position.set(0, 0, 2.35);
  root.add(hStabilizer);

  const shroud = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.08, 12, 24),
    darkSteelMat,
  );
  shroud.position.set(0, 0, 2.86);
  root.add(shroud);

  // 9. 5-Blade brass propeller
  const propeller = new THREE.Group();
  propeller.position.set(0, 0, 2.95);
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.1, 0.28, 14),
    brassMat,
  );
  hub.rotation.x = Math.PI / 2;
  propeller.add(hub);

  for (let i = 0; i < 5; i++) {
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.44, 0.04),
      brassMat,
    );
    const angle = (i / 5) * Math.PI * 2;
    blade.position.set(Math.cos(angle) * 0.26, Math.sin(angle) * 0.26, 0);
    blade.rotation.z = angle + Math.PI / 2;
    blade.rotation.x = 0.42;
    propeller.add(blade);
  }
  root.add(propeller);

  // 10. Forward Dual Spotlights
  const spotlightLeft = new THREE.SpotLight(
    0xe0f7ff,
    24,
    58,
    Math.PI / 4.8,
    0.55,
    1.35,
  );
  spotlightLeft.position.set(-0.65, -0.2, -2.25);
  spotlightLeft.target.position.set(-0.65, -0.5, -18);
  root.add(spotlightLeft);
  root.add(spotlightLeft.target);

  const spotlightRight = new THREE.SpotLight(
    0xe0f7ff,
    24,
    58,
    Math.PI / 4.8,
    0.55,
    1.35,
  );
  spotlightRight.position.set(0.65, -0.2, -2.25);
  spotlightRight.target.position.set(0.65, -0.5, -18);
  root.add(spotlightRight);
  root.add(spotlightRight.target);

  // Headlight emissive lenses
  [-0.65, 0.65].forEach((x) => {
    const lamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.15, 14),
      new THREE.MeshBasicMaterial({ color: 0xe0f7ff }),
    );
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(x, -0.2, -2.25);
    root.add(lamp);
  });

  // 11. Cockpit Interior Frame (shown only when cameraMode === 'cockpit')
  const cockpitFrame = new THREE.Group();
  cockpitFrame.visible = false;
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.45,
    metalness: 0.85,
  });
  const archLeft = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.05, 8, 24, Math.PI * 0.7),
    frameMat,
  );
  archLeft.rotation.y = Math.PI / 2;
  archLeft.position.set(-0.65, 0.05, -2.1);
  cockpitFrame.add(archLeft);

  const archRight = archLeft.clone();
  archRight.position.set(0.65, 0.05, -2.1);
  cockpitFrame.add(archRight);

  const consoleDesk = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.25, 0.45),
    frameMat,
  );
  consoleDesk.position.set(0, -0.62, -2.6);
  cockpitFrame.add(consoleDesk);

  // Illuminated cockpit monitor strips
  [-0.42, 0, 0.42].forEach((xPos, idx) => {
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.12),
      new THREE.MeshBasicMaterial({
        color: idx === 1 ? 0xf59e0b : 0x06b6d4,
      }),
    );
    strip.position.set(xPos, -0.49, -2.42);
    strip.rotation.x = -Math.PI / 4;
    cockpitFrame.add(strip);
  });

  root.add(cockpitFrame);

  return {
    root,
    propeller,
    spotlightLeft,
    spotlightRight,
    cockpitFrame,
    hullMeshes,
  };
}

export interface AnimatedEntity {
  group: THREE.Group;
  update: (time: number, dt: number) => void;
}

export function createMantaRayModel(): AnimatedEntity {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x0f2942,
    roughness: 0.35,
    metalness: 0.2,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: 0xcffafe,
    emissive: 0x0891b2,
    emissiveIntensity: 0.35,
    roughness: 0.5,
  });

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.85, 18, 12),
    bodyMat,
  );
  core.scale.set(1.3, 0.32, 1.5);
  group.add(core);

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.8);
  wingShape.quadraticCurveTo(1.8, 0.6, 3.2, -0.35);
  wingShape.quadraticCurveTo(1.7, -0.8, 0, -1.0);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.04,
  });
  wingGeo.rotateX(Math.PI / 2);

  const rightWing = new THREE.Mesh(wingGeo, bodyMat);
  rightWing.position.set(0.35, 0.04, 0);
  group.add(rightWing);

  const leftWing = new THREE.Mesh(wingGeo, bodyMat);
  leftWing.scale.x = -1;
  leftWing.position.set(-0.35, 0.04, 0);
  group.add(leftWing);

  const bellySpot = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 12, 10),
    bellyMat,
  );
  bellySpot.scale.set(1.1, 0.18, 1.1);
  bellySpot.position.y = -0.15;
  group.add(bellySpot);

  const tail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.07, 2.8, 8),
    bodyMat,
  );
  tail.rotation.x = Math.PI / 2;
  tail.position.z = 2.0;
  group.add(tail);

  return {
    group,
    update: (time: number) => {
      const flap = Math.sin(time * 2.2) * 0.24;
      rightWing.rotation.z = flap;
      leftWing.rotation.z = -flap;
      tail.rotation.y = Math.sin(time * 2.2 - 0.6) * 0.14;
    },
  };
}

export function createSharkModel(): AnimatedEntity {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.35,
    metalness: 0.25,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.55,
  });

  const profile = [
    new THREE.Vector2(0.01, -2.2),
    new THREE.Vector2(0.38, -1.5),
    new THREE.Vector2(0.62, -0.4),
    new THREE.Vector2(0.45, 0.85),
    new THREE.Vector2(0.18, 1.8),
    new THREE.Vector2(0.08, 2.2),
  ];
  const bodyGeo = new THREE.LatheGeometry(profile, 18);
  bodyGeo.rotateX(Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, skinMat);
  group.add(body);

  const belly = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 14, 10),
    bellyMat,
  );
  belly.scale.set(0.85, 0.55, 2.5);
  belly.position.set(0, -0.16, -0.2);
  group.add(belly);

  const dorsal = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.95, 4),
    skinMat,
  );
  dorsal.position.set(0, 0.72, -0.15);
  dorsal.rotation.x = -0.3;
  group.add(dorsal);

  [-1, 1].forEach((side) => {
    const pec = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.06, 0.42),
      skinMat,
    );
    pec.position.set(side * 0.72, -0.18, -0.45);
    pec.rotation.z = side * -0.28;
    pec.rotation.y = side * -0.35;
    group.add(pec);
  });

  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0, 1.9);
  const upperTail = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 1.15, 0.48),
    skinMat,
  );
  upperTail.position.set(0, 0.3, 0.25);
  upperTail.rotation.x = -0.45;
  tailGroup.add(upperTail);
  const lowerTail = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.65, 0.35),
    skinMat,
  );
  lowerTail.position.set(0, -0.2, 0.2);
  lowerTail.rotation.x = 0.5;
  tailGroup.add(lowerTail);
  group.add(tailGroup);

  return {
    group,
    update: (time: number) => {
      tailGroup.rotation.y = Math.sin(time * 4.5) * 0.32;
      group.rotation.y = Math.sin(time * 4.5) * 0.04;
    },
  };
}

export function createSeaTurtleModel(): AnimatedEntity {
  const group = new THREE.Group();
  const shellMat = new THREE.MeshStandardMaterial({
    color: 0x065f46,
    roughness: 0.45,
    metalness: 0.15,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    roughness: 0.6,
  });

  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(0.85, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    shellMat,
  );
  shell.scale.set(0.95, 0.58, 1.25);
  group.add(shell);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.78, 0.09, 8, 20),
    skinMat,
  );
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(0.95, 1.25, 1);
  group.add(rim);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 12, 12),
    skinMat,
  );
  head.scale.set(0.85, 0.85, 1.25);
  head.position.set(0, 0.06, -1.15);
  group.add(head);

  const flippers: THREE.Mesh[] = [];
  [
    [-0.78, -0.45],
    [0.78, -0.45],
    [-0.65, 0.68],
    [0.65, 0.68],
  ].forEach(([x, z], idx) => {
    const fl = new THREE.Mesh(
      new THREE.BoxGeometry(idx < 2 ? 0.95 : 0.55, 0.06, 0.34),
      skinMat,
    );
    fl.position.set(x, -0.05, z);
    fl.rotation.y = x < 0 ? 0.35 : -0.35;
    group.add(fl);
    flippers.push(fl);
  });

  return {
    group,
    update: (time: number) => {
      const f = Math.sin(time * 3.0) * 0.35;
      flippers[0].rotation.z = -f;
      flippers[1].rotation.z = f;
      flippers[2].rotation.z = -f * 0.5;
      flippers[3].rotation.z = f * 0.5;
    },
  };
}

export function createJellyfishModel(): AnimatedEntity {
  const group = new THREE.Group();
  const bellMat = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.2,
    transparent: true,
    opacity: 0.72,
    roughness: 0.15,
    side: THREE.DoubleSide,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0xec4899,
    emissiveIntensity: 1.4,
    roughness: 0.3,
  });

  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.6),
    bellMat,
  );
  group.add(bell);

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.35, 12, 12),
    coreMat,
  );
  core.position.y = 0.25;
  group.add(core);

  const tentacles: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const t = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.008, 2.2, 6),
      bellMat,
    );
    t.position.set(Math.cos(a) * 0.45, -1.0, Math.sin(a) * 0.45);
    group.add(t);
    tentacles.push(t);
  }

  return {
    group,
    update: (time: number) => {
      const pulse = Math.sin(time * 2.8);
      bell.scale.set(1 + pulse * 0.12, 1 - pulse * 0.14, 1 + pulse * 0.12);
      tentacles.forEach((t, idx) => {
        t.rotation.x = Math.sin(time * 2.5 + idx) * 0.18;
        t.rotation.z = Math.cos(time * 2.1 + idx) * 0.18;
      });
    },
  };
}

export function createAnglerfishModel(): AnimatedEntity {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x312e81,
    roughness: 0.6,
    metalness: 0.15,
  });
  const lureMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.5,
  });

  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.92, 18, 16),
    bodyMat,
  );
  body.scale.set(0.95, 0.9, 1.25);
  group.add(body);

  // Lower jaw & teeth
  const jaw = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.25, 0.65),
    bodyMat,
  );
  jaw.position.set(0, -0.38, -0.82);
  jaw.rotation.x = 0.22;
  group.add(jaw);

  const toothMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.2,
  });
  for (let i = -2; i <= 2; i++) {
    const tooth = new THREE.Mesh(
      new THREE.ConeGeometry(0.045, 0.2, 6),
      toothMat,
    );
    tooth.position.set(i * 0.16, -0.2, -1.05);
    group.add(tooth);
  }

  // Curved glowing lure stalk
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.65, -0.3),
    new THREE.Vector3(0, 1.25, -0.95),
    new THREE.Vector3(0, 0.72, -1.55),
  ]);
  const stalk = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 14, 0.035, 8, false),
    bodyMat,
  );
  group.add(stalk);

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 12),
    lureMat,
  );
  bulb.position.set(0, 0.7, -1.55);
  group.add(bulb);

  const tail = new THREE.Mesh(
    new THREE.ConeGeometry(0.45, 0.85, 4),
    bodyMat,
  );
  tail.rotation.x = -Math.PI / 2;
  tail.position.set(0, 0, 1.35);
  group.add(tail);

  return {
    group,
    update: (time: number) => {
      tail.rotation.y = Math.sin(time * 4.0) * 0.35;
      bulb.scale.setScalar(1 + Math.sin(time * 5.0) * 0.15);
    },
  };
}

export function createFishSchoolModel(): AnimatedEntity {
  const group = new THREE.Group();
  const fishMat = new THREE.MeshStandardMaterial({
    color: 0xfb923c,
    emissive: 0xea580c,
    emissiveIntensity: 0.25,
    roughness: 0.3,
  });
  const fishBodyGeo = new THREE.ConeGeometry(0.16, 0.55, 6);
  fishBodyGeo.rotateX(-Math.PI / 2);

  const fishes: { mesh: THREE.Group; radius: number; speed: number; phase: number; yOff: number }[] = [];
  for (let i = 0; i < 12; i++) {
    const fg = new THREE.Group();
    const b = new THREE.Mesh(fishBodyGeo, fishMat);
    const t = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.22, 0.16),
      fishMat,
    );
    t.position.z = 0.28;
    fg.add(b, t);
    group.add(fg);
    fishes.push({
      mesh: fg,
      radius: 1.1 + (i % 4) * 0.65,
      speed: 1.1 + (i % 3) * 0.35,
      phase: (i / 12) * Math.PI * 2,
      yOff: ((i % 5) - 2) * 0.38,
    });
  }

  return {
    group,
    update: (time: number) => {
      fishes.forEach((f) => {
        const a = time * f.speed + f.phase;
        f.mesh.position.set(
          Math.cos(a) * f.radius,
          f.yOff + Math.sin(time * 2 + f.phase) * 0.2,
          Math.sin(a) * f.radius,
        );
        f.mesh.rotation.y = -a;
      });
    },
  };
}

export function createBrainCoralLOD(): THREE.LOD {
  const lod = new THREE.LOD();

  const coralMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    roughness: 0.68,
    metalness: 0.05,
  });
  const rockBaseMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.9,
  });

  // High detail group
  const high = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.5, 0.9, 10),
    rockBaseMat,
  );
  base.position.y = 0.45;
  high.add(base);

  for (let i = 0; i < 5; i++) {
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1 - i * 0.15, 0.6, 0.22, 16),
      coralMat,
    );
    const a = (i / 5) * Math.PI * 2;
    disc.position.set(Math.cos(a) * 0.55, 0.8 + i * 0.25, Math.sin(a) * 0.55);
    disc.rotation.x = (Math.random() - 0.5) * 0.2;
    high.add(disc);
  }
  lod.addLevel(high, 0);

  // Low detail group for far distance
  const low = new THREE.Group();
  const simple = new THREE.Mesh(
    new THREE.DodecahedronGeometry(1.5, 0),
    coralMat,
  );
  simple.position.y = 1.0;
  low.add(simple);
  lod.addLevel(low, 65);

  return lod;
}

export function createKelpClusterModel(): AnimatedEntity {
  const group = new THREE.Group();
  const kelpMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  const stalks: THREE.Group[] = [];

  for (let i = 0; i < 6; i++) {
    const stalkGroup = new THREE.Group();
    const angle = (i / 6) * Math.PI * 2;
    const dist = 0.4 + (i % 2) * 0.55;
    stalkGroup.position.set(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);

    const h = 4.5 + (i % 3) * 1.4;
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.09, h, 7),
      kelpMat,
    );
    stem.position.y = h / 2;
    stalkGroup.add(stem);

    for (let l = 1; l <= 4; l++) {
      const leaf = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.2, 0.04),
        kelpMat,
      );
      leaf.position.set(l % 2 === 0 ? 0.28 : -0.28, l * (h / 5), 0);
      leaf.rotation.z = l % 2 === 0 ? 0.4 : -0.4;
      stalkGroup.add(leaf);
    }

    group.add(stalkGroup);
    stalks.push(stalkGroup);
  }

  return {
    group,
    update: (time: number) => {
      stalks.forEach((s, i) => {
        s.rotation.z = Math.sin(time * 1.4 + i) * 0.1;
        s.rotation.x = Math.cos(time * 1.1 + i) * 0.07;
      });
    },
  };
}

export function createSunkenShipModel(): THREE.Group {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x78350f,
    roughness: 0.85,
    metalness: 0.35,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.78,
    metalness: 0.45,
  });
  const mossMat = new THREE.MeshStandardMaterial({
    color: 0x059669,
    roughness: 0.9,
  });

  // Main ship hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.5, 11.5), hullMat);
  hull.position.y = 1.25;
  group.add(hull);

  // Tapered bow
  const bow = new THREE.Mesh(new THREE.ConeGeometry(2.4, 4.2, 4), hullMat);
  bow.rotation.x = -Math.PI / 2;
  bow.rotation.z = Math.PI / 4;
  bow.scale.set(1.2, 1, 0.85);
  bow.position.set(0, 1.35, -7.2);
  group.add(bow);

  // Bridge cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.2, 3.2), deckMat);
  cabin.position.set(0, 3.4, 1.5);
  group.add(cabin);

  // Tilted mast & crow's nest
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.22, 6.2, 10),
    deckMat,
  );
  mast.position.set(0.2, 5.2, -1.6);
  mast.rotation.z = 0.24;
  group.add(mast);

  // Encrusted coral/moss patches
  const patch1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 0), mossMat);
  patch1.position.set(-1.7, 2.3, -2.5);
  group.add(patch1);

  const patch2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), mossMat);
  patch2.position.set(1.5, 2.5, 2.6);
  group.add(patch2);

  group.rotation.z = -0.16;
  group.rotation.x = 0.08;
  return group;
}

export function createAmphoraRelicModel(): THREE.Group {
  const group = new THREE.Group();
  const clayMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    roughness: 0.78,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.25,
    metalness: 0.9,
    emissive: 0x78350f,
    emissiveIntensity: 0.35,
  });

  const amphoraProfile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.22, 0.1),
    new THREE.Vector2(0.45, 0.6),
    new THREE.Vector2(0.32, 1.15),
    new THREE.Vector2(0.16, 1.45),
    new THREE.Vector2(0.24, 1.6),
  ];
  const amphoraGeo = new THREE.LatheGeometry(amphoraProfile, 16);

  [
    [0, 0, 0, 0.15, 0.1],
    [-0.95, 0, 0.55, -0.45, 0.8],
    [0.9, 0, -0.45, 0.3, -0.5],
  ].forEach(([x, y, z, rz, rx]) => {
    const jar = new THREE.Mesh(amphoraGeo, clayMat);
    jar.position.set(x, y, z);
    jar.rotation.z = rz;
    jar.rotation.x = rx;
    group.add(jar);
  });

  // Golden astrolabe ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 10, 24), goldMat);
  ring.position.set(0.2, 0.55, 0.85);
  ring.rotation.x = 0.4;
  group.add(ring);

  return group;
}

export function createHydrothermalVentModel(): AnimatedEntity {
  const group = new THREE.Group();
  const basaltMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.92,
  });
  const magmaMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 2.2,
    roughness: 0.4,
  });

  const chimney = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 1.8, 3.8, 12),
    basaltMat,
  );
  chimney.position.y = 1.9;
  group.add(chimney);

  const sideChimney = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 1.0, 2.4, 10),
    basaltMat,
  );
  sideChimney.position.set(1.3, 1.2, 0.6);
  group.add(sideChimney);

  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.55, 0.25, 12),
    magmaMat,
  );
  core.position.y = 3.72;
  group.add(core);

  // Rising thermal plume spheres
  const bubbles: THREE.Mesh[] = [];
  const plumeMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.9,
    transparent: true,
    opacity: 0.55,
  });
  for (let i = 0; i < 8; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), plumeMat);
    b.position.set((Math.random() - 0.5) * 0.4, 4.0 + i * 0.75, (Math.random() - 0.5) * 0.4);
    group.add(b);
    bubbles.push(b);
  }

  return {
    group,
    update: (time: number) => {
      bubbles.forEach((b, idx) => {
        const yCycle = ((time * 1.8 + idx * 0.7) % 5.5);
        b.position.y = 3.9 + yCycle;
        const s = 0.6 + (yCycle / 5.5) * 0.9;
        b.scale.setScalar(s);
      });
    },
  };
}

export function createEnergyCrystalModel(): AnimatedEntity {
  const group = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.9,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.5,
    roughness: 0.12,
    metalness: 0.3,
  });

  const base = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 0), rockMat);
  base.scale.set(1.2, 0.55, 1.2);
  base.position.y = 0.35;
  group.add(base);

  const shards: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const shard = new THREE.Mesh(
      new THREE.ConeGeometry(0.26, 1.7 + (i % 2) * 0.6, 5),
      crystalMat,
    );
    const a = (i / 5) * Math.PI * 2;
    shard.position.set(Math.cos(a) * 0.4, 1.1, Math.sin(a) * 0.4);
    shard.rotation.z = Math.cos(a) * 0.25;
    shard.rotation.x = Math.sin(a) * 0.25;
    group.add(shard);
    shards.push(shard);
  }

  return {
    group,
    update: (time: number) => {
      crystalMat.emissiveIntensity = 1.25 + Math.sin(time * 3.0) * 0.45;
    },
  };
}
