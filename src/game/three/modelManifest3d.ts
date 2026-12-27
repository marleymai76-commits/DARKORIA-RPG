import { BossId, DragonEvolutionStage, DragonId, HeroId, MonsterTypeId } from '../../types/game';

export type ModelLodTier = 'lod0' | 'lod1' | 'lod2';

export type ManifestCategory = 'hero' | 'dragon' | 'monster' | 'boss' | 'npc' | 'equipment';

export interface ManifestAssetEntry {
  key: string;
  category: ManifestCategory;
  available: boolean;
  lod0: string;
  lod1?: string;
  lod2?: string;
  fallbackUrls?: string[];
  requiredBones: string[];
  sockets: string[];
  animations: string[];
}

const HUMANOID_REQUIRED_BONES = [
  'Hips',
  'Spine2',
  'Head',
  'LeftHand',
  'RightHand',
  'LeftFoot',
  'RightFoot',
];

const HUMANOID_ANIMATIONS = [
  'idle',
  'walk',
  'run',
  'attack',
  'skill',
  'defend',
  'hit',
  'victory',
  'death',
];

const DRAGON_REQUIRED_BONES = [
  'Spine',
  'Neck1',
  'Head',
  'Jaw',
  'WingL1',
  'WingR1',
  'Tail1',
  'FrontLegL',
  'FrontLegR',
  'HindLegL',
  'HindLegR',
];

const DRAGON_ANIMATIONS = [
  'idle',
  'walk',
  'fly',
  'glide',
  'takeoff',
  'land',
  'attack',
  'breath',
  'sanctuary',
];

const HERO_IDS: HeroId[] = ['kael', 'lunara', 'morvan', 'ryker', 'theron'];
const DRAGON_IDS: DragonId[] = ['ignar', 'glacius', 'noxar', 'sylvara', 'aetherion'];
const DRAGON_STAGES: DragonEvolutionStage[] = [
  'filhote',
  'jovem',
  'adulto',
  'ancestral',
  'lendario',
];
const MONSTER_IDS: MonsterTypeId[] = [
  'goblin',
  'skeleton',
  'shadow_wolf',
  'giant_spider',
  'orc',
  'demon',
  'gargoyle',
  'zombie',
  'elemental',
  'shadow_creature',
];
const BOSS_IDS: BossId[] = [
  'drakor',
  'malgrath',
  'vorax',
  'pyrox',
  'kryon',
  'umbrax',
  'thornax',
  'solaris',
  'goblin_king',
  'infernal_guardian',
  'giant_king',
  'soul_lord',
  'ancient_colossus',
  'fallen_angel',
  'azrak',
];
const NPC_ROLES = ['forja', 'mercador', 'missoes', 'zaap', 'guia', 'aliado'] as const;

function buildManifestRegistry(): Record<string, ManifestAssetEntry> {
  const registry: Record<string, ManifestAssetEntry> = {};

  for (const heroId of HERO_IDS) {
    const key = `hero:${heroId}`;
    registry[key] = {
      key,
      category: 'hero',
      available: false,
      lod0: `./models/heroes/${heroId}_lod0.glb`,
      lod1: `./models/heroes/${heroId}_lod1.glb`,
      lod2: `./models/heroes/${heroId}_lod2.glb`,
      fallbackUrls: [`./models/heroes/${heroId}.glb`, `./models/${heroId}.glb`],
      requiredBones: HUMANOID_REQUIRED_BONES,
      sockets: ['weapon_r', 'weapon_l', 'shield_l', 'helm', 'cape', 'mount_seat'],
      animations: HUMANOID_ANIMATIONS,
    };
  }

  for (const dragonId of DRAGON_IDS) {
    const baseKey = `dragon:${dragonId}`;
    registry[baseKey] = {
      key: baseKey,
      category: 'dragon',
      available: false,
      lod0: `./models/dragons/${dragonId}_lod0.glb`,
      lod1: `./models/dragons/${dragonId}_lod1.glb`,
      lod2: `./models/dragons/${dragonId}_lod2.glb`,
      fallbackUrls: [
        `./models/dragons/${dragonId}_adulto.glb`,
        `./models/dragons/${dragonId}.glb`,
      ],
      requiredBones: DRAGON_REQUIRED_BONES,
      sockets: ['dragonSaddleAnchor', 'breathEmitter'],
      animations: DRAGON_ANIMATIONS,
    };
    for (const stage of DRAGON_STAGES) {
      const stageKey = `dragon:${dragonId}:${stage}`;
      registry[stageKey] = {
        key: stageKey,
        category: 'dragon',
        available: false,
        lod0: `./models/dragons/${dragonId}_${stage}_lod0.glb`,
        lod1: `./models/dragons/${dragonId}_${stage}_lod1.glb`,
        lod2: `./models/dragons/${dragonId}_${stage}_lod2.glb`,
        fallbackUrls: [
          `./models/dragons/${dragonId}_${stage}.glb`,
          `./models/dragons/${dragonId}.glb`,
        ],
        requiredBones: DRAGON_REQUIRED_BONES,
        sockets: ['dragonSaddleAnchor', 'breathEmitter'],
        animations: DRAGON_ANIMATIONS,
      };
    }
  }

  for (const monsterId of MONSTER_IDS) {
    const key = `monster:${monsterId}`;
    registry[key] = {
      key,
      category: 'monster',
      available: false,
      lod0: `./models/monsters/${monsterId}_lod0.glb`,
      lod1: `./models/monsters/${monsterId}_lod1.glb`,
      lod2: `./models/monsters/${monsterId}_lod2.glb`,
      fallbackUrls: [`./models/monsters/${monsterId}.glb`],
      requiredBones: ['Root', 'Head'],
      sockets: ['weapon_r'],
      animations: ['idle', 'walk', 'run', 'attack', 'hit', 'death'],
    };
  }

  for (const bossId of BOSS_IDS) {
    const key = `boss:${bossId}`;
    registry[key] = {
      key,
      category: 'boss',
      available: false,
      lod0: `./models/bosses/${bossId}_lod0.glb`,
      lod1: `./models/bosses/${bossId}_lod1.glb`,
      lod2: `./models/bosses/${bossId}_lod2.glb`,
      fallbackUrls: [`./models/bosses/${bossId}.glb`],
      requiredBones: ['Root', 'Spine', 'Head'],
      sockets: ['weapon_r', 'auraOrigin'],
      animations: ['idle', 'walk', 'run', 'attack', 'skill', 'hit', 'death'],
    };
  }

  for (const role of NPC_ROLES) {
    const key = `npc:${role}`;
    registry[key] = {
      key,
      category: 'npc',
      available: false,
      lod0: `./models/npcs/${role}_lod0.glb`,
      lod1: `./models/npcs/${role}_lod1.glb`,
      lod2: `./models/npcs/${role}_lod2.glb`,
      fallbackUrls: [`./models/npcs/${role}.glb`],
      requiredBones: HUMANOID_REQUIRED_BONES,
      sockets: ['prop_r', 'quest_marker'],
      animations: ['idle', 'walk', 'interact'],
    };
  }

  return registry;
}

export const MODEL_MANIFEST_REGISTRY: Record<string, ManifestAssetEntry> =
  buildManifestRegistry();

let manifestSyncPromise: Promise<boolean> | null = null;
// Fora do navegador não há manifest para buscar: nasce sincronizado.
let manifestSynced = typeof window === 'undefined';

export function applyManifestJsonPayload(payload: unknown): void {
  if (!payload || typeof payload !== 'object') return;
  const rawAssets = (payload as { assets?: Record<string, unknown> }).assets;
  if (!rawAssets || typeof rawAssets !== 'object') return;

  for (const [key, rawEntry] of Object.entries(rawAssets)) {
    if (!rawEntry || typeof rawEntry !== 'object') continue;
    const item = rawEntry as Partial<ManifestAssetEntry>;
    const existing = MODEL_MANIFEST_REGISTRY[key];
    if (existing) {
      if (typeof item.available === 'boolean') existing.available = item.available;
      if (typeof item.lod0 === 'string' && item.lod0) existing.lod0 = item.lod0;
      if (typeof item.lod1 === 'string' && item.lod1) existing.lod1 = item.lod1;
      if (typeof item.lod2 === 'string' && item.lod2) existing.lod2 = item.lod2;
      if (Array.isArray(item.fallbackUrls)) {
        existing.fallbackUrls = item.fallbackUrls.filter(
          (u): u is string => typeof u === 'string' && u.length > 0
        );
      }
      if (Array.isArray(item.requiredBones)) existing.requiredBones = item.requiredBones;
      if (Array.isArray(item.sockets)) existing.sockets = item.sockets;
      if (Array.isArray(item.animations)) existing.animations = item.animations;
    } else if (typeof item.lod0 === 'string' && item.lod0) {
      MODEL_MANIFEST_REGISTRY[key] = {
        key,
        category: (item.category as ManifestCategory) ?? 'hero',
        available: Boolean(item.available),
        lod0: item.lod0,
        lod1: item.lod1,
        lod2: item.lod2,
        fallbackUrls: Array.isArray(item.fallbackUrls) ? item.fallbackUrls : [],
        requiredBones: Array.isArray(item.requiredBones) ? item.requiredBones : [],
        sockets: Array.isArray(item.sockets) ? item.sockets : [],
        animations: Array.isArray(item.animations) ? item.animations : ['idle'],
      };
    }
  }
}

export function ensureModelManifestSynced(): Promise<boolean> {
  if (manifestSynced) return Promise.resolve(true);
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    manifestSynced = true;
    return Promise.resolve(false);
  }
  if (!manifestSyncPromise) {
    manifestSyncPromise = fetch('./models/manifest.json', { cache: 'no-cache' })
      .then(async (res) => {
        if (!res.ok) return false;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('text/html')) return false;
        const json = (await res.json()) as unknown;
        applyManifestJsonPayload(json);
        return true;
      })
      .catch(() => false)
      .finally(() => {
        manifestSynced = true;
      });
  }
  return manifestSyncPromise;
}

export function isModelManifestSynced(): boolean {
  return manifestSynced;
}

export function resolveManifestEntry(key: string): ManifestAssetEntry | null {
  return MODEL_MANIFEST_REGISTRY[key] ?? null;
}

export function resolveDragonManifestKey(
  dragonId: string,
  evolutionStage: string
): string {
  const stageKey = `dragon:${dragonId}:${evolutionStage}`;
  if (MODEL_MANIFEST_REGISTRY[stageKey]?.available) {
    return stageKey;
  }
  const baseKey = `dragon:${dragonId}`;
  if (MODEL_MANIFEST_REGISTRY[baseKey]?.available) {
    return baseKey;
  }
  return stageKey;
}

export function resolveModelManifestUrls(
  key: string,
  lodTier: ModelLodTier = 'lod0',
  extraFallbacks: string[] = []
): string[] {
  const entry = MODEL_MANIFEST_REGISTRY[key];
  if (!entry) {
    return extraFallbacks.filter(Boolean);
  }
  const ordered: string[] = [];
  if (lodTier === 'lod2' && entry.lod2) ordered.push(entry.lod2);
  if ((lodTier === 'lod2' || lodTier === 'lod1') && entry.lod1) ordered.push(entry.lod1);
  ordered.push(entry.lod0);
  if (entry.lod1 && !ordered.includes(entry.lod1)) ordered.push(entry.lod1);
  if (entry.fallbackUrls) {
    for (const u of entry.fallbackUrls) {
      if (!ordered.includes(u)) ordered.push(u);
    }
  }
  for (const u of extraFallbacks) {
    if (u && !ordered.includes(u)) ordered.push(u);
  }
  return ordered;
}

export function isManifestAssetAvailable(key: string): boolean {
  return Boolean(MODEL_MANIFEST_REGISTRY[key]?.available);
}

export function getManifestSummary(): {
  totalSlots: number;
  availableGlbCount: number;
  missingExternalSculpts: number;
} {
  const entries = Object.values(MODEL_MANIFEST_REGISTRY);
  const availableGlbCount = entries.filter((e) => e.available).length;
  return {
    totalSlots: entries.length,
    availableGlbCount,
    missingExternalSculpts: entries.length - availableGlbCount,
  };
}
