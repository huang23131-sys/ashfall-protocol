import { CARD_DB, STARTER_DECK_IDS, REWARD_POOL_IDS, createCardInstance } from './data/cards.js';
import { RELIC_DB, RELIC_IDS } from './data/relics.js';
import { createRng, generateSectorMap, TILE } from './engine/mapGen.js';
import { CombatEngine } from './engine/combat.js';
import { IsoRenderer, CANVAS_W, CANVAS_H } from './renderer/isoRenderer.js';
import { TacticalAudio } from './audio.js';

const SAVE_KEY = 'ashfall_protocol_save_v1';

const audio = new TacticalAudio();
const canvas = document.getElementById('iso-canvas');
const renderer = new IsoRenderer(canvas);

// DOM references
const runBar = document.getElementById('run-bar');
const runHpEl = document.getElementById('run-hp');
const runScrapEl = document.getElementById('run-scrap');
const runSeedEl = document.getElementById('run-seed');
const relicTrayEl = document.getElementById('relic-tray');
const deckCountEl = document.getElementById('deck-count');
const btnDeck = document.getElementById('btn-deck');
const btnCodex = document.getElementById('btn-codex');
const btnMute = document.getElementById('btn-mute');
const btnAbandon = document.getElementById('btn-abandon');

const screenTitle = document.getElementById('screen-title');
const screenMap = document.getElementById('screen-map');
const screenCombat = document.getElementById('screen-combat');
const modalOverlay = document.getElementById('modal-overlay');
const modalCard = document.getElementById('modal-card');

const seedInput = document.getElementById('seed-input');
const btnNewRun = document.getElementById('btn-new-run');
const btnContinueRun = document.getElementById('btn-continue-run');

const mapEdgesSvg = document.getElementById('map-edges');
const mapNodesEl = document.getElementById('map-nodes');

const combatTurnBadge = document.getElementById('combat-turn-badge');
const combatNodeLabel = document.getElementById('combat-node-label');
const tileInspector = document.getElementById('tile-inspector');
const btnUndo = document.getElementById('btn-undo');
const btnEndTurn = document.getElementById('btn-end-turn');
const combatEnergyEl = document.getElementById('combat-energy');
const combatMaxEnergyEl = document.getElementById('combat-max-energy');
const pileDrawEl = document.getElementById('pile-draw');
const pileDiscardEl = document.getElementById('pile-discard');
const cardHandEl = document.getElementById('card-hand');
const combatLogEl = document.getElementById('combat-log');

// Campaign state
let run = null;
let rng = createRng('ASH-2026');
let combat = null;
let selectedCardUid = null;
let hoveredTile = null;
let activeNode = null;

function saveRun() {
  if (!run) return;
  localStorage.setItem(SAVE_KEY, JSON.stringify(run));
}

function loadSavedRun() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function showScreen(name) {
  screenTitle.classList.toggle('hidden', name !== 'title');
  screenMap.classList.toggle('hidden', name !== 'map');
  screenCombat.classList.toggle('hidden', name !== 'combat');
  runBar.classList.toggle('hidden', name === 'title');
  btnDeck.classList.toggle('hidden', name === 'title');
}

function openModal(html) {
  modalCard.innerHTML = html;
  modalOverlay.classList.remove('hidden');
}

function closeModal() {
  modalOverlay.classList.add('hidden');
  modalCard.innerHTML = '';
}

function syncRunBar() {
  if (!run) return;
  const hp = combat ? combat.player.hp : run.hp;
  const maxHp = combat ? combat.player.maxHp : run.maxHp;
  runHpEl.textContent = `${hp} / ${maxHp}`;
  runScrapEl.textContent = String(run.scrap);
  runSeedEl.textContent = run.seed;
  deckCountEl.textContent = String(run.deck.length);

  relicTrayEl.innerHTML = '';
  if (run.relics.length === 0) {
    relicTrayEl.innerHTML = '<span style="font-size:11px;color:#64748b">None yet</span>';
  } else {
    for (const rid of run.relics) {
      const r = RELIC_DB[rid];
      if (!r) continue;
      const chip = document.createElement('span');
      chip.className = 'relic-chip';
      chip.style.setProperty('--accent', r.color);
      chip.title = `${r.name}: ${r.description}`;
      chip.textContent = `${r.icon} ${r.name}`;
      relicTrayEl.appendChild(chip);
    }
  }
}

function startNewRun() {
  audio.init();
  const seed = (seedInput.value || 'ASH-2026').trim().toUpperCase();
  rng = createRng(seed);
  run = {
    seed,
    hp: 32,
    maxHp: 32,
    scrap: 25,
    relics: ['hydraulic_pistons'],
    deck: STARTER_DECK_IDS.map((id) => createCardInstance(id)),
    map: generateSectorMap(rng),
    battlesWon: 0,
  };
  saveRun();
  syncRunBar();
  renderSectorMap();
  showScreen('map');
}

function resumeSavedRun() {
  const saved = loadSavedRun();
  if (!saved) return;
  audio.init();
  run = saved;
  rng = createRng(`${run.seed}-${run.battlesWon}`);
  syncRunBar();
  renderSectorMap();
  showScreen('map');
}

// --- OVERWORLD SECTOR MAP ---
const NODE_META = {
  skirmish: { icon: '⚔', label: 'Skirmish', color: '#f97316' },
  elite: { icon: '☠', label: 'Elite', color: '#f43f5e' },
  relic: { icon: '◈', label: 'Relic Vault', color: '#38bdf8' },
  foundry: { icon: '⚙', label: 'Foundry', color: '#34d399' },
  anomaly: { icon: '✦', label: 'Anomaly', color: '#a855f7' },
  boss: { icon: '👑', label: 'Colossus', color: '#facc15' },
};

function getAvailableNodeIds() {
  if (!run.map.currentNodeId) {
    return new Set(run.map.columns[0].map((n) => n.id));
  }
  const cur = run.map.nodes.find((n) => n.id === run.map.currentNodeId);
  return new Set(cur ? cur.next : []);
}

function getNodePos(node) {
  const x = 95 + node.col * 158;
  const spacing = 360 / (node.rowCount + 1);
  const y = 30 + spacing * (node.row + 1);
  return { x, y };
}

function renderSectorMap() {
  mapNodesEl.innerHTML = '';
  mapEdgesSvg.innerHTML = '';
  const available = getAvailableNodeIds();

  // Draw SVG edges
  for (const node of run.map.nodes) {
    const p1 = getNodePos(node);
    for (const nextId of node.next) {
      const target = run.map.nodes.find((n) => n.id === nextId);
      if (!target) continue;
      const p2 = getNodePos(target);
      const isActivePath = node.id === run.map.currentNodeId || (node.cleared && target.cleared);
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', String(p1.x));
      line.setAttribute('y1', String(p1.y));
      line.setAttribute('x2', String(p2.x));
      line.setAttribute('y2', String(p2.y));
      line.setAttribute('stroke', isActivePath ? '#38bdf8' : 'rgba(148,163,184,0.22)');
      line.setAttribute('stroke-width', isActivePath ? '3' : '2');
      if (!isActivePath) line.setAttribute('stroke-dasharray', '6 5');
      mapEdgesSvg.appendChild(line);
    }
  }

  // Draw interactive nodes
  for (const node of run.map.nodes) {
    const meta = NODE_META[node.type];
    const pos = getNodePos(node);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'map-node';
    btn.style.left = `${(pos.x / 980) * 100}%`;
    btn.style.top = `${(pos.y / 420) * 100}%`;
    btn.style.setProperty('--node-color', meta.color);
    btn.innerHTML = `<span class="node-icon">${meta.icon}</span><span class="node-name">${meta.label}</span>`;

    if (node.cleared) {
      btn.classList.add('cleared');
    } else if (available.has(node.id)) {
      btn.classList.add('available');
      btn.addEventListener('click', () => enterMapNode(node));
    }
    mapNodesEl.appendChild(btn);
  }
}

function markNodeCleared(node) {
  node.cleared = true;
  run.map.currentNodeId = node.id;
  saveRun();
}

function enterMapNode(node) {
  audio.playCardSelect();
  activeNode = node;
  if (node.type === 'skirmish' || node.type === 'elite' || node.type === 'boss') {
    startCombatEncounter(node);
  } else if (node.type === 'relic') {
    openRelicVaultModal(node);
  } else if (node.type === 'foundry') {
    openFoundryModal(node);
  } else if (node.type === 'anomaly') {
    openAnomalyModal(node);
  }
}

// --- NON-COMBAT NODES ---
function openRelicVaultModal(node) {
  const unowned = RELIC_IDS.filter((id) => !run.relics.includes(id));
  const choices = unowned.sort(() => rng() - 0.5).slice(0, 3);
  if (choices.length === 0) {
    run.scrap += 40;
    markNodeCleared(node);
    syncRunBar();
    renderSectorMap();
    return;
  }

  openModal(`
    <div class="badge">RELIC VAULT DISCOVERED</div>
    <h3>INSTALL A CHASSIS RELIC</h3>
    <p style="color:#94a3b8;font-size:13px">Select one passive module to permanently upgrade Vanguard-07.</p>
    <div class="modal-grid">
      ${choices
        .map((id) => {
          const r = RELIC_DB[id];
          return `<button class="choice-box" data-relic="${id}" style="--accent:${r.color}">
            <div style="font-size:22px">${r.icon}</div>
            <h4>${r.name}</h4>
            <p>${r.description}</p>
          </button>`;
        })
        .join('')}
    </div>
  `);

  modalCard.querySelectorAll('[data-relic]').forEach((el) => {
    el.addEventListener('click', () => {
      run.relics.push(el.dataset.relic);
      audio.playShield();
      markNodeCleared(node);
      closeModal();
      syncRunBar();
      renderSectorMap();
    });
  });
}

function openFoundryModal(node) {
  const upgradeable = run.deck.filter((c) => !c.upgraded && CARD_DB[c.id]?.upgraded);
  openModal(`
    <div class="badge">FIELD FOUNDRY</div>
    <h3>CHOOSE ONE MAINTENANCE PROTOCOL</h3>
    <div class="modal-grid">
      <button id="foundry-repair" class="choice-box" style="--accent:#34d399">
        <div style="font-size:20px">✚</div>
        <h4>Hull Nanite Repair</h4>
        <p>Restore <strong>+12 Hull HP</strong> (up to Max HP ${run.maxHp}).</p>
      </button>
      <button id="foundry-upgrade" class="choice-box" style="--accent:#38bdf8" ${upgradeable.length === 0 ? 'disabled' : ''}>
        <div style="font-size:20px">▲</div>
        <h4>Overclock a Card</h4>
        <p>Permanently upgrade one card in your deck to its <strong>+</strong> variant.</p>
      </button>
      <button id="foundry-maxhp" class="choice-box" style="--accent:#facc15">
        <div style="font-size:20px">◈</div>
        <h4>Reinforce Chassis</h4>
        <p>Gain <strong>+6 Max Hull HP</strong> and restore 6 HP immediately.</p>
      </button>
    </div>
  `);

  document.getElementById('foundry-repair').addEventListener('click', () => {
    run.hp = Math.min(run.maxHp, run.hp + 12);
    finishFoundry(node);
  });

  document.getElementById('foundry-maxhp').addEventListener('click', () => {
    run.maxHp += 6;
    run.hp += 6;
    finishFoundry(node);
  });

  document.getElementById('foundry-upgrade').addEventListener('click', () => {
    openModal(`
      <div class="badge">FIELD FOUNDRY — OVERCLOCK</div>
      <h3>SELECT A CARD TO UPGRADE</h3>
      <div class="modal-grid">
        ${upgradeable
          .slice(0, 6)
          .map(
            (c) => `<button class="choice-box" data-up="${c.uid}" style="--accent:${c.color}">
              <small style="color:${c.color}">${c.category} · COST ${c.cost}</small>
              <h4>${c.name} → ${c.name}+</h4>
              <p>${CARD_DB[c.id].upgradeDesc}</p>
            </button>`
          )
          .join('')}
      </div>
    `);
    modalCard.querySelectorAll('[data-up]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = run.deck.findIndex((c) => c.uid === btn.dataset.up);
        if (idx !== -1) {
          run.deck[idx] = createCardInstance(run.deck[idx].id, true);
        }
        finishFoundry(node);
      });
    });
  });
}

function finishFoundry(node) {
  audio.playShield();
  markNodeCleared(node);
  closeModal();
  syncRunBar();
  renderSectorMap();
}

function openAnomalyModal(node) {
  openModal(`
    <div class="badge">CALDERA ANOMALY</div>
    <h3>DERELICT DRONE CARRIER</h3>
    <p style="color:#94a3b8;font-size:14px">
      You discover a half-submerged orbital carrier humming with unstable Arc energy.
      Sensors detect an intact Auto-Turret Pod inside the magma breach.
    </p>
    <div class="modal-grid">
      <button id="anom-risk" class="choice-box" style="--accent:#a855f7">
        <h4>Extract Turret Pod</h4>
        <p>Take <strong>5 Hull Damage</strong>, add <strong>Auto-Turret Pod+</strong> to your deck and gain +20 Scrap.</p>
      </button>
      <button id="anom-safe" class="choice-box" style="--accent:#34d399">
        <h4>Salvage Outer Plating</h4>
        <p>Safely gain <strong>+30 Scrap</strong> and restore <strong>+4 Hull HP</strong>.</p>
      </button>
      <button id="anom-emp" class="choice-box" style="--accent:#22d3ee">
        <h4>Siphon Capacitor</h4>
        <p>Add <strong>EMP Capacitor</strong> to your deck without taking damage.</p>
      </button>
    </div>
  `);

  document.getElementById('anom-risk').addEventListener('click', () => {
    run.hp = Math.max(1, run.hp - 5);
    run.scrap += 20;
    run.deck.push(createCardInstance('deploy_turret', true));
    finishFoundry(node);
  });
  document.getElementById('anom-safe').addEventListener('click', () => {
    run.scrap += 30;
    run.hp = Math.min(run.maxHp, run.hp + 4);
    finishFoundry(node);
  });
  document.getElementById('anom-emp').addEventListener('click', () => {
    run.deck.push(createCardInstance('emp_burst', false));
    finishFoundry(node);
  });
}

// --- TACTICAL COMBAT ---
function startCombatEncounter(node) {
  selectedCardUid = null;
  hoveredTile = null;
  combat = new CombatEngine({
    deck: run.deck,
    relics: run.relics,
    playerHp: run.hp,
    playerMaxHp: run.maxHp,
    encounterType: node.type,
    depth: node.col,
    rng,
    onFx(type, payload) {
      renderer.pushFx(type, payload);
      if (type === 'move') audio.playMove();
      else if (type === 'damage' || type === 'slam') audio.playImpact();
      else if (type === 'arcChain' || type === 'beam') audio.playArc();
      else if (type === 'shield' || type === 'heal') audio.playShield();
      else if (type === 'chasmKill') audio.playChasmKill();
    },
  });

  combatNodeLabel.textContent = `${NODE_META[node.type].label.toUpperCase()} · DEPTH ${node.col + 1}`;
  showScreen('combat');
  syncCombatUI();
}

function getSelectedCard() {
  if (!combat || !selectedCardUid) return null;
  return combat.hand.find((c) => c.uid === selectedCardUid) || null;
}

function syncCombatUI() {
  if (!combat) return;
  syncRunBar();
  combatTurnBadge.textContent = `TURN ${combat.turn}`;
  combatEnergyEl.textContent = String(combat.energy);
  combatMaxEnergyEl.textContent = String(combat.maxEnergy);
  pileDrawEl.textContent = String(combat.drawPile.length);
  pileDiscardEl.textContent = String(combat.discardPile.length);
  btnUndo.disabled = !combat.canUndo();

  // Render tactical log
  combatLogEl.innerHTML = combat.combatLog.map((line) => `<li>${line}</li>`).join('');

  // Render hand
  cardHandEl.innerHTML = '';
  combat.hand.forEach((card, idx) => {
    const affordable = combat.energy >= card.cost && combat.phase === 'player';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tactical-card';
    if (!affordable) btn.classList.add('disabled');
    if (card.uid === selectedCardUid) btn.classList.add('selected');
    btn.style.setProperty('--card-accent', card.color);
    btn.innerHTML = `
      <div class="card-top">
        <span class="card-cost">${card.cost}</span>
        <span class="card-cat">${card.category} [${idx + 1}]</span>
      </div>
      <h4>${card.name}</h4>
      <p>${card.description}</p>
    `;
    btn.addEventListener('click', () => {
      if (!affordable) return;
      audio.playCardSelect();
      if (card.targetType === 'self' && selectedCardUid === card.uid) {
        // Second click on self-cast card plays it immediately
        executeCardPlay(card.uid, combat.player.x, combat.player.y);
      } else {
        selectedCardUid = selectedCardUid === card.uid ? null : card.uid;
        syncCombatUI();
      }
    });
    cardHandEl.appendChild(btn);
  });

  if (combat.phase === 'victory') {
    handleCombatVictory();
  } else if (combat.phase === 'defeat') {
    handleCombatDefeat();
  }
}

function executeCardPlay(uid, tx, ty) {
  const ok = combat.playCard(uid, tx, ty);
  if (ok) {
    selectedCardUid = null;
    syncCombatUI();
  }
}

function handleCombatVictory() {
  audio.playVictory();
  run.hp = combat.player.hp;
  run.battlesWon += 1;
  const scrapReward = activeNode.type === 'boss' ? 80 : activeNode.type === 'elite' ? 45 : 22;
  run.scrap += scrapReward;
  markNodeCleared(activeNode);

  if (activeNode.type === 'boss') {
    localStorage.removeItem(SAVE_KEY);
    openModal(`
      <div class="badge">SECTOR 01 LIBERATED</div>
      <h2 style="margin:8px 0">CAMPAIGN VICTORY</h2>
      <p style="color:#94a3b8">
        You dismantled the <strong>Obsidian Colossus</strong> with <strong>${run.hp}/${run.maxHp}</strong> Hull remaining,
        <strong>${run.deck.length}</strong> tactical cards, and <strong>${run.relics.length}</strong> relics on seed <code>${run.seed}</code>.
      </p>
      <button id="btn-win-again" class="primary-btn" type="button">START NEW CAMPAIGN</button>
    `);
    document.getElementById('btn-win-again').addEventListener('click', () => {
      closeModal();
      combat = null;
      showScreen('title');
    });
    return;
  }

  // Pick 3 unique reward cards
  const pool = [...REWARD_POOL_IDS].sort(() => rng() - 0.5).slice(0, 3);
  const rewardCards = pool.map((id) => createCardInstance(id, activeNode.type === 'elite'));

  openModal(`
    <div class="badge">ENCOUNTER CLEARED · +${scrapReward} SCRAP</div>
    <h3>DRAFT A TACTICAL CARD</h3>
    <div class="modal-grid">
      ${rewardCards
        .map(
          (c, i) => `<button class="choice-box" data-pick="${i}" style="--accent:${c.color}">
            <small style="color:${c.color}">${c.category} · COST ${c.cost}</small>
            <h4>${c.name}</h4>
            <p>${c.description}</p>
          </button>`
        )
        .join('')}
    </div>
    <button id="btn-skip-card" class="secondary-btn" type="button">SKIP (+15 SCRAP)</button>
  `);

  modalCard.querySelectorAll('[data-pick]').forEach((el) => {
    el.addEventListener('click', () => {
      run.deck.push(rewardCards[Number(el.dataset.pick)]);
      saveRun();
      closeModal();
      combat = null;
      syncRunBar();
      renderSectorMap();
      showScreen('map');
    });
  });

  document.getElementById('btn-skip-card').addEventListener('click', () => {
    run.scrap += 15;
    saveRun();
    closeModal();
    combat = null;
    syncRunBar();
    renderSectorMap();
    showScreen('map');
  });
}

function handleCombatDefeat() {
  localStorage.removeItem(SAVE_KEY);
  openModal(`
    <div class="badge" style="color:#f43f5e;border-color:#f43f5e">HULL DESTROYED</div>
    <h2 style="margin:8px 0">SIGNAL TERMINATED</h2>
    <p style="color:#94a3b8">
      Vanguard-07 fell at Depth ${activeNode.col + 1} (${NODE_META[activeNode.type].label}).
      Retry seed <code>${run.seed}</code> or deploy on a new caldera map.
    </p>
    <button id="btn-defeat-title" class="primary-btn" type="button">RETURN TO COMMAND</button>
  `);
  document.getElementById('btn-defeat-title').addEventListener('click', () => {
    closeModal();
    combat = null;
    showScreen('title');
  });
}

// --- CANVAS POINTER EVENTS ---
function canvasPosFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * CANVAS_W,
    y: ((e.clientY - rect.top) / rect.height) * CANVAS_H,
  };
}

canvas.addEventListener('mousemove', (e) => {
  if (!combat) return;
  const p = canvasPosFromEvent(e);
  hoveredTile = renderer.screenToTile(p.x, p.y, combat);
  const selected = getSelectedCard();
  if (!hoveredTile) {
    tileInspector.textContent = selected
      ? `Selected ${selected.name} — Click a glowing blue tile to execute (Esc to cancel).`
      : 'Select a card below, or hover any tile to inspect terrain & enemy intents.';
    return;
  }
  const cell = combat.grid[hoveredTile.y][hoveredTile.x];
  const unit = combat.getUnitAt(hoveredTile.x, hoveredTile.y);
  const terrainDesc = {
    [TILE.NORMAL]: 'Basalt Deck',
    [TILE.ELEVATED]: 'Elevated (+1 DMG)',
    [TILE.CHASM]: 'Volcanic Chasm (Instant-Kill Push!)',
    [TILE.MAGMA]: 'Magma Pool (3 Burn DMG)',
    [TILE.WATER]: 'Conductive Water (Chains Arc DMG!)',
    [TILE.PYLON]: `Pylon Cover (HP ${cell.hp} · Crash +2 DMG)`,
  }[cell.type];

  if (unit) {
    const intentText = unit.intent ? ` · Intent: ${unit.intent.label}` : unit.stunned ? ' · STUNNED' : '';
    tileInspector.textContent = `[${hoveredTile.x},${hoveredTile.y}] ${unit.name} (${unit.hp}/${unit.maxHp} HP) on ${terrainDesc}${intentText}`;
  } else {
    tileInspector.textContent = `[${hoveredTile.x},${hoveredTile.y}] ${terrainDesc}`;
  }
});

canvas.addEventListener('click', (e) => {
  if (!combat || combat.phase !== 'player') return;
  const p = canvasPosFromEvent(e);
  const card = getSelectedCard();
  if (!card) {
    renderer.pushHint(p.x, p.y, 'SELECT A CARD BELOW FIRST', '#38bdf8');
    tileInspector.textContent = 'Click a card in your hand (or press 1–5), then click a glowing blue tile!';
    return;
  }
  // Self-cast cards execute immediately when clicking anywhere on the battlefield
  if (card.targetType === 'self') {
    executeCardPlay(card.uid, combat.player.x, combat.player.y);
    return;
  }
  const tile = renderer.screenToTile(p.x, p.y, combat);
  if (!tile) return;
  const valid = combat.getValidTargets(card);
  if (!valid.some((t) => t.x === tile.x && t.y === tile.y)) {
    renderer.pushHint(p.x, p.y, 'OUT OF RANGE — CLICK BLUE TILE', '#f97316');
    return;
  }
  executeCardPlay(card.uid, tile.x, tile.y);
});

// --- CONTROLS & MODALS ---
btnNewRun.addEventListener('click', startNewRun);
btnContinueRun.addEventListener('click', resumeSavedRun);

btnEndTurn.addEventListener('click', () => {
  if (!combat || combat.phase !== 'player') return;
  selectedCardUid = null;
  combat.endPlayerTurn();
  syncCombatUI();
});

btnUndo.addEventListener('click', () => {
  if (combat && combat.undoLastPlay()) {
    selectedCardUid = null;
    syncCombatUI();
  }
});

btnAbandon.addEventListener('click', () => {
  combat = null;
  selectedCardUid = null;
  closeModal();
  btnContinueRun.classList.toggle('hidden', !loadSavedRun());
  showScreen('title');
});

btnMute.addEventListener('click', () => {
  audio.init();
  const m = audio.toggleMute();
  btnMute.textContent = m ? 'SFX: OFF' : 'SFX: ON';
});

btnDeck.addEventListener('click', () => {
  if (!run) return;
  openModal(`
    <div class="badge">ACTIVE DECK (${run.deck.length} CARDS)</div>
    <h3>VANGUARD-07 TACTICAL LOADOUT</h3>
    <div class="modal-grid">
      ${run.deck
        .map(
          (c) => `<div class="choice-box" style="--accent:${c.color};cursor:default">
            <small style="color:${c.color}">${c.category} · COST ${c.cost}</small>
            <h4>${c.name}</h4>
            <p>${c.description}</p>
          </div>`
        )
        .join('')}
    </div>
    <button id="btn-close-modal" class="primary-btn" type="button">CLOSE</button>
  `);
  document.getElementById('btn-close-modal').addEventListener('click', closeModal);
});

btnCodex.addEventListener('click', () => {
  openModal(`
    <div class="badge">TACTICAL FIELD MANUAL</div>
    <h3>HOW TO MASTER ASHFALL PROTOCOL</h3>
    <div class="modal-grid">
      <div class="choice-box" style="--accent:#f97316;cursor:default">
        <h4>1. Read Red Telegraphs</h4>
        <p>Every enemy shows exactly where it will strike next turn. Push enemies off-axis, Stun them with Cryo Stasis, or leap out of danger.</p>
      </div>
      <div class="choice-box" style="--accent:#22d3ee;cursor:default">
        <h4>2. Abuse Terrain Physics</h4>
        <p>Push non-flying hostiles into dark Chasms for instant kills, slam them into Pylons for Crash damage, or zap Water pools with Arc Lance.</p>
      </div>
      <div class="choice-box" style="--accent:#34d399;cursor:default">
        <h4>3. Keyboard Shortcuts</h4>
        <p>Press <strong>1–8</strong> to select cards, click a glowing tile to execute (click self-cards twice to cast), and press <strong>E</strong> to End Turn.</p>
      </div>
    </div>
    <button id="btn-close-codex" class="primary-btn" type="button">GOT IT</button>
  `);
  document.getElementById('btn-close-codex').addEventListener('click', closeModal);
});

window.addEventListener('keydown', (e) => {
  if (!combat || combat.phase !== 'player' || !modalOverlay.classList.contains('hidden')) return;
  const k = e.key.toLowerCase();
  if (k >= '1' && k <= '8') {
    const card = combat.hand[Number(k) - 1];
    if (card && combat.energy >= card.cost) {
      audio.playCardSelect();
      selectedCardUid = selectedCardUid === card.uid ? null : card.uid;
      syncCombatUI();
    }
  } else if (k === 'escape') {
    selectedCardUid = null;
    syncCombatUI();
  } else if (k === 'e') {
    selectedCardUid = null;
    combat.endPlayerTurn();
    syncCombatUI();
  }
});

// Render loop
let lastTs = performance.now();
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  if (combat) {
    const card = getSelectedCard();
    const validTargets = card ? combat.getValidTargets(card) : [];
    const preview = card && hoveredTile ? combat.previewCardPlay(card, hoveredTile.x, hoveredTile.y) : null;
    renderer.render(dt, combat, { validTargets, hoveredTile, preview });
  }
  requestAnimationFrame(frame);
}

// Init
btnContinueRun.classList.toggle('hidden', !loadSavedRun());
showScreen('title');
requestAnimationFrame(frame);
