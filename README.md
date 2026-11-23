# 港式台牌計番器

A mobile-first Hong Kong mahjong fan calculator built with React, TypeScript, Vite and Tailwind CSS.

## Live website

[Open 港式台牌計番器](https://mj1125.kimi.page)

## Features

- Tile-button input with separate concealed hand, winning tile and exposed melds
- Automatic fan detection with alternative hand decompositions
- Exclusion and no-double-counting rules
- Manual fan additions with duplicate and contradiction prevention
- Editable fixed fan values, including separate open/concealed values
- Browser-local persistence, individual reset and full default restoration
- Full fan table and cash-award reference
- Unit tests for the scoring engine and manual-addition rules

Formula-based items such as dealer `2n+1` retain their formulas. Custom fan settings are stored only in the current browser; they do not sync between devices and are removed if browser data is cleared.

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

The default scoring rules are based on the user's uploaded `港式台牌番表Wfc.pdf`. The PDF itself and local environment files are not included in this repository.
