// Main Game Controller: Fishing-Joy Core Loop, Skills, Chain Kills, Bosses, Fever, & HUD

import {
  WORLD,
  ARENAS,
  ENEMY_TYPES,
  PAYOUT_ORDER,
  TURRET_TIERS,
  getTurretTier,
} from './config.js';
import { sound } from './audio.js';
import {
  Bullet,
  Turret,
  spawnOrganicEnemy,
  spawnBoss,
  spawnZombieTide,
} from './entities.js';
import { VFXManager } from './vfx.js';
import { GameRenderer } from './renderer.js';
import { assets } from './assets.js';

class CyberZombieGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new GameRenderer(this.canvas);
    this.vfx = new VFXManager();

    this.started = false;
    this.time = 0;
    this.arenaIndex = 0;
    this.arena = ARENAS[0];

    this.enemies = [];
    this.bullets = [];
    this.turrets = {
      player: new Turret('player', WORLD.PLAYER_X, WORLD.TURRET_Y, true, this.arena.defaultBet, 50000),
      aiLeft: new Turret('ai-left', WORLD.AI_LEFT_X, WORLD.TURRET_Y + 6, false, this.arena.aiBets[0], 184200),
      aiRight: new Turret('ai-right', WORLD.AI_RIGHT_X, WORLD.TURRET_Y + 6, false, this.arena.aiBets[1], 928500),
    };

    this.aiEnabled = true;
    this.skills = {
      spread: false,
      overclock: false,
      lock: false,
      auto: false,
    };

    // Progression & Dopamine Mechanics
    this.jackpotPool = 8888888;
    this.empCharge = 35; // Start partially charged so player reaches first Orbital Blast quickly!
    this.feverCharge = 0;
    this.feverActive = false;
    this.feverTimer = 0;
    this.feverDuration = 12;

    this.combo = 0;
    this.comboTimer = 0;
    this.bountyKills = 0;
    this.bountyTarget = 15;

    // Session Stats
    this.stats = {
      kills: 0,
      maxWin: 0,
      maxCombo: 0,
    };

    // Spawning Timers
    this.spawnTimer = 0;
    this.bossTimer = this.arena.bossInterval;
    this.tideTimer = 38;
    this.warningTimer = 0;
    this.bossIndex = 0;

    // Input State
    this.pointer = { x: WORLD.WIDTH / 2, y: WORLD.HEIGHT * 0.4, down: false };
    this.lockTargetId = null;
    this._uiSyncAccum = 0;
    this._uiCache = {};

    this._cacheDOM();
    this._buildStaticPanels();
    this._bindEvents();
    this.renderer.resize();
    assets.loadAll();
    this._seedInitialWave();
    this._syncUI();

    this.lastTs = performance.now();
    requestAnimationFrame((ts) => this._loop(ts));
  }

  _cacheDOM() {
    this.el = {
      ambient: document.getElementById('ambient-bg'),
      frame: document.getElementById('game-frame'),
      jackpotPool: document.getElementById('jackpot-pool'),
      bountyText: document.getElementById('bounty-text'),
      bountyReward: document.getElementById('bounty-reward'),
      bountyFill: document.getElementById('bounty-fill'),
      feverWrap: document.getElementById('fever-wrap'),
      feverTitle: document.getElementById('fever-title'),
      feverPct: document.getElementById('fever-pct'),
      feverFill: document.getElementById('fever-fill'),
      comboBadge: document.getElementById('combo-badge'),
      comboNum: document.getElementById('combo-num'),
      playerBet: document.getElementById('player-bet'),
      turretTierName: document.getElementById('turret-tier-name'),
      playerCoins: document.getElementById('player-coins'),
      playerWallet: document.getElementById('player-wallet'),
      aiLeftBay: document.getElementById('ai-left-bay'),
      aiLeftBet: document.getElementById('ai-left-bet'),
      aiLeftCoins: document.getElementById('ai-left-coins'),
      aiRightBay: document.getElementById('ai-right-bay'),
      aiRightBet: document.getElementById('ai-right-bet'),
      aiRightCoins: document.getElementById('ai-right-coins'),
      warningBanner: document.getElementById('warning-banner'),
      warnTop: document.getElementById('warn-top'),
      warnMain: document.getElementById('warn-main'),
      warnSub: document.getElementById('warn-sub'),
      empBtn: document.getElementById('skill-emp'),
      empFill: document.getElementById('emp-fill'),
      empLabel: document.getElementById('emp-label'),
      startOverlay: document.getElementById('start-overlay'),
      arenaModal: document.getElementById('arena-modal'),
      statKills: document.getElementById('stat-kills'),
      statMaxWin: document.getElementById('stat-maxwin'),
      statMaxCombo: document.getElementById('stat-maxcombo'),
    };
  }

  _buildStaticPanels() {
    // Populate Arena Selector (Desktop & Mobile Modal)
    const renderArenas = (container) => {
      if (!container) return;
      container.innerHTML = '';
      ARENAS.forEach((a, idx) => {
        const btn = document.createElement('button');
        btn.className = `arena-item ${idx === this.arenaIndex ? 'active' : ''}`;
        btn.innerHTML = `
          <div class="arena-top">
            <span>${a.name}</span>
            <span class="arena-badge">${a.badge}</span>
          </div>
          <div class="arena-meta">${a.desc}</div>
        `;
        btn.addEventListener('click', () => {
          sound.playUiClick();
          this.switchArena(idx);
          this.el.arenaModal.classList.add('hidden');
        });
        container.appendChild(btn);
      });
    };
    this._renderArenasAll = () => {
      renderArenas(document.getElementById('arena-selector'));
      renderArenas(document.getElementById('arena-modal-list'));
    };
    this._renderArenasAll();

    // Populate Enemy Payout Table (Right Side Panel)
    const list = document.getElementById('payout-list');
    if (list) {
      list.innerHTML = '';
      for (const key of PAYOUT_ORDER) {
        const def = ENEMY_TYPES[key];
        const row = document.createElement('div');
        row.className = `payout-row ${def.isBoss ? 'boss' : ''}`;
        row.innerHTML = `
          <div class="payout-dot" style="background:${def.color}; color:${def.color}"></div>
          <div class="payout-info">
            <div class="payout-name">${def.name}</div>
            <div class="payout-desc">${def.desc}</div>
          </div>
          <div class="payout-mult">×${def.multMin}${def.multMax > def.multMin ? '~' + def.multMax : ''}</div>
        `;
        list.appendChild(row);
      }
    }
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.renderer.resize());

    // Start Game Button
    document.getElementById('btn-start-game').addEventListener('click', () => {
      this.started = true;
      sound.init();
      sound.playFeverStart();
      this.el.startOverlay.classList.add('hidden');
      this.vfx.spawnText(WORLD.WIDTH / 2, WORLD.HEIGHT * 0.45, '开始猎杀!', {
        color: '#00f5ff',
        size: 32,
        sub: '点击画面开火 · 爆金狂欢',
      });
    });

    // Canvas Pointer Aim & Fire
    const toWorld = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * WORLD.WIDTH,
        y: ((e.clientY - rect.top) / rect.height) * WORLD.HEIGHT,
      };
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.started) return;
      sound.init();
      const pt = toWorld(e);
      this.pointer.x = pt.x;
      this.pointer.y = pt.y;
      this.pointer.down = true;
      this._aimPlayerTo(pt.x, pt.y);

      // If Lock-On is active, clicking near an enemy explicitly locks onto it
      if (this.skills.lock) {
        const clicked = this._findEnemyAt(pt.x, pt.y);
        if (clicked) this.lockTargetId = clicked.id;
      }
      this._tryFirePlayer();
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.started) return;
      const pt = toWorld(e);
      if (pt.x >= 0 && pt.x <= WORLD.WIDTH && pt.y >= 0 && pt.y <= WORLD.HEIGHT) {
        this.pointer.x = pt.x;
        this.pointer.y = pt.y;
        if (!this.skills.lock) {
          this._aimPlayerTo(pt.x, pt.y);
        }
      }
    });

    window.addEventListener('pointerup', () => {
      this.pointer.down = false;
    });

    // Mouse wheel changes bet tier
    this.canvas.addEventListener('wheel', (e) => {
      if (!this.started) return;
      e.preventDefault();
      this.stepBet(e.deltaY < 0 ? 1 : -1);
    }, { passive: false });

    // Bet Controls
    document.getElementById('btn-bet-minus').addEventListener('click', () => this.stepBet(-1));
    document.getElementById('btn-bet-plus').addEventListener('click', () => this.stepBet(1));

    // Skill Buttons
    document.querySelectorAll('.skill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!this.started) return;
        sound.init();
        const sk = btn.dataset.skill;
        if (sk === 'emp') {
          this.triggerOrbitalBlast();
        } else {
          this.toggleSkill(sk);
        }
      });
    });

    // Left Quick Buttons
    document.getElementById('btn-free-coins').addEventListener('click', () => {
      sound.init();
      sound.playJackpot(1);
      const gift = Math.max(50000, this.turrets.player.bet * 100);
      this.turrets.player.coins += gift;
      this.vfx.spawnCoinFountain({
        x: WORLD.WIDTH * 0.25,
        y: WORLD.HEIGHT * 0.65,
        count: 26,
        totalValue: 0,
        targetX: WORLD.PLAYER_X,
        targetY: WORLD.TURRET_Y + 35,
        isPlayer: true,
        onCollect: () => {
          sound.playCoinCollect();
          this._pulseWallet();
        },
      });
      this.vfx.spawnText(WORLD.WIDTH / 2, WORLD.HEIGHT * 0.52, `+${gift.toLocaleString()}`, {
        color: '#ffd43b',
        size: 30,
        sub: '🎁 军火补给到账!',
      });
    });

    document.getElementById('btn-spawn-boss').addEventListener('click', () => {
      if (!this.started) return;
      sound.init();
      this.triggerBossWave();
    });

    document.getElementById('btn-spawn-tide').addEventListener('click', () => {
      if (!this.started) return;
      sound.init();
      this.triggerZombieTideWave();
    });

    // Top Action Toggles
    const btnBgm = document.getElementById('btn-bgm');
    btnBgm.addEventListener('click', () => {
      const next = !sound.bgmEnabled;
      sound.setBgm(next);
      btnBgm.classList.toggle('active', next);
    });

    const btnSfx = document.getElementById('btn-sfx');
    btnSfx.addEventListener('click', () => {
      const next = !sound.sfxEnabled;
      sound.setSfx(next);
      btnSfx.classList.toggle('active', next);
    });

    const btnAi = document.getElementById('btn-ai');
    btnAi.addEventListener('click', () => {
      this.aiEnabled = !this.aiEnabled;
      btnAi.classList.toggle('active', this.aiEnabled);
      this.el.aiLeftBay.classList.toggle('disabled', !this.aiEnabled);
      this.el.aiRightBay.classList.toggle('disabled', !this.aiEnabled);
      sound.playUiClick();
    });

    // Mobile Arena Modal
    document.getElementById('btn-room-mobile').addEventListener('click', () => {
      this.el.arenaModal.classList.remove('hidden');
    });
    document.getElementById('btn-close-modal').addEventListener('click', () => {
      this.el.arenaModal.classList.add('hidden');
    });

    // Keyboard Shortcuts
    window.addEventListener('keydown', (e) => {
      if (!this.started) {
        if (e.code === 'Space' || e.code === 'Enter') {
          document.getElementById('btn-start-game').click();
        }
        return;
      }
      if (e.key === '1') this.toggleSkill('spread');
      else if (e.key === '2') this.toggleSkill('overclock');
      else if (e.key === '3') this.toggleSkill('lock');
      else if (e.key === '4') this.toggleSkill('auto');
      else if (e.code === 'Space') {
        e.preventDefault();
        this.triggerOrbitalBlast();
      } else if (e.key === '=' || e.key === '+' || e.key === 'ArrowUp') {
        this.stepBet(1);
      } else if (e.key === '-' || e.key === '_' || e.key === 'ArrowDown') {
        this.stepBet(-1);
      }
    });
  }

  switchArena(index) {
    this.arenaIndex = index;
    this.arena = ARENAS[index];
    this.enemies = [];
    this.bullets = [];
    this.turrets.player.bet = this.arena.defaultBet;
    this.turrets.aiLeft.bet = this.arena.aiBets[0];
    this.turrets.aiRight.bet = this.arena.aiBets[1];
    this.bossTimer = this.arena.bossInterval * 0.7;
    this.tideTimer = 28;
    // Ensure player has comfortable bankroll for higher rooms
    if (this.turrets.player.coins < this.arena.defaultBet * 60) {
      this.turrets.player.coins = Math.max(this.turrets.player.coins, this.arena.defaultBet * 120);
    }
    this._seedInitialWave();
    this._renderArenasAll();
    this._syncUI();
    this.vfx.spawnText(WORLD.WIDTH / 2, WORLD.HEIGHT * 0.42, this.arena.name, {
      color: '#00f5ff',
      size: 28,
      sub: `进入 ${this.arena.badge}`,
    });
  }

  stepBet(dir) {
    const bets = this.arena.bets;
    let idx = bets.indexOf(this.turrets.player.bet);
    if (idx === -1) idx = 0;
    const nextIdx = Math.max(0, Math.min(bets.length - 1, idx + dir));
    if (nextIdx !== idx) {
      const oldTier = getTurretTier(this.turrets.player.bet).name;
      this.turrets.player.bet = bets[nextIdx];
      const newTier = getTurretTier(this.turrets.player.bet).name;
      sound.playUiClick();
      if (newTier !== oldTier) {
        this.vfx.spawnImpactSparks(WORLD.PLAYER_X, WORLD.TURRET_Y, '#ffd43b', 18);
        this.vfx.spawnText(WORLD.PLAYER_X, WORLD.TURRET_Y - 58, newTier, {
          color: '#ffd43b',
          size: 18,
          sub: '炮台形态进化!',
        });
      }
      this._syncUI();
    }
  }

  toggleSkill(name) {
    this.skills[name] = !this.skills[name];
    sound.playUiClick();
    if (name === 'lock' && this.skills.lock) {
      this._autoPickLockTarget();
    }
    this._syncUI();
  }

  _seedInitialWave() {
    for (let i = 0; i < 6; i++) {
      const group = spawnOrganicEnemy(this.arenaIndex, this.arena.defaultBet);
      for (const e of group) {
        e.x = 65 + Math.random() * (WORLD.WIDTH - 130);
        e.y = 140 + Math.random() * 440;
        this.enemies.push(e);
      }
    }
  }

  _findEnemyAt(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < e.radius + 26 && d < bestD) {
        best = e;
        bestD = d;
      }
    }
    return best;
  }

  _autoPickLockTarget() {
    // Prefer Bosses > Specials > Highest Multiplier currently on screen
    let best = null;
    let bestScore = -1;
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.x < 10 || e.x > WORLD.WIDTH - 10 || e.y < WORLD.PLAY_TOP || e.y > WORLD.PLAY_BOTTOM - 30) continue;
      const score = (e.def.isBoss ? 10000 : 0) + (e.def.special ? 1000 : 0) + e.mult;
      if (score > bestScore) {
        best = e;
        bestScore = score;
      }
    }
    this.lockTargetId = best ? best.id : null;
    return best;
  }

  _getLockTarget() {
    if (!this.skills.lock) return null;
    let t = this.enemies.find((e) => e.id === this.lockTargetId && !e.dead);
    if (!t || t.x < 0 || t.x > WORLD.WIDTH || t.y < WORLD.PLAY_TOP - 20 || t.y > WORLD.PLAY_BOTTOM) {
      t = this._autoPickLockTarget();
    }
    return t;
  }

  _aimPlayerTo(x, y) {
    const t = this.turrets.player;
    let ang = Math.atan2(y - t.y, x - t.x);
    // Clamp upward firing arc so turret doesn't aim straight down into console
    if (ang > -0.18 && ang < Math.PI / 2) ang = -0.18;
    if (ang >= Math.PI / 2 || ang < -Math.PI + 0.18) ang = -Math.PI + 0.18;
    t.angle = ang;
  }

  _tryFirePlayer() {
    const t = this.turrets.player;
    if (t.fireCd > 0) return;

    const shotCount = this.skills.spread ? (this.feverActive ? 5 : 3) : 1;
    const totalCost = t.bet * (this.skills.spread ? (this.feverActive ? 3 : 2) : 1);

    // Never stall the fun in demo mode: auto rescue reload if broke!
    if (t.coins < totalCost) {
      const rescue = Math.max(20000, this.arena.defaultBet * 80);
      t.coins += rescue;
      sound.playJackpot(1);
      this.vfx.spawnText(WORLD.WIDTH / 2, WORLD.HEIGHT * 0.55, `+${rescue.toLocaleString()}`, {
        color: '#00f5ff',
        size: 26,
        sub: '🎁 废土救济补给自动发放!',
      });
    }

    t.coins -= totalCost;
    this.jackpotPool += Math.round(totalCost * 0.35);

    const tier = getTurretTier(t.bet);
    const tierIndex = TURRET_TIERS.indexOf(tier);
    const rate = this.skills.overclock || this.feverActive ? 0.088 : 0.155;
    t.fireCd = rate;
    t.recoil = 10;
    t.muzzleFlash = 1;

    const lockTarget = this._getLockTarget();
    if (lockTarget) {
      this._aimPlayerTo(lockTarget.x, lockTarget.y);
    } else if (this.skills.auto && !this.pointer.down) {
      // Auto-sweep towards closest high-value target
      const autoT = this._autoPickLockTarget();
      if (autoT) this._aimPlayerTo(autoT.x, autoT.y);
    }

    const muzzleDist = 42;
    const mx = t.x + Math.cos(t.angle) * muzzleDist;
    const my = t.y + Math.sin(t.angle) * muzzleDist;
    this.vfx.spawnShellCasing(t.x, t.y, t.angle);
    const angles = shotCount === 1
      ? [0]
      : shotCount === 3
      ? [-0.14, 0, 0.14]
      : [-0.24, -0.12, 0, 0.12, 0.24];

    for (const offset of angles) {
      if (this.bullets.length >= 70) {
        const aiIdx = this.bullets.findIndex((b) => b.owner !== 'player');
        this.bullets.splice(aiIdx >= 0 ? aiIdx : 0, 1);
      }
      this.bullets.push(
        new Bullet({
          x: mx,
          y: my,
          angle: t.angle + offset,
          speed: tier.speed * (this.skills.overclock ? 1.15 : 1) * (0.96 + Math.random() * 0.08),
          bet: t.bet,
          owner: 'player',
          color: this.feverActive ? '#ffd43b' : tier.color,
          accent: this.skills.overclock ? '#ff6b1a' : tier.accent,
          radius: tier.bulletR,
          targetId: this.skills.lock && lockTarget ? lockTarget.id : null,
          isOverclock: this.skills.overclock || this.feverActive,
        })
      );
    }
    sound.playShot(tierIndex, shotCount > 1);
  }

  _updateAITurret(turret, dt) {
    if (!this.aiEnabled) return;
    turret.aiRetargetCd -= dt;
    let target = this.enemies.find((e) => e.id === turret.aiTargetId && !e.dead);
    if (!target || turret.aiRetargetCd <= 0) {
      const candidates = this.enemies.filter(
        (e) => !e.dead && e.y > WORLD.PLAY_TOP && e.y < WORLD.PLAY_BOTTOM - 60 && e.x > 30 && e.x < WORLD.WIDTH - 30
      );
      if (candidates.length) {
        target = candidates[Math.floor(Math.random() * candidates.length)];
        turret.aiTargetId = target.id;
      }
      turret.aiRetargetCd = 1.6 + Math.random() * 1.8;
    }

    if (target) {
      const desired = Math.atan2(target.y - turret.y, target.x - turret.x);
      turret.angle += (desired - turret.angle) * Math.min(1, dt * 8);
      if (turret.fireCd <= 0) {
        turret.fireCd = 0.32 + Math.random() * 0.24;
        turret.recoil = 7;
        turret.muzzleFlash = 0.8;
        if (turret.coins < turret.bet) turret.coins += turret.bet * 200;
        turret.coins -= turret.bet;
        const mx = turret.x + Math.cos(turret.angle) * 32;
        const my = turret.y + Math.sin(turret.angle) * 32;
        this.bullets.push(
          new Bullet({
            x: mx,
            y: my,
            angle: turret.angle,
            speed: 960,
            bet: turret.bet,
            owner: turret.id,
            color: '#4fc3f7',
            accent: '#ffb74d',
            radius: 5.5,
          })
        );
      }
    }
  }

  triggerBossWave() {
    const bossTypes = ['tyrant', 'dragon'];
    const typeKey = bossTypes[this.bossIndex % bossTypes.length];
    this.bossIndex++;
    const boss = spawnBoss(typeKey, this.arena.defaultBet);
    this.enemies.push(boss);

    sound.playBossSiren();
    this.vfx.addShake(10);
    this._showWarning(
      '⚠ WARNING // HIGH THREAT ⚠',
      `${boss.def.name} 降临！`,
      `超高赏金 ×${boss.mult} 倍 · 击杀触发赛博大满贯！`
    );
  }

  triggerZombieTideWave() {
    const wave = spawnZombieTide(this.arena.defaultBet);
    this.enemies.push(...wave);
    sound.playFeverStart();
    this._showWarning(
      '⚡ NEON ZOMBIE TIDE ⚡',
      '霓虹尸潮阵型来袭！',
      '黄金财宝尸 + 连锁核爆怪密集出没 · 狂刷爆金！'
    );
  }

  triggerOrbitalBlast() {
    if (this.empCharge < 100) {
      this.vfx.spawnText(WORLD.WIDTH * 0.72, WORLD.HEIGHT * 0.74, `充能 ${Math.floor(this.empCharge)}%`, {
        color: '#00f5ff',
        size: 16,
      });
      return;
    }
    this.empCharge = 0;
    sound.playExplosion(true);
    sound.playLightning();

    this.vfx.spawnOrbitalBeam(WORLD.WIDTH / 2);
    this.vfx.addHitStop(0.085);
    this.vfx.addShake(24);
    this.vfx.addFlash('#00f5ff', 0.55);
    this.vfx.addChroma(0.4);
    this.vfx.spawnText(WORLD.WIDTH / 2, WORLD.HEIGHT * 0.34, '☢ 轨道核爆清屏! ☢', {
      color: '#7cff00',
      size: 30,
      sub: 'ORBITAL RAILGUN OVERDRIVE',
      life: 1.4,
    });

    // Slam every active enemy on screen with massive damage!
    const bet = this.turrets.player.bet;
    let totalBlastWin = 0;
    const targets = this.enemies.filter((e) => !e.dead && e.y > 40 && e.y < WORLD.PLAY_BOTTOM);
    for (const e of targets) {
      const dmg = bet * (e.def.isBoss ? 22 : 45);
      e.hp -= dmg;
      e.hitFlash = 1;
      e.shake = 1;
      this.vfx.spawnLightning(WORLD.WIDTH / 2, WORLD.PLAY_TOP, e.x, e.y, '#7cff00');
      if (e.hp <= 0) {
        totalBlastWin += this._killEnemy(e, 'player', bet, { suppressSmallBanner: true, fromChain: true });
      }
    }

    if (totalBlastWin >= bet * 20) {
      sound.playJackpot(3);
      this.vfx.triggerJackpot({
        level: totalBlastWin >= bet * 80 ? 3 : 2,
        title: totalBlastWin >= bet * 80 ? '☢ 核爆赛博大满贯!' : '☢ 轨道核爆超级爆金!',
        subtitle: `一发清屏狂揽 ${targets.length} 只丧尸！`,
        amount: totalBlastWin,
        targetX: WORLD.PLAYER_X,
        targetY: WORLD.TURRET_Y + 35,
      });
    }
    this._syncUI();
  }

  _showWarning(top, main, sub) {
    this.el.warnTop.textContent = top;
    this.el.warnMain.textContent = main;
    this.el.warnSub.textContent = sub;
    this.el.warningBanner.classList.remove('hidden');
    this.warningTimer = 2.6;
  }

  _handleBulletHit(bullet, enemy) {
    const isPlayer = bullet.owner === 'player';
    const critChance = isPlayer
      ? (this.feverActive ? 0.32 : bullet.isOverclock ? 0.24 : 0.13)
      : 0.08;
    const isCrit = Math.random() < critChance;
    const dmg = bullet.bet * (0.95 + Math.random() * 0.25) * (isCrit ? 1.65 : 1);

    enemy.hp -= dmg;
    enemy.hitFlash = 1;
    enemy.shake = isCrit ? 0.9 : 0.4;

    this.vfx.spawnImpactSparks(
      bullet.x,
      bullet.y,
      isCrit ? '#ffd43b' : bullet.color,
      isCrit ? 9 : 4
    );

    if (isPlayer) {
      sound.playHit(isCrit);
      this.empCharge = Math.min(100, this.empCharge + 0.32);

      // Gold Hoarder spills bonus coins EVERY time player hits it!
      if (enemy.typeKey === 'hoarder' && enemy.goldTrailCd <= 0 && enemy.hp > 0) {
        enemy.goldTrailCd = 0.16;
        const spill = Math.round(bullet.bet * 1.6);
        this.vfx.spawnCoinFountain({
          x: enemy.x,
          y: enemy.y,
          count: 5,
          totalValue: spill,
          targetX: WORLD.PLAYER_X,
          targetY: WORLD.TURRET_Y + 35,
          isPlayer: true,
          onCollect: (c) => this._creditTurret('player', c.value),
        });
        this.vfx.spawnText(enemy.x, enemy.y - 24, `+${spill}`, { color: '#ffd43b', size: 15, life: 0.65 });
      }

      // Tyrant Armor Break at 50% HP!
      if (enemy.typeKey === 'tyrant' && !enemy.armorBroken && enemy.hp <= enemy.maxHp * 0.5 && enemy.hp > 0) {
        enemy.armorBroken = true;
        sound.playExplosion(false);
        this.vfx.addShake(10);
        this.vfx.spawnKillExplosion(enemy.x, enemy.y, '#ffd43b', '#ff2a9d', false);
        const breakBonus = bullet.bet * 18;
        this.vfx.spawnCoinFountain({
          x: enemy.x,
          y: enemy.y,
          count: 26,
          totalValue: breakBonus,
          targetX: WORLD.PLAYER_X,
          targetY: WORLD.TURRET_Y + 35,
          isPlayer: true,
          onCollect: (c) => this._creditTurret('player', c.value),
        });
        this.vfx.spawnText(enemy.x, enemy.y - 42, `+${breakBonus.toLocaleString()}`, {
          color: '#ffd43b',
          size: 24,
          sub: '💥 破甲爆金!',
        });
      }
    }

    // Fishing-Joy probabilistic instant-crit capture (gives that thrilling surprise pop!)
    const instantBreakChance = isPlayer
      ? Math.min(0.14, (bullet.bet / Math.max(1, enemy.maxHp)) * (this.feverActive ? 0.42 : 0.28))
      : 0.02;

    if (enemy.hp <= 0 || Math.random() < instantBreakChance) {
      this._killEnemy(enemy, bullet.owner, bullet.bet, { instantCrit: enemy.hp > 0 });
    }
  }

  _killEnemy(enemy, owner, bet, opts = {}) {
    if (enemy.dead) return 0;
    enemy.dead = true;

    const isPlayer = owner === 'player';
    const def = enemy.def;
    const ownerTurret =
      owner === 'player'
        ? this.turrets.player
        : owner === 'ai-left'
        ? this.turrets.aiLeft
        : this.turrets.aiRight;

    // Update Combo, Fever, EMP, Bounty for Player
    let comboMult = 1;
    let feverMult = 1;
    if (isPlayer) {
      this.stats.kills++;
      this.combo++;
      this.comboTimer = 3.2;
      if (this.combo > this.stats.maxCombo) this.stats.maxCombo = this.combo;
      comboMult = 1 + Math.min(0.5, this.combo * 0.02);

      if (this.feverActive) {
        feverMult = 2;
      } else {
        this.feverCharge = Math.min(100, this.feverCharge + def.feverGain);
        if (this.feverCharge >= 100) {
          this._activateFever();
        }
      }

      if (!opts.fromChain) {
        this.empCharge = Math.min(100, this.empCharge + def.empGain);
      }

      this._advanceBounty();
      this._popComboBadge();
    }

    const payout = Math.round(bet * enemy.mult * feverMult * comboMult);
    if (isPlayer && payout > this.stats.maxWin) this.stats.maxWin = payout;

    // Explosion VFX + Sound
    const isBig = def.isBoss || def.special || enemy.mult >= 25;
    this.vfx.spawnKillExplosion(enemy.x, enemy.y, def.color, def.accent, isBig);

    if (isPlayer) {
      if (def.isBoss) {
        sound.playJackpot(3);
        this.vfx.addHitStop(0.035);
      } else if (def.special) {
        sound.playExplosion(false);
        this.vfx.addShake(10);
      } else {
        sound.playKill(enemy.mult >= 15 ? 2 : 1);
        if (enemy.mult >= 15) this.vfx.addShake(5);
      }
    }

    // Coin Fountain -> flies straight into killer's turret wallet!
    const coinCount = isPlayer
      ? Math.round(def.coins * (this.feverActive ? 1.35 : 1))
      : Math.min(12, Math.max(4, Math.floor(def.coins * 0.3)));

    this.vfx.spawnCoinFountain({
      x: enemy.x,
      y: enemy.y,
      count: coinCount,
      totalValue: payout,
      targetX: ownerTurret.x,
      targetY: ownerTurret.y + 30,
      isPlayer,
      onCollect: (c) => this._creditTurret(owner, c.value),
    });

    // Crisp Floating Reward Text
    if (isPlayer) {
      const subTag = opts.instantCrit
        ? '⚡ 一击必杀暴击!'
        : this.feverActive
        ? '🔥 狂潮×2爆金!'
        : def.special === 'bomb'
        ? '💥 核能连爆!'
        : def.special === 'lightning'
        ? '⚡ 高压连锁!'
        : '';

      this.vfx.spawnText(enemy.x, enemy.y - 12, `+${payout.toLocaleString()}`, {
        color: enemy.mult >= 15 || this.feverActive ? '#ffd43b' : '#7cff00',
        size: def.isBoss ? 36 : enemy.mult >= 15 ? 26 : 19,
        sub: subTag,
      });

      // Escalating Jackpot Celebration Banners!
      if (!opts.suppressSmallBanner) {
        const ratio = payout / bet;
        if (def.isBoss || ratio >= 95) {
          this.vfx.triggerJackpot({
            level: 3,
            title: enemy.typeKey === 'dragon' ? '🐉 赛博尸龙大满贯!' : '👑 赛博超级大满贯!',
            subtitle: `${def.name} ×${enemy.mult} ${this.feverActive ? '× 狂潮翻倍' : ''}`,
            amount: payout,
            targetX: WORLD.PLAYER_X,
            targetY: WORLD.TURRET_Y + 35,
          });
        } else if (ratio >= 40) {
          sound.playJackpot(2);
          this.vfx.triggerJackpot({
            level: 2,
            title: '💎 超级爆金 MEGA WIN!',
            subtitle: `${def.name} 疯狂喷金！`,
            amount: payout,
            targetX: WORLD.PLAYER_X,
            targetY: WORLD.TURRET_Y + 35,
          });
        } else if (ratio >= 18) {
          sound.playJackpot(1);
          this.vfx.triggerJackpot({
            level: 1,
            title: '🔥 暴富爆金 BIG WIN!',
            subtitle: `${def.name} ×${enemy.mult}`,
            amount: payout,
            targetX: WORLD.PLAYER_X,
            targetY: WORLD.TURRET_Y + 35,
          });
        }
      }
    }

    // === SPECIAL CHAIN ABILITIES ===
    if (def.special === 'bomb' && !opts.fromChain) {
      this._triggerBombChain(enemy, owner, bet);
    } else if (def.special === 'lightning' && !opts.fromChain) {
      this._triggerLightningChain(enemy, owner, bet);
    } else if ((def.special === 'roulette' || def.special === 'megaboss') && isPlayer) {
      // Bonus Lucky Multiplier Roulette right over the Boss kill!
      const rollChoices = enemy.typeKey === 'dragon' ? [2, 3, 5] : [2, 2, 3];
      const bonusMult = rollChoices[Math.floor(Math.random() * rollChoices.length)];
      const extraBonus = Math.round(payout * (bonusMult - 1) * 0.5);
      this.vfx.spawnRoulette(enemy.x, enemy.y - 30, bonusMult, (r) => {
        sound.playJackpot(3);
        this.vfx.addShake(16);
        this.vfx.spawnConfetti(45);
        this.vfx.spawnCoinFountain({
          x: r.x,
          y: r.y,
          count: 55,
          totalValue: extraBonus,
          targetX: WORLD.PLAYER_X,
          targetY: WORLD.TURRET_Y + 35,
          isPlayer: true,
          onCollect: (c) => this._creditTurret('player', c.value),
        });
        this.vfx.spawnText(r.x, r.y - 54, `+${extraBonus.toLocaleString()}`, {
          color: '#ffd43b',
          size: 30,
          sub: `🎰 幸运轮盘 ×${bonusMult} 追加暴击!`,
        });
      });
    }

    return payout;
  }

  _triggerBombChain(source, owner, bet) {
    const blastRadius = 185;
    this.vfx.shockwaves.push({
      x: source.x,
      y: source.y,
      radius: 14,
      maxRadius: blastRadius,
      color: '#ff6b1a',
      lineWidth: 9,
      life: 0.45,
      maxLife: 0.45,
    });
    if (owner === 'player') {
      sound.playExplosion(true);
      this.vfx.addShake(15);
      this.vfx.addFlash('#ff6b1a', 0.28);
    }
    let chainTotal = 0;
    for (const other of this.enemies) {
      if (other.dead || other.id === source.id) continue;
      if (Math.hypot(other.x - source.x, other.y - source.y) <= blastRadius + other.radius) {
        if (other.def.isBoss) {
          other.hp -= bet * 20;
          other.hitFlash = 1;
        } else {
          chainTotal += this._killEnemy(other, owner, bet, { fromChain: true, suppressSmallBanner: true });
        }
      }
    }
    if (owner === 'player' && chainTotal > 0) {
      this.vfx.spawnText(source.x, source.y - 50, `连锁 +${chainTotal.toLocaleString()}`, {
        color: '#ff9944',
        size: 24,
        sub: '☢ 核爆连杀!',
      });
    }
  }

  _triggerLightningChain(source, owner, bet) {
    if (owner === 'player') {
      sound.playLightning();
      this.vfx.addShake(12);
    }
    // Find up to 6 closest non-boss zombies (or zap bosses for heavy damage)
    const nearby = this.enemies
      .filter((e) => !e.dead && e.id !== source.id && e.y > WORLD.PLAY_TOP - 20 && e.y < WORLD.PLAY_BOTTOM)
      .sort((a, b) => Math.hypot(a.x - source.x, a.y - source.y) - Math.hypot(b.x - source.x, b.y - source.y))
      .slice(0, 6);

    let chainTotal = 0;
    for (const target of nearby) {
      this.vfx.spawnLightning(source.x, source.y, target.x, target.y, '#00f5ff');
      if (target.def.isBoss) {
        target.hp -= bet * 18;
        target.hitFlash = 1;
      } else {
        chainTotal += this._killEnemy(target, owner, bet, { fromChain: true, suppressSmallBanner: true });
      }
    }
    if (owner === 'player' && chainTotal > 0) {
      this.vfx.spawnText(source.x, source.y - 50, `电链 +${chainTotal.toLocaleString()}`, {
        color: '#00f5ff',
        size: 24,
        sub: `⚡ 高压串联 ${nearby.length} 杀!`,
      });
    }
  }

  _activateFever() {
    this.feverActive = true;
    this.feverTimer = this.feverDuration;
    this.feverCharge = 100;
    sound.setFever(true);
    sound.playFeverStart();
    this.el.ambient.classList.add('fever');
    this.el.frame.classList.add('fever-active');
    this.el.feverWrap.classList.add('active');
    this.vfx.addFlash('#ffd43b', 0.4);
    this.vfx.addShake(12);
    this.vfx.spawnConfetti(35);
    this.vfx.spawnText(WORLD.WIDTH / 2, WORLD.HEIGHT * 0.36, '🔥 霓虹狂潮 FEVER! 🔥', {
      color: '#ffd43b',
      size: 30,
      sub: '全场爆金 ×2 倍 · 火力全开！',
      life: 1.5,
    });
  }

  _endFever() {
    this.feverActive = false;
    this.feverCharge = 0;
    sound.setFever(false);
    this.el.ambient.classList.remove('fever');
    this.el.frame.classList.remove('fever-active');
    this.el.feverWrap.classList.remove('active');
  }

  _advanceBounty() {
    this.bountyKills++;
    if (this.bountyKills >= this.bountyTarget) {
      this.bountyKills = 0;
      const bonus = this.turrets.player.bet * 45;
      this.bountyTarget = Math.min(35, this.bountyTarget + 5);
      sound.playJackpot(2);
      this.vfx.spawnConfetti(32);
      this.vfx.spawnCoinFountain({
        x: WORLD.WIDTH / 2,
        y: 150,
        count: 42,
        totalValue: bonus,
        targetX: WORLD.PLAYER_X,
        targetY: WORLD.TURRET_Y + 35,
        isPlayer: true,
        onCollect: (c) => this._creditTurret('player', c.value),
      });
      this.vfx.spawnText(WORLD.WIDTH / 2, 185, `+${bonus.toLocaleString()}`, {
        color: '#ffd43b',
        size: 28,
        sub: '🎁 猎杀补给箱开启!',
      });
    }
  }

  _creditTurret(owner, amount) {
    if (amount <= 0) return;
    if (owner === 'player') {
      this.turrets.player.coins += amount;
      sound.playCoinCollect();
      this._pulseWallet();
    } else if (owner === 'ai-left') {
      this.turrets.aiLeft.coins += amount;
    } else {
      this.turrets.aiRight.coins += amount;
    }
  }

  _pulseWallet() {
    const w = this.el.playerWallet;
    w.classList.add('pulse');
    clearTimeout(this._walletPulseT);
    this._walletPulseT = setTimeout(() => w.classList.remove('pulse'), 85);
  }

  _popComboBadge() {
    const b = this.el.comboBadge;
    b.classList.remove('hidden');
    b.classList.add('pop');
    clearTimeout(this._comboPopT);
    this._comboPopT = setTimeout(() => b.classList.remove('pop'), 110);
  }

  _update(dt) {
    this.time += dt;
    this.jackpotPool += Math.round(dt * 185);

    // Hit-stop freezes world simulation briefly for visceral punch while keeping VFX/shake alive
    if (this.vfx.hitStop > 0) {
      this.vfx.hitStop = Math.max(0, this.vfx.hitStop - dt);
      this.vfx.update(dt * 0.35);
      return;
    }

    this.renderer.updateAmbient(dt, this.feverActive);

    // Warning banner countdown
    if (this.warningTimer > 0) {
      this.warningTimer -= dt;
      if (this.warningTimer <= 0) {
        this.el.warningBanner.classList.add('hidden');
      }
    }

    // Fever countdown
    if (this.feverActive) {
      this.feverTimer -= dt;
      this.feverCharge = Math.max(0, (this.feverTimer / this.feverDuration) * 100);
      if (this.feverTimer <= 0) {
        this._endFever();
      }
    }

    // Combo decay
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.el.comboBadge.classList.add('hidden');
      }
    }

    // Turrets update
    this.turrets.player.update(dt);
    this.turrets.aiLeft.update(dt);
    this.turrets.aiRight.update(dt);

    if (this.started) {
      // Player continuous fire when holding pointer or AUTO skill active
      if (this.pointer.down || this.skills.auto) {
        this._tryFirePlayer();
      }
      this._updateAITurret(this.turrets.aiLeft, dt);
      this._updateAITurret(this.turrets.aiRight, dt);

      // Spawner: organic squads, scheduled Bosses & Zombie Tides
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.enemies.length < this.arena.maxEnemies) {
        this.spawnTimer = this.arena.spawnRate * (0.75 + Math.random() * 0.5);
        const squad = spawnOrganicEnemy(this.arenaIndex, this.arena.defaultBet);
        this.enemies.push(...squad);
      }

      this.bossTimer -= dt;
      if (this.bossTimer <= 0) {
        this.bossTimer = this.arena.bossInterval;
        const hasBoss = this.enemies.some((e) => !e.dead && e.def.isBoss);
        if (!hasBoss) this.triggerBossWave();
      }

      this.tideTimer -= dt;
      if (this.tideTimer <= 0) {
        this.tideTimer = 44;
        this.triggerZombieTideWave();
      }
    }

    // Update Enemies
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.update(dt);
      if (e.dead || e.isOutOfBounds()) {
        this.enemies.splice(i, 1);
      }
    }

    // Update Bullets & Collision Check
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.update(dt, this.enemies);
      if (b.dead) {
        this.bullets.splice(i, 1);
        continue;
      }

      // If homing bullet, only collide with its locked target (fast squared-distance check!)
      if (b.targetId) {
        const t = this.enemies.find((e) => e.id === b.targetId && !e.dead);
        if (t) {
          const dx = t.x - b.x;
          const dy = t.y - b.y;
          const rs = t.radius + b.radius;
          if (dx * dx + dy * dy <= rs * rs) {
            this._handleBulletHit(b, t);
            this.bullets.splice(i, 1);
            continue;
          }
        }
      } else {
        for (let j = 0; j < this.enemies.length; j++) {
          const e = this.enemies[j];
          if (e.dead) continue;
          const dx = e.x - b.x;
          const dy = e.y - b.y;
          const rs = e.radius + b.radius;
          if (dx * dx + dy * dy <= rs * rs) {
            this._handleBulletHit(b, e);
            b.dead = true;
            break;
          }
        }
        if (b.dead) this.bullets.splice(i, 1);
      }
    }

    this.vfx.update(dt);
  }

  _setText(key, el, val) {
    if (this._uiCache[key] !== val) {
      this._uiCache[key] = val;
      el.textContent = val;
    }
  }

  _syncUI() {
    const p = this.turrets.player;
    const tier = getTurretTier(p.bet);

    this._setText('jp', this.el.jackpotPool, Math.floor(this.jackpotPool).toLocaleString());
    this._setText('pbet', this.el.playerBet, p.bet.toLocaleString());
    this._setText('tier', this.el.turretTierName, tier.name);
    this._setText('pcoins', this.el.playerCoins, Math.round(p.displayCoins).toLocaleString());

    this._setText('albet', this.el.aiLeftBet, this.turrets.aiLeft.bet.toLocaleString());
    this._setText('alcoins', this.el.aiLeftCoins, Math.round(this.turrets.aiLeft.displayCoins).toLocaleString());
    this._setText('arbet', this.el.aiRightBet, this.turrets.aiRight.bet.toLocaleString());
    this._setText('arcoins', this.el.aiRightCoins, Math.round(this.turrets.aiRight.displayCoins).toLocaleString());

    const bountyReward = p.bet * 45;
    this._setText('btxt', this.el.bountyText, `🎁 猎杀补给箱: ${this.bountyKills} / ${this.bountyTarget} 击杀`);
    this._setText('brew', this.el.bountyReward, `+${bountyReward.toLocaleString()} 金币`);
    const bPct = `${Math.min(100, (this.bountyKills / this.bountyTarget) * 100).toFixed(1)}%`;
    if (this._uiCache.bPct !== bPct) {
      this._uiCache.bPct = bPct;
      this.el.bountyFill.style.width = bPct;
    }

    this._setText(
      'ftitle',
      this.el.feverTitle,
      this.feverActive
        ? `🔥 霓虹狂潮 ×2 激活中 (${Math.ceil(this.feverTimer)}s)`
        : '🔥 霓虹狂潮 FEVER'
    );
    const fInt = Math.floor(this.feverCharge);
    this._setText('fpct', this.el.feverPct, `${fInt}%`);
    if (this._uiCache.fW !== fInt) {
      this._uiCache.fW = fInt;
      this.el.feverFill.style.width = `${fInt}%`;
    }

    if (this.combo > 1) {
      this._setText('combo', this.el.comboNum, `×${this.combo}`);
    }

    for (const sk of ['spread', 'overclock', 'lock', 'auto']) {
      if (this._uiCache['sk_' + sk] !== this.skills[sk]) {
        this._uiCache['sk_' + sk] = this.skills[sk];
        const btn = document.getElementById(`skill-${sk}`);
        if (btn) btn.classList.toggle('active', this.skills[sk]);
      }
    }

    const empInt = Math.floor(this.empCharge);
    if (this._uiCache.emp !== empInt) {
      this._uiCache.emp = empInt;
      this.el.empFill.style.height = `${empInt}%`;
      const empReady = empInt >= 100;
      this.el.empBtn.classList.toggle('ready', empReady);
      this.el.empLabel.textContent = empReady ? '核爆!' : `${empInt}%`;
    }

    this._setText('sk', this.el.statKills, this.stats.kills.toLocaleString());
    this._setText('smw', this.el.statMaxWin, this.stats.maxWin.toLocaleString());
    this._setText('smc', this.el.statMaxCombo, `×${this.stats.maxCombo}`);
  }

  _loop(ts) {
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;

    this._update(dt);
    this.renderer.render({
      arena: this.arena,
      enemies: this.enemies,
      bullets: this.bullets,
      turrets: this.turrets,
      vfx: this.vfx,
      feverActive: this.feverActive,
      lockTarget: this._getLockTarget(),
      skills: this.skills,
      time: this.time,
      aiEnabled: this.aiEnabled,
    });

    // Throttle DOM HUD updates to ~15Hz (saves huge layout/paint overhead during combat!)
    this._uiSyncAccum += dt;
    if (this._uiSyncAccum >= 0.065) {
      this._uiSyncAccum = 0;
      this._syncUI();
    }

    requestAnimationFrame((nextTs) => this._loop(nextTs));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new CyberZombieGame();
});
