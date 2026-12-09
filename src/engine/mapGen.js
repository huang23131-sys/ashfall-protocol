// Seeded PRNG, branching overworld sector DAG generator, and 8x8 tactical terrain generator.

export function createRng(seedInput = 'ASH-2026') {
  let h = 2166136261 >>> 0;
  const str = String(seedInput);
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h || 123456789;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TILE = {
  NORMAL: 'normal',
  ELEVATED: 'elevated',
  CHASM: 'chasm',
  MAGMA: 'magma',
  WATER: 'water',
  PYLON: 'pylon',
};

export const GRID_SIZE = 8;

export function generateTacticalBoard(rng, difficulty = 1) {
  const grid = Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => ({ type: TILE.NORMAL, hp: 0 }))
  );

  // Place 1-2 water pools (2-3 connected tiles so Arc Lance chaining shines!)
  const poolCount = 1 + (rng() > 0.45 ? 1 : 0);
  for (let p = 0; p < poolCount; p++) {
    const cx = 2 + Math.floor(rng() * 4);
    const cy = 2 + Math.floor(rng() * 4);
    grid[cy][cx].type = TILE.WATER;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const d1 = dirs[Math.floor(rng() * dirs.length)];
    const d2 = dirs[Math.floor(rng() * dirs.length)];
    for (const [dx, dy] of [d1, d2]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx >= 1 && nx < GRID_SIZE - 1 && ny >= 1 && ny < GRID_SIZE - 1) {
        grid[ny][nx].type = TILE.WATER;
      }
    }
  }

  // Place Chasms (great for knockback instant-kills!)
  const chasmCount = 4 + Math.min(3, difficulty);
  for (let i = 0; i < chasmCount; i++) {
    const x = 1 + Math.floor(rng() * (GRID_SIZE - 2));
    const y = 1 + Math.floor(rng() * (GRID_SIZE - 2));
    if (grid[y][x].type === TILE.NORMAL && !(x <= 2 && y >= 5)) {
      grid[y][x].type = TILE.CHASM;
    }
  }

  // Place Magma tiles
  const magmaCount = 3 + Math.floor(rng() * 3);
  for (let i = 0; i < magmaCount; i++) {
    const x = 1 + Math.floor(rng() * (GRID_SIZE - 2));
    const y = 1 + Math.floor(rng() * (GRID_SIZE - 2));
    if (grid[y][x].type === TILE.NORMAL && !(x <= 2 && y >= 5)) {
      grid[y][x].type = TILE.MAGMA;
    }
  }

  // Place Elevated high-ground tiles
  const elevCount = 5 + Math.floor(rng() * 4);
  for (let i = 0; i < elevCount; i++) {
    const x = Math.floor(rng() * GRID_SIZE);
    const y = Math.floor(rng() * GRID_SIZE);
    if (grid[y][x].type === TILE.NORMAL) {
      grid[y][x].type = TILE.ELEVATED;
    }
  }

  // Place destructible Pylons (cover + collision damage bumpers)
  const pylonCount = 3 + Math.floor(rng() * 2);
  for (let i = 0; i < pylonCount; i++) {
    const x = 1 + Math.floor(rng() * (GRID_SIZE - 2));
    const y = 1 + Math.floor(rng() * (GRID_SIZE - 2));
    if (grid[y][x].type === TILE.NORMAL && !(x <= 2 && y >= 5)) {
      grid[y][x].type = TILE.PYLON;
      grid[y][x].hp = 4;
    }
  }

  // Ensure player spawn area (bottom-left quadrant) has clear normal/elevated tile
  grid[6][1].type = TILE.NORMAL;
  grid[6][2].type = TILE.ELEVATED;
  grid[5][1].type = TILE.NORMAL;

  return grid;
}

export function generateSectorMap(rng) {
  // 6 columns (Depth 0..5):
  // Col 0: 2 Skirmishes
  // Col 1: 3 nodes (Skirmish / Anomaly / Relic)
  // Col 2: 3 nodes (Elite / Foundry / Skirmish)
  // Col 3: 3 nodes (Skirmish / Relic / Anomaly)
  // Col 4: 2 nodes (Foundry / Elite)
  // Col 5: 1 Boss (Obsidian Colossus)
  const colSchemas = [
    ['skirmish', 'skirmish'],
    ['skirmish', 'anomaly', 'relic'],
    ['elite', 'foundry', 'skirmish'],
    ['skirmish', 'relic', 'anomaly'],
    ['foundry', 'elite'],
    ['boss'],
  ];

  const nodes = [];
  const columns = [];

  colSchemas.forEach((types, colIdx) => {
    const shuffled = [...types];
    if (colIdx > 0 && colIdx < 5) {
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
    }
    const colNodes = shuffled.map((type, rowIdx) => {
      const node = {
        id: `n_${colIdx}_${rowIdx}`,
        col: colIdx,
        row: rowIdx,
        rowCount: shuffled.length,
        type,
        next: [],
        cleared: false,
      };
      nodes.push(node);
      return node;
    });
    columns.push(colNodes);
  });

  // Connect columns cleanly with forward edges so every node is reachable and has >=1 outgoing path
  for (let c = 0; c < columns.length - 1; c++) {
    const cur = columns[c];
    const nxt = columns[c + 1];
    cur.forEach((node, idx) => {
      const targetIdx = Math.min(nxt.length - 1, Math.round((idx / Math.max(1, cur.length - 1)) * (nxt.length - 1)));
      node.next.push(nxt[targetIdx].id);
      if (nxt.length > 1 && rng() > 0.35) {
        const alt = targetIdx + (rng() > 0.5 ? 1 : -1);
        if (alt >= 0 && alt < nxt.length && !node.next.includes(nxt[alt].id)) {
          node.next.push(nxt[alt].id);
        }
      }
    });
    // Guarantee every node in nxt has at least 1 incoming edge
    nxt.forEach((target, tIdx) => {
      const hasIn = cur.some((n) => n.next.includes(target.id));
      if (!hasIn) {
        const from = cur[Math.min(cur.length - 1, tIdx)];
        from.next.push(target.id);
      }
    });
  }

  return { nodes, columns, currentNodeId: null };
}
