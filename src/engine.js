import { pickUpgradeChoices } from './upgrades.js';

export const WORLD_WIDTH = 1200;
export const WORLD_HEIGHT = 720;

export function createInitialPlayer() {
  return {
    x: WORLD_WIDTH / 2,
    y: WORLD_HEIGHT / 2,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    radius: 14,
    hp: 100,
    maxHp: 100,
    speed: 310,
    fireCooldown: 0.19,
    fireTimer: 0,
    bulletSpeed: 760,
    damage: 24,
    multiShot: 1,
    pierce: 0,
    dashCooldown: 1.35,
    dashTimer: 0,
    dashDuration: 0.17,
    dashActive: 0,
    dashDirX: 0,
    dashDirY: -1,
    dashShockwave: 0,
    invulnTimer: 0,
    grazeRadius: 42,
    siphonLevel: 0,
    siphonKills: 0,
    comboDuration: 3.4,
    shatterShards: 0,
    trail: [],
  };
}

export class GameEngine {
  constructor({ sound = null, onEvent = null, rng = Math.random } = {}) {
    this.sound = sound;
    this.onEvent = onEvent;
    this.rng = rng;
    this.reset();
  }

  reset() {
    this.state = 'title'; // 'title' | 'playing' | 'upgrade' | 'paused' | 'gameover'
    this.player = createInitialPlayer();
    this.bullets = [];
    this.enemyBullets = [];
    this.enemies = [];
    this.particles = [];
    this.shockwaves = [];
    this.floatingTexts = [];
    this.upgradeChoices = [];
    this.appliedUpgrades = [];

    this.wave = 0;
    this.score = 0;
    this.kills = 0;
    this.combo = 1;
    this.maxCombo = 1;
    this.comboTimer = 0;
    this.grazes = 0;
    this.time = 0;

    this.shake = 0;
    this.hitstop = 0;
    this.waveBannerTimer = 0;
    this.waveBannerText = '';
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.autoFire = true;

    this.input = {
      up: false,
      down: false,
      left: false,
      right: false,
      mouseX: WORLD_WIDTH / 2,
      mouseY: WORLD_HEIGHT / 2 - 120,
      firing: false,
      dashQueued: false,
    };
  }

  startGame() {
    this.reset();
    this.state = 'playing';
    this.startNextWave();
    this._emit('state', this.state);
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this._emit('state', this.state);
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this._emit('state', this.state);
    }
  }

  selectUpgrade(upgradeId) {
    if (this.state !== 'upgrade') return false;
    const chosen = this.upgradeChoices.find((u) => u.id === upgradeId);
    if (!chosen) return false;
    chosen.apply(this.player);
    this.appliedUpgrades.push(chosen.name);
    this.upgradeChoices = [];
    this.state = 'playing';
    this.sound?.playUpgrade();
    this.startNextWave();
    this._emit('state', this.state);
    return true;
  }

  startNextWave() {
    this.wave += 1;
    this.enemyBullets = [];
    const isBossWave = this.wave % 3 === 0;
    this.waveBannerText = isBossWave
      ? `SECTOR ${this.wave} — DREADNOUGHT ALERT`
      : `SECTOR ${this.wave} — HOSTILES INBOUND`;
    this.waveBannerTimer = 2.4;

    if (isBossWave) {
      this.sound?.playBossWarning();
      this.spawnQueue = [{ type: 'boss', delay: 0.7 }];
      const escortCount = 4 + Math.min(8, this.wave);
      for (let i = 0; i < escortCount; i++) {
        this.spawnQueue.push({ type: i % 2 === 0 ? 'drifter' : 'orbiter', delay: 1.1 });
      }
    } else {
      const total = 6 + this.wave * 3;
      this.spawnQueue = [];
      for (let i = 0; i < total; i++) {
        const roll = this.rng();
        let type = 'drifter';
        if (this.wave >= 2 && roll > 0.72) type = 'lancer';
        else if (this.wave >= 2 && roll > 0.48) type = 'orbiter';
        this.spawnQueue.push({ type, delay: Math.max(0.22, 0.72 - this.wave * 0.04) });
      }
    }
    this.spawnTimer = 0.4;
    this._emit('wave', this.wave);
  }

  _spawnEnemy(type) {
    const edge = Math.floor(this.rng() * 4);
    let x = 0;
    let y = 0;
    const pad = 36;
    if (edge === 0) {
      x = this.rng() * WORLD_WIDTH;
      y = -pad;
    } else if (edge === 1) {
      x = WORLD_WIDTH + pad;
      y = this.rng() * WORLD_HEIGHT;
    } else if (edge === 2) {
      x = this.rng() * WORLD_WIDTH;
      y = WORLD_HEIGHT + pad;
    } else {
      x = -pad;
      y = this.rng() * WORLD_HEIGHT;
    }

    const scale = 1 + (this.wave - 1) * 0.16;

    if (type === 'boss') {
      this.enemies.push({
        type: 'boss',
        x: WORLD_WIDTH / 2,
        y: -70,
        vx: 0,
        vy: 0,
        radius: 42,
        hp: Math.round(520 * scale),
        maxHp: Math.round(520 * scale),
        speed: 82,
        score: 1200,
        fireTimer: 1.2,
        phaseAngle: 0,
        color: '#f43f5e',
      });
      return;
    }

    if (type === 'lancer') {
      this.enemies.push({
        type: 'lancer',
        x,
        y,
        vx: 0,
        vy: 0,
        radius: 15,
        hp: Math.round(46 * scale),
        maxHp: Math.round(46 * scale),
        speed: 145,
        score: 140,
        state: 'seek', // 'seek' | 'charge' | 'dash'
        stateTimer: 1.4 + this.rng() * 0.6,
        aimAngle: 0,
        color: '#fb923c',
      });
      return;
    }

    if (type === 'orbiter') {
      this.enemies.push({
        type: 'orbiter',
        x,
        y,
        vx: 0,
        vy: 0,
        radius: 16,
        hp: Math.round(58 * scale),
        maxHp: Math.round(58 * scale),
        speed: 135,
        score: 160,
        orbitDir: this.rng() > 0.5 ? 1 : -1,
        fireTimer: 1.1 + this.rng() * 0.7,
        color: '#a855f7',
      });
      return;
    }

    // drifter
    this.enemies.push({
      type: 'drifter',
      x,
      y,
      vx: 0,
      vy: 0,
      radius: 13,
      hp: Math.round(32 * scale),
      maxHp: Math.round(32 * scale),
      speed: 155 + this.rng() * 35,
      score: 90,
      wobble: this.rng() * Math.PI * 2,
      color: '#38bdf8',
    });
  }

  update(rawDt) {
    const dt = Math.min(rawDt, 0.05);
    this.time += dt;

    if (this.state !== 'playing') {
      this._updateParticles(dt * 0.6);
      return;
    }

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      return;
    }

    this.shake = Math.max(0, this.shake - dt * 28);
    if (this.waveBannerTimer > 0) this.waveBannerTimer = Math.max(0, this.waveBannerTimer - dt);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
      }
    }

    this._updateSpawning(dt);
    this._updatePlayer(dt);
    this._updateBullets(dt);
    this._updateEnemies(dt);
    this._updateEnemyBullets(dt);
    this._updateParticles(dt);
    this._updateShockwaves(dt);
    this._updateFloatingTexts(dt);

    // Check wave completion
    if (this.spawnQueue.length === 0 && this.enemies.length === 0 && this.state === 'playing') {
      this.sound?.playWaveClear();
      this.score += 250 * this.wave;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 12);
      this.upgradeChoices = pickUpgradeChoices(3, this.rng);
      this.state = 'upgrade';
      this._emit('upgrade', this.upgradeChoices);
      this._emit('state', this.state);
    }
  }

  _updateSpawning(dt) {
    if (this.spawnQueue.length === 0) return;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const next = this.spawnQueue.shift();
      this._spawnEnemy(next.type);
      this.spawnTimer = next.delay;
    }
  }

  _updatePlayer(dt) {
    const p = this.player;
    p.fireTimer = Math.max(0, p.fireTimer - dt);
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);

    const mx = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    const my = (this.input.down ? 1 : 0) - (this.input.up ? 1 : 0);
    const len = Math.hypot(mx, my);
    const nx = len > 0 ? mx / len : 0;
    const ny = len > 0 ? my / len : 0;

    p.angle = Math.atan2(this.input.mouseY - p.y, this.input.mouseX - p.x);

    // Phase Dash trigger
    if (this.input.dashQueued) {
      this.input.dashQueued = false;
      if (p.dashTimer <= 0 && p.dashActive <= 0) {
        p.dashActive = p.dashDuration;
        p.dashTimer = p.dashCooldown;
        p.invulnTimer = Math.max(p.invulnTimer, p.dashDuration + 0.08);
        p.dashDirX = len > 0 ? nx : Math.cos(p.angle);
        p.dashDirY = len > 0 ? ny : Math.sin(p.angle);
        this.sound?.playDash();
        this.shockwaves.push({
          x: p.x,
          y: p.y,
          radius: 10,
          maxRadius: p.dashShockwave > 0 ? 110 + p.dashShockwave * 24 : 56,
          alpha: 0.9,
          color: '#c084fc',
        });
        if (p.dashShockwave > 0) {
          this._damageRadius(p.x, p.y, 110 + p.dashShockwave * 24, 28 * p.dashShockwave);
        }
      }
    }

    if (p.dashActive > 0) {
      p.dashActive = Math.max(0, p.dashActive - dt);
      const dashSpeed = p.speed * 3.25;
      p.vx = p.dashDirX * dashSpeed;
      p.vy = p.dashDirY * dashSpeed;
      p.trail.push({ x: p.x, y: p.y, angle: p.angle, alpha: 0.75 });
      if (p.trail.length > 12) p.trail.shift();
    } else {
      const accel = 14;
      p.vx += (nx * p.speed - p.vx) * Math.min(1, accel * dt);
      p.vy += (ny * p.speed - p.vy) * Math.min(1, accel * dt);
    }

    p.x = Math.max(p.radius + 8, Math.min(WORLD_WIDTH - p.radius - 8, p.x + p.vx * dt));
    p.y = Math.max(p.radius + 8, Math.min(WORLD_HEIGHT - p.radius - 8, p.y + p.vy * dt));

    for (let i = p.trail.length - 1; i >= 0; i--) {
      p.trail[i].alpha -= dt * 3.4;
      if (p.trail[i].alpha <= 0) p.trail.splice(i, 1);
    }

    // Firing
    if ((this.input.firing || this.autoFire) && p.fireTimer <= 0) {
      p.fireTimer = p.fireCooldown;
      const count = p.multiShot;
      const spreadStep = count > 1 ? 0.11 : 0;
      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * spreadStep;
        const a = p.angle + offset;
        this.bullets.push({
          x: p.x + Math.cos(a) * 18,
          y: p.y + Math.sin(a) * 18,
          vx: Math.cos(a) * p.bulletSpeed,
          vy: Math.sin(a) * p.bulletSpeed,
          radius: 4.5,
          damage: p.damage,
          pierceLeft: p.pierce,
          hitIds: new Set(),
          color: '#38bdf8',
          life: 1.5,
        });
      }
      this.sound?.playShoot();
    }
  }

  _updateBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      if (
        b.life <= 0 ||
        b.x < -40 ||
        b.x > WORLD_WIDTH + 40 ||
        b.y < -40 ||
        b.y > WORLD_HEIGHT + 40
      ) {
        this.bullets.splice(i, 1);
        continue;
      }

      let removed = false;
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        if (b.hitIds.has(e)) continue;
        const dist = Math.hypot(b.x - e.x, b.y - e.y);
        if (dist <= b.radius + e.radius) {
          b.hitIds.add(e);
          this._damageEnemy(e, j, b.damage, b.vx * 0.05, b.vy * 0.05);
          if (b.pierceLeft > 0) {
            b.pierceLeft -= 1;
          } else {
            this.bullets.splice(i, 1);
            removed = true;
            break;
          }
        }
      }
      if (removed) continue;
    }
  }

  _damageRadius(x, y, radius, damage) {
    for (let j = this.enemies.length - 1; j >= 0; j--) {
      const e = this.enemies[j];
      if (Math.hypot(e.x - x, e.y - y) <= radius + e.radius) {
        this._damageEnemy(e, j, damage, 0, 0);
      }
    }
  }

  _damageEnemy(e, index, amount, knockX = 0, knockY = 0) {
    e.hp -= amount;
    e.hitFlash = 0.09;
    e.x += knockX;
    e.y += knockY;
    this._spawnParticles(e.x, e.y, e.color, 5, 160);

    if (e.hp <= 0) {
      this.enemies.splice(index, 1);
      this.kills += 1;
      this.combo = Math.min(25, this.combo + 1);
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.comboTimer = this.player.comboDuration;
      const gained = Math.round(e.score * (1 + (this.combo - 1) * 0.15));
      this.score += gained;

      this.sound?.playKill(this.combo);
      this.shake = Math.min(16, this.shake + (e.type === 'boss' ? 14 : 4.5));
      if (e.type === 'boss') {
        this.hitstop = 0.06;
        this.shockwaves.push({ x: e.x, y: e.y, radius: 16, maxRadius: 220, alpha: 1, color: '#f43f5e' });
      }
      this._spawnParticles(e.x, e.y, e.color, e.type === 'boss' ? 42 : 16, e.type === 'boss' ? 360 : 240);
      this.floatingTexts.push({
        x: e.x,
        y: e.y - 8,
        text: `+${gained}`,
        color: this.combo >= 6 ? '#facc15' : '#e2e8f0',
        alpha: 1,
        vy: -42,
      });

      // Vampiric siphon
      if (this.player.siphonLevel > 0) {
        this.player.siphonKills += 1;
        if (this.player.siphonKills >= 8) {
          this.player.siphonKills = 0;
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 4 * this.player.siphonLevel);
        }
      }

      // Cryo-Nova shatter shards
      if (this.player.shatterShards > 0) {
        const shards = Math.min(8, this.player.shatterShards);
        for (let k = 0; k < shards; k++) {
          const a = (Math.PI * 2 * k) / shards + this.rng() * 0.2;
          this.bullets.push({
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * 520,
            vy: Math.sin(a) * 520,
            radius: 3.5,
            damage: Math.round(this.player.damage * 0.65),
            pierceLeft: 0,
            hitIds: new Set(),
            color: '#818cf8',
            life: 0.75,
          });
        }
      }
    } else {
      this.sound?.playHit();
    }
  }

  _updateEnemies(dt) {
    const p = this.player;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const nx = dx / dist;
      const ny = dy / dist;

      if (e.type === 'drifter') {
        e.wobble += dt * 4;
        const perpX = -ny * Math.sin(e.wobble) * 0.35;
        const perpY = nx * Math.sin(e.wobble) * 0.35;
        e.vx = (nx + perpX) * e.speed;
        e.vy = (ny + perpY) * e.speed;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
      } else if (e.type === 'orbiter') {
        const desiredDist = 230;
        const radial = dist > desiredDist ? 0.85 : dist < desiredDist - 40 ? -0.6 : 0;
        const tx = -ny * e.orbitDir;
        const ty = nx * e.orbitDir;
        e.vx = (nx * radial + tx * 0.9) * e.speed;
        e.vy = (ny * radial + ty * 0.9) * e.speed;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.fireTimer -= dt;
        if (e.fireTimer <= 0) {
          e.fireTimer = Math.max(1.25, 2.2 - this.wave * 0.08);
          const baseAngle = Math.atan2(dy, dx);
          for (const spread of [-0.22, 0, 0.22]) {
            this.enemyBullets.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(baseAngle + spread) * 265,
              vy: Math.sin(baseAngle + spread) * 265,
              radius: 5.5,
              color: '#c084fc',
              grazed: false,
              life: 4.5,
            });
          }
        }
      } else if (e.type === 'lancer') {
        e.stateTimer -= dt;
        if (e.state === 'seek') {
          e.vx = nx * e.speed;
          e.vy = ny * e.speed;
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          if (e.stateTimer <= 0 && dist < 440) {
            e.state = 'charge';
            e.stateTimer = 0.55;
            e.aimAngle = Math.atan2(dy, dx);
          }
        } else if (e.state === 'charge') {
          // Hold position while telegraphing laser sightline
          if (e.stateTimer <= 0) {
            e.state = 'dash';
            e.stateTimer = 0.42;
            e.vx = Math.cos(e.aimAngle) * 560;
            e.vy = Math.sin(e.aimAngle) * 560;
          }
        } else if (e.state === 'dash') {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          if (e.stateTimer <= 0) {
            e.state = 'seek';
            e.stateTimer = 1.6;
          }
        }
      } else if (e.type === 'boss') {
        e.phaseAngle += dt * 1.4;
        const targetY = Math.min(WORLD_HEIGHT * 0.34, Math.max(120, p.y - 140));
        const targetX = WORLD_WIDTH / 2 + Math.sin(this.time * 0.7) * 260;
        e.x += (targetX - e.x) * Math.min(1, dt * 1.6);
        e.y += (targetY - e.y) * Math.min(1, dt * 1.6);
        e.fireTimer -= dt;
        if (e.fireTimer <= 0) {
          e.fireTimer = 1.05;
          const spokes = 10;
          for (let s = 0; s < spokes; s++) {
            const a = e.phaseAngle + (Math.PI * 2 * s) / spokes;
            this.enemyBullets.push({
              x: e.x + Math.cos(a) * 32,
              y: e.y + Math.sin(a) * 32,
              vx: Math.cos(a) * 235,
              vy: Math.sin(a) * 235,
              radius: 6,
              color: '#fb7185',
              grazed: false,
              life: 5.5,
            });
          }
        }
      }

      // Contact collision with player
      if (Math.hypot(e.x - p.x, e.y - p.y) < e.radius + p.radius - 2) {
        this._hurtPlayer(e.type === 'boss' ? 24 : 15);
      }
    }
  }

  _updateEnemyBullets(dt) {
    const p = this.player;
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      if (
        b.life <= 0 ||
        b.x < -30 ||
        b.x > WORLD_WIDTH + 30 ||
        b.y < -30 ||
        b.y > WORLD_HEIGHT + 30
      ) {
        this.enemyBullets.splice(i, 1);
        continue;
      }

      const dist = Math.hypot(b.x - p.x, b.y - p.y);

      // Phase Dash slices through enemy bullets for bonus score!
      if (p.dashActive > 0 && dist < p.grazeRadius) {
        this.enemyBullets.splice(i, 1);
        this.grazes += 1;
        this.score += 50 * this.combo;
        this.sound?.playGraze();
        this._spawnParticles(b.x, b.y, '#c084fc', 6, 150);
        this.floatingTexts.push({
          x: b.x,
          y: b.y - 6,
          text: 'PHASE SLICE!',
          color: '#d8b4fe',
          alpha: 1,
          vy: -36,
        });
        continue;
      }

      // Near-miss Graze bonus
      if (!b.grazed && dist < p.grazeRadius && dist > p.radius + b.radius) {
        b.grazed = true;
        this.grazes += 1;
        this.comboTimer = Math.max(this.comboTimer, this.player.comboDuration);
        this.score += 25 * this.combo;
        this.sound?.playGraze();
        this.floatingTexts.push({
          x: p.x,
          y: p.y - 24,
          text: 'GRAZE +',
          color: '#67e8f9',
          alpha: 0.95,
          vy: -32,
        });
      }

      if (dist <= p.radius + b.radius - 2) {
        this.enemyBullets.splice(i, 1);
        this._hurtPlayer(14);
      }
    }
  }

  _hurtPlayer(damage) {
    const p = this.player;
    if (p.invulnTimer > 0 || this.state !== 'playing') return;
    p.hp = Math.max(0, p.hp - damage);
    p.invulnTimer = 0.85;
    this.combo = 1;
    this.shake = 12;
    this.hitstop = 0.04;
    this.sound?.playPlayerDamage();
    this._spawnParticles(p.x, p.y, '#fb7185', 20, 260);
    this.shockwaves.push({ x: p.x, y: p.y, radius: 12, maxRadius: 95, alpha: 0.9, color: '#fb7185' });

    if (p.hp <= 0) {
      this.state = 'gameover';
      this._emit('gameover', {
        score: this.score,
        wave: this.wave,
        kills: this.kills,
        maxCombo: this.maxCombo,
        grazes: this.grazes,
      });
      this._emit('state', this.state);
    }
  }

  _spawnParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
      const a = this.rng() * Math.PI * 2;
      const s = speed * (0.25 + this.rng() * 0.75);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        size: 2 + this.rng() * 3.2,
        alpha: 1,
        decay: 1.6 + this.rng() * 1.4,
        color,
      });
    }
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.95;
      pt.vy *= 0.95;
      pt.alpha -= pt.decay * dt;
      if (pt.alpha <= 0) this.particles.splice(i, 1);
    }
  }

  _updateShockwaves(dt) {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += (sw.maxRadius - sw.radius) * Math.min(1, dt * 10);
      sw.alpha -= dt * 2.4;
      if (sw.alpha <= 0) this.shockwaves.splice(i, 1);
    }
  }

  _updateFloatingTexts(dt) {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy * dt;
      ft.alpha -= dt * 1.3;
      if (ft.alpha <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  _emit(type, payload) {
    if (this.onEvent) this.onEvent(type, payload);
  }
}
