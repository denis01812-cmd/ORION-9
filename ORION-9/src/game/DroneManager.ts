import * as THREE from 'three';
import { AudioEngine } from './AudioEngine';
import { DroneModelFactory, DroneModelRig } from './DroneModelFactory';
import { EconomyManager } from './EconomyManager';
import { MiningSystem, OreNodeEntity } from './MiningSystem';
import { ProceduralAssets } from './ProceduralAssets';
import { RefineryOutpost } from './RefineryOutpost';
import { RoverController } from './RoverController';
import { ORE_CONFIGS, OreType } from './types';
import { WorldScene } from './WorldScene';

type DroneState = 'ESCORT' | 'FLYING_TO_NODE' | 'MINING' | 'RETURNING';

interface FormationOffset {
  x: number;
  y: number;
  z: number;
}

const FORMATION_SLOTS: FormationOffset[] = [
  { x: -4.4, y: 3.5, z: -2.4 },
  { x: 4.4, y: 3.5, z: -2.4 },
  { x: -7.0, y: 4.2, z: -5.4 },
  { x: 7.0, y: 4.2, z: -5.4 },
  { x: 0.0, y: 5.0, z: -6.6 },
];

interface DroneEntity {
  id: number;
  slotIndex: number;
  rig: DroneModelRig;
  beamMesh: THREE.Mesh;
  state: DroneState;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  pitch: number;
  roll: number;
  armDeploy: number;
  targetNode: OreNodeEntity | null;
  mineProgress: number;
  carryingOre: OreType | null;
  waitTimer: number;
}

const _dir = new THREE.Vector3();
const _desiredVel = new THREE.Vector3();
const _avoid = new THREE.Vector3();
const _beamStart = new THREE.Vector3();
const _beamUp = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _targetPos = new THREE.Vector3();

function shortestAngleDiff(target: number, current: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export class DroneManager {
  private readonly drones: DroneEntity[] = [];
  private readonly world: WorldScene;
  private readonly factory: DroneModelFactory;
  private readonly beamGeo: THREE.CylinderGeometry;
  private readonly beamMat: THREE.MeshBasicMaterial;
  private currentTechTier = 1;

  constructor(world: WorldScene, assets: ProceduralAssets, isSoftwareGl: boolean) {
    this.world = world;
    this.factory = new DroneModelFactory(assets, isSoftwareGl);

    this.beamGeo = new THREE.CylinderGeometry(0.036, 0.06, 1, 8);
    this.beamGeo.translate(0, 0.5, 0);
    this.beamMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.82,
    });
  }

  public syncDroneCount(desiredCount: number, rover?: RoverController, techTier = this.currentTechTier): void {
    this.currentTechTier = techTier;

    while (this.drones.length < desiredCount) {
      this.spawnDrone(this.drones.length + 1, this.drones.length, techTier, rover);
    }
    while (this.drones.length > desiredCount) {
      const removed = this.drones.pop()!;
      if (removed.targetNode && removed.targetNode.claimedByDroneId === removed.id) {
        removed.targetNode.claimedByDroneId = null;
      }
      this.world.scene.remove(removed.rig.root);
      this.world.scene.remove(removed.beamMesh);
      removed.rig.disposeInstance();
    }
  }

  private rebuildDronesForTier(newTier: number): void {
    this.currentTechTier = newTier;
    for (let i = 0; i < this.drones.length; i++) {
      const d = this.drones[i];
      this.world.scene.remove(d.rig.root);
      d.rig.disposeInstance();

      const nextRig = this.factory.createDroneRig(newTier);
      if (d.carryingOre) {
        const cfg = ORE_CONFIGS[d.carryingOre];
        nextRig.podOreMat.color.setHex(cfg.colorHex);
        nextRig.podOreMat.emissive.setHex(cfg.emissiveHex);
        nextRig.podOreMat.emissiveIntensity = 1.5;
      }
      nextRig.root.position.copy(d.pos);
      nextRig.bodyGroup.rotation.set(d.pitch, d.yaw, d.roll, 'YXZ');
      this.world.scene.add(nextRig.root);
      d.rig = nextRig;
    }
  }

  private computeFormationWorldPos(slotIndex: number, rover: RoverController, elapsed: number, out: THREE.Vector3): void {
    const slot = FORMATION_SLOTS[slotIndex % FORMATION_SLOTS.length];
    const cosY = Math.cos(rover.yaw);
    const sinY = Math.sin(rover.yaw);
    const wx = rover.x + slot.x * cosY + slot.z * sinY;
    const wz = rover.z - slot.x * sinY + slot.z * cosY;
    const groundY = this.world.groundHeightAt(wx, wz);
    const bob = Math.sin(elapsed * 2.6 + slotIndex * 1.65) * 0.22;
    const wy = Math.max(rover.y + slot.y, groundY + 2.75) + bob;
    out.set(wx, wy, wz);
  }

  private spawnDrone(id: number, slotIndex: number, techTier: number, rover?: RoverController): void {
    const rig = this.factory.createDroneRig(techTier);

    const startPos = new THREE.Vector3();
    if (rover) {
      this.computeFormationWorldPos(slotIndex, rover, 0, startPos);
    } else {
      const angle = (id / 5) * Math.PI * 2;
      const sx = Math.cos(angle) * 6.5;
      const sz = Math.sin(angle) * 6.5;
      startPos.set(sx, this.world.groundHeightAt(sx, sz) + 4.2, sz);
    }

    rig.root.position.copy(startPos);
    this.world.scene.add(rig.root);

    const beamMesh = new THREE.Mesh(this.beamGeo, this.beamMat);
    beamMesh.visible = false;
    this.world.scene.add(beamMesh);

    this.drones.push({
      id,
      slotIndex,
      rig,
      beamMesh,
      state: 'ESCORT',
      pos: startPos,
      vel: new THREE.Vector3(),
      yaw: rover ? rover.yaw : 0,
      pitch: 0,
      roll: 0,
      armDeploy: 0,
      targetNode: null,
      mineProgress: 0,
      carryingOre: null,
      waitTimer: 0.25 * id,
    });
  }

  public update(
    dt: number,
    elapsed: number,
    rover: RoverController,
    economy: EconomyManager,
    mining: MiningSystem,
    refinery: RefineryOutpost,
    audio: AudioEngine,
    onOreCollected?: (oreType: OreType, toCargo: number, toRefinery: number) => void,
  ): void {
    const desired = economy.getActiveDroneCount();
    const techTier = economy.getDroneTechTier();

    if (this.drones.length !== desired) {
      this.syncDroneCount(desired, rover, techTier);
    } else if (techTier !== this.currentTechTier && this.drones.length > 0) {
      this.rebuildDronesForTier(techTier);
    }

    if (this.drones.length === 0) return;

    const laserTier = economy.getLaserTier();
    const workRange = economy.getDroneWorkRange();
    const baseFlySpeed = 13.5 + (techTier - 1) * 2.2 + (economy.upgrades.roverSpeed - 1) * 1.1;
    const miningRate = economy.getDroneMiningRate();

    // 1. Dispatch nearest idle ESCORT drone to available ore nodes inside rover scan radius
    this.dispatchNearestIdleDrones(rover, laserTier, workRange, mining.nodes, audio);

    // 2. Simulate movement, obstacle avoidance, animations, and mining per drone
    for (let i = 0; i < this.drones.length; i++) {
      const d = this.drones[i];
      const rig = d.rig;
      let isMiningNow = false;
      let desiredYaw = rover.yaw;

      if (d.state === 'ESCORT') {
        d.beamMesh.visible = false;
        if (d.waitTimer > 0) d.waitTimer = Math.max(0, d.waitTimer - dt);

        this.computeFormationWorldPos(d.slotIndex, rover, elapsed, _targetPos);
        const dist = d.pos.distanceTo(_targetPos);
        const catchUpSpeed = baseFlySpeed + Math.min(28, dist * 1.15);

        this.steerTowardTarget(d, _targetPos, catchUpSpeed, dt, rover, true);

        if (dist > 3.5) {
          desiredYaw = Math.atan2(_targetPos.x - d.pos.x, _targetPos.z - d.pos.z);
        } else {
          desiredYaw = rover.yaw;
        }
      } else if (d.state === 'FLYING_TO_NODE') {
        d.beamMesh.visible = false;
        if (!d.targetNode || d.targetNode.depleted) {
          if (d.targetNode) d.targetNode.claimedByDroneId = null;
          d.targetNode = null;
          d.state = 'ESCORT';
          d.waitTimer = 0.35;
        } else {
          const distFromRover = Math.hypot(d.targetNode.x - rover.x, d.targetNode.z - rover.z);
          if (distFromRover > workRange * 1.55) {
            // Rover drove far out of range; abort smoothly and rejoin escort
            d.targetNode.claimedByDroneId = null;
            d.targetNode = null;
            d.state = 'ESCORT';
            d.waitTimer = 0.3;
          } else {
            const tx = d.targetNode.x;
            const tz = d.targetNode.z;
            const ty = this.world.groundHeightAt(tx, tz) + 2.95 + Math.sin(elapsed * 3.1 + d.id) * 0.16;
            _targetPos.set(tx, ty, tz);

            const horizDist = Math.hypot(tx - d.pos.x, tz - d.pos.z);
            desiredYaw = Math.atan2(tx - d.pos.x, tz - d.pos.z);

            if (horizDist < 1.35 && Math.abs(d.pos.y - ty) < 1.0) {
              d.state = 'MINING';
              d.mineProgress = 0;
            } else {
              this.steerTowardTarget(d, _targetPos, baseFlySpeed * 1.12, dt, rover, true);
            }
          }
        }
      } else if (d.state === 'MINING') {
        if (!d.targetNode || d.targetNode.depleted) {
          d.beamMesh.visible = false;
          if (d.targetNode) d.targetNode.claimedByDroneId = null;
          d.targetNode = null;
          d.state = 'ESCORT';
        } else {
          isMiningNow = true;
          const groundY = this.world.groundHeightAt(d.targetNode.x, d.targetNode.z);
          _targetPos.set(d.targetNode.x, groundY + 2.85 + Math.sin(elapsed * 3.5 + d.id) * 0.12, d.targetNode.z);
          this.steerTowardTarget(d, _targetPos, baseFlySpeed * 0.6, dt, rover, false);

          desiredYaw = Math.atan2(d.targetNode.x - d.pos.x, d.targetNode.z - d.pos.z);
          if (Math.hypot(d.targetNode.x - d.pos.x, d.targetNode.z - d.pos.z) < 0.25) {
            desiredYaw = d.yaw;
          }

          // Update manipulator deployment first so muzzle world position stays crisp
          d.armDeploy = THREE.MathUtils.damp(d.armDeploy, 1, 9, dt);
          this.applyRigPoseAndMotion(d, desiredYaw, dt, elapsed, isMiningNow);

          rig.beamMuzzle.getWorldPosition(_beamStart);
          _targetPos.set(d.targetNode.x, d.targetNode.y + 0.9, d.targetNode.z);
          _dir.subVectors(_targetPos, _beamStart);
          const beamLen = Math.max(0.2, _dir.length());
          _dir.normalize();
          _quat.setFromUnitVectors(_beamUp, _dir);

          d.beamMesh.visible = true;
          d.beamMesh.position.copy(_beamStart);
          d.beamMesh.quaternion.copy(_quat);
          const pulse = 0.85 + Math.sin(elapsed * 32 + d.id) * 0.2;
          d.beamMesh.scale.set(pulse, beamLen, pulse);

          const cfg = ORE_CONFIGS[d.targetNode.oreType];
          d.mineProgress += (miningRate * dt) / cfg.baseHardness;

          if (Math.random() < dt * (14 + techTier * 4)) {
            mining.emitSpark(d.targetNode.x, d.targetNode.y + 0.9, d.targetNode.z, cfg.colorHex);
          }

          if (d.mineProgress >= 1) {
            d.carryingOre = d.targetNode.oreType;
            rig.podOreMat.color.setHex(cfg.colorHex);
            rig.podOreMat.emissive.setHex(cfg.emissiveHex);
            rig.podOreMat.emissiveIntensity = 1.65;

            d.targetNode.claimedByDroneId = null;
            d.targetNode = null;
            d.beamMesh.visible = false;
            d.state = 'RETURNING';
          }
          continue;
        }
      } else if (d.state === 'RETURNING') {
        d.beamMesh.visible = false;
        this.computeFormationWorldPos(d.slotIndex, rover, elapsed, _targetPos);
        const dist = d.pos.distanceTo(_targetPos);
        const returnSpeed = baseFlySpeed * 1.15 + Math.min(28, dist * 1.15);

        desiredYaw = Math.atan2(_targetPos.x - d.pos.x, _targetPos.z - d.pos.z);
        this.steerTowardTarget(d, _targetPos, returnSpeed, dt, rover, true);

        if (dist < 2.2) {
          if (d.carryingOre) {
            const ore = d.carryingOre;
            const cfg = ORE_CONFIGS[ore];
            const totalUnits = 2;
            let addedToCargo = 0;

            if (!refinery.isRoverDocked) {
              addedToCargo = economy.addOre(ore, totalUnits);
            }
            const overflowToBase = totalUnits - addedToCargo;
            if (overflowToBase > 0) {
              refinery.enqueueOre(ore, overflowToBase, economy.getOreUnitCreditValue(ore));
            }

            mining.emitSpark(d.pos.x, d.pos.y - 0.3, d.pos.z, cfg.colorHex);
            mining.emitSpark(rover.x, rover.y + 1.4, rover.z, cfg.colorHex);
            audio.playDroneDeliver();
            onOreCollected?.(ore, addedToCargo, overflowToBase);
            d.carryingOre = null;
          }

          rig.podOreMat.color.setHex(0x334155);
          rig.podOreMat.emissive.setHex(0x0f172a);
          rig.podOreMat.emissiveIntensity = 0.35;
          d.state = 'ESCORT';
          d.waitTimer = 0.45;
        }
      }

      d.armDeploy = THREE.MathUtils.damp(d.armDeploy, isMiningNow ? 1 : 0, 8, dt);
      this.applyRigPoseAndMotion(d, desiredYaw, dt, elapsed, isMiningNow);
    }
  }

  private dispatchNearestIdleDrones(
    rover: RoverController,
    laserTier: number,
    workRange: number,
    nodes: OreNodeEntity[],
    audio: AudioEngine,
  ): void {
    const idleDrones: DroneEntity[] = [];
    for (let i = 0; i < this.drones.length; i++) {
      const d = this.drones[i];
      if (d.state === 'ESCORT' && d.waitTimer <= 0) {
        idleDrones.push(d);
      }
    }
    if (idleDrones.length === 0) return;

    // Collect unclaimed, mineable nodes within working scan radius around the rover
    const candidates: Array<{ node: OreNodeEntity; score: number }> = [];
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.depleted || n.claimedByDroneId !== null) continue;
      const cfg = ORE_CONFIGS[n.oreType];
      if (cfg.tier > laserTier) continue;

      const distRover = Math.hypot(n.x - rover.x, n.z - rover.z);
      if (distRover > workRange) continue;

      const score = cfg.baseValue * 1.4 - distRover * 2.2;
      candidates.push({ node: n, score });
    }
    if (candidates.length === 0) return;

    candidates.sort((a, b) => b.score - a.score);

    for (let c = 0; c < candidates.length && idleDrones.length > 0; c++) {
      const targetNode = candidates[c].node;
      let bestDroneIdx = -1;
      let bestDroneDist = Infinity;

      for (let k = 0; k < idleDrones.length; k++) {
        const dr = idleDrones[k];
        const dist = Math.hypot(dr.pos.x - targetNode.x, dr.pos.z - targetNode.z);
        if (dist < bestDroneDist) {
          bestDroneDist = dist;
          bestDroneIdx = k;
        }
      }

      if (bestDroneIdx >= 0) {
        const chosen = idleDrones.splice(bestDroneIdx, 1)[0];
        targetNode.claimedByDroneId = chosen.id;
        chosen.targetNode = targetNode;
        chosen.state = 'FLYING_TO_NODE';
        audio.playDroneDispatch();
      }
    }
  }

  private steerTowardTarget(
    d: DroneEntity,
    target: THREE.Vector3,
    maxSpeed: number,
    dt: number,
    rover: RoverController,
    avoidObstacles: boolean,
  ): void {
    _desiredVel.subVectors(target, d.pos);
    const dist = _desiredVel.length();
    if (dist > 0.001) {
      const rampSpeed = Math.min(maxSpeed, dist * 4.2);
      _desiredVel.multiplyScalar(rampSpeed / dist);
    } else {
      _desiredVel.set(0, 0, 0);
    }

    if (avoidObstacles) {
      _avoid.set(0, 0, 0);

      // 1. Avoid surface rocks and cave pillars
      const rocks = this.world.rocks;
      for (let i = 0; i < rocks.length; i++) {
        const r = rocks[i];
        const dx = d.pos.x - r.x;
        const dz = d.pos.z - r.z;
        const safeR = r.radius + 1.85;
        const dSq = dx * dx + dz * dz;
        if (dSq < safeR * safeR && dSq > 0.0001) {
          const dLen = Math.sqrt(dSq);
          const strength = ((safeR - dLen) / safeR) * maxSpeed * 1.45;
          const nx = dx / dLen;
          const nz = dz / dLen;
          // Radial push + tangential slide around obstacle
          const side = nx * _desiredVel.z - nz * _desiredVel.x >= 0 ? 1 : -1;
          _avoid.x += (nx - nz * 0.75 * side) * strength;
          _avoid.z += (nz + nx * 0.75 * side) * strength;
          _avoid.y += strength * 0.25;
        }
      }

      // 2. Avoid central Refinery Core tower
      const baseDist = Math.hypot(d.pos.x, d.pos.z);
      const baseSafe = 6.2;
      if (baseDist < baseSafe && baseDist > 0.001) {
        const strength = ((baseSafe - baseDist) / baseSafe) * maxSpeed * 1.5;
        const nx = d.pos.x / baseDist;
        const nz = d.pos.z / baseDist;
        _avoid.x += (nx - nz * 0.65) * strength;
        _avoid.z += (nz + nx * 0.65) * strength;
      }

      // 3. Avoid rover chassis collision
      const rdx = d.pos.x - rover.x;
      const rdz = d.pos.z - rover.z;
      const roverDist = Math.hypot(rdx, rdz);
      const roverSafe = 2.65;
      if (roverDist < roverSafe && roverDist > 0.001 && d.pos.y < rover.y + 3.2) {
        const strength = ((roverSafe - roverDist) / roverSafe) * maxSpeed * 1.25;
        _avoid.x += (rdx / roverDist) * strength;
        _avoid.z += (rdz / roverDist) * strength;
        _avoid.y += strength * 0.4;
      }

      // 4. Drone-to-drone separation
      for (let j = 0; j < this.drones.length; j++) {
        const other = this.drones[j];
        if (other.id === d.id) continue;
        const sdx = d.pos.x - other.pos.x;
        const sdy = d.pos.y - other.pos.y;
        const sdz = d.pos.z - other.pos.z;
        const sDist = Math.hypot(sdx, sdy, sdz);
        if (sDist < 2.25 && sDist > 0.001) {
          const push = ((2.25 - sDist) / 2.25) * 8.5;
          _avoid.x += (sdx / sDist) * push;
          _avoid.y += (sdy / sDist) * push * 0.5;
          _avoid.z += (sdz / sDist) * push;
        }
      }

      _desiredVel.add(_avoid);
    }

    // Smooth velocity damping
    d.vel.x = THREE.MathUtils.damp(d.vel.x, _desiredVel.x, 6.5, dt);
    d.vel.y = THREE.MathUtils.damp(d.vel.y, _desiredVel.y, 6.5, dt);
    d.vel.z = THREE.MathUtils.damp(d.vel.z, _desiredVel.z, 6.5, dt);
    d.pos.addScaledVector(d.vel, dt);

    // Clamp within playable perimeter & minimum ground clearance
    const radialDist = Math.hypot(d.pos.x, d.pos.z);
    const maxR = this.world.playableRadius - 3;
    if (radialDist > maxR) {
      const s = maxR / radialDist;
      d.pos.x *= s;
      d.pos.z *= s;
    }

    const minY = this.world.groundHeightAt(d.pos.x, d.pos.z) + 2.35;
    if (d.pos.y < minY) {
      d.pos.y = minY;
      if (d.vel.y < 0) d.vel.y = 0;
    }
  }

  private applyRigPoseAndMotion(
    d: DroneEntity,
    desiredYaw: number,
    dt: number,
    elapsed: number,
    isMining: boolean,
  ): void {
    const rig = d.rig;
    rig.root.position.copy(d.pos);

    const yawDiff = shortestAngleDiff(desiredYaw, d.yaw);
    d.yaw += yawDiff * (1 - Math.exp(-7.5 * dt));

    const horizSpeed = Math.hypot(d.vel.x, d.vel.z);
    const forwardDirX = Math.sin(d.yaw);
    const forwardDirZ = Math.cos(d.yaw);
    const forwardSpeed = d.vel.x * forwardDirX + d.vel.z * forwardDirZ;
    const lateralSpeed = d.vel.x * forwardDirZ - d.vel.z * forwardDirX;

    const targetPitch = isMining
      ? 0.05
      : THREE.MathUtils.clamp(forwardSpeed * 0.022, -0.2, 0.34);
    const targetRoll = isMining
      ? 0
      : THREE.MathUtils.clamp(-lateralSpeed * 0.024 - yawDiff * 0.25, -0.35, 0.35);

    d.pitch = THREE.MathUtils.damp(d.pitch, targetPitch, 8, dt);
    d.roll = THREE.MathUtils.damp(d.roll, targetRoll, 8, dt);
    rig.bodyGroup.rotation.set(d.pitch, d.yaw, d.roll, 'YXZ');

    // Spin 4 ducted propellers
    const spinRate = 20 + Math.min(18, horizSpeed * 0.9);
    for (let r = 0; r < rig.rotors.length; r++) {
      const rotor = rig.rotors[r];
      const sign = (rotor.userData.spinSign as number) || 1;
      rotor.rotation.y += dt * spinRate * sign;
    }

    // Dynamic thruster, reactor core & optical sensor animations
    rig.thrusterMat.emissiveIntensity = 1.2 + Math.min(1.8, horizSpeed * 0.1) + (isMining ? 0.45 : 0);
    rig.coreMat.emissiveIntensity = (isMining ? 2.6 : 1.7) + Math.sin(elapsed * 4.5 + d.id) * 0.35;
    rig.indicatorMat.emissiveIntensity = isMining ? 2.2 + Math.sin(elapsed * 12) * 0.4 : 1.65;

    if (rig.lidarTurret) {
      rig.lidarTurret.rotation.y = elapsed * 2.6 + d.id;
    }
    if (rig.tierHaloRing) {
      rig.tierHaloRing.rotation.x = Math.sin(elapsed * 2.2 + d.id) * 0.14;
      rig.tierHaloRing.rotation.z = Math.cos(elapsed * 1.9 + d.id) * 0.14;
    }

    // Stereo camera gimbal look pitch
    rig.cameraGimbal.rotation.x = THREE.MathUtils.damp(
      rig.cameraGimbal.rotation.x,
      isMining ? 0.55 : 0.12,
      10,
      dt,
    );

    // Multi-joint articulated manipulator arm & pincer claws
    const deploy = d.armDeploy;
    rig.manipulatorShoulder.rotation.x = THREE.MathUtils.lerp(-1.18, 0.08, deploy);
    rig.manipulatorElbow.rotation.x = THREE.MathUtils.lerp(1.68, 0.14, deploy);
    const clawOpen = THREE.MathUtils.lerp(0.06, 0.48, deploy) + (isMining ? Math.sin(elapsed * 11 + d.id) * 0.08 : 0);
    for (let c = 0; c < rig.claws.length; c++) {
      rig.claws[c].rotation.z = clawOpen;
    }
  }

  public dispose(): void {
    this.syncDroneCount(0);
    this.beamGeo.dispose();
    this.beamMat.dispose();
    this.factory.dispose();
  }
}
