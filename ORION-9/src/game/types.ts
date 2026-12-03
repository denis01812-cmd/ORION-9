export type OreType =
  | 'silicate'
  | 'cobalt'
  | 'obsidian'
  | 'titanite'
  | 'plasma_quartz'
  | 'quantum'
  | 'aetherium';

export type OreShapeStyle = 'prism' | 'cluster' | 'geode' | 'monolith';

export interface OreDefinition {
  id: OreType;
  name: string;
  tier: number;
  baseValue: number;
  unitMass: number;
  baseHardness: number; // Seconds to mine at laser power 1.0
  yieldPerNode: number;
  colorHex: number;
  emissiveHex: number;
  cssColor: string;
  minRadius: number;
  maxRadius: number;
  respawnSeconds: number;
  isRare?: boolean;
  shapeStyle: OreShapeStyle;
  zoneLabel: string;
}

export const ORE_CONFIGS: Record<OreType, OreDefinition> = {
  silicate: {
    id: 'silicate',
    name: 'Силикат',
    tier: 1,
    baseValue: 16,
    unitMass: 1,
    baseHardness: 2.0,
    yieldPerNode: 4,
    colorHex: 0x38bdf8,
    emissiveHex: 0x0ea5e9,
    cssColor: '#38BDF8',
    minRadius: 18,
    maxRadius: 52,
    respawnSeconds: 18,
    shapeStyle: 'prism',
    zoneLabel: 'Равнина у базы',
  },
  cobalt: {
    id: 'cobalt',
    name: 'Кобальт',
    tier: 2,
    baseValue: 38,
    unitMass: 1,
    baseHardness: 3.1,
    yieldPerNode: 5,
    colorHex: 0x60a5fa,
    emissiveHex: 0x2563eb,
    cssColor: '#60A5FA',
    minRadius: 42,
    maxRadius: 96,
    respawnSeconds: 24,
    shapeStyle: 'prism',
    zoneLabel: 'Внешние кратеры',
  },
  obsidian: {
    id: 'obsidian',
    name: 'Пиро-обсидиан',
    tier: 2,
    baseValue: 54,
    unitMass: 1,
    baseHardness: 3.6,
    yieldPerNode: 4,
    colorHex: 0xfb7185,
    emissiveHex: 0xe11d48,
    cssColor: '#FB7185',
    minRadius: 55,
    maxRadius: 120,
    respawnSeconds: 28,
    shapeStyle: 'geode',
    zoneLabel: 'Кратерные разломы',
  },
  titanite: {
    id: 'titanite',
    name: 'Титанит',
    tier: 3,
    baseValue: 88,
    unitMass: 2,
    baseHardness: 4.5,
    yieldPerNode: 4,
    colorHex: 0xfbbf24,
    emissiveHex: 0xd97706,
    cssColor: '#FBBF24',
    minRadius: 76,
    maxRadius: 145,
    respawnSeconds: 32,
    shapeStyle: 'cluster',
    zoneLabel: 'Горные хребты',
  },
  plasma_quartz: {
    id: 'plasma_quartz',
    name: 'Плазменный кварц',
    tier: 3,
    baseValue: 132,
    unitMass: 2,
    baseHardness: 5.1,
    yieldPerNode: 4,
    colorHex: 0x34d399,
    emissiveHex: 0x059669,
    cssColor: '#34D399',
    minRadius: 65,
    maxRadius: 155,
    respawnSeconds: 36,
    isRare: true,
    shapeStyle: 'cluster',
    zoneLabel: 'Пещерные гроты',
  },
  quantum: {
    id: 'quantum',
    name: 'Квантовый кристалл',
    tier: 4,
    baseValue: 215,
    unitMass: 2,
    baseHardness: 6.2,
    yieldPerNode: 4,
    colorHex: 0xc084fc,
    emissiveHex: 0x9333ea,
    cssColor: '#C084FC',
    minRadius: 108,
    maxRadius: 172,
    respawnSeconds: 42,
    shapeStyle: 'prism',
    zoneLabel: 'Дальние каньоны',
  },
  aetherium: {
    id: 'aetherium',
    name: 'Эфириум',
    tier: 4,
    baseValue: 340,
    unitMass: 2,
    baseHardness: 7.4,
    yieldPerNode: 3,
    colorHex: 0xfef08a,
    emissiveHex: 0xf59e0b,
    cssColor: '#FEF08A',
    minRadius: 95,
    maxRadius: 176,
    respawnSeconds: 56,
    isRare: true,
    shapeStyle: 'monolith',
    zoneLabel: 'Аномальные гроты и кратеры',
  },
};

export type UpgradeId =
  | 'laserTier'
  | 'miningSpeed'
  | 'cargoCapacity'
  | 'roverSpeed'
  | 'refineryYield'
  | 'magnetRadius'
  | 'droneCount';

export type UpgradeCategory = 'rover' | 'refinery' | 'drones';

export interface UpgradeDefinition {
  id: UpgradeId;
  name: string;
  description: string;
  category: UpgradeCategory;
  maxLevel: number;
  baseCost: number;
  costMultiplier: number;
  formatStat: (level: number) => string;
}

export const CARGO_CAPACITY_BY_LEVEL = [12, 18, 26, 36, 48, 64, 84, 110, 140];

export const UPGRADE_CONFIGS: Record<UpgradeId, UpgradeDefinition> = {
  laserTier: {
    id: 'laserTier',
    name: 'Класс бурового лазера',
    description: 'Открывает добычу более плотных минералов и повышает пробитие.',
    category: 'rover',
    maxLevel: 4,
    baseCost: 140,
    costMultiplier: 2.9,
    formatStat: (lvl) => `Тир ${lvl}`,
  },
  miningSpeed: {
    id: 'miningSpeed',
    name: 'Мощность излучателя',
    description: 'Ускоряет разрушение кристаллических жил и повышает стабильность луча.',
    category: 'rover',
    maxLevel: 8,
    baseCost: 75,
    costMultiplier: 1.65,
    formatStat: (lvl) => `${Math.round((1 + (lvl - 1) * 0.28) * 100)}%`,
  },
  cargoCapacity: {
    id: 'cargoCapacity',
    name: 'Грузовой бункер',
    description: 'Увеличивает вместимость трюма ровера для длительных экспедиций.',
    category: 'rover',
    maxLevel: CARGO_CAPACITY_BY_LEVEL.length,
    baseCost: 65,
    costMultiplier: 1.72,
    formatStat: (lvl) => `${CARGO_CAPACITY_BY_LEVEL[Math.min(lvl - 1, CARGO_CAPACITY_BY_LEVEL.length - 1)]} ед.`,
  },
  roverSpeed: {
    id: 'roverSpeed',
    name: 'Привод и ускорители',
    description: 'Повышает максимальную скорость, тягу на склонах и запас турбо-энергии.',
    category: 'rover',
    maxLevel: 7,
    baseCost: 85,
    costMultiplier: 1.7,
    formatStat: (lvl) => `${(14 + (lvl - 1) * 2.2).toFixed(1)} м/с`,
  },
  magnetRadius: {
    id: 'magnetRadius',
    name: 'Магнитный захват',
    description: 'Расширяет дальность лазера и радиус притяжения отколотой руды.',
    category: 'rover',
    maxLevel: 5,
    baseCost: 95,
    costMultiplier: 1.85,
    formatStat: (lvl) => `${(11 + (lvl - 1) * 2.5).toFixed(1)} м`,
  },
  refineryYield: {
    id: 'refineryYield',
    name: 'Плазменная печь базы',
    description: 'Увеличивает выход кредитов при переработке и ускоряет плавку.',
    category: 'refinery',
    maxLevel: 7,
    baseCost: 110,
    costMultiplier: 1.78,
    formatStat: (lvl) => `×${(1 + (lvl - 1) * 0.18).toFixed(2)}`,
  },
  droneCount: {
    id: 'droneCount',
    name: 'Автономный дрон-сборщик',
    description: 'Выпускает летающего 3D-дрона, который сам добывает руду и приносит доход.',
    category: 'drones',
    maxLevel: 5,
    baseCost: 220,
    costMultiplier: 2.15,
    formatStat: (lvl) => `${lvl - 1} / 5 шт.`,
  },
};

export type UpgradeLevels = Record<UpgradeId, number>;

export type CargoMap = Record<OreType, number>;

export interface RefineryJob {
  oreType: OreType;
  amount: number;
  valuePerUnit: number;
}

export interface SaveDataV1 {
  version: 1;
  savedAt: number;
  credits: number;
  totalCreditsEarned: number;
  totalMinedNodes: number;
  totalOreRefined: number;
  cargo: CargoMap;
  upgrades: UpgradeLevels;
  roverPos: { x: number; z: number; yaw: number };
}

export interface TargetNodeSnapshot {
  oreType: OreType;
  name: string;
  tier: number;
  progress: number; // 0..1
  distance: number;
  lockedByTier: boolean;
  isMining: boolean;
  isRare: boolean;
}

export interface FloatingNotice {
  id: number;
  text: string;
  tone: 'amber' | 'cyan' | 'purple' | 'error';
}

export type CameraPreset = 'standard' | 'wide' | 'close';

export interface HudSnapshot {
  credits: number;
  totalCreditsEarned: number;
  totalMinedNodes: number;
  totalOreRefined: number;
  cargo: CargoMap;
  cargoUsed: number;
  cargoCapacity: number;
  speed: number;
  maxSpeed: number;
  boostEnergy: number; // 0..1
  isBoosting: boolean;
  isDocked: boolean;
  refineryQueueCount: number;
  refineryProgress: number; // 0..1
  refineryTurboLeft: number; // Seconds remaining of interactive turbo smelting
  upgrades: UpgradeLevels;
  activeDroneCount: number;
  droneTechTier: number;
  droneWorkRange: number;
  droneMiningRate: number;
  targetNode: TargetNodeSnapshot | null;
  distanceToBase: number;
  baseBearingAngle: number; // Radians relative to rover forward
  currentZoneName: string;
  muted: boolean;
  musicEnabled: boolean;
  musicVolume: number;
  sfxVolume: number;
  cameraPreset: CameraPreset;
  lastSavedAt: number | null;
  notices: FloatingNotice[];
}
