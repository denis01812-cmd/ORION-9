import {
  CargoMap,
  ORE_CONFIGS,
  SaveDataV1,
  UPGRADE_CONFIGS,
  UpgradeId,
  UpgradeLevels,
} from './types';

const STORAGE_KEY = 'orion9_mining_sim_save_v1';

export function createDefaultSave(): SaveDataV1 {
  return {
    version: 1,
    savedAt: Date.now(),
    credits: 150,
    totalCreditsEarned: 150,
    totalMinedNodes: 0,
    totalOreRefined: 0,
    cargo: {
      silicate: 0,
      cobalt: 0,
      obsidian: 0,
      titanite: 0,
      plasma_quartz: 0,
      quantum: 0,
      aetherium: 0,
    },
    upgrades: {
      laserTier: 1,
      miningSpeed: 1,
      cargoCapacity: 1,
      roverSpeed: 1,
      refineryYield: 1,
      magnetRadius: 1,
      droneCount: 1, // Level 1 = 0 active drones; Level 2 = 1 drone, etc.
    },
    roverPos: { x: 0, z: 14, yaw: Math.PI },
  };
}

export class SaveManager {
  public load(): SaveDataV1 {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw) as Partial<SaveDataV1>;
      if (!parsed || parsed.version !== 1) return createDefaultSave();

      const defaults = createDefaultSave();
      const cargo: CargoMap = { ...defaults.cargo };
      for (const key of Object.keys(ORE_CONFIGS) as Array<keyof CargoMap>) {
        const val = parsed.cargo?.[key];
        cargo[key] = typeof val === 'number' && Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
      }

      const upgrades: UpgradeLevels = { ...defaults.upgrades };
      for (const key of Object.keys(UPGRADE_CONFIGS) as UpgradeId[]) {
        const val = parsed.upgrades?.[key];
        const maxLvl = UPGRADE_CONFIGS[key].maxLevel;
        upgrades[key] =
          typeof val === 'number' && Number.isFinite(val)
            ? Math.min(maxLvl, Math.max(1, Math.floor(val)))
            : 1;
      }

      const posX = typeof parsed.roverPos?.x === 'number' && Number.isFinite(parsed.roverPos.x) ? parsed.roverPos.x : defaults.roverPos.x;
      const posZ = typeof parsed.roverPos?.z === 'number' && Number.isFinite(parsed.roverPos.z) ? parsed.roverPos.z : defaults.roverPos.z;
      const yaw = typeof parsed.roverPos?.yaw === 'number' && Number.isFinite(parsed.roverPos.yaw) ? parsed.roverPos.yaw : defaults.roverPos.yaw;

      return {
        version: 1,
        savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
        credits: typeof parsed.credits === 'number' && Number.isFinite(parsed.credits) ? Math.max(0, Math.floor(parsed.credits)) : defaults.credits,
        totalCreditsEarned:
          typeof parsed.totalCreditsEarned === 'number' && Number.isFinite(parsed.totalCreditsEarned)
            ? Math.max(0, Math.floor(parsed.totalCreditsEarned))
            : defaults.totalCreditsEarned,
        totalMinedNodes:
          typeof parsed.totalMinedNodes === 'number' && Number.isFinite(parsed.totalMinedNodes)
            ? Math.max(0, Math.floor(parsed.totalMinedNodes))
            : 0,
        totalOreRefined:
          typeof parsed.totalOreRefined === 'number' && Number.isFinite(parsed.totalOreRefined)
            ? Math.max(0, Math.floor(parsed.totalOreRefined))
            : 0,
        cargo,
        upgrades,
        roverPos: { x: posX, z: posZ, yaw },
      };
    } catch {
      return createDefaultSave();
    }
  }

  public save(data: SaveDataV1): number {
    const timestamp = Date.now();
    try {
      const payload: SaveDataV1 = {
        ...data,
        savedAt: timestamp,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
    return timestamp;
  }

  public clear(): SaveDataV1 {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    const fresh = createDefaultSave();
    this.save(fresh);
    return fresh;
  }
}
