import * as THREE from 'three';
import { ProceduralAssets } from './ProceduralAssets';
import { WorldScene } from './WorldScene';

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _targetQuat = new THREE.Quaternion();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _rotMat = new THREE.Matrix4();

interface WheelRig {
  pivot: THREE.Group;
  spinMesh: THREE.Group;
  shockPiston: THREE.Mesh;
  upperArm: THREE.Mesh;
  localX: number;
  localZ: number;
  baseY: number;
  side: number;
  isFront: boolean;
  currentTravel: number;
}

export class RoverController {
  public readonly root: THREE.Group;
  public readonly turretYawGroup: THREE.Group;
  public readonly turretPitchGroup: THREE.Group;
  public readonly laserMuzzle: THREE.Object3D;

  public x = 0;
  public y = 0;
  public z = 14;
  public yaw = Math.PI;
  public speed = 0;
  public boostEnergy = 1;
  public isBoosting = false;

  private readonly tiltGroup: THREE.Group;
  private readonly wheels: WheelRig[] = [];
  private readonly thrusterFlames: THREE.Mesh[] = [];
  private readonly cargoBars: THREE.Mesh[] = [];
  private readonly cargoMat: THREE.MeshStandardMaterial;
  private readonly brakeLightMat: THREE.MeshStandardMaterial;
  private readonly drillSlideGroup: THREE.Group;
  private readonly drillBitGroup: THREE.Group;
  private readonly focusingPetals: THREE.Mesh[] = [];
  private readonly emitterRingMat: THREE.MeshStandardMaterial;
  private readonly antennas: THREE.Group[] = [];
  private readonly beaconMat: THREE.MeshStandardMaterial;
  private readonly headConeMat: THREE.MeshBasicMaterial;
  private readonly contactShadow: THREE.Mesh;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private steerAngle = 0;
  private wheelSpinAngle = 0;
  private currentTurretYaw = 0;
  private currentTurretPitch = 0;
  private drillExtend = 0;
  private drillSpin = 0;
  private prevSpeed = 0;

  constructor(
    world: WorldScene,
    assets: ProceduralAssets,
    initialPos: { x: number; z: number; yaw: number },
    isSoftwareGl: boolean,
  ) {
    this.x = initialPos.x;
    this.z = initialPos.z;
    this.yaw = initialPos.yaw;
    this.y = world.groundHeightAt(this.x, this.z);

    this.root = new THREE.Group();
    this.root.position.set(this.x, this.y, this.z);

    // Contact shadow plane directly underneath rover
    const shadowGeo = new THREE.PlaneGeometry(5.2, 6.8);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: assets.contactShadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.position.y = 0.05;
    this.root.add(this.contactShadow);
    this.disposables.push(shadowGeo, shadowMat);

    this.tiltGroup = new THREE.Group();
    this.root.add(this.tiltGroup);

    // Calibrated PBR materials with strong roughness/metalness separation
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.65,
      metalness: 0.48,
    });
    const armorMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      map: assets.hullPanelTexture,
      roughness: 0.34,
      metalness: 0.72,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.22,
      metalness: 0.9,
    });
    const darkTitaniumMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.42,
      metalness: 0.78,
    });
    const canopyMat = new THREE.MeshPhysicalMaterial({
      color: 0x082f49,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.35,
      roughness: 0.06,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.86,
    });
    const dashGlowMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.92,
      metalness: 0.06,
    });
    const cyanGlowMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });
    this.beaconMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
      roughness: 0.18,
    });
    this.brakeLightMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 0.8,
      roughness: 0.2,
    });
    this.emitterRingMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    });
    this.cargoMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    this.headConeMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.disposables.push(
      chassisMat,
      armorMat,
      steelMat,
      darkTitaniumMat,
      canopyMat,
      dashGlowMat,
      tireMat,
      cyanGlowMat,
      this.beaconMat,
      this.brakeLightMat,
      this.emitterRingMat,
      this.cargoMat,
      this.headConeMat,
    );

    // 1. Heavy Lower Chassis Frame & Skid Plate
    const spineGeo = new THREE.BoxGeometry(1.78, 0.42, 3.85);
    const spine = new THREE.Mesh(spineGeo, chassisMat);
    spine.position.y = 0.78;
    spine.castShadow = true;
    spine.receiveShadow = true;
    this.tiltGroup.add(spine);

    const bumperGeo = new THREE.BoxGeometry(2.08, 0.26, 0.38);
    const frontBumper = new THREE.Mesh(bumperGeo, darkTitaniumMat);
    frontBumper.position.set(0, 0.74, 1.98);
    frontBumper.castShadow = true;
    const rearBumper = new THREE.Mesh(bumperGeo, darkTitaniumMat);
    rearBumper.position.set(0, 0.78, -1.94);
    rearBumper.castShadow = true;
    this.tiltGroup.add(frontBumper, rearBumper);
    this.disposables.push(spineGeo, bumperGeo);

    // 2. Beveled Extruded Upper Armored Hull + Side Radiator Vents
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-1.05, -1.72);
    hullShape.lineTo(1.05, -1.72);
    hullShape.lineTo(0.92, 1.54);
    hullShape.lineTo(-0.92, 1.54);
    hullShape.closePath();

    const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.52,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.09,
      bevelSegments: 2,
    });
    hullGeo.rotateX(Math.PI / 2);
    const hullMesh = new THREE.Mesh(hullGeo, armorMat);
    hullMesh.position.y = 1.44;
    hullMesh.castShadow = true;
    hullMesh.receiveShadow = true;
    this.tiltGroup.add(hullMesh);

    const ventGeo = new THREE.BoxGeometry(0.12, 0.22, 1.15);
    for (const side of [-1, 1]) {
      const vent = new THREE.Mesh(ventGeo, darkTitaniumMat);
      vent.position.set(side * 1.06, 1.18, -0.2);
      this.tiltGroup.add(vent);
    }
    this.disposables.push(hullGeo, ventGeo);

    // 3. Detailed Forward Cab: Interior Console, Windshield, Roll Cage & Sensor Pods
    const cabBackGeo = new THREE.BoxGeometry(1.38, 0.58, 0.52);
    const cabBack = new THREE.Mesh(cabBackGeo, darkTitaniumMat);
    cabBack.position.set(0, 1.66, 0.42);
    cabBack.castShadow = true;
    this.tiltGroup.add(cabBack);

    const dashGeo = new THREE.BoxGeometry(1.02, 0.18, 0.32);
    const dash = new THREE.Mesh(dashGeo, chassisMat);
    dash.position.set(0, 1.52, 1.05);
    const dashScreenGeo = new THREE.PlaneGeometry(0.68, 0.16);
    const dashScreen = new THREE.Mesh(dashScreenGeo, dashGlowMat);
    dashScreen.position.set(0, 1.62, 0.96);
    dashScreen.rotation.x = -0.55;
    this.tiltGroup.add(dash, dashScreen);

    const windshieldGeo = new THREE.BoxGeometry(1.3, 0.5, 0.88);
    const windshield = new THREE.Mesh(windshieldGeo, canopyMat);
    windshield.position.set(0, 1.68, 0.88);
    windshield.rotation.x = 0.22;
    this.tiltGroup.add(windshield);

    // Roof safety roll-cage & side handrails
    const barGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.44, 8);
    barGeo.rotateZ(Math.PI / 2);
    const frontBar = new THREE.Mesh(barGeo, steelMat);
    frontBar.position.set(0, 1.98, 0.52);
    const rearBar = new THREE.Mesh(barGeo, steelMat);
    rearBar.position.set(0, 1.98, 0.18);
    this.tiltGroup.add(frontBar, rearBar);

    const sideRailGeo = new THREE.CylinderGeometry(0.032, 0.032, 1.05, 8);
    sideRailGeo.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(sideRailGeo, steelMat);
      rail.position.set(side * 0.72, 1.96, 0.62);
      this.tiltGroup.add(rail);
    }

    // Cab roof beacon light
    const beaconBaseGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.1, 10);
    const beaconBase = new THREE.Mesh(beaconBaseGeo, darkTitaniumMat);
    beaconBase.position.set(-0.42, 2.0, 0.35);
    const beaconDomeGeo = new THREE.CylinderGeometry(0.1, 0.11, 0.16, 10);
    const beaconDome = new THREE.Mesh(beaconDomeGeo, this.beaconMat);
    beaconDome.position.set(-0.42, 2.12, 0.35);
    this.tiltGroup.add(beaconBase, beaconDome);

    this.disposables.push(
      cabBackGeo,
      dashGeo,
      dashScreenGeo,
      windshieldGeo,
      barGeo,
      sideRailGeo,
      beaconBaseGeo,
      beaconDomeGeo,
    );

    // 4. Headlights, Volumetric Light Cones, Side Markers & Rear Brake Lights
    const lampGeo = new THREE.BoxGeometry(0.3, 0.14, 0.12);
    const coneGeo = new THREE.ConeGeometry(1.5, 6.5, 14, 1, true);
    coneGeo.rotateX(-Math.PI / 2);
    coneGeo.translate(0, 0, 3.25);

    const tailGeo = new THREE.BoxGeometry(0.28, 0.12, 0.08);
    const markerGeo = new THREE.BoxGeometry(0.06, 0.08, 0.24);

    for (const sx of [-0.66, 0.66]) {
      const lamp = new THREE.Mesh(lampGeo, cyanGlowMat);
      lamp.position.set(sx, 1.24, 1.72);
      this.tiltGroup.add(lamp);

      const beamCone = new THREE.Mesh(coneGeo, this.headConeMat);
      beamCone.position.set(sx, 1.22, 1.76);
      beamCone.rotation.x = 0.14;
      this.tiltGroup.add(beamCone);

      const tail = new THREE.Mesh(tailGeo, this.brakeLightMat);
      tail.position.set(sx, 1.18, -1.84);
      this.tiltGroup.add(tail);

      const marker = new THREE.Mesh(markerGeo, this.beaconMat);
      marker.position.set(sx > 0 ? 1.12 : -1.12, 1.26, 1.15);
      this.tiltGroup.add(marker);
    }
    this.disposables.push(lampGeo, coneGeo, tailGeo, markerGeo);

    if (!isSoftwareGl) {
      const headlight = new THREE.SpotLight(0xbae6fd, 24, 42, Math.PI / 4.5, 0.55, 1.35);
      headlight.position.set(0, 1.4, 1.75);
      headlight.target.position.set(0, 0.0, 14);
      this.tiltGroup.add(headlight);
      this.tiltGroup.add(headlight.target);
    }

    // 5. Rear Cargo Hopper Frame & Glowing Ore Fill Bars
    const hopperGeo = new THREE.BoxGeometry(1.54, 0.44, 1.22);
    const hopper = new THREE.Mesh(hopperGeo, chassisMat);
    hopper.position.set(0, 1.56, -1.04);
    hopper.castShadow = true;
    this.tiltGroup.add(hopper);

    const cargoBarGeo = new THREE.BoxGeometry(0.22, 0.3, 0.96);
    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(cargoBarGeo, this.cargoMat);
      bar.position.set(-0.48 + i * 0.32, 1.74, -1.04);
      bar.scale.y = 0.08;
      this.tiltGroup.add(bar);
      this.cargoBars.push(bar);
    }
    this.disposables.push(hopperGeo, cargoBarGeo);

    // 6. Twin Rear Telemetry Whip Antennas with Beacon Tips
    const antBaseGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.18, 8);
    const antRodGeo = new THREE.CylinderGeometry(0.015, 0.028, 1.45, 6);
    antRodGeo.translate(0, 0.72, 0);
    const antTipGeo = new THREE.SphereGeometry(0.045, 8, 8);

    for (const sx of [-0.72, 0.72]) {
      const antBase = new THREE.Mesh(antBaseGeo, steelMat);
      antBase.position.set(sx, 1.72, -1.62);
      this.tiltGroup.add(antBase);

      const whip = new THREE.Group();
      whip.position.set(sx, 1.78, -1.62);
      const rod = new THREE.Mesh(antRodGeo, steelMat);
      const tip = new THREE.Mesh(antTipGeo, sx < 0 ? cyanGlowMat : this.beaconMat);
      tip.position.y = 1.46;
      whip.add(rod, tip);
      this.tiltGroup.add(whip);
      this.antennas.push(whip);
    }
    this.disposables.push(antBaseGeo, antRodGeo, antTipGeo);

    // 7. Twin Rear Thruster Pods & Dynamic Flame Cones
    const thrusterGeo = new THREE.CylinderGeometry(0.21, 0.27, 0.56, 12);
    thrusterGeo.rotateX(Math.PI / 2);
    const flameGeo = new THREE.ConeGeometry(0.19, 0.95, 10);
    flameGeo.rotateX(-Math.PI / 2);
    flameGeo.translate(0, 0, -0.46);
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
    });
    for (const sx of [-0.52, 0.52]) {
      const pod = new THREE.Mesh(thrusterGeo, steelMat);
      pod.position.set(sx, 1.12, -1.86);
      this.tiltGroup.add(pod);

      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(sx, 1.12, -2.12);
      flame.scale.set(0.4, 0.4, 0.2);
      this.tiltGroup.add(flame);
      this.thrusterFlames.push(flame);
    }
    this.disposables.push(thrusterGeo, flameGeo, flameMat);

    // 8. Articulated Roof Mining Drill & Laser Turret (Animated Auger + Petals)
    this.turretYawGroup = new THREE.Group();
    this.turretYawGroup.position.set(0, 1.9, -0.14);
    this.tiltGroup.add(this.turretYawGroup);

    const turretBaseGeo = new THREE.CylinderGeometry(0.46, 0.54, 0.22, 12);
    const turretBase = new THREE.Mesh(turretBaseGeo, darkTitaniumMat);
    turretBase.castShadow = true;
    this.turretYawGroup.add(turretBase);

    this.turretPitchGroup = new THREE.Group();
    this.turretPitchGroup.position.set(0, 0.24, 0);
    this.turretYawGroup.add(this.turretPitchGroup);

    const cradleGeo = new THREE.BoxGeometry(0.62, 0.34, 0.72);
    const cradle = new THREE.Mesh(cradleGeo, armorMat);
    cradle.castShadow = true;
    this.turretPitchGroup.add(cradle);

    // Side hydraulic cylinders on turret
    const pistonGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.56, 8);
    pistonGeo.rotateX(Math.PI / 3);
    for (const sx of [-0.34, 0.34]) {
      const p = new THREE.Mesh(pistonGeo, steelMat);
      p.position.set(sx, -0.05, 0.14);
      this.turretPitchGroup.add(p);
    }

    // Telescopic Drill & Emitter Assembly
    this.drillSlideGroup = new THREE.Group();
    this.drillSlideGroup.position.set(0, 0.03, 0.44);
    this.turretPitchGroup.add(this.drillSlideGroup);

    const barrelGeo = new THREE.CylinderGeometry(0.09, 0.12, 0.75, 10);
    barrelGeo.rotateX(Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, steelMat);
    barrel.position.set(0, 0, 0.28);
    this.drillSlideGroup.add(barrel);

    // Rotary Drill Bit / Plasma Auger Head
    this.drillBitGroup = new THREE.Group();
    this.drillBitGroup.position.set(0, 0, 0.74);
    this.drillSlideGroup.add(this.drillBitGroup);

    const augerCollarGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.16, 8);
    augerCollarGeo.rotateX(Math.PI / 2);
    const augerCollar = new THREE.Mesh(augerCollarGeo, darkTitaniumMat);
    this.drillBitGroup.add(augerCollar);

    const augerBladeGeo = new THREE.BoxGeometry(0.05, 0.34, 0.22);
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(augerBladeGeo, steelMat);
      blade.rotation.z = (i / 3) * Math.PI;
      blade.position.z = 0.08;
      this.drillBitGroup.add(blade);
    }

    // 3 Focusing Laser Petals around muzzle
    const petalGeo = new THREE.BoxGeometry(0.06, 0.18, 0.26);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const petal = new THREE.Mesh(petalGeo, armorMat);
      petal.position.set(Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0.65);
      petal.rotation.z = a + Math.PI / 2;
      this.drillSlideGroup.add(petal);
      this.focusingPetals.push(petal);
    }

    const emitterRingGeo = new THREE.TorusGeometry(0.13, 0.032, 8, 16);
    const emitterRing = new THREE.Mesh(emitterRingGeo, this.emitterRingMat);
    emitterRing.position.set(0, 0, 0.78);
    this.drillSlideGroup.add(emitterRing);

    this.laserMuzzle = new THREE.Object3D();
    this.laserMuzzle.position.set(0, 0, 0.88);
    this.drillSlideGroup.add(this.laserMuzzle);

    this.disposables.push(
      turretBaseGeo,
      cradleGeo,
      pistonGeo,
      barrelGeo,
      augerCollarGeo,
      augerBladeGeo,
      petalGeo,
      emitterRingGeo,
    );

    // 9. Six Articulated Off-Road Wheels with Dual Suspension Arms, Coil Shocks, Tread Cleats & Fenders
    const wheelGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.38, 16);
    wheelGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.41, 8);
    hubGeo.rotateZ(Math.PI / 2);
    const boltGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.44, 6);
    boltGeo.rotateZ(Math.PI / 2);
    const cleatGeo = new THREE.BoxGeometry(0.4, 0.07, 0.1);

    const armGeo = new THREE.BoxGeometry(0.52, 0.09, 0.14);
    const shockGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.52, 8);
    const fenderGeo = new THREE.BoxGeometry(0.46, 0.08, 0.88);

    const zOffsets = [1.34, 0.0, -1.34];
    for (let row = 0; row < zOffsets.length; row++) {
      const wz = zOffsets[row];
      for (const side of [-1, 1]) {
        // Armored Mudguard / Fender mounted to hull
        const fender = new THREE.Mesh(fenderGeo, darkTitaniumMat);
        fender.position.set(side * 1.24, 1.12, wz);
        fender.castShadow = true;
        this.tiltGroup.add(fender);

        // Upper suspension A-arm
        const upperArm = new THREE.Mesh(armGeo, steelMat);
        upperArm.position.set(side * 0.96, 0.72, wz);
        upperArm.rotation.z = side * -0.18;
        this.tiltGroup.add(upperArm);

        // Vertical Coil Shock Absorber
        const shockPiston = new THREE.Mesh(shockGeo, armorMat);
        shockPiston.position.set(side * 1.08, 0.78, wz);
        shockPiston.rotation.z = side * 0.15;
        this.tiltGroup.add(shockPiston);

        const wheelPivot = new THREE.Group();
        wheelPivot.position.set(side * 1.32, 0.5, wz);
        this.tiltGroup.add(wheelPivot);

        const spinMesh = new THREE.Group();
        wheelPivot.add(spinMesh);

        const tire = new THREE.Mesh(wheelGeo, tireMat);
        tire.castShadow = true;
        const hub = new THREE.Mesh(hubGeo, steelMat);
        const bolt = new THREE.Mesh(boltGeo, armorMat);
        spinMesh.add(tire, hub, bolt);

        // 8 radial off-road tread cleats per wheel
        for (let t = 0; t < 8; t++) {
          const ta = (t / 8) * Math.PI * 2;
          const cleat = new THREE.Mesh(cleatGeo, tireMat);
          cleat.position.set(0, Math.cos(ta) * 0.5, Math.sin(ta) * 0.5);
          cleat.rotation.x = -ta;
          spinMesh.add(cleat);
        }

        this.wheels.push({
          pivot: wheelPivot,
          spinMesh,
          shockPiston,
          upperArm,
          localX: side * 1.32,
          localZ: wz,
          baseY: 0.5,
          side,
          isFront: row === 0,
          currentTravel: 0,
        });
      }
    }
    this.disposables.push(wheelGeo, hubGeo, boltGeo, cleatGeo, armGeo, shockGeo, fenderGeo);

    world.scene.add(this.root);
    this.alignToGround(world, 1);
  }

  public update(
    dt: number,
    throttle: number,
    steerInput: number,
    wantBoost: boolean,
    maxSpeed: number,
    world: WorldScene,
    cargoRatio: number,
    isMining: boolean,
  ): void {
    const canBoost = wantBoost && Math.abs(throttle) > 0.1 && this.boostEnergy > 0.04;
    this.isBoosting = canBoost;
    if (canBoost) {
      this.boostEnergy = Math.max(0, this.boostEnergy - dt * 0.38);
    } else {
      this.boostEnergy = Math.min(1, this.boostEnergy + dt * 0.22);
    }

    const effectiveMaxSpeed = maxSpeed * (this.isBoosting ? 1.55 : 1.0);
    const accel = (this.isBoosting ? 36 : 22) * (maxSpeed / 14);
    const drag = 5.2;

    this.prevSpeed = this.speed;
    if (Math.abs(throttle) > 0.01) {
      this.speed += throttle * accel * dt;
    } else {
      const drop = Math.min(Math.abs(this.speed), drag * dt * 3.5);
      this.speed -= Math.sign(this.speed) * drop;
    }

    const reverseMax = effectiveMaxSpeed * 0.55;
    this.speed = THREE.MathUtils.clamp(this.speed, -reverseMax, effectiveMaxSpeed);

    const speedFactor = THREE.MathUtils.clamp(Math.abs(this.speed) / 3.5, 0.25, 1.0);
    const reverseFlip = this.speed < -0.5 ? -1 : 1;
    const turnRate = 2.35 * speedFactor * reverseFlip;
    this.yaw -= steerInput * turnRate * dt;

    const dirX = Math.sin(this.yaw);
    const dirZ = Math.cos(this.yaw);
    let nextX = this.x + dirX * this.speed * dt;
    let nextZ = this.z + dirZ * this.speed * dt;

    // Collision with central Refinery Core (radius 4.6)
    const distFromCenter = Math.hypot(nextX, nextZ);
    const refineryCoreRadius = 4.6;
    if (distFromCenter < refineryCoreRadius && distFromCenter > 0.001) {
      const push = refineryCoreRadius / distFromCenter;
      nextX *= push;
      nextZ *= push;
      this.speed *= 0.6;
    }

    // Collision with rock obstacles and cave pillars
    const roverRadius = 1.8;
    for (let i = 0; i < world.rocks.length; i++) {
      const rock = world.rocks[i];
      const dx = nextX - rock.x;
      const dz = nextZ - rock.z;
      const minD = roverRadius + rock.radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        nextX = rock.x + (dx / d) * minD;
        nextZ = rock.z + (dz / d) * minD;
        this.speed *= 0.72;
      }
    }

    // Natural crater rim boundary clamp
    const rAfter = Math.hypot(nextX, nextZ);
    if (rAfter > world.playableRadius) {
      const scale = world.playableRadius / rAfter;
      nextX *= scale;
      nextZ *= scale;
      this.speed *= 0.5;
    }

    this.x = nextX;
    this.z = nextZ;
    this.y = world.groundHeightAt(this.x, this.z);
    this.root.position.set(this.x, this.y, this.z);

    this.alignToGround(world, dt);

    // Individual 6-wheel suspension compression + steering + rolling
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, -steerInput * 0.42, 12, dt);
    this.wheelSpinAngle += (this.speed / 0.5) * dt;
    const cosY = Math.cos(this.yaw);
    const sinY = Math.sin(this.yaw);
    const now = performance.now();

    for (let i = 0; i < this.wheels.length; i++) {
      const w = this.wheels[i];
      if (w.isFront) {
        w.pivot.rotation.y = this.steerAngle;
      }
      w.spinMesh.rotation.x = this.wheelSpinAngle;

      // Sample actual ground offset beneath each wheel for live suspension articulation
      const wx = this.x + w.localX * cosY + w.localZ * sinY;
      const wz = this.z - w.localX * sinY + w.localZ * cosY;
      const groundDelta = THREE.MathUtils.clamp(world.groundHeightAt(wx, wz) - this.y, -0.22, 0.22);
      const speedJitter = Math.abs(this.speed) > 2 ? Math.sin(now * 0.018 + i * 2.1) * 0.025 : 0;
      const targetTravel = groundDelta + speedJitter;
      w.currentTravel = THREE.MathUtils.damp(w.currentTravel, targetTravel, 16, dt);

      w.pivot.position.y = w.baseY + w.currentTravel;
      w.upperArm.rotation.z = w.side * (-0.18 + w.currentTravel * 0.75);
      w.shockPiston.scale.y = 1 - w.currentTravel * 0.85;
    }

    // Telemetry whip antenna sway from acceleration & steering
    const accelForce = THREE.MathUtils.clamp((this.speed - this.prevSpeed) / Math.max(0.001, dt) * 0.008, -0.25, 0.25);
    const speedBend = THREE.MathUtils.clamp(this.speed / 28, -0.22, 0.34);
    for (let i = 0; i < this.antennas.length; i++) {
      const whip = this.antennas[i];
      const wobble = Math.sin(now * 0.009 + i * 1.4) * 0.04;
      whip.rotation.x = THREE.MathUtils.damp(whip.rotation.x, -speedBend - accelForce + wobble, 8, dt);
      whip.rotation.z = THREE.MathUtils.damp(whip.rotation.z, steerInput * 0.16, 8, dt);
    }

    // Roof beacon pulse & rear brake/reverse light feedback
    const beaconFlash = 0.8 + Math.max(0, Math.sin(now * 0.008)) * 2.2;
    this.beaconMat.emissiveIntensity = beaconFlash;

    const isBrakingOrReversing = (throttle < -0.05 && this.speed > 0.5) || this.speed < -0.2 || Math.abs(this.speed) < 0.15;
    this.brakeLightMat.emissiveIntensity = isBrakingOrReversing ? 2.4 : 0.65;

    // Thruster flame glow
    const flameTarget = this.isBoosting
      ? 1.45 + Math.sin(now * 0.04) * 0.28
      : Math.abs(this.speed) > 1
        ? 0.35
        : 0.08;
    for (let i = 0; i < this.thrusterFlames.length; i++) {
      const f = this.thrusterFlames[i];
      f.scale.z = THREE.MathUtils.damp(f.scale.z, flameTarget, 14, dt);
      f.scale.x = this.isBoosting ? 1.1 : 0.55;
      f.scale.y = this.isBoosting ? 1.1 : 0.55;
    }

    // Animated Drill Assembly (extension, rotary auger spin, focusing petals)
    this.drillExtend = THREE.MathUtils.damp(this.drillExtend, isMining ? 0.32 : 0, 10, dt);
    this.drillSlideGroup.position.z = 0.44 + this.drillExtend;
    if (isMining) {
      this.drillSpin += dt * 18;
      this.drillBitGroup.rotation.z = this.drillSpin;
    }
    this.emitterRingMat.emissiveIntensity = isMining ? 2.8 + Math.sin(now * 0.025) * 0.8 : 1.1;
    const petalRadius = isMining ? 0.15 + Math.sin(now * 0.02) * 0.02 : 0.21;
    for (let i = 0; i < this.focusingPetals.length; i++) {
      const a = (i / 3) * Math.PI * 2 + (isMining ? this.drillSpin * 0.2 : 0);
      this.focusingPetals[i].position.set(Math.cos(a) * petalRadius, Math.sin(a) * petalRadius, 0.65);
      this.focusingPetals[i].rotation.z = a + Math.PI / 2;
    }

    // Headlight cone visibility subtle boost
    this.headConeMat.opacity = this.isBoosting ? 0.12 : 0.075;

    // Cargo fill bars visualization on rover back
    const clampedCargo = THREE.MathUtils.clamp(cargoRatio, 0, 1);
    for (let i = 0; i < this.cargoBars.length; i++) {
      const threshold = i / this.cargoBars.length;
      const barFill = THREE.MathUtils.clamp((clampedCargo - threshold) * this.cargoBars.length, 0.06, 1);
      this.cargoBars[i].scale.y = THREE.MathUtils.damp(this.cargoBars[i].scale.y, barFill, 10, dt);
    }
    this.cargoMat.emissive.setHex(clampedCargo > 0.9 ? 0xf59e0b : 0x06b6d4);
  }

  private alignToGround(world: WorldScene, dt: number): void {
    world.getGroundNormal(this.x, this.z, _normal);

    _forward.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    _vecA.copy(_normal).multiplyScalar(_forward.dot(_normal));
    _forward.sub(_vecA).normalize();

    _right.crossVectors(_normal, _forward).normalize();
    _rotMat.makeBasis(_right, _normal, _forward);
    _targetQuat.setFromRotationMatrix(_rotMat);

    if (dt >= 1) {
      this.tiltGroup.quaternion.copy(_targetQuat);
    } else {
      const alpha = 1 - Math.exp(-12 * dt);
      this.tiltGroup.quaternion.slerp(_targetQuat, alpha);
    }
  }

  public aimTurretAt(worldTarget: THREE.Vector3 | null, dt: number): void {
    let desiredYaw = 0;
    let desiredPitch = -0.04;

    if (worldTarget) {
      _vecB.copy(worldTarget);
      this.tiltGroup.worldToLocal(_vecB);
      const dx = _vecB.x - this.turretYawGroup.position.x;
      const dy = _vecB.y - (this.turretYawGroup.position.y + 0.24);
      const dz = _vecB.z - this.turretYawGroup.position.z;
      desiredYaw = Math.atan2(dx, dz);
      const horiz = Math.hypot(dx, dz);
      desiredPitch = -Math.atan2(dy, Math.max(0.5, horiz));
      desiredPitch = THREE.MathUtils.clamp(desiredPitch, -0.78, 0.45);
    }

    let diff = desiredYaw - this.currentTurretYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.currentTurretYaw += diff * (1 - Math.exp(-10 * dt));
    this.currentTurretPitch = THREE.MathUtils.damp(this.currentTurretPitch, desiredPitch, 10, dt);

    this.turretYawGroup.rotation.y = this.currentTurretYaw;
    this.turretPitchGroup.rotation.x = this.currentTurretPitch;
  }

  public getForwardDirection(out: THREE.Vector3): THREE.Vector3 {
    return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).normalize();
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
