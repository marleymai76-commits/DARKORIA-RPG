import { HeroId } from '../types/game';
import { isDragonOnlyEnemy } from '../data/autonomousDragon';
import { isEcoPerformanceMode } from './three/webglCapability';
import {
  DarkoriaEngine,
  EnemyEntity,
  Obstacle,
  PickupEntity,
  ProjectileEntity,
} from './engine';
import {
  DarkoriaVisualState,
  drawGlowStamp,
  getGroundPattern,
  getVisualState,
  GlowColorKey,
  heroIdToGlow,
} from './visuals';

export function renderDarkoriaFrame(
  ctx: CanvasRenderingContext2D,
  engine: DarkoriaEngine,
  width: number,
  height: number,
  showMinimap = true
): void {
  const visuals = getVisualState(engine);
  visuals.update(engine, width, height);
  const eco = isEcoPerformanceMode(engine.settings.performanceMode);

  ctx.save();

  ctx.fillStyle = '#050409';
  ctx.fillRect(0, 0, width, height);

  let shakeX = 0;
  let shakeY = 0;
  if (engine.shakeTime > 0) {
    shakeX = (Math.random() - 0.5) * engine.shakeIntensity * 2;
    shakeY = (Math.random() - 0.5) * engine.shakeIntensity * 2;
  }

  const camLeft = engine.cameraX - width / 2 + shakeX;
  const camTop = engine.cameraY - height / 2 + shakeY;

  ctx.translate(-camLeft, -camTop);

  // 1. Rich Pre-baked Dark Fantasy Ground + Arena Architecture + Central Runic Seal
  drawArenaGround(ctx, engine, camLeft, camTop, width, height);

  // 2. Lingering ground combat decals (scorch marks, soul rings, holy sigils)
  drawDecals(ctx, visuals, camLeft, camTop, width, height);

  // 3. Boss Telegraph Danger Zones with glowing warning contours
  drawTelegraphs(ctx, engine);

  // 4. Subtle Arcane Hero Attack Range Ring
  drawRangeRing(ctx, engine);

  // 5. Pickups (XP Crystals, Coins, Health Orbs with soft glow halos)
  for (const item of engine.pickups) {
    if (isOffScreen(item.x, item.y, 48, camLeft, camTop, width, height)) continue;
    drawPickup(ctx, item, engine.elapsedSec, eco);
  }

  // 6. Depth-sorted Obstacles, Enemies, Bosses, and Player (true top-down 2.5D overlap!)
  const renderables: Array<{ y: number; draw: () => void }> = [];

  for (const obs of engine.obstacles) {
    if (isOffScreen(obs.x, obs.y, obs.radius + 70, camLeft, camTop, width, height)) continue;
    renderables.push({
      y: obs.y,
      draw: () => drawObstacle(ctx, obs, engine, eco),
    });
  }

  for (const enemy of engine.enemies) {
    if (isOffScreen(enemy.x, enemy.y, enemy.radius + 75, camLeft, camTop, width, height)) continue;
    const anim = visuals.getEnemyAnimState(enemy.id);
    renderables.push({
      y: enemy.y,
      draw: () => {
        if (enemy.kind === 'boss') {
          drawBoss(ctx, enemy, engine.elapsedSec, anim.attackAnim, anim.hurtRecoil);
        } else {
          drawMonster(ctx, enemy, engine.elapsedSec, anim.attackAnim, anim.hurtRecoil);
        }
      },
    });
  }

  // Dash afterimages beneath hero
  for (const ghost of visuals.afterimages) {
    drawHeroAfterimage(ctx, ghost);
  }

  renderables.push({
    y: engine.player.y,
    draw: () => drawHero(ctx, engine, visuals),
  });

  renderables.sort((a, b) => a.y - b.y);
  for (const item of renderables) {
    item.draw();
  }

  // 7. Multi-layered Slash Arcs & Shockwave Rings
  drawSlashesAndRings(ctx, engine);

  // 8. Projectiles with luminous trails
  for (const proj of engine.projectiles) {
    if (isOffScreen(proj.x, proj.y, 44, camLeft, camTop, width, height)) continue;
    drawProjectile(ctx, proj, eco);
  }

  // 9. Engine Particles + Renderer High-Craft Combat Sparks/Embers/Smoke
  drawAllParticles(ctx, engine, visuals, camLeft, camTop, width, height, eco);

  // 10. Dynamic Additive Impact & Spell Light Flashes
  for (const fl of visuals.flashes) {
    const progress = 1 - fl.life / fl.maxLife;
    const r = fl.radius + (fl.maxRadius - fl.radius) * progress;
    const alpha = Math.max(0, (fl.life / fl.maxLife) * 0.72);
    drawGlowStamp(ctx, fl.glow, fl.x, fl.y, r, alpha);
  }

  // 11. Atmospheric Floating Spores / Embers / Arcane Motes
  drawAmbientMotes(ctx, visuals, engine.elapsedSec);

  // 12. Crisp Floating Combat Numbers (compact)
  const visibleFloating =
    engine.floatingTexts.length > 26
      ? engine.floatingTexts.slice(-26)
      : engine.floatingTexts;
  for (const ft of visibleFloating) {
    const t = ft.life / ft.maxLife;
    const alpha = Math.min(0.92, t * 1.4);
    const popScale = t > 0.82 ? 1 + (t - 0.82) * 1.15 : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `700 ${Math.round(11 * Math.min(1.18, ft.scale) * popScale)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#07050C';
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  ctx.restore();

  // 13. Dark Fantasy Atmospheric Lighting Vignette + Subtle Color Grade
  drawAtmosphericOverlay(ctx, engine, width, height);

  // 14. Modernized Dark Fantasy Minimap Radar
  if (showMinimap) {
    drawMinimap(ctx, engine, width, height);
  }
}

export function renderFallbackMinimap(
  ctx: CanvasRenderingContext2D,
  engine: DarkoriaEngine,
  size: number
): void {
  ctx.clearRect(0, 0, size, size);
  const scale = size / engine.worldSize;
  ctx.save();
  ctx.fillStyle = engine.map.groundBase;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(147, 51, 234, 0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  for (const e of engine.enemies) {
    ctx.fillStyle = e.kind === 'boss' ? '#F59E0B' : isDragonOnlyEnemy(e) ? '#C084FC' : '#EF4444';
    ctx.beginPath();
    ctx.arc(e.x * scale, e.y * scale, e.kind === 'boss' ? 3.5 : 1.9, 0, Math.PI * 2);
    ctx.fill();
  }

  if (engine.dragonEggPickup?.manifested && !engine.dragonEggPickup.collected) {
    const ax = engine.dragonEggPickup.x * scale, ay = engine.dragonEggPickup.y * scale;
    ctx.strokeStyle = '#FDE047'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ax, ay, 7 + Math.sin(engine.elapsedSec * 7) * 2, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#F59E0B'; ctx.beginPath(); ctx.ellipse(ax, ay, 4.2, 5.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.font = '800 8px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(7,5,14,0.94)';
    const lx = Math.max(16, Math.min(size - 16, ax)), ly = ay + 9 > size - 10 ? ay - 18 : ay + 9;
    ctx.strokeText('ALTAR', lx, ly); ctx.fillStyle = '#FDE047'; ctx.fillText('ALTAR', lx, ly);
  }
  ctx.fillStyle = '#FDE047';
  ctx.beginPath();
  ctx.arc(engine.player.x * scale, engine.player.y * scale, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function isOffScreen(
  x: number,
  y: number,
  pad: number,
  left: number,
  top: number,
  w: number,
  h: number
): boolean {
  return x < left - pad || x > left + w + pad || y < top - pad || y > top + h + pad;
}

function drawArenaGround(
  ctx: CanvasRenderingContext2D,
  engine: DarkoriaEngine,
  camLeft: number,
  camTop: number,
  width: number,
  height: number
): void {
  const { map, worldSize } = engine;
  const x0 = Math.max(0, camLeft - 16);
  const y0 = Math.max(0, camTop - 16);
  const x1 = Math.min(worldSize, camLeft + width + 16);
  const y1 = Math.min(worldSize, camTop + height + 16);

  // Stamp pre-baked procedural stone/soil/moss/crack texture in 1 GPU call
  const pattern = getGroundPattern(ctx, map);
  ctx.fillStyle = pattern ?? map.groundBase;
  ctx.fillRect(x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0));

  // Subtle radial warm/arcane lighting pool at arena center
  const c = worldSize / 2;
  if (!isOffScreen(c, c, 280, camLeft, camTop, width, height)) {
    const centerGlow: GlowColorKey =
      map.id === 'cursed_forest'
        ? 'purple'
        : map.id === 'eldoria_ruins'
          ? 'gold'
          : map.id === 'abyssal_cavern'
            ? 'blue'
            : 'crimson';
    drawGlowStamp(ctx, centerGlow, c, c, 220, 0.24 + Math.sin(engine.elapsedSec * 2) * 0.04);

    // Ornate Rotating Central Runic Seal
    ctx.save();
    ctx.translate(c, c);
    ctx.strokeStyle = map.ambientGlow;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 158, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 126, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate(engine.elapsedSec * 0.14);
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 126, Math.sin(a) * 126);
      ctx.lineTo(Math.cos(a) * 158, Math.sin(a) * 158);
      ctx.stroke();
    }

    ctx.rotate(-engine.elapsedSec * 0.28);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6;
      const rx = Math.cos(a) * 92;
      const ry = Math.sin(a) * 92;
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  // Fortress Stone Perimeter Walls + Inner Shadow Rim
  ctx.save();
  ctx.strokeStyle = '#040308';
  ctx.lineWidth = 32;
  ctx.strokeRect(4, 4, worldSize - 8, worldSize - 8);

  ctx.strokeStyle = '#1E182B';
  ctx.lineWidth = 18;
  ctx.strokeRect(14, 14, worldSize - 28, worldSize - 28);

  ctx.strokeStyle = map.obstacleSecondary;
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 22, worldSize - 44, worldSize - 44);

  // Wall buttress blocks along visible perimeter
  ctx.fillStyle = '#2B223D';
  ctx.strokeStyle = '#07050C';
  ctx.lineWidth = 2;
  const step = 160;
  for (let p = 80; p < worldSize; p += step) {
    if (!isOffScreen(p, 16, 40, camLeft, camTop, width, height)) {
      ctx.fillRect(p - 16, 4, 32, 22);
      ctx.strokeRect(p - 16, 4, 32, 22);
    }
    if (!isOffScreen(p, worldSize - 16, 40, camLeft, camTop, width, height)) {
      ctx.fillRect(p - 16, worldSize - 26, 32, 22);
      ctx.strokeRect(p - 16, worldSize - 26, 32, 22);
    }
    if (!isOffScreen(16, p, 40, camLeft, camTop, width, height)) {
      ctx.fillRect(4, p - 16, 22, 32);
      ctx.strokeRect(4, p - 16, 22, 32);
    }
    if (!isOffScreen(worldSize - 16, p, 40, camLeft, camTop, width, height)) {
      ctx.fillRect(worldSize - 26, p - 16, 22, 32);
      ctx.strokeRect(worldSize - 26, p - 16, 22, 32);
    }
  }
  ctx.restore();
}

function drawDecals(
  ctx: CanvasRenderingContext2D,
  visuals: DarkoriaVisualState,
  camLeft: number,
  camTop: number,
  width: number,
  height: number
): void {
  for (const d of visuals.decals) {
    if (isOffScreen(d.x, d.y, d.radius + 20, camLeft, camTop, width, height)) continue;
    const alpha = Math.max(0, d.life / d.maxLife);
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.globalAlpha = alpha * 0.55;

    if (d.style === 'scorch') {
      ctx.fillStyle = '#08050D';
      ctx.beginPath();
      ctx.arc(0, 0, d.radius * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius * 0.86, 0, Math.PI * 2);
      ctx.stroke();
    } else if (d.style === 'holy_sigil') {
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius * 0.9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, d.radius * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(10, 6, 18, 0.7)';
      ctx.beginPath();
      ctx.arc(0, 0, d.radius * 0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius * (1.2 - alpha * 0.3), 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }
}

function drawRangeRing(ctx: CanvasRenderingContext2D, engine: DarkoriaEngine): void {
  const p = engine.player;
  const pulse = 0.22 + Math.sin(engine.elapsedSec * 3) * 0.05;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(engine.elapsedSec * 0.18);
  ctx.strokeStyle = engine.hero.accentColor;
  ctx.globalAlpha = pulse;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([10, 12]);
  ctx.beginPath();
  ctx.arc(0, 0, p.range, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawObstacle(
  ctx: CanvasRenderingContext2D,
  obs: Obstacle,
  engine: DarkoriaEngine,
  eco: boolean
): void {
  const style = engine.map.obstacleStyle;
  ctx.save();
  ctx.translate(obs.x, obs.y);

  // Soft directional ambient shadow cast south-east
  ctx.fillStyle = 'rgba(3, 2, 7, 0.58)';
  ctx.beginPath();
  ctx.ellipse(8, 12, obs.radius * 1.15, obs.radius * 0.84, 0.12, 0, Math.PI * 2);
  ctx.fill();

  if (style === 'forest') {
    // Gnarled roots radiating beneath canopy
    ctx.strokeStyle = '#181022';
    ctx.lineWidth = 4.5;
    for (let r = 0; r < 5; r++) {
      const a = (Math.PI * 2 * r) / 5 + obs.variant;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (obs.radius + 9), Math.sin(a) * (obs.radius + 7));
      ctx.stroke();
    }

    // Layered dark cursed foliage canopy
    ctx.fillStyle = '#191126';
    ctx.strokeStyle = '#07050C';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * 2 * i) / 10;
      const rad = obs.radius * (i % 2 === 0 ? 1.06 : 0.88);
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner mid-tone canopy highlight
    ctx.fillStyle = '#2A1940';
    ctx.beginPath();
    ctx.arc(-obs.radius * 0.18, -obs.radius * 0.2, obs.radius * 0.64, 0, Math.PI * 2);
    ctx.fill();

    // Rim moonlight arc
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.24)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-obs.radius * 0.14, -obs.radius * 0.16, obs.radius * 0.56, -2.5, -0.5);
    ctx.stroke();

    // Glowing bioluminescent purple fungi cluster
    const pulse = 0.85 + Math.sin(engine.elapsedSec * 3.5 + obs.variant * 2) * 0.15;
    ctx.fillStyle = '#A855F7';
    ctx.beginPath();
    ctx.arc(obs.radius * 0.34, obs.radius * 0.18, 5.5 * pulse, 0, Math.PI * 2);
    ctx.arc(obs.radius * 0.12, obs.radius * 0.36, 3.6 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F3E8FF';
    ctx.beginPath();
    ctx.arc(obs.radius * 0.33, obs.radius * 0.16, 2.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'cavern') {
    // Jagged dark basalt boulder + faceted glowing arcane crystal spire
    ctx.fillStyle = '#141D30';
    ctx.strokeStyle = '#050811';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8 + obs.variant * 0.4;
      const rad = obs.radius * (i % 2 === 0 ? 1.06 : 0.8);
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rock facet highlight
    ctx.fillStyle = '#22314F';
    ctx.beginPath();
    ctx.moveTo(-obs.radius * 0.65, -obs.radius * 0.2);
    ctx.lineTo(0, -obs.radius * 0.72);
    ctx.lineTo(obs.radius * 0.3, -obs.radius * 0.1);
    ctx.closePath();
    ctx.fill();

    // Glowing crystal cluster
    ctx.fillStyle = '#0EA5E9';
    ctx.strokeStyle = '#082F49';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -obs.radius * 0.72);
    ctx.lineTo(obs.radius * 0.34, -obs.radius * 0.05);
    ctx.lineTo(0, obs.radius * 0.42);
    ctx.lineTo(-obs.radius * 0.32, -obs.radius * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#BAE6FD';
    ctx.beginPath();
    ctx.moveTo(0, -obs.radius * 0.62);
    ctx.lineTo(obs.radius * 0.12, -obs.radius * 0.05);
    ctx.lineTo(0, obs.radius * 0.24);
    ctx.lineTo(-obs.radius * 0.1, -obs.radius * 0.05);
    ctx.closePath();
    ctx.fill();
  } else if (style === 'ruins') {
    // Cracked marble Eldoria pillar base + engraved golden runic cap
    ctx.fillStyle = '#292238';
    ctx.strokeStyle = '#08060D';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, obs.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Stepped inner column
    ctx.fillStyle = '#3B3250';
    ctx.beginPath();
    ctx.arc(-2, -3, obs.radius * 0.78, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cracks on pillar top
    ctx.strokeStyle = '#15101F';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-obs.radius * 0.45, -obs.radius * 0.3);
    ctx.lineTo(0, -2);
    ctx.lineTo(obs.radius * 0.4, obs.radius * 0.22);
    ctx.stroke();

    // Glowing golden rune ring
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(-2, -3, obs.radius * 0.46, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Dungeon forged iron brazier with layered animated flame
    ctx.fillStyle = '#24141D';
    ctx.strokeStyle = '#070408';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, obs.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Iron rim spikes
    ctx.fillStyle = '#4A2B3A';
    for (let k = 0; k < 6; k++) {
      const a = (Math.PI * 2 * k) / 6;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (obs.radius - 3), Math.sin(a) * (obs.radius - 3), 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Coal pit
    ctx.fillStyle = '#12080C';
    ctx.beginPath();
    ctx.arc(0, 0, obs.radius * 0.68, 0, Math.PI * 2);
    ctx.fill();

    const flick = 0.88 + Math.sin(engine.elapsedSec * 11 + obs.variant * 3) * 0.14;
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(0, -1, obs.radius * 0.52 * flick, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.arc(0, -2, obs.radius * 0.34 * flick, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(0, -3, obs.radius * 0.16 * flick, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // Volumetric additive light pool cast by glowing environmental objects
  if (!eco || obs.variant === 0) {
    if (style === 'forest') {
      drawGlowStamp(
        ctx,
        'purple',
        obs.x + obs.radius * 0.3,
        obs.y + obs.radius * 0.18,
        obs.radius * 1.9,
        0.26
      );
    } else if (style === 'cavern') {
      drawGlowStamp(ctx, 'blue', obs.x, obs.y - 4, obs.radius * 2.3, 0.34);
    } else if (style === 'ruins') {
      drawGlowStamp(ctx, 'gold', obs.x, obs.y - 3, obs.radius * 1.9, 0.24);
    } else {
      const flickerAlpha = 0.36 + Math.sin(engine.elapsedSec * 11 + obs.variant * 2) * 0.08;
      drawGlowStamp(ctx, 'orange', obs.x, obs.y - 2, obs.radius * 2.9, flickerAlpha);
    }
  }
}

function drawHeroAfterimage(
  ctx: CanvasRenderingContext2D,
  ghost: { x: number; y: number; angle: number; color: string; life: number; maxLife: number }
): void {
  const alpha = Math.max(0, (ghost.life / ghost.maxLife) * 0.45);
  ctx.save();
  ctx.translate(ghost.x, ghost.y);
  ctx.rotate(ghost.angle);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = ghost.color;
  ctx.beginPath();
  ctx.ellipse(0, 0, 17, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHero(
  ctx: CanvasRenderingContext2D,
  engine: DarkoriaEngine,
  visuals: DarkoriaVisualState
): void {
  const p = engine.player;
  const hero = engine.hero;
  const isMoving = Math.hypot(p.vx, p.vy) > 10;
  const stride = isMoving ? Math.sin(p.walkPhase) : 0;
  const bob = isMoving ? Math.abs(Math.sin(p.walkPhase)) * -3.5 : Math.sin(engine.elapsedSec * 3.2) * 1.2;
  const breathe = isMoving ? 1 : 1 + Math.sin(engine.elapsedSec * 3.2) * 0.02;

  // Dynamic subtle lantern/hero aura lighting the ground around the character
  drawGlowStamp(
    ctx,
    heroIdToGlow(hero.id),
    p.x,
    p.y,
    visuals.specialBurstTimer > 0 ? 155 : 92,
    visuals.specialBurstTimer > 0 ? 0.42 : 0.2
  );

  ctx.save();
  ctx.translate(p.x, p.y);

  // Layered soft drop shadow
  ctx.fillStyle = 'rgba(4, 2, 9, 0.58)';
  ctx.beginPath();
  ctx.ellipse(2, 16, 21, 11.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Active shield / holy invulnerability dome
  if (p.shieldTimer > 0 || p.invulnerableTimer > 0) {
    const pulse = 1 + Math.sin(engine.elapsedSec * 12) * 0.05;
    ctx.save();
    ctx.rotate(engine.elapsedSec * 1.8);
    ctx.strokeStyle = p.invulnerableTimer > 0 ? '#FEF08A' : '#F59E0B';
    ctx.fillStyle =
      p.invulnerableTimer > 0
        ? 'rgba(253, 230, 138, 0.16)'
        : 'rgba(245, 158, 11, 0.12)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, (p.radius + 13) * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, (p.radius + 17) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.translate(0, bob);
  ctx.scale(breathe, 2 - breathe);
  ctx.rotate(p.facingAngle);

  // Animated striding boots underneath body
  ctx.fillStyle = '#14111E';
  ctx.strokeStyle = '#07050B';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(stride * 7, -8, 6.5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-stride * 7, 8, 6.5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Flowing multi-layered dark fantasy cloak with forged gold trim
  const flutter = Math.sin(p.walkPhase * 1.1 + engine.elapsedSec * 4) * 3.5;
  ctx.fillStyle = hero.accentColor;
  ctx.strokeStyle = '#07050B';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-4, -14);
  ctx.quadraticCurveTo(-18, -14 + flutter * 0.4, -27, -10 + flutter);
  ctx.lineTo(-24, 0);
  ctx.lineTo(-27, 10 - flutter);
  ctx.quadraticCurveTo(-18, 14 - flutter * 0.4, -4, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gold cloak trim
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-25, -9 + flutter);
  ctx.lineTo(-22, 0);
  ctx.lineTo(-25, 9 - flutter);
  ctx.stroke();

  // Detailed Weapon with Swing Animation & Luminous Energy Glow
  const swingProgress =
    p.swingAnimTimer > 0 ? 1 - p.swingAnimTimer / 0.22 : 0;
  const swingAngleOffset =
    p.swingAnimTimer > 0
      ? -0.95 + Math.sin(swingProgress * Math.PI) * 2.1
      : Math.sin(engine.elapsedSec * 3.5) * 0.06;

  ctx.save();
  ctx.rotate(swingAngleOffset);
  drawHeroWeapon(ctx, hero.id, p.swingAnimTimer > 0, engine.elapsedSec);
  ctx.restore();

  // Armored Torso with metallic shading
  const torsoColor =
    p.hitFlashTimer > 0
      ? '#FFFFFF'
      : hero.id === 'theron'
        ? '#2B2740'
        : hero.id === 'morvan'
          ? '#1E1533'
          : '#272338';
  ctx.fillStyle = torsoColor;
  ctx.strokeStyle = '#07050C';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 0, 15.5, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Chestplate gold/steel breastplate highlight
  if (p.hitFlashTimer <= 0) {
    ctx.fillStyle = hero.id === 'theron' ? '#F59E0B' : '#475569';
    ctx.beginPath();
    ctx.ellipse(4, 0, 7.5, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(8, 0);
    ctx.lineTo(0, 7);
    ctx.stroke();
  }

  // Ornate Shoulder Pauldrons with metallic specular shine
  for (const side of [-1, 1]) {
    ctx.fillStyle = p.hitFlashTimer > 0 ? '#FFFFFF' : '#332C4A';
    ctx.strokeStyle = '#07050C';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(-1, side * 15, 8, 6.8, side * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = hero.secondaryColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-1, side * 15, 5.2, side > 0 ? 0.2 : -2.6, side > 0 ? 2.6 : -0.2);
    ctx.stroke();
  }

  // Hero Head / Helmet / Hood
  const headFill =
    p.hitFlashTimer > 0
      ? '#FFFFFF'
      : hero.id === 'morvan'
        ? '#1A112A'
        : hero.id === 'lunara'
          ? '#4C1D95'
          : hero.id === 'ryker'
            ? '#18181F'
            : '#E5BC9B';
  ctx.fillStyle = headFill;
  ctx.strokeStyle = '#07050C';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(3.5, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Hair / Hood rim / Paladin crown detail
  if (p.hitFlashTimer <= 0) {
    if (hero.id === 'kael' || hero.id === 'theron') {
      ctx.fillStyle = hero.id === 'kael' ? '#1E1B26' : '#5C3A21';
      ctx.beginPath();
      ctx.arc(1, 0, 10.2, Math.PI * 0.45, Math.PI * 1.55);
      ctx.fill();
      if (hero.id === 'theron') {
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(3.5, 0, 9.5, -1.1, 1.1);
        ctx.stroke();
      }
    } else if (hero.id === 'lunara' || hero.id === 'morvan') {
      ctx.strokeStyle = hero.id === 'lunara' ? '#F59E0B' : '#9333EA';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(3.5, 0, 10.6, -1.5, 1.5);
      ctx.stroke();
    } else if (hero.id === 'ryker') {
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(6, -7, 4, 14);
    }
  }

  // Expressive glowing eyes
  ctx.fillStyle =
    hero.id === 'morvan'
      ? '#E9D5FF'
      : hero.id === 'lunara'
        ? '#38BDF8'
        : hero.id === 'ryker'
          ? '#FBBF24'
          : '#FFFFFF';
  ctx.beginPath();
  ctx.arc(9.8, -3.6, 2.3, 0, Math.PI * 2);
  ctx.arc(9.8, 3.6, 2.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Sleek World-Space Health Bar beneath Hero
  const barW = 50;
  const barH = 5.5;
  const ratio = Math.max(0, Math.min(1, p.hp / p.maxHp));
  ctx.save();
  ctx.fillStyle = 'rgba(7, 5, 12, 0.88)';
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(p.x - barW / 2 - 1, p.y + 27, barW + 2, barH + 2, 3);
  ctx.fill();
  ctx.stroke();

  const barGrad = ctx.createLinearGradient(p.x - barW / 2, 0, p.x + barW / 2, 0);
  if (ratio > 0.45) {
    barGrad.addColorStop(0, '#16A34A');
    barGrad.addColorStop(1, '#4ADE80');
  } else if (ratio > 0.22) {
    barGrad.addColorStop(0, '#D97706');
    barGrad.addColorStop(1, '#FBBF24');
  } else {
    barGrad.addColorStop(0, '#B91C1C');
    barGrad.addColorStop(1, '#F87171');
  }
  ctx.fillStyle = barGrad;
  ctx.beginPath();
  ctx.roundRect(p.x - barW / 2, p.y + 28, Math.max(0, barW * ratio), barH, 2.5);
  ctx.fill();
  ctx.restore();
}

function drawHeroWeapon(
  ctx: CanvasRenderingContext2D,
  heroId: HeroId,
  attacking: boolean,
  elapsedSec: number
): void {
  const glowPulse = attacking ? 0.95 : 0.45 + Math.sin(elapsedSec * 5) * 0.12;

  if (heroId === 'kael') {
    // Runic Greatsword with beveled metallic blade + glowing blue-gold runes
    ctx.save();
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#07050C';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(10, -5);
    ctx.lineTo(38, -4);
    ctx.lineTo(46, 0);
    ctx.lineTo(38, 4);
    ctx.lineTo(10, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bright beveled blade edge
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(12, -3.5);
    ctx.lineTo(38, -2.8);
    ctx.lineTo(43.5, 0);
    ctx.lineTo(12, 0);
    ctx.closePath();
    ctx.fill();

    // Glowing arcane rune fuller down center of sword
    ctx.strokeStyle = attacking ? '#FEF08A' : '#38BDF8';
    ctx.lineWidth = attacking ? 2.6 : 1.8;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(36, 0);
    ctx.stroke();

    // Forged Gold Crossguard + Pommel
    ctx.fillStyle = '#F59E0B';
    ctx.strokeStyle = '#07050C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(7, -11.5, 5.5, 23, 2);
    ctx.fill();
    ctx.stroke();

    // Luminous weapon tip halo
    drawGlowStamp(ctx, attacking ? 'gold' : 'blue', 34, 0, attacking ? 26 : 16, glowPulse * 0.65);
    ctx.restore();
  } else if (heroId === 'lunara') {
    // Ornate Arcane Bow with glowing energy bowstring & notched blue arrow
    ctx.save();
    ctx.strokeStyle = '#1E1B4B';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(10, 0, 19, -1.15, 1.15);
    ctx.stroke();

    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(10, 0, 19, -1.1, 1.1);
    ctx.stroke();

    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(18, -17);
    ctx.lineTo(attacking ? 12 : 16, 0);
    ctx.lineTo(18, 17);
    ctx.stroke();

    // Glowing notched arrow
    ctx.strokeStyle = '#BAE6FD';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(34, 0);
    ctx.stroke();
    drawGlowStamp(ctx, 'blue', 28, 0, attacking ? 24 : 15, glowPulse * 0.7);
    ctx.restore();
  } else if (heroId === 'morvan') {
    // Twisted Obsidian Warlock Staff with floating pulsing violet crystal
    ctx.save();
    ctx.strokeStyle = '#09070F';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(4, 13);
    ctx.lineTo(31, 13);
    ctx.stroke();

    ctx.strokeStyle = '#4C1D95';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(4, 13);
    ctx.lineTo(31, 13);
    ctx.stroke();

    // Staff claw cradle + glowing shadow crystal
    ctx.fillStyle = '#C084FC';
    ctx.strokeStyle = '#07050C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(34, 13, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FAF5FF';
    ctx.beginPath();
    ctx.arc(35.5, 11.5, 2.8, 0, Math.PI * 2);
    ctx.fill();

    drawGlowStamp(ctx, 'purple', 34, 13, attacking ? 28 : 19, glowPulse * 0.8);
    ctx.restore();
  } else if (heroId === 'ryker') {
    // Twin Crimson-Enchanted Assassin Daggers with burning edges
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.fillStyle = '#DC2626';
      ctx.strokeStyle = '#07050C';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(11, side * 14);
      ctx.lineTo(34, side * 9);
      ctx.lineTo(14, side * 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FECACA';
      ctx.beginPath();
      ctx.moveTo(16, side * 11.5);
      ctx.lineTo(31, side * 9);
      ctx.lineTo(16, side * 8);
      ctx.closePath();
      ctx.fill();
      drawGlowStamp(ctx, 'crimson', 26, side * 9.5, attacking ? 20 : 12, glowPulse * 0.65);
      ctx.restore();
    }
  } else {
    // Theron's Radiant Golden Warhammer + Lion-Crested Kite Shield
    ctx.save();
    ctx.fillStyle = '#78350F';
    ctx.strokeStyle = '#07050C';
    ctx.lineWidth = 2;
    ctx.fillRect(8, 10, 21, 4.5);
    ctx.strokeRect(8, 10, 21, 4.5);

    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.roundRect(24, 1, 14, 22, 3.5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(28, 4, 6, 16);
    drawGlowStamp(ctx, 'gold', 31, 12, attacking ? 28 : 18, glowPulse * 0.75);

    // Gilded Kite Shield
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(10, -15, 13, -Math.PI * 0.7, Math.PI * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.arc(13, -15, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawMonster(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  elapsedSec: number,
  attackAnim: number,
  hurtRecoil: number
): void {
  const bob = Math.sin(e.walkPhase) * 2.4;
  const lungeScaleX = 1 + attackAnim * 0.55 - hurtRecoil * 0.45;
  const lungeScaleY = 1 - attackAnim * 0.25 + hurtRecoil * 0.45;

  if (isDragonOnlyEnemy(e)) {
    ctx.save();
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(7,5,14,0.94)';
    const labelY = e.y - e.radius - 16 + Math.sin(elapsedSec * 5 + e.id) * 2;
    ctx.strokeText('◆ SÓ O DRAGÃO', e.x, labelY);
    ctx.fillStyle = '#E9D5FF';
    ctx.fillText('◆ SÓ O DRAGÃO', e.x, labelY);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(e.x, e.y);

  // Soft shadow beneath monster
  ctx.fillStyle = 'rgba(3, 2, 7, 0.52)';
  ctx.beginPath();
  ctx.ellipse(2, e.radius * 0.72, e.radius * 0.96, e.radius * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, bob);
  ctx.rotate(e.facingAngle);
  ctx.scale(lungeScaleX, lungeScaleY);

  const isHit = e.hitFlashTimer > 0;
  const fill = isHit ? '#FFFFFF' : e.primaryColor;
  ctx.strokeStyle = '#07050C';
  ctx.lineWidth = 2.6;

  if (e.monsterType === 'giant_spider') {
    // 8 articulated bent legs animating in gait
    ctx.strokeStyle = '#140C24';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let s = -1; s <= 1; s += 2) {
      for (let l = 0; l < 4; l++) {
        const swing = Math.sin(e.walkPhase * 1.3 + l * 1.4 + (s > 0 ? Math.PI : 0)) * 0.22;
        const a1 = (l - 1.5) * 0.45 + swing;
        const midX = Math.cos(a1) * (e.radius * 0.85);
        const midY = s * (e.radius * 0.72);
        const endX = Math.cos(a1) * (e.radius + 11);
        const endY = s * (e.radius + 8);
        ctx.beginPath();
        ctx.moveTo(0, s * 5);
        ctx.lineTo(midX, midY);
        ctx.lineTo(endX, endY);
        ctx.stroke();
      }
    }
    // Glossy segmented abdomen
    ctx.fillStyle = fill;
    ctx.strokeStyle = '#07050C';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(-7, 0, e.radius * 0.86, e.radius * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (!isHit) {
      // Venom hourglass marking
      ctx.fillStyle = '#22C55E';
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(-10, -4);
      ctx.lineTo(-10, 4);
      ctx.closePath();
      ctx.fill();
    }

    // Head + fangs
    ctx.fillStyle = isHit ? '#FFFFFF' : '#240A3D';
    ctx.beginPath();
    ctx.arc(9, 0, e.radius * 0.46, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Venom fangs
    ctx.fillStyle = '#4ADE80';
    ctx.beginPath();
    ctx.moveTo(14, -4);
    ctx.lineTo(20, -2);
    ctx.lineTo(14, -1);
    ctx.moveTo(14, 4);
    ctx.lineTo(20, 2);
    ctx.lineTo(14, 1);
    ctx.fill();
  } else if (e.monsterType === 'skeleton') {
    // Ribcage shoulders + notched sword + bone shield + skull
    ctx.fillStyle = isHit ? '#FFFFFF' : '#57534E';
    ctx.fillRect(6, 8, 18, 4);
    ctx.strokeRect(6, 8, 18, 4);

    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(-2, 0, e.radius * 0.72, e.radius * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Skull
    ctx.fillStyle = isHit ? '#FFFFFF' : '#F5F5F4';
    ctx.beginPath();
    ctx.arc(4, 0, e.radius * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Dark eye sockets + glowing purple pinpoints
    if (!isHit) {
      ctx.fillStyle = '#09080E';
      ctx.beginPath();
      ctx.arc(9, -4, 3.2, 0, Math.PI * 2);
      ctx.arc(9, 4, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (e.monsterType === 'gargoyle' || e.monsterType === 'demon') {
    const flap = Math.sin(elapsedSec * 11 + e.id) * 6;
    ctx.fillStyle = isHit ? '#FFFFFF' : e.monsterType === 'demon' ? '#450A0A' : '#3F3F46';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-2, s * 7);
      ctx.lineTo(-16, s * (e.radius + 14) - s * flap);
      ctx.lineTo(-22, s * (e.radius * 0.7) - s * flap * 0.5);
      ctx.lineTo(-10, s * 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(0, 0, e.radius * 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Curved horns
    ctx.fillStyle = e.monsterType === 'demon' ? '#1C1917' : '#71717A';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(4, s * 9);
      ctx.lineTo(15, s * 16);
      ctx.lineTo(10, s * 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (e.monsterType === 'elemental') {
    // Rotating faceted arcane crystal core + 3 orbiting shards
    ctx.save();
    ctx.rotate(elapsedSec * 1.4);
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6;
      const r = e.radius * (i % 2 === 0 ? 1.05 : 0.78);
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#BAE6FD';
    ctx.beginPath();
    ctx.arc(0, 0, e.radius * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    for (let k = 0; k < 3; k++) {
      const a = elapsedSec * 3.8 + (Math.PI * 2 * k) / 3 + e.id;
      ctx.fillStyle = e.accentColor;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (e.radius + 7), Math.sin(a) * (e.radius + 7), 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (e.monsterType === 'shadow_wolf') {
    // Sleek lunging dark beast with articulated paws, tail, ears
    const paw = Math.sin(e.walkPhase * 1.4) * 5;
    ctx.fillStyle = '#1E1B4B';
    ctx.beginPath();
    ctx.ellipse(8 + paw, -9, 5, 3, 0, 0, Math.PI * 2);
    ctx.ellipse(8 - paw, 9, 5, 3, 0, 0, Math.PI * 2);
    ctx.ellipse(-10 - paw, -8, 5, 3, 0, 0, Math.PI * 2);
    ctx.ellipse(-10 + paw, 8, 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Jagged shadow tail
    ctx.fillStyle = '#4C1D95';
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(-27, Math.sin(e.walkPhase) * 4);
    ctx.lineTo(-16, 4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(0, 0, e.radius * 1.18, e.radius * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pointed wolf ears
    ctx.beginPath();
    ctx.moveTo(4, -8);
    ctx.lineTo(12, -14);
    ctx.lineTo(11, -5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(4, 8);
    ctx.lineTo(12, 14);
    ctx.lineTo(11, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (e.monsterType === 'shadow_creature') {
    // Wispy hooded spectral wraith with trailing void tendrils
    for (let t = -1; t <= 1; t++) {
      ctx.fillStyle = 'rgba(88, 28, 135, 0.75)';
      ctx.beginPath();
      ctx.moveTo(-4, t * 8);
      ctx.lineTo(-24 - Math.sin(elapsedSec * 7 + t) * 5, t * 11);
      ctx.lineTo(-10, t * 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(0, 0, e.radius * 0.96, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#C084FC';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(2, 0, e.radius * 0.65, -1.2, 1.2);
    ctx.stroke();
  } else {
    // Goblin, Orc, Zombie with weapon/arms & distinctive features
    if (e.monsterType === 'orc') {
      // Heavy battle axe
      ctx.fillStyle = '#94A3B8';
      ctx.beginPath();
      ctx.moveTo(10, 14);
      ctx.lineTo(28, 19);
      ctx.lineTo(28, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (e.monsterType === 'goblin') {
      // Curved dagger
      ctx.fillStyle = '#CBD5E1';
      ctx.beginPath();
      ctx.moveTo(10, 9);
      ctx.lineTo(22, 12);
      ctx.lineTo(12, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (e.monsterType === 'zombie') {
      // Outstretched grasping undead arms
      ctx.fillStyle = fill;
      ctx.fillRect(6, -14, 15, 5);
      ctx.strokeRect(6, -14, 15, 5);
      ctx.fillRect(6, 9, 15, 5);
      ctx.strokeRect(6, 9, 15, 5);
    }

    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (e.monsterType === 'goblin' || e.monsterType === 'orc') {
      // Pointed ears / Orc iron tusks
      ctx.fillStyle = e.monsterType === 'orc' ? '#F5F5F4' : e.accentColor;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(4, s * e.radius * 0.62);
        ctx.lineTo(e.monsterType === 'orc' ? 16 : 10, s * e.radius * 1.15);
        ctx.lineTo(10, s * e.radius * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  // Menacing glowing monster eyes
  ctx.fillStyle = isHit ? '#09080E' : e.accentColor;
  const eyeX = e.monsterType === 'giant_spider' ? 11 : e.radius * 0.45;
  ctx.beginPath();
  ctx.arc(eyeX, -4, 2.5, 0, Math.PI * 2);
  ctx.arc(eyeX, 4, 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Elemental / Shadow Creature soft ambient glow
  if (e.monsterType === 'elemental') {
    drawGlowStamp(ctx, 'blue', e.x, e.y, e.radius * 1.9, 0.25);
  } else if (e.monsterType === 'shadow_creature') {
    drawGlowStamp(ctx, 'purple', e.x, e.y, e.radius * 1.8, 0.25);
  }

  // Polished overhead monster HP bar once damaged
  if (e.hp < e.maxHp) {
    const bw = Math.max(30, e.radius * 1.9);
    const ratio = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = 'rgba(7, 5, 12, 0.88)';
    ctx.beginPath();
    ctx.roundRect(e.x - bw / 2 - 1, e.y - e.radius - 13, bw + 2, 6, 2.5);
    ctx.fill();
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.roundRect(e.x - bw / 2, e.y - e.radius - 12, bw * ratio, 4, 2);
    ctx.fill();
  }
}

function drawBoss(
  ctx: CanvasRenderingContext2D,
  boss: EnemyEntity,
  elapsedSec: number,
  attackAnim: number,
  hurtRecoil: number
): void {
  const pulse = 1 + Math.sin(elapsedSec * 5) * 0.04;
  const scaleX = 1 + attackAnim * 0.32 - hurtRecoil * 0.16;
  const scaleY = 1 - attackAnim * 0.12 + hurtRecoil * 0.16;

  // Boss ominous ground aura illumination
  const bossGlow: GlowColorKey =
    boss.bossId === 'drakor' ? 'crimson' : boss.bossId === 'malgrath' ? 'purple' : 'blue';
  drawGlowStamp(ctx, bossGlow, boss.x, boss.y, boss.radius * 2.8 * pulse, 0.36);

  ctx.save();
  ctx.translate(boss.x, boss.y);

  // Rotating dark fantasy threat circle under boss
  ctx.save();
  ctx.rotate(elapsedSec * 0.85);
  ctx.strokeStyle = boss.glowColor ?? '#DC2626';
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.55;
  ctx.setLineDash([16, 10]);
  ctx.beginPath();
  ctx.arc(0, 0, boss.radius * 1.32 * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Heavy drop shadow
  ctx.fillStyle = 'rgba(3, 1, 7, 0.65)';
  ctx.beginPath();
  ctx.ellipse(4, 18, boss.radius * 1.18, boss.radius * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(boss.facingAngle);
  ctx.scale(scaleX, scaleY);

  const isHit = boss.hitFlashTimer > 0;
  const fill = isHit ? '#FFFFFF' : boss.primaryColor;
  ctx.strokeStyle = '#06040A';
  ctx.lineWidth = 3.5;

  if (boss.bossId === 'drakor') {
    const flap = Math.sin(elapsedSec * 7.5) * 14;
    // Spiked dragon tail
    ctx.fillStyle = isHit ? '#FFFFFF' : '#581212';
    ctx.beginPath();
    ctx.moveTo(-boss.radius * 0.7, -8);
    ctx.quadraticCurveTo(
      -boss.radius * 1.4,
      Math.sin(elapsedSec * 5) * 16,
      -boss.radius * 1.85,
      Math.sin(elapsedSec * 5) * 22
    );
    ctx.lineTo(-boss.radius * 0.7, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ribbed dark dragon wings
    for (const s of [-1, 1]) {
      ctx.fillStyle = isHit ? '#FFFFFF' : '#450A0A';
      ctx.beginPath();
      ctx.moveTo(4, s * 16);
      ctx.lineTo(-28, s * (boss.radius + 42) - s * flap);
      ctx.lineTo(-46, s * (boss.radius + 18) - s * flap * 0.7);
      ctx.lineTo(-34, s * 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing magma wing veins
      if (!isHit) {
        ctx.strokeStyle = '#F97316';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-4, s * 18);
        ctx.lineTo(-26, s * (boss.radius + 32) - s * flap);
        ctx.stroke();
        ctx.strokeStyle = '#06040A';
        ctx.lineWidth = 3.5;
      }
    }

    // Armored scaly dragon body
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(0, 0, boss.radius * 1.05, boss.radius * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Dorsal golden spine plates
    if (!isHit) {
      ctx.fillStyle = '#F59E0B';
      for (let d = -26; d <= 18; d += 14) {
        ctx.beginPath();
        ctx.moveTo(d + 7, 0);
        ctx.lineTo(d - 3, -6);
        ctx.lineTo(d - 3, 6);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Dragon horns
    ctx.fillStyle = '#F59E0B';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(16, s * 17);
      ctx.lineTo(42, s * 34);
      ctx.lineTo(26, s * 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (boss.bossId === 'malgrath') {
    // Regal tattered necromancer cloak
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12;
      const rad = boss.radius * (i % 2 === 0 ? 1.08 : 0.92);
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Golden necromantic collar
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, boss.radius * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    // Crowned Lich Skull
    ctx.fillStyle = isHit ? '#FFFFFF' : '#E5E7EB';
    ctx.strokeStyle = '#06040A';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(8, 0, boss.radius * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Orbiting spectral skulls
    for (let k = 0; k < 4; k++) {
      const a = elapsedSec * 2.4 + (Math.PI * 2 * k) / 4;
      const sx = Math.cos(a) * (boss.radius + 18);
      const sy = Math.sin(a) * (boss.radius + 18);
      ctx.fillStyle = '#E9D5FF';
      ctx.beginPath();
      ctx.arc(sx, sy, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else {
    // VORAX: Chitinous ancestral void behemoth with glowing core & pincers
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * 2 * i) / 10;
      const rad = boss.radius * (i % 2 === 0 ? 1.1 : 0.88);
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing arcane rift core
    if (!isHit) {
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(-4, 0, boss.radius * 0.36 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E0F2FE';
      ctx.beginPath();
      ctx.arc(-4, 0, boss.radius * 0.18 * pulse, 0, Math.PI * 2);
      ctx.fill();
    }

    // Articulated glowing mandibles
    const snap = Math.sin(elapsedSec * 6) * 4;
    ctx.fillStyle = '#38BDF8';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(boss.radius * 0.65, s * 22);
      ctx.lineTo(boss.radius + 26, s * (11 - snap));
      ctx.lineTo(boss.radius * 0.72, s * 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Intense glowing boss eyes
  ctx.fillStyle = isHit ? '#06040A' : boss.accentColor;
  ctx.beginPath();
  ctx.arc(boss.radius * 0.52, -11, 5.5, 0, Math.PI * 2);
  ctx.arc(boss.radius * 0.52, 11, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(boss.radius * 0.55, -11, 2.2, 0, Math.PI * 2);
  ctx.arc(boss.radius * 0.55, 11, 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawTelegraphs(ctx: CanvasRenderingContext2D, engine: DarkoriaEngine): void {
  for (const t of engine.telegraphs) {
    const progress = Math.min(1, t.elapsed / t.duration);
    const pulse = 0.75 + Math.sin(t.elapsed * 22) * 0.25;
    ctx.save();
    ctx.translate(t.x, t.y);

    if (t.kind === 'circle') {
      ctx.fillStyle = `${t.color}22`;
      ctx.strokeStyle = t.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, t.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner expanding detonation ring
      ctx.fillStyle = `${t.color}55`;
      ctx.beginPath();
      ctx.arc(0, 0, t.radius * progress, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#FFFFFF';
      ctx.globalAlpha = pulse * 0.75;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, t.radius * progress, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = `${t.color}24`;
      ctx.strokeStyle = t.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, t.radius, t.angle - t.coneArc / 2, t.angle + t.coneArc / 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = `${t.color}60`;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, t.radius * progress, t.angle - t.coneArc / 2, t.angle + t.coneArc / 2);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }
}

function drawSlashesAndRings(ctx: CanvasRenderingContext2D, engine: DarkoriaEngine): void {
  for (const s of engine.slashes) {
    const alpha = Math.max(0, s.life / s.maxLife);
    const rad = s.radius * (1.06 - alpha * 0.12);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.globalCompositeOperation = 'lighter';

    // Outer luminous energy aura
    ctx.globalAlpha = alpha * 0.52;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 32 * alpha + 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, rad, s.angle - s.arc / 2, s.angle + s.arc / 2);
    ctx.stroke();

    // Crisp incandescent steel/magic core crescent
    ctx.globalAlpha = alpha * 0.95;
    ctx.strokeStyle = '#FFFBEB';
    ctx.lineWidth = 9 * alpha + 2;
    ctx.beginPath();
    ctx.arc(0, 0, rad + 3, s.angle - s.arc * 0.44, s.angle + s.arc * 0.44);
    ctx.stroke();
    ctx.restore();
  }

  for (const r of engine.rings) {
    const progress = 1 - r.life / r.maxLife;
    const radius = Math.max(2, r.startRadius + (r.endRadius - r.startRadius) * progress);
    const alpha = Math.max(0, r.life / r.maxLife);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * 0.65;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = r.lineWidth * 2.2;
    ctx.beginPath();
    ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = alpha * 0.95;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.5, r.lineWidth * 0.55);
    ctx.beginPath();
    ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawProjectile(
  ctx: CanvasRenderingContext2D,
  proj: ProjectileEntity,
  eco: boolean
): void {
  const angle = Math.atan2(proj.vy, proj.vx);
  const glowKey: GlowColorKey =
    proj.style === 'arrow'
      ? 'blue'
      : proj.style === 'dagger'
        ? 'crimson'
        : proj.style === 'boss_fire'
          ? 'orange'
          : proj.style === 'void_orb'
            ? 'purple'
            : proj.fromPlayer
              ? 'purple'
              : 'crimson';

  if (!eco) {
    drawGlowStamp(ctx, glowKey, proj.x, proj.y, proj.radius * 2.8, 0.5);
  }

  ctx.save();
  ctx.translate(proj.x, proj.y);
  ctx.rotate(angle);

  if (proj.style === 'arrow') {
    // Luminous motion streak
    const trail = ctx.createLinearGradient(-34, 0, 10, 0);
    trail.addColorStop(0, 'rgba(56, 189, 248, 0)');
    trail.addColorStop(1, 'rgba(56, 189, 248, 0.85)');
    ctx.strokeStyle = trail;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-34, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();

    // Glowing arrowhead
    ctx.fillStyle = '#F0F9FF';
    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.lineTo(6, -5.5);
    ctx.lineTo(9, 0);
    ctx.lineTo(6, 5.5);
    ctx.closePath();
    ctx.fill();
  } else if (proj.style === 'dagger') {
    const trail = ctx.createLinearGradient(-26, 0, 12, 0);
    trail.addColorStop(0, 'rgba(239, 68, 68, 0)');
    trail.addColorStop(1, 'rgba(239, 68, 68, 0.78)');
    ctx.strokeStyle = trail;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.lineTo(8, 0);
    ctx.stroke();

    ctx.fillStyle = proj.color;
    ctx.strokeStyle = '#07050C';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(-4, -5.5);
    ctx.lineTo(-10, 0);
    ctx.lineTo(-4, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Trailing fireball / shadow orb comet tail
    const tail = ctx.createLinearGradient(-28, 0, 0, 0);
    tail.addColorStop(0, 'rgba(0,0,0,0)');
    tail.addColorStop(1, proj.color);
    ctx.strokeStyle = tail;
    ctx.lineWidth = proj.radius * 1.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.lineTo(0, 0);
    ctx.stroke();

    ctx.fillStyle = proj.color;
    ctx.strokeStyle = '#07050C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, proj.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(2, -1, proj.radius * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawAllParticles(
  ctx: CanvasRenderingContext2D,
  engine: DarkoriaEngine,
  visuals: DarkoriaVisualState,
  camLeft: number,
  camTop: number,
  width: number,
  height: number,
  eco: boolean
): void {
  // Engine core particles
  for (const pt of engine.particles) {
    if (isOffScreen(pt.x, pt.y, 20, camLeft, camTop, width, height)) continue;
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size * alpha + 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Renderer enhanced combat sparks, fire embers & smoke puffs
  for (const s of visuals.sparks) {
    if (isOffScreen(s.x, s.y, 24, camLeft, camTop, width, height)) continue;
    const alpha = Math.max(0, s.life / s.maxLife);
    if (s.kind === 'smoke') {
      ctx.globalAlpha = alpha * 0.55;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * (1.45 - alpha * 0.4), 0, Math.PI * 2);
      ctx.fill();
    } else if (s.kind === 'spark') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.size * 0.85;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 0.035, s.y - s.vy * 0.035);
      ctx.stroke();
      ctx.restore();
    } else {
      if (!eco) {
        drawGlowStamp(ctx, s.glow, s.x, s.y, s.size * 3.1, alpha * 0.45);
      }
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * alpha + 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawAmbientMotes(
  ctx: CanvasRenderingContext2D,
  visuals: DarkoriaVisualState,
  elapsedSec: number
): void {
  for (const m of visuals.ambientMotes) {
    const twinkle = 0.28 + Math.sin(elapsedSec * 3.2 + m.phase) * 0.22;
    drawGlowStamp(ctx, m.glow, m.x, m.y, m.size * 4.5, twinkle);
  }
}

function drawPickup(
  ctx: CanvasRenderingContext2D,
  item: PickupEntity,
  elapsedSec: number,
  eco: boolean
): void {
  const bob = Math.sin(item.bobPhase) * 3.2;

  if (!eco) {
    const glow: GlowColorKey =
      item.kind === 'coin'
        ? 'gold'
        : item.kind === 'heal'
          ? 'emerald'
          : item.kind === 'xp_epic'
            ? 'gold'
            : item.kind === 'xp_rare'
              ? 'purple'
              : 'blue';
    drawGlowStamp(ctx, glow, item.x, item.y + bob, 18, 0.34);
  }

  ctx.save();
  ctx.translate(item.x, item.y);

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, 9, 6.5, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, bob);

  if (item.kind === 'coin') {
    const spin = Math.max(0.35, Math.abs(Math.cos(elapsedSec * 4 + item.id)));
    ctx.scale(spin, 1);
    ctx.fillStyle = '#F59E0B';
    ctx.strokeStyle = '#07050C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(-1.5, -1.8, 2.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (item.kind === 'heal') {
    ctx.fillStyle = '#16A34A';
    ctx.strokeStyle = '#07050C';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#DCFCE7';
    ctx.fillRect(-4.8, -1.7, 9.6, 3.4);
    ctx.fillRect(-1.7, -4.8, 3.4, 9.6);
  } else {
    const color =
      item.kind === 'xp_epic'
        ? '#F59E0B'
        : item.kind === 'xp_rare'
          ? '#C084FC'
          : '#38BDF8';
    const shine =
      item.kind === 'xp_epic'
        ? '#FEF3C7'
        : item.kind === 'xp_rare'
          ? '#F3E8FF'
          : '#E0F2FE';
    const size = item.kind === 'xp_epic' ? 11 : item.kind === 'xp_rare' ? 9.5 : 8;

    ctx.fillStyle = color;
    ctx.strokeStyle = '#07050C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.72, 0);
    ctx.lineTo(0, size);
    ctx.lineTo(-size * 0.72, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Faceted crystal specular reflection
    ctx.fillStyle = shine;
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.75);
    ctx.lineTo(size * 0.35, -size * 0.08);
    ctx.lineTo(0, 0);
    ctx.lineTo(-size * 0.25, -size * 0.15);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawAtmosphericOverlay(
  ctx: CanvasRenderingContext2D,
  engine: DarkoriaEngine,
  width: number,
  height: number
): void {
  const grad = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.32,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.76
  );

  const tint =
    engine.map.id === 'cursed_forest'
      ? 'rgba(18, 8, 32, 0.56)'
      : engine.map.id === 'abyssal_cavern'
        ? 'rgba(6, 12, 28, 0.56)'
        : engine.map.id === 'deep_dungeon'
          ? 'rgba(26, 6, 14, 0.58)'
          : 'rgba(14, 10, 24, 0.54)';

  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(0.68, 'rgba(8, 5, 16, 0.18)');
  grad.addColorStop(1, tint);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Low-HP crimson danger vignette pulse
  const hpRatio = engine.player.hp / Math.max(1, engine.player.maxHp);
  if (hpRatio < 0.3) {
    const pulse = (0.3 - hpRatio) * (1.2 + Math.sin(engine.elapsedSec * 9) * 0.45);
    const dmgGrad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.3,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.7
    );
    dmgGrad.addColorStop(0, 'rgba(0,0,0,0)');
    dmgGrad.addColorStop(1, `rgba(185, 28, 28, ${Math.min(0.45, pulse)})`);
    ctx.fillStyle = dmgGrad;
    ctx.fillRect(0, 0, width, height);
  }
}

function drawMinimap(
  ctx: CanvasRenderingContext2D,
  engine: DarkoriaEngine,
  canvasWidth: number,
  canvasHeight: number
): void {
  const size = canvasWidth < 520 ? 84 : 112;
  const x0 = canvasWidth - size - 14;
  const y0 = 78;
  const scale = size / engine.worldSize;

  ctx.save();

  // Ornate dark fantasy frame shadow + obsidian fill
  ctx.fillStyle = 'rgba(7, 5, 14, 0.84)';
  ctx.beginPath();
  ctx.roundRect(x0 - 3, y0 - 3, size + 6, size + 6, 12);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x0, y0, size, size, 9);
  ctx.clip();

  // Map-tinted dark backdrop
  ctx.fillStyle = engine.map.groundBase;
  ctx.fillRect(x0, y0, size, size);

  // Subtle crosshairs
  ctx.strokeStyle = 'rgba(147, 51, 234, 0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x0 + size / 2, y0);
  ctx.lineTo(x0 + size / 2, y0 + size);
  ctx.moveTo(x0, y0 + size / 2);
  ctx.lineTo(x0 + size, y0 + size / 2);
  ctx.stroke();

  // Obstacles on minimap for tactical navigation
  ctx.fillStyle = 'rgba(148, 163, 184, 0.24)';
  for (const obs of engine.obstacles) {
    ctx.beginPath();
    ctx.arc(x0 + obs.x * scale, y0 + obs.y * scale, Math.max(1.6, obs.radius * scale), 0, Math.PI * 2);
    ctx.fill();
  }

  // Camera viewport indicator rectangle
  const vw = canvasWidth * scale;
  const vh = canvasHeight * scale;
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(
    x0 + (engine.cameraX - canvasWidth / 2) * scale,
    y0 + (engine.cameraY - canvasHeight / 2) * scale,
    vw,
    vh
  );

  // Monsters & pulsing Boss beacon
  for (const e of engine.enemies) {
    const mx = x0 + e.x * scale;
    const my = y0 + e.y * scale;
    if (e.kind === 'boss') {
      const pulse = 5 + Math.sin(engine.elapsedSec * 7) * 2;
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mx, my, pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(mx, my, 3.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (isDragonOnlyEnemy(e)) {
      ctx.fillStyle = '#C084FC';
      ctx.beginPath();
      ctx.moveTo(mx, my - 3.4);
      ctx.lineTo(mx + 3.4, my);
      ctx.lineTo(mx, my + 3.4);
      ctx.lineTo(mx - 3.4, my);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(mx, my, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Directional Player arrow marker
  const px = x0 + engine.player.x * scale;
  const py = y0 + engine.player.y * scale;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(engine.player.facingAngle);
  ctx.fillStyle = '#38BDF8';
  ctx.strokeStyle = '#07050C';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(5.5, 0);
  ctx.lineTo(-3.5, -3.6);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-3.5, 3.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();

  // Metallic forged gold + purple border bezel
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.6)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(x0, y0, size, size, 9);
  ctx.stroke();

  // Golden corner rivets
  ctx.fillStyle = '#FDE68A';
  const corners = [
    [x0 + 4, y0 + 4],
    [x0 + size - 4, y0 + 4],
    [x0 + 4, y0 + size - 4],
    [x0 + size - 4, y0 + size - 4],
  ];
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
