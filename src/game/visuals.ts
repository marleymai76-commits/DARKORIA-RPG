import { DarkoriaEngine, EnemyEntity } from './engine';
import { isEcoPerformanceMode } from './three/webglCapability';
import { HeroId, MapDefinition, MapId } from '../types/game';

export type GlowColorKey =
  | 'gold'
  | 'crimson'
  | 'purple'
  | 'blue'
  | 'emerald'
  | 'orange'
  | 'white';

const GLOW_PALETTES: Record<GlowColorKey, [string, string, string]> = {
  gold: ['rgba(254, 243, 199, 0.95)', 'rgba(245, 158, 11, 0.45)', 'rgba(217, 119, 6, 0)'],
  crimson: ['rgba(254, 202, 202, 0.92)', 'rgba(220, 38, 38, 0.48)', 'rgba(153, 27, 27, 0)'],
  purple: ['rgba(233, 213, 255, 0.92)', 'rgba(147, 51, 234, 0.48)', 'rgba(88, 28, 135, 0)'],
  blue: ['rgba(224, 242, 254, 0.95)', 'rgba(56, 189, 248, 0.46)', 'rgba(37, 99, 235, 0)'],
  emerald: ['rgba(209, 250, 229, 0.92)', 'rgba(34, 197, 94, 0.44)', 'rgba(21, 128, 61, 0)'],
  orange: ['rgba(255, 237, 213, 0.95)', 'rgba(249, 115, 22, 0.48)', 'rgba(194, 65, 12, 0)'],
  white: ['rgba(255, 255, 255, 0.95)', 'rgba(226, 232, 240, 0.4)', 'rgba(255, 255, 255, 0)'],
};

const glowCanvasCache = new Map<GlowColorKey, HTMLCanvasElement>();
const groundTileCache = new Map<MapId, HTMLCanvasElement>();
const groundPatternCache = new WeakMap<
  CanvasRenderingContext2D,
  Map<MapId, CanvasPattern | null>
>();

export function getGlowCanvas(color: GlowColorKey): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  let cached = glowCanvasCache.get(color);
  if (cached) return cached;

  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const gctx = c.getContext('2d');
  if (!gctx) return null;

  const [c0, c1, c2] = GLOW_PALETTES[color];
  const grad = gctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, c0);
  grad.addColorStop(0.38, c1);
  grad.addColorStop(1, c2);
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, size, size);

  glowCanvasCache.set(color, c);
  return c;
}

export function drawGlowStamp(
  ctx: CanvasRenderingContext2D,
  color: GlowColorKey,
  x: number,
  y: number,
  radius: number,
  alpha = 0.7
): void {
  const stamp = getGlowCanvas(color);
  if (!stamp || radius <= 1 || alpha <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(stamp, x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

export function heroIdToGlow(heroId: HeroId): GlowColorKey {
  switch (heroId) {
    case 'kael':
      return 'gold';
    case 'lunara':
      return 'blue';
    case 'morvan':
      return 'purple';
    case 'ryker':
      return 'crimson';
    case 'theron':
      return 'gold';
  }
}

function createSeededRandom(seedInit: number): () => number {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function buildGroundTile(map: MapDefinition): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const seedMap: Record<MapId, number> = {
    cursed_forest: 7109,
    eldoria_ruins: 4813,
    abyssal_cavern: 9371,
    deep_dungeon: 6229,
    lost_volcano: 8421,
    frozen_valley: 3571,
    shadow_forest: 5197,
    ancestral_forest: 2903,
    celestial_temple: 9917,
  };
  const rand = createSeededRandom(seedMap[map.id]);

  // 1. Rich organic base fill
  ctx.fillStyle = map.groundBase;
  ctx.fillRect(0, 0, size, size);

  // 2. Soft organic ground biome patches (tiled seamlessly across edges)
  const drawWrappedCircle = (
    x: number,
    y: number,
    r: number,
    color: string
  ) => {
    ctx.fillStyle = color;
    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        if (x + ox + r < 0 || x + ox - r > size || y + oy + r < 0 || y + oy - r > size) {
          continue;
        }
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  const patchColors: Record<MapId, string[]> = {
    cursed_forest: [
      'rgba(22, 34, 38, 0.45)',
      'rgba(32, 22, 48, 0.36)',
      'rgba(12, 18, 24, 0.5)',
    ],
    eldoria_ruins: [
      'rgba(40, 33, 56, 0.44)',
      'rgba(28, 23, 40, 0.48)',
      'rgba(60, 44, 30, 0.2)',
    ],
    abyssal_cavern: [
      'rgba(20, 32, 56, 0.45)',
      'rgba(10, 16, 30, 0.54)',
      'rgba(30, 46, 78, 0.3)',
    ],
    deep_dungeon: [
      'rgba(42, 20, 30, 0.42)',
      'rgba(20, 12, 18, 0.55)',
      'rgba(68, 24, 28, 0.22)',
    ],
    lost_volcano: [
      'rgba(58, 22, 16, 0.48)',
      'rgba(28, 12, 10, 0.55)',
      'rgba(124, 45, 18, 0.24)',
    ],
    frozen_valley: [
      'rgba(20, 44, 68, 0.48)',
      'rgba(12, 26, 44, 0.52)',
      'rgba(56, 130, 185, 0.22)',
    ],
    shadow_forest: [
      'rgba(34, 18, 60, 0.48)',
      'rgba(16, 10, 30, 0.56)',
      'rgba(88, 28, 135, 0.22)',
    ],
    ancestral_forest: [
      'rgba(18, 52, 38, 0.48)',
      'rgba(10, 28, 22, 0.54)',
      'rgba(16, 118, 84, 0.22)',
    ],
    celestial_temple: [
      'rgba(64, 48, 26, 0.46)',
      'rgba(32, 24, 14, 0.52)',
      'rgba(146, 104, 34, 0.24)',
    ],
  };

  for (let i = 0; i < 36; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const pr = 26 + rand() * 72;
    const col = patchColors[map.id][Math.floor(rand() * patchColors[map.id].length)];
    drawWrappedCircle(px, py, pr, col);
  }

  // 3. Irregular weathered flagstones / cobblestone slabs (no flat checkerboard!)
  const stoneCount = map.id === 'cursed_forest' ? 28 : 44;
  for (let i = 0; i < stoneCount; i++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const sw = 32 + rand() * 54;
    const sh = 24 + rand() * 44;
    const rot = (rand() - 0.5) * 0.22;

    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        const dx = sx + ox;
        const dy = sy + oy;
        if (dx + sw < -20 || dx - sw > size + 20 || dy + sh < -20 || dy - sh > size + 20) {
          continue;
        }
        ctx.save();
        ctx.translate(dx, dy);
        ctx.rotate(rot);

        // Crevice shadow
        ctx.fillStyle = 'rgba(3, 2, 7, 0.55)';
        ctx.beginPath();
        ctx.roundRect(-sw / 2 + 2, -sh / 2 + 3, sw, sh, 7);
        ctx.fill();

        // Stone slab body
        const shade = Math.floor(rand() * 14) - 7;
        ctx.fillStyle = map.groundAccent;
        ctx.beginPath();
        ctx.roundRect(-sw / 2, -sh / 2, sw, sh, 6);
        ctx.fill();

        // Subtle brightness variation
        ctx.fillStyle =
          shade >= 0
            ? `rgba(255, 255, 255, ${0.02 + shade * 0.004})`
            : `rgba(0, 0, 0, ${0.05 + Math.abs(shade) * 0.008})`;
        ctx.fill();

        // Beveled top highlight edge
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-sw / 2 + 5, -sh / 2 + 1.5);
        ctx.lineTo(sw / 2 - 5, -sh / 2 + 1.5);
        ctx.stroke();

        // Dark mortar outline
        ctx.strokeStyle = 'rgba(5, 4, 10, 0.65)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(-sw / 2, -sh / 2, sw, sh, 6);
        ctx.stroke();

        ctx.restore();
      }
    }
  }

  // 4. Cracks & ground fissures (wrapped seamlessly)
  const crackCount = 26;
  for (let i = 0; i < crackCount; i++) {
    let cx = rand() * size;
    let cy = rand() * size;
    const segs = 3 + Math.floor(rand() * 4);
    const points: Array<{ x: number; y: number }> = [{ x: cx, y: cy }];
    let angle = rand() * Math.PI * 2;
    for (let s = 0; s < segs; s++) {
      angle += (rand() - 0.5) * 1.1;
      const step = 10 + rand() * 16;
      cx += Math.cos(angle) * step;
      cy += Math.sin(angle) * step;
      points.push({ x: cx, y: cy });
    }

    const glowingCrack =
      (map.id === 'abyssal_cavern' && i % 4 === 0) ||
      (map.id === 'deep_dungeon' && i % 5 === 0) ||
      (map.id === 'eldoria_ruins' && i % 7 === 0);

    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        ctx.save();
        ctx.translate(ox, oy);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        points.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.strokeStyle = 'rgba(3, 2, 7, 0.78)';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        if (glowingCrack) {
          ctx.strokeStyle =
            map.id === 'abyssal_cavern'
              ? 'rgba(56, 189, 248, 0.36)'
              : map.id === 'deep_dungeon'
                ? 'rgba(239, 68, 68, 0.34)'
                : 'rgba(245, 158, 11, 0.28)';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  // 5. Scattered pebbles, dark grass tufts, bone flecks & subtle surface grit
  for (let i = 0; i < 150; i++) {
    const gx = rand() * size;
    const gy = rand() * size;
    const gr = 1 + rand() * 2.8;
    const bright = rand() > 0.55;
    ctx.fillStyle = bright
      ? 'rgba(255, 255, 255, 0.055)'
      : 'rgba(4, 3, 9, 0.45)';
    ctx.beginPath();
    ctx.ellipse(gx, gy, gr * 1.2, gr * 0.8, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6. Biome-specific micro-details
  if (map.id === 'cursed_forest') {
    for (let i = 0; i < 18; i++) {
      const fx = rand() * size;
      const fy = rand() * size;
      ctx.fillStyle = 'rgba(168, 85, 247, 0.28)';
      ctx.beginPath();
      ctx.arc(fx, fy, 2.2 + rand() * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (map.id === 'eldoria_ruins') {
    // Ancient subtle etched floor sigils
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.14)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) {
      const rx = 64 + rand() * (size - 128);
      const ry = 64 + rand() * (size - 128);
      ctx.beginPath();
      ctx.arc(rx, ry, 18 + rand() * 14, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (map.id === 'abyssal_cavern') {
    for (let i = 0; i < 16; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 4);
      ctx.lineTo(cx + 3, cy);
      ctx.lineTo(cx, cy + 4);
      ctx.lineTo(cx - 3, cy);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    // Dungeon ember soot & iron floor rivets
    for (let i = 0; i < 16; i++) {
      const dx = rand() * size;
      const dy = rand() * size;
      ctx.fillStyle = 'rgba(220, 38, 38, 0.2)';
      ctx.beginPath();
      ctx.arc(dx, dy, 2 + rand() * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return c;
}

export function getGroundPattern(
  ctx: CanvasRenderingContext2D,
  map: MapDefinition
): CanvasPattern | null {
  let ctxCache = groundPatternCache.get(ctx);
  if (!ctxCache) {
    ctxCache = new Map();
    groundPatternCache.set(ctx, ctxCache);
  }
  if (ctxCache.has(map.id)) {
    return ctxCache.get(map.id) ?? null;
  }

  let tile = groundTileCache.get(map.id);
  if (!tile) {
    const built = buildGroundTile(map);
    if (built) {
      tile = built;
      groundTileCache.set(map.id, built);
    }
  }

  const pattern = tile ? ctx.createPattern(tile, 'repeat') : null;
  ctxCache.set(map.id, pattern);
  return pattern;
}

// --- Renderer-side VFX & Animation Tracker (Zero impact on engine logic) ---

export interface FxSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  glow: GlowColorKey;
  life: number;
  maxLife: number;
  kind: 'spark' | 'ember' | 'smoke' | 'rune_mote';
}

export interface FxFlash {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  glow: GlowColorKey;
  life: number;
  maxLife: number;
}

export interface FxDecal {
  x: number;
  y: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
  style: 'scorch' | 'soul_ring' | 'holy_sigil';
}

export interface FxAfterimage {
  x: number;
  y: number;
  angle: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  glow: GlowColorKey;
}

interface TrackedEnemy {
  x: number;
  y: number;
  hp: number;
  radius: number;
  kind: 'monster' | 'boss';
  primaryColor: string;
  accentColor: string;
  actionTimer: number;
  attackAnim: number;
  hurtRecoil: number;
}

export class DarkoriaVisualState {
  public sparks: FxSpark[] = [];
  public flashes: FxFlash[] = [];
  public decals: FxDecal[] = [];
  public afterimages: FxAfterimage[] = [];
  public ambientMotes: AmbientMote[] = [];

  private trackedEnemies = new Map<number, TrackedEnemy>();
  private lastElapsed = 0;
  private lastSpecialCooldown = 0;
  private lastPlayerX = 0;
  private lastPlayerY = 0;
  private footstepAccum = 0;
  private motesInitialized = false;
  public specialBurstTimer = 0;

  public update(engine: DarkoriaEngine, viewW: number, viewH: number): void {
    const dt = Math.max(0, Math.min(0.05, engine.elapsedSec - this.lastElapsed));
    this.lastElapsed = engine.elapsedSec;

    const eco = isEcoPerformanceMode(engine.settings.performanceMode);
    const maxSparks = eco ? 55 : 150;

    if (!this.motesInitialized) {
      this.motesInitialized = true;
      this.lastPlayerX = engine.player.x;
      this.lastPlayerY = engine.player.y;
      const moteCount = eco ? 14 : 30;
      const glow: GlowColorKey =
        engine.map.id === 'cursed_forest'
          ? 'purple'
          : engine.map.id === 'abyssal_cavern'
            ? 'blue'
            : engine.map.id === 'eldoria_ruins'
              ? 'gold'
              : 'orange';
      for (let i = 0; i < moteCount; i++) {
        this.ambientMotes.push({
          x: engine.cameraX + (Math.random() - 0.5) * (viewW + 240),
          y: engine.cameraY + (Math.random() - 0.5) * (viewH + 240),
          vx: (Math.random() - 0.5) * 14,
          vy: -8 - Math.random() * 18,
          size: 2.2 + Math.random() * 3,
          phase: Math.random() * Math.PI * 2,
          glow,
        });
      }
    }

    // Do not advance visual timers when paused
    if (dt <= 0) return;

    if (this.specialBurstTimer > 0) {
      this.specialBurstTimer = Math.max(0, this.specialBurstTimer - dt);
    }

    // 1. Detect Hero Special Ability cast
    const p = engine.player;
    if (p.specialCooldown > this.lastSpecialCooldown + 0.5) {
      this.triggerSpecialVfx(engine, maxSparks);
    }
    this.lastSpecialCooldown = p.specialCooldown;

    // 2. Footstep dust / energy wisps while moving
    const moved = Math.hypot(p.x - this.lastPlayerX, p.y - this.lastPlayerY);
    if (moved > 1 && moved < 90) {
      this.footstepAccum += moved;
      if (this.footstepAccum >= (eco ? 46 : 30)) {
        this.footstepAccum = 0;
        if (this.sparks.length < maxSparks) {
          this.sparks.push({
            x: p.x - Math.cos(p.facingAngle) * 10 + (Math.random() - 0.5) * 8,
            y: p.y - Math.sin(p.facingAngle) * 10 + 10,
            vx: -Math.cos(p.facingAngle) * 18 + (Math.random() - 0.5) * 14,
            vy: -Math.sin(p.facingAngle) * 18 - 6,
            size: 4 + Math.random() * 3,
            color: 'rgba(148, 163, 184, 0.35)',
            glow: heroIdToGlow(engine.hero.id),
            life: 0.32,
            maxLife: 0.32,
            kind: 'smoke',
          });
        }
      }
    } else if (moved >= 90) {
      // Ryker dash afterimages!
      const steps = 4;
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        this.afterimages.push({
          x: this.lastPlayerX + (p.x - this.lastPlayerX) * t,
          y: this.lastPlayerY + (p.y - this.lastPlayerY) * t,
          angle: p.facingAngle,
          color: engine.hero.accentColor,
          life: 0.34 - s * 0.05,
          maxLife: 0.34,
        });
      }
    }
    this.lastPlayerX = p.x;
    this.lastPlayerY = p.y;

    // 3. Track enemy hits, attacks, and deaths
    const aliveIds = new Set<number>();
    for (const enemy of engine.enemies) {
      aliveIds.add(enemy.id);
      const prev = this.trackedEnemies.get(enemy.id);
      if (prev) {
        if (prev.attackAnim > 0) prev.attackAnim = Math.max(0, prev.attackAnim - dt);
        if (prev.hurtRecoil > 0) prev.hurtRecoil = Math.max(0, prev.hurtRecoil - dt);

        // Hit detection
        if (enemy.hp < prev.hp) {
          prev.hurtRecoil = 0.16;
          this.spawnHitImpact(enemy, engine, maxSparks);
        }

        // Attack detection (actionTimer reset upwards or charge active)
        if (enemy.actionTimer > prev.actionTimer + 0.5 || enemy.chargeTimer > 0) {
          prev.attackAnim = 0.32;
        }

        prev.x = enemy.x;
        prev.y = enemy.y;
        prev.hp = enemy.hp;
        prev.actionTimer = enemy.actionTimer;
      } else {
        this.trackedEnemies.set(enemy.id, {
          x: enemy.x,
          y: enemy.y,
          hp: enemy.hp,
          radius: enemy.radius,
          kind: enemy.kind,
          primaryColor: enemy.primaryColor,
          accentColor: enemy.accentColor,
          actionTimer: enemy.actionTimer,
          attackAnim: 0,
          hurtRecoil: 0,
        });
      }
    }

    // Any tracked enemy no longer alive -> spawn death burst & scorch/soul mark!
    for (const [id, dead] of this.trackedEnemies.entries()) {
      if (!aliveIds.has(id)) {
        this.spawnDeathVfx(dead, maxSparks, eco);
        this.trackedEnemies.delete(id);
      }
    }

    // 4. Advance ambient floating motes around camera
    const halfW = viewW * 0.62 + 100;
    const halfH = viewH * 0.62 + 100;
    for (const m of this.ambientMotes) {
      m.phase += dt * 2.2;
      m.x += (m.vx + Math.sin(m.phase) * 10) * dt;
      m.y += m.vy * dt;

      if (m.x < engine.cameraX - halfW) m.x += halfW * 2;
      if (m.x > engine.cameraX + halfW) m.x -= halfW * 2;
      if (m.y < engine.cameraY - halfH) m.y += halfH * 2;
      if (m.y > engine.cameraY + halfH) m.y -= halfH * 2;
    }

    // 5. Update sparks, flashes, decals, afterimages
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.92;
      s.vy *= 0.92;
      if (s.kind === 'ember') s.vy -= 26 * dt;
      if (s.life <= 0) this.sparks.splice(i, 1);
    }

    for (let i = this.flashes.length - 1; i >= 0; i--) {
      this.flashes[i].life -= dt;
      if (this.flashes[i].life <= 0) this.flashes.splice(i, 1);
    }

    for (let i = this.decals.length - 1; i >= 0; i--) {
      this.decals[i].life -= dt;
      if (this.decals[i].life <= 0) this.decals.splice(i, 1);
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
    }
  }

  public getEnemyAnimState(id: number): { attackAnim: number; hurtRecoil: number } {
    const tr = this.trackedEnemies.get(id);
    return tr
      ? { attackAnim: tr.attackAnim, hurtRecoil: tr.hurtRecoil }
      : { attackAnim: 0, hurtRecoil: 0 };
  }

  private spawnHitImpact(
    enemy: EnemyEntity,
    engine: DarkoriaEngine,
    maxSparks: number
  ): void {
    const glow = heroIdToGlow(engine.hero.id);
    if (this.flashes.length < 24) {
      this.flashes.push({
        x: enemy.x,
        y: enemy.y,
        radius: enemy.radius * 0.6,
        maxRadius: enemy.radius * 2.1,
        glow,
        life: 0.16,
        maxLife: 0.16,
      });
    }

    const sparkCount = enemy.kind === 'boss' ? 8 : 5;
    for (let i = 0; i < sparkCount; i++) {
      if (this.sparks.length >= maxSparks) break;
      const a = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 190;
      this.sparks.push({
        x: enemy.x,
        y: enemy.y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.2 + Math.random() * 2.8,
        color: i % 2 === 0 ? '#FEF3C7' : engine.hero.accentColor,
        glow,
        life: 0.2 + Math.random() * 0.16,
        maxLife: 0.36,
        kind: 'spark',
      });
    }
  }

  private spawnDeathVfx(
    dead: TrackedEnemy,
    maxSparks: number,
    eco: boolean
  ): void {
    const isBoss = dead.kind === 'boss';
    const glow: GlowColorKey = isBoss ? 'gold' : 'purple';

    if (this.decals.length < (eco ? 14 : 28)) {
      this.decals.push({
        x: dead.x,
        y: dead.y,
        radius: isBoss ? dead.radius * 1.9 : dead.radius * 1.25,
        color: isBoss ? '#F59E0B' : dead.accentColor,
        life: isBoss ? 2.8 : 1.35,
        maxLife: isBoss ? 2.8 : 1.35,
        style: isBoss ? 'holy_sigil' : 'soul_ring',
      });
    }

    if (this.flashes.length < 28) {
      this.flashes.push({
        x: dead.x,
        y: dead.y,
        radius: dead.radius * 0.5,
        maxRadius: isBoss ? dead.radius * 4.2 : dead.radius * 2.6,
        glow: isBoss ? 'orange' : 'purple',
        life: isBoss ? 0.55 : 0.28,
        maxLife: isBoss ? 0.55 : 0.28,
      });
    }

    const count = isBoss ? (eco ? 18 : 34) : eco ? 6 : 12;
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= maxSparks) break;
      const a = Math.random() * Math.PI * 2;
      const spd = (isBoss ? 120 : 65) + Math.random() * (isBoss ? 220 : 140);
      this.sparks.push({
        x: dead.x + (Math.random() - 0.5) * dead.radius * 0.6,
        y: dead.y + (Math.random() - 0.5) * dead.radius * 0.6,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: isBoss ? 4.5 + Math.random() * 4 : 2.6 + Math.random() * 3.2,
        color: i % 3 === 0 ? '#FDE68A' : dead.accentColor,
        glow,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        kind: i % 2 === 0 ? 'ember' : 'smoke',
      });
    }
  }

  private triggerSpecialVfx(engine: DarkoriaEngine, maxSparks: number): void {
    const p = engine.player;
    const glow = heroIdToGlow(engine.hero.id);
    this.specialBurstTimer = 0.65;

    this.flashes.push({
      x: p.x,
      y: p.y,
      radius: 30,
      maxRadius: 230,
      glow,
      life: 0.45,
      maxLife: 0.45,
    });

    this.decals.push({
      x: p.x,
      y: p.y,
      radius: 135,
      color: engine.hero.accentColor,
      life: 1.5,
      maxLife: 1.5,
      style: engine.hero.id === 'theron' ? 'holy_sigil' : 'scorch',
    });

    const burstCount = isEcoPerformanceMode(engine.settings.performanceMode) ? 14 : 28;
    for (let i = 0; i < burstCount; i++) {
      if (this.sparks.length >= maxSparks) break;
      const a = (Math.PI * 2 * i) / burstCount + (Math.random() - 0.5) * 0.2;
      const spd = 140 + Math.random() * 220;
      this.sparks.push({
        x: p.x + Math.cos(a) * 18,
        y: p.y + Math.sin(a) * 18,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 3.5 + Math.random() * 4,
        color: i % 2 === 0 ? engine.hero.accentColor : engine.hero.secondaryColor,
        glow,
        life: 0.38 + Math.random() * 0.28,
        maxLife: 0.66,
        kind: 'ember',
      });
    }
  }
}

const visualStateMap = new WeakMap<DarkoriaEngine, DarkoriaVisualState>();

export function getVisualState(engine: DarkoriaEngine): DarkoriaVisualState {
  let st = visualStateMap.get(engine);
  if (!st) {
    st = new DarkoriaVisualState();
    visualStateMap.set(engine, st);
  }
  return st;
}
