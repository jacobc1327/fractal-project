#!/bin/bash
# ============================================
# Fractal Genesis — GitHub Setup Script
# ============================================
# 
# BEFORE RUNNING THIS SCRIPT:
# 1. Create a new repo on GitHub called "fractal-genesis" 
#    (https://github.com/new — do NOT initialize with README)
# 2. Generate a Personal Access Token with 'repo' scope
# 3. Run this script from inside the fractal-genesis folder
#
# Usage:
#   cd fractal-genesis
#   chmod +x setup-github.sh
#   ./setup-github.sh
# ============================================

echo ""
echo "  FRACTAL GENESIS — GitHub Setup"
echo "  ==============================="
echo ""

# Check if git is initialized
if [ ! -d ".git" ]; then
  git init
  echo "✓ Git initialized"
fi

# Stage all files
git add -A
git commit -m "Initial commit: Fractal Genesis v0.1

- Landing page with animated fractal noise background
- Petri dish parameter configuration (geography, character, density, speed)
- Fractal terrain generation via Fractional Brownian Motion (fBm)
- 5 geography presets: archipelago, coastal, river valley, plains, mountainous
- Interactive seed placement on generated terrain
- L-system road network generation with terrain awareness
- Voronoi district tessellation with land-use coloring
- DLA building placement with density gradients
- Agent-based particle flow simulation
- Side panel with algorithm info, formulas, fractal dimension
- Timeline progress bar across all 5 stages
- Seeded PRNG for reproducible cities"

echo "✓ Files committed"
echo ""

# Set up remote
read -p "Paste your GitHub Personal Access Token: " TOKEN
echo ""

git remote remove origin 2>/dev/null
git remote add origin "https://${TOKEN}@github.com/jacobc1327/fractal-genesis.git"
git branch -M main
git push -u origin main

echo ""
echo "✓ Pushed to https://github.com/jacobc1327/fractal-genesis"
echo ""
echo "IMPORTANT: Revoke any tokens you shared in chat!"
echo "  GitHub → Settings → Developer settings → Personal access tokens → Delete"
echo ""
