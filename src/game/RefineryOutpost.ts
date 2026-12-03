import * as THREE from 'three';
import { AudioEngine } from './AudioEngine';
import { EconomyManager } from './EconomyManager';
import { ProceduralAssets } from './ProceduralAssets';
import { ORE_CONFIGS, OreType, RefineryJob } from './types';
import { WorldScene } from './WorldScene';

interface TransferOrb {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  t: number;
  active: boolean;
}

interface ExhaustParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
}

export class RefineryOutpost {
  public readonly root: THREE.Group;
  public readonly dockRadius = 11.4;
  public readonly clickableMesh: THREE.Mesh;
  public isRoverDocked = false;
  public turboTimer = 0;

  private readonly radarGroup: THREE.Group;
  private readonly craneYawGroup: THREE.Group;
  private readonly craneBoomGroup: THREE.Group;
  private readonly turbineGroup: THREE.Group;
  private readonly plasmaCore: THREE.Mesh;
  private readonly coolingRings: THREE.Mesh[] = [];
  private readonly dockPylonsMat: THREE.MeshStandardMaterial;
  private readonly dockRingMat: THREE.MeshStandardMaterial;
  private readonly plasmaMat: THREE.MeshStandardMaterial;
  private readonly queue: RefineryJob[] = [];
  private readonly transferOrbs: TransferOrb[] = [];

  private readonly steamParticles: ExhaustParticle[] = [];
  private readonly steamPoints: THREE.Points;
  private readonly steamPositions: Float32Array;
  private readonly maxSteam = 90;
  private steamEmitAccum = 0;

  private currentJobProgress = 0;
  private transferCooldown = 0;
  private craneYaw = 0;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(world: WorldScene, assets: ProceduralAssets) {
    this.root = new THREE.Group();
    const baseY = world.groundHeightAt(0, 0);
    this.root.position.set(0, baseY, 0);

    const darkSteel = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.65,
      metalness: 0.55,
    });
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      map: assets.hullPanelTexture,
      roughness: 0.34,
      metalness: 0.78,
    });
    const amberAccent = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.75,
      roughness: 0.3,
      metalness: 0.6,
    });
    this.dockRingMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    this.dockPylonsMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.2,
      roughness: 0.2,
    });
    this.plasmaMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
      roughness: 0.15,
    });
    this.disposables.push(
      darkSteel,
      hullMat,
      amberAccent,
      this.dockRingMat,
      this.dockPylonsMat,
      this.plasmaMat,
    );

    // 1. Octagonal Landing / Docking Pad
    const padGeo = new THREE.CylinderGeometry(11.6, 12.3, 0.26, 16);
    const padMat = new THREE.MeshStandardMaterial({
      map: assets.landingPadTexture,
      roughness: 0.75,
      metalness: 0.28,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.y = 0.13;
    pad.receiveShadow = true;
    this.root.add(pad);
    this.disposables.push(padGeo, padMat);

    // 2. Perimeter Glowing Docking Ring + 6 Docking Light Bollards
    const ringGeo = new THREE.TorusGeometry(11.2, 0.14, 10, 48);
    ringGeo.rotateX(Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, this.dockRingMat);
    ring.position.y = 0.28;
    this.root.add(ring);

    const bollardGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.9, 8);
    const bollardLampGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bx = Math.cos(a) * 11.4;
      const bz = Math.sin(a) * 11.4;
      const bollard = new THREE.Mesh(bollardGeo, darkSteel);
      bollard.position.set(bx, 0.5, bz);
      bollard.castShadow = true;
      const lamp = new THREE.Mesh(bollardLampGeo, this.dockPylonsMat);
      lamp.position.set(bx, 1.02, bz);
      this.root.add(bollard, lamp);
    }
    this.disposables.push(ringGeo, bollardGeo, bollardLampGeo);

    // 3. Central Refinery Foundation Core
    const plinthGeo = new THREE.CylinderGeometry(3.8, 4.4, 1.35, 8);
    const plinth = new THREE.Mesh(plinthGeo, darkSteel);
    plinth.position.y = 0.85;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.root.add(plinth);
    this.disposables.push(plinthGeo);

    // 4. Smelter Containment Frame (4 Pillars)
    const pillarGeo = new THREE.BoxGeometry(0.68, 5.4, 0.68);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const p = new THREE.Mesh(pillarGeo, hullMat);
      p.position.set(Math.cos(a) * 2.58, 4.1, Math.sin(a) * 2.58);
      p.castShadow = true;
      this.root.add(p);
    }
    this.disposables.push(pillarGeo);

    // 5. Glowing Plasma Smelter Core + Spinning Internal Turbine Blades
    const coreGeo = new THREE.CylinderGeometry(1.12, 1.12, 3.9, 16);
    this.plasmaCore = new THREE.Mesh(coreGeo, this.plasmaMat);
    this.plasmaCore.position.y = 3.7;
    this.root.add(this.plasmaCore);

    this.turbineGroup = new THREE.Group();
    this.turbineGroup.position.y = 3.7;
    this.root.add(this.turbineGroup);

    const bladeGeo = new THREE.BoxGeometry(2.85, 0.28, 0.16);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(bladeGeo, hullMat);
      blade.position.y = -1.1 + b * 1.1;
      blade.rotation.y = (b / 3) * Math.PI;
      this.turbineGroup.add(blade);
    }
    this.disposables.push(coreGeo, bladeGeo);

    // 6. Animated Cooling Rings around Plasma Core
    const coolGeo = new THREE.TorusGeometry(1.78, 0.15, 10, 24);
    coolGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 3; i++) {
      const rMesh = new THREE.Mesh(coolGeo, hullMat);
      rMesh.position.y = 2.4 + i * 1.15;
      rMesh.castShadow = true;
      this.root.add(rMesh);
      this.coolingRings.push(rMesh);
    }
    this.disposables.push(coolGeo);

    // 7. Upper Crown Platform & Exhaust Stacks
    const crownGeo = new THREE.CylinderGeometry(3.0, 3.5, 0.95, 8);
    const crown = new THREE.Mesh(crownGeo, darkSteel);
    crown.position.y = 7.1;
    crown.castShadow = true;
    this.root.add(crown);

    const stackGeo = new THREE.CylinderGeometry(0.34, 0.48, 2.5, 10);
    for (const sx of [-1.45, 1.45]) {
      const stack = new THREE.Mesh(stackGeo, hullMat);
      stack.position.set(sx, 8.35, -0.8);
      stack.castShadow = true;
      this.root.add(stack);
    }
    this.disposables.push(crownGeo, stackGeo);

    // 8. Ore Storage Silos + Glowing Interactive Terminal Kiosk
    const siloGeo = new THREE.CylinderGeometry(0.95, 0.95, 3.5, 12);
    const siloCapGeo = new THREE.SphereGeometry(0.95, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    for (const side of [-1, 1]) {
      const silo = new THREE.Mesh(siloGeo, hullMat);
      silo.position.set(side * 3.15, 2.95, 0);
      silo.castShadow = true;
      const cap = new THREE.Mesh(siloCapGeo, amberAccent);
      cap.position.set(side * 3.15, 4.7, 0);
      this.root.add(silo, cap);
    }

    const kioskGeo = new THREE.BoxGeometry(1.4, 2.1, 0.9);
    const kiosk = new THREE.Mesh(kioskGeo, darkSteel);
    kiosk.position.set(0, 1.3, 4.15);
    kiosk.castShadow = true;
    const screenGeo = new THREE.PlaneGeometry(1.05, 0.72);
    const screen = new THREE.Mesh(screenGeo, this.dockRingMat);
    screen.position.set(0, 1.75, 4.62);
    this.root.add(kiosk, screen);
    this.disposables.push(siloGeo, siloCapGeo, kioskGeo, screenGeo);

    // 9. Articulated Unloading Manipulator Crane Arm
    this.craneYawGroup = new THREE.Group();
    this.craneYawGroup.position.set(0, 7.6, 0);
    this.root.add(this.craneYawGroup);

    const craneTurretGeo = new THREE.CylinderGeometry(0.55, 0.65, 0.6, 10);
    const craneTurret = new THREE.Mesh(craneTurretGeo, amberAccent);
    this.craneYawGroup.add(craneTurret);

    this.craneBoomGroup = new THREE.Group();
    this.craneBoomGroup.position.set(0, 0.2, 0);
    this.craneYawGroup.add(this.craneBoomGroup);

    const boomGeo = new THREE.BoxGeometry(0.32, 0.32, 6.4);
    boomGeo.translate(0, 0, 3.2);
    const boom = new THREE.Mesh(boomGeo, hullMat);
    boom.castShadow = true;
    const emitterHeadGeo = new THREE.SphereGeometry(0.32, 10, 8);
    const emitterHead = new THREE.Mesh(emitterHeadGeo, this.dockRingMat);
    emitterHead.position.set(0, -0.1, 6.4);
    this.craneBoomGroup.add(boom, emitterHead);
    this.disposables.push(craneTurretGeo, boomGeo, emitterHeadGeo);

    // 10. Rotating Sector Scanner Radar Dish
    this.radarGroup = new THREE.Group();
    this.radarGroup.position.set(0, 8.2, -0.2);
    this.root.add(this.radarGroup);

    const mastGeo = new THREE.CylinderGeometry(0.14, 0.22, 1.8, 8);
    const mast = new THREE.Mesh(mastGeo, hullMat);
    mast.position.y = 0.9;
    const dishGeo = new THREE.CylinderGeometry(1.05, 0.25, 0.42, 14, 1, true);
    dishGeo.rotateX(Math.PI / 3);
    const dish = new THREE.Mesh(dishGeo, hullMat);
    dish.position.set(0, 1.9, 0.22);
    const feedGeo = new THREE.SphereGeometry(0.15, 8, 8);
    const feed = new THREE.Mesh(feedGeo, this.dockRingMat);
    feed.position.set(0, 2.1, 0.58);
    this.radarGroup.add(mast, dish, feed);
    this.disposables.push(mastGeo, dishGeo, feedGeo);

    // 11. Clickable Invisible Hit Cylinder for Interactive Base Selection
    const hitGeo = new THREE.CylinderGeometry(4.8, 5.2, 9.2, 10);
    hitGeo.translate(0, 4.6, 0);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.clickableMesh = new THREE.Mesh(hitGeo, hitMat);
    this.clickableMesh.layers.set(1);
    this.clickableMesh.userData.isOutpost = true;
    this.root.add(this.clickableMesh);
    this.disposables.push(hitGeo, hitMat);

    // 12. Pooled Arcing Ore Transfer Orbs (Rover -> Refinery Core)
    const orbGeo = new THREE.OctahedronGeometry(0.28, 0);
    this.disposables.push(orbGeo);
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x06b6d4,
        emissiveIntensity: 1.6,
        roughness: 0.2,
      });
      const mesh = new THREE.Mesh(orbGeo, mat);
      mesh.visible = false;
      world.scene.add(mesh);
      this.transferOrbs.push({
        mesh,
        mat,
        startPos: new THREE.Vector3(),
        endPos: new THREE.Vector3(),
        t: 0,
        active: false,
      });
      this.disposables.push(mat);
    }

    // 13. Exhaust Plume Steam Particles from Twin Smelter Stacks
    this.steamPositions = new Float32Array(this.maxSteam * 3);
    for (let i = 0; i < this.maxSteam; i++) {
      this.steamParticles.push({
        pos: new THREE.Vector3(0, -999, 0),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1.5,
        active: false,
      });
      this.steamPositions[i * 3 + 1] = -999;
    }
    const steamGeo = new THREE.BufferGeometry();
    steamGeo.setAttribute('position', new THREE.BufferAttribute(this.steamPositions, 3));
    const steamMat = new THREE.PointsMaterial({
      size: 1.05,
      map: assets.particleTexture,
      color: 0xfde68a,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.steamPoints = new THREE.Points(steamGeo, steamMat);
    this.steamPoints.frustumCulled = false;
    world.scene.add(this.steamPoints);
    this.disposables.push(steamGeo, steamMat);

    // Outpost Beacon PointLight
    const beaconLight = new THREE.PointLight(0x06b6d4, 22, 36, 1.5);
    beaconLight.position.set(0, 5.5, 0);
    this.root.add(beaconLight);

    world.scene.add(this.root);
  }

  public triggerTurboSmelt(): boolean {
    if (this.queue.length === 0 && !this.isRoverDocked) return false;
    this.turboTimer = 8.0;
    return true;
  }

  public getQueueCount(): number {
    let total = 0;
    for (let i = 0; i < this.queue.length; i++) {
      total += this.queue[i].amount;
    }
    return total;
  }

  public getCurrentProgress(): number {
    return this.queue.length > 0 ? this.currentJobProgress : 0;
  }

  public enqueueOre(oreType: OreType, amount: number, valuePerUnit: number): void {
    this.queue.push({ oreType, amount, valuePerUnit });
  }

  private spawnTransferOrb(roverX: number, roverY: number, roverZ: number, oreType: OreType): void {
    const cfg = ORE_CONFIGS[oreType];
    for (let i = 0; i < this.transferOrbs.length; i++) {
      const orb = this.transferOrbs[i];
      if (!orb.active) {
        orb.active = true;
        orb.t = 0;
        orb.startPos.set(roverX, roverY + 1.8, roverZ);
        orb.endPos.set(0, this.root.position.y + 4.0, 0);
        orb.mat.color.setHex(cfg.colorHex);
        orb.mat.emissive.setHex(cfg.emissiveHex);
        orb.mesh.position.copy(orb.startPos);
        orb.mesh.visible = true;
        return;
      }
    }
  }

  private emitExhaustSteam(stackSide: number): void {
    for (let i = 0; i < this.steamParticles.length; i++) {
      const p = this.steamParticles[i];
      if (!p.active) {
        p.active = true;
        p.life = 0;
        p.maxLife = 1.2 + Math.random() * 0.9;
        p.pos.set(
          stackSide * 1.45 + (Math.random() - 0.5) * 0.25,
          this.root.position.y + 9.6,
          -0.8 + (Math.random() - 0.5) * 0.25,
        );
        p.vel.set((Math.random() - 0.5) * 0.9, 2.8 + Math.random() * 1.6, (Math.random() - 0.5) * 0.9);
        return;
      }
    }
  }

  public update(
    dt: number,
    elapsed: number,
    roverX: number,
    roverY: number,
    roverZ: number,
    economy: EconomyManager,
    audio: AudioEngine,
    onCreditEarned: (credits: number, oreType: OreType) => void,
  ): void {
    const dist = Math.hypot(roverX, roverZ);
    const nextDocked = dist <= this.dockRadius && dist >= 3.2;
    if (nextDocked !== this.isRoverDocked) {
      this.isRoverDocked = nextDocked;
      audio.playDockStateChange(nextDocked);
    }

    if (this.turboTimer > 0) {
      this.turboTimer = Math.max(0, this.turboTimer - dt);
    }

    // Transfer ore from rover cargo bay into refinery queue when docked
    if (this.isRoverDocked) {
      this.transferCooldown -= dt;
      if (this.transferCooldown <= 0) {
        const ore = economy.popOneCargoUnit();
        if (ore) {
          this.enqueueOre(ore, 1, economy.getOreUnitCreditValue(ore));
          this.spawnTransferOrb(roverX, roverY, roverZ, ore);
          this.transferCooldown = 0.14;
          audio.playRefineryDeposit();
        }
      }
    } else {
      this.transferCooldown = 0;
    }

    // Process smelting queue (boosted 2.5x during interactive Turbo Smelt!)
    const turboMult = this.turboTimer > 0 ? 2.5 : 1.0;
    if (this.queue.length > 0) {
      const duration = economy.getRefineryDurationSeconds();
      this.currentJobProgress += (dt * turboMult) / duration;
      while (this.currentJobProgress >= 1 && this.queue.length > 0) {
        this.currentJobProgress -= 1;
        const job = this.queue[0];
        job.amount -= 1;
        economy.addCredits(job.valuePerUnit);
        economy.totalOreRefined += 1;
        audio.playCreditEarned();
        onCreditEarned(job.valuePerUnit, job.oreType);
        if (job.amount <= 0) {
          this.queue.shift();
          if (this.queue.length === 0) {
            this.currentJobProgress = 0;
          }
        }
      }
    }

    // Update arcing ore transfer orbs
    for (let i = 0; i < this.transferOrbs.length; i++) {
      const orb = this.transferOrbs[i];
      if (!orb.active) continue;
      orb.t += dt * 2.2;
      if (orb.t >= 1) {
        orb.active = false;
        orb.mesh.visible = false;
        continue;
      }
      const arcY = Math.sin(orb.t * Math.PI) * 3.8;
      orb.mesh.position.lerpVectors(orb.startPos, orb.endPos, orb.t);
      orb.mesh.position.y += arcY;
      orb.mesh.rotation.x += dt * 8;
      orb.mesh.rotation.y += dt * 6;
    }

    // Smelter visual animations
    this.radarGroup.rotation.y = elapsed * 0.9;
    const activeSmelt = this.queue.length > 0;
    const spinSpeed = activeSmelt ? (this.turboTimer > 0 ? 7.5 : 3.2) : 0.4;
    this.turbineGroup.rotation.y += dt * spinSpeed;

    for (let i = 0; i < this.coolingRings.length; i++) {
      const r = this.coolingRings[i];
      r.position.y =
        2.5 + i * 1.15 + Math.sin(elapsed * (activeSmelt ? 5.2 * turboMult : 1.5) + i * 1.4) * 0.16;
    }

    this.plasmaMat.emissiveIntensity = activeSmelt
      ? (this.turboTimer > 0 ? 3.5 : 2.3) + Math.sin(elapsed * 12) * 0.55
      : 1.05;
    this.plasmaMat.color.setHex(this.turboTimer > 0 ? 0xfef08a : 0xf59e0b);

    const dockHex = this.isRoverDocked ? 0xf59e0b : 0x06b6d4;
    this.dockRingMat.color.setHex(dockHex);
    this.dockRingMat.emissive.setHex(dockHex);
    this.dockPylonsMat.color.setHex(dockHex);
    this.dockPylonsMat.emissive.setHex(dockHex);

    // Crane arm rotates toward rover when docked
    const targetCraneYaw = this.isRoverDocked ? Math.atan2(roverX, roverZ) : elapsed * 0.25;
    let diff = targetCraneYaw - this.craneYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.craneYaw += diff * (1 - Math.exp(-5 * dt));
    this.craneYawGroup.rotation.y = this.craneYaw;
    this.craneBoomGroup.rotation.x = THREE.MathUtils.damp(
      this.craneBoomGroup.rotation.x,
      this.isRoverDocked ? 0.24 : -0.14,
      6,
      dt,
    );

    // Exhaust steam from stacks when smelting
    if (activeSmelt) {
      this.steamEmitAccum += dt * (this.turboTimer > 0 ? 32 : 14);
      while (this.steamEmitAccum >= 1) {
        this.steamEmitAccum -= 1;
        this.emitExhaustSteam(Math.random() < 0.5 ? -1 : 1);
      }
    }
    for (let i = 0; i < this.maxSteam; i++) {
      const p = this.steamParticles[i];
      if (!p.active) {
        this.steamPositions[i * 3 + 1] = -999;
        continue;
      }
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.steamPositions[i * 3 + 1] = -999;
        continue;
      }
      p.pos.addScaledVector(p.vel, dt);
      this.steamPositions[i * 3] = p.pos.x;
      this.steamPositions[i * 3 + 1] = p.pos.y;
      this.steamPositions[i * 3 + 2] = p.pos.z;
    }
    this.steamPoints.geometry.attributes.position.needsUpdate = true;
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
