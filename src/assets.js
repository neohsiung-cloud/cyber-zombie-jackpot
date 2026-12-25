// Asset Preloader + Offscreen Pre-Baked Glow & Shadow Stamps (Zero Runtime shadowBlur!)

const MANIFEST = {
  bg_highway:    'assets/bg_highway.jpg',
  enemy_walker:  'assets/enemy_walker.png',
  enemy_crawler: 'assets/enemy_crawler.png',
  enemy_ripper:  'assets/enemy_ripper.png',
  enemy_riot:    'assets/enemy_riot.png',
  enemy_bomber:  'assets/enemy_bomber.png',
  enemy_tesla:   'assets/enemy_tesla.png',
  enemy_hoarder: 'assets/enemy_hoarder.png',
  boss_tyrant:   'assets/boss_tyrant.png',
  boss_dragon:   'assets/boss_dragon.png',
  turret_mk1:    'assets/turret_mk1.png',
  turret_omega:  'assets/turret_omega.png',
  coin_gold:     'assets/coin_gold.png',
};

class AssetStore {
  constructor() {
    this.images = {};
    this.flashMasks = {};
    this.stamps = {};
    this.ready = false;
    this._buildProceduralStamps();
  }

  // Pre-bake soft radial stamps once so runtime draws are pure fast drawImage() blits!
  _buildProceduralStamps() {
    this.stamps.shadow = this._makeRadialStamp(96, [
      [0, 'rgba(0,0,0,0.72)'],
      [0.62, 'rgba(0,0,0,0.36)'],
      [1, 'rgba(0,0,0,0)'],
    ]);
    this.stamps.scorch = this._makeRadialStamp(96, [
      [0, 'rgba(26,10,6,0.72)'],
      [0.65, 'rgba(14,8,6,0.38)'],
      [1, 'rgba(0,0,0,0)'],
    ]);
    this.stamps.glowGold = this._makeRadialStamp(64, [
      [0, 'rgba(255,248,200,0.95)'],
      [0.35, 'rgba(255,204,54,0.55)'],
      [1, 'rgba(255,140,0,0)'],
    ]);
    this.stamps.glowCyan = this._makeRadialStamp(64, [
      [0, 'rgba(230,255,255,0.95)'],
      [0.38, 'rgba(0,229,255,0.52)'],
      [1, 'rgba(0,180,255,0)'],
    ]);
    this.stamps.glowOrange = this._makeRadialStamp(64, [
      [0, 'rgba(255,250,210,0.95)'],
      [0.35, 'rgba(255,120,24,0.58)'],
      [1, 'rgba(255,60,0,0)'],
    ]);
    this.stamps.glowMagenta = this._makeRadialStamp(64, [
      [0, 'rgba(255,230,245,0.95)'],
      [0.35, 'rgba(255,46,110,0.55)'],
      [1, 'rgba(255,20,80,0)'],
    ]);
    this.stamps.muzzle = this._makeRadialStamp(128, [
      [0, 'rgba(255,255,240,1)'],
      [0.28, 'rgba(255,212,64,0.72)'],
      [0.68, 'rgba(255,96,20,0.28)'],
      [1, 'rgba(255,60,0,0)'],
    ]);
    // Pre-baked glowing gold coin stamp (coin + warm halo merged once!)
    this.stamps.coinGlow = null;
  }

  _makeRadialStamp(size, stops) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    const r = size / 2;
    const grad = g.createRadialGradient(r, r, 1, r, r, r);
    for (const [pos, col] of stops) grad.addColorStop(pos, col);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  loadAll() {
    const entries = Object.entries(MANIFEST);
    let remaining = entries.length;
    return new Promise((resolve) => {
      for (const [key, url] of entries) {
        const img = new Image();
        img.onload = () => {
          this.images[key] = img;
          if (key.startsWith('enemy_') || key.startsWith('boss_')) {
            this.flashMasks[key] = this._buildFlashMask(img);
          }
          if (key === 'coin_gold') {
            this.stamps.coinGlow = this._buildPreGlowedCoin(img);
          }
          remaining--;
          if (remaining <= 0) {
            this.ready = true;
            resolve(this);
          }
        };
        img.onerror = () => {
          remaining--;
          if (remaining <= 0) {
            this.ready = true;
            resolve(this);
          }
        };
        img.src = `${url}?v=3`;
      }
    });
  }

  _buildPreGlowedCoin(img) {
    const size = 96;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    g.drawImage(this.stamps.glowGold, 0, 0, size, size);
    const pad = 14;
    g.drawImage(img, pad, pad, size - pad * 2, size - pad * 2);
    return c;
  }

  _buildFlashMask(img) {
    // Downscale flash mask to 128px max for ultra-fast blit
    const sz = Math.min(128, img.naturalWidth || 128);
    const c = document.createElement('canvas');
    c.width = sz;
    c.height = sz;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, sz, sz);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = '#fff0c8';
    g.fillRect(0, 0, sz, sz);
    return c;
  }

  get(key) {
    return this.images[key] || null;
  }

  getFlash(key) {
    return this.flashMasks[key] || null;
  }

  stamp(key) {
    return this.stamps[key] || null;
  }
}

export const assets = new AssetStore();
