# Fractal Genesis

> *"Cities are not designed. They grow."*

An interactive web experience that grows a procedural city from raw fractal terrain through layered mathematical processes. Part simulation, part documentary, part data visualization.

![Fractal Genesis](https://img.shields.io/badge/status-in%20development-c4a265?style=flat-square)

## Overview

**Fractal Genesis** uses five distinct fractal/generative algorithms to simulate urban emergence:

1. **Terrain** — Fractional Brownian Motion (fBm) generates realistic landscapes with fractal coastlines
2. **Roads** — L-System grammars produce self-similar branching street networks
3. **Districts** — Voronoi tessellation partitions space into organic neighborhoods
4. **Buildings** — Diffusion-Limited Aggregation (DLA) clusters structures with natural density gradients
5. **Life** — Agent-based particle flow reveals the city's circulatory efficiency

Each stage is animated in real-time on a single canvas, with an explanatory side panel showing the active algorithm, mathematical formulas, fractal dimension metrics, and real-world parallels.

## Features

- **Configurable city DNA** — geography type, organic vs. ordered character, density, growth speed
- **Fractal terrain generation** — five geography presets (archipelago, coastal, river valley, plains, mountainous)
- **Interactive seed placement** — click on generated terrain to choose where your city begins
- **Real-time fractal dimension** — computed and displayed as the city grows
- **Seeded PRNG** — every city is reproducible from its seed

## Tech Stack

- **React 18** + **Vite** — app shell and UI
- **HTML5 Canvas** — all 2D rendering (terrain, roads, districts, buildings, agents)
- **Custom implementations** — Perlin noise, L-systems, Voronoi, DLA, agent simulation
- No external visualization libraries — everything is rendered from scratch

## Getting Started

```bash
# Clone the repo
git clone https://github.com/jacobc1327/fractal-genesis.git
cd fractal-genesis

# Install dependencies
npm install

# Run dev server
npm run dev
```

Open `http://localhost:5173` in your browser.

## The Mathematics

| Stage | Algorithm | Fractal Dimension |
|-------|-----------|------------------|
| Terrain | fBm: `f(x) = Σᵢ (1/2ⁱ)ᴴ · noise(2ⁱ · x)` | Coastline: ~1.2–1.5 |
| Roads | L-System: `A → A[+B][-B]A` | Network: ~1.4–1.8 |
| Districts | Voronoi: `V(pᵢ) = {x \| d(x,pᵢ) ≤ d(x,pⱼ)}` | Boundary: ~1.5–1.7 |
| Buildings | DLA: `P(stick) ∝ density(neighbors)` | Cluster: ~1.6–1.75 |
| Life | Agent flow: `v(e) = vₘₐₓ · (1 - ρ/ρₘₐₓ)` | — |

## Roadmap

- [ ] 3D reveal — camera tilt with building extrusion (Three.js)
- [ ] Sound design — generative ambient audio (Tone.js)
- [ ] City comparison mode — side-by-side parameter exploration
- [ ] Shareable seeds — URL-encoded city configurations
- [ ] Performance optimization — Web Workers for heavy computation

## License

MIT
