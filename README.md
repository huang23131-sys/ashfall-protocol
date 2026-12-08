# AETHER DRIFT

**Aether Drift** is an indie roguelite orbital arena survival game built for the web with HTML5 Canvas, procedural Web Audio synthesis, and zero runtime dependencies.

## Play Live
Once GitHub Pages is enabled, play directly in your browser at:
`https://<your-github-username>.github.io/aether-drift/`

## Core Features
- **Phase Slice Combat:** Dash (`Space` / `Shift`) through incoming plasma bolts to vaporize projectiles, gain invulnerability frames, and spike your combo multiplier.
- **Escalating Waves & Sector Bosses:** 4 distinct enemy archetypes (*Drifters*, *Orbiters*, *Lancers* with laser sightlines, and *Dreadnought Core* bosses every 3 waves).
- **Roguelite Module Draft:** Choose 1 of 3 stackable ship upgrades after every sector (*Split-Beam Array*, *Phase Echo Core*, *Railgun Slugs*, *Cryo-Nova Reactor*, and more).
- **Procedural Web Audio Engine:** Real-time synthesized sound effects with dynamic combo pitch scaling — no external audio files required.
- **Headless Simulation Tests:** Core game loop is decoupled from rendering and verified with `node --test`.

## Controls
| Action | Input |
|---|---|
| Move | `WASD` or Arrow Keys |
| Aim & Fire | Mouse (Auto-Fire enabled by default) |
| Phase Dash | `Space` or `Shift` |
| Upgrade Select | Click card or press `1` / `2` / `3` |
| Pause | `P` or `Esc` |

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
- WebGL2 post-processing shader pipeline (bloom, hitstop chromatic aberration, instanced particles)
- Headless balance & automated playtesting bot for wave difficulty tuning
- Daily seeded runs & global leaderboard backend
- Dual-stick gamepad, mobile touch controls, and multi-language localization
