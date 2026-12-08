// Roguelite ship upgrade modules offered between waves.

export const UPGRADES = [
  {
    id: 'split_beam',
    name: 'Split-Beam Array',
    tag: 'OFFENSE',
    color: '#38bdf8',
    description: '+1 simultaneous plasma bolt per volley with tighter spread.',
    apply(player) {
      player.multiShot = Math.min(5, player.multiShot + 1);
    },
  },
  {
    id: 'rapid_capacitor',
    name: 'Overclock Capacitor',
    tag: 'OFFENSE',
    color: '#f59e0b',
    description: '+22% fire rate and +15% projectile velocity.',
    apply(player) {
      player.fireCooldown = Math.max(0.065, player.fireCooldown * 0.8);
      player.bulletSpeed = Math.min(1150, player.bulletSpeed * 1.15);
    },
  },
  {
    id: 'phase_echo',
    name: 'Phase Echo Core',
    tag: 'MOBILITY',
    color: '#c084fc',
    description: '-25% Phase Dash cooldown and dash leaves a damaging shockwave.',
    apply(player) {
      player.dashCooldown = Math.max(0.45, player.dashCooldown * 0.75);
      player.dashShockwave += 1;
    },
  },
  {
    id: 'rail_pierce',
    name: 'Railgun Slugs',
    tag: 'OFFENSE',
    color: '#fb7185',
    description: '+35% bolt damage and projectiles pierce +1 additional target.',
    apply(player) {
      player.damage = Math.round(player.damage * 1.35);
      player.pierce += 1;
    },
  },
  {
    id: 'aegis_hull',
    name: 'Aegis Nanite Hull',
    tag: 'SURVIVAL',
    color: '#34d399',
    description: '+25 Max Hull Integrity and immediately restore 40 Hull.',
    apply(player) {
      player.maxHp += 25;
      player.hp = Math.min(player.maxHp, player.hp + 40);
    },
  },
  {
    id: 'vampiric_siphon',
    name: 'Aether Siphon',
    tag: 'SURVIVAL',
    color: '#2dd4bf',
    description: 'Every 8th kill restores +4 Hull and extends combo timer by +1.2s.',
    apply(player) {
      player.siphonLevel += 1;
      player.comboDuration += 1.2;
    },
  },
  {
    id: 'ion_thrusters',
    name: 'Vector Thrusters',
    tag: 'MOBILITY',
    color: '#60a5fa',
    description: '+18% ship cruise speed and wider graze detection radius.',
    apply(player) {
      player.speed = Math.min(540, player.speed * 1.18);
      player.grazeRadius += 16;
    },
  },
  {
    id: 'nova_reactor',
    name: 'Cryo-Nova Reactor',
    tag: 'UTILITY',
    color: '#818cf8',
    description: 'Defeated enemies burst into 4 homing shard bolts.',
    apply(player) {
      player.shatterShards += 4;
    },
  },
];

export function pickUpgradeChoices(count = 3, rng = Math.random) {
  const pool = [...UPGRADES];
  const choices = [];
  while (choices.length < count && pool.length > 0) {
    const idx = Math.floor(rng() * pool.length);
    choices.push(pool.splice(idx, 1)[0]);
  }
  return choices;
}
