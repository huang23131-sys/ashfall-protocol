import { GRID_SIZE, TILE } from '../engine/mapGen.js';

export const CANVAS_W = 1040;
export const CANVAS_H = 620;
const TILE_W = 94;
const TILE_H = 47;
const ORIGIN_X = CANVAS_W / 2;
const ORIGIN_Y = 128;

export class IsoRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.canvas.width = CANVAS_W;
    this.canvas.height = CANVAS_H;
    this.ctx = canvas.getContext('2d');

    this.time = 0;
    this.shake = 0;
    this.fxList = [];
    this.popups = [];
    this.embers = Array.from({ length: 42 }, (_, i) => ({
      x: (i * 97.1) % CANVAS_W,
      y: (i * 63.7) % CANVAS_H,
      r: 1 + (i % 3) * 0.7,
      vy: 14 + (i % 5) * 6,
      vx: -8 + (i % 3) * 6,
      alpha: 0.25 + (i % 4) * 0.14,
    }));
  }

  tileToScreen(gx, gy, elev = 0) {
    const sx = ORIGIN_X + (gx - gy) * (TILE_W / 2);
    const sy = ORIGIN_Y + (gx + gy) * (TILE_H / 2) - elev;
    return { x: sx, y: sy };
  }

  screenToTile(px, py, combat = null) {
    const hw = TILE_W / 2;
    const hh = TILE_H / 2;

    if (combat) {
      // 1. Check unit sprites front-to-back so clicking directly on an enemy/mech always hits its tile
      const units = combat.getAllUnits().sort((a, b) => (b.x + b.y) - (a.x + a.y));
      for (const u of units) {
        const elev = combat.grid[u.y]?.[u.x]?.type === TILE.ELEVATED ? 14 : 0;
        const c = this.tileToScreen(u.x, u.y, elev);
        const rx = u.isBoss ? 34 : 22;
        const top = u.isBoss ? 56 : 42;
        if (px >= c.x - rx && px <= c.x + rx && py >= c.y - top && py <= c.y + 8) {
          return { x: u.x, y: u.y };
        }
      }

      // 2. Exact diamond hit-test front-to-back accounting for tile elevation
      for (let gy = GRID_SIZE - 1; gy >= 0; gy--) {
        for (let gx = GRID_SIZE - 1; gx >= 0; gx--) {
          const elev = combat.grid[gy][gx].type === TILE.ELEVATED ? 14 : 0;
          const c = this.tileToScreen(gx, gy, elev);
          if (Math.abs(px - c.x) / hw + Math.abs(py - c.y) / hh <= 1.02) {
            return { x: gx, y: gy };
          }
        }
      }
      return null;
    }

    const dx = px - ORIGIN_X;
    const dy = py - ORIGIN_Y;
    const gx = Math.round((dx / hw + dy / hh) / 2);
    const gy = Math.round((dy / hh - dx / hw) / 2);
    if (gx < 0 || gx >= GRID_SIZE || gy < 0 || gy >= GRID_SIZE) return null;
    return { x: gx, y: gy };
  }

  pushHint(px, py, text, color = '#facc15') {
    this.popups.push({ x: px, y: py - 10, text, color, alpha: 1.1, vy: -28 });
  }

  pushFx(type, payload) {
    if (type === 'damage') {
      const p = this.tileToScreen(payload.x, payload.y, 28);
      this.popups.push({
        x: p.x,
        y: p.y,
        text: payload.blocked ? 'BLOCKED' : `-${payload.amount} ${payload.label}`,
        color: payload.blocked ? '#34d399' : '#fb7185',
        alpha: 1,
        vy: -36,
      });
      if (!payload.blocked) this.shake = Math.min(12, this.shake + 5);
    } else if (type === 'chasmKill') {
      const p = this.tileToScreen(payload.x, payload.y, 18);
      this.popups.push({ x: p.x, y: p.y, text: 'CHASM KILL!', color: '#facc15', alpha: 1.2, vy: -42 });
      this.shake = 10;
    } else if (type === 'shield') {
      const p = this.tileToScreen(payload.x, payload.y, 30);
      this.popups.push({ x: p.x, y: p.y, text: `+${payload.amount} SHIELD`, color: '#34d399', alpha: 1, vy: -30 });
    } else if (type === 'heal') {
      const p = this.tileToScreen(payload.x, payload.y, 30);
      this.popups.push({ x: p.x, y: p.y, text: `+${payload.amount} HULL`, color: '#2dd4bf', alpha: 1, vy: -30 });
    } else if (type === 'beam' || type === 'lob' || type === 'arcChain' || type === 'pulse' || type === 'slam' || type === 'enemyAttack') {
      this.fxList.push({ type, payload, life: 0.42, maxLife: 0.42 });
      if (type === 'slam' || type === 'enemyAttack') this.shake = Math.min(12, this.shake + 6);
    }
  }

  render(dt, combat, uiState = {}) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 28);

    const ctx = this.ctx;
    ctx.save();

    // Volcanic industrial dark backdrop
    const bg = ctx.createRadialGradient(CANVAS_W * 0.5, CANVAS_H * 0.38, 40, CANVAS_W * 0.5, CANVAS_H * 0.5, CANVAS_W * 0.72);
    bg.addColorStop(0, '#171c2b');
    bg.addColorStop(0.55, '#0b0f1a');
    bg.addColorStop(1, '#04060c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Floating volcanic ash embers
    for (const em of this.embers) {
      em.y -= em.vy * dt;
      em.x += em.vx * dt;
      if (em.y < -8) { em.y = CANVAS_H + 8; em.x = (em.x + 170) % CANVAS_W; }
      if (em.x < -8) em.x = CANVAS_W + 8;
      ctx.fillStyle = `rgba(251, 146, 60, ${em.alpha})`;
      ctx.beginPath();
      ctx.arc(em.x, em.y, em.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }

    if (!combat) {
      ctx.restore();
      return;
    }

    const validTargets = uiState.validTargets || [];
    const hoveredTile = uiState.hoveredTile || null;
    const preview = uiState.preview || null;
    const validSet = new Set(validTargets.map((t) => `${t.x},${t.y}`));
    const previewSet = new Set((preview?.affectedTiles || []).map((t) => `${t.x},${t.y}`));
    const arcSet = new Set((preview?.arcTiles || []).map((t) => `${t.x},${t.y}`));

    // Collect enemy telegraph tiles
    const intentTileMap = new Map();
    for (const e of combat.enemies) {
      if (e.hp > 0 && e.intent && e.intent.targets) {
        for (const t of e.intent.targets) {
          const k = `${t.x},${t.y}`;
          const prev = intentTileMap.get(k) || 0;
          intentTileMap.set(k, prev + e.intent.damage);
        }
      }
    }

    // Painter's algorithm: draw back-to-front (gx + gy ascending)
    for (let gy = 0; gy < GRID_SIZE; gy++) {
      for (let gx = 0; gx < GRID_SIZE; gx++) {
        const cell = combat.grid[gy][gx];
        const key = `${gx},${gy}`;
        this._drawIsoTile(ctx, gx, gy, cell, {
          isValid: validSet.has(key),
          isHovered: hoveredTile && hoveredTile.x === gx && hoveredTile.y === gy,
          isPreview: previewSet.has(key),
          isArc: arcSet.has(key),
          intentDmg: intentTileMap.get(key) || 0,
        });

        const unit = combat.getUnitAt(gx, gy);
        if (unit) {
          const tileElev = cell.type === TILE.ELEVATED ? 14 : 0;
          this._drawUnit(ctx, unit, tileElev);
        }
      }
    }

    // Draw enemy intent trajectories (arrows/arcs from enemy to target)
    for (const e of combat.enemies) {
      if (e.hp > 0 && e.intent && e.intent.targets && e.intent.targets.length > 0) {
        this._drawIntentLine(ctx, e, combat.grid);
      }
    }

    // Draw hover push preview arrows & labels
    if (preview) {
      for (const arrow of preview.pushArrows) {
        const a = this.tileToScreen(arrow.fromX, arrow.fromY, 16);
        const b = this.tileToScreen(arrow.toX, arrow.toY, 16);
        this._drawArrow(ctx, a.x, a.y, b.x, b.y, '#facc15', 3.5);
      }
      for (const lbl of preview.labels) {
        const p = this.tileToScreen(lbl.x, lbl.y, 48);
        ctx.save();
        ctx.font = '800 13px "JetBrains Mono", ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
        ctx.fillRect(p.x - 44, p.y - 14, 88, 19);
        ctx.fillStyle = lbl.color;
        ctx.fillText(lbl.text, p.x, p.y);
        ctx.restore();
      }
    }

    // Draw active combat FX
    for (let i = this.fxList.length - 1; i >= 0; i--) {
      const fx = this.fxList[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.fxList.splice(i, 1);
        continue;
      }
      this._drawFx(ctx, fx);
    }

    // Draw floating damage popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.y += pop.vy * dt;
      pop.alpha -= dt * 1.15;
      if (pop.alpha <= 0) {
        this.popups.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.min(1, pop.alpha);
      ctx.font = '800 14px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 3;
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    ctx.restore();
  }

  _drawIsoTile(ctx, gx, gy, cell, flags) {
    const hw = TILE_W / 2;
    const hh = TILE_H / 2;
    const isChasm = cell.type === TILE.CHASM;
    const isElevated = cell.type === TILE.ELEVATED;
    const elev = isElevated ? 14 : 0;
    const depth = isElevated ? 24 : 11;
    const center = this.tileToScreen(gx, gy, elev);

    if (isChasm) {
      // Abyssal chasm pit
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(center.x, center.y - hh);
      ctx.lineTo(center.x + hw, center.y);
      ctx.lineTo(center.x, center.y + hh);
      ctx.lineTo(center.x - hw, center.y);
      ctx.closePath();
      ctx.fillStyle = '#02040a';
      ctx.fill();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.restore();
      return;
    }

    let topColor = '#1e293b';
    let leftColor = '#0f172a';
    let rightColor = '#162033';
    let strokeColor = 'rgba(148, 163, 184, 0.2)';

    if (isElevated) {
      topColor = '#334155';
      leftColor = '#1e293b';
      rightColor = '#273549';
      strokeColor = 'rgba(148, 163, 184, 0.4)';
    } else if (cell.type === TILE.MAGMA) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 4 + gx + gy);
      topColor = pulse > 0.5 ? '#c2410c' : '#ea580c';
      leftColor = '#7c2d12';
      rightColor = '#9a3412';
      strokeColor = 'rgba(251, 146, 60, 0.65)';
    } else if (cell.type === TILE.WATER) {
      const shimmer = 0.5 + 0.5 * Math.sin(this.time * 3 + gx * 1.4 - gy);
      topColor = shimmer > 0.5 ? '#0369a1' : '#0284c7';
      leftColor = '#0c4a6e';
      rightColor = '#075985';
      strokeColor = 'rgba(56, 189, 248, 0.6)';
    } else if (cell.type === TILE.PYLON) {
      topColor = '#475569';
      leftColor = '#1e293b';
      rightColor = '#334155';
    }

    // Left bevel face
    ctx.beginPath();
    ctx.moveTo(center.x - hw, center.y);
    ctx.lineTo(center.x, center.y + hh);
    ctx.lineTo(center.x, center.y + hh + depth);
    ctx.lineTo(center.x - hw, center.y + depth);
    ctx.closePath();
    ctx.fillStyle = leftColor;
    ctx.fill();

    // Right bevel face
    ctx.beginPath();
    ctx.moveTo(center.x + hw, center.y);
    ctx.lineTo(center.x, center.y + hh);
    ctx.lineTo(center.x, center.y + hh + depth);
    ctx.lineTo(center.x + hw, center.y + depth);
    ctx.closePath();
    ctx.fillStyle = rightColor;
    ctx.fill();

    // Top diamond face
    ctx.beginPath();
    ctx.moveTo(center.x, center.y - hh);
    ctx.lineTo(center.x + hw, center.y);
    ctx.lineTo(center.x, center.y + hh);
    ctx.lineTo(center.x - hw, center.y);
    ctx.closePath();
    ctx.fillStyle = topColor;
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1;
    ctx.stroke();

    // High-ground badge
    if (isElevated) {
      ctx.fillStyle = 'rgba(226, 232, 240, 0.25)';
      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('+DMG', center.x, center.y + 3);
    }

    // Valid target highlight
    if (flags.isValid) {
      ctx.fillStyle = flags.isHovered ? 'rgba(56, 189, 248, 0.42)' : 'rgba(56, 189, 248, 0.18)';
      ctx.fill();
      ctx.strokeStyle = flags.isHovered ? '#7dd3fc' : 'rgba(56, 189, 248, 0.65)';
      ctx.lineWidth = flags.isHovered ? 2.2 : 1.3;
      ctx.stroke();
    }

    // Arc chain preview highlight
    if (flags.isArc) {
      ctx.fillStyle = 'rgba(34, 211, 238, 0.45)';
      ctx.fill();
    }

    // Card impact preview highlight
    if (flags.isPreview) {
      ctx.fillStyle = 'rgba(250, 204, 21, 0.34)';
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Enemy intent telegraph overlay (pulsing crimson danger tile!)
    if (flags.intentDmg > 0) {
      const pulse = 0.22 + 0.16 * Math.sin(this.time * 6);
      ctx.fillStyle = `rgba(244, 63, 94, ${pulse.toFixed(2)})`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.9)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#fecdd3';
      ctx.font = '800 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`! ${flags.intentDmg}`, center.x, center.y + 4);
    }

    // Destructible Pylon pillar
    if (cell.type === TILE.PYLON) {
      const ph = 32;
      ctx.save();
      ctx.fillStyle = '#64748b';
      ctx.fillRect(center.x - 14, center.y - ph, 28, ph);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(center.x - 14, center.y - ph, 12, ph);
      // Hazard stripe
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(center.x - 14, center.y - 10, 28, 4);
      ctx.restore();
    }
  }

  _drawUnit(ctx, u, tileElev) {
    const hoverBob = u.flying ? Math.sin(this.time * 5 + u.x) * 5 + 10 : Math.sin(this.time * 3 + u.x) * 1.5;
    const pos = this.tileToScreen(u.x, u.y, tileElev);
    const x = pos.x;
    const y = pos.y - hoverBob;

    // Ground shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 2, u.isBoss ? 26 : 16, u.isBoss ? 12 : 8, 0, 0, Math.PI * 2);
    ctx.fill();

    if (u.id === 'player') {
      // Vanguard-07 Mech
      ctx.shadowBlur = 16;
      ctx.shadowColor = '#38bdf8';
      // Legs
      ctx.fillStyle = '#475569';
      ctx.fillRect(x - 11, y - 10, 7, 12);
      ctx.fillRect(x + 4, y - 10, 7, 12);
      // Torso
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.roundRect(x - 15, y - 34, 30, 26, 6);
      ctx.fill();
      // Shoulder pods
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(x - 20, y - 32, 7, 14);
      ctx.fillRect(x + 13, y - 32, 7, 14);
      // Glowing cyan visor
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(x - 9, y - 27, 18, 6);
      // Shield aura
      if (u.shield > 0) {
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(x, y - 18, 25, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (u.isTurret) {
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.arc(x, y - 14, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x - 3, y - 24, 6, 10);
    } else {
      // Enemy units
      ctx.shadowBlur = 14;
      ctx.shadowColor = u.color;
      const scale = u.isBoss ? 1.55 : 1;

      ctx.fillStyle = u.color;
      if (u.id === 'volt_wasp') {
        ctx.beginPath();
        ctx.moveTo(x, y - 28);
        ctx.lineTo(x + 18, y - 14);
        ctx.lineTo(x, y - 4);
        ctx.lineTo(x - 18, y - 14);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.roundRect(x - 14 * scale, y - 30 * scale, 28 * scale, 26 * scale, 5);
        ctx.fill();
      }

      // Enemy glowing eye/core
      ctx.fillStyle = u.stunned ? '#93c5fd' : '#090d16';
      ctx.fillRect(x - 8 * scale, y - 22 * scale, 16 * scale, 6 * scale);
      ctx.fillStyle = u.stunned ? '#38bdf8' : u.accent;
      ctx.fillRect(x - 5 * scale, y - 20 * scale, 10 * scale, 3 * scale);
    }

    // Crisp HP + Shield bar above unit
    const barW = u.isBoss ? 56 : 38;
    const barY = y - (u.isBoss ? 56 : 42);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
    ctx.fillRect(x - barW / 2, barY, barW, 7);
    const ratio = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = u.team === 'player' ? '#34d399' : '#f43f5e';
    ctx.fillRect(x - barW / 2 + 1, barY + 1, (barW - 2) * ratio, 5);

    ctx.font = '800 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    const hpStr = u.shield > 0 ? `${u.hp}+${u.shield}` : `${u.hp}`;
    ctx.fillText(hpStr, x, barY - 3);

    if (u.stunned) {
      ctx.fillStyle = '#93c5fd';
      ctx.fillText('STUNNED', x, barY - 14);
    }
    ctx.restore();
  }

  _drawIntentLine(ctx, enemy, grid) {
    const startElev = grid[enemy.y][enemy.x].type === TILE.ELEVATED ? 14 : 0;
    const from = this.tileToScreen(enemy.x, enemy.y, startElev + 20);
    const target = enemy.intent.targets[0];
    const to = this.tileToScreen(target.x, target.y, 6);

    ctx.save();
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.7)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    if (enemy.intent.type === 'lob' || enemy.intent.type === 'eruption') {
      const mx = (from.x + to.x) / 2;
      const my = Math.min(from.y, to.y) - 56;
      ctx.moveTo(from.x, from.y);
      ctx.quadraticCurveTo(mx, my, to.x, to.y);
    } else {
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  _drawArrow(ctx, x1, y1, x2, y2, color, width = 3) {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - 11 * Math.cos(angle - 0.45), y2 - 11 * Math.sin(angle - 0.45));
    ctx.lineTo(x2 - 11 * Math.cos(angle + 0.45), y2 - 11 * Math.sin(angle + 0.45));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _drawFx(ctx, fx) {
    const t = fx.life / fx.maxLife;
    ctx.save();
    ctx.globalAlpha = t;
    if (fx.type === 'beam') {
      const a = this.tileToScreen(fx.payload.fromX, fx.payload.fromY, 22);
      const b = this.tileToScreen(fx.payload.toX, fx.payload.toY, 16);
      ctx.strokeStyle = fx.payload.color || '#38bdf8';
      ctx.lineWidth = 6 * t;
      ctx.shadowBlur = 18;
      ctx.shadowColor = fx.payload.color || '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    } else if (fx.type === 'arcChain') {
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 3.5;
      ctx.shadowBlur = 16;
      ctx.shadowColor = '#22d3ee';
      const pts = fx.payload.tiles.map((c) => this.tileToScreen(c.x, c.y, 12));
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
    } else if (fx.type === 'pulse' || fx.type === 'slam') {
      const p = this.tileToScreen(fx.payload.x, fx.payload.y, 10);
      ctx.strokeStyle = fx.payload.color || '#f97316';
      ctx.lineWidth = 4 * t;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, (1 - t) * 140 + 20, (1 - t) * 70 + 10, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.type === 'enemyAttack') {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.55)';
      for (const target of fx.payload.targets) {
        const p = this.tileToScreen(target.x, target.y, 6);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 26 * t, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
