// Enemy archetypes & sector boss definitions.

export const ENEMY_DB = {
  stalker: {
    id: 'stalker',
    name: 'Ash Stalker',
    hp: 9,
    moveRange: 3,
    attackDamage: 5,
    attackType: 'melee',
    color: '#f97316',
    accent: '#fed7aa',
    desc: 'Agile melee hunter. Telegraphs a 5 DMG strike on an adjacent tile.',
  },
  artillery: {
    id: 'artillery',
    name: 'Cinder Mortar',
    hp: 8,
    moveRange: 2,
    attackDamage: 5,
    attackType: 'lob',
    range: 4,
    color: '#ef4444',
    accent: '#fecaca',
    desc: 'Lobs explosive shells from afar. Push it or step out of the red blast zone!',
  },
  bulwark: {
    id: 'bulwark',
    name: 'Iron Bulwark',
    hp: 13,
    moveRange: 2,
    attackDamage: 4,
    attackType: 'melee_push',
    color: '#eab308',
    accent: '#fef08a',
    desc: 'Heavy armored frame. Strikes for 4 DMG and PUSHES your mech 1 tile.',
  },
  volt_wasp: {
    id: 'volt_wasp',
    name: 'Volt Wasp',
    hp: 7,
    moveRange: 4,
    attackDamage: 4,
    attackType: 'beam',
    range: 4,
    flying: true,
    color: '#a855f7',
    accent: '#e9d5ff',
    desc: 'Hovering unit (ignores Chasms/Magma). Fires a 4 DMG line beam.',
  },
  boss_colossus: {
    id: 'boss_colossus',
    name: 'Obsidian Colossus',
    hp: 34,
    moveRange: 2,
    attackDamage: 7,
    attackType: 'boss_cross',
    range: 3,
    isBoss: true,
    color: '#f43f5e',
    accent: '#fda4af',
    desc: 'Sector Boss. Telegraphs massive cross-beam eruptions and summons Ash Stalkers below 50% HP.',
  },
};

export const ENCOUNTER_TEMPLATES = {
  skirmish_early: [
    ['stalker', 'stalker', 'artillery'],
    ['stalker', 'bulwark', 'volt_wasp'],
    ['artillery', 'artillery', 'stalker'],
  ],
  skirmish_mid: [
    ['stalker', 'bulwark', 'artillery', 'volt_wasp'],
    ['bulwark', 'bulwark', 'artillery'],
    ['volt_wasp', 'volt_wasp', 'stalker', 'artillery'],
  ],
  elite: [
    ['bulwark', 'bulwark', 'artillery', 'volt_wasp'],
    ['stalker', 'stalker', 'bulwark', 'artillery', 'volt_wasp'],
  ],
  boss: [
    ['boss_colossus', 'stalker', 'artillery'],
  ],
};
