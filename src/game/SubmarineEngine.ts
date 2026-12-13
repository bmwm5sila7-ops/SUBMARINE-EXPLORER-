import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundFX } from './audio';
import { DISCOVERABLES, MISSIONS } from './catalog';
import { createSubmarineModel, SubmarineAssembly } from './models';
import { createProceduralTextures, ProceduralTextures } from './textures';
import {
  CameraMode,
  GameStatus,
  GraphicsQuality,
  RadarBlip,
  SpeedGear,
  TargetInfo,
  TelemetryState,
} from './types';
import { buildOceanWorld, groundHeightAt, OceanWorld, WORLD_RADIUS } from './world';

export const MAX_SCAN_RANGE = 24;
const SUB_RADIUS = 1.65;
const SCAN_DURATION = 1.35; // seconds

export interface EngineCallbacks {
  onTelemetry: (state: TelemetryState) => void;
  onDiscover: (specId: string, pointsEarned: number, isFirstTime: boolean) => void;
  onMissionComplete: (missionId: string, rewardPoints: number) => void;
  onDepthRecord: (depth: number) => void;
  onWarning: (title: string, subtitle: string) => void;
}

// Reusable math objects (zero GC in animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _deepColor = new THREE.Color(0x020f1e);
const _shallowColor = new THREE.Color(0x063759);
const _bgColor = new THREE.Color();

export class SubmarineEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextures;
  private sub: SubmarineAssembly;
  private world: OceanWorld;
  private scanRing: THREE.Mesh;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;

  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private elapsedTime = 0;

  // Game state
  private status: GameStatus = 'title';
  private cameraMode: CameraMode = 'chase';
  private gear: SpeedGear = 2;
  private quality: GraphicsQuality = 'high';
  private discoveredIds = new Set<string>();
  private completedMissionIds = new Set<string>();
  private maxDepthReached = 0;

  // Submarine kinematics
  private subPos = new THREE.Vector3(0, -24, 0);
  private velocity = new THREE.Vector3();
  private yaw = 0;
  private yawVel = 0;
  private pitchTilt = 0;
  private rollTilt = 0;
  private energy = 100;
  private hull = 100;
  private collisionFlash = 0;

  // Camera orbit / look offsets
  private camYawOffset = 0;
  private camPitchOffset = 0.22;
  private camDistance = 12.5;
  private isDraggingCamera = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Input state (keyboard + touch)
  private keys: Record<string, boolean> = {};
  private joyX = 0; // -1..1 turn
  private joyY = 0; // -1..1 forward/back (up = +1)
  private touchAscend = false;
  private touchDescend = false;
  private touchScanning = false;

  // Scanning state
  private scanningTargetId: string | null = null;
  private scanningProgress = 0;
  private lastPingAt = 0;
  private lastTelemetryAt = 0;
  private lastBoundaryWarnAt = 0;

  // Lighting refs for depth modulation
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;

  constructor(
    container: HTMLElement,
    callbacks: EngineCallbacks,
    initial: {
      discoveredIds: string[];
      completedMissionIds: string[];
      maxDepthReached: number;
      quality: GraphicsQuality;
    },
  ) {
    this.container = container;
    this.callbacks = callbacks;
    initial.discoveredIds.forEach((id) => this.discoveredIds.add(id));
    initial.completedMissionIds.forEach((id) => this.completedMissionIds.add(id));
    this.maxDepthReached = initial.maxDepthReached;
    this.quality = initial.quality;

    // 1. Detect software WebGL
    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // 2. Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // 3. Scene & Fog
    this.scene = new THREE.Scene();
    _bgColor.copy(_shallowColor);
    this.scene.background = _bgColor.clone();
    this.fog = new THREE.FogExp2(0x063759, 0.0115);
    this.scene.fog = this.fog;

    // Procedural Studio Environment Map for metallic & glass PBR highlights
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 4. Camera
    this.camera = new THREE.PerspectiveCamera(
      62,
      Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
      0.15,
      360,
    );

    // 5. Three-Point Underwater Lighting
    this.hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x082032, 1.1);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xe0f7ff, 1.85);
    this.sunLight.position.set(-20, 65, -25);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 160;
    const d = 55;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    const rimLight = new THREE.DirectionalLight(0x0ea5e9, 0.55);
    rimLight.position.set(35, -15, 45);
    this.scene.add(rimLight);

    // 6. Textures, Submarine, and Ocean World
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.sub = createSubmarineModel(this.textures, this.isSoftwareGl);
    this.sub.root.position.copy(this.subPos);
    this.scene.add(this.sub.root);

    this.world = buildOceanWorld(this.scene, this.textures, this.isSoftwareGl);

    // 7. 3D Scan Target Reticle Ring
    const ringGeo = new THREE.RingGeometry(1.6, 2.0, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.scanRing = new THREE.Mesh(ringGeo, ringMat);
    this.scanRing.visible = false;
    this.scene.add(this.scanRing);

    this.applyGraphicsQuality(this.quality);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.updateCamera(1);
    this.startLoop();
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
    dom.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys[e.code] = true;
    if (this.status !== 'playing') return;

    if (e.code === 'Digit1') this.setGear(1);
    if (e.code === 'Digit2') this.setGear(2);
    if (e.code === 'Digit3') this.setGear(3);
    if (e.code === 'KeyC') this.cycleCameraMode();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    this.isDraggingCamera = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isDraggingCamera) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    this.camYawOffset -= dx * 0.0055;
    this.camPitchOffset = THREE.MathUtils.clamp(
      this.camPitchOffset + dy * 0.0045,
      -0.65,
      1.05,
    );
  };

  private onPointerUp = () => {
    this.isDraggingCamera = false;
  };

  private onWheel = (e: WheelEvent) => {
    if (this.cameraMode === 'cockpit') return;
    this.camDistance = THREE.MathUtils.clamp(
      this.camDistance + e.deltaY * 0.01,
      6.5,
      28,
    );
  };

  public setStatus(status: GameStatus) {
    this.status = status;
    this.clock.getDelta(); // reset delta spike on resume
  }

  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    if (mode === 'cockpit') {
      this.sub.cockpitFrame.visible = true;
      this.sub.hullMeshes.forEach((m) => (m.visible = false));
      this.camYawOffset = 0;
      this.camPitchOffset = 0;
    } else {
      this.sub.cockpitFrame.visible = false;
      this.sub.hullMeshes.forEach((m) => (m.visible = true));
      if (mode === 'orbit') {
        this.camDistance = 17;
        this.camPitchOffset = 0.42;
      } else {
        this.camDistance = 12.5;
        this.camPitchOffset = 0.22;
      }
    }
  }

  public cycleCameraMode(): CameraMode {
    const order: CameraMode[] = ['chase', 'cockpit', 'orbit'];
    const next = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.setCameraMode(next);
    return next;
  }

  public setGear(gear: SpeedGear) {
    this.gear = gear;
  }

  public applyGraphicsQuality(quality: GraphicsQuality) {
    this.quality = quality;
    const pr =
      this.isSoftwareGl || quality === 'lite'
        ? 1
        : Math.min(window.devicePixelRatio, 2);
    this.renderer.setPixelRatio(pr);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && quality === 'high';
    this.fog.density = quality === 'lite' ? 0.0145 : 0.0108;
    this.world.applyQuality(quality);
  }

  public setJoystick(x: number, y: number) {
    this.joyX = THREE.MathUtils.clamp(x, -1, 1);
    this.joyY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public setTouchVertical(ascend: boolean, descend: boolean) {
    this.touchAscend = ascend;
    this.touchDescend = descend;
  }

  public setTouchScanning(active: boolean) {
    this.touchScanning = active;
  }

  public syncProgress(
    discoveredIds: string[],
    completedMissionIds: string[],
    maxDepth: number,
  ) {
    this.discoveredIds = new Set(discoveredIds);
    this.completedMissionIds = new Set(completedMissionIds);
    this.maxDepthReached = maxDepth;
  }

  public resetSubmarine() {
    this.subPos.set(0, -24, 0);
    this.velocity.set(0, 0, 0);
    this.yaw = 0;
    this.yawVel = 0;
    this.pitchTilt = 0;
    this.rollTilt = 0;
    this.energy = 100;
    this.hull = 100;
    this.camYawOffset = 0;
    this.camPitchOffset = this.cameraMode === 'cockpit' ? 0 : 0.22;
    this.scanningProgress = 0;
    this.scanningTargetId = null;
  }

  public triggerSingleScanFeedback() {
    const nearest = this.findNearestTarget();
    if (!nearest) return;
    if (!nearest.inRange) {
      soundFX.playClick();
      this.callbacks.onWarning(
        'Obyekt juda uzoqda',
        `${nearest.name} — ${nearest.distance.toFixed(1)} m (Maks: ${MAX_SCAN_RANGE} m)`,
      );
    }
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(this.clock.getDelta(), 0.05);

      if (this.status === 'playing') {
        this.elapsedTime += dt;
        this.stepPhysics(dt);
        this.world.update(this.elapsedTime, dt, this.subPos);
        this.stepScanning(dt);
        this.updateAtmosphere();
        this.updateCamera(dt);
      } else if (this.status === 'title') {
        // Gentle idle showcase animation on title screen
        this.elapsedTime += dt;
        this.world.update(this.elapsedTime, dt, this.subPos);
        this.sub.propeller.rotation.z += dt * 4.5;
        this.sub.root.position.y = this.subPos.y + Math.sin(this.elapsedTime * 1.2) * 0.35;
        this.camYawOffset += dt * 0.14;
        this.updateAtmosphere();
        this.updateCamera(dt);
      }

      this.renderer.render(this.scene, this.camera);

      // Periodic HUD telemetry emission (~20Hz)
      const now = performance.now();
      if (now - this.lastTelemetryAt > 50) {
        this.lastTelemetryAt = now;
        this.emitTelemetry();
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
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

  private stepPhysics(dt: number) {
    // 1. Read keyboard + touch inputs
    const fwdInput =
      (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) -
      (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0) +
      this.joyY;

    const turnInput =
      (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0) -
      (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) -
      this.joyX;

    const vertInput =
      (this.keys['Space'] || this.keys['KeyE'] || this.touchAscend ? 1 : 0) -
      (this.keys['ShiftLeft'] ||
      this.keys['ShiftRight'] ||
      this.keys['KeyQ'] ||
      this.keys['KeyC'] ||
      this.touchDescend
        ? 1
        : 0);

    // 2. Energy & speed multiplier
    const gearMult = this.gear === 1 ? 0.65 : this.gear === 2 ? 1.0 : 1.55;
    const isMoving =
      Math.abs(fwdInput) > 0.05 ||
      Math.abs(vertInput) > 0.05 ||
      Math.abs(turnInput) > 0.05;

    let effectiveMult = gearMult;
    if (this.energy <= 0.5) {
      effectiveMult = 0.42; // Emergency reserve crawl
    } else if (isMoving) {
      const drainRate = this.gear === 3 ? 2.4 : this.gear === 2 ? 1.0 : 0.45;
      this.energy = Math.max(0, this.energy - drainRate * dt);
    } else {
      // Tiny idle recovery
      this.energy = Math.min(100, this.energy + 0.35 * dt);
    }

    // Check recharging sources (surface solar < 16m OR near crystal/hydrothermal vent)
    let recharging = false;
    if (-this.subPos.y < 16) {
      this.energy = Math.min(100, this.energy + 8.5 * dt);
      recharging = true;
    } else {
      for (let i = 0; i < this.world.discoverables.length; i++) {
        const d = this.world.discoverables[i];
        if (d.isRechargeSource) {
          if (this.subPos.distanceTo(d.group.position) < 16) {
            this.energy = Math.min(100, this.energy + 14.0 * dt);
            recharging = true;
            break;
          }
        }
      }
    }
    this.rechargingFlag = recharging;

    // 3. Yaw & forward/vertical thrust
    const turnAccel = 2.6;
    this.yawVel = THREE.MathUtils.damp(
      this.yawVel,
      THREE.MathUtils.clamp(turnInput, -1, 1) * turnAccel,
      6.5,
      dt,
    );
    this.yaw += this.yawVel * dt;

    // Auto-center chase camera yaw slightly when steering
    if (!this.isDraggingCamera && this.cameraMode === 'chase') {
      this.camYawOffset = THREE.MathUtils.damp(this.camYawOffset, 0, 2.2, dt);
    }

    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const thrust = 22 * effectiveMult;
    const vertThrust = 15 * effectiveMult;

    this.velocity.addScaledVector(
      _forward,
      THREE.MathUtils.clamp(fwdInput, -1, 1) * thrust * dt,
    );
    this.velocity.y += THREE.MathUtils.clamp(vertInput, -1, 1) * vertThrust * dt;

    // Hydrodynamic water drag
    const drag = Math.exp(-2.15 * dt);
    this.velocity.multiplyScalar(drag);

    // Move position
    this.subPos.addScaledVector(this.velocity, dt);

    // 4. Water surface clamp
    if (this.subPos.y > -2.0) {
      this.subPos.y = -2.0;
      if (this.velocity.y > 0) this.velocity.y = 0;
    }

    // 5. Seafloor heightmap collision
    const floorY = groundHeightAt(this.subPos.x, this.subPos.z);
    if (this.subPos.y < floorY + SUB_RADIUS + 0.6) {
      const impact = Math.abs(this.velocity.y);
      this.subPos.y = floorY + SUB_RADIUS + 0.6;
      if (this.velocity.y < 0) this.velocity.y *= -0.25;
      if (impact > 3.2) {
        this.registerBump(impact);
      }
    }

    // 6. Obstacle sphere colliders (rocks, corals, ship, chimneys)
    for (let i = 0; i < this.world.colliders.length; i++) {
      const c = this.world.colliders[i];
      _v1.set(this.subPos.x - c.x, this.subPos.y - c.y, this.subPos.z - c.z);
      const dist = _v1.length();
      const minDist = c.radius + SUB_RADIUS;
      if (dist < minDist && dist > 0.001) {
        _v1.divideScalar(dist);
        const overlap = minDist - dist;
        this.subPos.addScaledVector(_v1, overlap);
        const vn = this.velocity.dot(_v1);
        if (vn < 0) {
          this.velocity.addScaledVector(_v1, -1.25 * vn);
          if (-vn > 2.4) this.registerBump(-vn);
        }
      }
    }

    // 7. World perimeter boundary enforcement
    const horizDist = Math.hypot(this.subPos.x, this.subPos.z);
    if (horizDist > WORLD_RADIUS) {
      const scale = WORLD_RADIUS / horizDist;
      this.subPos.x *= scale;
      this.subPos.z *= scale;
      // Push velocity inward
      _v2.set(-this.subPos.x / WORLD_RADIUS, 0, -this.subPos.z / WORLD_RADIUS);
      this.velocity.addScaledVector(_v2, 8 * dt);
      const now = performance.now();
      if (now - this.lastBoundaryWarnAt > 4000) {
        this.lastBoundaryWarnAt = now;
        this.callbacks.onWarning(
          'Tadqiqot hududi chegarasi',
          'Chuqur bazalt qoyalari ortiga chiqish taqiqlanadi. Ichkariga qayting.',
        );
      }
    }

    // 8. Submarine visual attitude (pitch & roll banking)
    const targetPitch = THREE.MathUtils.clamp(this.velocity.y * 0.045, -0.35, 0.35);
    const targetRoll = THREE.MathUtils.clamp(this.yawVel * 0.14, -0.28, 0.28);
    this.pitchTilt = THREE.MathUtils.damp(this.pitchTilt, targetPitch, 6, dt);
    this.rollTilt = THREE.MathUtils.damp(this.rollTilt, targetRoll, 6, dt);

    this.sub.root.position.copy(this.subPos);
    this.sub.root.rotation.order = 'YXZ';
    this.sub.root.rotation.y = this.yaw;
    this.sub.root.rotation.x = this.pitchTilt;
    this.sub.root.rotation.z = this.rollTilt;

    // Spin propeller proportional to speed
    const speedMag = this.velocity.length();
    this.sub.propeller.rotation.z += dt * (2.5 + speedMag * 1.4);

    // Decay collision flash & slowly self-repair hull
    this.collisionFlash = Math.max(0, this.collisionFlash - dt * 2.2);
    this.hull = Math.min(100, this.hull + dt * 0.4);

    // Track max depth record & depth mission
    const currentDepth = Math.max(0, -this.subPos.y);
    if (currentDepth > this.maxDepthReached + 0.5) {
      this.maxDepthReached = Math.round(currentDepth);
      this.callbacks.onDepthRecord(this.maxDepthReached);
      this.checkMissions(currentDepth);
    }
  }

  private rechargingFlag = false;

  private registerBump(impact: number) {
    this.collisionFlash = 1;
    this.hull = Math.max(15, this.hull - Math.min(impact * 1.5, 12));
    soundFX.playCollision();
  }

  private stepScanning(dt: number) {
    const wantsScan = Boolean(this.keys['KeyF']) || this.touchScanning;
    const nearest = this.findNearestTarget();

    if (nearest && nearest.inRange) {
      this.scanRing.visible = true;
      const targetObj = this.world.discoverables.find(
        (d) => d.instanceId === nearest.instanceId,
      );
      if (targetObj) {
        this.scanRing.position.copy(targetObj.group.position);
        this.scanRing.position.y += 1.0;
        this.scanRing.lookAt(this.camera.position);
      }

      if (wantsScan) {
        if (this.scanningTargetId !== nearest.instanceId) {
          this.scanningTargetId = nearest.instanceId;
          this.scanningProgress = 0;
        }

        const now = performance.now();
        if (now - this.lastPingAt > 480) {
          this.lastPingAt = now;
          soundFX.playSonarPing();
        }

        this.scanningProgress += dt / SCAN_DURATION;
        const pulse = 1 + Math.sin(this.elapsedTime * 12) * 0.25;
        this.scanRing.scale.setScalar(pulse);

        if (this.scanningProgress >= 1) {
          this.completeScan(nearest.specId, nearest.name);
          this.scanningProgress = 0;
          this.scanningTargetId = null;
          this.touchScanning = false;
        }
      } else {
        this.scanningProgress = THREE.MathUtils.damp(this.scanningProgress, 0, 8, dt);
        this.scanRing.scale.setScalar(1.0);
      }
    } else {
      this.scanRing.visible = false;
      this.scanningProgress = 0;
      this.scanningTargetId = null;
    }
  }

  private completeScan(specId: string, _name: string) {
    const spec = DISCOVERABLES.find((d) => d.id === specId);
    if (!spec) return;
    const isFirstTime = !this.discoveredIds.has(specId);
    const pts = isFirstTime ? spec.points : Math.round(spec.points * 0.2);

    if (isFirstTime) {
      this.discoveredIds.add(specId);
      soundFX.playDiscovery();
    } else {
      soundFX.playSonarPing();
    }

    this.callbacks.onDiscover(specId, pts, isFirstTime);
    this.checkMissions(Math.max(0, -this.subPos.y));
  }

  private checkMissions(currentDepth: number) {
    MISSIONS.forEach((m) => {
      if (this.completedMissionIds.has(m.id)) return;
      let done = false;

      if (m.type === 'reach_depth' && m.targetDepth) {
        done = currentDepth >= m.targetDepth;
      } else if (m.type === 'scan_category' && m.targetCategory && m.targetCount) {
        const count = Array.from(this.discoveredIds).filter((id) => {
          const item = DISCOVERABLES.find((d) => d.id === id);
          return item?.category === m.targetCategory;
        }).length;
        done = count >= m.targetCount;
      } else if (m.type === 'scan_ids' && m.targetIds) {
        done = m.targetIds.every((id) => this.discoveredIds.has(id));
      } else if (m.type === 'total_scans' && m.targetCount) {
        done = this.discoveredIds.size >= m.targetCount;
      }

      if (done) {
        this.completedMissionIds.add(m.id);
        soundFX.playMissionComplete();
        this.callbacks.onMissionComplete(m.id, m.rewardPoints);
      }
    });
  }

  private updateAtmosphere() {
    // Deep blue water transitions darker with depth
    const depthRatio = THREE.MathUtils.clamp(-this.subPos.y / 140, 0, 1);
    _bgColor.copy(_shallowColor).lerp(_deepColor, depthRatio);
    (this.scene.background as THREE.Color).copy(_bgColor);
    this.fog.color.copy(_bgColor);
    this.sunLight.intensity = THREE.MathUtils.lerp(1.9, 0.45, depthRatio);
    this.hemiLight.intensity = THREE.MathUtils.lerp(1.15, 0.52, depthRatio);
  }

  private updateCamera(dt: number) {
    if (this.cameraMode === 'cockpit') {
      // Seated inside glass dome looking ahead
      _v1.set(0, 0.32, -1.82);
      _v1.applyEuler(this.sub.root.rotation);
      _v1.add(this.subPos);
      this.camera.position.copy(_v1);

      _v2.set(
        -Math.sin(this.yaw + this.camYawOffset) * 22,
        Math.sin(-this.camPitchOffset) * 14 + this.pitchTilt * 18,
        -Math.cos(this.yaw + this.camYawOffset) * 22,
      );
      _lookTarget.copy(_v1).add(_v2);
      this.camera.lookAt(_lookTarget);
      return;
    }

    const totalYaw = this.yaw + this.camYawOffset;
    const horizDist = Math.cos(this.camPitchOffset) * this.camDistance;
    const vertDist = Math.sin(this.camPitchOffset) * this.camDistance + 2.2;

    _camDesired.set(
      this.subPos.x + Math.sin(totalYaw) * horizDist,
      this.subPos.y + vertDist,
      this.subPos.z + Math.cos(totalYaw) * horizDist,
    );

    // Prevent camera from clipping under seafloor
    const camFloor = groundHeightAt(_camDesired.x, _camDesired.z) + 1.4;
    if (_camDesired.y < camFloor) _camDesired.y = camFloor;
    if (_camDesired.y > -0.6) _camDesired.y = -0.6;

    const dampFactor = 1 - Math.exp(-7.5 * dt);
    this.camera.position.lerp(_camDesired, dampFactor);

    _lookTarget.set(
      this.subPos.x - Math.sin(this.yaw) * 3.5,
      this.subPos.y + 0.8,
      this.subPos.z - Math.cos(this.yaw) * 3.5,
    );
    this.camera.lookAt(_lookTarget);
  }

  private findNearestTarget(): TargetInfo | null {
    let best: TargetInfo | null = null;
    let bestDist = Infinity;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;

    for (let i = 0; i < this.world.discoverables.length; i++) {
      const d = this.world.discoverables[i];
      const dist = this.subPos.distanceTo(d.group.position);
      if (dist < bestDist) {
        bestDist = dist;
        _proj.copy(d.group.position);
        _proj.y += 1.2;
        _proj.project(this.camera);
        const visibleOnScreen =
          _proj.z < 1 &&
          _proj.x >= -0.95 &&
          _proj.x <= 0.95 &&
          _proj.y >= -0.95 &&
          _proj.y <= 0.95;

        best = {
          instanceId: d.instanceId,
          specId: d.specId,
          name: d.name,
          category: d.category,
          distance: dist,
          maxScanRange: MAX_SCAN_RANGE,
          inRange: dist <= MAX_SCAN_RANGE,
          discovered: this.discoveredIds.has(d.specId),
          screenX: ((_proj.x + 1) / 2) * w,
          screenY: ((-_proj.y + 1) / 2) * h,
          visibleOnScreen,
        };
      }
    }
    return bestDist < 58 ? best : null;
  }

  private emitTelemetry() {
    const nearest = this.findNearestTarget();
    const blips: RadarBlip[] = this.world.discoverables.map((d) => ({
      id: d.instanceId,
      specId: d.specId,
      name: d.name,
      category: d.category,
      dx: d.group.position.x - this.subPos.x,
      dz: d.group.position.z - this.subPos.z,
      dy: d.group.position.y - this.subPos.y,
      discovered: this.discoveredIds.has(d.specId),
    }));

    // Heading in degrees (0 = North = -Z, 90 = East = +X)
    const rawDeg = ((-THREE.MathUtils.radToDeg(this.yaw) % 360) + 360) % 360;
    const horizDist = Math.hypot(this.subPos.x, this.subPos.z);

    this.callbacks.onTelemetry({
      depth: Math.max(0, -this.subPos.y),
      maxDepth: this.maxDepthReached,
      speedKnots: this.velocity.length() * 1.4,
      energy: this.energy,
      hull: this.hull,
      headingDeg: rawDeg,
      posX: this.subPos.x,
      posY: this.subPos.y,
      posZ: this.subPos.z,
      gear: this.gear,
      cameraMode: this.cameraMode,
      nearBoundary: horizDist > WORLD_RADIUS - 14,
      collisionFlash: this.collisionFlash,
      scanningProgress: this.scanningProgress,
      scanningTargetName:
        this.scanningProgress > 0 && nearest ? nearest.name : null,
      nearestTarget: nearest,
      radarBlips: blips,
      recharging: this.rechargingFlag,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('webglcontextlost', this.onContextLost);

    this.world.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
