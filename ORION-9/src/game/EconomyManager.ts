import {
  CARGO_CAPACITY_BY_LEVEL,
  CargoMap,
  ORE_CONFIGS,
  OreType,
  SaveDataV1,
  UPGRADE_CONFIGS,
  UpgradeId,
  UpgradeLevels,
} from './types';

export class EconomyManager {
  public credits: number;
  public totalCreditsEarned: number;
  public totalMinedNodes: number;
  public totalOreRefined: number;
  public cargo: CargoMap;
  public upgrades: UpgradeLevels;

  constructor(initialData: SaveDataV1) {
    this.credits = initialData.credits;
    this.totalCreditsEarned = initialData.totalCreditsEarned;
    this.totalMinedNodes = initialData.totalMinedNodes;
    this.totalOreRefined = initialData.totalOreRefined;
    this.cargo = { ...initialData.cargo };
    this.upgrades = { ...initialData.upgrades };
  }

  public resetFromSave(data: SaveDataV1): void {
    this.credits = data.credits;
    this.totalCreditsEarned = data.totalCreditsEarned;
    this.totalMinedNodes = data.totalMinedNodes;
    this.totalOreRefined = data.totalOreRefined;
    this.cargo = { ...data.cargo };
    this.upgrades = { ...data.upgrades };
  }

  public getCargoCapacity(): number {
    const idx = Math.min(this.upgrades.cargoCapacity - 1, CARGO_CAPACITY_BY_LEVEL.length - 1);
    return CARGO_CAPACITY_BY_LEVEL[Math.max(0, idx)];
  }

  public getCargoUsed(): number {
    let used = 0;
    for (const key of Object.keys(this.cargo) as OreType[]) {
      used += this.cargo[key] * ORE_CONFIGS[key].unitMass;
    }
    return used;
  }

  public canAddOre(oreType: OreType): boolean {
    const mass = ORE_CONFIGS[oreType].unitMass;
    return this.getCargoUsed() + mass <= this.getCargoCapacity();
  }

  public addOre(oreType: OreType, amount = 1): number {
    const unitMass = ORE_CONFIGS[oreType].unitMass;
    const freeMass = this.getCargoCapacity() - this.getCargoUsed();
    const maxUnits = Math.floor(freeMass / unitMass);
    const added = Math.min(amount, maxUnits);
    if (added > 0) {
      this.cargo[oreType] += added;
    }
    return added;
  }

  public popOneCargoUnit(): OreType | null {
    const priority: OreType[] = [
      'aetherium',
      'quantum',
      'plasma_quartz',
      'titanite',
      'obsidian',
      'cobalt',
      'silicate',
    ];
    for (const type of priority) {
      if (this.cargo[type] > 0) {
        this.cargo[type] -= 1;
        return type;
      }
    }
    return null;
  }

  public getLaserTier(): number {
    return this.upgrades.laserTier;
  }

  public getMiningPower(): number {
    return 1 + (this.upgrades.miningSpeed - 1) * 0.28;
  }

  public getRoverMaxSpeed(): number {
    return 14 + (this.upgrades.roverSpeed - 1) * 2.2;
  }

  public getMagnetRadius(): number {
    return 11 + (this.upgrades.magnetRadius - 1) * 2.5;
  }

  public getRefineryMultiplier(): number {
    return 1 + (this.upgrades.refineryYield - 1) * 0.18;
  }

  public getRefineryDurationSeconds(): number {
    return Math.max(0.32, 0.95 - (this.upgrades.refineryYield - 1) * 0.09);
  }

  public getActiveDroneCount(): number {
    return Math.max(0, this.upgrades.droneCount - 1);
  }

  public getDroneTechTier(): number {
    const score = (this.upgrades.laserTier - 1) * 1.0 + (this.upgrades.miningSpeed - 1) * 0.35;
    return Math.min(4, Math.max(1, 1 + Math.floor(score)));
  }

  public getDroneWorkRange(): number {
    const tier = this.getDroneTechTier();
    return 24 + (tier - 1) * 8 + (this.upgrades.magnetRadius - 1) * 2.5;
  }

  public getDroneMiningRate(): number {
    const tier = this.getDroneTechTier();
    return 0.72 + (tier - 1) * 0.25 + (this.upgrades.miningSpeed - 1) * 0.14;
  }

  public getUpgradeCost(id: UpgradeId): number {
    const cfg = UPGRADE_CONFIGS[id];
    const currentLevel = this.upgrades[id];
    if (currentLevel >= cfg.maxLevel) return Infinity;
    return Math.round(cfg.baseCost * Math.pow(cfg.costMultiplier, currentLevel - 1));
  }

  public purchaseUpgrade(id: UpgradeId): { ok: boolean; cost: number; newLevel: number } {
    const cfg = UPGRADE_CONFIGS[id];
    const currentLevel = this.upgrades[id];
    if (currentLevel >= cfg.maxLevel) {
      return { ok: false, cost: 0, newLevel: currentLevel };
    }
    const cost = this.getUpgradeCost(id);
    if (this.credits < cost) {
      return { ok: false, cost, newLevel: currentLevel };
    }
    this.credits -= cost;
    this.upgrades[id] = currentLevel + 1;
    return { ok: true, cost, newLevel: this.upgrades[id] };
  }

  public addCredits(amount: number): void {
    const rounded = Math.max(0, Math.round(amount));
    this.credits += rounded;
    this.totalCreditsEarned += rounded;
  }

  public getOreUnitCreditValue(oreType: OreType): number {
    return Math.round(ORE_CONFIGS[oreType].baseValue * this.getRefineryMultiplier());
  }

  public exportSaveData(roverPos: { x: number; z: number; yaw: number }): SaveDataV1 {
    return {
      version: 1,
      savedAt: Date.now(),
      credits: this.credits,
      totalCreditsEarned: this.totalCreditsEarned,
      totalMinedNodes: this.totalMinedNodes,
      totalOreRefined: this.totalOreRefined,
      cargo: { ...this.cargo },
      upgrades: { ...this.upgrades },
      roverPos,
    };
  }
}
