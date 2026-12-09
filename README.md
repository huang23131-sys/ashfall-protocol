# ASHFALL PROTOCOL

**Ashfall Protocol** is a **2.5D isometric tactical mech roguelike deckbuilder** for the web (inspired by *Into the Breach* and *Slay the Spire*), built with zero runtime dependencies using ES Modules, HTML5 Canvas, and procedural Web Audio synthesis.

## Play Live
Hosted statically via GitHub Pages:
`https://<your-github-username>.github.io/ashfall-protocol/`

## Key Systems (v0.7 Vertical Slice)
- **Branching Sector Overworld Map:** Seeded 6-depth DAG with Skirmishes, Elite encounters, Relic Vaults, Field Foundries (Repair / Card Overclock / Hull Reinforce), Anomaly Events, and the Sector Boss (**Obsidian Colossus**).
- **2.5D Isometric Grid & Environmental Physics:**
  - **Chasms:** Push non-flying enemies off ledges for instant kills.
  - **Pylons & Collisions:** Slam hostiles into walls, destructible Pylons, or each other for bonus Crash damage.
  - **Water Arc-Chaining:** Fire *Arc Lance* into conductive water pools to chain lightning to every connected enemy.
  - **Elevated High Ground & Magma Hazards:** +1 bonus damage from high ground; ignite tiles into burning Magma.
- **Enemy Intent Telegraphs & Hover Previews:** Every hostile displays its exact target tiles and damage before you act; hovering cards previews knockback trajectories, collision damage, and `CHASM KILL!` indicators.
- **16 Tactical Cards + Upgraded Variants & 8 Passive Relics** with 1x-per-turn Tactical Undo and `localStorage` campaign persistence.
- **Deterministic Headless Engine & Tests:** Simulation logic (`src/engine/`) is completely decoupled from rendering (`src/renderer/`) and verified with `node --test`.

## Run Locally
```bash
npm run dev
# Open http://localhost:8080
```

## Run Tests
```bash
npm test
```

## Roadmap
- Headless Monte Carlo balance simulator & automated AI playtest bot
- WebGL2 lighting & post-processing shader pipeline (magma bloom, dynamic shadows)
- Steam / Electron packaging & JSON custom-card modding SDK
- Daily seeded global leaderboards & EN/ZH/JA localization
