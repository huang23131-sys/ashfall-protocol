import test from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../src/engine.js';
import { UPGRADES, pickUpgradeChoices } from '../src/upgrades.js';

test('GameEngine starts in title state and launches into Wave 1', () => {
  const engine = new GameEngine({ rng: () => 0.2 });
  assert.equal(engine.state, 'title');

  engine.startGame();
  assert.equal(engine.state, 'playing');
  assert.equal(engine.wave, 1);
  assert.ok(engine.spawnQueue.length > 0, 'Wave 1 should queue enemies');
});

test('Phase Dash grants temporary invulnerability and slices enemy bullets', () => {
  const engine = new GameEngine({ rng: () => 0.5 });
  engine.startGame();
  engine.spawnQueue = [];
  engine.enemies = [];

  // Place an enemy bullet right next to the player
  engine.enemyBullets.push({
    x: engine.player.x + 15,
    y: engine.player.y,
    vx: 0,
    vy: 0,
    radius: 5,
    color: '#c084fc',
    grazed: false,
    life: 2,
  });

  engine.input.dashQueued = true;
  engine.update(0.016);

  assert.ok(engine.player.invulnTimer > 0, 'Player should be invulnerable during Phase Dash');
  assert.equal(engine.player.hp, engine.player.maxHp, 'Player should take no damage while dashing');
  assert.equal(engine.enemyBullets.length, 0, 'Phase Dash should slice nearby enemy bullets');
  assert.ok(engine.grazes >= 1, 'Phase slicing should increment graze count');
});

test('Clearing a wave transitions to upgrade draft and applies selected module', () => {
  const engine = new GameEngine({ rng: () => 0.1 });
  engine.startGame();
  engine.spawnQueue = [];
  engine.enemies = [];

  engine.update(0.016);
  assert.equal(engine.state, 'upgrade');
  assert.equal(engine.upgradeChoices.length, 3);

  const chosen = engine.upgradeChoices[0];
  const applied = engine.selectUpgrade(chosen.id);
  assert.equal(applied, true);
  assert.equal(engine.state, 'playing');
  assert.equal(engine.wave, 2);
  assert.ok(engine.appliedUpgrades.includes(chosen.name));
});

test('pickUpgradeChoices returns unique upgrades', () => {
  const choices = pickUpgradeChoices(3);
  assert.equal(choices.length, 3);
  const ids = new Set(choices.map((c) => c.id));
  assert.equal(ids.size, 3);
  assert.ok(UPGRADES.length >= 8);
});
