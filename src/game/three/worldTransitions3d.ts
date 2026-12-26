import * as THREE from 'three';
import { zaapObeliskAnchorPx } from '../../data/buildingColliders';
import { getWorldTileById, WORLD_BIOME_META } from '../../data/worldMap';
import { WorldEdgeDirection, WorldMapTile } from '../../types/game';
import type { DarkoriaEngine } from '../engine';
import { buildSculptedNpcRig, NpcRig3D } from './glbNpcLoader';
import { toWorldSize, toWorldX, toWorldZ } from './materials';
import { buildZaapObelisk3D, ZAAP_OBELISK_LABEL_Y } from './zaapObelisk3d';

/**
 * 3D Dofus-style Open World border transition runes, sculpted Zaap Portal,
 * Hub NPC beacons, collectible biome resource nodes, roaming monster group totems,
 * and the glowing circular runic battle perimeter ring.
 * All geometries and materials are tracked for full GPU disposal on map swap.
 */
export class WorldTransitions3D {
  public readonly group = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly animatedRings: Array<{ mesh: THREE.Object3D; speed: number; phase: number }> = [];
  private readonly spinningGroups: Array<{ mesh: THREE.Object3D; speed: number }> = [];
  private readonly floatingBeacons: Array<{ mesh: THREE.Object3D; baseY: number; phase: number }> = [];
  private readonly pulseMaterials: Array<{ mat: THREE.MeshStandardMaterial; baseEmissive: number; phase: number }> = [];
  private readonly npcRigs: NpcRig3D[] = [];
  private lastUpdateSec = 0;

  // Dynamic Phase 2 open-world visual groups
  private readonly resourceMeshes = new Map<string, THREE.Group>();
  private readonly groupBeacons = new Map<string, THREE.Group>();
  private readonly battleRingGroup = new THREE.Group();
  private readonly battleRingFloorMesh: THREE.Mesh;
  private readonly battleRingWallMesh: THREE.Mesh;
  private battleRingBuilt = false;

  constructor(tile: WorldMapTile, worldSize: number, isMobileEco = false) {
    this.group.name = `world_transitions_${tile.id}`;
    const biomeColorHex = WORLD_BIOME_META[tile.biome]?.color ?? '#a855f7';
    const runeColor = new THREE.Color(biomeColorHex);

    const stoneMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x262936,
        roughness: 0.72,
        metalness: 0.25,
      })
    );

    const trimMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6b5b3e,
        roughness: 0.42,
        metalness: 0.68,
      })
    );

    // 1. Walkable border transition runes for every existing neighbor edge
    const edgeDefs: Array<{
      dir: WorldEdgeDirection;
      x: number;
      y: number;
      rotY: number;
      phase: number;
    }> = [
      { dir: 'north', x: worldSize / 2, y: 102, rotY: 0, phase: 0 },
      { dir: 'south', x: worldSize / 2, y: worldSize - 102, rotY: Math.PI, phase: 1.5 },
      { dir: 'east', x: worldSize - 102, y: worldSize / 2, rotY: -Math.PI / 2, phase: 0.75 },
      { dir: 'west', x: 102, y: worldSize / 2, rotY: Math.PI / 2, phase: 2.25 },
    ];

    for (const def of edgeDefs) {
      const neighbor = tile.neighbors[def.dir];
      if (!neighbor) continue;

      const gate = new THREE.Group();
      gate.name = `edge_gate_${def.dir}`;
      gate.position.set(toWorldX(def.x), 0, toWorldZ(def.y));
      gate.rotation.y = def.rotY;

      const pad = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(3.2, 3.85, 0.26, 8)),
        stoneMat
      );
      pad.position.y = 0.13;
      pad.receiveShadow = true;
      gate.add(pad);

      const glowMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: runeColor,
          emissive: runeColor,
          emissiveIntensity: 1.45,
          roughness: 0.25,
          metalness: 0.1,
          transparent: true,
          opacity: 0.88,
        })
      );
      this.pulseMaterials.push({ mat: glowMat, baseEmissive: 1.45, phase: def.phase });

      const floorRing = new THREE.Mesh(
        this.trackGeo(new THREE.RingGeometry(2.1, 2.7, 24)),
        glowMat
      );
      floorRing.rotation.x = -Math.PI / 2;
      floorRing.position.y = 0.28;
      gate.add(floorRing);

      const pillarBaseGeo = this.trackGeo(new THREE.BoxGeometry(0.95, 0.55, 0.95));
      const pillarShaftGeo = this.trackGeo(new THREE.CylinderGeometry(0.28, 0.4, 3.2, 6));
      const pillarCapGeo = this.trackGeo(new THREE.OctahedronGeometry(0.36, 0));

      for (const side of [-1, 1]) {
        const px = side * 3.1;
        const base = new THREE.Mesh(pillarBaseGeo, stoneMat);
        base.position.set(px, 0.275, 0);
        base.castShadow = true;
        base.receiveShadow = true;
        gate.add(base);

        const shaft = new THREE.Mesh(pillarShaftGeo, stoneMat);
        shaft.position.set(px, 2.05, 0);
        shaft.castShadow = true;
        gate.add(shaft);

        const collar = new THREE.Mesh(
          this.trackGeo(new THREE.TorusGeometry(0.35, 0.08, 6, 12)),
          trimMat
        );
        collar.rotation.x = Math.PI / 2;
        collar.position.set(px, 3.45, 0);
        gate.add(collar);

        const crystal = new THREE.Mesh(pillarCapGeo, glowMat);
        crystal.position.set(px, 4.05, 0);
        gate.add(crystal);
        this.floatingBeacons.push({ mesh: crystal, baseY: 4.05, phase: def.phase + side * 0.6 });
      }

      const chevron = new THREE.Group();
      chevron.position.set(0, 1.35, -0.4);
      const armGeo = this.trackGeo(new THREE.BoxGeometry(1.5, 0.16, 0.24));
      const leftArm = new THREE.Mesh(armGeo, glowMat);
      leftArm.position.set(-0.55, 0, 0.35);
      leftArm.rotation.y = Math.PI / 4;
      const rightArm = new THREE.Mesh(armGeo, glowMat);
      rightArm.position.set(0.55, 0, 0.35);
      rightArm.rotation.y = -Math.PI / 4;
      chevron.add(leftArm, rightArm);
      gate.add(chevron);
      this.floatingBeacons.push({ mesh: chevron, baseY: 1.35, phase: def.phase });

      const veil = new THREE.Mesh(
        this.trackGeo(new THREE.PlaneGeometry(5.2, 2.9)),
        this.trackMat(
          new THREE.MeshBasicMaterial({
            color: runeColor,
            transparent: true,
            opacity: 0.24,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        )
      );
      veil.position.set(0, 1.8, 0);
      gate.add(veil);

      // Clear floating destination signpost sprite above the portal
      const targetTile = getWorldTileById(neighbor);
      if (targetTile) {
        const isLockedFrontier = targetTile.prototypePlayable === false;
        if (isLockedFrontier) {
          glowMat.color.set('#F59E0B');
          glowMat.emissive.set('#DC2626');
          veil.material.color.set('#EF4444');
        }
        const arrow =
          def.dir === 'north' ? '↑' : def.dir === 'south' ? '↓' : def.dir === 'east' ? '→' : '←';
        const subText = isLockedFrontier
          ? 'LIMITE CONTINENTAL SELADO'
          : targetTile.continentId === 'despertar_dos_ceus'
            ? `TERRITÓRIO ${String(targetTile.territoryNumber ?? '').padStart(2, '0')} • PORTAL T2`
            : `[${targetTile.coords.x}, ${targetTile.coords.y}] • PORTAL`;
        const signTex = this.createPortalLabelTexture(
          `${isLockedFrontier ? '🔒' : arrow} ${targetTile.name}`,
          subText,
          isLockedFrontier ? '#F59E0B' : biomeColorHex
        );
        const signMat = this.trackMat(
          new THREE.SpriteMaterial({
            map: signTex,
            transparent: true,
            depthTest: false,
          })
        );
        const signSprite = new THREE.Sprite(signMat);
        signSprite.position.set(0, 5.15, 0);
        signSprite.scale.set(6.8, 1.75, 1);
        signSprite.renderOrder = 20;
        gate.add(signSprite);
        this.floatingBeacons.push({ mesh: signSprite, baseY: 5.15, phase: def.phase + 0.4 });
      }

      this.group.add(gate);
    }

    // 2. Obelisco Zaap modernizado (pedra alta e pontuda, runas, cristal,
    // anel girando e feixe de luz), no ponto onde o jogador usa o portal.
    const zaapAnchor = zaapObeliskAnchorPx(tile, worldSize);
    if (zaapAnchor) {
      const zaapColor = new THREE.Color(tile.isSafeZone ? '#38bdf8' : '#a855f7');
      const obelisk = buildZaapObelisk3D({
        color: zaapColor,
        eco: isMobileEco,
        castShadows: !isMobileEco,
        regGeo: (g) => this.trackGeo(g),
        regMat: (m) => this.trackMat(m),
      });
      obelisk.group.name = `zaap_portal_${tile.id}`;
      obelisk.group.position.set(toWorldX(zaapAnchor.x), 0, toWorldZ(zaapAnchor.y));
      this.pulseMaterials.push({ mat: obelisk.glowMat, baseEmissive: 1.7, phase: 0.3 });
      this.spinningGroups.push({ mesh: obelisk.spinRing, speed: 0.55 });
      this.floatingBeacons.push({
        mesh: obelisk.crystal,
        baseY: obelisk.crystalBaseY,
        phase: 0.3,
      });
      this.group.add(obelisk.group);
    }

    // 3. NPCs da cidade com corpo de personagem de verdade (antes era um
    // totem/cone escuro). O Zaap é o obelisco acima (só o nome flutua aqui);
    // o quadro de missões continua objeto.
    const npcSkinMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xc9976f, roughness: 0.62, metalness: 0.04 })
    );
    const npcLeatherMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x3b2419, roughness: 0.72, metalness: 0.1 })
    );
    const npcTrimMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.85 })
    );
    const npcWoodMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x54331e, roughness: 0.85, metalness: 0.04 })
    );
    const npcHairMats = [0x2f2930, 0x6b4429, 0xb8b0a4, 0x7c2d12].map((hex) =>
      this.trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85, metalness: 0.05 }))
    );

    for (let i = 0; i < tile.npcs.length; i++) {
      const npc = tile.npcs[i];
      const npcColor = new THREE.Color(npc.accentColor || '#fbbf24');
      const npcGroup = new THREE.Group();
      npcGroup.name = `hub_npc_${npc.id}`;
      npcGroup.position.set(toWorldX(npc.xPct * worldSize), 0, toWorldZ(npc.yPct * worldSize));

      const isZaapNpc = npc.role === 'zaap' || npc.id.includes('zaap');

      const npcGlowMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: npcColor,
          emissive: npcColor,
          emissiveIntensity: 0.9,
          roughness: 0.25,
          metalness: 0.3,
        })
      );
      this.pulseMaterials.push({ mat: npcGlowMat, baseEmissive: 0.9, phase: i * 0.8 });

      if (!isZaapNpc) {
        // Anel de interação discreto no chão, do tamanho dos pés do NPC —
        // sem pedestal e sem anel gigante escondendo o corpo.
        const ringMat = this.trackMat(
          new THREE.MeshStandardMaterial({
            color: npcColor,
            emissive: npcColor,
            emissiveIntensity: 0.65,
            roughness: 0.4,
            metalness: 0.1,
            transparent: true,
            opacity: 0.55,
          })
        );
        const ring = new THREE.Mesh(
          this.trackGeo(new THREE.RingGeometry(0.52, 0.66, 24)),
          ringMat
        );
        ring.name = `npc_floor_ring_${npc.id}`;
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.03;
        npcGroup.add(ring);
      }

      const isObjectNpc = npc.id.includes('quest_board');
      if (isZaapNpc) {
        // Sem totem: o obelisco já marca o ponto; aqui fica só o nome.
      } else if (isObjectNpc) {
        // Quadro de missões com cara de quadro: dois postes e painel de madeira.
        for (const side of [-1, 1] as const) {
          const post = new THREE.Mesh(
            this.trackGeo(new THREE.CylinderGeometry(0.07, 0.09, 1.9, 8)),
            npcWoodMat
          );
          post.name = 'quest_board_post';
          post.position.set(side * 0.62, 0.95, 0);
          post.castShadow = !isMobileEco;
          npcGroup.add(post);
        }
        const panel = new THREE.Mesh(
          this.trackGeo(new THREE.CylinderGeometry(0.78, 0.78, 1.05, 4)),
          npcWoodMat
        );
        panel.name = 'quest_board_panel';
        panel.scale.set(1, 1, 0.16);
        panel.rotation.y = Math.PI / 4;
        panel.position.y = 1.35;
        panel.castShadow = !isMobileEco;
        npcGroup.add(panel);

        const beaconGem = new THREE.Mesh(
          this.trackGeo(new THREE.OctahedronGeometry(0.16, 0)),
          npcGlowMat
        );
        beaconGem.position.y = 2.15;
        npcGroup.add(beaconGem);
        this.floatingBeacons.push({ mesh: beaconGem, baseY: 2.15, phase: i * 1.1 });
      } else {
        // Corpo de personagem com as cores do NPC, de frente para o sul
        // (lado de onde o jogador chega), em pé no chão como o herói.
        const cloakColor = npcColor.clone().lerp(new THREE.Color(0x14101f), 0.35);
        const rig = buildSculptedNpcRig({
          role: npc.role,
          accentColorHex: npcColor.getHex(),
          skinMat: npcSkinMat,
          cloakMat: this.trackMat(
            new THREE.MeshStandardMaterial({ color: cloakColor, roughness: 0.78, metalness: 0.08 })
          ),
          leatherMat: npcLeatherMat,
          trimGoldMat: npcTrimMat,
          woodMat: npcWoodMat,
          glowMat: npcGlowMat,
          hairBeardMat: npcHairMats[i % npcHairMats.length],
          castShadows: !isMobileEco,
          isMobileEco,
        });
        rig.root.position.y = 0;
        npcGroup.add(rig.root);
        this.npcRigs.push(rig);
      }

      // Nome flutuante acima da cabeça.
      const labelTex = this.createPortalLabelTexture(
        npc.name,
        npc.title,
        npc.accentColor || '#fbbf24'
      );
      const label = new THREE.Sprite(
        this.trackMat(
          new THREE.SpriteMaterial({ map: labelTex, transparent: true, depthTest: false })
        )
      );
      label.position.set(0, isZaapNpc ? ZAAP_OBELISK_LABEL_Y : 2.5, 0);
      label.scale.set(isZaapNpc ? 3.6 : 2.7, isZaapNpc ? 0.9 : 0.68, 1);
      label.renderOrder = 20;
      npcGroup.add(label);

      this.group.add(npcGroup);
    }

    // 4. Circular Runic Battle Perimeter Ring (layered additive purple rune ring + soft gradient veil, zero flat dark circle)
    const battleRingColor = new THREE.Color('#c084fc');
    const brCanvas = document.createElement('canvas');
    brCanvas.width = 512;
    brCanvas.height = 512;
    const brCtx = brCanvas.getContext('2d');
    if (brCtx) {
      brCtx.clearRect(0, 0, 512, 512);
      brCtx.translate(256, 256);

      const haloGrad = brCtx.createRadialGradient(0, 0, 178, 0, 0, 254);
      haloGrad.addColorStop(0, 'rgba(168,85,247,0)');
      haloGrad.addColorStop(0.55, 'rgba(192,132,252,0.28)');
      haloGrad.addColorStop(0.82, 'rgba(216,180,254,0.22)');
      haloGrad.addColorStop(1, 'rgba(168,85,247,0)');
      brCtx.fillStyle = haloGrad;
      brCtx.beginPath();
      brCtx.arc(0, 0, 254, 0, Math.PI * 2);
      brCtx.fill();

      brCtx.strokeStyle = 'rgba(245,208,254,0.92)';
      brCtx.lineWidth = 3.5;
      brCtx.beginPath();
      brCtx.arc(0, 0, 232, 0, Math.PI * 2);
      brCtx.stroke();

      brCtx.strokeStyle = 'rgba(192,132,252,0.72)';
      brCtx.lineWidth = 2;
      brCtx.beginPath();
      brCtx.arc(0, 0, 212, 0, Math.PI * 2);
      brCtx.stroke();

      brCtx.strokeStyle = 'rgba(233,213,255,0.85)';
      brCtx.lineWidth = 2;
      for (let k = 0; k < 32; k++) {
        const a = (Math.PI * 2 * k) / 32;
        brCtx.save();
        brCtx.rotate(a);
        brCtx.beginPath();
        brCtx.moveTo(216, -4);
        brCtx.lineTo(228, 0);
        brCtx.lineTo(216, 4);
        brCtx.stroke();
        brCtx.restore();
      }
    }
    const brTexture = new THREE.CanvasTexture(brCanvas);
    brTexture.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(brTexture);

    const wallCanvas = document.createElement('canvas');
    wallCanvas.width = 64;
    wallCanvas.height = 128;
    const wCtx = wallCanvas.getContext('2d');
    if (wCtx) {
      const wg = wCtx.createLinearGradient(0, 128, 0, 0);
      wg.addColorStop(0, 'rgba(216,180,254,0.55)');
      wg.addColorStop(0.35, 'rgba(168,85,247,0.22)');
      wg.addColorStop(1, 'rgba(147,51,234,0)');
      wCtx.fillStyle = wg;
      wCtx.fillRect(0, 0, 64, 128);
    }
    const wallTexture = new THREE.CanvasTexture(wallCanvas);
    wallTexture.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(wallTexture);

    const battleRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: brTexture,
        color: battleRingColor,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    const battleWallMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: wallTexture,
        color: battleRingColor,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.battleRingFloorMesh = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(2.08, 2.08)),
      battleRingMat
    );
    this.battleRingFloorMesh.rotation.x = -Math.PI / 2;
    this.battleRingFloorMesh.position.y = 0.12;

    this.battleRingWallMesh = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(1.0, 1.0, 2.6, 48, 1, true)),
      battleWallMat
    );
    this.battleRingWallMesh.position.y = 1.3;

    this.battleRingGroup.add(this.battleRingFloorMesh, this.battleRingWallMesh);
    this.battleRingGroup.visible = false;
    this.group.add(this.battleRingGroup);
  }

  public update(elapsedSec: number, engine?: DarkoriaEngine): void {
    const dt = Math.min(0.05, Math.max(0.001, elapsedSec - this.lastUpdateSec || 0.016));
    this.lastUpdateSec = elapsedSec;
    for (const rig of this.npcRigs) {
      rig.update(elapsedSec, dt, true);
    }
    for (const r of this.animatedRings) {
      r.mesh.rotation.z = elapsedSec * r.speed + r.phase;
    }
    for (const g of this.spinningGroups) {
      g.mesh.rotation.y = elapsedSec * g.speed;
    }
    for (const b of this.floatingBeacons) {
      b.mesh.position.y = b.baseY + Math.sin(elapsedSec * 2.4 + b.phase) * 0.22;
    }
    for (const p of this.pulseMaterials) {
      p.mat.emissiveIntensity = p.baseEmissive * (0.78 + 0.28 * Math.sin(elapsedSec * 2.8 + p.phase));
    }

    if (!engine || !engine.isOpenWorld) return;

    // Lazy-build 3D biome resource nodes & roaming monster group totems from engine state
    if (!this.battleRingBuilt && (engine.liveResourceNodes.length > 0 || engine.liveMonsterGroups.length > 0)) {
      this.battleRingBuilt = true;
      this.buildDynamicNodes(engine);
    }

    // Sync collectible resource nodes (hide when gathered/respawning)
    for (const node of engine.liveResourceNodes) {
      const mesh = this.resourceMeshes.get(node.id);
      if (mesh) {
        mesh.visible = !node.gathered;
        mesh.position.set(toWorldX(node.x), 0, toWorldZ(node.y));
        mesh.rotation.y = elapsedSec * 0.45;
      }
    }

    // Sync roaming monster group beacons (show only while patrolling in exploration phase)
    for (const grp of engine.liveMonsterGroups) {
      const mesh = this.groupBeacons.get(grp.id);
      if (mesh) {
        const show = grp.state === 'patrolling' && engine.openWorldPhase === 'exploration';
        mesh.visible = show;
        if (show) {
          mesh.position.set(toWorldX(grp.x), 0, toWorldZ(grp.y));
          mesh.rotation.y = elapsedSec * 0.9;
        }
      }
    }

    // Sync circular runic battle perimeter ring
    if (engine.openWorldPhase === 'battle' && engine.activeBattleRing) {
      const ring = engine.activeBattleRing;
      const worldRadius = toWorldSize(ring.radius);
      this.battleRingGroup.visible = true;
      this.battleRingGroup.position.set(toWorldX(ring.x), 0, toWorldZ(ring.y));
      this.battleRingFloorMesh.scale.set(worldRadius, worldRadius, 1);
      this.battleRingWallMesh.scale.set(worldRadius, 1, worldRadius);
      this.battleRingGroup.rotation.y = elapsedSec * 0.35;
    } else {
      this.battleRingGroup.visible = false;
    }
  }

  private buildDynamicNodes(engine: DarkoriaEngine): void {
    // Collectible biome resource nodes
    for (let i = 0; i < engine.liveResourceNodes.length; i++) {
      const node = engine.liveResourceNodes[i];
      const color = new THREE.Color(node.color);
      const grp = new THREE.Group();
      grp.name = `resource_${node.id}`;

      const mat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.95,
          roughness: 0.32,
          metalness: 0.35,
        })
      );
      this.pulseMaterials.push({ mat, baseEmissive: 0.95, phase: i * 0.7 });

      const base = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.95, 1.2, 0.25, 6)),
        this.trackMat(new THREE.MeshStandardMaterial({ color: 0x222633, roughness: 0.8 }))
      );
      base.position.y = 0.125;
      grp.add(base);

      if (node.kind === 'minerio') {
        const ore1 = new THREE.Mesh(this.trackGeo(new THREE.DodecahedronGeometry(0.72, 0)), mat);
        ore1.position.set(0, 0.75, 0);
        const ore2 = new THREE.Mesh(this.trackGeo(new THREE.DodecahedronGeometry(0.45, 0)), mat);
        ore2.position.set(0.55, 0.45, 0.2);
        grp.add(ore1, ore2);
      } else if (node.kind === 'cristal') {
        const shard1 = new THREE.Mesh(this.trackGeo(new THREE.OctahedronGeometry(0.68, 0)), mat);
        shard1.scale.set(0.7, 1.65, 0.7);
        shard1.position.set(0, 1.05, 0);
        const shard2 = new THREE.Mesh(this.trackGeo(new THREE.OctahedronGeometry(0.42, 0)), mat);
        shard2.position.set(-0.48, 0.6, 0.35);
        grp.add(shard1, shard2);
      } else {
        // Ervas Arcanas cluster
        for (let k = 0; k < 3; k++) {
          const leaf = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.32, 1.15, 5)), mat);
          const a = (Math.PI * 2 * k) / 3;
          leaf.position.set(Math.cos(a) * 0.38, 0.68, Math.sin(a) * 0.38);
          leaf.rotation.z = Math.cos(a) * 0.25;
          grp.add(leaf);
        }
      }

      grp.position.set(toWorldX(node.x), 0, toWorldZ(node.y));
      this.resourceMeshes.set(node.id, grp);
      this.group.add(grp);
    }

    // Roaming Monster Group Totem Beacons
    for (let i = 0; i < engine.liveMonsterGroups.length; i++) {
      const mGrp = engine.liveMonsterGroups[i];
      const color = new THREE.Color(mGrp.color);
      const grp = new THREE.Group();
      grp.name = `monster_group_${mGrp.id}`;

      const glowMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 1.5,
          roughness: 0.28,
          metalness: 0.25,
          transparent: true,
          opacity: 0.88,
        })
      );
      this.pulseMaterials.push({ mat: glowMat, baseEmissive: 1.5, phase: i * 1.1 });

      const ringR = toWorldSize(mGrp.aggressive ? mGrp.aggroRadius : mGrp.touchRadius);
      const aggroRing = new THREE.Mesh(
        this.trackGeo(new THREE.RingGeometry(Math.max(1.2, ringR - 0.18), ringR, 32)),
        this.trackMat(
          new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: mGrp.aggressive ? 0.34 : 0.22,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        )
      );
      aggroRing.rotation.x = -Math.PI / 2;
      aggroRing.position.y = 0.08;
      grp.add(aggroRing);

      // 3-orb pack silhouette representing the roaming group
      for (let k = 0; k < 3; k++) {
        const a = (Math.PI * 2 * k) / 3;
        const orb = new THREE.Mesh(
          this.trackGeo(new THREE.ConeGeometry(0.48, 1.45, 6)),
          glowMat
        );
        orb.position.set(Math.cos(a) * 0.95, 1.05, Math.sin(a) * 0.95);
        grp.add(orb);
      }

      const crest = new THREE.Mesh(
        this.trackGeo(new THREE.OctahedronGeometry(0.55, 0)),
        glowMat
      );
      crest.position.y = 2.45;
      grp.add(crest);
      this.floatingBeacons.push({ mesh: crest, baseY: 2.45, phase: i * 0.9 });

      grp.position.set(toWorldX(mGrp.x), 0, toWorldZ(mGrp.y));
      this.groupBeacons.set(mGrp.id, grp);
      this.group.add(grp);
    }
  }

  private createPortalLabelTexture(title: string, subtitle: string, accentHex: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Dark rounded backing pill with crisp gold/biome border
      const pad = 8;
      const w = canvas.width - pad * 2;
      const h = canvas.height - pad * 2;
      const r = 22;
      ctx.beginPath();
      ctx.moveTo(pad + r, pad);
      ctx.lineTo(pad + w - r, pad);
      ctx.quadraticCurveTo(pad + w, pad, pad + w, pad + r);
      ctx.lineTo(pad + w, pad + h - r);
      ctx.quadraticCurveTo(pad + w, pad + h, pad + w - r, pad + h);
      ctx.lineTo(pad + r, pad + h);
      ctx.quadraticCurveTo(pad, pad + h, pad, pad + h - r);
      ctx.lineTo(pad, pad + r);
      ctx.quadraticCurveTo(pad, pad, pad + r, pad);
      ctx.closePath();

      ctx.fillStyle = 'rgba(10, 8, 16, 0.88)';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = accentHex;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#fef3c7';
      const maxTitle = title.length > 26 ? `${title.slice(0, 25)}…` : title;
      ctx.fillText(maxTitle, canvas.width / 2, 48);

      ctx.font = '600 20px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = accentHex;
      ctx.fillText(subtitle, canvas.width / 2, 86);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    this.textures.push(texture);
    return texture;
  }

  public dispose(): void {
    for (const rig of this.npcRigs) {
      rig.dispose();
    }
    this.npcRigs.length = 0;
    for (const geo of this.geometries) {
      geo.dispose();
    }
    for (const mat of this.materials) {
      mat.dispose();
    }
    for (const tex of this.textures) {
      tex.dispose();
    }
    this.geometries.length = 0;
    this.materials.length = 0;
    this.textures.length = 0;
    this.animatedRings.length = 0;
    this.spinningGroups.length = 0;
    this.floatingBeacons.length = 0;
    this.pulseMaterials.length = 0;
    this.resourceMeshes.clear();
    this.groupBeacons.clear();
    this.battleRingBuilt = false;
    this.group.clear();
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.materials.push(mat);
    return mat;
  }
}
