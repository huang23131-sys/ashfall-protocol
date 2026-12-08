import { WORLD_WIDTH, WORLD_HEIGHT } from './engine.js';

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.stars = Array.from({ length: 130 }, (_, i) => ({
      x: (i * 197.3) % WORLD_WIDTH,
      y: (i * 311.7) % WORLD_HEIGHT,
      r: (i % 3) * 0.65 + 0.6,
      speed: (i % 4) * 7 + 8,
      twinkle: (i * 0.7) % (Math.PI * 2),
    }));
  }

  render(engine) {
    const ctx = this.ctx;
    ctx.save();

    // Deep space radial backdrop
    const bg = ctx.createRadialGradient(
      WORLD_WIDTH * 0.5,
      WORLD_HEIGHT * 0.45,
      40,
      WORLD_WIDTH * 0.5,
      WORLD_HEIGHT * 0.5,
      WORLD_WIDTH * 0.72
    );
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(0.55, '#070b18');
    bg.addColorStop(1, '#02040a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Subtle orbital rings in background
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.06)';
    ctx.lineWidth = 1;
    for (const r of [140, 270, 410]) {
      ctx.beginPath();
      ctx.arc(WORLD_WIDTH / 2, WORLD_HEIGHT / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Parallax starfield
    for (const s of this.stars) {
      const sy = (s.y + engine.time * s.speed) % WORLD_HEIGHT;
      const alpha = 0.25 + 0.45 * Math.abs(Math.sin(engine.time * 1.4 + s.twinkle));
      ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.x, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Screen shake transform
    if (engine.shake > 0.2) {
      const ox = (Math.random() - 0.5) * engine.shake * 1.4;
      const oy = (Math.random() - 0.5) * engine.shake * 1.4;
      ctx.translate(ox, oy);
    }

    // Shockwaves
    for (const sw of engine.shockwaves) {
      ctx.save();
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = Math.max(0, sw.alpha);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const pt of engine.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.alpha);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Enemy bullets
    for (const b of engine.enemyBullets) {
      ctx.save();
      ctx.shadowBlur = 12;
      ctx.shadowColor = b.color;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Player bullets
    for (const b of engine.bullets) {
      ctx.save();
      ctx.shadowBlur = 14;
      ctx.shadowColor = b.color;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - b.vx * 0.02, b.y - b.vy * 0.02);
      ctx.stroke();
      ctx.restore();
    }

    // Enemies
    for (const e of engine.enemies) {
      this._drawEnemy(ctx, e, engine.time);
    }

    // Player & dash afterimages
    this._drawPlayer(ctx, engine.player, engine.time);

    // Floating score / graze texts
    for (const ft of engine.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.alpha);
      ctx.font = '700 13px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // Boss health bar if boss is active
    const boss = engine.enemies.find((e) => e.type === 'boss');
    if (boss) {
      this._drawBossBar(ctx, boss);
    }

    // Wave banner
    if (engine.waveBannerTimer > 0 && engine.state === 'playing') {
      const alpha = Math.min(1, engine.waveBannerTimer);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '800 22px "Inter", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f8fafc';
      ctx.shadowBlur = 16;
      ctx.shadowColor = '#38bdf8';
      ctx.fillText(engine.waveBannerText, WORLD_WIDTH / 2, 76);
      ctx.restore();
    }

    ctx.restore();
  }

  _drawPlayer(ctx, p, time) {
    // Dash afterimages
    for (const tr of p.trail) {
      ctx.save();
      ctx.translate(tr.x, tr.y);
      ctx.rotate(tr.angle);
      ctx.globalAlpha = tr.alpha * 0.45;
      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(-12, -11);
      ctx.lineTo(-7, 0);
      ctx.lineTo(-12, 11);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Invulnerability blink
    if (p.invulnTimer > 0 && p.dashActive <= 0 && Math.floor(time * 24) % 2 === 0) {
      return;
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    // Thruster glow
    ctx.fillStyle = p.dashActive > 0 ? '#e879f9' : '#38bdf8';
    ctx.shadowBlur = 18;
    ctx.shadowColor = p.dashActive > 0 ? '#c084fc' : '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(-10, -4);
    ctx.lineTo(-20 - Math.random() * 7, 0);
    ctx.lineTo(-10, 4);
    ctx.closePath();
    ctx.fill();

    // Ship hull
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = p.dashActive > 0 ? '#c084fc' : '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(19, 0);
    ctx.lineTo(-12, -12);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-12, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cockpit core
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.arc(3, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _drawEnemy(ctx, e, time) {
    ctx.save();

    // Telegraph laser sightline for Lancer
    if (e.type === 'lancer' && e.state === 'charge') {
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.72)';
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.x + Math.cos(e.aimAngle) * 520, e.y + Math.sin(e.aimAngle) * 520);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.translate(e.x, e.y);
    ctx.shadowBlur = 14;
    ctx.shadowColor = e.hitFlash > 0 ? '#ffffff' : e.color;
    ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.color;

    if (e.type === 'drifter') {
      ctx.rotate(time * 3);
      ctx.beginPath();
      ctx.moveTo(0, -e.radius);
      ctx.lineTo(e.radius, 0);
      ctx.lineTo(0, e.radius);
      ctx.lineTo(-e.radius, 0);
      ctx.closePath();
      ctx.fill();
    } else if (e.type === 'orbiter') {
      ctx.rotate(-time * 2.2);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6;
        const px = Math.cos(a) * e.radius;
        const py = Math.sin(a) * e.radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 0.42, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.type === 'lancer') {
      ctx.rotate(e.state === 'seek' ? Math.atan2(e.vy, e.vx) : e.aimAngle);
      ctx.beginPath();
      ctx.moveTo(e.radius + 5, 0);
      ctx.lineTo(-e.radius, -e.radius * 0.75);
      ctx.lineTo(-e.radius * 0.5, 0);
      ctx.lineTo(-e.radius, e.radius * 0.75);
      ctx.closePath();
      ctx.fill();
    } else if (e.type === 'boss') {
      // Rotating outer dreadnought ring
      ctx.rotate(e.phaseAngle);
      ctx.strokeStyle = e.hitFlash > 0 ? '#ffffff' : '#fda4af';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8;
        const px = Math.cos(a) * e.radius;
        const py = Math.sin(a) * e.radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#f43f5e';
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 0.62, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _drawBossBar(ctx, boss) {
    const barW = 420;
    const barH = 12;
    const x = (WORLD_WIDTH - barW) / 2;
    const y = WORLD_HEIGHT - 34;
    const ratio = Math.max(0, boss.hp / boss.maxHp);

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(x, y, barW, barH);
    ctx.strokeRect(x, y, barW, barH);

    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(x + 2, y + 2, (barW - 4) * ratio, barH - 4);

    ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = '#fda4af';
    ctx.textAlign = 'center';
    ctx.fillText(`DREADNOUGHT CORE  ${Math.max(0, Math.ceil(boss.hp))} / ${boss.maxHp}`, WORLD_WIDTH / 2, y - 6);
    ctx.restore();
  }
}
