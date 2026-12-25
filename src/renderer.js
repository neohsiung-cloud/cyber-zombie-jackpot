// High-Performance 60fps Hardcore Wasteland Canvas Renderer
// Zero per-frame shadowBlur, pre-baked stamps, batched rain/embers, cached vignette

import { WORLD, getTurretTier } from './config.js';
import { assets } from './assets.js';

const SPRITE_META = {
  walker:  { key: 'enemy_walker',  size: 62,  sway: 0.11 },
  crawler: { key: 'enemy_crawler', size: 64,  sway: 0.08 },
  ripper:  { key: 'enemy_ripper',  size: 82,  sway: 0.09 },
  riot:    { key: 'enemy_riot',    size: 92,  sway: 0.06 },
  bomber:  { key: 'enemy_bomber',  size: 86,  sway: 0.10 },
  tesla:   { key: 'enemy_tesla',   size: 82,  sway: 0.08 },
  hoarder: { key: 'enemy_hoarder', size: 96,  sway: 0.09 },
  tyrant:  { key: 'boss_tyrant',   size: 168, sway: 0.05 },
  dragon:  { key: 'boss_dragon',   size: 224, sway: 0.03 },
};

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.roadOffset = 0;

    this.rain = Array.from({ length: 36 }, () => ({
      x: Math.random() * WORLD.WIDTH,
      y: Math.random() * WORLD.HEIGHT,
      len: 16 + Math.random() * 22,
      spd: 520 + Math.random() * 260,
    }));

    this.embers = Array.from({ length: 20 }, () => ({
      x: Math.random() * WORLD.WIDTH,
      y: Math.random() * WORLD.HEIGHT,
      vx: -18 - Math.random() * 22,
      vy: 38 + Math.random() * 52,
      size: 1.4 + Math.random() * 2,
      phase: Math.random() * Math.PI * 2,
    }));

    // Pre-bake static vignette overlay ONCE instead of creating RadialGradient every frame
    this.vignetteCanvas = this._buildVignette();
    this._sortedBuf = [];
  }

  _buildVignette() {
    const c = document.createElement('canvas');
    c.width = WORLD.WIDTH;
    c.height = WORLD.HEIGHT;
    const g = c.getContext('2d');
    const vig = g.createRadialGradient(
      WORLD.WIDTH / 2, WORLD.HEIGHT * 0.48, WORLD.WIDTH * 0.35,
      WORLD.WIDTH / 2, WORLD.HEIGHT * 0.48, WORLD.WIDTH * 0.92
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.48)');
    g.fillStyle = vig;
    g.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);
    return c;
  }

  resize() {
    // Cap DPR at 1.5 for crisp visuals with 44% less fill-rate overhead on 2x/3x Retina screens
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.round(WORLD.WIDTH * dpr);
    this.canvas.height = Math.round(WORLD.HEIGHT * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  updateAmbient(dt, feverActive) {
    const scrollSpd = feverActive ? 165 : 68;
    this.roadOffset = (this.roadOffset + scrollSpd * dt) % WORLD.HEIGHT;

    const rMult = feverActive ? 1.45 : 1;
    for (let i = 0; i < this.rain.length; i++) {
      const r = this.rain[i];
      r.y += r.spd * rMult * dt;
      r.x -= 52 * dt;
      if (r.y > WORLD.HEIGHT) {
        r.y = -r.len;
        r.x = Math.random() * (WORLD.WIDTH + 90);
      }
    }

    const eMult = feverActive ? 1.6 : 1;
    for (let i = 0; i < this.embers.length; i++) {
      const em = this.embers[i];
      em.phase += dt * 4;
      em.x += (em.vx + Math.sin(em.phase) * 16) * dt;
      em.y += em.vy * eMult * dt;
      if (em.y > WORLD.HEIGHT + 10) {
        em.y = -10;
        em.x = Math.random() * WORLD.WIDTH;
      }
      if (em.x < -10) em.x = WORLD.WIDTH + 10;
    }
  }

  render(state) {
    const ctx = this.ctx;
    const { arena, enemies, bullets, turrets, vfx, feverActive, lockTarget, skills, time, aiEnabled } = state;

    ctx.save();
    if (vfx.shake > 0.25) {
      ctx.translate(
        (Math.random() - 0.5) * vfx.shake * 1.4,
        (Math.random() - 0.5) * vfx.shake * 1.4
      );
    }

    // 1. Photorealistic Scrolling Ruined Highway
    this._drawHighway(ctx, arena, feverActive, time, turrets.player);

    // 2. Ground Scorch Decals
    vfx.renderGroundLayer(ctx);

    // 3. Crisp Compact Ballistic Projectiles (rendered BELOW Bosses/UI so targets & coins stay crystal clear!)
    this._drawBullets(ctx, bullets);

    // 4. Enemies (reuse sort buffer, zero allocation)
    const sorted = this._sortedBuf;
    sorted.length = enemies.length;
    for (let i = 0; i < enemies.length; i++) sorted[i] = enemies[i];
    sorted.sort((a, b) => (a.def.isBoss ? 1 : 0) - (b.def.isBoss ? 1 : 0) || a.y - b.y);
    for (let i = 0; i < sorted.length; i++) {
      this._drawEnemy(ctx, sorted[i], time);
    }

    // 5. Lock-On Laser Sight & Reticle
    if (skills.lock && lockTarget && !lockTarget.dead) {
      this._drawLockOn(ctx, turrets.player, lockTarget, time);
    }

    // 6. Armored Turret Deck & Heavy Realistic Cannons
    this._drawTurretDeck(ctx, feverActive);
    if (aiEnabled) {
      this._drawTurret(ctx, turrets.aiLeft, false, false, time);
      this._drawTurret(ctx, turrets.aiRight, false, false, time);
    }
    this._drawTurret(ctx, turrets.player, true, feverActive || skills.overclock, time);

    // 7. Batched Rain + Embers + Cached Vignette
    this._drawAtmosphere(ctx, feverActive);

    // 8. VFX Overlay
    vfx.renderOverlayLayer(ctx);

    ctx.restore();
  }

  _drawHighway(ctx, arena, feverActive, time, playerTurret) {
    const bgImg = assets.get('bg_highway');
    if (bgImg) {
      const y1 = Math.floor(this.roadOffset);
      ctx.drawImage(bgImg, 0, y1, WORLD.WIDTH, WORLD.HEIGHT);
      ctx.drawImage(bgImg, 0, y1 - WORLD.HEIGHT, WORLD.WIDTH, WORLD.HEIGHT);
    } else {
      ctx.fillStyle = '#10131a';
      ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);
    }

    // Arena atmosphere wash
    if (feverActive) {
      ctx.fillStyle = 'rgba(90, 24, 6, 0.28)';
    } else if (arena.id === 'overpass') {
      ctx.fillStyle = 'rgba(26, 8, 38, 0.24)';
    } else if (arena.id === 'carnage') {
      ctx.fillStyle = 'rgba(54, 8, 12, 0.28)';
    } else {
      ctx.fillStyle = 'rgba(4, 10, 18, 0.22)';
    }
    ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);

    // Dynamic Muzzle-Flash Road Illumination using pre-baked stamp (zero gradient creation!)
    if (playerTurret.muzzleFlash > 0.08) {
      const muzzleStamp = assets.stamp('muzzle');
      if (muzzleStamp) {
        const gx = playerTurret.x + Math.cos(playerTurret.angle) * 75;
        const gy = playerTurret.y + Math.sin(playerTurret.angle) * 75;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.28 * playerTurret.muzzleFlash;
        ctx.drawImage(muzzleStamp, gx - 170, gy - 170, 340, 340);
        ctx.restore();
      }
    }

    if (feverActive) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 196, 54, 0.34)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const y = ((time * 980 + i * 135) % (WORLD.HEIGHT + 120)) - 60;
        const x = i % 2 === 0 ? 38 + (i * 9) % 18 : WORLD.WIDTH - 38 - (i * 9) % 18;
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 66);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawEnemy(ctx, e, time) {
    const def = e.def;
    const r = e.radius;
    const meta = SPRITE_META[e.typeKey] || SPRITE_META.walker;
    const img = assets.get(meta.key);
    const flashMask = assets.getFlash(meta.key);
    const shadowStamp = assets.stamp('shadow');

    const strideFreq = def.isBoss ? 4.8 : e.typeKey === 'crawler' ? 14 : 9.2;
    const stride = Math.sin(e.age * strideFreq);

    const jx = e.shake > 0 ? (Math.random() - 0.5) * e.shake * 7 : 0;
    const jy = e.shake > 0 ? (Math.random() - 0.5) * e.shake * 7 : 0;
    const ex = e.x + jx;
    const ey = e.y + jy;

    // 1. Pre-baked Ground Contact Shadow (fast single drawImage!)
    if (shadowStamp) {
      const sw = r * 2.3;
      const sh = r * 1.75;
      ctx.drawImage(shadowStamp, ex + 5 - sw * 0.5, ey + 9 - sh * 0.5, sw, sh);
    }

    // 2. Tactical Threat Ring for Specials & Bosses
    if (def.isBoss || def.special) {
      ctx.save();
      ctx.translate(ex, ey);
      const ringR = r * (def.isBoss ? 1.38 : 1.24) + Math.sin(time * 6 + e.id) * 2.5;
      ctx.strokeStyle =
        e.typeKey === 'hoarder' ? '#ffd43b'
        : e.typeKey === 'bomber' ? '#ff6b1a'
        : e.typeKey === 'tesla' ? '#00e5ff'
        : '#ff2e4c';
      ctx.lineWidth = def.isBoss ? 3 : 2;
      ctx.globalAlpha = 0.72;
      ctx.setLineDash(def.isBoss ? [16, 8] : [9, 6]);
      ctx.rotate(time * (def.isBoss ? 1.1 : 2.1));
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Oriented Sprite + Organic Motion
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(e.angle - Math.PI / 2 + stride * meta.sway);

    let sx = 1;
    let sy = 1;
    if (e.typeKey === 'dragon') {
      const f = Math.sin(time * 6.5);
      sx = 1 + f * 0.08;
      sy = 1 - f * 0.03;
    } else if (e.typeKey === 'crawler') {
      sx = 1 - stride * 0.06;
      sy = 1 + stride * 0.09;
    } else {
      sx = 1 + stride * 0.03;
      sy = 1 - stride * 0.03;
    }
    if (e.hitFlash > 0.25) {
      sx *= 1.06;
      sy *= 0.95;
    }
    ctx.scale(sx, sy);

    const drawSize = meta.size;
    const half = drawSize * 0.5;
    if (img) {
      ctx.drawImage(img, -half, -half, drawSize, drawSize);
      if (e.typeKey === 'riot' || e.typeKey === 'bomber' || e.typeKey === 'tesla' || e.typeKey === 'hoarder') {
        this._drawSpriteAttachments(ctx, e, drawSize, time);
      }
      if (e.hitFlash > 0.14 && flashMask) {
        ctx.globalAlpha = Math.min(0.8, e.hitFlash * 0.8);
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(flashMask, -half, -half, drawSize, drawSize);
      }
    } else {
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 4. Industrial Steel-Framed HP Bar
    if (def.isBoss || def.special || e.hp < e.maxHp) {
      const bw = def.isBoss ? 104 : Math.max(40, r * 1.45);
      const bh = def.isBoss ? 8 : 5;
      const by = ey - drawSize * 0.45 - (def.isBoss ? 14 : 8);
      const pct = Math.max(0, e.hp / e.maxHp);

      ctx.fillStyle = 'rgba(8, 10, 14, 0.9)';
      ctx.fillRect(ex - bw * 0.5 - 2, by - 2, bw + 4, bh + 4);
      ctx.fillStyle = def.isBoss ? '#ff2e4c' : pct > 0.45 ? '#ffb82e' : '#ff4d2e';
      ctx.fillRect(ex - bw * 0.5, by, bw * pct, bh);
    }

    // 5. Crisp Stencil Multiplier / Boss Name Plate
    if (def.isBoss || def.special || e.mult >= 8) {
      const tagY = ey - drawSize * 0.45 - (def.isBoss ? 28 : 19);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = def.isBoss
        ? '900 14px "Orbitron", "Noto Sans SC", sans-serif'
        : '900 11px "Orbitron", sans-serif';
      const label = def.isBoss ? `☠ ${def.name} ×${e.mult}` : `×${e.mult}`;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(6, 7, 10, 0.95)';
      ctx.strokeText(label, ex, tagY);
      ctx.fillStyle = def.isBoss || e.typeKey === 'hoarder' ? '#ffd43b' : '#f4f7fb';
      ctx.fillText(label, ex, tagY);
    }
  }

  _drawSpriteAttachments(ctx, e, size, time) {
    const r = size * 0.4;
    if (e.typeKey === 'riot') {
      ctx.fillStyle = '#252c38';
      ctx.strokeStyle = '#6c7a8e';
      ctx.lineWidth = 2.5;
      ctx.fillRect(-r * 0.95, r * 0.42, r * 1.9, 14);
      ctx.strokeRect(-r * 0.95, r * 0.42, r * 1.9, 14);
      ctx.fillStyle = '#ffb82e';
      ctx.fillRect(-r * 0.85, r * 0.45, 10, 8);
      ctx.fillRect(r * 0.85 - 10, r * 0.45, 10, 8);
      ctx.fillStyle = '#00e5ff';
      ctx.fillRect(-r * 0.46, r * 0.47, r * 0.92, 5);
    } else if (e.typeKey === 'bomber') {
      const pulse = 1 + Math.sin(time * 16) * 0.14;
      const glow = assets.stamp('glowOrange');
      if (glow) ctx.drawImage(glow, -r * 0.95 * pulse, -r * 1.07 * pulse, r * 1.9 * pulse, r * 1.9 * pulse);
      ctx.fillStyle = '#ff7714';
      ctx.beginPath();
      ctx.arc(0, -r * 0.12, r * 0.44 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#180700';
      ctx.font = '900 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('☢', 0, -r * 0.1);
    } else if (e.typeKey === 'tesla') {
      const glow = assets.stamp('glowCyan');
      for (const sx of [-1, 1]) {
        if (glow) ctx.drawImage(glow, sx * r * 0.72 - 18, -22, 36, 36);
        ctx.fillStyle = '#b86830';
        ctx.beginPath();
        ctx.arc(sx * r * 0.72, -4, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#9ff8ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, -4);
      ctx.lineTo(-r * 0.24, -4 + Math.sin(time * 42) * 10);
      ctx.lineTo(r * 0.24, -4 + Math.cos(time * 38) * 10);
      ctx.lineTo(r * 0.72, -4);
      ctx.stroke();
    } else if (e.typeKey === 'hoarder') {
      const glow = assets.stamp('glowGold');
      if (glow) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.42 + Math.sin(time * 10) * 0.12;
        ctx.drawImage(glow, -r * 1.1, -r * 1.25, r * 2.2, r * 2.2);
        ctx.restore();
      }
    }
  }

  // Crisp Hardcore Physical Ballistic Slugs (source-over, NO additive whiteout glare!)
  _drawBullets(ctx, bullets) {
    if (bullets.length === 0) return;
    ctx.save();
    ctx.lineCap = 'round';

    for (let i = 0; i < bullets.length; i++) {
      const b = bullets[i];
      const isP = b.owner === 'player';
      const cos = Math.cos(b.angle);
      const sin = Math.sin(b.angle);

      if (!isP) {
        // AI Teammate rounds: ultra-clean subtle muted steel-amber tracer darts (never clutter screen)
        ctx.strokeStyle = 'rgba(210, 175, 115, 0.34)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(b.x - cos * 14, b.y - sin * 14);
        ctx.lineTo(b.x + cos * 3, b.y + sin * 3);
        ctx.stroke();

        ctx.fillStyle = 'rgba(255, 232, 180, 0.65)';
        ctx.beginPath();
        ctx.arc(b.x, b.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      // Player rounds: crisp tapered armor-piercing slug + short controlled tracer wake (22px max)
      const tailLen = b.isOverclock ? 24 : 18;
      const slugLen = Math.min(18, 10 + b.radius * 0.9);
      const halfW = Math.min(4.2, 2.2 + b.radius * 0.22);

      // Subtle short tracer wake (normal alpha — NEVER blows out to white!)
      ctx.strokeStyle = b.color === '#ffd43b'
        ? 'rgba(255, 196, 54, 0.32)'
        : b.color === '#ff2a9d'
        ? 'rgba(255, 110, 48, 0.32)'
        : 'rgba(0, 229, 255, 0.28)';
      ctx.lineWidth = halfW * 1.4;
      ctx.beginPath();
      ctx.moveTo(b.x - cos * tailLen, b.y - sin * tailLen);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // Solid physical metal-jacketed bullet head with dark tactical outline
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);

      // Dark contrast rim
      ctx.fillStyle = 'rgba(12, 14, 18, 0.9)';
      ctx.beginPath();
      ctx.moveTo(slugLen * 0.72, 0);
      ctx.lineTo(-slugLen * 0.55, -halfW - 1.1);
      ctx.lineTo(-slugLen * 0.72, 0);
      ctx.lineTo(-slugLen * 0.55, halfW + 1.1);
      ctx.closePath();
      ctx.fill();

      // Glowing metallic jacket
      ctx.fillStyle = b.color === '#ff2a9d' ? '#ff7a29' : b.color;
      ctx.beginPath();
      ctx.moveTo(slugLen * 0.65, 0);
      ctx.lineTo(-slugLen * 0.45, -halfW);
      ctx.lineTo(-slugLen * 0.6, 0);
      ctx.lineTo(-slugLen * 0.45, halfW);
      ctx.closePath();
      ctx.fill();

      // Bright incandescent tungsten tip
      ctx.fillStyle = '#fff9e0';
      ctx.beginPath();
      ctx.ellipse(slugLen * 0.22, 0, slugLen * 0.28, halfW * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
    ctx.restore();
  }

  _drawTurretDeck(ctx, feverActive) {
    const y = WORLD.PLAY_BOTTOM - 2;
    ctx.fillStyle = 'rgba(14, 17, 22, 0.94)';
    ctx.fillRect(0, y, WORLD.WIDTH, WORLD.HEIGHT - y);
    ctx.fillStyle = feverActive ? '#ffd43b' : '#ff991a';
    ctx.fillRect(0, y, WORLD.WIDTH, 2.5);
  }

  _drawTurret(ctx, turret, isPlayer, boosted, time) {
    const tier = getTurretTier(turret.bet);
    const useOmega = isPlayer && tier.barrels >= 3;
    const sprite = assets.get(useOmega ? 'turret_omega' : 'turret_mk1');
    const size = isPlayer
      ? (tier.barrels >= 4 ? 108 : tier.barrels === 3 ? 98 : tier.barrels === 2 ? 90 : 82)
      : 62;

    ctx.save();
    ctx.translate(turret.x, turret.y);

    ctx.fillStyle = '#151920';
    ctx.strokeStyle = boosted ? '#ffd43b' : isPlayer ? '#ff991a' : '#4a5d73';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, isPlayer ? 36 : 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (isPlayer && boosted) {
      ctx.save();
      ctx.rotate(time * 4.2);
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.rotate(turret.angle + Math.PI / 2);
    const rec = turret.recoil;

    if (sprite) {
      if (!isPlayer) ctx.globalAlpha = 0.84;
      ctx.drawImage(sprite, -size * 0.5, -size * 0.5 - 8 + rec, size, size);
      ctx.globalAlpha = 1;
    }

    // Pre-baked Muzzle Flash Stamp
    if (turret.muzzleFlash > 0.06) {
      const muzzleStamp = assets.stamp('muzzle');
      if (muzzleStamp) {
        const ms = (44 + 34 * turret.muzzleFlash);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = turret.muzzleFlash;
        ctx.drawImage(muzzleStamp, -ms * 0.5, -size * 0.52 + rec - ms * 0.5, ms, ms);
      }
    }

    ctx.restore();
  }

  _drawLockOn(ctx, turret, target, time) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 46, 76, 0.78)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([10, 6]);
    ctx.lineDashOffset = -time * 110;
    ctx.beginPath();
    ctx.moveTo(turret.x, turret.y);
    ctx.lineTo(target.x, target.y);
    ctx.stroke();

    ctx.translate(target.x, target.y);
    ctx.rotate(time * 2.8);
    ctx.setLineDash([]);
    const rr = target.radius + 16 + Math.sin(time * 12) * 2.5;
    ctx.strokeStyle = '#ff2e4c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, rr, 0, Math.PI * 2);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.moveTo(Math.cos(a) * (rr - 8), Math.sin(a) * (rr - 8));
      ctx.lineTo(Math.cos(a) * (rr + 10), Math.sin(a) * (rr + 10));
    }
    ctx.stroke();
    ctx.restore();
  }

  _drawAtmosphere(ctx, feverActive) {
    // 1 single batched draw call for all 36 rain streaks!
    ctx.save();
    ctx.strokeStyle = feverActive ? 'rgba(255, 206, 86, 0.16)' : 'rgba(180, 220, 240, 0.13)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let i = 0; i < this.rain.length; i++) {
      const r = this.rain[i];
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x - 5, r.y + r.len);
    }
    ctx.stroke();

    // 1 single batched draw call for all wasteland embers!
    ctx.fillStyle = feverActive ? 'rgba(255, 212, 59, 0.55)' : 'rgba(255, 123, 36, 0.5)';
    for (let i = 0; i < this.embers.length; i++) {
      const em = this.embers[i];
      ctx.fillRect(em.x, em.y, em.size, em.size);
    }
    ctx.restore();

    // Fast cached vignette blit
    ctx.drawImage(this.vignetteCanvas, 0, 0);
  }
}
