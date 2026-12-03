import * as THREE from 'three';
import { AudioEngine } from './AudioEngine';
import { EconomyManager } from './EconomyManager';
import { ProceduralAssets } from './ProceduralAssets';
import { RoverController } from './RoverController';
import { ORE_CONFIGS, OreType, TargetNodeSnapshot } from './types';
import { PLANET_CAVES, PLANET_CRATERS, WorldScene } from './WorldScene';

export interface OreNodeEntity {
  id: number;
  oreType: OreType;
  group: THREE.Group;
  crystalGroup: THREE.Group;
  hitBox: THREE.Mesh;
  rareRing: THREE.Mesh | null;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  depleted: boolean;
  respawnTimer: number;
  claimedByDroneId: number | null;
  isRare: boolean;
}

interface FlyingOreShard {
  mesh: THREE.Mesh;
  oreType: OreType;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  active: boolean;
}

interface SparkParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  color: THREE.Color;
  gravity: number;
  active: boolean;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  active: boolean;
}

const _tmpVec = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();
const _beamUp = new THREE.Vector3(0, 1, 0);
const _beamQuat = new THREE.Quaternion();

export class MiningSystem {
  public readonly nodes: OreNodeEntity[] = [];
  public readonly clickableMeshes: THREE.Mesh[] = [];
  public manualSelectedNodeId: number | null = null;
  public activeTargetSnapshot: TargetNodeSnapshot | null = null;
  public isCurrentlyMining = false;

  private readonly laserGroup: THREE.Group;
  private readonly laserOuter: THREE.Mesh;
  private readonly laserInner: THREE.Mesh;
  private readonly laserMat: THREE.MeshBasicMaterial;
  private readonly hitFlareMesh: THREE.Mesh;
  private readonly hitFlareMat: THREE.MeshBasicMaterial;
  private readonly targetRing: THREE.Mesh;
  private readonly targetRingMat: THREE.MeshBasicMaterial;

  private readonly shards: FlyingOreShard[] = [];
  private readonly sparks: SparkParticle[] = [];
  private readonly shockwaves: ShockwaveRing[] = [];
  private readonly sparkPoints: THREE.Points;
  private readonly sparkPositions: Float32Array;
  private readonly sparkColors: Float32Array;
  private readonly maxSparks = 240;

  private readonly disposables: Array<{ dispose: () => void }> = [];
  private sparkEmitAccum = 0;

  constructor(world: WorldScene, assets: ProceduralAssets) {
    this.spawnOreNodes(world);

    // Mining Laser Beam (outer glow + inner white core)
    this.laserGroup = new THREE.Group();
    this.laserGroup.visible = false;

    const outerGeo = new THREE.CylinderGeometry(0.13, 0.17, 1, 8, 1, true);
    outerGeo.translate(0, 0.5, 0);
    this.laserMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.laserOuter = new THREE.Mesh(outerGeo, this.laserMat);

    const innerGeo = new THREE.CylinderGeometry(0.04, 0.05, 1, 6);
    innerGeo.translate(0, 0.5, 0);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xf0f9ff,
      transparent: true,
      opacity: 0.96,
    });
    this.laserInner = new THREE.Mesh(innerGeo, innerMat);

    this.laserGroup.add(this.laserOuter, this.laserInner);
    world.scene.add(this.laserGroup);
    this.disposables.push(outerGeo, innerGeo, this.laserMat, innerMat);

    // Impact Flare Sphere at laser contact point
    const flareGeo = new THREE.SphereGeometry(0.45, 12, 10);
    this.hitFlareMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.hitFlareMesh = new THREE.Mesh(flareGeo, this.hitFlareMat);
    this.hitFlareMesh.visible = false;
    world.scene.add(this.hitFlareMesh);
    this.disposables.push(flareGeo, this.hitFlareMat);

    // Target Highlight Ring around selected/nearest ore node
    const ringGeo = new THREE.RingGeometry(1.5, 1.82, 24);
    ringGeo.rotateX(-Math.PI / 2);
    this.targetRingMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
    });
    this.targetRing = new THREE.Mesh(ringGeo, this.targetRingMat);
    this.targetRing.visible = false;
    world.scene.add(this.targetRing);
    this.disposables.push(ringGeo, this.targetRingMat);

    // Shockwave Ring Pool for node break bursts
    const shockGeo = new THREE.RingGeometry(0.6, 1.0, 24);
    shockGeo.rotateX(-Math.PI / 2);
    this.disposables.push(shockGeo);
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(shockGeo, mat);
      mesh.visible = false;
      world.scene.add(mesh);
      this.shockwaves.push({ mesh, mat, age: 0, active: false });
      this.disposables.push(mat);
    }

    // Pooled Magnetic Ore Shards
    const shardGeo = new THREE.OctahedronGeometry(0.3, 0);
    for (let i = 0; i < 48; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 1.25,
        roughness: 0.18,
        metalness: 0.35,
      });
      const mesh = new THREE.Mesh(shardGeo, mat);
      mesh.visible = false;
      world.scene.add(mesh);
      this.shards.push({
        mesh,
        oreType: 'silicate',
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        active: false,
      });
      this.disposables.push(mat);
    }
    this.disposables.push(shardGeo);

    // Pooled Spark & Regolith Dust Particle System
    this.sparkPositions = new Float32Array(this.maxSparks * 3);
    this.sparkColors = new Float32Array(this.maxSparks * 3);
    for (let i = 0; i < this.maxSparks; i++) {
      this.sparks.push({
        pos: new THREE.Vector3(0, -999, 0),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.4,
        color: new THREE.Color(0x38bdf8),
        gravity: 14,
        active: false,
      });
      this.sparkPositions[i * 3 + 1] = -999;
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPositions, 3));
    sparkGeo.setAttribute('color', new THREE.BufferAttribute(this.sparkColors, 3));
    const sparkMat = new THREE.PointsMaterial({
      size: 0.58,
      map: assets.particleTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    this.sparkPoints.frustumCulled = false;
    world.scene.add(this.sparkPoints);
    this.disposables.push(sparkGeo, sparkMat);
  }

  private spawnOreNodes(world: WorldScene): void {
    const baseRockGeo = new THREE.DodecahedronGeometry(1.2, 0);
    baseRockGeo.scale(1.25, 0.5, 1.25);
    const baseRockMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.88,
      metalness: 0.14,
      flatShading: true,
    });
    const prismGeo = new THREE.ConeGeometry(0.32, 1.65, 5);
    prismGeo.translate(0, 0.78, 0);
    const cubeClusterGeo = new THREE.BoxGeometry(0.55, 1.15, 0.55);
    cubeClusterGeo.translate(0, 0.55, 0);
    const geodeGeo = new THREE.DodecahedronGeometry(0.68, 0);
    geodeGeo.translate(0, 0.58, 0);
    const monolithGeo = new THREE.OctahedronGeometry(0.78, 0);
    monolithGeo.scale(0.75, 1.55, 0.75);
    const rareAuraGeo = new THREE.RingGeometry(1.15, 1.38, 24);
    rareAuraGeo.rotateX(-Math.PI / 2);

    const hitGeo = new THREE.CylinderGeometry(1.8, 1.8, 2.8, 8);
    hitGeo.translate(0, 1.2, 0);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.disposables.push(
      baseRockGeo,
      baseRockMat,
      prismGeo,
      cubeClusterGeo,
      geodeGeo,
      monolithGeo,
      rareAuraGeo,
      hitGeo,
      hitMat,
    );

    const distribution: Array<{ type: OreType; count: number; preferCaves?: boolean; preferCraters?: boolean }> = [
      { type: 'silicate', count: 16 },
      { type: 'cobalt', count: 12 },
      { type: 'obsidian', count: 10, preferCraters: true },
      { type: 'titanite', count: 10 },
      { type: 'plasma_quartz', count: 8, preferCaves: true },
      { type: 'quantum', count: 8 },
      { type: 'aetherium', count: 6, preferCaves: true },
    ];

    let idCounter = 1;
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (const spec of distribution) {
      const cfg = ORE_CONFIGS[spec.type];
      const crystalMat = new THREE.MeshStandardMaterial({
        color: cfg.colorHex,
        emissive: cfg.emissiveHex,
        emissiveIntensity: cfg.isRare ? 1.25 : 0.85,
        roughness: 0.16,
        metalness: cfg.shapeStyle === 'monolith' ? 0.55 : 0.35,
        flatShading: true,
      });
      const rareRingMat = cfg.isRare
        ? new THREE.MeshBasicMaterial({
            color: cfg.colorHex,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.55,
          })
        : null;
      this.disposables.push(crystalMat);
      if (rareRingMat) this.disposables.push(rareRingMat);

      for (let i = 0; i < spec.count; i++) {
        let x = 0;
        let z = 0;

        // Place half of cave-preferring rare ores directly inside the 4 3D caves!
        if (spec.preferCaves && i < PLANET_CAVES.length) {
          const cv = PLANET_CAVES[i];
          const offsetAlong = (rand() - 0.5) * (cv.length * 0.45);
          const offsetSide = (rand() - 0.5) * 3.5;
          x = cv.x + Math.sin(cv.angle) * offsetAlong + Math.cos(cv.angle) * offsetSide;
          z = cv.z + Math.cos(cv.angle) * offsetAlong - Math.sin(cv.angle) * offsetSide;
        } else if (spec.preferCraters && i < PLANET_CRATERS.length) {
          const cr = PLANET_CRATERS[i];
          const ca = rand() * Math.PI * 2;
          const cd = rand() * (cr.radius * 0.55);
          x = cr.x + Math.cos(ca) * cd;
          z = cr.z + Math.sin(ca) * cd;
        } else {
          for (let attempt = 0; attempt < 30; attempt++) {
            const angle = (i / spec.count) * Math.PI * 2 + (rand() - 0.5) * 0.6;
            const r = cfg.minRadius + rand() * (cfg.maxRadius - cfg.minRadius);
            x = Math.cos(angle) * r;
            z = Math.sin(angle) * r;

            let clear = true;
            for (const existing of this.nodes) {
              if (Math.hypot(x - existing.x, z - existing.z) < 9.5) {
                clear = false;
                break;
              }
            }
            if (clear) break;
          }
        }

        const y = world.groundHeightAt(x, z);
        const nodeGroup = new THREE.Group();
        nodeGroup.position.set(x, y, z);

        const baseRock = new THREE.Mesh(baseRockGeo, baseRockMat);
        baseRock.position.y = 0.14;
        baseRock.rotation.y = rand() * Math.PI * 2;
        baseRock.castShadow = true;
        baseRock.receiveShadow = true;
        nodeGroup.add(baseRock);

        const crystalGroup = new THREE.Group();
        if (cfg.shapeStyle === 'monolith') {
          // Rare levitating Aetherium monolith + surrounding crystal spikes
          const monolith = new THREE.Mesh(monolithGeo, crystalMat);
          monolith.position.y = 1.65;
          monolith.castShadow = true;
          crystalGroup.add(monolith);

          for (let c = 0; c < 4; c++) {
            const ca = (c / 4) * Math.PI * 2;
            const mini = new THREE.Mesh(prismGeo, crystalMat);
            mini.position.set(Math.cos(ca) * 0.72, 0.25, Math.sin(ca) * 0.72);
            mini.rotation.set(Math.sin(ca) * 0.35, ca, -Math.cos(ca) * 0.35);
            mini.scale.setScalar(0.55);
            crystalGroup.add(mini);
          }
        } else if (cfg.shapeStyle === 'geode') {
          for (let c = 0; c < 4; c++) {
            const gMesh = new THREE.Mesh(geodeGeo, crystalMat);
            const ca = (c / 4) * Math.PI * 2 + rand() * 0.5;
            const dist = c === 0 ? 0 : 0.45;
            gMesh.position.set(Math.cos(ca) * dist, 0.22, Math.sin(ca) * dist);
            gMesh.rotation.set(rand(), rand(), rand());
            const s = c === 0 ? 1.1 : 0.65 + rand() * 0.3;
            gMesh.scale.setScalar(s);
            gMesh.castShadow = true;
            crystalGroup.add(gMesh);
          }
        } else if (cfg.shapeStyle === 'cluster') {
          for (let c = 0; c < 5; c++) {
            const cMesh = new THREE.Mesh(cubeClusterGeo, crystalMat);
            const ca = (c / 5) * Math.PI * 2 + rand() * 0.4;
            const dist = c === 0 ? 0 : 0.42 + rand() * 0.28;
            cMesh.position.set(Math.cos(ca) * dist, 0.24, Math.sin(ca) * dist);
            cMesh.rotation.set((rand() - 0.5) * 0.5, rand() * Math.PI, (rand() - 0.5) * 0.5);
            const s = c === 0 ? 1.05 : 0.62 + rand() * 0.35;
            cMesh.scale.set(s, s * (0.9 + rand() * 0.45), s);
            cMesh.castShadow = true;
            crystalGroup.add(cMesh);
          }
        } else {
          const shardCount = 5;
          for (let c = 0; c < shardCount; c++) {
            const prism = new THREE.Mesh(prismGeo, crystalMat);
            const ca = (c / shardCount) * Math.PI * 2 + rand() * 0.4;
            const dist = c === 0 ? 0 : 0.38 + rand() * 0.34;
            prism.position.set(Math.cos(ca) * dist, 0.26, Math.sin(ca) * dist);
            prism.rotation.set((rand() - 0.5) * 0.55, rand() * Math.PI, (rand() - 0.5) * 0.55);
            const s = c === 0 ? 1.15 : 0.65 + rand() * 0.4;
            prism.scale.set(s, s * (0.9 + rand() * 0.4), s);
            prism.castShadow = true;
            crystalGroup.add(prism);
          }
        }
        nodeGroup.add(crystalGroup);

        let rareRing: THREE.Mesh | null = null;
        if (cfg.isRare && rareRingMat) {
          rareRing = new THREE.Mesh(rareAuraGeo, rareRingMat);
          rareRing.position.y = 0.2;
          nodeGroup.add(rareRing);
        }

        const hitBox = new THREE.Mesh(hitGeo, hitMat);
        hitBox.layers.set(1);
        hitBox.userData.nodeId = idCounter;
        nodeGroup.add(hitBox);

        world.scene.add(nodeGroup);
        this.clickableMeshes.push(hitBox);
        this.nodes.push({
          id: idCounter++,
          oreType: spec.type,
          group: nodeGroup,
          crystalGroup,
          hitBox,
          rareRing,
          x,
          y,
          z,
          hp: cfg.baseHardness,
          maxHp: cfg.baseHardness,
          depleted: false,
          respawnTimer: 0,
          claimedByDroneId: null,
          isRare: Boolean(cfg.isRare),
        });
      }
    }
  }

  public selectNodeById(nodeId: number | null): void {
    this.manualSelectedNodeId = nodeId;
  }

  public update(
    dt: number,
    elapsed: number,
    rover: RoverController,
    wantMine: boolean,
    economy: EconomyManager,
    audio: AudioEngine,
    onNodeBroken: (oreType: OreType, addedCount: number, isRare: boolean) => void,
    onWarning: (msg: string) => void,
  ): void {
    const magnetRange = economy.getMagnetRadius();
    const laserTier = economy.getLaserTier();
    const miningPower = economy.getMiningPower();

    // 1. Update node respawns & subtle rare crystal animations
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      if (n.depleted) {
        n.respawnTimer -= dt;
        if (n.respawnTimer <= 0) {
          n.depleted = false;
          n.hp = n.maxHp;
          n.crystalGroup.visible = true;
          n.crystalGroup.scale.setScalar(0.1);
        }
      } else {
        if (n.crystalGroup.scale.x < 1) {
          const nextScale = Math.min(1, n.crystalGroup.scale.x + dt * 2.4);
          n.crystalGroup.scale.setScalar(nextScale);
        }
        if (n.oreType === 'aetherium') {
          n.crystalGroup.children[0].rotation.y = elapsed * 1.1 + n.id;
          n.crystalGroup.children[0].position.y = 1.65 + Math.sin(elapsed * 2.5 + n.id) * 0.16;
        }
        if (n.rareRing) {
          n.rareRing.rotation.z = -elapsed * 0.8;
          const pulse = 0.94 + Math.sin(elapsed * 3 + n.id) * 0.08;
          n.rareRing.scale.setScalar(pulse);
        }
      }
    }

    // 2. Find target node
    let target: OreNodeEntity | null = null;
    let bestDist = Infinity;

    if (this.manualSelectedNodeId !== null) {
      const found = this.nodes.find((n) => n.id === this.manualSelectedNodeId && !n.depleted);
      if (found) {
        const d = Math.hypot(found.x - rover.x, found.z - rover.z);
        if (d <= magnetRange * 1.15) {
          target = found;
          bestDist = d;
        } else {
          this.manualSelectedNodeId = null;
        }
      } else {
        this.manualSelectedNodeId = null;
      }
    }

    if (!target) {
      for (let i = 0; i < this.nodes.length; i++) {
        const n = this.nodes[i];
        if (n.depleted) continue;
        const d = Math.hypot(n.x - rover.x, n.z - rover.z);
        if (d <= magnetRange && d < bestDist) {
          bestDist = d;
          target = n;
        }
      }
    }

    // 3. Aim turret & execute mining laser
    this.isCurrentlyMining = false;
    if (target) {
      const cfg = ORE_CONFIGS[target.oreType];
      const lockedByTier = cfg.tier > laserTier;
      const cargoFull = !economy.canAddOre(target.oreType);

      _tmpVec.set(target.x, target.y + 1.05, target.z);
      rover.aimTurretAt(_tmpVec, dt);

      this.targetRing.visible = true;
      this.targetRing.position.set(target.x, target.y + 0.18, target.z);
      this.targetRing.rotation.z = elapsed * 1.6;
      this.targetRingMat.color.setHex(lockedByTier ? 0xef4444 : cfg.colorHex);

      if (wantMine) {
        if (lockedByTier) {
          if (Math.floor(elapsed * 2) !== Math.floor((elapsed - dt) * 2)) {
            audio.playError();
            onWarning(`Требуется лазер Тир ${cfg.tier} для добычи: ${cfg.name}`);
          }
        } else if (cargoFull) {
          if (Math.floor(elapsed * 2) !== Math.floor((elapsed - dt) * 2)) {
            audio.playError();
            onWarning('Грузовой отсек полон! Вернитесь на платформу базы.');
          }
        } else {
          this.isCurrentlyMining = true;
          target.hp -= miningPower * dt;

          // Crystal fracture jitter & slight progressive shrink before shatter
          const integrity = THREE.MathUtils.clamp(target.hp / target.maxHp, 0.25, 1);
          target.crystalGroup.position.x = (Math.random() - 0.5) * 0.14;
          target.crystalGroup.position.z = (Math.random() - 0.5) * 0.14;
          target.crystalGroup.scale.setScalar(0.75 + integrity * 0.25);

          // Position laser beam from turret muzzle to crystal
          rover.laserMuzzle.getWorldPosition(_tmpDir);
          _tmpVec.set(target.x, target.y + 1.02, target.z);
          const beamLen = _tmpDir.distanceTo(_tmpVec);

          this.laserGroup.visible = true;
          this.laserGroup.position.copy(_tmpDir);
          _tmpVec.sub(_tmpDir).normalize();
          _beamQuat.setFromUnitVectors(_beamUp, _tmpVec);
          this.laserGroup.quaternion.copy(_beamQuat);
          const pulse = 0.85 + Math.sin(elapsed * 38) * 0.22;
          this.laserOuter.scale.set(pulse, beamLen, pulse);
          this.laserInner.scale.set(1 + Math.sin(elapsed * 45) * 0.2, beamLen, 1 + Math.sin(elapsed * 45) * 0.2);
          this.laserMat.color.setHex(cfg.colorHex);

          // Impact plasma flare at crystal contact point
          this.hitFlareMesh.visible = true;
          this.hitFlareMesh.position.set(target.x, target.y + 1.02, target.z);
          const flareScale = 0.8 + Math.sin(elapsed * 32) * 0.3;
          this.hitFlareMesh.scale.setScalar(flareScale);
          this.hitFlareMat.color.setHex(cfg.colorHex);

          // Emit energetic mining sparks
          this.sparkEmitAccum += dt * 55;
          while (this.sparkEmitAccum >= 1) {
            this.sparkEmitAccum -= 1;
            this.emitSpark(target.x, target.y + 1.02, target.z, cfg.colorHex);
          }

          if (target.hp <= 0) {
            this.breakNode(target, economy, audio, onNodeBroken);
          }
        }
      }

      if (!this.isCurrentlyMining && !target.depleted) {
        target.crystalGroup.position.set(0, 0, 0);
        if (target.crystalGroup.scale.x < 1) {
          target.crystalGroup.scale.setScalar(1);
        }
      }

      this.activeTargetSnapshot = {
        oreType: target.oreType,
        name: cfg.name,
        tier: cfg.tier,
        progress: THREE.MathUtils.clamp(1 - target.hp / target.maxHp, 0, 1),
        distance: bestDist,
        lockedByTier,
        isMining: this.isCurrentlyMining,
        isRare: Boolean(cfg.isRare),
      };
    } else {
      rover.aimTurretAt(null, dt);
      this.targetRing.visible = false;
      this.activeTargetSnapshot = null;
    }

    if (!this.isCurrentlyMining) {
      this.laserGroup.visible = false;
      this.hitFlareMesh.visible = false;
    }

    // Tire regolith dust when rover drives briskly
    if (Math.abs(rover.speed) > 4.5 && Math.random() < dt * 24) {
      this.emitWheelDust(
        rover.x - Math.sin(rover.yaw) * 1.4 + (Math.random() - 0.5) * 1.6,
        rover.y + 0.2,
        rover.z - Math.cos(rover.yaw) * 1.4 + (Math.random() - 0.5) * 1.6,
      );
    }

    this.updateShards(dt, rover, audio);
    this.updateShockwaves(dt);
    this.updateSparks(dt);
  }

  private breakNode(
    node: OreNodeEntity,
    economy: EconomyManager,
    audio: AudioEngine,
    onNodeBroken: (oreType: OreType, addedCount: number, isRare: boolean) => void,
  ): void {
    const cfg = ORE_CONFIGS[node.oreType];
    node.depleted = true;
    node.hp = 0;
    node.respawnTimer = cfg.respawnSeconds;
    node.crystalGroup.visible = false;
    node.crystalGroup.position.set(0, 0, 0);
    node.crystalGroup.scale.setScalar(1);
    if (this.manualSelectedNodeId === node.id) {
      this.manualSelectedNodeId = null;
    }

    const added = economy.addOre(node.oreType, cfg.yieldPerNode);
    economy.totalMinedNodes += 1;
    audio.playNodeBreak(node.isRare);

    this.spawnShockwave(node.x, node.y + 0.28, node.z, cfg.colorHex);
    for (let i = 0; i < 24; i++) {
      this.emitSpark(node.x, node.y + 0.9, node.z, cfg.colorHex);
    }
    const visualShards = Math.max(3, Math.min(7, added > 0 ? added : 3));
    for (let i = 0; i < visualShards; i++) {
      this.spawnFlyingShard(node.x, node.y + 0.9, node.z, node.oreType, cfg.colorHex, cfg.emissiveHex);
    }

    onNodeBroken(node.oreType, added, node.isRare);
  }

  private spawnShockwave(x: number, y: number, z: number, colorHex: number): void {
    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) {
        sw.active = true;
        sw.age = 0;
        sw.mat.color.setHex(colorHex);
        sw.mat.opacity = 0.9;
        sw.mesh.position.set(x, y, z);
        sw.mesh.scale.setScalar(0.4);
        sw.mesh.visible = true;
        return;
      }
    }
  }

  private updateShockwaves(dt: number): void {
    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) continue;
      sw.age += dt;
      if (sw.age >= 0.45) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const t = sw.age / 0.45;
      sw.mesh.scale.setScalar(0.4 + t * 4.2);
      sw.mat.opacity = (1 - t) * 0.85;
    }
  }

  public emitSpark(x: number, y: number, z: number, colorHex: number): void {
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (!s.active) {
        s.active = true;
        s.life = 0;
        s.maxLife = 0.25 + Math.random() * 0.35;
        s.pos.set(x + (Math.random() - 0.5) * 0.4, y + (Math.random() - 0.5) * 0.3, z + (Math.random() - 0.5) * 0.4);
        s.vel.set((Math.random() - 0.5) * 7.5, 2.8 + Math.random() * 5.8, (Math.random() - 0.5) * 7.5);
        s.color.setHex(colorHex);
        s.gravity = 14;
        return;
      }
    }
  }

  private emitWheelDust(x: number, y: number, z: number): void {
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (!s.active) {
        s.active = true;
        s.life = 0;
        s.maxLife = 0.32 + Math.random() * 0.24;
        s.pos.set(x, y, z);
        s.vel.set((Math.random() - 0.5) * 1.4, 0.7 + Math.random() * 1.1, (Math.random() - 0.5) * 1.4);
        s.color.setHex(0x64748b);
        s.gravity = 1.5;
        return;
      }
    }
  }

  private spawnFlyingShard(
    x: number,
    y: number,
    z: number,
    oreType: OreType,
    colorHex: number,
    emissiveHex: number,
  ): void {
    for (let i = 0; i < this.shards.length; i++) {
      const sh = this.shards[i];
      if (!sh.active) {
        sh.active = true;
        sh.age = 0;
        sh.oreType = oreType;
        sh.pos.set(x, y, z);
        sh.vel.set((Math.random() - 0.5) * 6, 4.8 + Math.random() * 3.5, (Math.random() - 0.5) * 6);
        const mat = sh.mesh.material as THREE.MeshStandardMaterial;
        mat.color.setHex(colorHex);
        mat.emissive.setHex(emissiveHex);
        sh.mesh.position.copy(sh.pos);
        sh.mesh.visible = true;
        return;
      }
    }
  }

  private updateShards(dt: number, rover: RoverController, audio: AudioEngine): void {
    for (let i = 0; i < this.shards.length; i++) {
      const sh = this.shards[i];
      if (!sh.active) continue;
      sh.age += dt;
      sh.vel.y -= 11 * dt;

      if (sh.age > 0.22) {
        _tmpVec.set(rover.x, rover.y + 1.6, rover.z - Math.cos(rover.yaw) * 0.9).sub(sh.pos);
        const dist = _tmpVec.length();
        if (dist < 1.35 || sh.age > 2.2) {
          sh.active = false;
          sh.mesh.visible = false;
          audio.playOrePickup();
          continue;
        }
        _tmpVec.normalize().multiplyScalar(23 + sh.age * 16);
        sh.vel.lerp(_tmpVec, Math.min(1, dt * 8));
      }

      sh.pos.addScaledVector(sh.vel, dt);
      sh.mesh.position.copy(sh.pos);
      sh.mesh.rotation.x += dt * 7;
      sh.mesh.rotation.y += dt * 5;
    }
  }

  private updateSparks(dt: number): void {
    for (let i = 0; i < this.maxSparks; i++) {
      const s = this.sparks[i];
      if (!s.active) {
        this.sparkPositions[i * 3 + 1] = -999;
        continue;
      }
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        this.sparkPositions[i * 3 + 1] = -999;
        continue;
      }
      s.vel.y -= s.gravity * dt;
      s.pos.addScaledVector(s.vel, dt);

      const fade = 1 - s.life / s.maxLife;
      this.sparkPositions[i * 3] = s.pos.x;
      this.sparkPositions[i * 3 + 1] = s.pos.y;
      this.sparkPositions[i * 3 + 2] = s.pos.z;

      this.sparkColors[i * 3] = s.color.r * fade;
      this.sparkColors[i * 3 + 1] = s.color.g * fade;
      this.sparkColors[i * 3 + 2] = s.color.b * fade;
    }
    this.sparkPoints.geometry.attributes.position.needsUpdate = true;
    this.sparkPoints.geometry.attributes.color.needsUpdate = true;
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
