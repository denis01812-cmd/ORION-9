import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ProceduralAssets } from './ProceduralAssets';

export interface RockObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface CraterSpec {
  x: number;
  z: number;
  radius: number;
  depth: number;
  rimHeight: number;
}

export interface CaveSpec {
  id: number;
  x: number;
  z: number;
  angle: number;
  length: number;
  width: number;
  height: number;
  accentColor: number;
}

export const PLANET_CRATERS: CraterSpec[] = [
  { x: 58, z: -46, radius: 24, depth: 4.8, rimHeight: 2.8 },
  { x: -72, z: 44, radius: 28, depth: 5.4, rimHeight: 3.1 },
  { x: -42, z: -98, radius: 32, depth: 6.2, rimHeight: 3.6 },
  { x: 108, z: 62, radius: 30, depth: 5.8, rimHeight: 3.4 },
  { x: 24, z: 128, radius: 26, depth: 5.0, rimHeight: 3.0 },
];

export const PLANET_CAVES: CaveSpec[] = [
  { id: 1, x: 86, z: 22, angle: 0.35, length: 24, width: 15, height: 8.5, accentColor: 0x34d399 },
  { id: 2, x: -94, z: -28, angle: 2.2, length: 26, width: 16, height: 9.0, accentColor: 0x38bdf8 },
  { id: 3, x: 12, z: -124, angle: 1.45, length: 28, width: 17, height: 9.5, accentColor: 0xc084fc },
  { id: 4, x: -48, z: 122, angle: -0.7, length: 26, width: 16, height: 9.0, accentColor: 0xfbbf24 },
];

export class WorldScene {
  public readonly scene: THREE.Scene;
  public readonly sunLight: THREE.DirectionalLight;
  public readonly rocks: RockObstacle[] = [];
  public readonly playableRadius = 182;

  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly starField: THREE.Points;
  private readonly dustPoints: THREE.Points;
  private readonly dustBaseOffsets: Float32Array;
  private readonly dustCount = 260;

  constructor(renderer: THREE.WebGLRenderer, assets: ProceduralAssets, isSoftwareGl: boolean) {
    this.scene = new THREE.Scene();
    const horizonColor = new THREE.Color(0x0b101a);
    this.scene.background = horizonColor;
    this.scene.fog = new THREE.FogExp2(0x0b101a, 0.0046);

    // Mandatory Studio Environment Reflection (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();
    this.disposables.push(envTarget);

    // Rich 3-point planetary lighting rig
    const hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x0f172a, 0.78);
    hemiLight.position.set(0, 80, 0);
    this.scene.add(hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffd7a3, 2.35);
    this.sunLight.position.set(56, 62, 42);
    if (!isSoftwareGl) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.sunLight.shadow.camera.near = 6;
      this.sunLight.shadow.camera.far = 230;
      const d = 68;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x6366f1, 0.9);
    rimLight.position.set(-70, 32, -65);
    this.scene.add(rimLight);

    // Build expanded terrain, craters, mountain ridges, caves, boulders, and sky
    this.createTerrain(assets);
    this.createMountainPeaks();
    this.createCaves(isSoftwareGl);
    this.createInstancedRocks();
    this.createPerimeterBeacons();
    this.starField = this.createStarfield();
    this.createDistantPlanet();

    const dust = this.createAtmosphericDust(assets);
    this.dustPoints = dust.points;
    this.dustBaseOffsets = dust.offsets;
  }

  public groundHeightAt(x: number, z: number): number {
    const r = Math.hypot(x, z);
    // Flat central landing plaza around outpost
    const plazaBlend = THREE.MathUtils.smoothstep(r, 14, 30);

    // Rolling hills & tectonic valleys
    const hills =
      Math.sin(x * 0.032) * Math.cos(z * 0.03) * 2.4 +
      Math.sin(x * 0.078 + 1.1) * Math.sin(z * 0.072 - 0.6) * 0.9 +
      Math.cos((x - z) * 0.02) * 1.4;

    // Gentle mountain ridge band between r = 90..150
    const ridgeNoise = Math.max(0, Math.sin(x * 0.045 + 0.8) * Math.cos(z * 0.042 - 0.4));
    const ridgeBand = THREE.MathUtils.smoothstep(r, 75, 115) * (1 - THREE.MathUtils.smoothstep(r, 145, 175));
    const ridges = Math.pow(ridgeNoise, 1.5) * 6.5 * ridgeBand;

    // Analytical 3D impact craters (bowl depression + raised circular rim)
    let craterOffset = 0;
    for (let i = 0; i < PLANET_CRATERS.length; i++) {
      const c = PLANET_CRATERS[i];
      const d = Math.hypot(x - c.x, z - c.z);
      if (d < c.radius * 1.6) {
        const u = d / c.radius;
        if (u < 1.0) {
          const bowl = (u * u - 1.0) * c.depth;
          const rim = Math.exp(-Math.pow((u - 0.98) / 0.18, 2)) * c.rimHeight;
          craterOffset += bowl + rim;
        } else {
          const rim = Math.exp(-Math.pow((u - 0.98) / 0.24, 2)) * c.rimHeight;
          craterOffset += rim;
        }
      }
    }

    // Flatten floor slightly inside caves so driving through caves feels crisp
    let caveFlatten = 1;
    for (let i = 0; i < PLANET_CAVES.length; i++) {
      const cv = PLANET_CAVES[i];
      const d = Math.hypot(x - cv.x, z - cv.z);
      if (d < cv.length * 0.75) {
        caveFlatten = Math.min(caveFlatten, THREE.MathUtils.smoothstep(d, cv.width * 0.4, cv.length * 0.75));
      }
    }

    // Natural perimeter crater-rim mountain wall outside playableRadius
    const rimStart = this.playableRadius - 6;
    const rimT = Math.max(0, (r - rimStart) / 48);
    const craterRim = Math.pow(rimT, 1.75) * 26 + Math.sin(Math.atan2(z, x) * 13) * rimT * 3.8;

    return plazaBlend * ((hills + ridges) * (0.35 + 0.65 * caveFlatten) + craterOffset) + craterRim;
  }

  public getGroundNormal(x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const eps = 0.5;
    const hL = this.groundHeightAt(x - eps, z);
    const hR = this.groundHeightAt(x + eps, z);
    const hD = this.groundHeightAt(x, z - eps);
    const hU = this.groundHeightAt(x, z + eps);
    return out.set(hL - hR, 2 * eps, hD - hU).normalize();
  }

  public getZoneName(x: number, z: number): string {
    const distBase = Math.hypot(x, z);
    if (distBase < 16) return 'База «ОРИОН-9»';

    for (let i = 0; i < PLANET_CAVES.length; i++) {
      const cv = PLANET_CAVES[i];
      if (Math.hypot(x - cv.x, z - cv.z) < cv.length * 0.65) {
        return `Пещерный грот #${cv.id}`;
      }
    }

    for (let i = 0; i < PLANET_CRATERS.length; i++) {
      const cr = PLANET_CRATERS[i];
      if (Math.hypot(x - cr.x, z - cr.z) < cr.radius * 1.08) {
        return `Ударный кратер #${i + 1}`;
      }
    }

    if (distBase < 52) return 'Равнина Силиката';
    if (distBase < 96) return 'Кобальтовый пояс';
    if (distBase < 142) return 'Хребты Титанита';
    return 'Дальние каньоны';
  }

  private createTerrain(assets: ProceduralAssets): void {
    const size = 480;
    const segments = 184;
    const geo = new THREE.PlaneGeometry(size, size, segments, segments);
    geo.rotateX(-Math.PI / 2);

    assets.terrainTexture.repeat.set(32, 32);
    assets.terrainBumpTexture.repeat.set(34, 34);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cBase = new THREE.Color(0x1b2434);
    const cMid = new THREE.Color(0x2c3b54);
    const cCrater = new THREE.Color(0x311829);
    const cRim = new THREE.Color(0x0f172a);
    const cMineral = new THREE.Color(0x134e4a);
    const tmpColor = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const vy = this.groundHeightAt(vx, vz);
      pos.setY(i, vy);

      const r = Math.hypot(vx, vz);
      const heightFactor = THREE.MathUtils.clamp((vy + 3) / 10, 0, 1);
      tmpColor.copy(cBase).lerp(cMid, heightFactor);

      // Tint crater bowls subtly warmer volcanic slate
      for (let c = 0; c < PLANET_CRATERS.length; c++) {
        const cr = PLANET_CRATERS[c];
        const dc = Math.hypot(vx - cr.x, vz - cr.z);
        if (dc < cr.radius) {
          tmpColor.lerp(cCrater, (1 - dc / cr.radius) * 0.45);
        }
      }

      if (r > 70 && r < 178) {
        const vein = Math.max(0, Math.sin(vx * 0.11) * Math.cos(vz * 0.11));
        tmpColor.lerp(cMineral, vein * 0.28);
      }
      if (r > this.playableRadius - 4) {
        tmpColor.lerp(cRim, THREE.MathUtils.clamp((r - (this.playableRadius - 4)) / 32, 0, 1));
      }

      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: assets.terrainTexture,
      bumpMap: assets.terrainBumpTexture,
      bumpScale: 0.42,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.12,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.disposables.push(geo, mat);
  }

  private createMountainPeaks(): void {
    const peakGeo = new THREE.ConeGeometry(1, 1, 7);
    const pos = peakGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const jitter = vy > 0.35 ? 0.85 : 0.78 + 0.42 * Math.sin(vx * 5.2 + vz * 4.1);
      pos.setXYZ(i, vx * jitter, vy, vz * jitter);
    }
    peakGeo.translate(0, 0.5, 0);
    peakGeo.computeVertexNormals();

    const peakMat = new THREE.MeshStandardMaterial({
      color: 0x243044,
      roughness: 0.88,
      metalness: 0.14,
      flatShading: true,
    });

    const count = 64;
    const instanced = new THREE.InstancedMesh(peakGeo, peakMat, count);
    instanced.castShadow = true;
    instanced.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (i % 3) * 0.04;
      const dist = this.playableRadius + 14 + (i % 5) * 10;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      const y = this.groundHeightAt(x, z) - 2;
      const w = 12 + (i % 4) * 5.5;
      const h = 18 + (i % 6) * 5.2;

      dummy.position.set(x, y, z);
      dummy.rotation.y = a + i * 0.7;
      dummy.scale.set(w, h, w * 0.85);
      dummy.updateMatrix();
      instanced.setMatrixAt(i, dummy.matrix);

      const shade = 0.8 + (i % 5) * 0.09;
      color.setRGB(0.16 * shade, 0.21 * shade, 0.3 * shade);
      instanced.setColorAt(i, color);
    }

    instanced.instanceMatrix.needsUpdate = true;
    if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
    instanced.computeBoundingSphere();

    this.scene.add(instanced);
    this.disposables.push(peakGeo, peakMat);
  }

  private createCaves(isSoftwareGl: boolean): void {
    const caveRockMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      roughness: 0.86,
      metalness: 0.16,
      flatShading: true,
    });
    const pillarGeo = new THREE.DodecahedronGeometry(3.4, 1);
    pillarGeo.scale(0.85, 1.45, 1.35);

    const archGeo = new THREE.CylinderGeometry(7.2, 8.6, 5.2, 8, 1, false, 0, Math.PI);
    archGeo.rotateZ(Math.PI / 2);
    archGeo.rotateY(Math.PI / 2);

    const stalactiteGeo = new THREE.ConeGeometry(0.42, 2.2, 5);
    stalactiteGeo.rotateX(Math.PI);

    this.disposables.push(caveRockMat, pillarGeo, archGeo, stalactiteGeo);

    for (let idx = 0; idx < PLANET_CAVES.length; idx++) {
      const cv = PLANET_CAVES[idx];
      const baseY = this.groundHeightAt(cv.x, cv.z);
      const caveGroup = new THREE.Group();
      caveGroup.position.set(cv.x, baseY, cv.z);
      caveGroup.rotation.y = cv.angle;

      const glowMat = new THREE.MeshStandardMaterial({
        color: cv.accentColor,
        emissive: cv.accentColor,
        emissiveIntensity: 1.4,
        roughness: 0.25,
      });
      this.disposables.push(glowMat);

      const cosA = Math.cos(cv.angle);
      const sinA = Math.sin(cv.angle);

      // Build 3 sequential rock arch ribs forming a drivable tunnel cave
      const ribOffsets = [-cv.length * 0.34, 0, cv.length * 0.34];
      for (let r = 0; r < ribOffsets.length; r++) {
        const localZ = ribOffsets[r];
        const sideHalf = cv.width * 0.5;

        for (const side of [-1, 1]) {
          const localX = side * sideHalf;
          const pillar = new THREE.Mesh(pillarGeo, caveRockMat);
          pillar.position.set(localX, 3.2, localZ);
          pillar.rotation.set(0.1 * r, side * 0.6, side * -0.15);
          pillar.castShadow = true;
          pillar.receiveShadow = true;
          caveGroup.add(pillar);

          // Register world-space rock pillar collision so rover stays inside cave tunnel
          const worldX = cv.x + localX * cosA + localZ * sinA;
          const worldZ = cv.z - localX * sinA + localZ * cosA;
          this.rocks.push({ x: worldX, z: worldZ, radius: 2.75 });
        }

        // Vaulted basalt roof slab spanning across the two side walls
        const roof = new THREE.Mesh(archGeo, caveRockMat);
        roof.position.set(0, cv.height * 0.56, localZ);
        roof.scale.set(cv.width / 13.5, 0.72, 1.65);
        roof.castShadow = true;
        roof.receiveShadow = true;
        caveGroup.add(roof);

        // Glowing stalactite crystals hanging from cave ceiling
        for (const sx of [-2.4, 0.3, 2.6]) {
          const spike = new THREE.Mesh(stalactiteGeo, glowMat);
          spike.position.set(sx, cv.height * 0.88, localZ + (sx * 0.3));
          spike.scale.setScalar(0.65 + (r % 2) * 0.25);
          caveGroup.add(spike);
        }
      }

      // Soft bioluminescent cave interior light
      if (!isSoftwareGl) {
        const caveLight = new THREE.PointLight(cv.accentColor, 26, 30, 1.5);
        caveLight.position.set(0, 5.2, 0);
        caveGroup.add(caveLight);
      }

      this.scene.add(caveGroup);
    }
  }

  private createInstancedRocks(): void {
    const rockGeo = new THREE.DodecahedronGeometry(1.0, 1);
    const pos = rockGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const squash = vy < 0 ? 0.45 : 0.92;
      const noise = 0.84 + 0.26 * Math.sin(vx * 3.7 + vz * 2.9);
      pos.setXYZ(i, vx * noise, vy * squash * noise, vz * noise);
    }
    rockGeo.computeVertexNormals();

    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.82,
      metalness: 0.18,
      flatShading: true,
    });

    const totalRocks = 210;
    const instanced = new THREE.InstancedMesh(rockGeo, rockMat, totalRocks);
    instanced.castShadow = true;
    instanced.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let placed = 0;
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let i = 0; i < totalRocks * 3 && placed < totalRocks; i++) {
      const angle = rand() * Math.PI * 2;
      const isPerimeter = placed >= 135;
      const radius = isPerimeter ? this.playableRadius - 4 + rand() * 32 : 24 + rand() * (this.playableRadius - 32);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      // Never block cave entrances or interior driving lanes
      let insideCave = false;
      for (const cv of PLANET_CAVES) {
        if (Math.hypot(x - cv.x, z - cv.z) < cv.length * 0.9) {
          insideCave = true;
          break;
        }
      }
      if (insideCave) continue;

      const y = this.groundHeightAt(x, z);
      const scaleBase = isPerimeter ? 3.5 + rand() * 4.8 : 1.05 + rand() * 1.8;
      const sx = scaleBase * (0.85 + rand() * 0.35);
      const sy = scaleBase * (0.7 + rand() * 0.55);
      const sz = scaleBase * (0.85 + rand() * 0.35);

      dummy.position.set(x, y + sy * 0.25, z);
      dummy.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI * 2, (rand() - 0.5) * 0.3);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();

      instanced.setMatrixAt(placed, dummy.matrix);

      const tint = 0.75 + rand() * 0.42;
      color.setRGB(0.22 * tint, 0.27 * tint, 0.36 * tint);
      instanced.setColorAt(placed, color);

      if (!isPerimeter) {
        this.rocks.push({
          x,
          z,
          radius: Math.max(sx, sz) * 0.85,
        });
      }
      placed++;
    }

    instanced.count = placed;
    instanced.instanceMatrix.needsUpdate = true;
    if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
    instanced.computeBoundingSphere();

    this.scene.add(instanced);
    this.disposables.push(rockGeo, rockMat);
  }

  private createPerimeterBeacons(): void {
    const postGeo = new THREE.CylinderGeometry(0.22, 0.4, 4.8, 6);
    postGeo.translate(0, 2.4, 0);
    const capGeo = new THREE.OctahedronGeometry(0.45, 0);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.35 });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    });

    const count = 16;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = this.playableRadius - 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = this.groundHeightAt(x, z);

      const pylon = new THREE.Group();
      pylon.position.set(x, y, z);

      const post = new THREE.Mesh(postGeo, postMat);
      post.castShadow = true;
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.y = 5.0;

      pylon.add(post, cap);
      this.scene.add(pylon);
    }

    this.disposables.push(postGeo, capGeo, postMat, capMat);
  }

  private createDistantPlanet(): void {
    const planetGeo = new THREE.SphereGeometry(28, 28, 20);
    const planetMat = new THREE.MeshStandardMaterial({
      color: 0x3b2c58,
      emissive: 0x1e1b4b,
      emissiveIntensity: 0.45,
      roughness: 0.9,
      fog: false,
    });
    const planet = new THREE.Mesh(planetGeo, planetMat);
    planet.position.set(-180, 115, -240);

    const ringGeo = new THREE.RingGeometry(36, 52, 48);
    ringGeo.rotateX(Math.PI / 2.6);
    ringGeo.rotateY(0.4);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      fog: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    planet.add(ring);

    this.scene.add(planet);
    this.disposables.push(planetGeo, planetMat, ringGeo, ringMat);
  }

  private createStarfield(): THREE.Points {
    const count = 1200;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const cCyan = new THREE.Color(0xbae6fd);
    const cAmber = new THREE.Color(0xfde68a);
    const cWhite = new THREE.Color(0xf8fafc);

    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.45;
      const dist = 290 + Math.random() * 80;

      positions[i * 3] = Math.cos(theta) * Math.cos(phi) * dist;
      positions[i * 3 + 1] = Math.sin(phi) * dist + 18;
      positions[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * dist;

      const pick = Math.random();
      const c = pick < 0.22 ? cCyan : pick < 0.35 ? cAmber : cWhite;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 1.5,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      fog: false,
    });

    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    this.disposables.push(geo, mat);
    return points;
  }

  private createAtmosphericDust(assets: ProceduralAssets): {
    points: THREE.Points;
    offsets: Float32Array;
  } {
    const offsets = new Float32Array(this.dustCount * 3);
    const positions = new Float32Array(this.dustCount * 3);
    for (let i = 0; i < this.dustCount; i++) {
      offsets[i * 3] = (Math.random() - 0.5) * 65;
      offsets[i * 3 + 1] = 0.6 + Math.random() * 12;
      offsets[i * 3 + 2] = (Math.random() - 0.5) * 65;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.34,
      map: assets.particleTexture,
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.scene.add(points);
    this.disposables.push(geo, mat);
    return { points, offsets };
  }

  public update(elapsed: number, focusX: number, focusZ: number): void {
    this.sunLight.position.set(focusX + 48, 62, focusZ + 38);
    this.sunLight.target.position.set(focusX, 0, focusZ);
    this.sunLight.target.updateMatrixWorld();
    this.starField.rotation.y = elapsed * 0.0022;

    // Keep floating dust motes anchored around the rover's current vicinity
    const posAttr = this.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < this.dustCount; i++) {
      const ox = this.dustBaseOffsets[i * 3];
      const oy = this.dustBaseOffsets[i * 3 + 1];
      const oz = this.dustBaseOffsets[i * 3 + 2];
      const driftX = Math.sin(elapsed * 0.4 + i) * 1.8;
      const driftY = Math.cos(elapsed * 0.6 + i * 0.7) * 0.7;
      const wx = focusX + ox + driftX;
      const wz = focusZ + oz;
      const wy = this.groundHeightAt(wx, wz) + oy + driftY;
      posAttr.setXYZ(i, wx, wy, wz);
    }
    posAttr.needsUpdate = true;
  }

  public dispose(): void {
    for (const item of this.disposables) {
      item.dispose();
    }
  }
}
