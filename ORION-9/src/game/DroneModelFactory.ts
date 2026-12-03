import * as THREE from 'three';
import { ProceduralAssets } from './ProceduralAssets';

export interface DroneModelRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  rotors: THREE.Group[];
  thrusterRings: THREE.Mesh[];
  thrusterMat: THREE.MeshStandardMaterial;
  coreMat: THREE.MeshStandardMaterial;
  indicatorMat: THREE.MeshStandardMaterial;
  podOreMesh: THREE.Mesh;
  podOreMat: THREE.MeshStandardMaterial;
  cameraGimbal: THREE.Group;
  lidarTurret: THREE.Group | null;
  manipulatorShoulder: THREE.Group;
  manipulatorElbow: THREE.Group;
  claws: THREE.Group[];
  beamMuzzle: THREE.Object3D;
  tierHaloRing: THREE.Mesh | null;
  disposeInstance: () => void;
}

export class DroneModelFactory {
  private readonly disposables: Array<{ dispose: () => void }> = [];

  // Shared PBR Materials (contrasting roughness >= 0.25 & metalness variation)
  private readonly titaniumMat: THREE.MeshStandardMaterial;
  private readonly graphiteMat: THREE.MeshStandardMaterial;
  private readonly carbonMat: THREE.MeshStandardMaterial;
  private readonly chromeMat: THREE.MeshStandardMaterial;
  private readonly lensMat: THREE.MeshPhysicalMaterial;
  private readonly intakeDarkMat: THREE.MeshStandardMaterial;

  // Shared Reusable Geometries
  private readonly hullShellGeo: THREE.ExtrudeGeometry;
  private readonly chassisFrameGeo: THREE.BoxGeometry;
  private readonly rearGrilleGeo: THREE.BoxGeometry;
  private readonly ventFinGeo: THREE.BoxGeometry;
  private readonly sideChevronGeo: THREE.BoxGeometry;

  private readonly armBoomGeo: THREE.BoxGeometry;
  private readonly armSleeveGeo: THREE.CylinderGeometry;
  private readonly ductShroudGeo: THREE.LatheGeometry;
  private readonly statorStrutGeo: THREE.BoxGeometry;
  private readonly rotorHubGeo: THREE.CylinderGeometry;
  private readonly rotorBladeGeo: THREE.BoxGeometry;
  private readonly thrusterRingGeo: THREE.TorusGeometry;
  private readonly navBeaconGeo: THREE.SphereGeometry;

  private readonly reactorDrumGeo: THREE.CylinderGeometry;
  private readonly reactorCollarGeo: THREE.TorusGeometry;
  private readonly reactorCoreGeo: THREE.CylinderGeometry;
  private readonly podShellGeo: THREE.CylinderGeometry;
  private readonly podRibGeo: THREE.TorusGeometry;
  private readonly podCoreGeo: THREE.OctahedronGeometry;

  private readonly camHousingGeo: THREE.BoxGeometry;
  private readonly camVisorGeo: THREE.BoxGeometry;
  private readonly camBarrelGeo: THREE.CylinderGeometry;
  private readonly camLensGeo: THREE.SphereGeometry;
  private readonly camDiodeGeo: THREE.SphereGeometry;
  private readonly antennaMastGeo: THREE.CylinderGeometry;
  private readonly antennaTipGeo: THREE.SphereGeometry;

  private readonly shoulderCollarGeo: THREE.CylinderGeometry;
  private readonly upperArmGeo: THREE.BoxGeometry;
  private readonly pistonRodGeo: THREE.CylinderGeometry;
  private readonly forearmGeo: THREE.BoxGeometry;
  private readonly wristCollarGeo: THREE.CylinderGeometry;
  private readonly clawFingerGeo: THREE.ExtrudeGeometry;
  private readonly muzzleLensGeo: THREE.CylinderGeometry;

  // Tier 2-4 Progressive Geometries
  private readonly sponsonGeo: THREE.ExtrudeGeometry;
  private readonly flankStripGeo: THREE.BoxGeometry;
  private readonly lidarBaseGeo: THREE.CylinderGeometry;
  private readonly lidarHeadGeo: THREE.CylinderGeometry;
  private readonly lidarSlotGeo: THREE.BoxGeometry;
  private readonly wingletGeo: THREE.ExtrudeGeometry;
  private readonly coolerPodGeo: THREE.CylinderGeometry;
  private readonly coolerFinGeo: THREE.TorusGeometry;
  private readonly auxThrusterGeo: THREE.CylinderGeometry;
  private readonly auxNozzleGeo: THREE.TorusGeometry;
  private readonly haloRingGeo: THREE.TorusGeometry;

  constructor(assets: ProceduralAssets, isSoftwareGl: boolean) {
    this.titaniumMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      map: assets.hullPanelTexture,
      roughness: 0.3,
      metalness: 0.84,
    });
    this.graphiteMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.66,
      metalness: 0.42,
    });
    this.carbonMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.84,
      metalness: 0.14,
    });
    this.chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.2,
      metalness: 0.94,
    });
    this.intakeDarkMat = new THREE.MeshStandardMaterial({
      color: 0x090d16,
      roughness: 0.9,
      metalness: 0.1,
    });
    this.lensMat = new THREE.MeshPhysicalMaterial({
      color: 0x0284c7,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.35,
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: isSoftwareGl ? 0 : 1.0,
      clearcoatRoughness: 0.06,
    });

    // 1. Chamfered Industrial Upper Carapace (ExtrudeGeometry)
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-0.34, 0.72);
    hullShape.lineTo(0.34, 0.72);
    hullShape.lineTo(0.56, 0.34);
    hullShape.lineTo(0.58, -0.32);
    hullShape.lineTo(0.4, -0.74);
    hullShape.lineTo(-0.4, -0.74);
    hullShape.lineTo(-0.58, -0.32);
    hullShape.lineTo(-0.56, 0.34);
    hullShape.closePath();

    this.hullShellGeo = new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.22,
      steps: 1,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.045,
      bevelSegments: 2,
    });
    this.hullShellGeo.rotateX(Math.PI / 2);
    this.hullShellGeo.translate(0, 0.16, 0);

    this.chassisFrameGeo = new THREE.BoxGeometry(0.92, 0.18, 1.24);
    this.rearGrilleGeo = new THREE.BoxGeometry(0.54, 0.14, 0.14);
    this.ventFinGeo = new THREE.BoxGeometry(0.05, 0.08, 0.42);
    this.sideChevronGeo = new THREE.BoxGeometry(0.035, 0.035, 0.48);

    // 2. Arm Booms & Profiled Aerodynamic Ducted Propeller Shrouds (LatheGeometry)
    this.armBoomGeo = new THREE.BoxGeometry(0.11, 0.085, 0.78);
    this.armSleeveGeo = new THREE.CylinderGeometry(0.09, 0.1, 0.18, 8);
    this.armSleeveGeo.rotateX(Math.PI / 2);

    const shroudProfile = [
      new THREE.Vector2(0.34, -0.09),
      new THREE.Vector2(0.41, -0.09),
      new THREE.Vector2(0.44, -0.02),
      new THREE.Vector2(0.43, 0.08),
      new THREE.Vector2(0.37, 0.11),
      new THREE.Vector2(0.33, 0.06),
      new THREE.Vector2(0.33, -0.05),
      new THREE.Vector2(0.34, -0.09),
    ];
    this.ductShroudGeo = new THREE.LatheGeometry(shroudProfile, 22);
    this.statorStrutGeo = new THREE.BoxGeometry(0.34, 0.028, 0.045);
    this.rotorHubGeo = new THREE.CylinderGeometry(0.075, 0.085, 0.1, 10);
    this.rotorBladeGeo = new THREE.BoxGeometry(0.28, 0.014, 0.065);
    this.thrusterRingGeo = new THREE.TorusGeometry(0.34, 0.024, 6, 18);
    this.thrusterRingGeo.rotateX(Math.PI / 2);
    this.navBeaconGeo = new THREE.SphereGeometry(0.036, 8, 8);

    // 3. Central Technological Module (Reactor Core + Mineral Containment Pod)
    this.reactorDrumGeo = new THREE.CylinderGeometry(0.27, 0.3, 0.24, 14);
    this.reactorCollarGeo = new THREE.TorusGeometry(0.29, 0.032, 6, 16);
    this.reactorCollarGeo.rotateX(Math.PI / 2);
    this.reactorCoreGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.12, 12);
    this.podShellGeo = new THREE.CylinderGeometry(0.2, 0.17, 0.26, 10);
    this.podRibGeo = new THREE.TorusGeometry(0.205, 0.022, 6, 12);
    this.podRibGeo.rotateX(Math.PI / 2);
    this.podCoreGeo = new THREE.OctahedronGeometry(0.16, 1);

    // 4. Stereo Optical Camera Gimbal & Telemetry Antenna
    this.camHousingGeo = new THREE.BoxGeometry(0.36, 0.16, 0.24);
    this.camVisorGeo = new THREE.BoxGeometry(0.4, 0.05, 0.18);
    this.camBarrelGeo = new THREE.CylinderGeometry(0.055, 0.06, 0.12, 12);
    this.camBarrelGeo.rotateX(Math.PI / 2);
    this.camLensGeo = new THREE.SphereGeometry(0.046, 10, 8);
    this.camDiodeGeo = new THREE.SphereGeometry(0.025, 8, 8);
    this.antennaMastGeo = new THREE.CylinderGeometry(0.012, 0.022, 0.42, 6);
    this.antennaTipGeo = new THREE.SphereGeometry(0.028, 8, 8);

    // 5. Articulated Multi-Joint Manipulator Arm + Claws
    this.shoulderCollarGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.1, 10);
    this.upperArmGeo = new THREE.BoxGeometry(0.09, 0.34, 0.1);
    this.upperArmGeo.translate(0, -0.17, 0);
    this.pistonRodGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.28, 6);
    this.pistonRodGeo.translate(0, -0.14, 0);
    this.forearmGeo = new THREE.BoxGeometry(0.08, 0.3, 0.09);
    this.forearmGeo.translate(0, -0.15, 0);
    this.wristCollarGeo = new THREE.CylinderGeometry(0.085, 0.095, 0.08, 10);

    const clawShape = new THREE.Shape();
    clawShape.moveTo(0, 0);
    clawShape.lineTo(0.045, -0.04);
    clawShape.lineTo(0.065, -0.16);
    clawShape.lineTo(0.015, -0.24);
    clawShape.lineTo(-0.015, -0.22);
    clawShape.lineTo(0.02, -0.14);
    clawShape.lineTo(0, 0);
    this.clawFingerGeo = new THREE.ExtrudeGeometry(clawShape, {
      depth: 0.026,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 1,
    });
    this.clawFingerGeo.translate(0, 0, -0.013);
    this.muzzleLensGeo = new THREE.CylinderGeometry(0.036, 0.045, 0.06, 8);

    // 6. Tier 2-4 Progressive Hardware Geometries
    const sponsonShape = new THREE.Shape();
    sponsonShape.moveTo(0, 0.38);
    sponsonShape.lineTo(0.18, 0.22);
    sponsonShape.lineTo(0.2, -0.26);
    sponsonShape.lineTo(0, -0.4);
    sponsonShape.closePath();
    this.sponsonGeo = new THREE.ExtrudeGeometry(sponsonShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 1,
    });
    this.sponsonGeo.rotateX(Math.PI / 2);

    this.flankStripGeo = new THREE.BoxGeometry(0.028, 0.03, 0.42);
    this.lidarBaseGeo = new THREE.CylinderGeometry(0.12, 0.15, 0.08, 12);
    this.lidarHeadGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.11, 12);
    this.lidarSlotGeo = new THREE.BoxGeometry(0.16, 0.035, 0.12);

    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0.22);
    wingShape.lineTo(0.42, -0.06);
    wingShape.lineTo(0.36, -0.26);
    wingShape.lineTo(0, -0.18);
    wingShape.closePath();
    this.wingletGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.035,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 1,
    });
    this.wingletGeo.rotateX(Math.PI / 2);

    this.coolerPodGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.36, 10);
    this.coolerPodGeo.rotateX(Math.PI / 2);
    this.coolerFinGeo = new THREE.TorusGeometry(0.105, 0.014, 5, 12);

    this.auxThrusterGeo = new THREE.CylinderGeometry(0.09, 0.12, 0.32, 10);
    this.auxThrusterGeo.rotateX(Math.PI / 2);
    this.auxNozzleGeo = new THREE.TorusGeometry(0.085, 0.018, 6, 14);
    this.haloRingGeo = new THREE.TorusGeometry(0.38, 0.02, 6, 20);
    this.haloRingGeo.rotateX(Math.PI / 2);

    this.disposables.push(
      this.titaniumMat,
      this.graphiteMat,
      this.carbonMat,
      this.chromeMat,
      this.intakeDarkMat,
      this.lensMat,
      this.hullShellGeo,
      this.chassisFrameGeo,
      this.rearGrilleGeo,
      this.ventFinGeo,
      this.sideChevronGeo,
      this.armBoomGeo,
      this.armSleeveGeo,
      this.ductShroudGeo,
      this.statorStrutGeo,
      this.rotorHubGeo,
      this.rotorBladeGeo,
      this.thrusterRingGeo,
      this.navBeaconGeo,
      this.reactorDrumGeo,
      this.reactorCollarGeo,
      this.reactorCoreGeo,
      this.podShellGeo,
      this.podRibGeo,
      this.podCoreGeo,
      this.camHousingGeo,
      this.camVisorGeo,
      this.camBarrelGeo,
      this.camLensGeo,
      this.camDiodeGeo,
      this.antennaMastGeo,
      this.antennaTipGeo,
      this.shoulderCollarGeo,
      this.upperArmGeo,
      this.pistonRodGeo,
      this.forearmGeo,
      this.wristCollarGeo,
      this.clawFingerGeo,
      this.muzzleLensGeo,
      this.sponsonGeo,
      this.flankStripGeo,
      this.lidarBaseGeo,
      this.lidarHeadGeo,
      this.lidarSlotGeo,
      this.wingletGeo,
      this.coolerPodGeo,
      this.coolerFinGeo,
      this.auxThrusterGeo,
      this.auxNozzleGeo,
      this.haloRingGeo,
    );
  }

  public createDroneRig(techTier: number): DroneModelRig {
    const tier = Math.max(1, Math.min(4, Math.round(techTier)));
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    // Per-drone dynamic emissive materials
    const indicatorMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.65,
      roughness: 0.2,
    });
    const thrusterMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.8,
      roughness: 0.18,
    });
    const podOreMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      emissive: 0x0f172a,
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.45,
    });

    // 1. Primary Industrial Fuselage (Titanium Carapace + Graphite Subframe)
    const hull = new THREE.Mesh(this.hullShellGeo, this.titaniumMat);
    hull.castShadow = true;
    hull.receiveShadow = true;
    bodyGroup.add(hull);

    const chassis = new THREE.Mesh(this.chassisFrameGeo, this.graphiteMat);
    chassis.position.set(0, -0.06, 0);
    chassis.castShadow = true;
    bodyGroup.add(chassis);

    const rearGrille = new THREE.Mesh(this.rearGrilleGeo, this.intakeDarkMat);
    rearGrille.position.set(0, 0.02, -0.68);
    bodyGroup.add(rearGrille);

    for (const side of [-1, 1]) {
      for (let v = 0; v < 2; v++) {
        const vent = new THREE.Mesh(this.ventFinGeo, this.intakeDarkMat);
        vent.position.set(side * 0.56, 0.06, -0.06 - v * 0.18);
        bodyGroup.add(vent);
      }
      const chevron = new THREE.Mesh(this.sideChevronGeo, indicatorMat);
      chevron.position.set(side * 0.57, 0.13, 0.04);
      bodyGroup.add(chevron);
    }

    // 2. Central Technological Reactor Module & Belly Ore Containment Pod
    const reactorDrum = new THREE.Mesh(this.reactorDrumGeo, this.graphiteMat);
    reactorDrum.position.set(0, 0.27, -0.08);
    reactorDrum.castShadow = true;
    const reactorCollar = new THREE.Mesh(this.reactorCollarGeo, this.chromeMat);
    reactorCollar.position.set(0, 0.36, -0.08);
    const reactorCore = new THREE.Mesh(this.reactorCoreGeo, coreMat);
    reactorCore.position.set(0, 0.31, -0.08);
    bodyGroup.add(reactorDrum, reactorCollar, reactorCore);

    const podShell = new THREE.Mesh(this.podShellGeo, this.graphiteMat);
    podShell.position.set(0, -0.24, -0.28);
    const podRib = new THREE.Mesh(this.podRibGeo, this.titaniumMat);
    podRib.position.set(0, -0.24, -0.28);
    const podOreMesh = new THREE.Mesh(this.podCoreGeo, podOreMat);
    podOreMesh.position.set(0, -0.34, -0.28);
    bodyGroup.add(podShell, podRib, podOreMesh);

    // 3. Four Shrouded Ducted Ring Propellers
    const rotors: THREE.Group[] = [];
    const thrusterRings: THREE.Mesh[] = [];
    const armConfigs = [
      { x: -0.82, z: 0.72, dirX: -1, dirZ: 1, spinSign: 1 },
      { x: 0.82, z: 0.72, dirX: 1, dirZ: 1, spinSign: -1 },
      { x: -0.84, z: -0.72, dirX: -1, dirZ: -1, spinSign: -1 },
      { x: 0.84, z: -0.72, dirX: 1, dirZ: -1, spinSign: 1 },
    ];

    for (let i = 0; i < armConfigs.length; i++) {
      const cfg = armConfigs[i];
      const yawAngle = Math.atan2(cfg.x, cfg.z);

      // Swept Arm Boom & Mounting Sleeve
      const boomGroup = new THREE.Group();
      boomGroup.position.set(cfg.x * 0.48, 0.04, cfg.z * 0.48);
      boomGroup.rotation.y = yawAngle;

      const boom = new THREE.Mesh(this.armBoomGeo, this.carbonMat);
      boom.castShadow = true;
      const sleeve = new THREE.Mesh(this.armSleeveGeo, this.titaniumMat);
      sleeve.position.z = -0.22;
      boomGroup.add(boom, sleeve);
      bodyGroup.add(boomGroup);

      // Ducted Fan Nacelle
      const nacelle = new THREE.Group();
      nacelle.position.set(cfg.x, 0.08, cfg.z);
      bodyGroup.add(nacelle);

      const shroud = new THREE.Mesh(this.ductShroudGeo, this.titaniumMat);
      shroud.castShadow = true;
      nacelle.add(shroud);

      // 3 Radial Stator Struts
      for (let s = 0; s < 3; s++) {
        const strut = new THREE.Mesh(this.statorStrutGeo, this.graphiteMat);
        strut.position.y = -0.05;
        strut.rotation.y = (s / 3) * Math.PI * 2;
        nacelle.add(strut);
      }

      // Motor Hub + 3-Blade Pitched Rotor
      const motorHub = new THREE.Mesh(this.rotorHubGeo, this.chromeMat);
      nacelle.add(motorHub);

      const rotorGroup = new THREE.Group();
      rotorGroup.position.y = 0.025;
      rotorGroup.userData.spinSign = cfg.spinSign;
      for (let b = 0; b < 3; b++) {
        const bladePivot = new THREE.Group();
        bladePivot.rotation.y = (b / 3) * Math.PI * 2;
        const blade = new THREE.Mesh(this.rotorBladeGeo, this.carbonMat);
        blade.position.x = 0.16;
        blade.rotation.x = 0.28 * cfg.spinSign;
        bladePivot.add(blade);
        rotorGroup.add(bladePivot);
      }
      nacelle.add(rotorGroup);
      rotors.push(rotorGroup);

      // Downward Thruster Glow Ring & Shroud Navigation LED
      const thrusterRing = new THREE.Mesh(this.thrusterRingGeo, thrusterMat);
      thrusterRing.position.y = -0.085;
      nacelle.add(thrusterRing);
      thrusterRings.push(thrusterRing);

      const navLed = new THREE.Mesh(this.navBeaconGeo, indicatorMat);
      navLed.position.set(cfg.dirX * 0.34, 0.12, cfg.dirZ * 0.18);
      nacelle.add(navLed);
    }

    // 4. Stereo Optical Camera Gimbal & Rear Telemetry Antenna
    const cameraGimbal = new THREE.Group();
    cameraGimbal.position.set(0, -0.04, 0.64);
    bodyGroup.add(cameraGimbal);

    const camHousing = new THREE.Mesh(this.camHousingGeo, this.graphiteMat);
    const camVisor = new THREE.Mesh(this.camVisorGeo, this.titaniumMat);
    camVisor.position.set(0, 0.08, 0.04);
    cameraGimbal.add(camHousing, camVisor);

    for (const lx of [-0.095, 0.095]) {
      const barrel = new THREE.Mesh(this.camBarrelGeo, this.chromeMat);
      barrel.position.set(lx, -0.01, 0.11);
      const lens = new THREE.Mesh(this.camLensGeo, this.lensMat);
      lens.position.set(lx, -0.01, 0.16);
      cameraGimbal.add(barrel, lens);
    }
    const camDiode = new THREE.Mesh(this.camDiodeGeo, indicatorMat);
    camDiode.position.set(0, 0.03, 0.13);
    cameraGimbal.add(camDiode);

    const antMast = new THREE.Mesh(this.antennaMastGeo, this.chromeMat);
    antMast.position.set(-0.26, 0.35, -0.52);
    antMast.rotation.x = -0.18;
    const antTip = new THREE.Mesh(this.antennaTipGeo, indicatorMat);
    antTip.position.set(-0.26, 0.55, -0.56);
    bodyGroup.add(antMast, antTip);

    // 5. Articulated Multi-Joint Mineral Manipulator Arm
    const manipulatorShoulder = new THREE.Group();
    manipulatorShoulder.position.set(0, -0.14, 0.2);
    bodyGroup.add(manipulatorShoulder);

    const shoulderCollar = new THREE.Mesh(this.shoulderCollarGeo, this.chromeMat);
    manipulatorShoulder.add(shoulderCollar);

    const upperArm = new THREE.Mesh(this.upperArmGeo, this.titaniumMat);
    upperArm.castShadow = true;
    manipulatorShoulder.add(upperArm);

    for (const px of [-0.06, 0.06]) {
      const piston = new THREE.Mesh(this.pistonRodGeo, this.chromeMat);
      piston.position.set(px, -0.02, 0.03);
      manipulatorShoulder.add(piston);
    }

    const manipulatorElbow = new THREE.Group();
    manipulatorElbow.position.set(0, -0.34, 0);
    manipulatorShoulder.add(manipulatorElbow);

    const forearm = new THREE.Mesh(this.forearmGeo, this.graphiteMat);
    forearm.castShadow = true;
    const wrist = new THREE.Mesh(this.wristCollarGeo, this.chromeMat);
    wrist.position.set(0, -0.31, 0);
    const muzzleLens = new THREE.Mesh(this.muzzleLensGeo, indicatorMat);
    muzzleLens.position.set(0, -0.35, 0);
    manipulatorElbow.add(forearm, wrist, muzzleLens);

    const beamMuzzle = new THREE.Object3D();
    beamMuzzle.position.set(0, -0.38, 0);
    manipulatorElbow.add(beamMuzzle);

    // 2 Claws on Tier 1-2, Heavy 3-Claw Gripper on Tier 3-4
    const clawCount = tier >= 3 ? 3 : 2;
    const claws: THREE.Group[] = [];
    for (let c = 0; c < clawCount; c++) {
      const clawPivot = new THREE.Group();
      const angle = (c / clawCount) * Math.PI * 2 + (clawCount === 2 ? 0 : Math.PI / 6);
      clawPivot.position.set(Math.cos(angle) * 0.075, -0.32, Math.sin(angle) * 0.075);
      clawPivot.rotation.y = -angle;
      const finger = new THREE.Mesh(this.clawFingerGeo, tier >= 3 ? this.titaniumMat : this.chromeMat);
      clawPivot.add(finger);
      manipulatorElbow.add(clawPivot);
      claws.push(clawPivot);
    }

    // 6. Tech-Tier Visual Upgrades (Tier 2..4)
    let lidarTurret: THREE.Group | null = null;
    let tierHaloRing: THREE.Mesh | null = null;

    if (tier >= 2) {
      // Side armored sponsons & glowing flank strips + Top Rotating LiDAR Dome
      for (const side of [-1, 1]) {
        const sponson = new THREE.Mesh(this.sponsonGeo, this.graphiteMat);
        sponson.position.set(side * 0.52, 0.09, 0.02);
        if (side < 0) sponson.scale.x = -1;
        sponson.castShadow = true;
        bodyGroup.add(sponson);

        const strip = new THREE.Mesh(this.flankStripGeo, indicatorMat);
        strip.position.set(side * 0.69, 0.03, 0.02);
        bodyGroup.add(strip);
      }

      const lidarBase = new THREE.Mesh(this.lidarBaseGeo, this.titaniumMat);
      lidarBase.position.set(0, 0.24, 0.34);
      bodyGroup.add(lidarBase);

      lidarTurret = new THREE.Group();
      lidarTurret.position.set(0, 0.33, 0.34);
      const lidarHead = new THREE.Mesh(this.lidarHeadGeo, this.graphiteMat);
      const lidarSlot = new THREE.Mesh(this.lidarSlotGeo, indicatorMat);
      lidarTurret.add(lidarHead, lidarSlot);
      bodyGroup.add(lidarTurret);
    }

    if (tier >= 3) {
      // Swept aerodynamic winglets + lateral reactor heat-exchanger pods
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(this.wingletGeo, this.titaniumMat);
        wing.position.set(side * 0.56, 0.14, -0.25);
        if (side < 0) wing.scale.x = -1;
        wing.castShadow = true;
        bodyGroup.add(wing);

        const cooler = new THREE.Mesh(this.coolerPodGeo, this.titaniumMat);
        cooler.position.set(side * 0.35, 0.24, -0.08);
        const coolerFin = new THREE.Mesh(this.coolerFinGeo, indicatorMat);
        coolerFin.position.set(side * 0.35, 0.24, -0.08);
        bodyGroup.add(cooler, coolerFin);
      }
    }

    if (tier >= 4) {
      // Heavy Tier-4 Auxiliary Vector Thrusters + Glowing Energy Halo Crown
      for (const side of [-1, 1]) {
        const auxPod = new THREE.Mesh(this.auxThrusterGeo, this.graphiteMat);
        auxPod.position.set(side * 0.28, 0.08, -0.76);
        const nozzle = new THREE.Mesh(this.auxNozzleGeo, thrusterMat);
        nozzle.position.set(side * 0.28, 0.08, -0.92);
        bodyGroup.add(auxPod, nozzle);
      }

      tierHaloRing = new THREE.Mesh(this.haloRingGeo, coreMat);
      tierHaloRing.position.set(0, 0.44, -0.08);
      bodyGroup.add(tierHaloRing);
    }

    return {
      root,
      bodyGroup,
      rotors,
      thrusterRings,
      thrusterMat,
      coreMat,
      indicatorMat,
      podOreMesh,
      podOreMat,
      cameraGimbal,
      lidarTurret,
      manipulatorShoulder,
      manipulatorElbow,
      claws,
      beamMuzzle,
      tierHaloRing,
      disposeInstance: () => {
        indicatorMat.dispose();
        thrusterMat.dispose();
        coreMat.dispose();
        podOreMat.dispose();
      },
    };
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
