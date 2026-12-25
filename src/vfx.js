// Ultra-Fast 60fps Hardcore Arcade VFX Engine
// ZERO per-entity shadowBlur! Uses pre-baked glowing coin stamps, smart entity caps,
// fast scorch blits, and crisp steel-and-gold Jackpot plates!

import { WORLD } from './config.js';
import { assets } from './assets.js';

const MAX_COINS = 80;
const MAX_PARTICLES = 150;
const MAX_TEXTS = 22;
const MAX_DECALS = 18;
const MAX_SHELLS = 28;

export class VFXManager {
  constructor() {
    this.coins = [];
    this.shells = [];
    this.particles = [];
    this.decals = [];
    this.shockwaves = [];
    this.bolts = [];
    this.beams = [];
    this.texts = [];
    this.jackpot = null;
    this.roulettes = [];

    this.shake = 0;
    this.hitStop = 0;
    this.flashAlpha = 0;
    this.flashColor = '#ffffff';
    this.chromaTimer = 0;
  }

  addShake(amount) {
    this.shake = Math.min(24, Math.max(this.shake, amount));
  }

  addHitStop(seconds) {
    // Keep hit-stop ultra-crisp & rare so chain explosions never feel like frame stutter!
    this.hitStop = Math.max(this.hitStop, Math.min(0.045, seconds));
  }

  addFlash(color = '#ffd43b', alpha = 0.42) {
    this.flashColor = color;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
  }

  addChroma(seconds = 0.2) {
    this.chromaTimer = Math.max(this.chromaTimer, seconds);
  }

  spawnShellCasing(x, y, turretAngle) {
    if (this.shells.length >= MAX_SHELLS) this.shells.shift();
    const ejectAng = turretAngle + Math.PI * 0.5 + (Math.random() - 0.5) * 0.6;
    const spd = 85 + Math.random() * 90;
    this.shells.push({
      x,
      y,
      vx: Math.cos(ejectAng) * spd,
      vy: Math.sin(ejectAng) * spd - 45,
      rot: Math.random() * Math.PI * 2,
      rotSpd: (Math.random() - 0.5) * 26,
      life: 0.55,
    });
  }

  // Physics 3D-spinning hammered gold coin fountain with smart budget cap (never drops payout!)
  spawnCoinFountain({ x, y, count, totalValue, targetX, targetY, isPlayer, onCollect }) {
    const budget = Math.max(3, MAX_COINS - this.coins.length);
    const desired = Math.min(isPlayer ? 52 : 8, Math.max(3, count));
    const clampedCount = Math.min(desired, budget);

    // If screen is already flooded with coins, immediately credit overflow & spawn high-value gold bars!
    if (clampedCount <= 3 && this.coins.length >= MAX_COINS - 3) {
      if (onCollect && totalValue > 0) {
        onCollect({ value: totalValue, isPlayer });
      }
      return;
    }

    const valuePerCoin = totalValue / clampedCount;
    for (let i = 0; i < clampedCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const speed = 120 + Math.random() * (clampedCount > 24 ? 330 : 210);
      const lift = -125 - Math.random() * 220;
      const hoverDelay = 0.22 + Math.random() * (clampedCount > 26 ? 0.44 : 0.24);

      this.coins.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y + (Math.random() - 0.5) * 18,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed * 0.65 + lift * 0.55,
        groundY: Math.min(WORLD.PLAY_BOTTOM - 16, y + 24 + Math.random() * 70),
        phase: 'fountain',
        timer: 0,
        hoverDelay,
        startX: 0,
        startY: 0,
        ctrlX: 0,
        ctrlY: 0,
        targetX,
        targetY,
        flyT: 0,
        flyDur: 0.32 + Math.random() * 0.2,
        spin: Math.random() * Math.PI * 2,
        spinSpeed: 11 + Math.random() * 9,
        size: isPlayer ? (25 + Math.random() * 8) : 16,
        value: valuePerCoin,
        isPlayer,
        isBar: isPlayer && clampedCount >= 20 && i % 6 === 0,
        onCollect,
      });
    }
  }

  spawnCoinWaterfall(targetX, targetY, count = 24) {
    const allowed = Math.min(count, Math.max(0, MAX_COINS - this.coins.length));
    for (let i = 0; i < allowed; i++) {
      this.coins.push({
        x: 35 + Math.random() * (WORLD.WIDTH - 70),
        y: -20 - Math.random() * 140,
        vx: (Math.random() - 0.5) * 110,
        vy: 160 + Math.random() * 230,
        groundY: 540 + Math.random() * 200,
        phase: 'fountain',
        timer: 0,
        hoverDelay: 0.5 + Math.random() * 0.5,
        startX: 0,
        startY: 0,
        ctrlX: 0,
        ctrlY: 0,
        targetX,
        targetY,
        flyT: 0,
        flyDur: 0.34 + Math.random() * 0.2,
        spin: Math.random() * Math.PI * 2,
        spinSpeed: 13 + Math.random() * 9,
        size: 27 + Math.random() * 7,
        value: 0,
        isPlayer: true,
        isBar: i % 5 === 0,
        onCollect: null,
      });
    }
  }

  spawnImpactSparks(x, y, color = '#ffb82e', count = 5) {
    const allowed = Math.min(count, MAX_PARTICLES - this.particles.length);
    for (let i = 0; i < allowed; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 250;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2.2 + Math.random() * 2.6,
        color: i % 3 === 0 ? '#fff5cc' : color,
        life: 0.16 + Math.random() * 0.18,
        maxLife: 0.34,
        drag: 0.9,
        shape: 'spark',
      });
    }
  }

  spawnKillExplosion(x, y, color, accent, big = false) {
    if (this.decals.length >= MAX_DECALS) this.decals.shift();
    this.decals.push({
      x,
      y,
      radius: big ? 54 : 24 + Math.random() * 12,
      life: 4.0,
      maxLife: 4.0,
    });

    if (this.shockwaves.length < 14) {
      this.shockwaves.push({
        x,
        y,
        radius: 8,
        maxRadius: big ? 180 : 68,
        color: big ? '#ff991a' : accent || color,
        lineWidth: big ? 6 : 3.5,
        life: big ? 0.45 : 0.26,
        maxLife: big ? 0.45 : 0.26,
      });
    }

    const desired = big ? 30 : 12;
    const allowed = Math.min(desired, MAX_PARTICLES - this.particles.length);
    for (let i = 0; i < allowed; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (big ? 130 : 85) + Math.random() * (big ? 380 : 220);
      const isSmoke = i % 5 === 0;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * (isSmoke ? spd * 0.3 : spd),
        vy: Math.sin(ang) * (isSmoke ? spd * 0.3 : spd),
        size: isSmoke ? (big ? 14 : 8) : (big ? 3.8 : 2.6) + Math.random() * 3.2,
        color: isSmoke
          ? 'rgba(20, 22, 26, 0.65)'
          : i % 3 === 0
          ? '#ffd43b'
          : i % 2 === 0
          ? '#ff6b1a'
          : accent || color,
        life: isSmoke ? 0.55 + Math.random() * 0.35 : 0.26 + Math.random() * 0.34,
        maxLife: 0.85,
        drag: isSmoke ? 0.94 : 0.9,
        shape: isSmoke ? 'smoke' : 'spark',
      });
    }
  }

  spawnConfetti(count = 32) {
    const colors = ['#ffd43b', '#ff991a', '#fff0a6', '#ff4d2e', '#00e5ff'];
    const allowed = Math.min(count, MAX_PARTICLES - this.particles.length);
    for (let i = 0; i < allowed; i++) {
      this.particles.push({
        x: Math.random() * WORLD.WIDTH,
        y: -10 - Math.random() * 120,
        vx: (Math.random() - 0.5) * 110,
        vy: 155 + Math.random() * 210,
        size: 5 + Math.random() * 4,
        color: colors[i % colors.length],
        life: 1.4 + Math.random() * 1.0,
        maxLife: 2.4,
        drag: 0.99,
        shape: 'confetti',
        rot: Math.random() * Math.PI * 2,
        rotSpd: (Math.random() - 0.5) * 11,
      });
    }
  }

  spawnLightning(x1, y1, x2, y2, color = '#00e5ff') {
    if (this.bolts.length >= 20) this.bolts.shift();
    const segments = 6;
    const pts = [{ x: x1, y: y1 }];
    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      pts.push({
        x: x1 + (x2 - x1) * t + (Math.random() - 0.5) * 20,
        y: y1 + (y2 - y1) * t + (Math.random() - 0.5) * 20,
      });
    }
    pts.push({ x: x2, y: y2 });
    this.bolts.push({ pts, color, life: 0.3, maxLife: 0.3 });
  }

  spawnOrbitalBeam(x = WORLD.WIDTH / 2) {
    this.beams.push({ x, width: 240, life: 0.72, maxLife: 0.72 });
    this.shockwaves.push({
      x,
      y: WORLD.HEIGHT * 0.45,
      radius: 20,
      maxRadius: 480,
      color: '#ff991a',
      lineWidth: 12,
      life: 0.6,
      maxLife: 0.6,
    });
  }

  spawnText(x, y, text, { color = '#ffd43b', size = 24, sub = '', life = 0.95 } = {}) {
    if (this.texts.length >= MAX_TEXTS) this.texts.shift();
    this.texts.push({
      x: Math.max(60, Math.min(WORLD.WIDTH - 60, x)),
      y,
      vy: -68,
      text,
      sub,
      color,
      size,
      life,
      maxLife: life,
    });
  }

  spawnRoulette(x, y, finalMult, onFinish) {
    this.roulettes.push({
      x: Math.max(92, Math.min(WORLD.WIDTH - 92, x)),
      y: Math.max(190, Math.min(620, y)),
      finalMult,
      timer: 0,
      spinDur: 0.9,
      holdDur: 0.7,
      settled: false,
      onFinish,
    });
  }

  triggerJackpot({ level, title, subtitle, amount, targetX, targetY }) {
    const dur = level >= 3 ? 3.0 : level === 2 ? 2.3 : 1.65;
    if (this.jackpot && this.jackpot.level > level && this.jackpot.timer < this.jackpot.duration * 0.7) {
      this.jackpot.targetAmount += amount;
      return;
    }
    this.jackpot = {
      level,
      title,
      subtitle,
      targetAmount: amount,
      displayAmount: 0,
      timer: 0,
      duration: dur,
      angle: 0,
    };
    this.addShake(level >= 3 ? 20 : level === 2 ? 14 : 8);
    this.addFlash(level >= 3 ? '#ffd43b' : '#ff6b1a', level >= 3 ? 0.45 : 0.25);
    if (level >= 2) {
      this.addChroma(level >= 3 ? 0.38 : 0.22);
      this.spawnConfetti(level >= 3 ? 48 : 26);
      this.spawnCoinWaterfall(targetX, targetY, level >= 3 ? 32 : 18);
    }
  }

  update(dt) {
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 44);
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.3);
    if (this.chromaTimer > 0) this.chromaTimer = Math.max(0, this.chromaTimer - dt);

    for (let i = this.decals.length - 1; i >= 0; i--) {
      this.decals[i].life -= dt;
      if (this.decals[i].life <= 0) this.decals.splice(i, 1);
    }

    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.life -= dt;
      s.vy += 420 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.rotSpd * dt;
      if (s.life <= 0) this.shells.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const p = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.radius = sw.maxRadius * (1 - Math.pow(1 - p, 3));
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
    }

    for (let i = this.bolts.length - 1; i >= 0; i--) {
      this.bolts[i].life -= dt;
      if (this.bolts[i].life <= 0) this.bolts.splice(i, 1);
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }

    const dragScale = dt * 60;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      const d = Math.pow(p.drag, dragScale);
      p.vx *= d;
      p.vy *= d;
      if (p.shape === 'confetti') p.vx += Math.sin(p.life * 8) * 110 * dt;
      if (p.shape === 'smoke') p.size += 12 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.rotSpd) p.rot += p.rotSpd * dt;
    }

    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.spin += c.spinSpeed * dt;

      if (c.phase === 'fountain') {
        c.timer += dt;
        c.vy += 880 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.vx *= 0.985;

        if (c.y >= c.groundY && c.vy > 0) {
          c.y = c.groundY;
          c.vy = -c.vy * 0.45;
          c.vx *= 0.72;
        }
        if (c.x < 16) { c.x = 16; c.vx = Math.abs(c.vx) * 0.7; }
        if (c.x > WORLD.WIDTH - 16) { c.x = WORLD.WIDTH - 16; c.vx = -Math.abs(c.vx) * 0.7; }

        if (c.timer >= c.hoverDelay) {
          c.phase = 'magnet';
          c.startX = c.x;
          c.startY = c.y;
          const side = c.x < c.targetX ? -1 : 1;
          c.ctrlX = (c.x + c.targetX) * 0.5 + side * (50 + Math.random() * 85);
          c.ctrlY = Math.min(c.y, c.targetY) - 55 - Math.random() * 75;
        }
      } else {
        c.flyT += dt / c.flyDur;
        if (c.flyT >= 1) {
          if (c.onCollect) c.onCollect(c);
          if (c.isPlayer && this.particles.length < MAX_PARTICLES - 2) {
            this.spawnImpactSparks(c.targetX, c.targetY, '#ffd43b', 2);
          }
          this.coins.splice(i, 1);
          continue;
        }
        const t = c.flyT * c.flyT;
        const u = 1 - t;
        c.x = u * u * c.startX + 2 * u * t * c.ctrlX + t * t * c.targetX;
        c.y = u * u * c.startY + 2 * u * t * c.ctrlY + t * t * c.targetY;
      }
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const tx = this.texts[i];
      tx.life -= dt;
      tx.y += tx.vy * dt;
      tx.vy *= 0.94;
      if (tx.life <= 0) this.texts.splice(i, 1);
    }

    for (let i = this.roulettes.length - 1; i >= 0; i--) {
      const r = this.roulettes[i];
      r.timer += dt;
      if (!r.settled && r.timer >= r.spinDur) {
        r.settled = true;
        if (r.onFinish) r.onFinish(r);
      }
      if (r.timer >= r.spinDur + r.holdDur) {
        this.roulettes.splice(i, 1);
      }
    }

    if (this.jackpot) {
      const jp = this.jackpot;
      jp.timer += dt;
      jp.angle += dt * (jp.level >= 3 ? 2.2 : 1.3);
      const rollProgress = Math.min(1, jp.timer / (jp.duration * 0.55));
      jp.displayAmount = Math.round(jp.targetAmount * (1 - Math.pow(1 - rollProgress, 3)));
      if (jp.timer >= jp.duration) {
        this.jackpot = null;
      }
    }
  }

  // Fast pre-baked scorch stamp blits (zero gradient allocations!)
  renderGroundLayer(ctx) {
    const scorch = assets.stamp('scorch');
    if (!scorch || this.decals.length === 0) return;
    ctx.save();
    for (let i = 0; i < this.decals.length; i++) {
      const d = this.decals[i];
      ctx.globalAlpha = Math.min(1, d.life / d.maxLife) * 0.72;
      ctx.drawImage(scorch, d.x - d.radius, d.y - d.radius, d.radius * 2, d.radius * 2);
    }
    ctx.restore();
  }

  renderOverlayLayer(ctx) {
    // 1. Spent Brass Shell Casings
    if (this.shells.length > 0) {
      ctx.save();
      ctx.fillStyle = '#e5b84b';
      for (let i = 0; i < this.shells.length; i++) {
        const s = this.shells[i];
        ctx.save();
        ctx.globalAlpha = Math.min(1, s.life * 4);
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.fillRect(-3.5, -1.5, 7, 3);
        ctx.restore();
      }
      ctx.restore();
    }

    // 2. Orbital Beams
    if (this.beams.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < this.beams.length; i++) {
        const b = this.beams[i];
        const p = b.life / b.maxLife;
        const w = b.width * Math.sin(p * Math.PI);
        const grad = ctx.createLinearGradient(b.x - w, 0, b.x + w, 0);
        grad.addColorStop(0, 'rgba(255,110,20,0)');
        grad.addColorStop(0.3, `rgba(255,140,26,${0.75 * p})`);
        grad.addColorStop(0.5, `rgba(255,250,224,${0.92 * p})`);
        grad.addColorStop(0.7, `rgba(0,229,255,${0.7 * p})`);
        grad.addColorStop(1, 'rgba(0,229,255,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(b.x - w, 0, w * 2, WORLD.HEIGHT);
      }
      ctx.restore();
    }

    // 3. Shockwaves
    if (this.shockwaves.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < this.shockwaves.length; i++) {
        const sw = this.shockwaves[i];
        const p = Math.max(0, sw.life / sw.maxLife);
        ctx.strokeStyle = sw.color;
        ctx.globalAlpha = p;
        ctx.lineWidth = sw.lineWidth * p + 1;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Chain Lightning Bolts (no shadowBlur!)
    if (this.bolts.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < this.bolts.length; i++) {
        const bolt = this.bolts[i];
        const p = bolt.life / bolt.maxLife;
        ctx.beginPath();
        for (let j = 0; j < bolt.pts.length; j++) {
          const pt = bolt.pts[j];
          j === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y);
        }
        ctx.strokeStyle = bolt.color;
        ctx.globalAlpha = p * 0.72;
        ctx.lineWidth = 7 * p;
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = p;
        ctx.lineWidth = 2.2 * p;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. Particles (batched by mode, zero save/restore for simple sparks!)
    if (this.particles.length > 0) {
      // Smoke & Confetti first
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (p.shape === 'spark') continue;
        const alpha = Math.min(1, p.life / (p.maxLife * 0.55));
        ctx.globalAlpha = alpha;
        if (p.shape === 'smoke') {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
          ctx.restore();
        }
      }
      // Hot sparks in single additive pass
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (p.shape !== 'spark') continue;
        ctx.globalAlpha = Math.min(1, p.life / (p.maxLife * 0.55));
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    // 6. Photorealistic 3D-Spinning Hammered Gold Coins (pre-glowed stamp -> ZERO shadowBlur!)
    if (this.coins.length > 0) {
      const coinGlow = assets.stamp('coinGlow') || assets.get('coin_gold');
      const coinRaw = assets.get('coin_gold');
      for (let i = 0; i < this.coins.length; i++) {
        const c = this.coins[i];
        const scaleX = Math.max(0.24, Math.abs(Math.cos(c.spin)));
        ctx.save();
        ctx.translate(c.x, c.y);
        if (c.isBar) {
          ctx.rotate(c.spin * 0.35);
          const bw = c.size * 0.95;
          const bh = c.size * 0.48;
          ctx.fillStyle = '#ffd43b';
          ctx.fillRect(-bw * 0.5, -bh * 0.5, bw, bh);
          ctx.fillStyle = '#fff5ba';
          ctx.fillRect(-bw * 0.4, -bh * 0.35, bw * 0.8, bh * 0.3);
          ctx.strokeStyle = '#754300';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(-bw * 0.5, -bh * 0.5, bw, bh);
        } else if (coinGlow) {
          ctx.scale(scaleX, 1);
          if (c.isPlayer) {
            const drawSz = c.size * 1.28;
            ctx.drawImage(coinGlow, -drawSz * 0.5, -drawSz * 0.5, drawSz, drawSz);
          } else {
            ctx.globalAlpha = 0.7;
            ctx.drawImage(coinRaw || coinGlow, -c.size * 0.5, -c.size * 0.5, c.size, c.size);
          }
        }
        ctx.restore();
      }
    }

    // 7. Crisp Floating Payout Numbers (zero shadowBlur!)
    if (this.texts.length > 0) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(8, 8, 10, 0.94)';
      for (let i = 0; i < this.texts.length; i++) {
        const tx = this.texts[i];
        const p = tx.life / tx.maxLife;
        const age = 1 - p;
        const scale = age < 0.14 ? 0.55 + (age / 0.14) * 0.65 : age < 0.24 ? 1.2 - ((age - 0.14) / 0.1) * 0.2 : 1;
        ctx.save();
        ctx.globalAlpha = p < 0.25 ? p * 4 : 1;
        ctx.translate(tx.x, tx.y);
        ctx.scale(scale, scale);
        ctx.font = `900 ${tx.size}px "Orbitron", "Noto Sans SC", sans-serif`;
        ctx.lineWidth = 4.5;
        ctx.strokeText(tx.text, 0, 0);
        ctx.fillStyle = tx.color;
        ctx.fillText(tx.text, 0, 0);

        if (tx.sub) {
          ctx.font = `800 ${Math.max(11, Math.round(tx.size * 0.45))}px "Noto Sans SC", sans-serif`;
          ctx.lineWidth = 3.5;
          ctx.strokeText(tx.sub, 0, -tx.size * 0.8);
          ctx.fillStyle = '#fff5d6';
          ctx.fillText(tx.sub, 0, -tx.size * 0.8);
        }
        ctx.restore();
      }
      ctx.restore();
    }

    // 8. Tactical Multiplier Roulette
    for (let i = 0; i < this.roulettes.length; i++) {
      const r = this.roulettes[i];
      const choices = [2, 3, 5];
      const shown = r.settled ? r.finalMult : choices[Math.floor(r.timer * 24) % choices.length];
      const popScale = r.settled ? 1.14 + Math.sin(r.timer * 20) * 0.05 : 1;

      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.scale(popScale, popScale);
      ctx.fillStyle = 'rgba(18, 20, 26, 0.95)';
      ctx.strokeStyle = r.settled ? '#ffd43b' : '#ff6b1a';
      ctx.lineWidth = 3;
      this._roundRect(ctx, -68, -38, 136, 76, 8);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffb82e';
      ctx.font = '800 11px "Noto Sans SC", sans-serif';
      ctx.fillText('🎰 赏金倍增轮盘', 0, -17);
      ctx.fillStyle = r.settled ? '#ffd43b' : '#ffffff';
      ctx.font = '900 32px "Orbitron", sans-serif';
      ctx.fillText(`×${shown}`, 0, 14);
      ctx.restore();
    }

    // 9. Armored Tactical Jackpot Plate
    if (this.jackpot) {
      this._renderJackpot(ctx, this.jackpot);
    }

    // 10. Screen Flash & Chromatic Border
    if (this.flashAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);
      ctx.restore();
    }

    if (this.chromaTimer > 0) {
      const a = Math.min(0.45, this.chromaTimer * 1.4);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(255, 184, 46, ${a})`;
      ctx.lineWidth = 10;
      ctx.strokeRect(4, 4, WORLD.WIDTH - 8, WORLD.HEIGHT - 8);
      ctx.strokeStyle = `rgba(255, 46, 76, ${a})`;
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, WORLD.WIDTH - 20, WORLD.HEIGHT - 20);
      ctx.restore();
    }
  }

  _renderJackpot(ctx, jp) {
    const cx = WORLD.WIDTH / 2;
    const cy = WORLD.HEIGHT * 0.32;
    const inP = Math.min(1, jp.timer / 0.22);
    const outP = jp.timer > jp.duration - 0.3 ? Math.max(0, (jp.duration - jp.timer) / 0.3) : 1;
    const scale = (inP < 1 ? 0.35 + 0.85 * Math.sin(inP * Math.PI * 0.65) : 1 + Math.sin(jp.timer * 10) * 0.03) * outP;

    ctx.save();
    ctx.globalAlpha = outP;
    ctx.translate(cx, cy);

    // Subtle Golden Light Rays (reduced opacity so combat stays readable!)
    ctx.save();
    ctx.rotate(jp.angle);
    ctx.globalCompositeOperation = 'lighter';
    const rayCount = jp.level >= 3 ? 12 : 8;
    const rayLen = jp.level >= 3 ? 195 : jp.level === 2 ? 155 : 125;
    ctx.fillStyle = jp.level >= 3 ? 'rgba(255, 200, 48, 0.14)' : 'rgba(255, 120, 26, 0.11)';
    for (let i = 0; i < rayCount; i++) {
      ctx.rotate((Math.PI * 2) / rayCount);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(rayLen, -13);
      ctx.lineTo(rayLen, 13);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.scale(scale, scale);

    const w = jp.level >= 3 ? 350 : jp.level === 2 ? 316 : 276;
    const h = jp.level >= 3 ? 132 : 118;

    ctx.fillStyle = jp.level >= 3 ? 'rgba(26, 14, 10, 0.88)' : 'rgba(18, 20, 26, 0.88)';
    ctx.strokeStyle = '#ffd43b';
    ctx.lineWidth = jp.level >= 3 ? 3.5 : 2.5;
    this._roundRect(ctx, -w / 2, -h / 2, w, h, 10);
    ctx.fill();
    ctx.stroke();

    // Inner metallic bevel
    ctx.strokeStyle = 'rgba(255, 184, 46, 0.28)';
    ctx.lineWidth = 1.2;
    this._roundRect(ctx, -w / 2 + 5, -h / 2 + 5, w - 10, h - 10, 7);
    ctx.stroke();

    const coinImg = assets.get('coin_gold');
    if (coinImg) ctx.drawImage(coinImg, -19, -h / 2 - 19, 38, 38);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${jp.level >= 3 ? 23 : 20}px "Noto Sans SC", "Orbitron", sans-serif`;
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = '#120804';
    ctx.strokeText(jp.title, 0, -24);
    ctx.fillStyle = '#fff5dc';
    ctx.fillText(jp.title, 0, -24);

    const numStr = `+${jp.displayAmount.toLocaleString()}`;
    ctx.font = `900 ${jp.level >= 3 ? 38 : 34}px "Orbitron", sans-serif`;
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#1a0a00';
    ctx.strokeText(numStr, 0, 14);
    ctx.fillStyle = '#ffd43b';
    ctx.fillText(numStr, 0, 14);

    if (jp.subtitle) {
      ctx.font = '800 12px "Noto Sans SC", sans-serif';
      ctx.fillStyle = '#ffb82e';
      ctx.fillText(jp.subtitle, 0, 44);
    }

    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
