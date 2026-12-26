import * as THREE from 'three';
import {
  getSeason2BlueprintById,
  SEASON2_CHUNK_GRID,
  SEASON2_TERRITORY_SIZE_PX,
} from '../../data/season2World';
import { WorldMapTile } from '../../types/game';
import { capitalMarketStallLayouts, merchantStallLayouts } from '../../data/marketLayout';
import { season2PropLayout } from '../../data/season2PropLayout';
import { ChunkStreamer3D, QualityTier3D } from './chunkStreamer3d';
import { buildMarketStalls3D, MarketStallPlacement } from './marketStall3d';
import {
  AnimatedWaterHandle,
  applyAnimatedWaterShader,
  BiomePalette3D,
  ProceduralTexturePack,
  toWorldX,
  toWorldZ,
  WORLD_SCALE,
} from './materials';

export interface Season2EnvironmentHandle {
  group: THREE.Group;
  streamer: ChunkStreamer3D;
  update: (
    elapsedSec: number,
    focusWorldX: number,
    focusWorldZ: number,
    quality: QualityTier3D,
    adaptiveTier: number,
    cameraWorldX?: number,
    cameraWorldY?: number,
    cameraWorldZ?: number
  ) => void;
  dispose: () => void;
}


export interface Season2OccluderProbe {
  wx: number;
  wz: number;
  centerY: number;
  /** Topo do prop: pedra alta tampa a vista pelo topo, não pelo centro. */
  topY?: number;
  radius: number;
}

/**
 * O prop só fica transparente quando está DE FATO entre a câmera e o
 * jogador, tampando a vista: o segmento câmera -> cabeça do jogador
 * precisa passar perto do centro do prop. Jogador ao lado da pedra
 * (segmento passando longe do centro) nunca faz a pedra sumir — era o
 * defeito relatado no Abismo do Magma ("chego perto, uma pedra ficou
 * invisível"), causado pelo teste antigo de corredor largo ao sul.
 */
export function isSeason2PropOccludingCamera(
  camera: { x: number; y: number; z: number },
  player: { x: number; z: number },
  prop: Season2OccluderProbe
): boolean {
  // Câmera fica ao sul (z maior) e acima; prop atrás do jogador não tampa.
  if (prop.wz - player.z <= 0.25) return false;
  const headY = 1.05;
  // Distância mínima entre o segmento câmera->jogador e o eixo vertical
  // do prop (chão até o topo): pedra alta tampa pelo topo mesmo com o
  // centro longe do raio de vista.
  const d1x = player.x - camera.x;
  const d1y = headY - camera.y;
  const d1z = player.z - camera.z;
  const topY = Math.max(prop.centerY, prop.topY ?? prop.centerY * 2);
  const d2y = topY;
  const rx = camera.x - prop.wx;
  const ry = camera.y;
  const rz = camera.z - prop.wz;
  const a = d1x * d1x + d1y * d1y + d1z * d1z;
  const e = d2y * d2y;
  const f = d2y * ry;
  const c = d1x * rx + d1y * ry + d1z * rz;
  const b = d1y * d2y;
  const denom = a * e - b * b;
  let t = denom > 0.0001 ? (b * f - c * e) / denom : 0;
  t = Math.max(0, Math.min(1, t));
  let u = e > 0.0001 ? (b * t + f) / e : 0;
  u = Math.max(0, Math.min(1, u));
  t = a > 0.0001 ? Math.max(0, Math.min(1, (b * u - c) / a)) : 0;
  // Perto da câmera ou colado no jogador não é "entre" os dois.
  if (t <= 0.04 || t >= 0.94) return false;
  const dx = camera.x + d1x * t - prop.wx;
  const dy = camera.y + d1y * t - d2y * u;
  const dz = camera.z + d1z * t - prop.wz;
  // Raio efetivo menor que o da base: só o miolo do prop tampando a
  // vista aciona a transparência; a borda ao lado do jogador, não.
  const effectiveRadius = Math.max(0.8, prop.radius * 0.72);
  return dx * dx + dy * dy + dz * dz < effectiveRadius * effectiveRadius;
}

function makeDeterministicRng(seedInput: number): () => number {
  let s = seedInput >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Realistic Dark Fantasy architectural & natural landmark builder for
 * Season 2 Central Prototype Territories (06, 07, 10, 11), streamed via 4x4 chunks.
 */
export function buildSeason2Environment3D(
  tile: WorldMapTile,
  worldSizePx: number,
  textures: ProceduralTexturePack,
  palette: BiomePalette3D,
  castShadows: boolean,
  quality: QualityTier3D
): Season2EnvironmentHandle {
  const group = new THREE.Group();
  group.name = `season2_env_${tile.id}`;
  const effectiveWs = worldSizePx || SEASON2_TERRITORY_SIZE_PX;
  const streamer = new ChunkStreamer3D(effectiveWs, SEASON2_CHUNK_GRID);
  group.add(streamer.root);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const animatedWaters: AnimatedWaterHandle[] = [];
  // Props grandes que podem tampar a câmera (rocha preta na frente do
  // jogador deixava a tela preta por segundos na luta com a Titã):
  // quando ficam entre a câmera e o jogador, ficam transparentes.
  const occluders: Array<{
    wx: number;
    wz: number;
    centerY: number;
    topY: number;
    radius: number;
    mats: THREE.MeshStandardMaterial[];
    opacity: number;
  }> = [];
  const registerOccluder = (obj: THREE.Object3D, engX: number, engY: number, radiusM: number) => {
    const mats: THREE.MeshStandardMaterial[] = [];
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const cloned = (child.material as THREE.MeshStandardMaterial).clone();
        cloned.transparent = true;
        trackMat(cloned);
        child.material = cloned;
        mats.push(cloned);
      }
    });
    // Centro vertical real do prop (antes do posicionamento no chunk),
    // para o teste câmera->jogador medir a pedra onde ela está.
    let centerY = Math.max(1, radiusM * 0.8);
    let topY = centerY * 2;
    try {
      const box = new THREE.Box3().setFromObject(obj);
      if (Number.isFinite(box.min.y) && Number.isFinite(box.max.y) && box.max.y > box.min.y) {
        centerY = (box.min.y + box.max.y) / 2;
        topY = box.max.y;
      }
    } catch {
      // mantém a estimativa
    }
    occluders.push({
      wx: toWorldX(engX, effectiveWs),
      wz: toWorldZ(engY, effectiveWs),
      centerY,
      topY,
      radius: radiusM,
      mats,
      opacity: 1,
    });
  };
  const glowingRings: Array<{ mesh: THREE.Object3D; baseY: number; phase: number }> = [];
  const rand = makeDeterministicRng((tile.territoryNumber ?? 6) * 7919 + 4242);

  // Shared sculpted PBR materials (zero flat cartoonish plastic materials)
  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x554f68,
      map: textures.stoneColor,
      bumpMap: textures.stoneBump,
      bumpScale: 0.22,
      roughness: 0.82,
      metalness: 0.14,
    })
  );
  const marbleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8c9aa,
      map: textures.stoneColor,
      bumpMap: textures.stoneBump,
      bumpScale: 0.14,
      roughness: 0.56,
      metalness: 0.22,
    })
  );
  const darkIronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x222633,
      roughness: 0.45,
      metalness: 0.72,
    })
  );
  const slateRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.65,
      metalness: 0.28,
    })
  );
  const goldTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.34,
      metalness: 0.78,
    })
  );
  const timberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x452c1b,
      roughness: 0.88,
      metalness: 0.06,
    })
  );
  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2c2219,
      roughness: 0.92,
      metalness: 0.04,
    })
  );
  const foliageMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1f6b47,
      roughness: 0.84,
      metalness: 0.06,
    })
  );

  // Shared Geometries for Medieval Towers, Columns, Trees, Stalls & Landing Pads
  const spireConeGeo = trackGeo(new THREE.ConeGeometry(2.35, 3.8, 12));
  const turretBodyGeo = trackGeo(new THREE.CylinderGeometry(1.75, 2.15, 7.2, 12));
  const keepWallGeo = trackGeo(new THREE.BoxGeometry(11.5, 5.4, 9.5));
  const columnGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.56, 5.2, 10));
  const brazierBowlGeo = trackGeo(new THREE.CylinderGeometry(0.45, 0.22, 0.55, 8));
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.45, 0.92, 6.2, 9));
  const canopyGeo = trackGeo(new THREE.DodecahedronGeometry(2.55, 1));

  const placeInChunk = (
    obj: THREE.Object3D,
    engX: number,
    engY: number,
    detailTier: 'lod0_detail' | 'lod1_structure' = 'lod1_structure'
  ) => {
    const wx = toWorldX(engX, effectiveWs);
    const wz = toWorldZ(engY, effectiveWs);
    obj.position.x = wx;
    obj.position.z = wz;
    streamer.addObject(obj, wx, wz, detailTier);
  };

  // Helper: Medieval Sculpted Tower
  const buildMedievalTower = (scale = 1, baseY = 0, roofColorMat = slateRoofMat): THREE.Group => {
    const tower = new THREE.Group();
    const plinth = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(2.35 * scale, 2.75 * scale, 1.1 * scale, 12)),
      stoneMat
    );
    plinth.position.y = baseY + 0.55 * scale;
    plinth.receiveShadow = true;
    tower.add(plinth);

    const shaft = new THREE.Mesh(turretBodyGeo, stoneMat);
    shaft.scale.setScalar(scale);
    shaft.position.y = baseY + 4.2 * scale;
    shaft.castShadow = castShadows;
    shaft.receiveShadow = true;
    tower.add(shaft);

    const cornice = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.95 * scale, 0.2 * scale, 8, 16)),
      goldTrimMat
    );
    cornice.rotation.x = Math.PI / 2;
    cornice.position.y = baseY + 7.6 * scale;
    tower.add(cornice);

    const roof = new THREE.Mesh(spireConeGeo, roofColorMat);
    roof.scale.setScalar(scale);
    roof.position.y = baseY + 9.5 * scale;
    roof.castShadow = castShadows;
    tower.add(roof);
    return tower;
  };

  // Helper: Dragon Landing Pad (Pista de Pouso Dracônico)
  const buildLandingPad = (
    engX: number,
    engY: number,
    radiusM: number,
    elevationM: number,
    accentHex: string
  ) => {
    const padGroup = new THREE.Group();
    const col = new THREE.Color(accentHex);
    const padRingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 1.45,
        roughness: 0.22,
        metalness: 0.35,
        transparent: true,
        opacity: 0.88,
      })
    );

    const dais = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radiusM, radiusM + 0.65, 0.38, 18)),
      stoneMat
    );
    dais.position.y = elevationM + 0.19;
    dais.receiveShadow = true;
    padGroup.add(dais);

    const runeRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(radiusM * 0.68, radiusM * 0.86, 32)),
      padRingMat
    );
    runeRing.rotation.x = -Math.PI / 2;
    runeRing.position.y = elevationM + 0.4;
    padGroup.add(runeRing);
    glowingRings.push({ mesh: runeRing, baseY: elevationM + 0.4, phase: engX * 0.01 });

    // 4 low corner beacon bollards (sculpted bronze/crystal, unobstructed sky clearance)
    for (let k = 0; k < 4; k++) {
      const a = (Math.PI * 2 * k) / 4 + Math.PI * 0.25;
      const b = new THREE.Mesh(brazierBowlGeo, darkIronMat);
      b.position.set(Math.cos(a) * (radiusM * 0.92), elevationM + 0.55, Math.sin(a) * (radiusM * 0.92));
      padGroup.add(b);
      const crystal = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.28, 0)), padRingMat);
      crystal.position.set(b.position.x, elevationM + 1.1, b.position.z);
      padGroup.add(crystal);
    }

    placeInChunk(padGroup, engX, engY, 'lod1_structure');
  };

  // Helper: Arterial Cobblestone Road segments across the chunk grid
  // Calçamento de pedra dos caminhos cardeais: lajes pequenas em grade
  // alinhada, tom de pedra variado por laje, juntas finas — sem a faixa
  // roxa/lilás plana de lajes gigantes que o dono fotografou na Capital.
  // Instanciado em segmentos (poucos draw calls, some por chunk).
  const buildCrossRoads = (_roadMat: THREE.Material) => {
    void _roadMat;
    const mid = effectiveWs * 0.5;
    const roadLengthM = effectiveWs * WORLD_SCALE;
    const slabGeo = trackGeo(new THREE.BoxGeometry(1.62, 0.09, 2.24));
    const slabMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.stoneColor,
        bumpMap: textures.stoneBump,
        bumpScale: 0.12,
        roughness: 0.85,
        metalness: 0.08,
      })
    );
    const stoneTones = [0x8a8378, 0x7d766c, 0x948b7d, 0x716b62, 0x857c6e];
    const segments = 4;
    const stepAlong = 2.32;
    const stepsPerSegment = Math.max(4, Math.floor(roadLengthM / segments / stepAlong));
    const dummy = new THREE.Object3D();
    const tone = new THREE.Color();
    for (let axis = 0; axis < 2; axis++) {
      for (let seg = 0; seg < segments; seg++) {
        const count = stepsPerSegment * 3;
        const mesh = new THREE.InstancedMesh(slabGeo, slabMat, count);
        mesh.name = 'season2_road_paving';
        mesh.receiveShadow = true;
        let idx = 0;
        for (let s = 0; s < stepsPerSegment; s++) {
          for (let row = -1; row <= 1; row++) {
            const along =
              -roadLengthM / 2 +
              seg * (roadLengthM / segments) +
              (s + 0.5) * stepAlong +
              (row === 0 ? 0 : stepAlong * 0.5);
            const across = row * 1.7;
            dummy.position.set(axis === 0 ? across : along, 0.045, axis === 0 ? along : across);
            dummy.rotation.set(0, axis === 0 ? 0 : Math.PI / 2, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            mesh.setMatrixAt(idx, dummy.matrix);
            tone.setHex(stoneTones[Math.floor(rand() * stoneTones.length)]);
            mesh.setColorAt(idx, tone);
            idx++;
          }
        }
        mesh.count = idx;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        const segCenterPx = ((seg + 0.5) / segments) * effectiveWs;
        placeInChunk(
          mesh,
          axis === 0 ? mid : segCenterPx,
          axis === 0 ? segCenterPx : mid,
          'lod1_structure'
        );
        // Matrizes são locais ao segmento: recentra no meio do segmento.
        mesh.position.x = axis === 0 ? 0 : toWorldX(segCenterPx, effectiveWs);
        mesh.position.z = axis === 0 ? toWorldZ(segCenterPx, effectiveWs) : 0;
        for (let s = 0; s < stepsPerSegment; s++) {
          for (let row = -1; row <= 1; row++) {
            const i = s * 3 + (row + 1);
            const alongLocal =
              (s + 0.5) * stepAlong +
              (row === 0 ? 0 : stepAlong * 0.5) -
              (stepsPerSegment * stepAlong) / 2;
            const across = row * 1.7;
            dummy.position.set(axis === 0 ? across : alongLocal, 0.045, axis === 0 ? alongLocal : across);
            dummy.rotation.set(0, axis === 0 ? 0 : Math.PI / 2, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
          }
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  };

  // Build Landing Pads declared on the blueprint
  for (const lz of tile.landingZones ?? []) {
    buildLandingPad(
      lz.xPct * effectiveWs,
      lz.yPct * effectiveWs,
      Math.max(3.6, (lz.radiusPct * effectiveWs) * WORLD_SCALE * 0.85),
      lz.elevationMeters ?? 0,
      tile.accentColor
    );
  }

  // Build Secret POI Runes & Shrines
  const bp = getSeason2BlueprintById(tile.id);
  for (const sec of bp?.secrets ?? []) {
    const secGroup = new THREE.Group();
    const secColor = new THREE.Color(sec.accentColor);
    const secMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: secColor,
        emissive: secColor,
        emissiveIntensity: 1.7,
        roughness: 0.2,
        metalness: 0.4,
      })
    );
    const baseHeight = sec.requiresFlight ? 2.15 : 0;
    const pedestal = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.4, 0.75, 2.4)),
      stoneMat
    );
    pedestal.position.y = baseHeight + 0.38;
    secGroup.add(pedestal);
    const arch = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.45, 0.09, 6, 22, Math.PI)),
      goldTrimMat
    );
    arch.position.y = baseHeight + 1.85;
    secGroup.add(arch);
    const crystal = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.38, 0)), secMat);
    crystal.position.y = baseHeight + 2.05;
    secGroup.add(crystal);
    glowingRings.push({ mesh: crystal, baseY: baseHeight + 2.05, phase: sec.xPct * 10 });
    placeInChunk(secGroup, sec.xPct * effectiveWs, sec.yPct * effectiveWs, 'lod0_detail');
  }

  // TERRITORY-SPECIFIC ARCHITECTURAL & BIOME LANDMARKS
  if (tile.id === 's2_06') {
    // TERRITÓRIO 06 — CAPITAL ANCESTRAL (Castelo Monumental, Grande Praça, Mercado Central, Hospedaria)
    buildCrossRoads(stoneMat);

    // Grand Central Royal Plaza & Fountain Seal
    const plaza = new THREE.Group();
    const outerPlaza = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(13.5, 14.2, 0.16, 28)),
      marbleMat
    );
    outerPlaza.position.y = 0.08;
    outerPlaza.receiveShadow = true;
    plaza.add(outerPlaza);
    const brassRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(11.4, 0.18, 8, 36)),
      goldTrimMat
    );
    brassRing.rotation.x = Math.PI / 2;
    brassRing.position.y = 0.19;
    plaza.add(brassRing);
    placeInChunk(plaza, effectiveWs * 0.5, effectiveWs * 0.5, 'lod1_structure');

    // Monumental Castle Citadel (NW Sector 0.28, 0.22)
    const castle = new THREE.Group();
    const castleTerrace = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(14.5, 16.5, 1.15, 12)),
      stoneMat
    );
    castleTerrace.position.y = 0.575;
    castleTerrace.receiveShadow = true;
    castle.add(castleTerrace);

    const keepMain = new THREE.Mesh(keepWallGeo, stoneMat);
    keepMain.position.y = 3.85;
    keepMain.castShadow = castShadows;
    keepMain.receiveShadow = true;
    castle.add(keepMain);

    const spireKeep = buildMedievalTower(1.35, 1.15, goldTrimMat);
    spireKeep.position.set(0, 2.2, 0);
    castle.add(spireKeep);

    for (const [tx, tz] of [
      [-6.8, -5.8],
      [6.8, -5.8],
      [-6.8, 5.8],
      [6.8, 5.8],
    ]) {
      const cornerTower = buildMedievalTower(0.86, 1.15, slateRoofMat);
      cornerTower.position.set(tx, 0, tz);
      castle.add(cornerTower);
    }
    placeInChunk(castle, effectiveWs * 0.28, effectiveWs * 0.22, 'lod1_structure');

    // Mercado Central (NE-Central): duas fileiras de barracas de verdade
    // frente a frente ao redor da Mercadora Seraphina (0.66, 0.38),
    // com bandeirinhas atravessando o corredor.
    const marketCenterX = effectiveWs * 0.66;
    const marketCenterY = effectiveWs * 0.38;
    const capitalPlacements: MarketStallPlacement[] = capitalMarketStallLayouts().map(
      (layout) => ({
        x: toWorldX(marketCenterX + layout.dxPx, effectiveWs),
        z: toWorldZ(marketCenterY + layout.dyPx, effectiveWs),
        rotationY: layout.rotationY,
        variant: layout.variant,
      })
    );
    const capitalMarket = buildMarketStalls3D(capitalPlacements, {
      eco: quality === 'mobile_eco',
      castShadows,
      regGeo: trackGeo,
      regMat: trackMat,
      bunting: [-125, 125].map((dyPx) => ({
        x1: toWorldX(marketCenterX - 195, effectiveWs),
        z1: toWorldZ(marketCenterY + dyPx, effectiveWs),
        x2: toWorldX(marketCenterX + 195, effectiveWs),
        z2: toWorldZ(marketCenterY + dyPx, effectiveWs),
        heightY: 3.7,
      })),
    });
    // Grupo já em coordenadas do mundo: entra no chunk do centro do mercado.
    streamer.addObject(
      capitalMarket,
      toWorldX(marketCenterX, effectiveWs),
      toWorldZ(marketCenterY, effectiveWs),
      'lod0_detail'
    );

    // Royal Inn & Social Quarter Hall (SE-Central)
    const inn = new THREE.Group();
    const innBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.8, 3.6, 5.2)), stoneMat);
    innBase.position.y = 1.8;
    innBase.castShadow = castShadows;
    inn.add(innBase);
    const innRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(4.6, 2.6, 4)), slateRoofMat);
    innRoof.rotation.y = Math.PI * 0.25;
    innRoof.position.y = 4.9;
    inn.add(innRoof);
    placeInChunk(inn, effectiveWs * 0.68, effectiveWs * 0.67, 'lod1_structure');
  } else if (tile.id === 's2_07') {
    // TERRITÓRIO 07 — FORTALEZAS DO REINO (Rio Navegável com Shader, 2 Pontes, Bastilhas Leste/Oeste)
    buildCrossRoads(stoneMat);

    // Animated North-South River spanning full 165m territory at x ~ 0.52 * ws
    const riverMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x0f3b57,
        roughness: 0.14,
        metalness: 0.22,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
      })
    );
    animatedWaters.push(applyAnimatedWaterShader(riverMat, palette, false));

    const riverSlices = 8;
    for (let s = 0; s < riverSlices; s++) {
      const segY = ((s + 0.5) / riverSlices) * effectiveWs;
      const slice = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(11.5, (effectiveWs * WORLD_SCALE) / riverSlices + 1.2)),
        riverMat
      );
      slice.rotation.x = -Math.PI / 2;
      slice.position.y = -0.18;
      placeInChunk(slice, effectiveWs * 0.52, segY, 'lod1_structure');
    }

    // Two Fortified Stone Bridges (y = 0.24 & y = 0.50)
    for (const by of [0.24, 0.5]) {
      const bridge = new THREE.Group();
      const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.5, 0.72, 6.2)), stoneMat);
      deck.position.y = 0.28;
      deck.receiveShadow = true;
      bridge.add(deck);
      for (const side of [-2.85, 2.85]) {
        const parapet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.5, 0.95, 0.55)), stoneMat);
        parapet.position.set(0, 0.92, side);
        bridge.add(parapet);
      }
      placeInChunk(bridge, effectiveWs * 0.52, effectiveWs * by, 'lod1_structure');
    }

    // Western & Eastern Bastion Towers & Siege Walls
    for (const [bx, by, elev] of [
      [0.2, 0.26, 0],
      [0.22, 0.72, 0],
      [0.82, 0.24, 1.2],
      [0.8, 0.74, 1.1],
    ]) {
      const bastion = buildMedievalTower(1.05, elev, darkIronMat);
      placeInChunk(bastion, effectiveWs * bx, effectiveWs * by, 'lod1_structure');
    }
  } else if (tile.id === 's2_10') {
    // TERRITÓRIO 10 — FLORESTA ANCESTRAL (Árvores Colossais, Ruínas com Musgo, Masmorra)
    const treeLayout = season2PropLayout(tile.id);
    for (let i = 0; i < treeLayout.length; i++) {
      const prop = treeLayout[i];
      const engX = prop.xPct * effectiveWs;
      const engY = prop.yPct * effectiveWs;

      const tree = new THREE.Group();
      const s = prop.scale;
      const trunk = new THREE.Mesh(trunkGeo, barkMat);
      trunk.scale.set(s, s * 1.15, s);
      trunk.position.y = 3.1 * s;
      trunk.castShadow = castShadows;
      tree.add(trunk);

      const crownA = new THREE.Mesh(canopyGeo, foliageMat);
      crownA.scale.set(1.25 * s, 0.85 * s, 1.25 * s);
      crownA.position.y = 6.8 * s;
      tree.add(crownA);

      const crownB = new THREE.Mesh(canopyGeo, foliageMat);
      crownB.scale.set(0.95 * s, 0.72 * s, 0.95 * s);
      crownB.position.set(0.6 * s, 8.2 * s, -0.4 * s);
      tree.add(crownB);

      registerOccluder(tree, engX, engY, prop.radiusM + 1.6);
      placeInChunk(tree, engX, engY, i % 3 === 0 ? 'lod1_structure' : 'lod0_detail');
    }

    // Overgrown Ancient Stone Ruin Arches
    for (const [rx, ry, rot] of [
      [0.36, 0.44, 0.4],
      [0.64, 0.56, -0.7],
      [0.24, 0.3, 0.1],
    ]) {
      const ruin = new THREE.Group();
      ruin.rotation.y = rot;
      for (const side of [-2.4, 2.4]) {
        const col = new THREE.Mesh(columnGeo, marbleMat);
        col.position.set(side, 2.6, 0);
        col.castShadow = castShadows;
        ruin.add(col);
      }
      const lintel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.1, 0.85, 1.15)), marbleMat);
      lintel.position.y = 5.3;
      ruin.add(lintel);
      placeInChunk(ruin, effectiveWs * rx, effectiveWs * ry, 'lod1_structure');
    }
  } else if (tile.id === 's2_11') {
    // TERRITÓRIO 11 — CORAÇÃO DO PODER (3 Terraços Escalonados Monumentais, Colunas Solares, Selo Celestial)
    buildCrossRoads(marbleMat);

    // 3 Concentric Monumental Marble & Bronze Terraces
    const terraceSpecs = [
      { radius: 28, height: 0.85, mat: stoneMat },
      { radius: 17, height: 0.95, mat: marbleMat },
      { radius: 8.8, height: 0.9, mat: goldTrimMat },
    ];
    let accumY = 0;
    for (let i = 0; i < terraceSpecs.length; i++) {
      const spec = terraceSpecs[i];
      const cyl = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(spec.radius, spec.radius + 1.2, spec.height, 24)),
        spec.mat
      );
      cyl.position.y = accumY + spec.height * 0.5;
      cyl.receiveShadow = true;
      placeInChunk(cyl, effectiveWs * 0.5, effectiveWs * 0.5, 'lod1_structure');
      accumY += spec.height;
    }

    // Fluted Ancient Colonade encircling Central Sanctuary
    const colCount = quality === 'mobile_eco' ? 8 : 12;
    for (let i = 0; i < colCount; i++) {
      const a = (Math.PI * 2 * i) / colCount;
      const cx = effectiveWs * 0.5 + Math.cos(a) * 620;
      const cy = effectiveWs * 0.5 + Math.sin(a) * 620;
      const pillar = new THREE.Group();
      const shaft = new THREE.Mesh(columnGeo, marbleMat);
      shaft.position.y = 2.6 + 1.8;
      shaft.castShadow = castShadows;
      pillar.add(shaft);
      const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.3, 0.45, 1.3)), goldTrimMat);
      cap.position.y = 5.3 + 1.8;
      pillar.add(cap);
      placeInChunk(pillar, cx, cy, 'lod0_detail');
    }
  } else if (tile.id === 's2_01') {
    // TERRITÓRIO 01 — CRISTAS DE KRYONIS (Geleira Milenar, Rio Congelado, Pontes de Gelo)
    const iceMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x7dd3fc,
        emissive: 0x0369a1,
        emissiveIntensity: 0.25,
        roughness: 0.16,
        metalness: 0.18,
        clearcoat: 0.9,
      })
    );
    const glacialWaterMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x0c4a6e,
        roughness: 0.12,
        metalness: 0.28,
        clearcoat: 0.9,
      })
    );
    animatedWaters.push(applyAnimatedWaterShader(glacialWaterMat, palette, false));
    for (let s = 0; s < 8; s++) {
      const segY = ((s + 0.5) / 8) * effectiveWs;
      const slice = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(10.5, (effectiveWs * WORLD_SCALE) / 8 + 1.2)),
        glacialWaterMat
      );
      slice.rotation.x = -Math.PI / 2;
      slice.position.y = -0.18;
      placeInChunk(slice, effectiveWs * 0.52, segY, 'lod1_structure');
    }
    for (const by of [0.35, 0.65]) {
      const iceBridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(13.5, 0.65, 5.4)), iceMat);
      iceBridge.position.y = 0.28;
      iceBridge.receiveShadow = true;
      placeInChunk(iceBridge, effectiveWs * 0.52, effectiveWs * by, 'lod1_structure');
    }
    const spireLayout = season2PropLayout(tile.id);
    for (let i = 0; i < spireLayout.length; i++) {
      const prop = spireLayout[i];
      const engX = prop.xPct * effectiveWs;
      const engY = prop.yPct * effectiveWs;
      const h = 4.5 + prop.scale * 3.2;
      const shard = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.5 * prop.scale, h, 6)), iceMat);
      shard.position.y = h * 0.45;
      shard.rotation.z = (rand() - 0.5) * 0.24;
      shard.castShadow = castShadows;
      registerOccluder(shard, engX, engY, prop.radiusM + 0.8);
      placeInChunk(shard, engX, engY, i % 2 === 0 ? 'lod1_structure' : 'lod0_detail');
    }
  } else if (tile.id === 's2_02') {
    // TERRITÓRIO 02 — ABISMO DO MAGMA VIVO (Caldeira Vulcânica, Rio de Lava, Forja)
    buildCrossRoads(darkIronMat);
    const lavaMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xea580c,
        emissive: 0xc2410c,
        emissiveIntensity: 0.72,
        roughness: 0.26,
        metalness: 0.12,
      })
    );
    animatedWaters.push(applyAnimatedWaterShader(lavaMat, palette, true));
    for (let s = 0; s < 10; s++) {
      const t = (s + 0.5) / 10;
      const lx = (0.15 + t * 0.7) * effectiveWs;
      const ly = (0.85 - t * 0.7) * effectiveWs;
      const lavaSeg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.8, 5.2, 0.12, 12)), lavaMat);
      lavaSeg.position.y = -0.08;
      placeInChunk(lavaSeg, lx, ly, 'lod1_structure');
    }
    const rockLayout = season2PropLayout(tile.id);
    for (let i = 0; i < rockLayout.length; i++) {
      const prop = rockLayout[i];
      const engX = prop.xPct * effectiveWs;
      const engY = prop.yPct * effectiveWs;
      const s = prop.scale;
      const rock = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(1.9 * s, 0)), darkIronMat);
      rock.position.y = 1.3 * s;
      rock.scale.y = 1.65;
      rock.castShadow = castShadows;
      registerOccluder(rock, engX, engY, prop.radiusM + 0.8);
      placeInChunk(rock, engX, engY, i % 3 === 0 ? 'lod1_structure' : 'lod0_detail');
    }
  } else if (tile.id === 's2_03') {
    // TERRITÓRIO 03 — CORDILHEIRA TITÂNICA (Platôs Suspensos e Picos Colossais)
    for (const [px, py, radiusM, elevM] of [
      [0.28, 0.72, 11.5, 2.0],
      [0.76, 0.24, 12.2, 2.9],
      [0.5, 0.5, 10.5, 0.1],
    ]) {
      const plateau = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(radiusM, radiusM + 2.4, Math.max(0.4, elevM), 12)),
        stoneMat
      );
      plateau.position.y = Math.max(0.2, elevM * 0.5);
      plateau.receiveShadow = true;
      placeInChunk(plateau, effectiveWs * px, effectiveWs * py, 'lod1_structure');
    }
    const cragLayout = season2PropLayout(tile.id);
    for (let i = 0; i < cragLayout.length; i++) {
      const prop = cragLayout[i];
      const engX = prop.xPct * effectiveWs;
      const engY = prop.yPct * effectiveWs;
      const crag = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(2.4 * prop.scale, 5.5 + prop.scale * 3.4, 7)),
        stoneMat
      );
      crag.position.y = 3.2;
      crag.castShadow = castShadows;
      registerOccluder(crag, engX, engY, prop.radiusM + 0.8);
      placeInChunk(crag, engX, engY, i % 2 === 0 ? 'lod1_structure' : 'lod0_detail');
    }
  } else if (tile.id === 's2_04') {
    // TERRITÓRIO 04 — OBSERVATÓRIO CELESTE (Astrolábios Dourados, Arcadas Celestes)
    const astroDais = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(16.5, 18.0, 0.75, 28)),
      marbleMat
    );
    astroDais.position.y = 0.375;
    astroDais.receiveShadow = true;
    placeInChunk(astroDais, effectiveWs * 0.5, effectiveWs * 0.5, 'lod1_structure');

    for (const r of [9.5, 13.8]) {
      const brassGyro = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(r, 0.24, 10, 40)), goldTrimMat);
      brassGyro.rotation.x = r > 11 ? 0.55 : -0.45;
      brassGyro.position.y = 7.2;
      placeInChunk(brassGyro, effectiveWs * 0.5, effectiveWs * 0.5, 'lod1_structure');
      glowingRings.push({ mesh: brassGyro, baseY: 7.2, phase: r });
    }
    const pillarCount = quality === 'mobile_eco' ? 8 : 14;
    for (let i = 0; i < pillarCount; i++) {
      const a = (Math.PI * 2 * i) / pillarCount;
      const col = new THREE.Mesh(columnGeo, marbleMat);
      col.position.y = 2.9;
      col.castShadow = castShadows;
      placeInChunk(
        col,
        effectiveWs * 0.5 + Math.cos(a) * 580,
        effectiveWs * 0.5 + Math.sin(a) * 580,
        'lod0_detail'
      );
    }
  } else if (tile.id === 's2_05') {
    // TERRITÓRIO 05 — PÂNTANO DA NEBLINA ETERNA (Canal Leste-Oeste, Passarelas, Capela Submersa)
    const bogWaterMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x1e1b38,
        roughness: 0.2,
        metalness: 0.16,
      })
    );
    animatedWaters.push(applyAnimatedWaterShader(bogWaterMat, palette, false));
    for (let s = 0; s < 8; s++) {
      const segX = ((s + 0.5) / 8) * effectiveWs;
      const slice = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry((effectiveWs * WORLD_SCALE) / 8 + 1.2, 11.5)),
        bogWaterMat
      );
      slice.rotation.x = -Math.PI / 2;
      slice.position.y = -0.18;
      placeInChunk(slice, segX, effectiveWs * 0.5, 'lod1_structure');
    }
    const boardwalk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.8, 0.35, 14.5)), timberMat);
    boardwalk.position.y = 0.2;
    boardwalk.receiveShadow = true;
    placeInChunk(boardwalk, effectiveWs * 0.5, effectiveWs * 0.5, 'lod1_structure');

    const deadTreeLayout = season2PropLayout(tile.id);
    for (let i = 0; i < deadTreeLayout.length; i++) {
      const prop = deadTreeLayout[i];
      const engX = prop.xPct * effectiveWs;
      const engY = prop.yPct * effectiveWs;
      const deadTrunk = new THREE.Mesh(trunkGeo, barkMat);
      deadTrunk.scale.setScalar(prop.scale);
      deadTrunk.position.y = 2.8;
      deadTrunk.rotation.z = (rand() - 0.5) * 0.22;
      deadTrunk.castShadow = castShadows;
      registerOccluder(deadTrunk, engX, engY, prop.radiusM + 0.6);
      placeInChunk(deadTrunk, engX, engY, i % 2 === 0 ? 'lod1_structure' : 'lod0_detail');
    }
  } else if (tile.id === 's2_08') {
    // TERRITÓRIO 08 — PENHASCO DOS MARES ANTIGOS (Falésias, Docas, Farol Ancestral)
    buildCrossRoads(stoneMat);
    const seaMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x0c4a6e,
        roughness: 0.14,
        metalness: 0.24,
        clearcoat: 0.82,
      })
    );
    animatedWaters.push(applyAnimatedWaterShader(seaMat, palette, false));
    for (let s = 0; s < 8; s++) {
      const segY = ((s + 0.5) / 8) * effectiveWs;
      const surf = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(14.5, (effectiveWs * WORLD_SCALE) / 8 + 1.2)),
        seaMat
      );
      surf.rotation.x = -Math.PI / 2;
      surf.position.y = -0.2;
      placeInChunk(surf, effectiveWs * 0.9, segY, 'lod1_structure');
    }
    const pier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.0, 0.5, 5.2)), timberMat);
    pier.position.y = 0.26;
    placeInChunk(pier, effectiveWs * 0.34, effectiveWs * 0.5, 'lod1_structure');

    const lighthouse = buildMedievalTower(1.38, 1.8, goldTrimMat);
    placeInChunk(lighthouse, effectiveWs * 0.8, effectiveWs * 0.24, 'lod1_structure');
  } else if (tile.id === 's2_09') {
    // TERRITÓRIO 09 — DUNAS DE SOLARIS-KHAN (Obeliscos Dourados e Ruínas Soterradas)
    const sandMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x926c3a,
        roughness: 0.92,
        metalness: 0.05,
      })
    );
    const obeliskLayout = season2PropLayout(tile.id);
    for (let i = 0; i < obeliskLayout.length; i++) {
      const prop = obeliskLayout[i];
      const engX = prop.xPct * effectiveWs;
      const engY = prop.yPct * effectiveWs;
      const obelisk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.45, 1.2, 7.4, 4)), sandMat);
      obelisk.scale.setScalar(prop.scale);
      obelisk.position.y = 3.2;
      obelisk.rotation.z = (rand() - 0.5) * 0.34;
      obelisk.castShadow = castShadows;
      registerOccluder(obelisk, engX, engY, prop.radiusM + 0.6);
      placeInChunk(obelisk, engX, engY, i % 2 === 0 ? 'lod1_structure' : 'lod0_detail');
    }
    const solarRing = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(11.5, 12.4, 0.35, 24)), goldTrimMat);
    solarRing.position.y = 0.18;
    placeInChunk(solarRing, effectiveWs * 0.48, effectiveWs * 0.68, 'lod1_structure');
  } else if (tile.id === 's2_12') {
    // TERRITÓRIO 12 — ARQUIPÉLAGO BRUMOSO (Estreito Marinho, Pontes Partidas, Atol Leste)
    const seaStraitMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x0d5c63,
        roughness: 0.15,
        metalness: 0.24,
        clearcoat: 0.85,
      })
    );
    animatedWaters.push(applyAnimatedWaterShader(seaStraitMat, palette, false));
    for (let s = 0; s < 8; s++) {
      const segY = ((s + 0.5) / 8) * effectiveWs;
      const slice = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(13.0, (effectiveWs * WORLD_SCALE) / 8 + 1.2)),
        seaStraitMat
      );
      slice.rotation.x = -Math.PI / 2;
      slice.position.y = -0.22;
      placeInChunk(slice, effectiveWs * 0.5, segY, 'lod1_structure');
    }
    const seaBridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(15.5, 0.55, 5.2)), timberMat);
    seaBridge.position.y = 0.24;
    placeInChunk(seaBridge, effectiveWs * 0.5, effectiveWs * 0.5, 'lod1_structure');

    const atoll = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(12.5, 14.5, 1.5, 16)), stoneMat);
    atoll.position.y = 0.75;
    placeInChunk(atoll, effectiveWs * 0.76, effectiveWs * 0.52, 'lod1_structure');
  } else if (tile.id === 's2_13') {
    // TERRITÓRIO 13 — RUÍNAS DE VALENKOR (Civilização Perdida, Zigurate e Fórum)
    buildCrossRoads(marbleMat);
    const ziggurat = new THREE.Group();
    for (let step = 0; step < 3; step++) {
      const w = 15 - step * 3.8;
      const tier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.9, w)), marbleMat);
      tier.position.y = step * 0.9 + 0.45;
      tier.receiveShadow = true;
      ziggurat.add(tier);
    }
    placeInChunk(ziggurat, effectiveWs * 0.24, effectiveWs * 0.24, 'lod1_structure');
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      const brokenCol = new THREE.Mesh(columnGeo, marbleMat);
      brokenCol.scale.y = i % 2 === 0 ? 1 : 0.62;
      brokenCol.position.y = brokenCol.scale.y * 2.5;
      placeInChunk(
        brokenCol,
        effectiveWs * 0.5 + Math.cos(a) * 520,
        effectiveWs * 0.5 + Math.sin(a) * 520,
        'lod0_detail'
      );
    }
  } else if (tile.id === 's2_14') {
    // TERRITÓRIO 14 — MATA INEXPLORADA DE VERIDIA (Selva Virgem Bioluminescente)
    const bioLeafMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x166534,
        emissive: 0x22c55e,
        emissiveIntensity: 0.42,
        roughness: 0.72,
      })
    );
    const jungleLayout = season2PropLayout(tile.id);
    for (let i = 0; i < jungleLayout.length; i++) {
      const prop = jungleLayout[i];
      const engX = prop.xPct * effectiveWs;
      const engY = prop.yPct * effectiveWs;
      const tree = new THREE.Group();
      tree.scale.setScalar(prop.scale);
      const trunk = new THREE.Mesh(trunkGeo, barkMat);
      trunk.position.y = 3.1;
      tree.add(trunk);
      const glowCrown = new THREE.Mesh(canopyGeo, i % 3 === 0 ? bioLeafMat : foliageMat);
      glowCrown.position.y = 6.9;
      glowCrown.scale.set(1.2, 0.85, 1.2);
      tree.add(glowCrown);
      registerOccluder(tree, engX, engY, prop.radiusM + 1.6);
      placeInChunk(tree, engX, engY, i % 3 === 0 ? 'lod1_structure' : 'lod0_detail');
    }
  } else if (tile.id === 's2_15') {
    // TERRITÓRIO 15 — FENDA DO ECLIPSE ARCANO (Cristais Flutuantes, Monólitos Gravitacionais)
    const arcaneMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc084fc,
        emissive: 0x9333ea,
        emissiveIntensity: 1.4,
        roughness: 0.2,
        metalness: 0.45,
      })
    );
    const shardCount = quality === 'mobile_eco' ? 12 : 22;
    for (let i = 0; i < shardCount; i++) {
      const a = (Math.PI * 2 * i) / shardCount;
      const dist = 380 + (i % 3) * 380;
      const sx = effectiveWs * 0.5 + Math.cos(a) * dist;
      const sy = effectiveWs * 0.5 + Math.sin(a) * dist;
      const floater = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(1.45, 0)), arcaneMat);
      const baseH = 3.2 + (i % 3) * 1.4;
      floater.position.y = baseH;
      placeInChunk(floater, sx, sy, i % 2 === 0 ? 'lod1_structure' : 'lod0_detail');
      glowingRings.push({ mesh: floater, baseY: baseH, phase: i * 0.8 });
    }
  } else if (tile.id === 's2_16') {
    // TERRITÓRIO 16 — SANTUÁRIO DOS ANCIÕES ALADOS (5 Obeliscos Elementais e Trono Supremo)
    buildCrossRoads(goldTrimMat);
    const elderColors = [0xf97316, 0x38bdf8, 0x22c55e, 0xa855f7, 0xfde047];
    for (let i = 0; i < 5; i++) {
      const angle = -Math.PI * 0.85 + (Math.PI * 0.7 * i) / 4;
      const ox = effectiveWs * 0.5 + Math.cos(angle) * 760;
      const oy = effectiveWs * 0.36 + Math.sin(angle) * 520;
      const elderMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: elderColors[i],
          emissive: elderColors[i],
          emissiveIntensity: 1.2,
          roughness: 0.25,
          metalness: 0.5,
        })
      );
      const obelisk = new THREE.Group();
      const body = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.95, 1.45, 8.2, 6)), stoneMat);
      body.position.y = 4.1;
      obelisk.add(body);
      const crest = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.95, 0)), elderMat);
      crest.position.y = 9.3;
      obelisk.add(crest);
      glowingRings.push({ mesh: crest, baseY: 9.3, phase: i * 1.1 });
      placeInChunk(obelisk, ox, oy, 'lod1_structure');
    }
    const supremeThrone = buildMedievalTower(1.45, 2.2, goldTrimMat);
    placeInChunk(supremeThrone, effectiveWs * 0.5, effectiveWs * 0.24, 'lod1_structure');
  }

  // Barracas junto dos demais mercadores da Temporada 2
  // (Morwen, Corinne, Zahir...). A Capital já tem o Mercado Central.
  if (tile.id !== 's2_06') {
    for (const npc of tile.npcs ?? []) {
      if (npc.role !== 'mercador') continue;
      const npcX = npc.xPct * effectiveWs;
      const npcY = npc.yPct * effectiveWs;
      const placements: MarketStallPlacement[] = merchantStallLayouts().map((layout) => ({
        x: toWorldX(npcX + layout.dxPx, effectiveWs),
        z: toWorldZ(npcY + layout.dyPx, effectiveWs),
        rotationY: layout.rotationY,
        variant: layout.variant,
      }));
      const stalls = buildMarketStalls3D(placements, {
        eco: quality === 'mobile_eco',
        castShadows,
        regGeo: trackGeo,
        regMat: trackMat,
      });
      streamer.addObject(stalls, toWorldX(npcX, effectiveWs), toWorldZ(npcY, effectiveWs), 'lod0_detail');
    }
  }

  return {
    group,
    streamer,
    update(
      elapsedSec,
      focusWorldX,
      focusWorldZ,
      currentQuality,
      adaptiveTier,
      cameraWorldX,
      cameraWorldY,
      cameraWorldZ
    ) {
      streamer.update(focusWorldX, focusWorldZ, currentQuality, adaptiveTier);
      // Só fica transparente o prop que está de fato entre a câmera e o
      // jogador tampando a vista (teste do segmento câmera->jogador).
      // Ao lado da pedra ela continua sólida; e mesmo tampando, fica
      // translúcida (0,38), nunca invisível.
      const camera = {
        x: cameraWorldX ?? focusWorldX,
        y: cameraWorldY ?? 20.5,
        z: cameraWorldZ ?? focusWorldZ + 15.8,
      };
      const player = { x: focusWorldX, z: focusWorldZ };
      for (let i = 0; i < occluders.length; i++) {
        const occ = occluders[i];
        const occluding = isSeason2PropOccludingCamera(camera, player, occ);
        const target = occluding ? 0.38 : 1;
        if (Math.abs(occ.opacity - target) > 0.01) {
          occ.opacity += (target - occ.opacity) * 0.35;
        } else {
          occ.opacity = target;
        }
        for (let m = 0; m < occ.mats.length; m++) {
          occ.mats[m].opacity = occ.opacity;
          // Translúcido não escreve profundidade (senão apaga o que está
          // atrás); sólido volta a escrever.
          occ.mats[m].depthWrite = occ.opacity >= 0.99;
        }
      }
      for (let i = 0; i < animatedWaters.length; i++) {
        animatedWaters[i].update(elapsedSec);
      }
      for (let i = 0; i < glowingRings.length; i++) {
        const gr = glowingRings[i];
        gr.mesh.rotation.y = elapsedSec * 0.8 + gr.phase;
        gr.mesh.position.y = gr.baseY + Math.sin(elapsedSec * 2.1 + gr.phase) * 0.14;
      }
    },
    dispose() {
      streamer.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      group.clear();
    },
  };
}
