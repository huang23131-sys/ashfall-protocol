// Passive relics collected from Relic Vaults, Elites, and Anomaly Events.

export const RELIC_DB = {
  hydraulic_pistons: {
    id: 'hydraulic_pistons',
    name: 'Hydraulic Pistons',
    icon: '⚙',
    color: '#f97316',
    description: 'All Push/Pull collision impacts deal +2 bonus damage.',
  },
  voltaic_coil: {
    id: 'voltaic_coil',
    name: 'Voltaic Coil',
    icon: '⚡',
    color: '#22d3ee',
    description: 'Arc cards deal +2 bonus damage (including Water chain jumps).',
  },
  scrap_salvager: {
    id: 'scrap_salvager',
    name: 'Chasm Salvager',
    icon: '◈',
    color: '#34d399',
    description: 'Gain +4 Shield whenever an enemy is knocked into a Chasm.',
  },
  capacitor_bank: {
    id: 'capacitor_bank',
    name: 'Capacitor Bank',
    icon: '▲',
    color: '#eab308',
    description: 'Start Turn 1 of every combat with +1 bonus Energy.',
  },
  kinetic_recycler: {
    id: 'kinetic_recycler',
    name: 'Kinetic Recycler',
    icon: '↻',
    color: '#a855f7',
    description: 'The first time you Push or Pull an enemy each turn, draw 1 card.',
  },
  reactive_core: {
    id: 'reactive_core',
    name: 'Ashfall Core',
    icon: '✦',
    color: '#f43f5e',
    description: 'Start every combat with +4 Shield and immunity to Magma burn.',
  },
  high_ground_optics: {
    id: 'high_ground_optics',
    name: 'Ballistic Optics',
    icon: '◎',
    color: '#38bdf8',
    description: 'Attacking from Elevated terrain grants +2 bonus damage instead of +1.',
  },
  nano_hull_weave: {
    id: 'nano_hull_weave',
    name: 'Nano-Hull Weave',
    icon: '✚',
    color: '#2dd4bf',
    description: 'Restore +4 Hull HP after winning any combat encounter.',
  },
};

export const RELIC_IDS = Object.keys(RELIC_DB);
