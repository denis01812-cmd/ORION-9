import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { AudioEngine } from './AudioEngine';
import { DroneManager } from './DroneManager';
import { EconomyManager } from './EconomyManager';
import { InputCallbacks, InputManager } from './InputManager';
import { MiningSystem } from './MiningSystem';
import { ProceduralAssets } from './ProceduralAssets';
import { RefineryOutpost } from './RefineryOutpost';
import { RoverController } from './RoverController';
import { SaveManager } from './SaveManager';
import {
  CameraPreset,
  FloatingNotice,
  HudSnapshot,
  ORE_CONFIGS,
  OreType,
  UPGRADE_CONFIGS,
  UpgradeId,
} from './types';
import { WorldScene } from './WorldScene';

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

const CAMERA_DISTANCES: Record<CameraPreset, { dist: number; height: number; fov: number }> = {
  standard: { dist: 14.5, height: 6.8, fov: 56 },
  wide: { dist: 21.5, height: 10.5, fov: 62 },
  close: { dist: 9.2, height: 4.1, fov: 52 },
};

const _camDelta = new THREE.Vector3();
const _prevRoverPos = new THREE.Vector3();
const _rayMouse = new THREE.Vector2();

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly isSoftwareGl: boolean;

  private readonly assets: ProceduralAssets;
  private readonly world: WorldScene;
  private readonly saveManager: SaveManager;
  private readonly economy: EconomyManager;
  private readonly audio: AudioEngine;
  private readonly rover: RoverController;
  private readonly refinery: RefineryOutpost;
  private readonly mining: MiningSystem;
  private readonly drones: DroneManager;
  public readonly input: InputManager;

  private readonly raycaster = new THREE.Raycaster();
  private readonly clock = new THREE.Clock();

  private frameId = 0;
  private disposed = false;
  private contextLost = false;
  private cameraPreset: CameraPreset = 'standard';
  private userOrbiting = false;
  private desiredCamDistance = CAMERA_DISTANCES.standard.dist;
  private desiredCamFov = CAMERA_DISTANCES.standard.fov;

  private lastHudEmit = 0;
  private lastAutoSave = 0;
  private lastSavedAt: number | null = null;
  private noticeSeq = 1;
  private notices: FloatingNotice[] = [];
  private pointerDownPos = { x: 0, y: 0 };
  private wasBoosting = false;

  private readonly onHudUpdate: (snapshot: HudSnapshot) => void;
  private readonly onContextStatus: (lost: boolean) => void;
  private readonly onOpenBase?: () => void;
  private readonly onResizeBound: () => void;
  private readonly onPointerDownBound: (e: PointerEvent) => void;
  private readonly onPointerUpBound: (e: PointerEvent) => void;
  private readonly onBeforeUnloadBound: () => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    inputCallbacks: Omit<InputCallbacks, 'onUserInteract' | 'onToggleMute' | 'onCycleCamera' | 'onTurboSmelt'> & {
      onOpenBase?: () => void;
    },
    onContextStatus: (lost: boolean) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onContextStatus = onContextStatus;
    this.onOpenBase = inputCallbacks.onOpenBase;
    this.isSoftwareGl = detectSoftwareGl();

    // Initialize WebGLRenderer with Software-WebGL Guard
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Camera & OrbitControls (Third-person orbital camera)
    this.camera = new THREE.PerspectiveCamera(CAMERA_DISTANCES.standard.fov, width / height, 0.25, 420);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 7;
    this.controls.maxDistance = 30;
    this.controls.minPolarAngle = 0.22;
    this.controls.maxPolarAngle = Math.PI * 0.45;
    this.controls.addEventListener('start', () => {
      this.userOrbiting = true;
      this.audio.unlock();
    });
    this.controls.addEventListener('end', () => {
      this.userOrbiting = false;
      this.desiredCamDistance = this.camera.position.distanceTo(this.controls.target);
    });

    // Core Subsystems
    this.saveManager = new SaveManager();
    const initialSave = this.saveManager.load();
    this.lastSavedAt = initialSave.savedAt;
    this.economy = new EconomyManager(initialSave);
    this.audio = new AudioEngine();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.assets = new ProceduralAssets(maxAniso);
    this.world = new WorldScene(this.renderer, this.assets, this.isSoftwareGl);
    this.rover = new RoverController(this.world, this.assets, initialSave.roverPos, this.isSoftwareGl);
    this.refinery = new RefineryOutpost(this.world, this.assets);
    this.mining = new MiningSystem(this.world, this.assets);
    this.drones = new DroneManager(this.world, this.assets, this.isSoftwareGl);
    this.drones.syncDroneCount(this.economy.getActiveDroneCount(), this.rover, this.economy.getDroneTechTier());

    // Position camera behind rover
    const backX = this.rover.x - Math.sin(this.rover.yaw) * CAMERA_DISTANCES.standard.dist;
    const backZ = this.rover.z - Math.cos(this.rover.yaw) * CAMERA_DISTANCES.standard.dist;
    this.controls.target.set(this.rover.x, this.rover.y + 1.6, this.rover.z);
    this.camera.position.set(backX, this.rover.y + CAMERA_DISTANCES.standard.height, backZ);
    this.controls.update();
    _prevRoverPos.copy(this.rover.root.position);

    // Pre-warm shaders on GPU devices
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.world.scene, this.camera);
    }

    // Raycaster on Layer 1 for clickable ore nodes
    this.raycaster.layers.set(1);

    // Unified InputManager
    this.input = new InputManager({
      onToggleShop: inputCallbacks.onToggleShop,
      onToggleZen: inputCallbacks.onToggleZen,
      onUserInteract: () => this.audio.unlock(),
      onCycleCamera: () => this.cycleCameraPreset(),
      onTurboSmelt: () => {
        this.triggerTurboSmelt();
      },
      onToggleMute: () => {
        this.audio.toggleMute();
        this.emitHudSnapshot(true);
      },
    });

    // Event bindings
    this.onResizeBound = () => this.handleResize();
    window.addEventListener('resize', this.onResizeBound);

    this.onPointerDownBound = (e: PointerEvent) => {
      this.audio.unlock();
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    this.onPointerUpBound = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (moved < 6) {
        this.handleCanvasClick(e);
      }
    };
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDownBound);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUpBound);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      this.onContextStatus(true);
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.onContextStatus(false);
    });

    this.onBeforeUnloadBound = () => this.saveProgress();
    window.addEventListener('beforeunload', this.onBeforeUnloadBound);

    // Emit initial snapshot & start loop
    this.emitHudSnapshot(true);
    this.startLoop();
  }

  private handleCanvasClick(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _rayMouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _rayMouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_rayMouse, this.camera);
    const hits = this.raycaster.intersectObjects(
      [this.refinery.clickableMesh, ...this.mining.clickableMeshes],
      false,
    );
    if (hits.length > 0) {
      const hitObj = hits[0].object;
      if (hitObj.userData.isOutpost) {
        this.audio.playRefineryDeposit();
        this.onOpenBase?.();
        return;
      }

      const nodeId = hitObj.userData.nodeId as number | undefined;
      if (typeof nodeId === 'number') {
        this.mining.selectNodeById(nodeId);
        const node = this.mining.nodes.find((n) => n.id === nodeId);
        if (node && !node.depleted) {
          const dist = Math.hypot(node.x - this.rover.x, node.z - this.rover.z);
          if (dist > this.economy.getMagnetRadius()) {
            this.pushNotice(
              `Жила (${ORE_CONFIGS[node.oreType].name}) на дистанции ${Math.round(dist)} м — подъедьте ближе`,
              'cyan',
            );
          }
        }
      }
    }
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;

      const dt = Math.min(0.05, this.clock.getDelta());
      const elapsed = this.clock.elapsedTime;

      if (!this.contextLost) {
        this.stepSimulation(dt, elapsed);
        this.renderer.render(this.world.scene, this.camera);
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

  private afterDraw(cb: () => void): void {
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

  private stepSimulation(dt: number, elapsed: number): void {
    const throttle = this.input.getThrottle();
    const steer = this.input.getSteer();
    const wantBoost = this.input.isBoostPressed();
    const wantMine = this.input.isMiningPressed();

    const maxSpeed = this.economy.getRoverMaxSpeed();
    const cargoRatio = this.economy.getCargoUsed() / Math.max(1, this.economy.getCargoCapacity());

    _prevRoverPos.copy(this.rover.root.position);
    this.rover.update(
      dt,
      throttle,
      steer,
      wantBoost,
      maxSpeed,
      this.world,
      cargoRatio,
      this.mining.isCurrentlyMining,
    );
    if (!this.wasBoosting && this.rover.isBoosting) {
      this.audio.playBoostEngage();
    }
    this.wasBoosting = this.rover.isBoosting;

    // Move third-person camera target smoothly with rover without cancelling user orbit
    _camDelta.subVectors(this.rover.root.position, _prevRoverPos);
    this.camera.position.add(_camDelta);
    this.controls.target.add(_camDelta);

    // Smoothly keep target anchored onto rover center
    const anchorY = this.rover.y + 1.65;
    this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.rover.x, 12, dt);
    this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, anchorY, 10, dt);
    this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.rover.z, 12, dt);

    // Smooth camera FOV boost effect & preset distance transition
    const targetFov = this.desiredCamFov + (this.rover.isBoosting ? 7 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }
    if (!this.userOrbiting) {
      const currentDist = this.camera.position.distanceTo(this.controls.target);
      if (Math.abs(currentDist - this.desiredCamDistance) > 0.15) {
        const nextDist = THREE.MathUtils.damp(currentDist, this.desiredCamDistance, 6, dt);
        _camDelta.subVectors(this.camera.position, this.controls.target).normalize().multiplyScalar(nextDist);
        this.camera.position.copy(this.controls.target).add(_camDelta);
      }
    }
    this.controls.update();

    // Mining & Refinery & Drones
    this.mining.update(
      dt,
      elapsed,
      this.rover,
      wantMine,
      this.economy,
      this.audio,
      (oreType, addedCount, isRare) => {
        const cfg = ORE_CONFIGS[oreType];
        if (addedCount > 0) {
          const prefix = isRare ? 'Редкий ресурс! ' : '';
          const tone =
            oreType === 'quantum'
              ? 'purple'
              : oreType === 'titanite' || oreType === 'aetherium'
                ? 'amber'
                : 'cyan';
          this.pushNotice(`${prefix}+${addedCount} ${cfg.name}`, tone);
        } else {
          this.pushNotice('Трюм полон — вернитесь на базу', 'error');
        }
        this.saveProgress();
        this.emitHudSnapshot(true);
      },
      (msg) => this.pushNotice(msg, 'error'),
    );

    this.refinery.update(dt, elapsed, this.rover.x, this.rover.y, this.rover.z, this.economy, this.audio, (credits) => {
      this.pushNotice(`+${credits} кр. переработано`, 'amber');
      this.emitHudSnapshot(true);
    });

    this.drones.update(
      dt,
      elapsed,
      this.rover,
      this.economy,
      this.mining,
      this.refinery,
      this.audio,
      (oreType, toCargo, toBase) => {
        const cfg = ORE_CONFIGS[oreType];
        if (toCargo > 0 && toBase === 0) {
          this.pushNotice(`Дрон доставил в трюм: +${toCargo} ${cfg.name}`, 'cyan');
        } else if (toBase > 0) {
          this.pushNotice(`Дрон отправил на базу: +${toBase} ${cfg.name}`, 'amber');
        }
        this.emitHudSnapshot(true);
      },
    );
    this.world.update(elapsed, this.rover.x, this.rover.z);

    // Continuous audio update (rover, mining laser, escort drone chorus, refinery hum)
    this.audio.updateContinuous(
      Math.abs(this.rover.speed) / Math.max(1, maxSpeed),
      this.rover.isBoosting,
      this.mining.isCurrentlyMining,
      this.economy.getActiveDroneCount(),
      this.refinery.getQueueCount() > 0,
      Math.hypot(this.rover.x, this.rover.z),
      this.refinery.turboTimer > 0,
    );

    // Periodic autosave (every 5 seconds)
    if (elapsed - this.lastAutoSave > 5) {
      this.lastAutoSave = elapsed;
      this.saveProgress();
    }

    // Throttled HUD update (~15 Hz)
    if (elapsed - this.lastHudEmit > 0.065) {
      this.lastHudEmit = elapsed;
      this.emitHudSnapshot(false);
    }
  }

  public purchaseUpgrade(id: UpgradeId): boolean {
    this.audio.unlock();
    const prevDroneTier = this.economy.getDroneTechTier();
    const res = this.economy.purchaseUpgrade(id);
    if (res.ok) {
      this.audio.playUpgradeBuy();
      if (id === 'droneCount') {
        this.drones.syncDroneCount(
          this.economy.getActiveDroneCount(),
          this.rover,
          this.economy.getDroneTechTier(),
        );
      }
      const nextDroneTier = this.economy.getDroneTechTier();
      if (nextDroneTier > prevDroneTier && this.economy.getActiveDroneCount() > 0) {
        this.pushNotice(`Модернизация дронов до Тир ${nextDroneTier}!`, 'cyan');
      } else {
        this.pushNotice(`Улучшено: ${UPGRADE_CONFIGS[id].name}`, 'cyan');
      }
      this.saveProgress();
      this.emitHudSnapshot(true);
      return true;
    }
    this.audio.playError();
    return false;
  }

  public cycleCameraPreset(): CameraPreset {
    this.audio.unlock();
    this.audio.playUiClick();
    const order: CameraPreset[] = ['standard', 'wide', 'close'];
    const next = order[(order.indexOf(this.cameraPreset) + 1) % order.length];
    this.setCameraPreset(next);
    return next;
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.cameraPreset = preset;
    this.desiredCamDistance = CAMERA_DISTANCES[preset].dist;
    this.desiredCamFov = CAMERA_DISTANCES[preset].fov;
    this.emitHudSnapshot(true);
  }

  public triggerTurboSmelt(): boolean {
    this.audio.unlock();
    const ok = this.refinery.triggerTurboSmelt();
    if (ok) {
      this.audio.playTurboSmelt();
      this.pushNotice('Турбо-плавка базы активирована: скорость ×2.5', 'amber');
      this.emitHudSnapshot(true);
      return true;
    }
    this.audio.playError();
    this.pushNotice('Подъедьте к базе или загрузите руду для турбо-плавки', 'error');
    return false;
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    if (!muted) {
      this.audio.playUiClick();
    }
    this.emitHudSnapshot(true);
    return muted;
  }

  public toggleMusic(): boolean {
    this.audio.unlock();
    const enabled = this.audio.toggleMusic();
    this.audio.playUiClick();
    this.pushNotice(enabled ? 'Фоновая музыка включена' : 'Фоновая музыка выключена', 'cyan');
    this.emitHudSnapshot(true);
    return enabled;
  }

  public setMusicVolume(volume: number): void {
    this.audio.unlock();
    this.audio.setMusicVolume(volume);
    this.emitHudSnapshot(true);
  }

  public setSfxVolume(volume: number): void {
    this.audio.unlock();
    this.audio.setSfxVolume(volume);
    this.emitHudSnapshot(true);
  }

  public playUiClick(): void {
    this.audio.unlock();
    this.audio.playUiClick();
  }

  public previewSfx(): void {
    this.audio.unlock();
    this.audio.playDroneDeliver();
  }

  public saveProgress(): void {
    const data = this.economy.exportSaveData({
      x: this.rover.x,
      z: this.rover.z,
      yaw: this.rover.yaw,
    });
    this.lastSavedAt = this.saveManager.save(data);
    this.emitHudSnapshot(true);
  }

  public resetProgress(): void {
    const fresh = this.saveManager.clear();
    this.economy.resetFromSave(fresh);
    this.drones.syncDroneCount(0, this.rover, 1);
    this.rover.x = fresh.roverPos.x;
    this.rover.z = fresh.roverPos.z;
    this.rover.yaw = fresh.roverPos.yaw;
    this.rover.speed = 0;
    this.rover.boostEnergy = 1;
    this.rover.y = this.world.groundHeightAt(this.rover.x, this.rover.z);
    this.rover.root.position.set(this.rover.x, this.rover.y, this.rover.z);

    const backX = this.rover.x - Math.sin(this.rover.yaw) * CAMERA_DISTANCES[this.cameraPreset].dist;
    const backZ = this.rover.z - Math.cos(this.rover.yaw) * CAMERA_DISTANCES[this.cameraPreset].dist;
    this.controls.target.set(this.rover.x, this.rover.y + 1.6, this.rover.z);
    this.camera.position.set(backX, this.rover.y + CAMERA_DISTANCES[this.cameraPreset].height, backZ);
    this.controls.update();

    this.lastSavedAt = fresh.savedAt;
    this.pushNotice('Прогресс сброшен к стартовому состоянию', 'amber');
    this.emitHudSnapshot(true);
  }

  private pushNotice(text: string, tone: FloatingNotice['tone']): void {
    const id = this.noticeSeq++;
    this.notices = [...this.notices.slice(-2), { id, text, tone }];
    window.setTimeout(() => {
      if (this.disposed) return;
      this.notices = this.notices.filter((n) => n.id !== id);
      this.emitHudSnapshot(true);
    }, 2400);
  }

  private emitHudSnapshot(force: boolean): void {
    void force;
    const distToBase = Math.hypot(this.rover.x, this.rover.z);
    const angleToBase = Math.atan2(-this.rover.x, -this.rover.z);
    const baseBearingAngle = angleToBase - this.rover.yaw;

    this.onHudUpdate({
      credits: this.economy.credits,
      totalCreditsEarned: this.economy.totalCreditsEarned,
      totalMinedNodes: this.economy.totalMinedNodes,
      totalOreRefined: this.economy.totalOreRefined,
      cargo: { ...this.economy.cargo },
      cargoUsed: this.economy.getCargoUsed(),
      cargoCapacity: this.economy.getCargoCapacity(),
      speed: Math.abs(this.rover.speed),
      maxSpeed: this.economy.getRoverMaxSpeed(),
      boostEnergy: this.rover.boostEnergy,
      isBoosting: this.rover.isBoosting,
      isDocked: this.refinery.isRoverDocked,
      refineryQueueCount: this.refinery.getQueueCount(),
      refineryProgress: this.refinery.getCurrentProgress(),
      refineryTurboLeft: this.refinery.turboTimer,
      upgrades: { ...this.economy.upgrades },
      activeDroneCount: this.economy.getActiveDroneCount(),
      droneTechTier: this.economy.getDroneTechTier(),
      droneWorkRange: this.economy.getDroneWorkRange(),
      droneMiningRate: this.economy.getDroneMiningRate(),
      targetNode: this.mining.activeTargetSnapshot,
      distanceToBase: distToBase,
      baseBearingAngle,
      currentZoneName: this.world.getZoneName(this.rover.x, this.rover.z),
      muted: this.audio.isMuted(),
      musicEnabled: this.audio.isMusicEnabled(),
      musicVolume: this.audio.getMusicVolume(),
      sfxVolume: this.audio.getSfxVolume(),
      cameraPreset: this.cameraPreset,
      lastSavedAt: this.lastSavedAt,
      notices: this.notices,
    });
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    this.saveProgress();

    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('beforeunload', this.onBeforeUnloadBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUpBound);

    this.input.dispose();
    this.controls.dispose();
    this.drones.dispose();
    this.mining.dispose();
    this.refinery.dispose();
    this.rover.dispose();
    this.world.dispose();
    this.assets.dispose();
    this.audio.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
