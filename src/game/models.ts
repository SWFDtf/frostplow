import * as THREE from 'three';
import type { BuildingFootprint, PowerUpType } from './types';
import type { ProceduralTextures } from './textures';

export interface TruckVisual {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  bladeGroup: THREE.Group;
  beaconGroup: THREE.Group;
  turboFlameLeft: THREE.Mesh;
  turboFlameRight: THREE.Mesh;
  wheels: THREE.Object3D[];
  setBladeWidth: (width: number) => void;
  setPaintColor: (hex: number) => void;
  setMegaGlow: (active: boolean) => void;
}

export interface HelperVisual {
  root: THREE.Group;
  beaconGroup: THREE.Group;
  wheels: THREE.Object3D[];
}

function createCurvedBladeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.08, 0);
  shape.quadraticCurveTo(0.18, 0.32, 0.02, 0.72);
  shape.lineTo(-0.12, 0.72);
  shape.quadraticCurveTo(0.04, 0.34, -0.2, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.0,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
    steps: 1,
  });
  geo.center();
  // Rotate so extruded length runs along X and concave scoop faces -Z (forward)
  geo.rotateY(Math.PI / 2);
  return geo;
}

function createWheel(
  radius: number,
  width: number,
  tireMat: THREE.Material,
  rimMat: THREE.Material,
): THREE.Group {
  const wheel = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wheel.add(tire);

  const rimGeo = new THREE.CylinderGeometry(
    radius * 0.56,
    radius * 0.56,
    width + 0.03,
    12,
  );
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  wheel.add(rim);

  // Lug bar so wheel rotation is visibly readable
  const barGeo = new THREE.BoxGeometry(width + 0.05, radius * 0.85, 0.08);
  const bar = new THREE.Mesh(barGeo, tireMat);
  wheel.add(bar);

  return wheel;
}

export function createSnowplowTruck(
  textures: ProceduralTextures,
  castShadow: boolean,
): TruckVisual {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Soft contact shadow directly under truck (y = 0.018 above road)
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.6), shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.018;
  root.add(shadowMesh);

  // Warm golden headlight beam pool on road ahead of the plow
  const beamMat = new THREE.MeshBasicMaterial({
    map: textures.warmGlow,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beamMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 5.2), beamMat);
  beamMesh.rotation.x = -Math.PI / 2;
  beamMesh.position.set(0, 0.024, -3.4);
  root.add(beamMesh);

  // Materials with strong roughness/metalness contrast
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x262c36,
    roughness: 0.5,
    metalness: 0.65,
  });
  const cabMat = new THREE.MeshStandardMaterial({
    color: 0xc83e31, // warm crimson alpine plow
    roughness: 0.36,
    metalness: 0.18,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1e324a,
    roughness: 0.1,
    metalness: 0.35,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x8f6239,
    roughness: 0.82,
    metalness: 0.04,
  });
  const saltMat = new THREE.MeshStandardMaterial({
    color: 0xf7e4ba,
    roughness: 0.65,
    metalness: 0.08,
    emissive: 0x4a3412,
    emissiveIntensity: 0.18,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd9e1ea,
    roughness: 0.18,
    metalness: 0.9,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1d2026,
    roughness: 0.9,
    metalness: 0.05,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d4,
    emissive: 0xffd27a,
    emissiveIntensity: 2.1,
    roughness: 0.2,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff453a,
    emissive: 0xd9261c,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xffb020,
    emissive: 0xff9800,
    emissiveIntensity: 2.2,
    roughness: 0.18,
  });
  const bladeSteelMat = new THREE.MeshStandardMaterial({
    color: 0xe6a825,
    roughness: 0.34,
    metalness: 0.58,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: textures.hazardStripe,
    color: 0xffffff,
    roughness: 0.45,
    metalness: 0.2,
  });

  // 1. Heavy chassis rail
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.28, 3.0), chassisMat);
  chassis.position.set(0, 0.52, 0.08);
  chassis.castShadow = castShadow;
  chassis.receiveShadow = true;
  bodyPivot.add(chassis);

  // 2. Front hood & radiator grille (faces -Z)
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.54, 0.88), cabMat);
  hood.position.set(0, 0.9, -0.82);
  hood.castShadow = castShadow;
  bodyPivot.add(hood);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.36, 0.08), chromeMat);
  grille.position.set(0, 0.88, -1.27);
  bodyPivot.add(grille);

  // 3. Main cab body + rounded roof cap
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.98, 1.15), cabMat);
  cab.position.set(0, 1.15, -0.02);
  cab.castShadow = castShadow;
  bodyPivot.add(cab);

  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.14, 1.05), cabMat);
  roofCap.position.set(0, 1.7, -0.02);
  bodyPivot.add(roofCap);

  // 4. Glossy windshield & side windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.44, 0.12), glassMat);
  windshield.position.set(0, 1.32, -0.57);
  windshield.rotation.x = -0.14;
  bodyPivot.add(windshield);

  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.38, 0.72), glassMat);
  sideGlass.position.set(0, 1.32, 0.02);
  bodyPivot.add(sideGlass);

  // 5. Timber flatbed + heated salt hopper
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.42, 1.24), woodMat);
  bed.position.set(0, 0.88, 1.04);
  bed.castShadow = castShadow;
  bodyPivot.add(bed);

  const saltMound = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.42, 7), saltMat);
  saltMound.position.set(0, 1.24, 1.06);
  saltMound.scale.set(1.05, 0.85, 1.15);
  bodyPivot.add(saltMound);

  // 6. Chrome vertical exhaust stack
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.05, 8), chromeMat);
  exhaust.position.set(0.76, 1.25, 0.48);
  bodyPivot.add(exhaust);

  // 7. Twin warm headlights & tail lights
  const hlGeo = new THREE.BoxGeometry(0.22, 0.16, 0.08);
  const hlLeft = new THREE.Mesh(hlGeo, headlightMat);
  hlLeft.position.set(-0.5, 0.88, -1.27);
  const hlRight = new THREE.Mesh(hlGeo, headlightMat);
  hlRight.position.set(0.5, 0.88, -1.27);
  bodyPivot.add(hlLeft, hlRight);

  const tlLeft = new THREE.Mesh(hlGeo, taillightMat);
  tlLeft.position.set(-0.56, 0.72, 1.66);
  const tlRight = new THREE.Mesh(hlGeo, taillightMat);
  tlRight.position.set(0.56, 0.72, 1.66);
  bodyPivot.add(tlLeft, tlRight);

  // 8. Rotating amber roof beacon
  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(0, 1.84, -0.02);
  const beaconBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.18, 0.1, 10),
    chassisMat,
  );
  const beaconDome = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.2, 10),
    beaconMat,
  );
  beaconDome.position.y = 0.14;
  beaconGroup.add(beaconBase, beaconDome);
  bodyPivot.add(beaconGroup);

  // 9. Turbo boost exhaust glow cones (hidden when not boosting)
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xffb347,
    transparent: true,
    opacity: 0.85,
  });
  const flameGeo = new THREE.ConeGeometry(0.18, 0.85, 8);
  flameGeo.rotateX(Math.PI / 2);
  const turboFlameLeft = new THREE.Mesh(flameGeo, flameMat);
  turboFlameLeft.position.set(-0.4, 0.5, 1.98);
  turboFlameLeft.visible = false;
  const turboFlameRight = new THREE.Mesh(flameGeo, flameMat);
  turboFlameRight.position.set(0.4, 0.5, 1.98);
  turboFlameRight.visible = false;
  bodyPivot.add(turboFlameLeft, turboFlameRight);

  // 10. Curved snowplow blade + hydraulic arms (scales with Blade upgrade!)
  const bladeGroup = new THREE.Group();
  bladeGroup.position.set(0, 0.42, -1.78);
  // Slight snow-deflecting angle
  bladeGroup.rotation.y = 0.14;

  const bladeScoop = new THREE.Mesh(createCurvedBladeGeometry(), bladeSteelMat);
  bladeScoop.castShadow = castShadow;
  bladeScoop.scale.set(2.3, 1.0, 1.0);
  bladeGroup.add(bladeScoop);

  const hazardBar = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.14, 0.14), hazardMat);
  hazardBar.position.set(0, 0.42, -0.02);
  bladeGroup.add(hazardBar);

  // Push arms linking chassis to blade
  const armGeo = new THREE.BoxGeometry(0.12, 0.12, 0.72);
  const armLeft = new THREE.Mesh(armGeo, chassisMat);
  armLeft.position.set(-0.48, -0.05, 0.34);
  const armRight = new THREE.Mesh(armGeo, chassisMat);
  armRight.position.set(0.48, -0.05, 0.34);
  bladeGroup.add(armLeft, armRight);

  bodyPivot.add(bladeGroup);

  // 11. Four chunky off-road wheels
  const wheels: THREE.Object3D[] = [];
  const wheelCoords: Array<[number, number, number]> = [
    [-0.84, 0.42, -0.82],
    [0.84, 0.42, -0.82],
    [-0.84, 0.42, 0.92],
    [0.84, 0.42, 0.92],
  ];
  for (const [wx, wy, wz] of wheelCoords) {
    const wheel = createWheel(0.42, 0.28, tireMat, chromeMat);
    wheel.position.set(wx, wy, wz);
    root.add(wheel);
    wheels.push(wheel);
  }

  return {
    root,
    bodyPivot,
    bladeGroup,
    beaconGroup,
    turboFlameLeft,
    turboFlameRight,
    wheels,
    setBladeWidth: (width: number) => {
      bladeScoop.scale.x = width;
      hazardBar.scale.x = width / 2.3;
    },
    setPaintColor: (hex: number) => {
      cabMat.color.setHex(hex);
    },
    setMegaGlow: (active: boolean) => {
      bladeSteelMat.emissive.setHex(active ? 0xd98a12 : 0x000000);
      bladeSteelMat.emissiveIntensity = active ? 0.65 : 0;
    },
  };
}

export function createHelperPlow(
  helperIndex: number,
  textures: ProceduralTextures,
  castShadow: boolean,
): HelperVisual {
  const palette = [0x2a8f8d, 0xd98a2b, 0x4c7c59];
  const color = palette[helperIndex % palette.length];

  const root = new THREE.Group();

  // Contact shadow
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.0), shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.017;
  root.add(shadowMesh);

  const bodyMat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.42,
    metalness: 0.18,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x262c36,
    roughness: 0.55,
    metalness: 0.55,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1e324a,
    roughness: 0.12,
    metalness: 0.3,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xf0b835,
    roughness: 0.35,
    metalness: 0.55,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xffc845,
    emissive: 0xffa01e,
    emissiveIntensity: 2.0,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd0d8e0,
    roughness: 0.25,
    metalness: 0.8,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.36, 1.85), bodyMat);
  base.position.set(0, 0.5, 0);
  base.castShadow = castShadow;
  root.add(base);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.68, 0.92), bodyMat);
  cab.position.set(0, 0.98, 0.12);
  cab.castShadow = castShadow;
  root.add(cab);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.34, 0.12), glassMat);
  visor.position.set(0, 1.06, -0.32);
  root.add(visor);

  const blade = new THREE.Mesh(createCurvedBladeGeometry(), bladeMat);
  blade.scale.set(1.75, 0.78, 0.85);
  blade.position.set(0, 0.34, -1.16);
  blade.castShadow = castShadow;
  root.add(blade);

  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(0, 1.38, 0.12);
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.12, 0.18, 8),
    beaconMat,
  );
  beaconGroup.add(beacon);
  root.add(beaconGroup);

  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.18, 0.16), darkMat);
  bumper.position.set(0, 0.42, 0.94);
  root.add(bumper);

  const wheels: THREE.Object3D[] = [];
  const coords: Array<[number, number, number]> = [
    [-0.64, 0.32, -0.52],
    [0.64, 0.32, -0.52],
    [-0.64, 0.32, 0.56],
    [0.64, 0.32, 0.56],
  ];
  for (const [wx, wy, wz] of coords) {
    const w = createWheel(0.32, 0.22, tireMat, rimMat);
    w.position.set(wx, wy, wz);
    root.add(w);
    wheels.push(w);
  }

  return { root, beaconGroup, wheels };
}

export function createHeavyRigPlow(
  textures: ProceduralTextures,
  castShadow: boolean,
): HelperVisual {
  const root = new THREE.Group();

  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 5.2), shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.019;
  root.add(shadowMesh);

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x2b3645,
    roughness: 0.44,
    metalness: 0.6,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xe39b24,
    roughness: 0.34,
    metalness: 0.25,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x192e45,
    roughness: 0.1,
    metalness: 0.38,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: textures.hazardStripe,
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.25,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xffd15c,
    emissive: 0xffa61a,
    emissiveIntensity: 2.3,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd9e1ea,
    roughness: 0.22,
    metalness: 0.85,
  });

  // Heavy armored lower chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.42, 3.35), steelMat);
  chassis.position.set(0, 0.58, 0.1);
  chassis.castShadow = castShadow;
  root.add(chassis);

  // Broad industrial cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.66, 1.05, 1.38), amberMat);
  cab.position.set(0, 1.24, -0.35);
  cab.castShadow = castShadow;
  root.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.46, 0.12), glassMat);
  windshield.position.set(0, 1.4, -1.03);
  root.add(windshield);

  // Rear snow-blower turbine engine housing + discharge chute
  const engineBox = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.86, 1.36), steelMat);
  engineBox.position.set(0, 1.15, 1.05);
  engineBox.castShadow = castShadow;
  root.add(engineBox);

  const chute = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 1.1, 10), amberMat);
  chute.position.set(0.45, 1.92, 0.85);
  chute.rotation.z = -0.35;
  root.add(chute);

  // Extra-wide heavy snow-blower scoop blade
  const blade = new THREE.Mesh(createCurvedBladeGeometry(), amberMat);
  blade.scale.set(2.95, 1.18, 1.1);
  blade.position.set(0, 0.48, -2.02);
  blade.castShadow = castShadow;
  root.add(blade);

  const hazardBar = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.18, 0.18), hazardMat);
  hazardBar.position.set(0, 0.96, -2.04);
  root.add(hazardBar);

  // Twin rotating amber lightbar beacon
  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(0, 1.84, -0.35);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.24), steelMat);
  const domeL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.22, 10), beaconMat);
  domeL.position.set(-0.42, 0.14, 0);
  const domeR = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.22, 10), beaconMat);
  domeR.position.set(0.42, 0.14, 0);
  beaconGroup.add(bar, domeL, domeR);
  root.add(beaconGroup);

  // 6 oversized heavy tires (3 axles)
  const wheels: THREE.Object3D[] = [];
  const coords: Array<[number, number, number]> = [
    [-0.98, 0.46, -0.95],
    [0.98, 0.46, -0.95],
    [-0.98, 0.46, 0.38],
    [0.98, 0.46, 0.38],
    [-0.98, 0.46, 1.32],
    [0.98, 0.46, 1.32],
  ];
  for (const [wx, wy, wz] of coords) {
    const w = createWheel(0.46, 0.32, tireMat, rimMat);
    w.position.set(wx, wy, wz);
    root.add(w);
    wheels.push(w);
  }

  return { root, beaconGroup, wheels };
}

function attachPropertyStars(group: THREE.Group, topY: number): void {
  const starGroup = new THREE.Group();
  starGroup.name = 'propertyStars';
  starGroup.position.set(0, topY, 0);

  const starMat = new THREE.MeshStandardMaterial({
    color: 0xffe28a,
    emissive: 0xffb326,
    emissiveIntensity: 1.9,
    roughness: 0.2,
    metalness: 0.65,
  });

  const offsets = [-0.95, 0, 0.95];
  offsets.forEach((ox, idx) => {
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), starMat);
    gem.name = `star_${idx + 1}`;
    gem.position.set(ox, idx === 1 ? 0.22 : 0, 0);
    gem.visible = false;
    starGroup.add(gem);
  });

  group.add(starGroup);
}

function createGableRoofGeometry(
  width: number,
  depth: number,
  ridgeHeight: number,
): THREE.ExtrudeGeometry {
  const hw = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(0, ridgeHeight);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

export function createVillageBuilding(
  b: BuildingFootprint,
  textures: ProceduralTextures,
  castShadow: boolean,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(b.x, 0, b.z);
  group.rotation.y = b.rotationY;

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x6b727d,
    roughness: 0.9,
    metalness: 0.05,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: b.roofColor,
    roughness: 0.68,
    metalness: 0.08,
  });
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8fc,
    roughness: 0.85,
    metalness: 0.02,
    bumpMap: textures.snowBump,
    bumpScale: 0.04,
  });
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffdf99,
    emissive: 0xffa838,
    emissiveIntensity: 1.55,
    roughness: 0.2,
  });
  const woodTrimMat = new THREE.MeshStandardMaterial({
    color: 0x4f3322,
    roughness: 0.82,
  });

  if (b.kind === 'clocktower') {
    // Tall centerpiece Alpine Clock Tower Gazebo (visible on spawn!)
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(2.05, 2.25, 0.65, 8),
      stoneMat,
    );
    plinth.position.y = 0.325;
    plinth.castShadow = castShadow;
    plinth.receiveShadow = true;
    group.add(plinth);

    const shaftMat = new THREE.MeshStandardMaterial({
      map: textures.timberWall,
      color: 0xffffff,
      roughness: 0.78,
    });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(2.2, 4.9, 2.2), shaftMat);
    shaft.position.y = 0.65 + 2.45;
    shaft.castShadow = castShadow;
    shaft.receiveShadow = true;
    group.add(shaft);

    // Warm lower lantern arch windows
    const archWin = new THREE.Mesh(new THREE.BoxGeometry(2.26, 1.15, 0.9), windowGlowMat);
    archWin.position.y = 1.95;
    const archWin2 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.15, 2.26), windowGlowMat);
    archWin2.position.y = 1.95;
    group.add(archWin, archWin2);

    // 4 Clock dials near top of shaft
    const dialMat = new THREE.MeshStandardMaterial({
      map: textures.clockFace,
      color: 0xffffff,
      emissive: 0xffe4ad,
      emissiveIntensity: 0.55,
      roughness: 0.3,
    });
    const dialGeo = new THREE.CircleGeometry(0.68, 20);
    const dialOffsets: Array<[number, number, number, number]> = [
      [0, 4.45, 1.12, 0],
      [0, 4.45, -1.12, Math.PI],
      [1.12, 4.45, 0, Math.PI / 2],
      [-1.12, 4.45, 0, -Math.PI / 2],
    ];
    for (const [dx, dy, dz, ry] of dialOffsets) {
      const dial = new THREE.Mesh(dialGeo, dialMat);
      dial.position.set(dx, dy, dz);
      dial.rotation.y = ry;
      group.add(dial);
    }

    // Steeple roof + snow mantle + glowing finial
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.05, 3.0, 4), roofMat);
    spire.position.y = 5.55 + 1.5;
    spire.rotation.y = Math.PI / 4;
    spire.castShadow = castShadow;
    group.add(spire);

    const spireSnow = new THREE.Mesh(new THREE.ConeGeometry(1.45, 1.65, 4), snowCapMat);
    spireSnow.position.y = 7.45;
    spireSnow.rotation.y = Math.PI / 4;
    group.add(spireSnow);

    const finial = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 10),
      windowGlowMat,
    );
    finial.position.y = 8.42;
    group.add(finial);

    attachPropertyStars(group, 9.35);
    return group;
  }

  // Standard Alpine Chalet / Bakery / Lodge / Depot
  const foundation = new THREE.Mesh(
    new THREE.BoxGeometry(b.width + 0.25, 0.52, b.depth + 0.25),
    stoneMat,
  );
  foundation.position.y = 0.26;
  foundation.castShadow = castShadow;
  foundation.receiveShadow = true;
  group.add(foundation);

  const wallHeight = b.height - 1.5;
  const wallMat =
    b.kind === 'lodge' || b.kind === 'depot'
      ? new THREE.MeshStandardMaterial({
          color: b.wallColor,
          roughness: 0.78,
        })
      : new THREE.MeshStandardMaterial({
          map: textures.timberWall,
          color: 0xffffff,
          roughness: 0.78,
        });

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(b.width, wallHeight, b.depth),
    wallMat,
  );
  body.position.y = 0.52 + wallHeight * 0.5;
  body.castShadow = castShadow;
  body.receiveShadow = true;
  group.add(body);

  // Gable roof with generous overhang + snow blanket
  const ridgeH = b.kind === 'depot' ? 1.35 : 1.95;
  const roofGeo = createGableRoofGeometry(b.width + 0.9, b.depth + 0.8, ridgeH);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 0.52 + wallHeight;
  roof.castShadow = castShadow;
  group.add(roof);

  const snowRoofGeo = createGableRoofGeometry(
    b.width + 0.96,
    b.depth + 0.84,
    ridgeH + 0.14,
  );
  const snowRoof = new THREE.Mesh(snowRoofGeo, snowCapMat);
  snowRoof.position.y = 0.52 + wallHeight + 0.18;
  snowRoof.scale.set(0.96, 0.92, 0.98);
  group.add(snowRoof);

  // Brick chimney
  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 1.75, 0.68),
    new THREE.MeshStandardMaterial({ color: 0x7d453a, roughness: 0.88 }),
  );
  chimney.position.set(b.width * 0.26, 0.52 + wallHeight + ridgeH * 0.65, -b.depth * 0.18);
  chimney.castShadow = castShadow;
  group.add(chimney);

  // Warm glowing windows on front and sides
  const winGeo = new THREE.BoxGeometry(0.9, 0.86, 0.1);
  const winY = 0.52 + wallHeight * 0.54;
  for (const side of [-1, 1]) {
    const wFront = new THREE.Mesh(winGeo, windowGlowMat);
    wFront.position.set(side * (b.width * 0.25), winY, b.depth * 0.5 + 0.02);
    const wBack = new THREE.Mesh(winGeo, windowGlowMat);
    wBack.position.set(side * (b.width * 0.25), winY, -b.depth * 0.5 - 0.02);
    group.add(wFront, wBack);
  }

  // Timber door / depot garage bay
  if (b.kind === 'depot') {
    const bay = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.85, 0.14),
      new THREE.MeshStandardMaterial({
        color: 0x262d37,
        emissive: 0x7a4f1b,
        emissiveIntensity: 0.45,
        roughness: 0.55,
      }),
    );
    bay.position.set(0, 0.52 + 0.92, b.depth * 0.5 + 0.03);
    group.add(bay);

    // Depot golden salt silo beside garage
    const silo = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.75, 3.2, 12),
      new THREE.MeshStandardMaterial({
        color: 0xd4a448,
        roughness: 0.36,
        metalness: 0.55,
      }),
    );
    silo.position.set(b.width * 0.5 + 0.85, 1.6, -0.4);
    silo.castShadow = castShadow;
    group.add(silo);
  } else {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.45, 0.12), woodTrimMat);
    door.position.set(0, 0.52 + 0.72, b.depth * 0.5 + 0.02);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 0.65), roofMat);
    awning.position.set(0, 0.52 + 1.56, b.depth * 0.5 + 0.28);
    group.add(door, awning);
  }

  if (b.id === 'bakery' || b.id === 'depot' || b.id === 'lodge') {
    attachPropertyStars(group, 0.52 + wallHeight + ridgeH + 1.05);
  }

  return group;
}

export function createStreetLamp(
  x: number,
  z: number,
  textures: ProceduralTextures,
  castShadow: boolean,
): THREE.Group {
  const lamp = new THREE.Group();
  lamp.position.set(x, 0, z);

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x26313e,
    roughness: 0.42,
    metalness: 0.75,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffe7b3,
    emissive: 0xffb347,
    emissiveIntensity: 2.4,
    roughness: 0.2,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.45, 8), ironMat);
  base.position.y = 0.225;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.1, 8), ironMat);
  post.position.y = 1.75;
  post.castShadow = castShadow;
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.42, 6), glowMat);
  lantern.position.y = 3.45;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.24, 6), ironMat);
  cap.position.y = 3.76;

  // Soft warm amber pool on the snow beneath each streetlamp
  const poolMat = new THREE.MeshBasicMaterial({
    map: textures.warmGlow,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 5.8), poolMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.025;

  lamp.add(base, post, lantern, cap, pool);
  return lamp;
}

export function createPowerUpCrate(
  type: PowerUpType,
  textures: ProceduralTextures,
): THREE.Group {
  const colorMap: Record<PowerUpType, number> = {
    mega: 0xf5c258,
    fever: 0xff7b42,
    nitro: 0x56ccf2,
  };
  const accent = colorMap[type];

  const group = new THREE.Group();

  // Ground glowing target ring
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.68, 0.96, 20),
    new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  group.add(ring);

  // Soft ground warm halo
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 2.8),
    new THREE.MeshBasicMaterial({
      map: textures.warmGlow,
      color: accent,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.03;
  group.add(halo);

  // Floating spinning supply crate sub-group
  const spinner = new THREE.Group();
  spinner.name = 'spinner';
  spinner.position.y = 0.95;

  const crateBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.82, 0.82, 0.82),
    new THREE.MeshStandardMaterial({
      color: 0x2a3b52,
      roughness: 0.45,
      metalness: 0.35,
    }),
  );
  const bandX = new THREE.Mesh(
    new THREE.BoxGeometry(0.88, 0.22, 0.88),
    new THREE.MeshStandardMaterial({
      color: accent,
      emissive: accent,
      emissiveIntensity: 1.15,
      roughness: 0.25,
    }),
  );
  const coreGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: accent,
      emissiveIntensity: 1.8,
      roughness: 0.15,
    }),
  );
  coreGem.position.y = 0.72;

  spinner.add(crateBox, bandX, coreGem);
  group.add(spinner);

  return group;
}

export function createVipRescueBeacon(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();

  // Outer golden rescue perimeter ring
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.75, 2.15, 28),
    new THREE.MeshBasicMaterial({
      color: 0xffcf54,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.name = 'rescueRing';
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  group.add(ring);

  // Rising golden sky beacon column (readable across the whole village!)
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.95, 7.5, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  beam.position.y = 3.8;
  group.add(beam);

  // Cute stranded alpine cocoa van composite (4 parts, tilted slightly in the drift!)
  const van = new THREE.Group();
  van.rotation.z = 0.12;
  van.rotation.y = 0.6;

  const vanBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.82, 1.85),
    new THREE.MeshStandardMaterial({
      color: 0xf4efe4,
      roughness: 0.5,
      metalness: 0.1,
    }),
  );
  vanBody.position.y = 0.62;

  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.24, 1.88),
    new THREE.MeshStandardMaterial({
      color: 0xd96b27,
      roughness: 0.45,
    }),
  );
  stripe.position.y = 0.48;

  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(1.04, 0.34, 0.42),
    new THREE.MeshStandardMaterial({
      color: 0x20354d,
      roughness: 0.12,
      metalness: 0.35,
    }),
  );
  glass.position.set(0, 0.78, -0.68);

  const roofSign = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.28, 0.38, 10),
    new THREE.MeshStandardMaterial({
      color: 0xffc845,
      emissive: 0xffa01e,
      emissiveIntensity: 1.9,
      roughness: 0.25,
    }),
  );
  roofSign.position.set(0, 1.22, 0);

  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 3.2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.02;

  van.add(vanBody, stripe, glass, roofSign);
  group.add(contact, van);

  return group;
}
