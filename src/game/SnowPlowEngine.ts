import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CozySynthAudio } from './audio';
import {
  createHeavyRigPlow,
  createHelperPlow,
  createPowerUpCrate,
  createSnowplowTruck,
  createStreetLamp,
  createVillageBuilding,
  createVipRescueBeacon,
  type HelperVisual,
  type TruckVisual,
} from './models';
import { createProceduralTextures, type ProceduralTextures } from './textures';
import {
  NOVA_BLAST_RADIUS,
  NOVA_CHARGE_PER_TILE,
  POWERUP_META,
  PROPERTY_DEFS,
  PROPERTY_ORDER,
  TRUCK_PAINTS,
  TYCOON_MILESTONE_EARNED,
  activatePowerUp,
  advanceCombo,
  buildContractsForMap,
  calculatePassiveIncomePerSec,
  calculateTilePayout,
  canCallNextStorm,
  chargeNova,
  checkTycoonMilestone,
  claimTycoonGoal,
  completeVipMission,
  consumeNova,
  countAffordableTycoonActions,
  countAffordableUpgrades,
  createInitialFleet,
  createInitialProperties,
  createInitialTycoonState,
  createVillageMap,
  createVipMission,
  decayCombo,
  evaluateTycoonGoals,
  getCompanyRank,
  getDayPayoutMultiplier,
  getEffectiveTruckStats,
  getVillageClearPercent,
  pointHitsBuilding,
  purchaseAutoStorm,
  purchaseFleetSpeed,
  purchaseHeavyRig,
  purchaseProperty,
  purchaseUpgrade,
  resolveTruckBuildingCollision,
  tickPowerUp,
  tickVipMission,
  unlockOrEquipPaint,
  updateContracts,
} from './tycoonLogic';
import type {
  GamePhase,
  HudSnapshot,
  PowerUpType,
  PropertyId,
  SnowCell,
  TruckPaintId,
  TycoonState,
  UpgradeId,
  VillageMap,
  WorldPickup,
  WorldPopupEvent,
} from './types';

const SAVE_STORAGE_KEY = 'frost_and_plow_tycoon_v1';

// Pre-allocated scratch helpers (Zero GC inside render loop)
const _dummy = new THREE.Object3D();
const _projVec = new THREE.Vector3();
const _color = new THREE.Color();
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

interface SprayParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  isGolden: boolean;
}

interface HelperAgent {
  visual: HelperVisual;
  isHeavy: boolean;
  x: number;
  z: number;
  heading: number;
  speed: number;
  targetCellIdx: number;
  retargetTimer: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onToast: (text: string, tone: 'gold' | 'contract' | 'upgrade') => void;
  onPopup: (popup: WorldPopupEvent) => void;
  onPhaseChange: (phase: GamePhase) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class SnowPlowEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private textures: ProceduralTextures;
  private audio: CozySynthAudio;

  private map: VillageMap;
  private tycoon: TycoonState;
  private phase: GamePhase = 'title';

  // Hero truck state
  private truckVisual: TruckVisual;
  private truckX = 0;
  private truckZ = 0;
  private truckVx = 0;
  private truckVz = 0;
  private truckHeading = Math.PI;
  private truckSpeed = 0;
  private truckPitch = 0;
  private truckRoll = 0;
  private truckSquash = 1;
  private turboEnergy = 1;
  private turboActive = false;

  // Autonomous tycoon helper fleet & village property building refs
  private helpers: HelperAgent[] = [];
  private buildingMeshes = new Map<string, THREE.Group>();
  private passiveAccum = 0;
  private passivePopupTimer = 4.2;
  private lastRankLevel = 1;
  private saveThrottleTimer = 0;

  // World Power-Up Crates, VIP Rescue Beacon & Thermal Nova Shockwave
  private pickups: Array<{ data: WorldPickup; mesh: THREE.Group }> = [];
  private nextPickupId = 1;
  private pickupSpawnTimer = 4.0;
  private vipMesh: THREE.Group | null = null;
  private nextVipId = 1;
  private vipSpawnTimer = 5.5;
  private blizzardTimer = 34;
  private novaRingMesh!: THREE.Mesh;
  private novaAnimProgress = 1; // 0..1 active shockwave expansion
  private nextPopupId = 1;
  private lastCoinPopupAt = 0;

  // Snow blanket instanced mesh & visual scale tracking
  private snowMesh!: THREE.InstancedMesh;
  private cellVisualScale!: Float32Array;
  private snowNeedsMatrixUpdate = true;

  // Pooled snow spray particles (Zero-GC ring buffer)
  private sprayPool: SprayParticle[] = [];
  private sprayMesh!: THREE.InstancedMesh;
  private sprayCursor = 0;

  // Ambient snowfall particles
  private ambientSnowMesh!: THREE.InstancedMesh;
  private ambientSnowData!: Float32Array; // [x, y, z, speed, phase] per flake

  // Camera state
  private frustumSize = 24;
  private targetFrustumSize = 24;
  private camFocus = new THREE.Vector3(0, 0, 4);
  private camOffset = new THREE.Vector3(28, 27, 28);
  private camTrauma = 0;
  private titleOrbitAngle = 0.68;

  // Timing & Hitstop
  private hitstopTimer = 0;
  private lastTimeMs = 0;
  private hudThrottleTimer = 0;
  private frameId = 0;
  private disposed = false;

  // Input state
  private keysHeld = new Set<string>();
  private pointerSteerActive = false;
  private pointerTarget = new THREE.Vector3();
  private touchSteerX = 0;
  private touchSteerY = 0;

  // Resize observer
  private resizeObserver: ResizeObserver;
  private canvasBounds = { left: 0, top: 0, width: 1, height: 1 };

  constructor(container: HTMLElement, callbacks: EngineCallbacks, autostart = false) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.audio = new CozySynthAudio();

    // Renderer setup following Three.js skill & software-WebGL guard
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    this.container.appendChild(this.renderer.domElement);

    // Scene & cozy winter twilight atmosphere
    this.scene = new THREE.Scene();
    const skyColor = 0x8ea9c7;
    this.scene.background = new THREE.Color(skyColor);
    this.scene.fog = new THREE.FogExp2(skyColor, 0.0072);

    // Mandatory RoomEnvironment IBL on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Orthographic Isometric Camera
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const aspect = width / height;
    this.camera = new THREE.OrthographicCamera(
      (-this.frustumSize * aspect) / 2,
      (this.frustumSize * aspect) / 2,
      this.frustumSize / 2,
      -this.frustumSize / 2,
      -40,
      200,
    );

    this.textures = createProceduralTextures(
      this.renderer.capabilities.getMaxAnisotropy(),
    );

    // Build initial village map & tycoon state
    this.map = createVillageMap(1);
    this.tycoon = createInitialTycoonState(this.map);

    // Setup lighting, static alpine village, snow grid, hero truck, and particles
    this.setupLighting();
    this.buildEnvironmentAndVillage();
    this.buildSnowBlanket();
    this.buildSprayPool();
    this.buildAmbientSnow();
    this.buildNovaShockwave();

    this.truckVisual = createSnowplowTruck(this.textures, !this.isSoftwareGl);
    this.scene.add(this.truckVisual.root);
    if (!autostart) {
      this.loadSavedProgress();
    }
    this.lastRankLevel = getCompanyRank(this.tycoon.totalEarned).level;
    this.syncPropertyVisuals();
    this.resetTruckToSpawn();
    this.spawnInitialPickups();

    // Resize & Input Listeners
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    this.bindEvents();

    // Pre-warm shaders on GPU devices
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    if (autostart) {
      this.setPhase('playing');
      this.updateGameplayCamera(0.016);
    } else {
      this.setPhase('title');
      this.updateTitleCamera(0);
    }

    // Apply initial sizing and paint first frame immediately so Title Screen is never blank
    this.handleResize();

    this.emitHud();
    this.lastTimeMs = performance.now();
    this.tick();
  }

  private setupLighting(): void {
    // Cool alpine sky / warm earth hemisphere fill
    const hemi = new THREE.HemisphereLight(0xa4caef, 0x3b495c, 1.05);
    hemi.position.set(0, 50, 0);
    this.scene.add(hemi);

    // Warm golden-hour directional key light (single shadow caster)
    const sun = new THREE.DirectionalLight(0xffe1b5, 1.75);
    sun.position.set(28, 38, 20);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 110;
    const d = 30;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    this.scene.add(sun);

    // Subtle cool-blue back rim light for crisp snow silhouettes
    const rim = new THREE.DirectionalLight(0x9dc6ff, 0.5);
    rim.position.set(-24, 18, -26);
    this.scene.add(rim);

    // Cozy warm plaza accent point lights (capped at 3 unshadowed lights)
    const plazaGlow = new THREE.PointLight(0xffb85c, 18, 22, 1.7);
    plazaGlow.position.set(0, 4.5, 0);
    this.scene.add(plazaGlow);

    const bakeryGlow = new THREE.PointLight(0xffb052, 12, 16, 1.7);
    bakeryGlow.position.set(-12.2, 3.2, -8.2);
    this.scene.add(bakeryGlow);

    const depotGlow = new THREE.PointLight(0xffb55a, 12, 16, 1.7);
    depotGlow.position.set(-12.2, 3.2, 8.2);
    this.scene.add(depotGlow);
  }

  private buildEnvironmentAndVillage(): void {
    // 1. Expansive outer snow valley ground (rich alpine twilight blue-white contrast against road snow)
    const valleyMat = new THREE.MeshStandardMaterial({
      color: 0xd0dfee,
      roughness: 0.92,
      metalness: 0.02,
      bumpMap: this.textures.snowBump,
      bumpScale: 0.05,
    });
    const valleyGround = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), valleyMat);
    valleyGround.rotation.x = -Math.PI / 2;
    valleyGround.position.y = -0.04;
    valleyGround.receiveShadow = true;
    this.scene.add(valleyGround);

    // 2. Playable cobblestone road surfaces underneath snow cells (InstancedMesh at y = 0.0, offset cleanly above valley)
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.roadAlbedo,
      bumpMap: this.textures.roadBump,
      bumpScale: 0.035,
      color: 0xffffff,
      roughness: 0.82,
      metalness: 0.05,
    });
    const roadTileGeo = new THREE.BoxGeometry(
      this.map.cellSize + 0.04,
      0.06,
      this.map.cellSize + 0.04,
    );
    const roadInst = new THREE.InstancedMesh(
      roadTileGeo,
      roadMat,
      this.map.cells.length,
    );
    roadInst.receiveShadow = true;
    for (let i = 0; i < this.map.cells.length; i++) {
      const c = this.map.cells[i];
      _dummy.position.set(c.x, -0.03, c.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      roadInst.setMatrixAt(i, _dummy.matrix);
    }
    roadInst.instanceMatrix.needsUpdate = true;
    roadInst.computeBoundingSphere();
    this.scene.add(roadInst);

    // 3. Village Buildings & Central Clock Tower Landmark
    for (const b of this.map.buildings) {
      const mesh = createVillageBuilding(b, this.textures, !this.isSoftwareGl);
      this.buildingMeshes.set(b.id, mesh);
      this.scene.add(mesh);
    }

    // 4. Vintage Alpine Streetlamps with warm ground glow pools
    for (const l of this.map.lamps) {
      this.scene.add(createStreetLamp(l.x, l.z, this.textures, !this.isSoftwareGl));
    }

    // 5. Dense natural perimeter Evergreen Pine Forest (InstancedMesh trunks + 3 tiered cones)
    const treePositions: Array<{ x: number; z: number; scale: number; tint: number }> = [];
    for (let i = 0; i < 155; i++) {
      const angle = (i / 155) * Math.PI * 2 + (i % 5) * 0.14;
      const ring = 23.5 + ((i * 19) % 34);
      const tx = Math.cos(angle) * ring + Math.sin(i * 3.1) * 2.4;
      const tz = Math.sin(angle) * ring + Math.cos(i * 2.7) * 2.4;
      // Keep playable village square clear
      if (Math.abs(tx) < 22.8 && Math.abs(tz) < 22.8) continue;
      if (pointHitsBuilding(tx, tz, this.map.buildings, 2.5)) continue;
      treePositions.push({
        x: tx,
        z: tz,
        scale: 0.85 + ((i * 37) % 35) / 100,
        tint: ((i * 53) % 100) / 100,
      });
    }
    // Add cozy pocket pines inside village green corners (outside roads & buildings)
    const cornerPines: Array<[number, number, number]> = [
      [-16.4, -15.8, 0.92],
      [16.4, -15.8, 1.0],
      [-16.4, 15.8, 0.96],
      [16.4, 15.8, 1.05],
      [-8.6, -15.6, 0.84],
      [8.6, -15.6, 0.88],
      [-8.6, 15.6, 0.85],
      [8.6, 15.6, 0.9],
      [-19.6, -3.6, 0.95],
      [-19.6, 3.6, 0.9],
    ];
    for (let i = 0; i < cornerPines.length; i++) {
      const [cx, cz, cs] = cornerPines[i];
      treePositions.push({ x: cx, z: cz, scale: cs, tint: (i % 4) * 0.25 });
    }

    const treeCount = treePositions.length;
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3e2b, roughness: 0.92 });
    const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    const snowTipMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.85 });

    const trunks = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.18, 0.26, 1.1, 7),
      trunkMat,
      treeCount,
    );
    const tier1 = new THREE.InstancedMesh(
      new THREE.ConeGeometry(1.35, 2.2, 7),
      foliageMat,
      treeCount,
    );
    const tier2 = new THREE.InstancedMesh(
      new THREE.ConeGeometry(1.05, 1.95, 7),
      foliageMat,
      treeCount,
    );
    const tier3 = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.72, 1.45, 7),
      snowTipMat,
      treeCount,
    );

    if (!this.isSoftwareGl) {
      tier1.castShadow = true;
      tier2.castShadow = true;
    }

    const greenBase = new THREE.Color(0x285443);
    const greenAlt = new THREE.Color(0x366956);

    for (let i = 0; i < treeCount; i++) {
      const t = treePositions[i];
      const s = t.scale;

      _dummy.rotation.set(0, i * 0.9, 0);
      _dummy.scale.set(s, s, s);

      _dummy.position.set(t.x, 0.55 * s, t.z);
      _dummy.updateMatrix();
      trunks.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(t.x, 1.8 * s, t.z);
      _dummy.updateMatrix();
      tier1.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(t.x, 3.0 * s, t.z);
      _dummy.updateMatrix();
      tier2.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(t.x, 4.05 * s, t.z);
      _dummy.updateMatrix();
      tier3.setMatrixAt(i, _dummy.matrix);

      _color.copy(greenBase).lerp(greenAlt, t.tint);
      tier1.setColorAt(i, _color);
      tier2.setColorAt(i, _color);
    }

    for (const m of [trunks, tier1, tier2, tier3]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
      this.scene.add(m);
    }

    // 6. Rolling snow-draped alpine perimeter hills & rocks
    const hillMat = new THREE.MeshStandardMaterial({
      color: 0xdfe9f4,
      roughness: 0.9,
      metalness: 0.02,
    });
    const hillCoords: Array<[number, number, number, number]> = [
      [-42, -38, 16, 6.5],
      [0, -48, 22, 8.2],
      [44, -36, 18, 7.0],
      [-48, 8, 17, 6.2],
      [48, 10, 19, 6.8],
      [-38, 44, 16, 5.5],
      [38, 46, 18, 6.0],
    ];
    for (const [hx, hz, hr, hh] of hillCoords) {
      const hill = new THREE.Mesh(
        new THREE.SphereGeometry(hr, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        hillMat,
      );
      hill.position.set(hx, -0.2, hz);
      hill.scale.set(1, hh / hr, 1);
      this.scene.add(hill);
    }
  }

  private buildSnowBlanket(): void {
    const count = this.map.cells.length;
    this.cellVisualScale = new Float32Array(count);

    // Sculpted overlapping snow pillow cushions (generous overlap eliminates any dark seam gaps!)
    const geo = new THREE.CylinderGeometry(
      this.map.cellSize * 0.66,
      this.map.cellSize * 0.78,
      0.46,
      8,
    );
    geo.translate(0, 0.23, 0);

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.04,
      bumpMap: this.textures.snowBump,
      bumpScale: 0.03,
    });

    this.snowMesh = new THREE.InstancedMesh(geo, mat, count);
    this.snowMesh.receiveShadow = true;
    this.snowMesh.frustumCulled = false;

    this.refreshAllSnowInstances();
    this.scene.add(this.snowMesh);
  }

  private refreshAllSnowInstances(): void {
    const normalSnow = new THREE.Color(0xf6faff);
    const deepSnow = new THREE.Color(0xd1e4fb);
    const goldenSnow = new THREE.Color(0xffca52);

    for (let i = 0; i < this.map.cells.length; i++) {
      const cell = this.map.cells[i];
      const targetScale = cell.cleared
        ? 0
        : cell.isGolden
          ? 1.6
          : cell.depth >= 2
            ? 1.42
            : 0.88;
      this.cellVisualScale[i] = targetScale;

      if (cell.isGolden) {
        this.snowMesh.setColorAt(i, goldenSnow);
      } else if (cell.maxDepth >= 2) {
        this.snowMesh.setColorAt(i, deepSnow);
      } else {
        this.snowMesh.setColorAt(i, normalSnow);
      }
      this.writeSnowCellMatrix(i, cell, targetScale);
    }

    this.snowMesh.instanceMatrix.needsUpdate = true;
    if (this.snowMesh.instanceColor) {
      this.snowMesh.instanceColor.needsUpdate = true;
    }
    this.snowNeedsMatrixUpdate = false;
  }

  private writeSnowCellMatrix(index: number, cell: SnowCell, heightScale: number): void {
    if (heightScale <= 0.01) {
      _dummy.position.set(cell.x, -5, cell.z);
      _dummy.scale.set(0.001, 0.001, 0.001);
      _dummy.rotation.set(0, 0, 0);
      _dummy.updateMatrix();
      this.snowMesh.setMatrixAt(index, _dummy.matrix);
      return;
    }

    const yaw = ((cell.gx * 17 + cell.gz * 31) % 8) * (Math.PI / 4);
    const xzScale = Math.min(1.12, 0.9 + heightScale * 0.14);
    _dummy.position.set(cell.x, 0.008, cell.z);
    _dummy.rotation.set(0, yaw, 0);
    _dummy.scale.set(xzScale, heightScale, xzScale);
    _dummy.updateMatrix();
    this.snowMesh.setMatrixAt(index, _dummy.matrix);
  }

  private buildSprayPool(): void {
    const capacity = 200;
    const geo = new THREE.DodecahedronGeometry(0.16, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.75,
      metalness: 0.05,
    });
    this.sprayMesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.sprayMesh.frustumCulled = false;

    for (let i = 0; i < capacity; i++) {
      this.sprayPool.push({
        active: false,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        scale: 1,
        isGolden: false,
      });
      _dummy.position.set(0, -10, 0);
      _dummy.scale.set(0.001, 0.001, 0.001);
      _dummy.updateMatrix();
      this.sprayMesh.setMatrixAt(i, _dummy.matrix);
      this.sprayMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.sprayMesh.instanceMatrix.needsUpdate = true;
    if (this.sprayMesh.instanceColor) this.sprayMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.sprayMesh);
  }

  private spawnSnowSpray(
    x: number,
    z: number,
    dirX: number,
    dirZ: number,
    count: number,
    isGolden: boolean,
  ): void {
    // Deflect snow sideways off the angled blade
    const perpX = -dirZ;
    const perpZ = dirX;
    for (let i = 0; i < count; i++) {
      const p = this.sprayPool[this.sprayCursor];
      this.sprayCursor = (this.sprayCursor + 1) % this.sprayPool.length;

      const side = Math.random() > 0.3 ? 1 : -1;
      const spread = 1.6 + Math.random() * 2.8;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.7;
      p.y = 0.3 + Math.random() * 0.35;
      p.z = z + (Math.random() - 0.5) * 0.7;
      p.vx = perpX * side * spread + dirX * (0.8 + Math.random() * 1.4) + (Math.random() - 0.5) * 1.2;
      p.vy = 2.6 + Math.random() * 2.8 + (isGolden ? 1.2 : 0);
      p.vz = perpZ * side * spread + dirZ * (0.8 + Math.random() * 1.4) + (Math.random() - 0.5) * 1.2;
      p.life = 0;
      p.maxLife = 0.42 + Math.random() * 0.32;
      p.scale = (isGolden ? 1.35 : 0.9) + Math.random() * 0.65;
      p.isGolden = isGolden;

      _color.setHex(isGolden ? 0xffd66b : 0xf4f9ff);
      this.sprayMesh.setColorAt(this.sprayCursor === 0 ? this.sprayPool.length - 1 : this.sprayCursor - 1, _color);
    }
    if (this.sprayMesh.instanceColor) {
      this.sprayMesh.instanceColor.needsUpdate = true;
    }
  }

  private buildAmbientSnow(): void {
    const count = 160;
    const geo = new THREE.OctahedronGeometry(0.08, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xf7fbff,
      transparent: true,
      opacity: 0.78,
    });
    this.ambientSnowMesh = new THREE.InstancedMesh(geo, mat, count);
    this.ambientSnowMesh.frustumCulled = false;
    this.ambientSnowData = new Float32Array(count * 5);

    for (let i = 0; i < count; i++) {
      const o = i * 5;
      this.ambientSnowData[o] = (Math.random() - 0.5) * 62;
      this.ambientSnowData[o + 1] = Math.random() * 18;
      this.ambientSnowData[o + 2] = (Math.random() - 0.5) * 62;
      this.ambientSnowData[o + 3] = 1.6 + Math.random() * 1.4;
      this.ambientSnowData[o + 4] = Math.random() * Math.PI * 2;
    }
    this.scene.add(this.ambientSnowMesh);
  }

  private buildNovaShockwave(): void {
    const geo = new THREE.RingGeometry(0.55, 1.0, 36);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffcf54,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.novaRingMesh = new THREE.Mesh(geo, mat);
    this.novaRingMesh.rotation.x = -Math.PI / 2;
    this.novaRingMesh.position.y = 0.08;
    this.novaRingMesh.visible = false;
    this.scene.add(this.novaRingMesh);
  }

  private spawnInitialPickups(): void {
    this.clearAllPickups();
    // Place 2 welcoming power-up crates near the central plaza & avenue
    this.spawnPowerUpCrate('mega', -4.2, 4.2);
    this.spawnPowerUpCrate('fever', 6.8, -3.5);
  }

  private clearAllPickups(): void {
    for (const p of this.pickups) {
      this.scene.remove(p.mesh);
    }
    this.pickups = [];
  }

  private spawnPowerUpCrate(
    forcedType?: PowerUpType,
    forcedX?: number,
    forcedZ?: number,
  ): void {
    if (this.pickups.length >= 3) return;
    const types: PowerUpType[] = ['mega', 'fever', 'nitro'];
    const type = forcedType ?? types[this.nextPickupId % types.length];

    let x = forcedX ?? 0;
    let z = forcedZ ?? 0;
    if (forcedX === undefined || forcedZ === undefined) {
      const candidates = this.map.cells.filter((c) => {
        const dTruck = Math.hypot(c.x - this.truckX, c.z - this.truckZ);
        return dTruck > 6.5 && dTruck < 24;
      });
      if (candidates.length === 0) return;
      const chosen =
        candidates[Math.floor(Math.random() * candidates.length)];
      x = chosen.x;
      z = chosen.z;
    }

    const mesh = createPowerUpCrate(type, this.textures);
    mesh.position.set(x, 0, z);
    this.scene.add(mesh);

    this.pickups.push({
      data: {
        id: this.nextPickupId++,
        type,
        x,
        z,
        ttl: 34,
      },
      mesh,
    });
  }

  private clearVipVisual(): void {
    if (this.vipMesh) {
      this.scene.remove(this.vipMesh);
      this.vipMesh = null;
    }
  }

  private spawnVipRescueOrder(): void {
    if (this.tycoon.vipMission) return;
    const candidates = this.map.cells.filter((c) => {
      const dTruck = Math.hypot(c.x - this.truckX, c.z - this.truckZ);
      return dTruck > 9.5 && dTruck < 23;
    });
    if (candidates.length === 0) return;
    const cell = candidates[Math.floor(Math.random() * candidates.length)];
    const mission = createVipMission(
      this.nextVipId++,
      cell,
      this.tycoon.stormDay,
    );
    this.tycoon.vipMission = mission;

    this.clearVipVisual();
    const beacon = createVipRescueBeacon(this.textures);
    beacon.position.set(mission.x, 0, mission.z);
    this.scene.add(beacon);
    this.vipMesh = beacon;

    this.callbacks.onToast(
      `VIP Rescue: ${mission.title} (+$${mission.reward})`,
      'gold',
    );
  }

  private emitWorldPopup(
    worldX: number,
    worldY: number,
    worldZ: number,
    text: string,
    tone: WorldPopupEvent['tone'],
  ): void {
    _projVec.set(worldX, worldY, worldZ).project(this.camera);
    if (_projVec.z < -1 || _projVec.z > 1) return;
    const x = (_projVec.x * 0.5 + 0.5) * 100;
    const y = (-_projVec.y * 0.5 + 0.5) * 100;
    if (x < 4 || x > 96 || y < 8 || y > 92) return;
    this.callbacks.onPopup({
      id: this.nextPopupId++,
      text,
      x,
      y,
      tone,
    });
  }

  private resetTruckToSpawn(): void {
    this.truckX = this.map.spawn.x;
    this.truckZ = this.map.spawn.z;
    this.truckVx = 0;
    this.truckVz = 0;
    this.truckHeading = this.map.spawn.heading;
    this.truckSpeed = 0;
    this.turboEnergy = 1;
    this.turboActive = false;

    const stats = getEffectiveTruckStats(
      this.tycoon.upgrades,
      this.tycoon.activePowerUp,
    );
    this.truckVisual.setBladeWidth(stats.bladeWidth);
    this.truckVisual.setPaintColor(TRUCK_PAINTS[this.tycoon.equippedPaint].hex);
    this.truckVisual.setMegaGlow(this.tycoon.activePowerUp?.type === 'mega');
    this.truckVisual.root.position.set(this.truckX, 0, this.truckZ);
    this.truckVisual.root.rotation.y = this.truckHeading;
    this.camFocus.set(this.truckX, 0, this.truckZ);
  }

  // ---- Public API called by React Game Shell ----

  public startGame(): void {
    this.audio.unlock();
    if (this.phase === 'gameover') {
      this.restartGame();
      return;
    }
    this.keysHeld.clear();
    this.pointerSteerActive = false;
    this.setPhase('playing');
    this.emitHud();
  }

  public continueEndless(): void {
    this.audio.unlock();
    this.tycoon.endlessMode = true;
    this.keysHeld.clear();
    this.setPhase('playing');
    this.callbacks.onToast('Endless Cozy Mode active!', 'gold');
    this.emitHud();
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.keysHeld.clear();
    this.pointerSteerActive = false;
    this.audio.updateEngineHum(0, false, false);
    this.setPhase('paused');
    this.emitHud();
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.audio.unlock();
    this.keysHeld.clear();
    this.pointerSteerActive = false;
    this.setPhase('playing');
    this.emitHud();
  }

  public returnToTitle(): void {
    this.keysHeld.clear();
    this.pointerSteerActive = false;
    this.audio.updateEngineHum(0, false, false);
    this.setPhase('title');
    this.emitHud();
  }

  public restartGame(): void {
    this.audio.unlock();
    this.keysHeld.clear();
    this.pointerSteerActive = false;

    // Remove helper visuals
    for (const h of this.helpers) {
      this.scene.remove(h.visual.root);
    }
    this.helpers = [];

    // Rebuild Day 1 snow blanket & clear persisted empire save
    try {
      window.localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // ignore storage errors in restricted contexts
    }
    this.map = createVillageMap(1);
    this.tycoon = createInitialTycoonState(this.map);
    this.passiveAccum = 0;
    this.lastRankLevel = 1;
    this.clearVipVisual();
    this.vipSpawnTimer = 5.5;
    this.pickupSpawnTimer = 4.0;
    this.blizzardTimer = 34;
    this.spawnInitialPickups();
    this.refreshAllSnowInstances();
    this.syncPropertyVisuals();
    this.resetTruckToSpawn();
    this.setPhase('playing');
    this.emitHud();
  }

  public selectPaint(paintId: TruckPaintId): boolean {
    this.audio.unlock();
    const res = unlockOrEquipPaint(this.tycoon, paintId);
    if (!res.ok) return false;
    this.truckVisual.setPaintColor(TRUCK_PAINTS[paintId].hex);
    this.truckSquash = 1.15;
    this.audio.playUpgrade();
    this.callbacks.onToast(
      res.purchased
        ? `Unlocked ${TRUCK_PAINTS[paintId].name}!`
        : `Equipped ${TRUCK_PAINTS[paintId].name}`,
      'upgrade',
    );
    this.saveProgress();
    this.emitHud();
    return true;
  }

  public buyProperty(id: PropertyId): boolean {
    this.audio.unlock();
    const res = purchaseProperty(this.tycoon, id);
    if (!res.ok) return false;

    const def = PROPERTY_DEFS[id];
    this.syncPropertyVisuals();
    this.audio.playContractFanfare();
    this.truckSquash = 1.18;
    this.camTrauma = Math.min(1, this.camTrauma + 0.22);

    const b = this.map.buildings.find((item) => item.id === id);
    if (b) {
      this.emitWorldPopup(
        b.x,
        b.height + 1.5,
        b.z,
        `${def.name} Lv ${res.newLevel}!`,
        'gold',
      );
    }
    this.callbacks.onToast(
      `${def.name} upgraded to Lv ${res.newLevel}! (+$${def.baseIncomePerSec * res.newLevel}/s base)`,
      'upgrade',
    );
    this.vibrate([16, 18, 28]);
    this.saveProgress();
    this.emitHud();
    return true;
  }

  public buyHeavyRig(): boolean {
    this.audio.unlock();
    const res = purchaseHeavyRig(this.tycoon);
    if (!res.ok) return false;
    this.spawnHeavyRigAgent();
    this.audio.playContractFanfare();
    this.truckSquash = 1.2;
    this.callbacks.onToast('Heavy Snow-Blower Rig deployed to fleet!', 'upgrade');
    this.saveProgress();
    this.emitHud();
    return true;
  }

  public buyFleetSpeed(): boolean {
    this.audio.unlock();
    const res = purchaseFleetSpeed(this.tycoon);
    if (!res.ok) return false;
    this.audio.playUpgrade();
    this.callbacks.onToast(`Fleet Speed tuned to Lv ${res.newLevel}!`, 'upgrade');
    this.saveProgress();
    this.emitHud();
    return true;
  }

  public buyAutoStorm(): boolean {
    this.audio.unlock();
    const res = purchaseAutoStorm(this.tycoon);
    if (!res.ok) return false;
    this.audio.playUpgrade();
    this.callbacks.onToast(
      'Auto-Storm Dispatcher unlocked! Calls storms at 85% clear.',
      'contract',
    );
    this.saveProgress();
    this.emitHud();
    return true;
  }

  public claimGoal(goalId: string): boolean {
    this.audio.unlock();
    const res = claimTycoonGoal(this.tycoon, goalId);
    if (!res.ok) return false;
    this.audio.playContractFanfare();
    this.emitWorldPopup(
      this.truckX,
      2.1,
      this.truckZ,
      `GRANT +$${res.reward}`,
      'vip',
    );
    this.callbacks.onToast(`Claimed "${res.title}" (+$${res.reward})!`, 'gold');
    this.checkRankAndMilestone();
    this.saveProgress();
    this.emitHud();
    return true;
  }

  public triggerNovaBlast(): boolean {
    if (this.phase !== 'playing') return false;
    if (!consumeNova(this.tycoon)) return false;
    this.audio.unlock();
    this.audio.playNovaBlast();
    this.vibrate([24, 24, 48]);

    // Launch expanding 3D golden thermal ring
    this.novaAnimProgress = 0;
    this.novaRingMesh.position.set(this.truckX, 0.1, this.truckZ);
    this.novaRingMesh.scale.set(1, 1, 1);
    this.novaRingMesh.visible = true;

    // Clear all snow cells inside blast radius!
    const rSq = NOVA_BLAST_RADIUS * NOVA_BLAST_RADIUS;
    const fever = this.tycoon.activePowerUp?.type === 'fever';
    let blasted = 0;
    let totalPayout = 0;

    for (let i = 0; i < this.map.cells.length; i++) {
      const cell = this.map.cells[i];
      if (cell.cleared) continue;
      const dx = cell.x - this.truckX;
      const dz = cell.z - this.truckZ;
      if (dx * dx + dz * dz > rSq) continue;

      cell.depth = 0;
      cell.cleared = true;
      this.tycoon.totalTilesCleared += 1;
      blasted += 1;

      advanceCombo(this.tycoon.combo, this.tycoon.upgrades.combo, cell.isGolden ? 2 : 1);
      const rank = getCompanyRank(this.tycoon.totalEarned);
      const pay = calculateTilePayout(
        cell,
        this.tycoon.combo.multiplier,
        this.tycoon.upgrades.salt,
        this.tycoon.stormDay,
        fever,
        this.tycoon.properties.depot,
        rank.prestigeMultiplier,
      );
      this.tycoon.coins += pay;
      this.tycoon.totalEarned += pay;
      totalPayout += pay;

      if (blasted <= 14) {
        const len = Math.max(0.1, Math.hypot(dx, dz));
        this.spawnSnowSpray(cell.x, cell.z, dx / len, dz / len, 3, true);
      }
    }

    // Also spawn a ring of thermal sparks even if area was mostly cleared
    this.spawnSnowSpray(this.truckX, this.truckZ, 0, -1, 18, true);
    this.snowNeedsMatrixUpdate = true;
    this.hitstopTimer = 0.055;
    this.camTrauma = Math.min(1, this.camTrauma + 0.62);
    this.truckSquash = 1.24;

    if (totalPayout > 0) {
      this.emitWorldPopup(
        this.truckX,
        2.2,
        this.truckZ,
        `NOVA BLAST +$${totalPayout}`,
        'nova',
      );
      this.callbacks.onToast(
        `Thermal Nova cleared ${blasted} drifts for +$${totalPayout}!`,
        'gold',
      );
    } else {
      this.emitWorldPopup(this.truckX, 2.2, this.truckZ, 'THERMAL NOVA!', 'nova');
    }

    const newlyCompleted = updateContracts(this.tycoon, this.map);
    for (const c of newlyCompleted) {
      this.audio.playContractFanfare();
      this.callbacks.onToast(`${c.title} Cleared! +$${c.reward}`, 'contract');
    }

    this.checkRankAndMilestone();
    this.emitHud();
    return true;
  }

  public buyUpgrade(id: UpgradeId): boolean {
    this.audio.unlock();
    const res = purchaseUpgrade(this.tycoon, id);
    if (!res.ok) return false;

    const stats = getEffectiveTruckStats(
      this.tycoon.upgrades,
      this.tycoon.activePowerUp,
    );
    if (id === 'blade') {
      this.truckVisual.setBladeWidth(stats.bladeWidth);
      this.callbacks.onToast(`Blade widened to Lv ${res.newLevel}!`, 'upgrade');
    } else if (id === 'engine') {
      this.callbacks.onToast(`Turbo Engine Lv ${res.newLevel}!`, 'upgrade');
    } else if (id === 'salt') {
      this.callbacks.onToast(`Heated Salt Lv ${res.newLevel} (+35% coins)`, 'upgrade');
    } else if (id === 'combo') {
      this.callbacks.onToast(`Combo Heat Lv ${res.newLevel}!`, 'upgrade');
    } else if (id === 'helpers') {
      this.spawnHelperAgent(this.helpers.length);
      this.callbacks.onToast(`Helper Plow #${res.newLevel} deployed!`, 'upgrade');
    }

    this.audio.playUpgrade();
    this.truckSquash = 1.18;
    this.saveProgress();
    this.emitHud();
    return true;
  }

  public triggerNextStorm(): boolean {
    if (!canCallNextStorm(this.map)) return false;
    this.audio.unlock();

    this.tycoon.stormDay += 1;
    const nextDay = this.tycoon.stormDay;
    const nextMap = createVillageMap(nextDay);

    // Update cell depth/golden flags in place (matching geometry layout)
    for (let i = 0; i < this.map.cells.length && i < nextMap.cells.length; i++) {
      const dst = this.map.cells[i];
      const src = nextMap.cells[i];
      dst.maxDepth = src.maxDepth;
      dst.depth = src.maxDepth;
      dst.isGolden = src.isGolden;
      dst.cleared = false;
    }

    this.tycoon.contracts = buildContractsForMap(this.map, nextDay);
    this.refreshAllSnowInstances();
    this.audio.playStormBell();
    this.camTrauma = Math.min(1, this.camTrauma + 0.35);

    const mult = getDayPayoutMultiplier(nextDay).toFixed(2);
    this.callbacks.onToast(`Storm Day ${nextDay}! ${mult}x Snow Payouts`, 'contract');
    this.saveProgress();
    this.emitHud();
    return true;
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    return this.audio.toggleMute();
  }

  public isMuted(): boolean {
    return this.audio.isMuted();
  }

  public cycleZoom(): void {
    if (this.targetFrustumSize > 26) {
      this.targetFrustumSize = 18;
    } else if (this.targetFrustumSize < 21) {
      this.targetFrustumSize = 24;
    } else {
      this.targetFrustumSize = 31;
    }
  }

  public triggerTurbo(): void {
    if (this.phase !== 'playing') return;
    if (this.turboEnergy >= 0.25 && !this.turboActive) {
      this.turboActive = true;
      this.audio.unlock();
      this.audio.playTurbo();
      this.vibrate(14);
      this.camTrauma = Math.min(1, this.camTrauma + 0.24);
      this.truckSquash = 0.86;
    }
  }

  public setTouchSteer(screenX: number, screenY: number): void {
    if (this.phase === 'playing' && (Math.abs(screenX) > 0.05 || Math.abs(screenY) > 0.05)) {
      this.audio.unlock();
    }
    this.touchSteerX = Math.max(-1, Math.min(1, screenX));
    this.touchSteerY = Math.max(-1, Math.min(1, screenY));
  }

  private vibrate(pattern: number | number[]): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore unsupported vibration environments
    }
  }

  private spawnHelperAgent(index: number): void {
    const visual = createHelperPlow(index, this.textures, !this.isSoftwareGl);
    // Spawn just outside the Pine Plow Depot apron
    const sx = -9.6 + index * 1.4;
    const sz = 11.4;
    visual.root.position.set(sx, 0, sz);
    this.scene.add(visual.root);

    this.helpers.push({
      visual,
      isHeavy: false,
      x: sx,
      z: sz,
      heading: Math.PI * 0.5,
      speed: 4.8 + index * 0.35,
      targetCellIdx: -1,
      retargetTimer: 0,
    });
  }

  private spawnHeavyRigAgent(): void {
    const visual = createHeavyRigPlow(this.textures, !this.isSoftwareGl);
    const sx = -9.4;
    const sz = 8.4;
    visual.root.position.set(sx, 0, sz);
    this.scene.add(visual.root);

    this.helpers.push({
      visual,
      isHeavy: true,
      x: sx,
      z: sz,
      heading: Math.PI * 0.5,
      speed: 6.2,
      targetCellIdx: -1,
      retargetTimer: 0,
    });
  }

  private syncPropertyVisuals(): void {
    for (const id of PROPERTY_ORDER) {
      const building = this.buildingMeshes.get(id);
      if (!building) continue;
      const starGroup = building.getObjectByName('propertyStars');
      if (!starGroup) continue;
      const level = this.tycoon.properties[id];
      for (let s = 1; s <= 3; s++) {
        const star = starGroup.getObjectByName(`star_${s}`);
        if (star) {
          star.visible = s <= level;
        }
      }
    }
  }

  private saveProgress(): void {
    try {
      const payload = {
        coins: Math.round(this.tycoon.coins),
        totalEarned: Math.round(this.tycoon.totalEarned),
        totalTilesCleared: this.tycoon.totalTilesCleared,
        stormDay: this.tycoon.stormDay,
        upgrades: this.tycoon.upgrades,
        properties: this.tycoon.properties,
        fleet: this.tycoon.fleet,
        claimedGoals: this.tycoon.claimedGoals,
        vipRescuesCompleted: this.tycoon.vipRescuesCompleted,
        unlockedPaints: this.tycoon.unlockedPaints,
        equippedPaint: this.tycoon.equippedPaint,
        bestMultiplier: this.tycoon.combo.bestMultiplier,
        endlessMode: this.tycoon.endlessMode,
        milestoneReached: this.tycoon.milestoneReached,
        elapsedSeconds: Math.round(this.tycoon.elapsedSeconds),
      };
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota/private-mode storage errors
    }
  }

  private loadSavedProgress(): void {
    try {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved || typeof saved.coins !== 'number') return;

      const day = Math.max(1, Number(saved.stormDay) || 1);
      if (day > 1) {
        const nextMap = createVillageMap(day);
        for (let i = 0; i < this.map.cells.length && i < nextMap.cells.length; i++) {
          const dst = this.map.cells[i];
          const src = nextMap.cells[i];
          dst.maxDepth = src.maxDepth;
          dst.depth = src.maxDepth;
          dst.isGolden = src.isGolden;
          dst.cleared = false;
        }
        this.tycoon.contracts = buildContractsForMap(this.map, day);
        this.refreshAllSnowInstances();
      }

      this.tycoon.coins = Math.max(0, Number(saved.coins) || 0);
      this.tycoon.totalEarned = Math.max(0, Number(saved.totalEarned) || 0);
      this.tycoon.totalTilesCleared = Math.max(0, Number(saved.totalTilesCleared) || 0);
      this.tycoon.stormDay = day;
      if (saved.upgrades) {
        this.tycoon.upgrades = { ...this.tycoon.upgrades, ...saved.upgrades };
      }
      if (saved.properties) {
        this.tycoon.properties = {
          ...createInitialProperties(),
          ...saved.properties,
        };
      }
      if (saved.fleet) {
        this.tycoon.fleet = { ...createInitialFleet(), ...saved.fleet };
      }
      this.tycoon.fleet.miniPlows = this.tycoon.upgrades.helpers;
      if (Array.isArray(saved.claimedGoals)) {
        this.tycoon.claimedGoals = saved.claimedGoals;
      }
      this.tycoon.vipRescuesCompleted = Math.max(
        0,
        Number(saved.vipRescuesCompleted) || 0,
      );
      if (Array.isArray(saved.unlockedPaints) && saved.unlockedPaints.length > 0) {
        this.tycoon.unlockedPaints = saved.unlockedPaints;
      }
      if (saved.equippedPaint && TRUCK_PAINTS[saved.equippedPaint as TruckPaintId]) {
        this.tycoon.equippedPaint = saved.equippedPaint;
      }
      if (typeof saved.bestMultiplier === 'number') {
        this.tycoon.combo.bestMultiplier = Math.max(1, saved.bestMultiplier);
      }
      this.tycoon.endlessMode = Boolean(saved.endlessMode);
      this.tycoon.milestoneReached = Boolean(saved.milestoneReached);
      this.tycoon.elapsedSeconds = Math.max(0, Number(saved.elapsedSeconds) || 0);

      for (let i = 0; i < this.tycoon.upgrades.helpers; i++) {
        this.spawnHelperAgent(i);
      }
      if (this.tycoon.fleet.heavyRig > 0) {
        this.spawnHeavyRigAgent();
      }
    } catch {
      // ignore corrupted storage
    }
  }

  private checkRankAndMilestone(): void {
    const rank = getCompanyRank(this.tycoon.totalEarned);
    if (rank.level > this.lastRankLevel) {
      this.lastRankLevel = rank.level;
      this.audio.playVipRescue();
      this.camTrauma = Math.min(1, this.camTrauma + 0.35);
      const bonusPct = Math.round((rank.prestigeMultiplier - 1) * 100);
      this.callbacks.onToast(
        `Promoted: ${rank.title}! (+${bonusPct}% Global Earnings)`,
        'gold',
      );
    }

    if (checkTycoonMilestone(this.tycoon)) {
      this.audio.playContractFanfare();
      this.audio.updateEngineHum(0, false, false);
      this.keysHeld.clear();
      this.pointerSteerActive = false;
      this.saveProgress();
      this.setPhase('gameover');
      this.emitHud();
    }
  }

  private setPhase(phase: GamePhase): void {
    this.phase = phase;
    document.body.dataset.state = phase;
    this.callbacks.onPhaseChange(phase);
  }

  // ---- Input & Resize ----

  private handleResize(): void {
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    this.canvasBounds = { left: rect.left, top: rect.top, width: w, height: h };

    const aspect = w / h;
    // Portrait Android phones need a slightly wider vertical frustum so village roads remain readable
    const effectiveFrustum = aspect < 0.85 ? this.frustumSize * 1.24 : this.frustumSize;
    this.camera.left = (-effectiveFrustum * aspect) / 2;
    this.camera.right = (effectiveFrustum * aspect) / 2;
    this.camera.top = effectiveFrustum / 2;
    this.camera.bottom = -effectiveFrustum / 2;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (!this.disposed) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private updatePointerGroundTarget(clientX: number, clientY: number): void {
    const nx = ((clientX - this.canvasBounds.left) / this.canvasBounds.width) * 2 - 1;
    const ny = -((clientY - this.canvasBounds.top) / this.canvasBounds.height) * 2 + 1;
    _pointerNdc.set(nx, ny);
    _raycaster.setFromCamera(_pointerNdc, this.camera);
    _raycaster.ray.intersectPlane(_groundPlane, this.pointerTarget);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (this.phase === 'title' && (code === 'Enter' || code === 'Space')) {
      this.startGame();
      return;
    }

    if (this.phase === 'playing') {
      if (code === 'Escape' || code === 'KeyP') {
        this.pauseGame();
        return;
      }
      if (code === 'Space' && !e.repeat) {
        this.triggerTurbo();
      }
      if ((code === 'KeyE' || code === 'KeyQ') && !e.repeat) {
        this.triggerNovaBlast();
      }
    } else if (this.phase === 'paused' && (code === 'Escape' || code === 'KeyP')) {
      this.resumeGame();
      return;
    }

    this.keysHeld.add(code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private onBlur = (): void => {
    this.keysHeld.clear();
    this.pointerSteerActive = false;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.keysHeld.clear();
      this.pointerSteerActive = false;
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing') return;
    if (e.button !== 0) return;
    this.audio.unlock();
    this.pointerSteerActive = true;
    this.updatePointerGroundTarget(e.clientX, e.clientY);
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.pointerSteerActive || this.phase !== 'playing') return;
    this.updatePointerGroundTarget(e.clientX, e.clientY);
  };

  private onPointerUp = (): void => {
    this.pointerSteerActive = false;
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  // ---- Core Simulation & Render Loop ----

  private tick = (): void => {
    if (this.disposed) return;

    const nowMs = performance.now();
    const rawDt = (nowMs - this.lastTimeMs) / 1000;
    this.lastTimeMs = nowMs;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    // Update hitstop in real dt while pausing gameplay physics
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    }

    const simDt = this.hitstopTimer > 0 ? 0 : dt;

    if (this.phase === 'title') {
      this.updateTitleCamera(dt);
      this.updateAmbientSnow(dt);
      this.truckVisual.beaconGroup.rotation.y += dt * 4.5;
    } else if (this.phase === 'playing') {
      this.tycoon.elapsedSeconds += simDt;
      this.updatePlayerTruck(simDt);
      this.updateHelperAgents(simDt);
      this.updateTycoonEmpire(simDt, dt);
      this.updateExcitingEvents(simDt, dt);
      this.updateSnowVisualSettle(dt);
      this.updateSprayParticles(dt);
      this.updateAmbientSnow(dt);
      this.updateComboDecay(simDt);
      this.updateGameplayCamera(dt);

      this.hudThrottleTimer += dt;
      if (this.hudThrottleTimer >= 0.1) {
        this.hudThrottleTimer = 0;
        this.emitHud();
      }
    } else {
      // Paused or Game Over: gentle snow drift only
      this.updateAmbientSnow(dt * 0.25);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateTitleCamera(dt: number): void {
    this.titleOrbitAngle += dt * 0.14;
    const radius = 34;
    this.camera.position.set(
      Math.cos(this.titleOrbitAngle) * radius,
      25,
      Math.sin(this.titleOrbitAngle) * radius,
    );
    this.camera.lookAt(0, 1.5, 1.5);
  }

  private updateGameplayCamera(dt: number): void {
    // Smooth zoom damping
    if (Math.abs(this.frustumSize - this.targetFrustumSize) > 0.02) {
      this.frustumSize = THREE.MathUtils.damp(
        this.frustumSize,
        this.targetFrustumSize,
        6,
        dt,
      );
      const aspect = this.canvasBounds.width / Math.max(1, this.canvasBounds.height);
      const effectiveFrustum = aspect < 0.85 ? this.frustumSize * 1.24 : this.frustumSize;
      this.camera.left = (-effectiveFrustum * aspect) / 2;
      this.camera.right = (effectiveFrustum * aspect) / 2;
      this.camera.top = effectiveFrustum / 2;
      this.camera.bottom = -effectiveFrustum / 2;
      this.camera.updateProjectionMatrix();
    }

    // Lead slightly ahead of truck velocity
    const leadX = this.truckX + this.truckVx * 0.24;
    const leadZ = this.truckZ + this.truckVz * 0.24;
    const alpha = 1 - Math.exp(-5.5 * dt);
    this.camFocus.x += (leadX - this.camFocus.x) * alpha;
    this.camFocus.z += (leadZ - this.camFocus.z) * alpha;

    // Decaying trauma^2 micro-shake on golden drift impacts / turbo
    let shakeX = 0;
    let shakeY = 0;
    if (this.camTrauma > 0.001) {
      const mag = this.camTrauma * this.camTrauma * 0.55;
      shakeX = (Math.random() * 2 - 1) * mag;
      shakeY = (Math.random() * 2 - 1) * mag;
      this.camTrauma = Math.max(0, this.camTrauma - dt * 2.2);
    }

    this.camera.position.set(
      this.camFocus.x + this.camOffset.x + shakeX,
      this.camOffset.y + shakeY,
      this.camFocus.z + this.camOffset.z,
    );
    this.camera.lookAt(this.camFocus.x, 0.5, this.camFocus.z);
  }

  private updatePlayerTruck(dt: number): void {
    if (dt <= 0) return;

    const stats = getEffectiveTruckStats(
      this.tycoon.upgrades,
      this.tycoon.activePowerUp,
    );
    const nitroPower = this.tycoon.activePowerUp?.type === 'nitro';

    // Screen-aligned isometric directional input:
    // Camera is at (+1, +1, +1) looking at origin:
    // Screen Up    -> (-1, -1) normalized
    // Screen Right -> (+1, -1) normalized
    let screenX = 0;
    let screenY = 0;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) screenY += 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) screenY -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) screenX += 1;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) screenX -= 1;

    let wantX = 0;
    let wantZ = 0;
    let hasInput = false;
    let throttle = 1;

    if (screenX !== 0 || screenY !== 0) {
      // Transform screen (right, up) to world (x, z) for isometric view
      wantX = screenX - screenY;
      wantZ = -screenX - screenY;
      const len = Math.hypot(wantX, wantZ);
      wantX /= len;
      wantZ /= len;
      hasInput = true;
    } else if (Math.abs(this.touchSteerX) > 0.01 || Math.abs(this.touchSteerY) > 0.01) {
      // 360-degree analog virtual thumbstick steering (isometric screen-aligned)
      wantX = this.touchSteerX - this.touchSteerY;
      wantZ = -this.touchSteerX - this.touchSteerY;
      const len = Math.hypot(wantX, wantZ);
      if (len > 0.001) {
        wantX /= len;
        wantZ /= len;
        throttle = Math.min(1, Math.hypot(this.touchSteerX, this.touchSteerY));
        hasInput = true;
      }
    } else if (this.pointerSteerActive) {
      const dx = this.pointerTarget.x - this.truckX;
      const dz = this.pointerTarget.z - this.truckZ;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.75) {
        wantX = dx / dist;
        wantZ = dz / dist;
        hasInput = true;
      }
    }

    // Turbo boost handling (Cocoa Nitro keeps turbo topped up!)
    if (nitroPower) {
      this.turboEnergy = 1;
      this.turboActive = true;
    } else if (this.turboActive) {
      this.turboEnergy = Math.max(0, this.turboEnergy - dt * 0.72);
      if (this.turboEnergy <= 0.01) {
        this.turboActive = false;
      }
    } else {
      const recharge = 0.22 + (this.tycoon.upgrades.engine - 1) * 0.055;
      this.turboEnergy = Math.min(1, this.turboEnergy + dt * recharge);
    }

    const topSpeed = (this.turboActive ? stats.turboSpeed : stats.maxSpeed) * Math.max(0.35, throttle);

    if (hasInput) {
      const targetVx = wantX * topSpeed;
      const targetVz = wantZ * topSpeed;
      const accel = 1 - Math.exp(-(this.turboActive ? 9.5 : 7.0) * dt);
      this.truckVx += (targetVx - this.truckVx) * accel;
      this.truckVz += (targetVz - this.truckVz) * accel;

      // Smoothly steer heading toward movement vector (truck front is -Z -> atan2(-vx, -vz))
      const targetHeading = Math.atan2(-wantX, -wantZ);
      let diff = targetHeading - this.truckHeading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.truckHeading += diff * (1 - Math.exp(-11.5 * dt));
      this.truckRoll = THREE.MathUtils.damp(
        this.truckRoll,
        THREE.MathUtils.clamp(diff * 0.22, -0.14, 0.14),
        10,
        dt,
      );
      this.truckPitch = THREE.MathUtils.damp(
        this.truckPitch,
        this.turboActive ? 0.09 : 0.035,
        8,
        dt,
      );
    } else {
      const drag = Math.exp(-6.5 * dt);
      this.truckVx *= drag;
      this.truckVz *= drag;
      this.truckRoll = THREE.MathUtils.damp(this.truckRoll, 0, 8, dt);
      this.truckPitch = THREE.MathUtils.damp(this.truckPitch, 0, 8, dt);
    }

    this.truckSpeed = Math.hypot(this.truckVx, this.truckVz);

    // Move & resolve smooth sliding collisions with village buildings & perimeter
    const nextX = this.truckX + this.truckVx * dt;
    const nextZ = this.truckZ + this.truckVz * dt;
    const col = resolveTruckBuildingCollision(
      nextX,
      nextZ,
      1.15,
      this.map.buildings,
      this.map.worldHalfSize - 1.2,
    );
    this.truckX = col.x;
    this.truckZ = col.z;
    if (col.hit) {
      this.truckVx *= 0.65;
      this.truckVz *= 0.65;
    }

    // Apply visuals + distance-synced wheel spin + squash-and-stretch
    this.truckVisual.root.position.set(this.truckX, 0, this.truckZ);
    this.truckVisual.root.rotation.y = this.truckHeading;

    this.truckSquash = THREE.MathUtils.damp(this.truckSquash, 1.0, 12, dt);
    const invSq = 1 / Math.sqrt(this.truckSquash);
    this.truckVisual.bodyPivot.scale.set(invSq, this.truckSquash, invSq);
    this.truckVisual.bodyPivot.rotation.x = this.truckPitch;
    this.truckVisual.bodyPivot.rotation.z = this.truckRoll;

    // Wheel spin synced directly to distance traveled
    const wheelDelta = (this.truckSpeed * dt) / 0.42;
    for (const w of this.truckVisual.wheels) {
      w.rotation.x -= wheelDelta;
    }
    this.truckVisual.beaconGroup.rotation.y += dt * (this.turboActive ? 11 : 5.5);

    const flameShow = this.turboActive && this.truckSpeed > 2;
    this.truckVisual.turboFlameLeft.visible = flameShow;
    this.truckVisual.turboFlameRight.visible = flameShow;
    if (flameShow) {
      const fScale = 0.85 + Math.sin(performance.now() * 0.04) * 0.25;
      this.truckVisual.turboFlameLeft.scale.set(1, 1, fScale);
      this.truckVisual.turboFlameRight.scale.set(1, 1, fScale);
    }

    // Update cozy engine hum
    this.audio.updateEngineHum(
      this.truckSpeed / Math.max(1, stats.maxSpeed),
      true,
      this.turboActive,
    );

    // Plow snow cells in front of the blade!
    if (this.truckSpeed > 0.35) {
      const fwdX = -Math.sin(this.truckHeading);
      const fwdZ = -Math.cos(this.truckHeading);
      const bladeX = this.truckX + fwdX * 1.65;
      const bladeZ = this.truckZ + fwdZ * 1.65;
      this.plowCellsNear(bladeX, bladeZ, stats.clearRadius, fwdX, fwdZ, true);
    }
  }

  private updateHelperAgents(dt: number): void {
    if (dt <= 0 || this.helpers.length === 0) return;
    const fleetSpeedMult = 1 + (this.tycoon.fleet.fleetSpeed - 1) * 0.24;

    for (const h of this.helpers) {
      h.retargetTimer -= dt;
      let target =
        h.targetCellIdx >= 0 && h.targetCellIdx < this.map.cells.length
          ? this.map.cells[h.targetCellIdx]
          : null;

      if (!target || target.cleared || h.retargetTimer <= 0) {
        h.targetCellIdx = this.findNearestSnowCell(h.x, h.z);
        h.retargetTimer = 2.6;
        target = h.targetCellIdx >= 0 ? this.map.cells[h.targetCellIdx] : null;
      }

      const moveSpeed = h.speed * fleetSpeedMult;
      if (target) {
        const dx = target.x - h.x;
        const dz = target.z - h.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.1) {
          const dirX = dx / dist;
          const dirZ = dz / dist;
          const nx = h.x + dirX * moveSpeed * dt;
          const nz = h.z + dirZ * moveSpeed * dt;
          const col = resolveTruckBuildingCollision(
            nx,
            nz,
            h.isHeavy ? 1.2 : 0.9,
            this.map.buildings,
            this.map.worldHalfSize - 1.4,
          );
          h.x = col.x;
          h.z = col.z;

          const desiredHeading = Math.atan2(-dirX, -dirZ);
          let diff = desiredHeading - h.heading;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          h.heading += diff * (1 - Math.exp(-8 * dt));

          const fwdX = -Math.sin(h.heading);
          const fwdZ = -Math.cos(h.heading);
          this.plowCellsNear(
            h.x + fwdX * (h.isHeavy ? 1.85 : 1.05),
            h.z + fwdZ * (h.isHeavy ? 1.85 : 1.05),
            h.isHeavy ? 2.35 : 1.28,
            fwdX,
            fwdZ,
            false,
            h.isHeavy ? 2.5 : 1,
          );
        }
      }

      h.visual.root.position.set(h.x, 0, h.z);
      h.visual.root.rotation.y = h.heading;
      h.visual.beaconGroup.rotation.y += dt * (h.isHeavy ? 8 : 6);
      const wheelStep = (moveSpeed * dt) / (h.isHeavy ? 0.46 : 0.32);
      for (const w of h.visual.wheels) {
        w.rotation.x -= wheelStep;
      }
    }
  }

  private updateTycoonEmpire(simDt: number, dt: number): void {
    // Gently rotate owned rooftop property stars
    for (const id of PROPERTY_ORDER) {
      if (this.tycoon.properties[id] <= 0) continue;
      const building = this.buildingMeshes.get(id);
      const starGroup = building?.getObjectByName('propertyStars');
      if (starGroup) {
        for (const child of starGroup.children) {
          if (child.visible) {
            child.rotation.y += dt * 2.1;
          }
        }
      }
    }

    if (simDt <= 0) return;

    // 1. Live passive business income
    const perSec = calculatePassiveIncomePerSec(this.tycoon);
    if (perSec > 0) {
      this.passiveAccum += perSec * simDt;
      if (this.passiveAccum >= 1) {
        const whole = Math.floor(this.passiveAccum);
        this.passiveAccum -= whole;
        this.tycoon.coins += whole;
        this.tycoon.totalEarned += whole;
        this.checkRankAndMilestone();
      }

      this.passivePopupTimer -= simDt;
      if (this.passivePopupTimer <= 0) {
        this.passivePopupTimer = 4.6;
        const ownedIds = PROPERTY_ORDER.filter(
          (id) => this.tycoon.properties[id] > 0,
        );
        if (ownedIds.length > 0) {
          const pick =
            ownedIds[Math.floor(Math.random() * ownedIds.length)];
          const b = this.map.buildings.find((item) => item.id === pick);
          if (b) {
            this.emitWorldPopup(
              b.x,
              b.height + 1.8,
              b.z,
              `+$${Math.round(perSec)}/s`,
              'gold',
            );
          }
        }
      }
    }

    // 2. Auto-Storm Dispatcher when >= 85% village cleared
    if (
      this.tycoon.fleet.autoStorm &&
      getVillageClearPercent(this.map) >= 0.85
    ) {
      this.triggerNextStorm();
    }

    // 3. Periodic auto-save every 3s
    this.saveThrottleTimer += simDt;
    if (this.saveThrottleTimer >= 3.0) {
      this.saveThrottleTimer = 0;
      this.saveProgress();
    }
  }

  private findNearestSnowCell(x: number, z: number): number {
    let bestIdx = -1;
    let bestDistSq = Infinity;
    for (let i = 0; i < this.map.cells.length; i++) {
      const c = this.map.cells[i];
      if (c.cleared) continue;
      const dx = c.x - x;
      const dz = c.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  private plowCellsNear(
    bladeX: number,
    bladeZ: number,
    radius: number,
    dirX: number,
    dirZ: number,
    isPlayer: boolean,
    helperBonusMult = 1,
  ): void {
    const rSq = radius * radius;
    let clearedThisStep = 0;
    let earnedThisStep = 0;
    let hitGolden = false;
    let hitDeep = false;
    const feverActive = this.tycoon.activePowerUp?.type === 'fever';
    const prestigeMult = getCompanyRank(this.tycoon.totalEarned).prestigeMultiplier;
    const depotLevel = this.tycoon.properties.depot;

    for (let i = 0; i < this.map.cells.length; i++) {
      const cell = this.map.cells[i];
      if (cell.cleared) continue;
      const dx = cell.x - bladeX;
      const dz = cell.z - bladeZ;
      if (dx * dx + dz * dz > rSq) continue;

      cell.depth = 0;
      cell.cleared = true;
      this.tycoon.totalTilesCleared += 1;
      clearedThisStep += 1;

      if (isPlayer) {
        const streakGain = cell.isGolden ? 3 : 1;
        advanceCombo(this.tycoon.combo, this.tycoon.upgrades.combo, streakGain);
        const becameReady = chargeNova(
          this.tycoon,
          cell.isGolden ? NOVA_CHARGE_PER_TILE * 2.5 : NOVA_CHARGE_PER_TILE,
        );
        if (becameReady) {
          this.audio.playUpgrade();
          this.callbacks.onToast('Thermal Nova Ready! Press [E] to Blast!', 'gold');
        }
      }

      const mult = isPlayer ? this.tycoon.combo.multiplier : helperBonusMult;
      const payout = calculateTilePayout(
        cell,
        mult,
        this.tycoon.upgrades.salt,
        this.tycoon.stormDay,
        feverActive,
        depotLevel,
        prestigeMult,
      );
      this.tycoon.coins += payout;
      this.tycoon.totalEarned += payout;
      earnedThisStep += payout;

      if (cell.isGolden) {
        hitGolden = true;
        this.spawnSnowSpray(cell.x, cell.z, dirX, dirZ, 12, true);
      } else {
        if (cell.maxDepth >= 2) hitDeep = true;
        this.spawnSnowSpray(cell.x, cell.z, dirX, dirZ, isPlayer ? 5 : 2, false);
      }
    }

    if (clearedThisStep > 0) {
      this.snowNeedsMatrixUpdate = true;

      if (isPlayer) {
        const nowMs = performance.now();
        if (hitGolden) {
          this.audio.playGoldenDrift();
          this.vibrate(18);
          this.hitstopTimer = 0.042;
          this.camTrauma = Math.min(1, this.camTrauma + 0.36);
          this.truckSquash = 0.88;
          this.emitWorldPopup(
            bladeX,
            1.6,
            bladeZ,
            `+$${earnedThisStep} GOLDEN!`,
            'gold',
          );
          this.lastCoinPopupAt = nowMs;
        } else {
          this.audio.playSnowPlow(this.tycoon.combo.multiplier, hitDeep);
          if (hitDeep) {
            this.camTrauma = Math.min(1, this.camTrauma + 0.12);
          }
          if (nowMs - this.lastCoinPopupAt > 360 && earnedThisStep >= 8) {
            this.emitWorldPopup(bladeX, 1.3, bladeZ, `+$${earnedThisStep}`, 'coin');
            this.lastCoinPopupAt = nowMs;
          }
        }
      }

      // Check Neighborhood Contract Completions
      const newlyCompleted = updateContracts(this.tycoon, this.map);
      for (const c of newlyCompleted) {
        this.audio.playContractFanfare();
        this.camTrauma = Math.min(1, this.camTrauma + 0.25);
        this.callbacks.onToast(`${c.title} Cleared! +$${c.reward}`, 'contract');
      }

      // Check Company Rank Promotion & Grand Frost Tycoon Milestone
      this.checkRankAndMilestone();
    }
  }

  private updateSnowVisualSettle(dt: number): void {
    let dirty = this.snowNeedsMatrixUpdate;
    const dampRate = 14;
    for (let i = 0; i < this.map.cells.length; i++) {
      const cell = this.map.cells[i];
      const target = cell.cleared
        ? 0
        : cell.isGolden
          ? 1.55
          : cell.depth >= 2
            ? 1.4
            : 0.85;
      const cur = this.cellVisualScale[i];
      if (Math.abs(cur - target) > 0.01) {
        const next = THREE.MathUtils.damp(cur, target, dampRate, dt);
        this.cellVisualScale[i] = next < 0.02 && target === 0 ? 0 : next;
        this.writeSnowCellMatrix(i, cell, this.cellVisualScale[i]);
        dirty = true;
      }
    }
    if (dirty) {
      this.snowMesh.instanceMatrix.needsUpdate = true;
      this.snowNeedsMatrixUpdate = false;
    }
  }

  private updateSprayParticles(dt: number): void {
    let anyActive = false;
    for (let i = 0; i < this.sprayPool.length; i++) {
      const p = this.sprayPool[i];
      if (!p.active) continue;
      anyActive = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -10, 0);
        _dummy.scale.set(0.001, 0.001, 0.001);
        _dummy.updateMatrix();
        this.sprayMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= 9.5 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const t = 1 - p.life / p.maxLife;
      const s = p.scale * t;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.life * 4, p.life * 3, 0);
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      this.sprayMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (anyActive) {
      this.sprayMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateExcitingEvents(simDt: number, dt: number): void {
    const t = performance.now() * 0.001;

    // 1. Animate Thermal Nova shockwave expansion
    if (this.novaAnimProgress < 1) {
      this.novaAnimProgress = Math.min(1, this.novaAnimProgress + dt * 2.4);
      const s = 1 + this.novaAnimProgress * NOVA_BLAST_RADIUS;
      this.novaRingMesh.scale.set(s, s, 1);
      const mat = this.novaRingMesh.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - this.novaAnimProgress) * 0.85;
      if (this.novaAnimProgress >= 1) {
        this.novaRingMesh.visible = false;
      }
    }

    if (simDt <= 0) return;

    // 2. Active Power-Up Timer & visual sync
    const expiredPower = tickPowerUp(this.tycoon, simDt);
    if (expiredPower) {
      const stats = getEffectiveTruckStats(this.tycoon.upgrades, null);
      this.truckVisual.setBladeWidth(stats.bladeWidth);
      this.truckVisual.setMegaGlow(false);
    }

    // 3. World Power-Up Crates bobbing, spinning & collection
    this.pickupSpawnTimer -= simDt;
    if (this.pickupSpawnTimer <= 0) {
      this.pickupSpawnTimer = 11.5;
      this.spawnPowerUpCrate();
    }

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const item = this.pickups[i];
      item.data.ttl -= simDt;
      const spinner = item.mesh.getObjectByName('spinner');
      if (spinner) {
        spinner.rotation.y += dt * 2.2;
        spinner.position.y = 0.95 + Math.sin(t * 3.4 + item.data.id) * 0.16;
      }

      const dist = Math.hypot(
        item.data.x - this.truckX,
        item.data.z - this.truckZ,
      );
      if (dist < 2.25) {
        const power = activatePowerUp(this.tycoon, item.data.type);
        const stats = getEffectiveTruckStats(this.tycoon.upgrades, power);
        this.truckVisual.setBladeWidth(stats.bladeWidth);
        this.truckVisual.setMegaGlow(power.type === 'mega');
        this.audio.playPowerUpPickup();
        this.spawnSnowSpray(item.data.x, item.data.z, 0, -1, 14, true);
        this.truckSquash = 1.2;
        this.camTrauma = Math.min(1, this.camTrauma + 0.25);

        const label = POWERUP_META[power.type].label;
        this.emitWorldPopup(item.data.x, 1.9, item.data.z, label, 'gold');
        this.callbacks.onToast(`${label} active for ${power.duration}s!`, 'gold');

        this.scene.remove(item.mesh);
        this.pickups.splice(i, 1);
        this.emitHud();
        continue;
      }

      if (item.data.ttl <= 0) {
        this.scene.remove(item.mesh);
        this.pickups.splice(i, 1);
      }
    }

    // 4. Urgent VIP Rescue Mission spawning, animation & completion
    if (this.tycoon.vipMission) {
      if (this.vipMesh) {
        const ring = this.vipMesh.getObjectByName('rescueRing');
        if (ring) {
          const pulse = 1 + Math.sin(t * 5) * 0.08;
          ring.scale.set(pulse, pulse, 1);
        }
      }

      const dist = Math.hypot(
        this.tycoon.vipMission.x - this.truckX,
        this.tycoon.vipMission.z - this.truckZ,
      );
      if (dist < 2.95) {
        const vx = this.tycoon.vipMission.x;
        const vz = this.tycoon.vipMission.z;
        const title = this.tycoon.vipMission.title;
        const reward = completeVipMission(this.tycoon);
        this.clearVipVisual();
        this.vipSpawnTimer = 15;

        this.audio.playVipRescue();
        this.hitstopTimer = 0.05;
        this.camTrauma = Math.min(1, this.camTrauma + 0.45);
        this.spawnSnowSpray(vx, vz, 0, -1, 22, true);
        this.emitWorldPopup(vx, 2.3, vz, `RESCUED! +$${reward}`, 'vip');
        this.callbacks.onToast(`${title} Rescued! +$${reward} & +5 Combo`, 'contract');

        this.checkRankAndMilestone();
        this.saveProgress();
        this.emitHud();
      } else if (tickVipMission(this.tycoon, simDt)) {
        this.clearVipVisual();
        this.vipSpawnTimer = 14;
      }
    } else {
      this.vipSpawnTimer -= simDt;
      if (this.vipSpawnTimer <= 0) {
        this.spawnVipRescueOrder();
      }
    }

    // 5. Exciting Alpine Blizzard Flurry (drops fresh golden drifts onto cleared cells!)
    if (this.tycoon.blizzardRemaining > 0) {
      this.tycoon.blizzardRemaining = Math.max(
        0,
        this.tycoon.blizzardRemaining - simDt,
      );
    } else {
      this.blizzardTimer -= simDt;
      if (this.blizzardTimer <= 0) {
        this.blizzardTimer = 38;
        this.tycoon.blizzardRemaining = 9;
        this.audio.playBlizzardGust();
        let dropped = 0;
        for (const c of this.map.cells) {
          if (!c.cleared) continue;
          const dTruck = Math.hypot(c.x - this.truckX, c.z - this.truckZ);
          if (dTruck < 4.5) continue;
          if (Math.random() < 0.22) {
            c.cleared = false;
            c.maxDepth = 2;
            c.depth = 2;
            c.isGolden = true;
            dropped++;
            if (dropped >= 12) break;
          }
        }
        if (dropped > 0) {
          this.refreshAllSnowInstances();
          this.callbacks.onToast(
            `Alpine Flurry! ${dropped} Golden Frost Drifts landed!`,
            'gold',
          );
        }
      }
    }
  }

  private updateAmbientSnow(dt: number): void {
    const count = this.ambientSnowData.length / 5;
    const t = performance.now() * 0.001;
    const windy = this.tycoon.blizzardRemaining > 0;
    const windSpeed = windy ? 6.5 : 0.45;
    const fallMult = windy ? 2.1 : 1.0;

    for (let i = 0; i < count; i++) {
      const o = i * 5;
      let x = this.ambientSnowData[o];
      let y = this.ambientSnowData[o + 1];
      let z = this.ambientSnowData[o + 2];
      const spd = this.ambientSnowData[o + 3];
      const ph = this.ambientSnowData[o + 4];

      y -= spd * fallMult * dt;
      x += (windy ? windSpeed : Math.sin(t + ph) * windSpeed) * dt;
      z += Math.cos(t * 0.8 + ph) * 0.35 * dt;
      if (y < 0.1 || x > 34) {
        y = 17.5;
        x = windy ? -30 + Math.random() * 48 : (Math.random() - 0.5) * 62;
        z = (Math.random() - 0.5) * 62;
      }
      this.ambientSnowData[o] = x;
      this.ambientSnowData[o + 1] = y;
      this.ambientSnowData[o + 2] = z;

      _dummy.position.set(x, y, z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(windy ? 1.35 : 1);
      _dummy.updateMatrix();
      this.ambientSnowMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.ambientSnowMesh.instanceMatrix.needsUpdate = true;
  }

  private updateComboDecay(dt: number): void {
    if (dt <= 0) return;
    // Coin Fever freezes combo timer at full heat!
    if (this.tycoon.activePowerUp?.type === 'fever') {
      if (this.tycoon.combo.streak > 0) {
        this.tycoon.combo.timer = this.tycoon.combo.maxTimer;
      }
      return;
    }
    decayCombo(this.tycoon.combo, dt);
  }

  private emitHud(): void {
    const clearRatio = getVillageClearPercent(this.map);
    const activeContract =
      this.tycoon.contracts.find((c) => !c.completed) || null;
    const completedContracts = this.tycoon.contracts.filter(
      (c) => c.completed,
    ).length;

    let vipHud: HudSnapshot['vipMission'] = null;
    if (this.tycoon.vipMission) {
      const m = this.tycoon.vipMission;
      _projVec.set(m.x, 1.5, m.z).project(this.camera);
      const validDepth = _projVec.z >= -1 && _projVec.z <= 1;
      const sx = (_projVec.x * 0.5 + 0.5) * 100;
      const sy = (-_projVec.y * 0.5 + 0.5) * 100;
      const onScreen = validDepth && sx >= 6 && sx <= 94 && sy >= 10 && sy <= 88;
      vipHud = {
        title: m.title,
        remaining: Math.ceil(m.remaining),
        reward: m.reward,
        screenX: Math.max(6, Math.min(94, sx)),
        screenY: Math.max(14, Math.min(82, sy)),
        onScreen,
      };
    }

    const goals = evaluateTycoonGoals(this.tycoon);
    const claimableGoalCount = goals.filter((g) => g.completed && !g.claimed).length;

    const snapshot: HudSnapshot = {
      phase: this.phase,
      coins: Math.round(this.tycoon.coins),
      totalEarned: Math.round(this.tycoon.totalEarned),
      passiveIncomePerSec: calculatePassiveIncomePerSec(this.tycoon),
      companyRank: getCompanyRank(this.tycoon.totalEarned),
      clearPercent: Math.round(clearRatio * 100),
      stormDay: this.tycoon.stormDay,
      dayMultiplier: getDayPayoutMultiplier(this.tycoon.stormDay),
      comboMultiplier: this.tycoon.combo.multiplier,
      comboStreak: this.tycoon.combo.streak,
      comboRatio:
        this.tycoon.combo.maxTimer > 0
          ? this.tycoon.combo.timer / this.tycoon.combo.maxTimer
          : 0,
      turboRatio: this.turboEnergy,
      novaCharge: Math.round(this.tycoon.novaCharge),
      novaReady: this.tycoon.novaCharge >= 100,
      activePowerUp: this.tycoon.activePowerUp
        ? { ...this.tycoon.activePowerUp }
        : null,
      vipMission: vipHud,
      vipRescuesCompleted: this.tycoon.vipRescuesCompleted,
      blizzardActive: this.tycoon.blizzardRemaining > 0,
      unlockedPaints: [...this.tycoon.unlockedPaints],
      equippedPaint: this.tycoon.equippedPaint,
      upgrades: { ...this.tycoon.upgrades },
      properties: { ...this.tycoon.properties },
      fleet: { ...this.tycoon.fleet },
      goals,
      claimableGoalCount,
      affordableActionCount: countAffordableTycoonActions(this.tycoon),
      affordableUpgradeCount: countAffordableUpgrades(
        this.tycoon.coins,
        this.tycoon.upgrades,
      ),
      canCallNextStorm: canCallNextStorm(this.map),
      contracts: this.tycoon.contracts.map((c) => ({ ...c })),
      activeContract: activeContract ? { ...activeContract } : null,
      completedContracts,
      totalContracts: this.tycoon.contracts.length,
      helperCount: this.tycoon.upgrades.helpers + this.tycoon.fleet.heavyRig,
      bestCombo: this.tycoon.combo.bestMultiplier,
      totalTilesCleared: this.tycoon.totalTilesCleared,
      elapsedSeconds: Math.round(this.tycoon.elapsedSeconds),
      endlessMode: this.tycoon.endlessMode,
      milestoneTarget: TYCOON_MILESTONE_EARNED,
    };
    this.callbacks.onHudUpdate(snapshot);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    this.audio.dispose();
    this.textures.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
