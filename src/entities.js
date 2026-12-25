// Entities: Zombies, Bosses, Geometric Formations (Zombie Tide), Bullets, Turrets

import { ENEMY_TYPES, WORLD } from './config.js';

let nextEntityId = 1;

export class Enemy {
  constructor(typeKey, x, y, vx, vy, betScale = 100, options = {}) {
    const def = ENEMY_TYPES[typeKey];
    this.id = nextEntityId++;
    this.typeKey = typeKey;
    this.def = def;
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.radius = def.radius;
    this.angle = Math.atan2(vy, vx);
    this.mult = Math.round(
      def.multMin + Math.random() * (def.multMax - def.multMin)
    );
    // HP scales smoothly with current arena baseline bet so switching rooms keeps snappy TTK
    this.maxHp = Math.max(15, def.hpFactor * betScale * (0.85 + Math.random() * 0.3));
    this.hp = this.maxHp;
    this.hitFlash = 0;
    this.shake = 0;
    this.age = Math.random() * 10;
    this.wobbleAmp = options.wobbleAmp ?? (def.isBoss ? 14 : 24);
    this.wobbleFreq = options.wobbleFreq ?? (1.6 + Math.random() * 1.2);
    this.baseVx = vx;
    this.baseVy = vy;
    this.dead = false;
    this.armorBroken = false;
    this.goldTrailCd = 0;
    this.formation = Boolean(options.formation);
    this.orbitCenter = options.orbitCenter || null;
    this.orbitRadius = options.orbitRadius || 0;
    this.orbitAngle = options.orbitAngle || 0;
    this.orbitSpeed = options.orbitSpeed || 0;
  }

  update(dt) {
    this.age += dt;
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 7);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 10);
    if (this.goldTrailCd > 0) this.goldTrailCd -= dt;

    if (this.orbitCenter && !this.orbitCenter.dead) {
      this.orbitAngle += this.orbitSpeed * dt;
      this.x = this.orbitCenter.x + Math.cos(this.orbitAngle) * this.orbitRadius;
      this.y = this.orbitCenter.y + Math.sin(this.orbitAngle) * this.orbitRadius;
      this.angle = this.orbitAngle + Math.PI * 0.5;
      return;
    }

    // Perpendicular serpentine sway (classic Fishing-Joy organic swim feel)
    const speed = Math.hypot(this.baseVx, this.baseVy) || 1;
    const nx = -this.baseVy / speed;
    const ny = this.baseVx / speed;
    const sway = this.formation ? 0 : Math.cos(this.age * this.wobbleFreq) * this.wobbleAmp;

    const curVx = this.baseVx + nx * sway;
    const curVy = this.baseVy + ny * sway;
    this.x += curVx * dt;
    this.y += curVy * dt;
    this.angle = Math.atan2(curVy, curVx);
  }

  isOutOfBounds() {
    const pad = this.radius + 110;
    return (
      this.x < -pad ||
      this.x > WORLD.WIDTH + pad ||
      this.y < -pad ||
      this.y > WORLD.HEIGHT + pad
    );
  }
}

export class Bullet {
  constructor({ x, y, angle, speed, bet, owner, color, accent, radius, targetId = null, isOverclock = false }) {
    this.id = nextEntityId++;
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.speed = speed;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.bet = bet;
    this.owner = owner; // 'player' | 'ai-left' | 'ai-right'
    this.color = color;
    this.accent = accent;
    this.radius = radius;
    this.targetId = targetId; // lock-on homing target
    this.isOverclock = isOverclock;
    this.bounces = 0;
    this.maxBounces = 4;
    this.dead = false;
    this.trail = [];
  }

  update(dt, enemies) {
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 7) this.trail.shift();

    // Homing if locked on
    if (this.targetId) {
      const target = enemies.find((e) => e.id === this.targetId && !e.dead);
      if (target) {
        const desired = Math.atan2(target.y - this.y, target.x - this.x);
        this.vx = Math.cos(desired) * this.speed;
        this.vy = Math.sin(desired) * this.speed;
        this.angle = desired;
      } else {
        this.targetId = null;
      }
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Fishing-Joy wall ricochet so zero shots are wasted!
    if (this.x < 10) {
      this.x = 10;
      this.vx = Math.abs(this.vx);
      this.bounces++;
    } else if (this.x > WORLD.WIDTH - 10) {
      this.x = WORLD.WIDTH - 10;
      this.vx = -Math.abs(this.vx);
      this.bounces++;
    }
    if (this.y < WORLD.PLAY_TOP - 15) {
      this.y = WORLD.PLAY_TOP - 15;
      this.vy = Math.abs(this.vy);
      this.bounces++;
    } else if (this.y > WORLD.PLAY_BOTTOM + 20) {
      this.y = WORLD.PLAY_BOTTOM + 20;
      this.vy = -Math.abs(this.vy);
      this.bounces++;
    }
    this.angle = Math.atan2(this.vy, this.vx);
    if (this.bounces > this.maxBounces) {
      this.dead = true;
    }
  }
}

export class Turret {
  constructor(id, x, y, isPlayer = false, bet = 100, coins = 50000) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.isPlayer = isPlayer;
    this.bet = bet;
    this.coins = coins;
    this.displayCoins = coins;
    this.angle = -Math.PI / 2;
    this.recoil = 0;
    this.muzzleFlash = 0;
    this.fireCd = 0;
    this.aiTargetId = null;
    this.aiRetargetCd = 0;
  }

  update(dt) {
    if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 48);
    if (this.muzzleFlash > 0) this.muzzleFlash = Math.max(0, this.muzzleFlash - dt * 12);
    if (this.fireCd > 0) this.fireCd -= dt;
    // Smooth odometer roll for coin display
    const diff = this.coins - this.displayCoins;
    if (Math.abs(diff) < 1) {
      this.displayCoins = this.coins;
    } else {
      this.displayCoins += diff * Math.min(1, dt * 14);
    }
  }
}

// Weighted random regular enemy pick
export function pickRandomEnemyType(arenaIndex = 0) {
  const entries = Object.values(ENEMY_TYPES).filter((e) => !e.isBoss && e.weight > 0);
  // Higher arenas slightly boost elite/special zombie frequency
  const weights = entries.map((e) => {
    let w = e.weight;
    if (arenaIndex >= 1 && (e.special || e.multMin >= 15)) w *= 1.35;
    if (arenaIndex >= 2 && (e.special || e.multMin >= 25)) w *= 1.55;
    return w;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < entries.length; i++) {
    r -= weights[i];
    if (r <= 0) return entries[i].id;
  }
  return 'walker';
}

// Spawn a single enemy or small squad from top/left/right highway edges
export function spawnOrganicEnemy(arenaIndex, betScale) {
  const typeKey = pickRandomEnemyType(arenaIndex);
  const def = ENEMY_TYPES[typeKey];
  const created = [];

  // Choose spawn pattern: 50% top-to-bottom highway march, 50% cross-street dash (classic Fishing-Joy variety)
  const mode = Math.random();
  let x, y, vx, vy;
  const spd = def.speed * (0.9 + Math.random() * 0.25);

  if (typeKey === 'hoarder') {
    // Gold Hoarder sprints across screen horizontally so player rushes to burst it!
    const fromLeft = Math.random() < 0.5;
    x = fromLeft ? -45 : WORLD.WIDTH + 45;
    y = 220 + Math.random() * 410;
    vx = (fromLeft ? 1 : -1) * spd;
    vy = (Math.random() - 0.5) * 26;
    created.push(new Enemy(typeKey, x, y, vx, vy, betScale));
    return created;
  }

  if (mode < 0.55) {
    // March down the cyber highway
    x = 55 + Math.random() * (WORLD.WIDTH - 110);
    y = -def.radius - 20;
    const drift = (Math.random() - 0.5) * 32;
    vx = drift;
    vy = spd;
  } else {
    // Diagonal sweep from side alleyway
    const fromLeft = Math.random() < 0.5;
    x = fromLeft ? -def.radius - 15 : WORLD.WIDTH + def.radius + 15;
    y = 140 + Math.random() * 440;
    const ang = fromLeft
      ? (-0.32 + Math.random() * 0.72)
      : (Math.PI - 0.4 + Math.random() * 0.72);
    vx = Math.cos(ang) * spd;
    vy = Math.sin(ang) * spd;
  }

  // Walkers & crawlers often arrive in crisp 3-5 zombie mini-packs (like fish schools!)
  if (typeKey === 'walker' || typeKey === 'crawler') {
    const count = 3 + Math.floor(Math.random() * 3);
    const len = Math.hypot(vx, vy) || 1;
    const ux = vx / len;
    const uy = vy / len;
    for (let i = 0; i < count; i++) {
      const offsetBack = i * (def.radius * 2.15);
      const jitter = (i % 2 === 0 ? 1 : -1) * 14;
      created.push(
        new Enemy(
          typeKey,
          x - ux * offsetBack - uy * jitter,
          y - uy * offsetBack + ux * jitter,
          vx,
          vy,
          betScale,
          { wobbleAmp: 12 }
        )
      );
    }
  } else {
    created.push(new Enemy(typeKey, x, y, vx, vy, betScale));
  }
  return created;
}

export function spawnBoss(typeKey, betScale) {
  const def = ENEMY_TYPES[typeKey];
  const fromLeft = Math.random() < 0.5;
  if (typeKey === 'dragon') {
    // Sweeps dramatically diagonally across the entire screen
    const x = fromLeft ? -90 : WORLD.WIDTH + 90;
    const y = 210 + Math.random() * 160;
    const vx = (fromLeft ? 1 : -1) * def.speed;
    const vy = 16;
    return new Enemy('dragon', x, y, vx, vy, betScale, { wobbleAmp: 18, wobbleFreq: 1.1 });
  }
  // Mecha Tyrant marches straight down the central lanes
  const x = 130 + Math.random() * (WORLD.WIDTH - 260);
  const y = -80;
  return new Enemy('tyrant', x, y, (Math.random() - 0.5) * 18, def.speed, betScale, { wobbleAmp: 10 });
}

// Classic Fishing-Joy Geometric Formation Wave ("霓虹尸潮鱼阵")
export function spawnZombieTide(betScale) {
  const pattern = Math.floor(Math.random() * 3);
  const list = [];

  if (pattern === 0) {
    // Pattern A: Gold Hoarder Escort Ring + Twin Bomber Wings
    const center = new Enemy('hoarder', -60, 390, 62, 0, betScale, { formation: true });
    list.push(center);
    const ringCount = 8;
    for (let i = 0; i < ringCount; i++) {
      const ang = (i / ringCount) * Math.PI * 2;
      const guard = new Enemy('ripper', center.x, center.y, 62, 0, betScale, {
        formation: true,
        orbitCenter: center,
        orbitRadius: 96,
        orbitAngle: ang,
        orbitSpeed: 1.45,
      });
      list.push(guard);
    }
    // Outer walker ring
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      list.push(
        new Enemy('walker', center.x, center.y, 62, 0, betScale, {
          formation: true,
          orbitCenter: center,
          orbitRadius: 152,
          orbitAngle: ang,
          orbitSpeed: -0.95,
        })
      );
    }
  } else if (pattern === 1) {
    // Pattern B: Twin Parallel Neon Convoy (Left->Right upper, Right->Left lower, Tesla & Bomber cores!)
    for (let i = 0; i < 7; i++) {
      const type = i === 3 ? 'tesla' : i % 2 === 0 ? 'walker' : 'crawler';
      list.push(new Enemy(type, -50 - i * 68, 255, 76, 0, betScale, { formation: true }));
    }
    for (let i = 0; i < 7; i++) {
      const type = i === 3 ? 'bomber' : i % 2 === 0 ? 'ripper' : 'walker';
      list.push(new Enemy(type, WORLD.WIDTH + 50 + i * 68, 495, -76, 0, betScale, { formation: true }));
    }
    list.push(new Enemy('hoarder', 270, -55, 0, 56, betScale, { formation: true }));
  } else {
    // Pattern C: Giant V-Wedge Highway Stampede!
    const apexX = 270;
    list.push(new Enemy('bomber', apexX, -40, 0, 68, betScale, { formation: true }));
    list.push(new Enemy('tesla', apexX, -120, 0, 68, betScale, { formation: true }));
    for (let i = 1; i <= 5; i++) {
      const t = i === 3 ? 'ripper' : 'walker';
      list.push(new Enemy(t, apexX - i * 44, -40 - i * 52, 0, 68, betScale, { formation: true }));
      list.push(new Enemy(t, apexX + i * 44, -40 - i * 52, 0, 68, betScale, { formation: true }));
    }
  }
  return list;
}
