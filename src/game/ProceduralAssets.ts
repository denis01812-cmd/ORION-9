import * as THREE from 'three';

export class ProceduralAssets {
  public readonly terrainTexture: THREE.CanvasTexture;
  public readonly terrainBumpTexture: THREE.CanvasTexture;
  public readonly hullPanelTexture: THREE.CanvasTexture;
  public readonly landingPadTexture: THREE.CanvasTexture;
  public readonly contactShadowTexture: THREE.CanvasTexture;
  public readonly particleTexture: THREE.CanvasTexture;

  constructor(maxAnisotropy: number) {
    this.terrainTexture = this.createTerrainTexture(maxAnisotropy);
    this.terrainBumpTexture = this.createTerrainBumpTexture(maxAnisotropy);
    this.hullPanelTexture = this.createHullPanelTexture(maxAnisotropy);
    this.landingPadTexture = this.createLandingPadTexture(maxAnisotropy);
    this.contactShadowTexture = this.createContactShadowTexture();
    this.particleTexture = this.createParticleTexture();
  }

  private createTerrainTexture(anisotropy: number): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#1b2230';
    ctx.fillRect(0, 0, size, size);

    // Subtle basalt grain & mineral strata speckles
    for (let i = 0; i < 6500; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 0.8 + Math.random() * 2.6;
      const shade = 20 + Math.floor(Math.random() * 28);
      ctx.fillStyle = `rgba(${shade}, ${shade + 6}, ${shade + 18}, ${0.18 + Math.random() * 0.25})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle tectonic grid / strata lines
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.04)';
    ctx.lineWidth = 1;
    for (let g = 0; g <= size; g += 64) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, g);
      ctx.lineTo(size, g);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(22, 22);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    return tex;
  }

  private createTerrainBumpTexture(anisotropy: number): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 3200; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 1 + Math.random() * 3.5;
      const v = Math.floor(90 + Math.random() * 90);
      ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(24, 24);
    tex.anisotropy = anisotropy;
    return tex;
  }

  private createHullPanelTexture(anisotropy: number): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, size, size);

    // Brushed metal streaks
    for (let y = 0; y < size; y += 2) {
      const alpha = Math.random() * 0.06;
      ctx.fillStyle = `rgba(15, 23, 42, ${alpha})`;
      ctx.fillRect(0, y, size, 1);
    }

    // Panel seam lines & rivets
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(8, 8, size - 16, size - 16);
    ctx.beginPath();
    ctx.moveTo(8, size / 2);
    ctx.lineTo(size - 8, size / 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    const rivets = [18, size - 18];
    for (const rx of rivets) {
      for (const ry of [18, size / 2 - 10, size / 2 + 10, size - 18]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    return tex;
  }

  private createLandingPadTexture(anisotropy: number): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const cx = size / 2;
    const cy = size / 2;

    ctx.fillStyle = '#141c2b';
    ctx.fillRect(0, 0, size, size);

    // Outer hazard ring
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 36; i++) {
      const a0 = (i / 36) * Math.PI * 2;
      const a1 = ((i + 0.5) / 36) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(0, 0, 230, a0, a1);
      ctx.strokeStyle = i % 2 === 0 ? '#f59e0b' : '#1e293b';
      ctx.lineWidth = 18;
      ctx.stroke();
    }

    // Inner deck rings
    ctx.beginPath();
    ctx.arc(0, 0, 195, 0, Math.PI * 2);
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 128, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Crosshairs
    ctx.strokeStyle = 'rgba(6, 182, 212, 0.35)';
    ctx.lineWidth = 3;
    for (let r = 0; r < 4; r++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(136, 0);
      ctx.lineTo(188, 0);
      ctx.stroke();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    return tex;
  }

  private createContactShadowTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.32)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createParticleTexture(): THREE.CanvasTexture {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.4, 'rgba(255, 255, 255, 0.65)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public dispose(): void {
    this.terrainTexture.dispose();
    this.terrainBumpTexture.dispose();
    this.hullPanelTexture.dispose();
    this.landingPadTexture.dispose();
    this.contactShadowTexture.dispose();
    this.particleTexture.dispose();
  }
}
