import { ENEMY_DB, ENCOUNTER_TEMPLATES } from '../data/enemies.js';
import { GRID_SIZE, TILE, generateTacticalBoard } from './mapGen.js';

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function inBounds(x, y) {
  return x >= 0 && x < GRID_SIZE && y >= 0 && y < GRID_SIZE;
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

export class CombatEngine {
  constructor({
    deck,
    relics = [],
    playerHp = 32,
    playerMaxHp = 32,
    encounterType = 'skirmish',
    depth = 0,
    rng = Math.random,
    board = null,
    customEnemies = null,
    onFx = null,
  }) {
    this.rng = rng;
    this.relics = new Set(relics);
    this.onFx = onFx;
    this.encounterType = encounterType;
    this.depth = depth;

    this.grid = board || generateTacticalBoard(rng, depth + 1);
    this.turn = 1;
    this.phase = 'player'; // 'player' | 'enemy' | 'victory' | 'defeat'
    this.maxEnergy = 3;
    this.energy = 3;
    this.pushedThisTurn = false;
    this.undoSnapshot = null;
    this.undoUsedThisTurn = false;
    this.combatLog = [];

    this.player = {
      id: 'player',
      name: 'Vanguard-07',
      x: 1,
      y: 6,
      hp: playerHp,
      maxHp: playerMaxHp,
      shield: this.relics.has('reactive_core') ? 4 : 0,
      team: 'player',
      flying: false,
    };

    this.allies = []; // Deployed sentry turrets
    this.enemies = [];

    // Spawn enemies
    const spawnList = customEnemies || this._pickEncounter(encounterType, depth);
    this._spawnEnemies(spawnList);

    // Deck state
    this.drawPile = this._shuffle(deck.map((c) => ({ ...c, effects: { ...c.effects } })));
    this.hand = [];
    this.discardPile = [];
    this.exhaustPile = [];

    if (this.relics.has('capacitor_bank')) {
      this.energy += 1;
      this.log('Capacitor Bank activated: +1 Energy on Turn 1.');
    }

    this.drawCards(5);
    this.planAllEnemyIntents();
  }

  _pickEncounter(type, depth) {
    if (type === 'boss') return ENCOUNTER_TEMPLATES.boss[0];
    if (type === 'elite') {
      const list = ENCOUNTER_TEMPLATES.elite;
      return list[Math.floor(this.rng() * list.length)];
    }
    const pool = depth <= 1 ? ENCOUNTER_TEMPLATES.skirmish_early : ENCOUNTER_TEMPLATES.skirmish_mid;
    return pool[Math.floor(this.rng() * pool.length)];
  }

  _spawnEnemies(enemyIds) {
    let idx = 1;
    const candidates = [];
    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        if (x + y <= 7 && (x >= 3 || y <= 3)) {
          const t = this.grid[y][x].type;
          if (t === TILE.NORMAL || t === TILE.ELEVATED || t === TILE.WATER) {
            candidates.push({ x, y });
          }
        }
      }
    }
    this._shuffleInPlace(candidates);

    for (const eid of enemyIds) {
      const def = ENEMY_DB[eid];
      if (!def) continue;
      let spot = candidates.pop();
      if (!spot) {
        // Fallback scan
        for (let y = 0; y < GRID_SIZE && !spot; y++) {
          for (let x = GRID_SIZE - 1; x >= 0 && !spot; x--) {
            if (!this.getUnitAt(x, y) && this.grid[y][x].type !== TILE.PYLON && this.grid[y][x].type !== TILE.CHASM) {
              spot = { x, y };
            }
          }
        }
      }
      if (!spot) continue;
      const scaleHp = this.encounterType === 'elite' ? Math.round(def.hp * 1.25) : def.hp;
      this.enemies.push({
        uid: `e_${idx++}`,
        id: def.id,
        name: def.name,
        x: spot.x,
        y: spot.y,
        hp: scaleHp,
        maxHp: scaleHp,
        shield: 0,
        moveRange: def.moveRange,
        attackDamage: def.attackDamage,
        attackType: def.attackType,
        range: def.range || 1,
        flying: Boolean(def.flying),
        isBoss: Boolean(def.isBoss),
        bossEnraged: false,
        stunned: false,
        color: def.color,
        accent: def.accent,
        team: 'enemy',
        intent: null,
      });
    }
  }

  _shuffle(arr) {
    const copy = [...arr];
    this._shuffleInPlace(copy);
    return copy;
  }

  _shuffleInPlace(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }

  log(msg) {
    this.combatLog.unshift(msg);
    if (this.combatLog.length > 24) this.combatLog.pop();
  }

  emitFx(type, payload) {
    if (this.onFx) this.onFx(type, payload);
  }

  getAllUnits() {
    return [this.player, ...this.allies, ...this.enemies].filter((u) => u.hp > 0);
  }

  getUnitAt(x, y) {
    return this.getAllUnits().find((u) => u.x === x && u.y === y) || null;
  }

  isTileWalkable(x, y, flying = false) {
    if (!inBounds(x, y)) return false;
    if (this.getUnitAt(x, y)) return false;
    const tile = this.grid[y][x].type;
    if (tile === TILE.PYLON) return false;
    if (tile === TILE.CHASM && !flying) return false;
    return true;
  }

  drawCards(count) {
    for (let i = 0; i < count; i++) {
      if (this.hand.length >= 8) break;
      if (this.drawPile.length === 0) {
        if (this.discardPile.length === 0) break;
        this.drawPile = this._shuffle(this.discardPile);
        this.discardPile = [];
      }
      const card = this.drawPile.pop();
      if (card) this.hand.push(card);
    }
  }

  getValidTargets(card) {
    if (!card || this.phase !== 'player' || this.energy < card.cost) return [];
    const px = this.player.x;
    const py = this.player.y;
    const targets = [];

    if (card.targetType === 'self') {
      targets.push({ x: px, y: py });
      return targets;
    }

    if (card.targetType === 'move') {
      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          const dist = manhattan(px, py, x, y);
          if (dist >= 1 && dist <= card.range && this.isTileWalkable(x, y, false)) {
            targets.push({ x, y });
          }
        }
      }
      return targets;
    }

    if (card.targetType === 'line') {
      for (const [dx, dy] of DIRS) {
        for (let step = 1; step <= card.range; step++) {
          const tx = px + dx * step;
          const ty = py + dy * step;
          if (!inBounds(tx, ty)) break;
          targets.push({ x: tx, y: ty, dx, dy });
          // Non-piercing lines stop at first blocker (unit or pylon)
          if (!card.effects.pierceLine && (this.getUnitAt(tx, ty) || this.grid[ty][tx].type === TILE.PYLON)) {
            break;
          }
        }
      }
      return targets;
    }

    if (card.targetType === 'tile') {
      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          const dist = manhattan(px, py, x, y);
          if (dist >= 1 && dist <= card.range) {
            targets.push({ x, y });
          }
        }
      }
      return targets;
    }

    return targets;
  }

  _getHighGroundBonus() {
    if (this.grid[this.player.y][this.player.x].type !== TILE.ELEVATED) return 0;
    return this.relics.has('high_ground_optics') ? 2 : 1;
  }

  getConnectedWaterTiles(startX, startY) {
    if (!inBounds(startX, startY) || this.grid[startY][startX].type !== TILE.WATER) return [];
    const visited = new Set([`${startX},${startY}`]);
    const queue = [{ x: startX, y: startY }];
    const result = [];
    while (queue.length > 0) {
      const cur = queue.shift();
      result.push(cur);
      for (const [dx, dy] of DIRS) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        const key = `${nx},${ny}`;
        if (inBounds(nx, ny) && !visited.has(key) && this.grid[ny][nx].type === TILE.WATER) {
          visited.add(key);
          queue.push({ x: nx, y: ny });
        }
      }
    }
    return result;
  }

  previewCardPlay(card, tx, ty) {
    const valid = this.getValidTargets(card);
    if (!valid.some((t) => t.x === tx && t.y === ty)) return null;

    const preview = {
      affectedTiles: [{ x: tx, y: ty }],
      pushArrows: [],
      labels: [],
      arcTiles: [],
    };

    const fx = card.effects;
    const baseBonus = this._getHighGroundBonus() + (fx.element === 'arc' && this.relics.has('voltaic_coil') ? 2 : 0);

    if (card.targetType === 'line') {
      const dx = Math.sign(tx - this.player.x);
      const dy = Math.sign(ty - this.player.y);
      const lineTargets = [];
      if (fx.pierceLine) {
        for (let step = 1; step <= card.range; step++) {
          const lx = this.player.x + dx * step;
          const ly = this.player.y + dy * step;
          if (!inBounds(lx, ly)) break;
          preview.affectedTiles.push({ x: lx, y: ly });
          const u = this.getUnitAt(lx, ly);
          if (u && u.team === 'enemy') lineTargets.push(u);
        }
      } else {
        const u = this.getUnitAt(tx, ty);
        if (u) lineTargets.push(u);
      }

      if (fx.element === 'arc' && this.grid[ty][tx].type === TILE.WATER) {
        preview.arcTiles = this.getConnectedWaterTiles(tx, ty);
      }

      for (const u of lineTargets) {
        const dmg = (fx.damage || 0) + baseBonus;
        if (dmg > 0) preview.labels.push({ x: u.x, y: u.y, text: `-${dmg}`, color: '#fb7185' });
        if (fx.push) this._previewKnockback(u, dx, dy, fx.push, preview);
        if (fx.pull) this._previewKnockback(u, -dx, -dy, fx.pull, preview);
      }
    } else if (card.targetType === 'tile') {
      const u = this.getUnitAt(tx, ty);
      if (u && fx.damage) {
        preview.labels.push({ x: u.x, y: u.y, text: `-${fx.damage + baseBonus}${fx.stun ? ' STUN' : ''}`, color: '#fb7185' });
      }
      if (fx.splashPush) {
        for (const [dx, dy] of DIRS) {
          const nx = tx + dx;
          const ny = ty + dy;
          if (!inBounds(nx, ny)) continue;
          preview.affectedTiles.push({ x: nx, y: ny });
          const adj = this.getUnitAt(nx, ny);
          if (adj) this._previewKnockback(adj, dx, dy, fx.splashPush, preview);
        }
      }
    } else if (card.targetType === 'move' && fx.landAoeDamage) {
      for (const [dx, dy] of DIRS) {
        const nx = tx + dx;
        const ny = ty + dy;
        if (!inBounds(nx, ny)) continue;
        preview.affectedTiles.push({ x: nx, y: ny });
        const adj = this.getUnitAt(nx, ny);
        if (adj && adj.team === 'enemy') {
          preview.labels.push({ x: adj.x, y: adj.y, text: `-${fx.landAoeDamage}`, color: '#f97316' });
          if (fx.landAoePush) this._previewKnockback(adj, dx, dy, fx.landAoePush, preview);
        }
      }
    } else if (card.targetType === 'self' && (fx.aoeSelf || fx.aoeRadius)) {
      const r = fx.aoeRadius || 1;
      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          const d = manhattan(this.player.x, this.player.y, x, y);
          if (d >= 1 && d <= r) {
            preview.affectedTiles.push({ x, y });
            const u = this.getUnitAt(x, y);
            if (u && u.team === 'enemy') {
              if (fx.damage) preview.labels.push({ x: u.x, y: u.y, text: `-${fx.damage + baseBonus}`, color: '#fb7185' });
              if (fx.push) this._previewKnockback(u, Math.sign(u.x - this.player.x), Math.sign(u.y - this.player.y), fx.push, preview);
            }
          }
        }
      }
    }

    return preview;
  }

  _previewKnockback(unit, dx, dy, steps, preview) {
    let cx = unit.x;
    let cy = unit.y;
    for (let s = 0; s < steps; s++) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!inBounds(nx, ny) || this.grid[ny][nx].type === TILE.PYLON || this.getUnitAt(nx, ny)) {
        const collDmg = 2 + (this.relics.has('hydraulic_pistons') ? 2 : 0);
        preview.labels.push({ x: cx, y: cy, text: `CRASH -${collDmg}`, color: '#facc15' });
        break;
      }
      cx = nx;
      cy = ny;
      if (this.grid[cy][cx].type === TILE.CHASM && !unit.flying) {
        preview.labels.push({ x: cx, y: cy, text: 'CHASM KILL!', color: '#f43f5e' });
        break;
      }
    }
    if (cx !== unit.x || cy !== unit.y) {
      preview.pushArrows.push({ fromX: unit.x, fromY: unit.y, toX: cx, toY: cy });
    }
  }

  _saveUndoSnapshot() {
    this.undoSnapshot = JSON.stringify({
      grid: this.grid,
      player: this.player,
      allies: this.allies,
      enemies: this.enemies,
      drawPile: this.drawPile,
      hand: this.hand,
      discardPile: this.discardPile,
      exhaustPile: this.exhaustPile,
      energy: this.energy,
      pushedThisTurn: this.pushedThisTurn,
    });
  }

  canUndo() {
    return this.phase === 'player' && Boolean(this.undoSnapshot) && !this.undoUsedThisTurn;
  }

  undoLastPlay() {
    if (!this.canUndo()) return false;
    const snap = JSON.parse(this.undoSnapshot);
    this.grid = snap.grid;
    this.player = snap.player;
    this.allies = snap.allies;
    this.enemies = snap.enemies;
    this.drawPile = snap.drawPile;
    this.hand = snap.hand;
    this.discardPile = snap.discardPile;
    this.exhaustPile = snap.exhaustPile;
    this.energy = snap.energy;
    this.pushedThisTurn = snap.pushedThisTurn;
    this.undoSnapshot = null;
    this.undoUsedThisTurn = true;
    this.log('Tactical Rewind activated: reverted last card.');
    this.emitFx('undo', {});
    return true;
  }

  playCard(cardUid, tx, ty) {
    if (this.phase !== 'player') return false;
    const handIdx = this.hand.findIndex((c) => c.uid === cardUid);
    if (handIdx === -1) return false;
    const card = this.hand[handIdx];
    if (this.energy < card.cost) return false;

    const valid = this.getValidTargets(card);
    if (!valid.some((t) => t.x === tx && t.y === ty)) return false;

    if (!this.undoUsedThisTurn) {
      this._saveUndoSnapshot();
    }

    this.energy -= card.cost;
    this.hand.splice(handIdx, 1);

    const fx = card.effects;
    const highGround = this._getHighGroundBonus();
    const arcBonus = fx.element === 'arc' && this.relics.has('voltaic_coil') ? 2 : 0;
    const totalBonus = highGround + arcBonus;

    // 1. Movement / Teleport / Turret Summon
    if (fx.move) {
      const fromX = this.player.x;
      const fromY = this.player.y;
      this.player.x = tx;
      this.player.y = ty;
      this.emitFx('move', { fromX, fromY, toX: tx, toY: ty });
      if (fx.shieldOnLand) this.player.shield += fx.shieldOnLand;
      if (fx.drawOnElevated && this.grid[ty][tx].type === TILE.ELEVATED) {
        this.drawCards(fx.drawOnElevated);
      }
      if (this.grid[ty][tx].type === TILE.MAGMA && !this.relics.has('reactive_core')) {
        this._damageUnit(this.player, 3, 'MAGMA');
      }
      if (fx.landAoeDamage) {
        this.emitFx('slam', { x: tx, y: ty });
        for (const [dx, dy] of DIRS) {
          const nx = tx + dx;
          const ny = ty + dy;
          const u = this.getUnitAt(nx, ny);
          if (u && u.team === 'enemy') {
            this._damageUnit(u, fx.landAoeDamage + highGround, 'SLAM');
            if (u.hp > 0 && fx.landAoePush) {
              this._applyKnockback(u, dx, dy, fx.landAoePush);
            }
          }
        }
      }
    }

    if (fx.summonTurret) {
      this.allies.push({
        uid: `t_${Date.now()}_${Math.floor(this.rng() * 999)}`,
        name: 'Sentry Turret',
        x: tx,
        y: ty,
        hp: fx.summonTurret.hp,
        maxHp: fx.summonTurret.hp,
        dmg: fx.summonTurret.dmg,
        shield: 0,
        team: 'player',
        isTurret: true,
        flying: false,
      });
      this.log(`Deployed Sentry Turret at (${tx},${ty}).`);
      this.emitFx('summon', { x: tx, y: ty });
    }

    // 2. Self utilities (shield, heal, energy, draw, selfDamage)
    if (fx.shield) {
      this.player.shield += fx.shield;
      this.emitFx('shield', { x: this.player.x, y: this.player.y, amount: fx.shield });
    }
    if (fx.heal) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + fx.heal);
      this.emitFx('heal', { x: this.player.x, y: this.player.y, amount: fx.heal });
    }
    if (fx.energy) this.energy += fx.energy;
    if (fx.draw) this.drawCards(fx.draw);
    if (fx.selfDamage) this._damageUnit(this.player, fx.selfDamage, 'HEAT', true);

    // 3. Line attacks
    if (card.targetType === 'line') {
      const dx = Math.sign(tx - this.player.x);
      const dy = Math.sign(ty - this.player.y);
      this.emitFx('beam', {
        fromX: this.player.x,
        fromY: this.player.y,
        toX: tx,
        toY: ty,
        color: card.color,
      });

      const hitUnits = [];
      if (fx.pierceLine) {
        for (let step = 1; step <= card.range; step++) {
          const lx = this.player.x + dx * step;
          const ly = this.player.y + dy * step;
          if (!inBounds(lx, ly)) break;
          const u = this.getUnitAt(lx, ly);
          if (u && u.team === 'enemy') hitUnits.push(u);
        }
      } else {
        const u = this.getUnitAt(tx, ty);
        if (u) hitUnits.push(u);
      }

      for (const u of hitUnits) {
        if (fx.damage) this._damageUnit(u, fx.damage + totalBonus, fx.element || 'HIT');
        if (u.hp > 0 && fx.push) this._applyKnockback(u, dx, dy, fx.push);
        if (u.hp > 0 && fx.pull) this._applyKnockback(u, -dx, -dy, fx.pull);
      }

      // Arc Water Chain!
      if (fx.element === 'arc' && this.grid[ty][tx].type === TILE.WATER) {
        const waterTiles = this.getConnectedWaterTiles(tx, ty);
        this.emitFx('arcChain', { tiles: waterTiles });
        for (const wt of waterTiles) {
          if (wt.x === tx && wt.y === ty) continue;
          const u = this.getUnitAt(wt.x, wt.y);
          if (u && u.team === 'enemy') {
            this._damageUnit(u, (fx.damage || 3) + totalBonus, 'ARC CHAIN');
          }
        }
      }
    }

    // 4. Lobbed tile attack (Mortar / Cryo Stasis)
    if (card.targetType === 'tile') {
      this.emitFx('lob', { fromX: this.player.x, fromY: this.player.y, toX: tx, toY: ty, color: card.color });
      const u = this.getUnitAt(tx, ty);
      if (u && fx.damage) this._damageUnit(u, fx.damage + totalBonus, fx.stun ? 'CRYO' : 'MORTAR');
      if (u && u.hp > 0 && fx.stun) {
        u.stunned = true;
        u.intent = null;
        this.log(`${u.name} STUNNED — attack canceled!`);
      }
      if (fx.ignite && this.grid[ty][tx].type !== TILE.CHASM && this.grid[ty][tx].type !== TILE.PYLON) {
        this.grid[ty][tx].type = TILE.MAGMA;
      }
      if (fx.splashPush) {
        for (const [dx, dy] of DIRS) {
          const adj = this.getUnitAt(tx + dx, ty + dy);
          if (adj && adj.team === 'enemy') {
            this._applyKnockback(adj, dx, dy, fx.splashPush);
          }
        }
      }
    }

    // 5. Self AoE (Repulsor Wave / EMP Burst)
    if (card.targetType === 'self' && (fx.aoeSelf || fx.aoeRadius)) {
      const r = fx.aoeRadius || 1;
      this.emitFx('pulse', { x: this.player.x, y: this.player.y, radius: r, color: card.color });
      const affected = this.enemies.filter((e) => e.hp > 0 && manhattan(this.player.x, this.player.y, e.x, e.y) <= r);
      for (const e of affected) {
        if (fx.damage) this._damageUnit(e, fx.damage + totalBonus, fx.element === 'arc' ? 'EMP' : 'PULSE');
        if (e.hp > 0 && fx.stun) {
          e.stunned = true;
          e.intent = null;
        }
        if (e.hp > 0 && fx.push) {
          const dx = Math.sign(e.x - this.player.x);
          const dy = Math.sign(e.y - this.player.y);
          this._applyKnockback(e, dx, dy, fx.push);
        }
      }
    }

    // Move played card to exhaust or discard
    if (fx.exhaust) {
      this.exhaustPile.push(card);
    } else {
      this.discardPile.push(card);
    }

    this._cleanupDeadUnits();
    this._checkCombatOutcome();
    return true;
  }

  _applyKnockback(unit, dx, dy, steps) {
    if (dx === 0 && dy === 0) return;

    if (unit.team === 'enemy' && !this.pushedThisTurn && this.relics.has('kinetic_recycler')) {
      this.pushedThisTurn = true;
      this.drawCards(1);
      this.log('Kinetic Recycler triggered: drew 1 card.');
    }

    const collDmg = 2 + (this.relics.has('hydraulic_pistons') ? 2 : 0);

    for (let s = 0; s < steps; s++) {
      if (unit.hp <= 0) break;
      const nx = unit.x + dx;
      const ny = unit.y + dy;

      if (!inBounds(nx, ny)) {
        this._damageUnit(unit, collDmg, 'WALL CRASH');
        break;
      }

      const occupant = this.getUnitAt(nx, ny);
      if (occupant) {
        this._damageUnit(unit, collDmg, 'CRASH');
        this._damageUnit(occupant, collDmg, 'CRASH');
        this.log(`Collision! ${unit.name} slammed into ${occupant.name} for ${collDmg} dmg each.`);
        break;
      }

      if (this.grid[ny][nx].type === TILE.PYLON) {
        this._damageUnit(unit, collDmg, 'PYLON CRASH');
        this.grid[ny][nx].hp -= collDmg;
        if (this.grid[ny][nx].hp <= 0) {
          this.grid[ny][nx].type = TILE.NORMAL;
          this.log('Pylon shattered from impact!');
        }
        break;
      }

      // Move unit 1 tile
      unit.x = nx;
      unit.y = ny;

      // Shift enemy's telegraphed attack with it if melee/beam!
      if (unit.intent && unit.intent.targets) {
        unit.intent.targets = unit.intent.targets
          .map((t) => ({ x: t.x + dx, y: t.y + dy }))
          .filter((t) => inBounds(t.x, t.y));
      }

      // Check Chasm instant kill
      if (this.grid[ny][nx].type === TILE.CHASM && !unit.flying) {
        unit.hp = 0;
        this.emitFx('chasmKill', { x: nx, y: ny, name: unit.name });
        this.log(`${unit.name} plunged into the CHASM! Instant kill!`);
        if (unit.team === 'enemy' && this.relics.has('scrap_salvager')) {
          this.player.shield += 4;
          this.log('Chasm Salvager: +4 Shield!');
        }
        break;
      }

      // Check Magma burn
      if (this.grid[ny][nx].type === TILE.MAGMA && !unit.flying) {
        if (unit.id !== 'player' || !this.relics.has('reactive_core')) {
          this._damageUnit(unit, 3, 'MAGMA');
        }
      }
    }
  }

  _damageUnit(unit, amount, label = 'HIT', ignoreShield = false) {
    if (unit.hp <= 0 || amount <= 0) return;
    let remaining = amount;
    if (!ignoreShield && unit.shield > 0) {
      const blocked = Math.min(unit.shield, remaining);
      unit.shield -= blocked;
      remaining -= blocked;
    }
    if (remaining > 0) {
      unit.hp = Math.max(0, unit.hp - remaining);
    }
    this.emitFx('damage', { x: unit.x, y: unit.y, amount, label, blocked: remaining === 0 });
  }

  _cleanupDeadUnits() {
    this.enemies = this.enemies.filter((e) => e.hp > 0);
    this.allies = this.allies.filter((a) => a.hp > 0);
  }

  _checkCombatOutcome() {
    if (this.player.hp <= 0) {
      this.phase = 'defeat';
      return;
    }
    if (this.enemies.length === 0) {
      this.phase = 'victory';
      if (this.relics.has('nano_hull_weave')) {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 4);
      }
    }
  }

  planAllEnemyIntents() {
    for (const e of this.enemies) {
      if (e.hp <= 0 || e.stunned) {
        e.intent = null;
        continue;
      }
      this._planSingleEnemyIntent(e);
    }
  }

  _planSingleEnemyIntent(e) {
    // Simple tactical movement toward player
    const targetUnit = this.player;
    const bestSpot = this._findBestMoveSpot(e, targetUnit);
    e.x = bestSpot.x;
    e.y = bestSpot.y;

    const dx = targetUnit.x - e.x;
    const dy = targetUnit.y - e.y;
    const dist = manhattan(e.x, e.y, targetUnit.x, targetUnit.y);

    if (e.attackType === 'boss_cross') {
      // Cross-beam eruption centered on player or around boss
      const cx = dist <= 3 ? targetUnit.x : e.x + Math.sign(dx) * 2;
      const cy = dist <= 3 ? targetUnit.y : e.y + Math.sign(dy) * 2;
      const tiles = [{ x: cx, y: cy }];
      for (const [ox, oy] of DIRS) {
        if (inBounds(cx + ox, cy + oy)) tiles.push({ x: cx + ox, y: cy + oy });
      }
      e.intent = { type: 'eruption', damage: e.attackDamage, targets: tiles, label: `${e.attackDamage} DMG` };
      return;
    }

    if (e.attackType === 'lob') {
      const tx = Math.max(0, Math.min(GRID_SIZE - 1, targetUnit.x));
      const ty = Math.max(0, Math.min(GRID_SIZE - 1, targetUnit.y));
      e.intent = { type: 'lob', damage: e.attackDamage, targets: [{ x: tx, y: ty }], label: `${e.attackDamage} LOB` };
      return;
    }

    if (e.attackType === 'beam') {
      // Choose cardinal direction closest to player
      const dir = Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx) || 1, 0] : [0, Math.sign(dy) || 1];
      const tiles = [];
      for (let s = 1; s <= e.range; s++) {
        const bx = e.x + dir[0] * s;
        const by = e.y + dir[1] * s;
        if (!inBounds(bx, by) || this.grid[by][bx].type === TILE.PYLON) break;
        tiles.push({ x: bx, y: by });
      }
      e.intent = { type: 'beam', damage: e.attackDamage, targets: tiles, dir, label: `${e.attackDamage} BEAM` };
      return;
    }

    // Melee or melee_push
    if (dist <= 1) {
      e.intent = {
        type: e.attackType,
        damage: e.attackDamage,
        targets: [{ x: targetUnit.x, y: targetUnit.y }],
        dir: [Math.sign(dx), Math.sign(dy)],
        label: e.attackType === 'melee_push' ? `${e.attackDamage}+PUSH` : `${e.attackDamage} DMG`,
      };
    } else {
      // Telegraph toward player's direction
      const dir = Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
      const tx = e.x + dir[0];
      const ty = e.y + dir[1];
      e.intent = inBounds(tx, ty)
        ? { type: e.attackType, damage: e.attackDamage, targets: [{ x: tx, y: ty }], dir, label: `${e.attackDamage} DMG` }
        : null;
    }
  }

  _findBestMoveSpot(enemy, target) {
    const desiredDist = enemy.attackType === 'lob' ? 3 : enemy.attackType === 'beam' ? 2 : 1;
    let best = { x: enemy.x, y: enemy.y, score: -9999 };

    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        const stepDist = manhattan(enemy.x, enemy.y, x, y);
        if (stepDist > enemy.moveRange) continue;
        if ((x !== enemy.x || y !== enemy.y) && !this.isTileWalkable(x, y, enemy.flying)) continue;
        const t = this.grid[y][x].type;
        if (t === TILE.MAGMA && !enemy.flying) continue;

        const dTarget = manhattan(x, y, target.x, target.y);
        let score = -Math.abs(dTarget - desiredDist) * 10;
        if (enemy.attackType === 'beam' && (x === target.x || y === target.y)) score += 14;
        if (t === TILE.ELEVATED) score += 3;
        if (stepDist === 0) score += 1;

        if (score > best.score) {
          best = { x, y, score };
        }
      }
    }
    return best;
  }

  endPlayerTurn() {
    if (this.phase !== 'player') return;
    this.phase = 'enemy';
    this.undoSnapshot = null;

    // 1. Allied Sentry Turrets fire at nearest enemy
    for (const turret of this.allies) {
      if (turret.hp <= 0 || this.enemies.length === 0) continue;
      let nearest = null;
      let bestDist = 999;
      for (const e of this.enemies) {
        const d = manhattan(turret.x, turret.y, e.x, e.y);
        if (d < bestDist) {
          bestDist = d;
          nearest = e;
        }
      }
      if (nearest) {
        this.emitFx('beam', { fromX: turret.x, fromY: turret.y, toX: nearest.x, toY: nearest.y, color: '#a855f7' });
        this._damageUnit(nearest, turret.dmg, 'TURRET');
      }
    }
    this._cleanupDeadUnits();
    this._checkCombatOutcome();
    if (this.phase !== 'enemy') return;

    // 2. Execute telegraphed enemy attacks
    for (const e of [...this.enemies]) {
      if (e.hp <= 0) continue;
      if (e.stunned) {
        e.stunned = false;
        continue;
      }
      if (e.intent && e.intent.targets) {
        for (const t of e.intent.targets) {
          const victim = this.getUnitAt(t.x, t.y);
          if (victim) {
            this._damageUnit(victim, e.intent.damage, e.name.toUpperCase());
            if (victim.hp > 0 && e.intent.type === 'melee_push' && e.intent.dir) {
              this._applyKnockback(victim, e.intent.dir[0], e.intent.dir[1], 1);
            }
          }
        }
        this.emitFx('enemyAttack', { fromX: e.x, fromY: e.y, targets: e.intent.targets, color: e.color });
      }

      // Boss phase shift: summon Ash Stalker when below 50% HP once
      if (e.isBoss && !e.bossEnraged && e.hp <= e.maxHp * 0.5) {
        e.bossEnraged = true;
        this.log('OBSIDIAN COLOSSUS ENRAGED! Summoned an Ash Stalker!');
        this._spawnEnemies(['stalker']);
      }
    }

    this._cleanupDeadUnits();
    this._checkCombatOutcome();
    if (this.phase !== 'enemy') return;

    // 3. Start next player turn
    this.turn += 1;
    this.phase = 'player';
    this.energy = this.maxEnergy;
    this.player.shield = 0;
    this.pushedThisTurn = false;
    this.undoUsedThisTurn = false;

    // Discard remaining hand & draw 5 fresh cards
    while (this.hand.length > 0) {
      this.discardPile.push(this.hand.pop());
    }
    this.drawCards(5);
    this.planAllEnemyIntents();
    this.log(`--- TURN ${this.turn} ---`);
  }
}
