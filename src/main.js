import { SoundEngine } from './audio.js';
import { GameEngine, WORLD_WIDTH, WORLD_HEIGHT } from './engine.js';
import { GameRenderer } from './renderer.js';

const HIGH_SCORE_KEY = 'aether_drift_high_score_v1';

const canvas = document.getElementById('game-canvas');
canvas.width = WORLD_WIDTH;
canvas.height = WORLD_HEIGHT;

const sound = new SoundEngine();
const renderer = new GameRenderer(canvas);

const hudScore = document.getElementById('hud-score');
const hudBest = document.getElementById('hud-best');
const hudWave = document.getElementById('hud-wave');
const hudCombo = document.getElementById('hud-combo');
const hudHpFill = document.getElementById('hud-hp-fill');
const hudHpText = document.getElementById('hud-hp-text');
const hudDashFill = document.getElementById('hud-dash-fill');

const overlayTitle = document.getElementById('overlay-title');
const overlayUpgrade = document.getElementById('overlay-upgrade');
const overlayPause = document.getElementById('overlay-pause');
const overlayGameover = document.getElementById('overlay-gameover');
const upgradeGrid = document.getElementById('upgrade-grid');
const gameoverStats = document.getElementById('gameover-stats');

const btnStart = document.getElementById('btn-start');
const btnResume = document.getElementById('btn-resume');
const btnRestart = document.getElementById('btn-restart');
const btnRestartPause = document.getElementById('btn-restart-pause');
const btnMute = document.getElementById('btn-mute');
const btnAutofire = document.getElementById('btn-autofire');
const btnFullscreen = document.getElementById('btn-fullscreen');
const gameStage = document.getElementById('game-stage');

let highScore = Number(localStorage.getItem(HIGH_SCORE_KEY) || 0);
hudBest.textContent = highScore.toLocaleString();

function updateOverlays(state) {
  overlayTitle.classList.toggle('hidden', state !== 'title');
  overlayUpgrade.classList.toggle('hidden', state !== 'upgrade');
  overlayPause.classList.toggle('hidden', state !== 'paused');
  overlayGameover.classList.toggle('hidden', state !== 'gameover');
}

function renderUpgradeCards(choices) {
  upgradeGrid.innerHTML = '';
  choices.forEach((u, idx) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'upgrade-card';
    card.style.setProperty('--accent', u.color);
    card.innerHTML = `
      <div class="upgrade-head">
        <span class="upgrade-tag">${u.tag}</span>
        <span class="upgrade-key">[${idx + 1}]</span>
      </div>
      <h3>${u.name}</h3>
      <p>${u.description}</p>
    `;
    card.addEventListener('click', () => {
      engine.selectUpgrade(u.id);
    });
    upgradeGrid.appendChild(card);
  });
}

const engine = new GameEngine({
  sound,
  onEvent(type, payload) {
    if (type === 'state') {
      updateOverlays(payload);
    } else if (type === 'upgrade') {
      renderUpgradeCards(payload);
    } else if (type === 'gameover') {
      if (payload.score > highScore) {
        highScore = payload.score;
        localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
        hudBest.textContent = highScore.toLocaleString();
      }
      gameoverStats.innerHTML = `
        <div><span>FINAL SCORE</span><strong>${payload.score.toLocaleString()}</strong></div>
        <div><span>SECTOR REACHED</span><strong>${payload.wave}</strong></div>
        <div><span>HOSTILES CLEARED</span><strong>${payload.kills}</strong></div>
        <div><span>MAX COMBO</span><strong>${payload.maxCombo}x</strong></div>
        <div><span>PHASE GRAZES</span><strong>${payload.grazes}</strong></div>
      `;
    }
  },
});

function startOrRestart() {
  sound.init();
  engine.startGame();
}

btnStart.addEventListener('click', startOrRestart);
btnRestart.addEventListener('click', startOrRestart);
btnRestartPause.addEventListener('click', startOrRestart);
btnResume.addEventListener('click', () => engine.togglePause());

btnMute.addEventListener('click', () => {
  sound.init();
  const muted = sound.toggleMute();
  btnMute.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
  btnMute.classList.toggle('is-muted', muted);
});

btnAutofire.addEventListener('click', () => {
  engine.autoFire = !engine.autoFire;
  btnAutofire.textContent = engine.autoFire ? 'AUTO-FIRE: ON' : 'AUTO-FIRE: OFF';
});

btnFullscreen.addEventListener('click', () => {
  if (!document.fullscreenElement) {
    gameStage.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
});

// Keyboard controls
window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
    e.preventDefault();
  }

  if (key === 'w' || key === 'arrowup') engine.input.up = true;
  if (key === 's' || key === 'arrowdown') engine.input.down = true;
  if (key === 'a' || key === 'arrowleft') engine.input.left = true;
  if (key === 'd' || key === 'arrowright') engine.input.right = true;

  if (key === ' ' || key === 'shift') {
    if (engine.state === 'playing') {
      engine.input.dashQueued = true;
    } else if (engine.state === 'title' || engine.state === 'gameover') {
      startOrRestart();
    }
  }

  if (key === 'p' || key === 'escape') {
    if (engine.state === 'playing' || engine.state === 'paused') {
      engine.togglePause();
    }
  }

  if (engine.state === 'upgrade' && ['1', '2', '3'].includes(key)) {
    const choice = engine.upgradeChoices[Number(key) - 1];
    if (choice) engine.selectUpgrade(choice.id);
  }
});

window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'w' || key === 'arrowup') engine.input.up = false;
  if (key === 's' || key === 'arrowdown') engine.input.down = false;
  if (key === 'a' || key === 'arrowleft') engine.input.left = false;
  if (key === 'd' || key === 'arrowright') engine.input.right = false;
});

// Pointer aiming
function updatePointer(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  engine.input.mouseX = ((clientX - rect.left) / rect.width) * WORLD_WIDTH;
  engine.input.mouseY = ((clientY - rect.top) / rect.height) * WORLD_HEIGHT;
}

canvas.addEventListener('mousemove', (e) => updatePointer(e.clientX, e.clientY));
canvas.addEventListener('mousedown', (e) => {
  sound.init();
  updatePointer(e.clientX, e.clientY);
  engine.input.firing = true;
});
window.addEventListener('mouseup', () => {
  engine.input.firing = false;
});

function syncHud() {
  hudScore.textContent = engine.score.toLocaleString();
  if (engine.score > highScore) {
    hudBest.textContent = engine.score.toLocaleString();
  }
  hudWave.textContent = engine.wave || 1;
  hudCombo.textContent = `${engine.combo}x`;
  hudCombo.classList.toggle('hot', engine.combo >= 5);

  const hpRatio = Math.max(0, engine.player.hp / engine.player.maxHp);
  hudHpFill.style.width = `${(hpRatio * 100).toFixed(1)}%`;
  hudHpText.textContent = `${Math.ceil(engine.player.hp)} / ${engine.player.maxHp}`;

  const dashRatio = engine.player.dashTimer <= 0
    ? 1
    : 1 - engine.player.dashTimer / engine.player.dashCooldown;
  hudDashFill.style.width = `${Math.max(0, Math.min(100, dashRatio * 100)).toFixed(1)}%`;
}

let lastTs = performance.now();
function loop(ts) {
  const dt = (ts - lastTs) / 1000;
  lastTs = ts;

  engine.update(dt);
  renderer.render(engine);
  syncHud();

  requestAnimationFrame(loop);
}

updateOverlays(engine.state);
requestAnimationFrame(loop);
