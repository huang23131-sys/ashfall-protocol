import test from 'node:test';
import assert from 'node:assert/strict';
import { createCardInstance } from '../src/data/cards.js';
import { createRng, generateSectorMap, GRID_SIZE, TILE } from '../src/engine/mapGen.js';
import { CombatEngine } from '../src/engine/combat.js';

function emptyBoard() {
  return Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => ({ type: TILE.NORMAL, hp: 0 }))
  );
}

test('Seeded sector map generator is deterministic and ends at Boss', () => {
  const m1 = generateSectorMap(createRng('ASH-2026'));
  const m2 = generateSectorMap(createRng('ASH-2026'));
  assert.equal(m1.columns.length, 6);
  assert.equal(m1.columns[5][0].type, 'boss');
  assert.deepEqual(
    m1.nodes.map((n) => `${n.id}:${n.type}`),
    m2.nodes.map((n) => `${n.id}:${n.type}`)
  );
});

test('Seismic Ram pushes enemy into Chasm for instant kill and triggers Chasm Salvager relic', () => {
  const board = emptyBoard();
  board[4][4].type = TILE.CHASM;
  const ram = createCardInstance('seismic_ram');
  const engine = new CombatEngine({
    deck: [ram],
    relics: ['scrap_salvager'],
    board,
    customEnemies: ['bulwark'],
    rng: createRng('CHASM-TEST'),
  });

  engine.player.x = 2;
  engine.player.y = 4;
  engine.enemies[0].x = 3;
  engine.enemies[0].y = 4;
  engine.hand = [ram];

  const played = engine.playCard(ram.uid, 3, 4);
  assert.equal(played, true);
  assert.equal(engine.enemies.length, 0, 'Enemy pushed into chasm should die immediately');
  assert.equal(engine.player.shield, 4, 'Chasm Salvager relic should grant +4 Shield');
  assert.equal(engine.phase, 'victory');
});

test('Arc Lance chains across connected Water tiles and hits distant enemies', () => {
  const board = emptyBoard();
  board[4][3].type = TILE.WATER;
  board[4][4].type = TILE.WATER;
  board[4][5].type = TILE.WATER;
  const arc = createCardInstance('arc_lance');
  const engine = new CombatEngine({
    deck: [arc],
    relics: ['voltaic_coil'],
    board,
    customEnemies: ['bulwark', 'bulwark'],
    rng: createRng('ARC-TEST'),
  });

  engine.player.x = 2;
  engine.player.y = 4;
  engine.enemies[0].x = 3;
  engine.enemies[0].y = 4;
  engine.enemies[1].x = 5;
  engine.enemies[1].y = 4;
  const hpBefore = engine.enemies[1].hp;
  engine.hand = [arc];

  engine.playCard(arc.uid, 3, 4);
  assert.equal(engine.enemies[1].hp, hpBefore - 6, 'Second enemy on connected water should take 4 + 2 (Voltaic Coil) Arc dmg');
});

test('Cryo Stasis stuns enemy and cancels its telegraphed attack; Undo restores exact state', () => {
  const board = emptyBoard();
  const cryo = createCardInstance('cryo_stasis');
  const engine = new CombatEngine({
    deck: [cryo],
    board,
    customEnemies: ['stalker'],
    rng: createRng('CRYO-TEST'),
  });

  engine.player.x = 2;
  engine.player.y = 4;
  engine.enemies[0].x = 3;
  engine.enemies[0].y = 4;
  engine.planAllEnemyIntents();
  engine.hand = [cryo];

  const energyBefore = engine.energy;
  engine.playCard(cryo.uid, 3, 4);
  assert.equal(engine.enemies[0].stunned, true);
  assert.equal(engine.enemies[0].intent, null);
  assert.equal(engine.energy, energyBefore - 1);

  assert.equal(engine.undoLastPlay(), true);
  assert.equal(engine.energy, energyBefore);
  assert.equal(engine.enemies[0].stunned, false);
  assert.equal(engine.hand.length, 1);
});
