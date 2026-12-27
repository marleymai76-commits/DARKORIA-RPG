/**
 * DARKORIA — validação de modelos 3D (pipeline profissional).
 *
 * Regra do dono: dark fantasy realista, proibido visual bloco/Roblox.
 * Nenhum modelo é aprovado se estiver incompleto, deformado ou falhar
 * no carregamento. Esta validação é honesta: mede o arquivo real
 * (GLB binário ou glTF JSON) e reprova o que não cumpre o padrão.
 */

export type ModelCategory3d = 'hero' | 'dragon' | 'npc' | 'monster' | 'boss';

export interface ModelStandard3d {
  category: ModelCategory3d;
  /** Animações obrigatórias (nome canônico -> apelidos aceitos). */
  requiredAnimations: Record<string, string[]>;
  /** Nós/ossos obrigatórios na hierarquia. */
  requiredNodes: string[];
  /** Orçamento Android (celular fraco incluso). */
  maxTriangles: number;
  maxFileBytes: number;
  maxMaterials: number;
  /** Exige skinning real (skins + JOINTS_0/WEIGHTS_0). */
  requiresSkinning: boolean;
  /** Exige texturas PBR embutidas (baseColor + normal + metallicRoughness). */
  requiresPbrTextures: boolean;
}

export const MODEL_STANDARDS_3D: Record<ModelCategory3d, ModelStandard3d> = {
  hero: {
    category: 'hero',
    requiredAnimations: {
      idle: ['idle'],
      walk: ['walk'],
      run: ['run'],
      attack: ['attack'],
      defend: ['defend', 'block', 'guard'],
      dodge: ['dodge', 'roll', 'evade'],
      hit: ['hit', 'hurt', 'damage'],
      death: ['death', 'die'],
    },
    requiredNodes: ['Hips', 'Spine2', 'Head', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'],
    maxTriangles: 45000,
    maxFileBytes: 4 * 1024 * 1024,
    maxMaterials: 24,
    requiresSkinning: true,
    requiresPbrTextures: true,
  },
  dragon: {
    category: 'dragon',
    requiredAnimations: {
      idle: ['idle', 'sanctuary'],
      walk: ['walk'],
      run: ['run', 'walk'],
      wings: ['wings', 'fly', 'glide'],
      takeoff: ['takeoff'],
      fly: ['fly'],
      land: ['land'],
      roar: ['roar'],
      breath: ['breath', 'attack'],
      mounted: ['mounted', 'fly'],
      mounted_fly: ['mounted_fly', 'fly'],
    },
    requiredNodes: ['Spine', 'Neck1', 'Head', 'Jaw', 'WingL1', 'WingR1', 'Tail1'],
    maxTriangles: 60000,
    maxFileBytes: 5 * 1024 * 1024,
    maxMaterials: 24,
    requiresSkinning: true,
    requiresPbrTextures: true,
  },
  npc: {
    category: 'npc',
    requiredAnimations: { idle: ['idle'], walk: ['walk'], interact: ['interact'] },
    requiredNodes: ['Hips', 'Head', 'LeftHand', 'RightHand'],
    maxTriangles: 30000,
    maxFileBytes: 3 * 1024 * 1024,
    maxMaterials: 24,
    requiresSkinning: true,
    requiresPbrTextures: true,
  },
  monster: {
    category: 'monster',
    requiredAnimations: {
      idle: ['idle'], walk: ['walk'], run: ['run'],
      attack: ['attack'], hit: ['hit'], death: ['death'],
    },
    requiredNodes: ['Root', 'Head'],
    maxTriangles: 30000,
    maxFileBytes: 3 * 1024 * 1024,
    maxMaterials: 16,
    requiresSkinning: true,
    requiresPbrTextures: true,
  },
  boss: {
    category: 'boss',
    requiredAnimations: {
      idle: ['idle'], walk: ['walk'], run: ['run'], attack: ['attack'],
      skill: ['skill'], hit: ['hit'], death: ['death'],
    },
    requiredNodes: ['Root', 'Spine', 'Head'],
    maxTriangles: 70000,
    maxFileBytes: 6 * 1024 * 1024,
    maxMaterials: 24,
    requiresSkinning: true,
    requiresPbrTextures: true,
  },
};

export interface ModelInspection3d {
  format: 'glb' | 'gltf' | 'unknown';
  fileBytes: number;
  triangles: number;
  meshCount: number;
  materialCount: number;
  imageCount: number;
  textureCount: number;
  nodeNames: string[];
  animationNames: string[];
  hasSkinning: boolean;
  jointCount: number;
  hasNormals: boolean;
  hasUvs: boolean;
  pbrMaterialCount: number;
  baseColorTextureCount: number;
  normalTextureCount: number;
  metallicRoughnessTextureCount: number;
  extensionsUsed: string[];
  externalResources: string[];
  parseError: string | null;
}

export interface ModelValidation3d {
  category: ModelCategory3d;
  approved: boolean;
  /** 0-100, só dos critérios medidos no arquivo. */
  score: number;
  failures: string[];
  warnings: string[];
  missingAnimations: string[];
  missingNodes: string[];
  inspection: ModelInspection3d;
}

interface GltfJson {
  meshes?: Array<{ primitives?: Array<{ indices?: number; attributes?: Record<string, number>; material?: number }> }>;
  accessors?: Array<{ count?: number }>;
  materials?: Array<Record<string, unknown>>;
  images?: Array<{ uri?: string }>;
  textures?: unknown[];
  nodes?: Array<{ name?: string }>;
  animations?: Array<{ name?: string }>;
  skins?: Array<{ joints?: number[] }>;
  buffers?: Array<{ uri?: string }>;
  extensionsUsed?: string[];
}

function emptyInspection(fileBytes: number, parseError: string | null): ModelInspection3d {
  return {
    format: 'unknown', fileBytes, triangles: 0, meshCount: 0, materialCount: 0,
    imageCount: 0, textureCount: 0, nodeNames: [], animationNames: [],
    hasSkinning: false, jointCount: 0, hasNormals: false, hasUvs: false,
    pbrMaterialCount: 0, baseColorTextureCount: 0, normalTextureCount: 0,
    metallicRoughnessTextureCount: 0, extensionsUsed: [], externalResources: [],
    parseError,
  };
}

/** Extrai o JSON de um GLB ou glTF sem carregar geometria na GPU. */
export function inspectModelBytes(bytes: Uint8Array): ModelInspection3d {
  const fileBytes = bytes.byteLength;
  if (fileBytes < 20) return emptyInspection(fileBytes, 'Arquivo pequeno demais para ser um modelo.');
  let json: GltfJson | null = null;
  let format: ModelInspection3d['format'] = 'unknown';
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  try {
    if (magic === 'glTF') {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const jsonLength = view.getUint32(12, true);
      const jsonType = String.fromCharCode(bytes[16], bytes[17], bytes[18], bytes[19]);
      if (jsonType !== 'JSON') return emptyInspection(fileBytes, 'GLB sem chunk JSON válido.');
      json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength))) as GltfJson;
      format = 'glb';
    } else {
      const text = new TextDecoder().decode(bytes.subarray(0, Math.min(fileBytes, 64 * 1024 * 1024)));
      if (!text.trimStart().startsWith('{')) {
        return emptyInspection(fileBytes, 'Não é GLB nem glTF (pode ser HTML de erro da hospedagem).');
      }
      json = JSON.parse(text) as GltfJson;
      format = 'gltf';
    }
  } catch (err) {
    return emptyInspection(fileBytes, `Falha ao ler o modelo: ${err instanceof Error ? err.message : 'erro desconhecido'}`);
  }
  if (!json) return emptyInspection(fileBytes, 'Modelo vazio.');

  let triangles = 0;
  let hasNormals = false;
  let hasUvs = false;
  let hasJoints = false;
  for (const mesh of json.meshes ?? []) {
    for (const prim of mesh.primitives ?? []) {
      const attrs = prim.attributes ?? {};
      if ('NORMAL' in attrs) hasNormals = true;
      if ('TEXCOORD_0' in attrs) hasUvs = true;
      if ('JOINTS_0' in attrs && 'WEIGHTS_0' in attrs) hasJoints = true;
      const count = prim.indices !== undefined
        ? json.accessors?.[prim.indices]?.count ?? 0
        : json.accessors?.[attrs.POSITION]?.count ?? 0;
      triangles += Math.floor(count / 3);
    }
  }
  let pbr = 0; let baseTex = 0; let normalTex = 0; let mrTex = 0;
  for (const mat of json.materials ?? []) {
    const pbrBlock = mat.pbrMetallicRoughness as Record<string, unknown> | undefined;
    if (pbrBlock) pbr += 1;
    if (pbrBlock && 'baseColorTexture' in pbrBlock) baseTex += 1;
    if (pbrBlock && 'metallicRoughnessTexture' in pbrBlock) mrTex += 1;
    if ('normalTexture' in mat) normalTex += 1;
  }
  const external: string[] = [];
  for (const img of json.images ?? []) if (img.uri && !img.uri.startsWith('data:')) external.push(img.uri);
  for (const buf of json.buffers ?? []) if (buf.uri && !buf.uri.startsWith('data:')) external.push(buf.uri);
  const jointCount = (json.skins ?? []).reduce((n, s) => n + (s.joints?.length ?? 0), 0);

  return {
    format,
    fileBytes,
    triangles,
    meshCount: json.meshes?.length ?? 0,
    materialCount: json.materials?.length ?? 0,
    imageCount: json.images?.length ?? 0,
    textureCount: json.textures?.length ?? 0,
    nodeNames: (json.nodes ?? []).map((n) => n.name ?? '').filter(Boolean),
    animationNames: (json.animations ?? []).map((a) => (a.name ?? '').toLowerCase()).filter(Boolean),
    hasSkinning: jointCount > 0 && hasJoints,
    jointCount,
    hasNormals,
    hasUvs,
    pbrMaterialCount: pbr,
    baseColorTextureCount: baseTex,
    normalTextureCount: normalTex,
    metallicRoughnessTextureCount: mrTex,
    extensionsUsed: json.extensionsUsed ?? [],
    externalResources: external,
    parseError: null,
  };
}

export function validateModelBytes(bytes: Uint8Array, category: ModelCategory3d): ModelValidation3d {
  const standard = MODEL_STANDARDS_3D[category];
  const inspection = inspectModelBytes(bytes);
  const failures: string[] = [];
  const warnings: string[] = [];
  if (inspection.parseError) failures.push(inspection.parseError);
  if (inspection.meshCount === 0) failures.push('Sem malhas (meshes).');
  if (!inspection.hasNormals) failures.push('Sem normais: iluminação realista impossível.');
  if (!inspection.hasUvs) failures.push('Sem UV (TEXCOORD_0): textura não assenta.');
  if (standard.requiresSkinning && !inspection.hasSkinning) {
    failures.push('Sem skinning real (skins + JOINTS_0/WEIGHTS_0): animação por nós rígidos, corpo de blocos articulados.');
  }
  if (standard.requiresPbrTextures) {
    if (inspection.baseColorTextureCount === 0) failures.push('Sem textura baseColor PBR.');
    if (inspection.normalTextureCount === 0) failures.push('Sem normal map.');
    if (inspection.metallicRoughnessTextureCount === 0) failures.push('Sem mapa metallicRoughness.');
  }
  if (inspection.externalResources.length > 0) {
    failures.push(`Recursos externos não embutidos: ${inspection.externalResources.join(', ')}`);
  }
  if (inspection.triangles > standard.maxTriangles) {
    failures.push(`Triângulos ${inspection.triangles} acima do orçamento Android (${standard.maxTriangles}).`);
  }
  if (inspection.fileBytes > standard.maxFileBytes) {
    failures.push(`Arquivo ${(inspection.fileBytes / 1048576).toFixed(1)} MB acima do orçamento (${(standard.maxFileBytes / 1048576).toFixed(0)} MB).`);
  }
  if (inspection.materialCount > standard.maxMaterials) {
    warnings.push(`Materiais ${inspection.materialCount} acima de ${standard.maxMaterials}: muitos draw calls no Android.`);
  }
  const missingAnimations = Object.entries(standard.requiredAnimations)
    .filter(([, aliases]) => !aliases.some((a) => inspection.animationNames.includes(a)))
    .map(([name]) => name);
  if (missingAnimations.length > 0) failures.push(`Animações faltando: ${missingAnimations.join(', ')}.`);
  const missingNodes = standard.requiredNodes.filter((n) => !inspection.nodeNames.includes(n));
  if (missingNodes.length > 0) failures.push(`Nós/ossos faltando: ${missingNodes.join(', ')}.`);

  const checks = 10;
  const passed = checks - Math.min(checks, failures.length);
  return {
    category,
    approved: failures.length === 0,
    score: Math.round((passed / checks) * 100),
    failures,
    warnings,
    missingAnimations,
    missingNodes,
    inspection,
  };
}

/** Catálogo dos modelos atuais do jogo, para inspeção no Studio. */
export const CURRENT_MODELS_3D: Array<{ key: string; label: string; category: ModelCategory3d; url: string }> = [
  ...(['kael', 'lunara', 'morvan', 'ryker', 'theron'] as const).map((id) => ({
    key: `hero:${id}`, label: `Herói ${id}`, category: 'hero' as const, url: `./models/heroes/${id}.glb`,
  })),
  ...(['ignar', 'glacius', 'noxar', 'sylvara', 'aetherion'] as const).flatMap((id) => [
    { key: `dragon:${id}`, label: `Dragão ${id}`, category: 'dragon' as const, url: `./models/dragons/${id}.glb` },
    { key: `dragon:${id}:adulto`, label: `Dragão ${id} adulto`, category: 'dragon' as const, url: `./models/dragons/${id}_adulto.glb` },
    { key: `dragon:${id}:ancestral`, label: `Dragão ${id} ancestral`, category: 'dragon' as const, url: `./models/dragons/${id}_ancestral.glb` },
  ]),
  ...(['aliado', 'forja', 'guia', 'mercador', 'missoes', 'zaap'] as const).map((id) => ({
    key: `npc:${id}`, label: `NPC ${id}`, category: 'npc' as const, url: `./models/npcs/${id}.glb`,
  })),
];
