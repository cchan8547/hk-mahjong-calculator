# 港式台牌計番器

A mobile-first Hong Kong mahjong fan calculator built with React, TypeScript, Vite and Tailwind CSS.

## Features

- Tile-button input with separate concealed hand, winning tile and exposed melds
- Automatic fan detection with alternative hand decompositions
- Exclusion and no-double-counting rules
- Manual fan additions with duplicate and contradiction prevention
- Full fan table and cash-award reference
- Unit tests for the scoring engine and manual-addition rules

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Checks

```bash
npm run check
npm test
npm run build
```

## Rules source

The scoring rules are based on the user's uploaded `港式台牌番表Wfc.pdf`. The PDF itself and local environment files are not included in this repository.
