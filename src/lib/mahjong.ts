// 港式台牌自動判番引擎
// 規則依據「港式台牌番表Wfc」；常見牌型自動判，特殊時態番種由用家手動補加。
// 多種拆解時取總番最高（疑點利益歸食糊者）。

import { applyAutoFanOverrides, type FanOverrides } from '@/data/fans';

export type Tile = number; // 0-8 筒, 9-17 索, 18-26 萬, 27東 28南 29西 30北 31中 32發 33白

export interface Meld {
  type: 'pong' | 'chow' | 'ming' | 'an'; // 碰 / 上 / 明槓 / 暗槓
  tiles: Tile[];
}

export interface HandInput {
  hand: Tile[]; // 手牌（唔包含食糊嗰張）
  winTile: Tile | null;
  melds: Meld[];
  zimo: boolean;
  dealer: boolean;
  dealerStreak: number; // 冧莊 n
  roundWind: number; // 0東 1南 2西 3北
  seatWind: number;
  zhengFlowers: number; // 正花數
  lanFlowers: number; // 爛花數
  hasBothFlowerSeries?: boolean; // 是否同時有四季（春夏秋冬）及四君子（梅蘭竹菊），用於七門齊
}

export interface FanResult {
  id: string;
  name: string;
  fan: number;
  note?: string;
}

export interface DecompSetView {
  kind: 'seq' | 'tri' | 'special';
  tiles: Tile[];
  exposed: boolean;
  gang: boolean;
  label: string;
}

export interface DecompView {
  sets: DecompSetView[];
  pair: Tile[];
  winTile: Tile;
}

export interface CalcResult {
  ok: boolean;
  error?: string;
  items: FanResult[];
  total: number;
  decomp?: DecompView;
  waitingTiles?: Tile[];
}

export interface WaitOption {
  tile: Tile;
  zimoTotal: number;
  discardTotal: number;
  currentTotal: number;
  items: FanResult[];
}

interface SetInfo {
  kind: 'seq' | 'tri';
  tiles: Tile[]; // seq 已排序；tri 三或四張（槓）
  exposed: boolean; // 嚟自副露（碰/上/明槓）
  gang: boolean;
}

interface Decomp {
  sets: SetInfo[]; // 全副牌（副露＋手牌拆解）
  pair: Tile;
  winInPair: boolean;
  winInTri: boolean; // 食糊張落入某個暗刻子
}

const WINDS = ['東', '南', '西', '北'];
const ORPHAN_TILES: Tile[] = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
const SUIT_PERMS: [number, number, number][] = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];

export const tileName = (t: Tile): string => {
  if (t < 9) return `${t + 1}筒`;
  if (t < 18) return `${t - 8}索`;
  if (t < 27) return `${t - 17}萬`;
  return ['東', '南', '西', '北', '中', '發', '白'][t - 27];
};
const suit = (t: Tile) => (t < 27 ? Math.floor(t / 9) : -1);
const num = (t: Tile) => (t < 27 ? (t % 9) + 1 : 0);
const isHonor = (t: Tile) => t >= 27;
const isWind = (t: Tile) => t >= 27 && t <= 30;
const isDragon = (t: Tile) => t >= 31;
const isTerminal = (t: Tile) => !isHonor(t) && (num(t) === 1 || num(t) === 9);
const isOrphan = (t: Tile) => isHonor(t) || isTerminal(t);

// ---------- 手牌拆解 ----------
function decomposeConcealed(
  counts: number[],
  setsNeeded: number,
  winTile: Tile
): Decomp[] {
  const results: Decomp[] = [];
  const sets: { kind: 'seq' | 'tri'; tiles: Tile[] }[] = [];
  let pairTile = -1;

  function walk(c: number[], left: number) {
    if (left === 0) {
      for (let p = 0; p < 34; p++) {
        if (pairTile === -1 && c[p] >= 2) {
          results.push({
            sets: sets.map((s) => ({ ...s, exposed: false, gang: false })),
            pair: p,
            winInPair: p === winTile,
            winInTri: sets.some((s) => s.kind === 'tri' && s.tiles[0] === winTile),
          });
        } else if (pairTile !== -1 && c.every((v) => v === 0)) {
          results.push({
            sets: sets.map((s) => ({ ...s, exposed: false, gang: false })),
            pair: pairTile,
            winInPair: pairTile === winTile,
            winInTri: sets.some((s) => s.kind === 'tri' && s.tiles[0] === winTile),
          });
          break;
        }
      }
      return;
    }
    let t = 0;
    while (t < 34 && c[t] === 0) t++;
    if (t >= 34) return;
    const snapshot = sets.length;
    if (pairTile === -1 && c[t] >= 2) {
      c[t] -= 2;
      pairTile = t;
      walk(c, left);
      pairTile = -1;
      c[t] += 2;
    }
    if (c[t] >= 3) {
      c[t] -= 3;
      sets.push({ kind: 'tri', tiles: [t, t, t] });
      walk(c, left - 1);
      sets.length = snapshot;
      c[t] += 3;
    }
    if (t < 27 && num(t) <= 7 && c[t + 1] > 0 && c[t + 2] > 0) {
      c[t]--;
      c[t + 1]--;
      c[t + 2]--;
      sets.push({ kind: 'seq', tiles: [t, t + 1, t + 2] });
      walk(c, left - 1);
      sets.length = snapshot;
      c[t]++;
      c[t + 1]++;
      c[t + 2]++;
    }
  }

  walk([...counts], setsNeeded);
  return results;
}

function hasAnyStandardDecomp(counts: number[], setsNeeded: number): boolean {
  if (setsNeeded < 0) return false;
  let found = false;
  let pairUsed = false;

  function walk(c: number[], left: number) {
    if (found) return;
    if (left === 0) {
      if (pairUsed) {
        if (c.every((v) => v === 0)) found = true;
      } else {
        for (let p = 0; p < 34; p++) {
          if (c[p] === 2) {
            found = true;
            break;
          }
        }
      }
      return;
    }
    let t = 0;
    while (t < 34 && c[t] === 0) t++;
    if (t >= 34) return;
    if (!pairUsed && c[t] >= 2) {
      c[t] -= 2;
      pairUsed = true;
      walk(c, left);
      pairUsed = false;
      c[t] += 2;
      if (found) return;
    }
    if (c[t] >= 3) {
      c[t] -= 3;
      walk(c, left - 1);
      c[t] += 3;
      if (found) return;
    }
    if (t < 27 && num(t) <= 7 && c[t + 1] > 0 && c[t + 2] > 0) {
      c[t]--;
      c[t + 1]--;
      c[t + 2]--;
      walk(c, left - 1);
      c[t]++;
      c[t + 1]++;
      c[t + 2]++;
    }
  }

  walk([...counts], setsNeeded);
  return found;
}

// ---------- 特殊牌型結構檢查 ----------
function isFourteenOrphansWithPair(counts: number[]): boolean {
  let sum = 0;
  for (let t = 0; t < 34; t++) {
    if (counts[t] === 0) continue;
    if (!isOrphan(t)) return false;
    sum += counts[t];
  }
  return sum === 14 && ORPHAN_TILES.every((k) => counts[k] >= 1 && counts[k] <= 2);
}

function isThirteenDistinctOrphans(counts: number[]): boolean {
  let sum = 0;
  for (let t = 0; t < 34; t++) sum += counts[t];
  return sum === 13 && ORPHAN_TILES.every((k) => counts[k] === 1);
}

function extractShiSanYaoSet(
  concealedTiles: Tile[],
  melds: Meld[]
): { extraSetTiles: Tile[]; extraKind: 'seq' | 'tri'; exposed: boolean; gang: boolean } | null {
  if (melds.length > 1) return null;
  if (melds.length === 1) {
    if (concealedTiles.length !== 14) return null;
    const c = new Array(34).fill(0);
    for (const t of concealedTiles) c[t]++;
    if (!isFourteenOrphansWithPair(c)) return null;
    const m = melds[0];
    return {
      extraSetTiles: [...m.tiles],
      extraKind: m.type === 'chow' ? 'seq' : 'tri',
      exposed: m.type !== 'an',
      gang: m.type === 'ming' || m.type === 'an',
    };
  }
  if (concealedTiles.length !== 17) return null;
  const c = new Array(34).fill(0);
  for (const t of concealedTiles) c[t]++;

  for (let t = 0; t < 34; t++) {
    if (c[t] >= 3) {
      c[t] -= 3;
      const ok = isFourteenOrphansWithPair(c);
      c[t] += 3;
      if (ok) return { extraSetTiles: [t, t, t], extraKind: 'tri', exposed: false, gang: false };
    }
    if (t < 27 && num(t) <= 7 && c[t] > 0 && c[t + 1] > 0 && c[t + 2] > 0) {
      c[t]--;
      c[t + 1]--;
      c[t + 2]--;
      const ok = isFourteenOrphansWithPair(c);
      c[t]++;
      c[t + 1]++;
      c[t + 2]++;
      if (ok) return { extraSetTiles: [t, t + 1, t + 2], extraKind: 'seq', exposed: false, gang: false };
    }
  }
  return null;
}

function isShiSanYao13WayWait(handBeforeWin: Tile[], melds: Meld[]): boolean {
  if (melds.length > 1) return false;
  if (melds.length === 1) {
    if (handBeforeWin.length !== 13) return false;
    const c = new Array(34).fill(0);
    for (const t of handBeforeWin) c[t]++;
    return isThirteenDistinctOrphans(c);
  }
  if (handBeforeWin.length !== 16) return false;
  const c = new Array(34).fill(0);
  for (const t of handBeforeWin) c[t]++;
  for (let t = 0; t < 34; t++) {
    if (c[t] >= 3) {
      c[t] -= 3;
      const ok = isThirteenDistinctOrphans(c);
      c[t] += 3;
      if (ok) return true;
    }
    if (t < 27 && num(t) <= 7 && c[t] > 0 && c[t + 1] > 0 && c[t + 2] > 0) {
      c[t]--;
      c[t + 1]--;
      c[t + 2]--;
      const ok = isThirteenDistinctOrphans(c);
      c[t]++;
      c[t + 1]++;
      c[t + 2]++;
      if (ok) return true;
    }
  }
  return false;
}

function checkLiGuCounts(all: Tile[]): Record<number, number> | null {
  if (all.length !== 17) return null;
  const cnt: Record<number, number> = {};
  for (const t of all) cnt[t] = (cnt[t] || 0) + 1;
  const counts = Object.values(cnt);
  const pairs = counts.filter((c) => c === 2).length;
  const tris = counts.filter((c) => c === 3).length;
  if (pairs !== 7 || tris !== 1 || counts.length !== 8) return null;
  return cnt;
}

function checkShiLiuCounts(all: Tile[]): { cnt: Record<number, number>; hasMixedDragon: boolean } | null {
  if (all.length !== 17) return null;
  const cnt: Record<number, number> = {};
  for (const t of all) cnt[t] = (cnt[t] || 0) + 1;
  const kinds = Object.keys(cnt).map(Number);
  if (kinds.length !== 16) return null;
  const counts = Object.values(cnt);
  if (counts.filter((c) => c === 2).length !== 1 || counts.filter((c) => c === 1).length !== 15) return null;

  for (let h = 27; h <= 33; h++) {
    if (!cnt[h]) return null;
  }
  const allNums = new Set<number>();
  for (const su of [0, 1, 2]) {
    const ns = kinds
      .filter((t) => suit(t) === su)
      .map(num)
      .sort((a, b) => a - b);
    if (ns.length !== 3) return null;
    if (ns[1] - ns[0] < 3 || ns[2] - ns[1] < 3) return null;
    for (const n of ns) allNums.add(n);
  }
  return { cnt, hasMixedDragon: allNums.size === 9 };
}

export function findWaitingTiles(handBeforeWin: Tile[], melds: Meld[]): Tile[] {
  if (melds.length > 5) return [];
  const meldTiles = melds.reduce((s, m) => s + m.tiles.length, 0);
  const gangCount = melds.filter((m) => m.type === 'ming' || m.type === 'an').length;
  if (handBeforeWin.length + 1 + meldTiles !== 17 + gangCount) return [];

  const baseUsed = new Array(34).fill(0);
  for (const t of handBeforeWin) baseUsed[t]++;
  for (const m of melds) for (const t of m.tiles) baseUsed[t]++;
  if (baseUsed.some((c) => c > 4)) return [];

  const handCounts = new Array(34).fill(0);
  for (const t of handBeforeWin) handCounts[t]++;

  const waits: Tile[] = [];
  const setsNeeded = 5 - melds.length;
  for (let cand = 0; cand < 34; cand++) {
    if (baseUsed[cand] >= 4) continue;
    const concealed = [...handBeforeWin, cand];
    if (
      extractShiSanYaoSet(concealed, melds) !== null ||
      (melds.length === 0 && (checkLiGuCounts(concealed) !== null || checkShiLiuCounts(concealed) !== null))
    ) {
      waits.push(cand);
      continue;
    }
    handCounts[cand]++;
    const ok = hasAnyStandardDecomp(handCounts, setsNeeded);
    handCounts[cand]--;
    if (ok) waits.push(cand);
  }
  return waits;
}

export function previewWaits(
  inputWithoutWin: Omit<HandInput, 'winTile'>,
  overrides: FanOverrides = {}
): WaitOption[] {
  const waits = findWaitingTiles(inputWithoutWin.hand, inputWithoutWin.melds);
  return waits.map((tile) => {
    const zimoRes = calculateFan({ ...inputWithoutWin, winTile: tile, zimo: true }, overrides);
    const discardRes = calculateFan({ ...inputWithoutWin, winTile: tile, zimo: false }, overrides);
    const activeRes = inputWithoutWin.zimo ? zimoRes : discardRes;
    return {
      tile,
      zimoTotal: zimoRes.total,
      discardTotal: discardRes.total,
      currentTotal: activeRes.total,
      items: activeRes.items,
    };
  });
}

// ---------- 評分 ----------
interface Ctx {
  input: HandInput;
  waitingTiles: Tile[];
}

function add(items: FanResult[], id: string, name: string, fan: number, note?: string) {
  if (fan > 0) items.push({ id, name, fan, note });
}
function remove(items: FanResult[], ...ids: string[]) {
  return items.filter((i) => !ids.includes(i.id));
}
function has(items: FanResult[], id: string) {
  return items.some((i) => id === i.id);
}

function detectMixedLianKe(
  tris: SetInfo[],
  pair: Tile
): { id: string; name: string; fan: number; minN: number; maxN: number } | null {
  const suitsByNum: Record<number, Set<number>> = {};
  for (const s of tris) {
    const t = s.tiles[0];
    if (isHonor(t)) continue;
    (suitsByNum[num(t)] ||= new Set()).add(suit(t));
  }

  const spansAllThreeSuits = (nums: number[], extraSuit?: number): boolean => {
    function dfs(idx: number, mask: number): boolean {
      if (idx === nums.length) return mask === 0b111;
      const set = suitsByNum[nums[idx]];
      if (!set) return false;
      for (const su of set) {
        if (dfs(idx + 1, mask | (1 << su))) return true;
      }
      return false;
    }
    const initMask = extraSuit !== undefined && extraSuit >= 0 ? 1 << extraSuit : 0;
    return dfs(0, initMask);
  };

  const candidates: { id: string; name: string; fan: number; minN: number; maxN: number }[] = [];
  for (let start = 1; start <= 9; start++) {
    const chain: number[] = [];
    for (let n = start; n <= 9 && suitsByNum[n]?.size; n++) {
      chain.push(n);
      const len = chain.length;
      if (len >= 3 && spansAllThreeSuits(chain)) {
        if (len === 5) candidates.push({ id: 'dwzlk5', name: '大五雜連刻', fan: 50, minN: start, maxN: n });
        else if (len === 4) candidates.push({ id: 'dszlk4', name: '大四雜連刻', fan: 20, minN: start, maxN: n });
        else if (len === 3) candidates.push({ id: 'dszlk', name: '大三雜連刻', fan: 10, minN: start, maxN: n });
      }
      if (!isHonor(pair) && (num(pair) === start - 1 || num(pair) === n + 1)) {
        const minN = Math.min(start, num(pair));
        const maxN = Math.max(n, num(pair));
        if (len >= 2 && spansAllThreeSuits(chain, suit(pair))) {
          if (len === 5) candidates.push({ id: 'liuzlk', name: '六雜連刻', fan: 80, minN, maxN });
          else if (len === 4) candidates.push({ id: 'xwzlk5', name: '小五雜連刻', fan: 30, minN, maxN });
          else if (len === 3) candidates.push({ id: 'xszlk4', name: '小四雜連刻', fan: 15, minN, maxN });
          else if (len === 2) candidates.push({ id: 'xszlk', name: '小三雜連刻', fan: 5, minN, maxN });
        }
      }
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.fan - a.fan);
  return candidates[0];
}

function scoreDecomp(d: Decomp, ctx: Ctx): FanResult[] {
  const { input, waitingTiles } = ctx;
  let items: FanResult[] = [];
  const sets = d.sets;
  const seqs = sets.filter((s) => s.kind === 'seq');
  const tris = sets.filter((s) => s.kind === 'tri');
  const pair = d.pair;
  const allSetsTiles = sets.flatMap((s) => s.tiles);
  const all = [...allSetsTiles, pair, pair];
  const honors = all.filter(isHonor);
  const suitedTiles = all.filter((t) => !isHonor(t));
  const suitsPresent = new Set(suitedTiles.map(suit));
  const menqing = input.melds.every((m) => m.type === 'an');
  const exposedMelds = input.melds.filter((m) => m.type !== 'an').length;
  const gangs = sets.filter((s) => s.gang);
  const allTri = tris.length === 5;
  const allSeq = seqs.length === 5;
  const allConcealed = (ss: SetInfo[]) => ss.every((s) => !s.exposed);

  // ---- 字一色 / 一色 ----
  if (suitedTiles.length === 0) {
    add(items, 'ziyise', '字一色', 100);
  } else if (suitsPresent.size === 1) {
    if (honors.length > 0) add(items, 'hunyise', '混一色', 40);
    else add(items, 'qingyise', '清一色', 100);
  }

  // ---- 對對 / 平糊 ----
  if (allTri) {
    add(items, 'ddh', '對對糊', 40);
    if (menqing && gangs.length === 0) add(items, 'kkh', '坎坎胡', 120);
  }
  if (allSeq) {
    add(items, 'pinghu', '平糊', 5);
    if (honors.length === 0 && input.zhengFlowers + input.lanFlowers === 0) {
      add(items, 'wzfdph', '無字花大平糊', 15);
    }
  }

  // ---- 么九系列（字一色 suitedTiles 為空，唔可以誤觸發混么九） ----
  const everyGroupHas = (pred: (t: Tile) => boolean) =>
    sets.every((s) => s.tiles.some(pred)) && pred(pair);
  if (allTri && honors.length > 0 && suitedTiles.length > 0 && suitedTiles.every(isTerminal)) {
    add(items, 'hunyy', '混么九（花么）', 60);
  }
  if (allTri && honors.length === 0 && suitedTiles.length > 0 && suitedTiles.every(isTerminal)) {
    add(items, 'qingyy', '清么九', 120);
  }
  if (!has(items, 'hunyy') && !has(items, 'qingyy') && !has(items, 'ziyise')) {
    if (honors.length === 0 && everyGroupHas(isTerminal)) {
      add(items, 'chunquandai', '純全帶么', 60);
    } else if (honors.length > 0 && everyGroupHas(isOrphan)) {
      add(items, 'hunquandai', '混全帶么', 30);
    }
  }
  if (honors.length === 0 && suitedTiles.length > 0 && suitedTiles.every((t) => !isTerminal(t))) {
    add(items, 'duanyao', '斷么九', 5);
  }
  if (honors.length === 0 && suitedTiles.length > 0 && suitedTiles.every((t) => num(t) !== 5)) {
    add(items, 'quewu', '缺五', 5);
  }

  // ---- 番子 ----
  const windTris = tris.filter((s) => isWind(s.tiles[0]));
  const dragonTris = tris.filter((s) => isDragon(s.tiles[0]));
  const windNums = windTris.map((s) => s.tiles[0] - 27);
  if (windTris.length === 4) add(items, 'dasixi', '大四喜', 100);
  else if (windTris.length === 3 && isWind(pair)) add(items, 'xiaosixi', '小四喜', 80);
  else if (windTris.length === 3) add(items, 'dasanfeng', '大三風', 40);
  else if (windTris.length === 2 && isWind(pair)) add(items, 'xiaosanfeng', '小三風', 20);
  else {
    for (const w of new Set(windNums)) {
      add(items, `feng${w}`, `風牌（${WINDS[w]}）`, 1);
      if (w === input.roundWind) add(items, `zhengfeng${w}`, `正風（${WINDS[w]}）`, 1);
      if (w === input.seatWind) add(items, `zhengwei${w}`, `正位（${WINDS[w]}）`, 1);
    }
  }
  if (dragonTris.length === 3) add(items, 'dasanyuan', '大三元', 60);
  else if (dragonTris.length === 2 && isDragon(pair)) add(items, 'xiaosanyuan', '小三元', 30);
  else {
    for (const s of dragonTris) {
      add(items, `sy${s.tiles[0]}`, `三元牌（${tileName(s.tiles[0])}）`, 2);
    }
  }

  // ---- 刻子系列 ----
  const triNumsBySuit: Record<number, number[]> = {};
  for (const s of tris) {
    const t = s.tiles[0];
    if (isHonor(t)) continue;
    (triNumsBySuit[suit(t)] ||= []).push(num(t));
  }
  // 老少刻
  for (const su of [0, 1, 2]) {
    const ns = triNumsBySuit[su] || [];
    if (ns.includes(1) && ns.includes(9)) {
      add(items, `laoshaoke${su}`, `老少刻（${['筒', '索', '萬'][su]}）`, 5);
    }
  }
  // 同刻 & 全兄弟
  const triByNum: Record<number, Set<number>> = {};
  for (const s of tris) {
    const t = s.tiles[0];
    if (isHonor(t)) continue;
    (triByNum[num(t)] ||= new Set()).add(suit(t));
  }
  let dstkCount = 0;
  let xstkCount = 0;
  for (const nStr of Object.keys(triByNum)) {
    const n = Number(nStr);
    const suitSet = triByNum[n];
    if (suitSet.size >= 3) {
      add(items, `dstk${n}`, `大三色同刻（${n}）`, 30);
      dstkCount++;
    } else if (suitSet.size === 2 && !isHonor(pair) && num(pair) === n && !suitSet.has(suit(pair))) {
      add(items, `xstk${n}`, `小三色同刻（${n}）`, 15);
      xstkCount++;
    } else if (suitSet.size === 2) {
      add(items, `stk${n}`, `雙同刻（${n}）`, 5);
    }
  }
  if (allTri && honors.length === 0 && dstkCount === 1 && xstkCount === 1) {
    items = items.filter((i) => !i.id.startsWith('dstk') && !i.id.startsWith('xstk') && !i.id.startsWith('stk'));
    add(items, 'quanxiongdi', '全兄弟', 80);
  }

  // 連刻（同款花色數字相連，眼可延伸）
  const sameSuitLianKeRanges: { id: string; fan: number; minN: number; maxN: number }[] = [];
  for (const su of [0, 1, 2]) {
    const ns = [...new Set(triNumsBySuit[su] || [])].sort((a, b) => a - b);
    let best: number[] = [];
    let cur: number[] = [];
    for (const n of ns) {
      if (cur.length && n === cur[cur.length - 1] + 1) cur.push(n);
      else {
        if (cur.length > best.length) best = cur;
        cur = [n];
      }
    }
    if (cur.length > best.length) best = cur;
    const r = best.length;
    if (r < 2) continue;
    const pairAdj =
      !isHonor(pair) && suit(pair) === su && (num(pair) === best[0] - 1 || num(pair) === best[r - 1] + 1);
    const minN = pairAdj ? Math.min(best[0], num(pair)) : best[0];
    const maxN = pairAdj ? Math.max(best[r - 1], num(pair)) : best[r - 1];
    const suName = ['筒', '索', '萬'][su];
    let id = '';
    let label = '';
    let fan = 0;
    if (r === 2) {
      id = pairAdj ? `xsslk${su}` : `sslk${su}`;
      label = pairAdj ? `小三連刻（${suName}）` : `雙連刻（${suName}）`;
      fan = pairAdj ? 10 : 5;
    } else if (r === 3) {
      id = pairAdj ? `xslk4${su}` : `dslk3${su}`;
      label = pairAdj ? `小四連刻（${suName}）` : `大三連刻（${suName}）`;
      fan = pairAdj ? 30 : 20;
    } else if (r === 4) {
      id = pairAdj ? `xwlk5${su}` : `dslk4${su}`;
      label = pairAdj ? `小五連刻（${suName}）` : `大四連刻（${suName}）`;
      fan = pairAdj ? 60 : 40;
    } else if (r >= 5) {
      id = pairAdj ? `liulk${su}` : `dwlk5${su}`;
      label = pairAdj ? `六連刻（${suName}）` : `大五連刻（${suName}）`;
      fan = pairAdj ? 240 : 100;
    }
    add(items, id, label, fan);
    sameSuitLianKeRanges.push({ id, fan, minN, maxN });
  }

  // 雜連刻（跨三門花色數字相連；若與同色連刻共用刻子，取番高者）
  const mixedLk = detectMixedLianKe(tris, pair);
  if (mixedLk) {
    const overlapping = sameSuitLianKeRanges.filter(
      (r) => Math.max(r.minN, mixedLk.minN) <= Math.min(r.maxN, mixedLk.maxN)
    );
    const overlapSum = overlapping.reduce((s, r) => s + r.fan, 0);
    if (overlapping.length === 0) {
      add(items, mixedLk.id, mixedLk.name, mixedLk.fan);
    } else if (mixedLk.fan > overlapSum) {
      items = items.filter((i) => !overlapping.some((r) => r.id === i.id));
      add(items, mixedLk.id, mixedLk.name, mixedLk.fan);
    }
  }

  // 暗刻（若出銃張可歸入暗順或將眼，疑點利益歸食糊者，不扣暗刻）
  const winInConcealedSeq =
    input.winTile != null && seqs.some((s) => !s.exposed && s.tiles.includes(input.winTile!));
  const discardBreaksTri = !input.zimo && d.winInTri && !d.winInPair && !winInConcealedSeq;
  const totalConcealed = tris.filter((s) => !s.exposed).length - (discardBreaksTri ? 1 : 0);
  const anGangCount = gangs.filter((s) => !s.exposed).length;
  const nonGangConcealed = Math.max(0, totalConcealed - anGangCount);

  if (totalConcealed >= 5) add(items, 'wuaike', '五暗刻', 80);
  else if (totalConcealed === 4) add(items, 'siake', '四暗刻', 30);
  else if (totalConcealed === 3) add(items, 'sanaike', '三暗刻', 10);
  else if (totalConcealed === 2) add(items, 'shuangaike', '雙暗刻', 5);

  // 槓
  if (gangs.length >= 5) add(items, 'wugang', '五槓', 160);
  else if (gangs.length === 4) add(items, 'sigang', '四槓', 70);
  else if (gangs.length === 3) add(items, 'sangang', '三槓', 30);
  else if (gangs.length === 2) add(items, 'ergang', '二槓', 10);
  else if (gangs.length === 1) {
    add(items, 'gang', gangs[0].exposed ? '明槓' : '暗槓', gangs[0].exposed ? 1 : 2);
  }

  // ---- 順子系列 ----
  type SeqKey = string;
  const seqGroups: Record<SeqKey, SetInfo[]> = {};
  for (const s of seqs) {
    const key = `${suit(s.tiles[0])}-${num(s.tiles[0])}`;
    (seqGroups[key] ||= []).push(s);
  }
  // 般高
  const groups = Object.values(seqGroups).filter((g) => g.length >= 2);
  const pairGroups = groups.filter((g) => g.length === 2);
  const bigGroup = groups.find((g) => g.length >= 3);
  if (bigGroup) {
    const g = bigGroup;
    const dark = allConcealed(g);
    if (g.length >= 4) add(items, 'sibg', '四般高', dark ? 60 : 30);
    else add(items, 'sanbg', '三般高', dark ? 30 : 15);
  } else if (pairGroups.length >= 2) {
    const dark = pairGroups.every(allConcealed);
    add(items, 'shuangbg', '雙般高', dark ? 30 : 15);
  } else if (pairGroups.length === 1) {
    add(items, 'yibg', '一般高', allConcealed(pairGroups[0]) ? 8 : 5);
  }
  // 老少順
  for (const su of [0, 1, 2]) {
    const s1 = seqs.filter((s) => suit(s.tiles[0]) === su && num(s.tiles[0]) === 1);
    const s7 = seqs.filter((s) => suit(s.tiles[0]) === su && num(s.tiles[0]) === 7);
    if (s1.length > 0 && s7.length > 0) {
      const dark = s1.some((s) => !s.exposed) && s7.some((s) => !s.exposed);
      add(items, `laoshao${su}`, `老少順（${['筒', '索', '萬'][su]}）`, dark ? 5 : 3);
    }
  }
  // 喜相逢 / 三色同順
  const byStart: Record<number, SetInfo[]> = {};
  for (const s of seqs) (byStart[num(s.tiles[0])] ||= []).push(s);
  let hasSameShun = false;
  for (const stStr of Object.keys(byStart)) {
    const st = Number(stStr);
    const list = byStart[st];
    const suitSet = new Set(list.map((s) => suit(s.tiles[0])));
    if (suitSet.size === 3) {
      const dark = [0, 1, 2].every((su) => list.some((s) => suit(s.tiles[0]) === su && !s.exposed));
      add(items, `ssts${st}`, `三色同順（${st} 起）`, dark ? 20 : 10);
      hasSameShun = true;
    }
  }
  if (!hasSameShun) {
    for (const stStr of Object.keys(byStart)) {
      const st = Number(stStr);
      const list = byStart[st];
      const suitSet = new Set(list.map((s) => suit(s.tiles[0])));
      if (suitSet.size === 2) {
        const dark = [...suitSet].every((su) => list.some((s) => suit(s.tiles[0]) === su && !s.exposed));
        add(items, `xxf${st}`, `喜相逢（${st} 起）`, dark ? 5 : 3);
      }
    }
  }
  // 清龍 / 雜龍
  let dragonFound = false;
  for (const su of [0, 1, 2]) {
    const suSeqs = seqs.filter((s) => suit(s.tiles[0]) === su);
    const s1 = suSeqs.filter((s) => num(s.tiles[0]) === 1);
    const s4 = suSeqs.filter((s) => num(s.tiles[0]) === 4);
    const s7 = suSeqs.filter((s) => num(s.tiles[0]) === 7);
    if (s1.length > 0 && s4.length > 0 && s7.length > 0) {
      const dark = s1.some((s) => !s.exposed) && s4.some((s) => !s.exposed) && s7.some((s) => !s.exposed);
      add(items, `qinglong${su}`, `清龍（一條龍）`, dark ? 20 : 15);
      dragonFound = true;
    }
  }
  if (!dragonFound) {
    let mixedFound = false;
    let mixedDark = false;
    for (const a of seqs.filter((s) => num(s.tiles[0]) === 1))
      for (const b of seqs.filter((s) => num(s.tiles[0]) === 4))
        for (const c of seqs.filter((s) => num(s.tiles[0]) === 7)) {
          const ss = new Set([suit(a.tiles[0]), suit(b.tiles[0]), suit(c.tiles[0])]);
          if (ss.size === 3) {
            mixedFound = true;
            if (allConcealed([a, b, c])) mixedDark = true;
          }
        }
    if (mixedFound) {
      add(items, 'zalong', '雜龍（彩龍）', mixedDark ? 15 : 10);
    }
  }

  // 一色三步高（只檢查構成三步高嗰三組順子是否全暗，唔受第四組明順影響）
  for (const su of [0, 1, 2]) {
    const suSeqs = seqs.filter((s) => suit(s.tiles[0]) === su);
    if (suSeqs.length < 3) continue;
    let found = false;
    let dark = false;
    for (const dStep of [1, 2]) {
      for (let base = 1; base + 2 * dStep <= 7; base++) {
        const c0 = suSeqs.filter((s) => num(s.tiles[0]) === base);
        const c1 = suSeqs.filter((s) => num(s.tiles[0]) === base + dStep);
        const c2 = suSeqs.filter((s) => num(s.tiles[0]) === base + 2 * dStep);
        if (c0.length && c1.length && c2.length) {
          found = true;
          if (c0.some((s) => !s.exposed) && c1.some((s) => !s.exposed) && c2.some((s) => !s.exposed)) {
            dark = true;
          }
        }
      }
    }
    if (found) {
      add(items, `yssbg${su}`, `一色三步高（${['筒', '索', '萬'][su]}）`, dark ? 20 : 15);
    }
  }

  // 三色三步高：涵蓋筒、索、萬全部 6 種花色排列，起步遞增 1 或 2
  {
    let ssbgFound = false;
    let ssbgDark = false;
    for (const dStep of [1, 2]) {
      for (let base = 1; base + 2 * dStep <= 7; base++) {
        for (const perm of SUIT_PERMS) {
          const c0 = seqs.filter((x) => suit(x.tiles[0]) === perm[0] && num(x.tiles[0]) === base);
          const c1 = seqs.filter((x) => suit(x.tiles[0]) === perm[1] && num(x.tiles[0]) === base + dStep);
          const c2 = seqs.filter((x) => suit(x.tiles[0]) === perm[2] && num(x.tiles[0]) === base + 2 * dStep);
          if (c0.length && c1.length && c2.length) {
            ssbgFound = true;
            if (c0.some((s) => !s.exposed) && c1.some((s) => !s.exposed) && c2.some((s) => !s.exposed)) {
              ssbgDark = true;
            }
          }
        }
      }
    }
    if (ssbgFound) {
      add(items, 'ssbg3', '三色三步高', ssbgDark ? 15 : 10);
    }
  }

  // 五步高（只檢查 5 組順子本身嘅花色，唔可以將對眼嘅花色計入去）
  if (seqs.length === 5) {
    const starts = seqs.map((s) => num(s.tiles[0])).sort((a, b) => a - b);
    const isStep1 = starts.every((v, i) => i === 0 || v === starts[i - 1] + 1);
    if (isStep1) {
      const seqSuits = new Set(seqs.map((s) => suit(s.tiles[0])));
      if (seqSuits.size === 1) {
        items = items.filter((i) => !i.id.startsWith('yssbg'));
        add(items, 'yswbg', '一色五步高（穿雲箭）', allConcealed(seqs) ? 80 : 60);
      } else if (seqSuits.size === 3) {
        items = remove(items, 'ssbg3');
        add(items, 'sswbg', '三色五步高', allConcealed(seqs) ? 60 : 40);
      }
    }
  }

  // ---- 四歸 ----
  const tileCount: Record<number, number> = {};
  for (const t of all) tileCount[t] = (tileCount[t] || 0) + 1;
  const extendedTiles = new Set<Tile>();
  for (const seq of seqs) {
    const candidates = seq.tiles.filter(
      (t) => tileCount[t] === 4 && tris.some((s) => !s.gang && s.tiles[0] === t)
    );
    if (candidates.length < 2) continue;
    const involvedTris = tris.filter((s) => candidates.includes(s.tiles[0]));
    const dark = allConcealed([seq, ...involvedTris]);
    if (candidates.length === 3) {
      add(items, 'segs4', `十二歸四（${candidates.map(tileName).join('、')}）`, dark ? 100 : 60);
    } else {
      add(items, 'bgs3', `八歸三（${candidates.map(tileName).join('、')}）`, dark ? 50 : 30);
    }
    for (const t of candidates) extendedTiles.add(t);
  }
  for (const tStr of Object.keys(tileCount)) {
    const t = Number(tStr);
    if (tileCount[t] !== 4 || extendedTiles.has(t)) continue;
    const tri = tris.find((s) => s.tiles[0] === t);
    if (tri?.gang) continue;
    const involvedSeqs = seqs.filter((s) => s.tiles.includes(t));
    let id = '';
    let label = '';
    let fan = 0;
    if (tri && pair !== t && involvedSeqs.length === 1) {
      id = `sgy1_${t}`;
      label = `四歸一（${tileName(t)}）`;
      fan = 10;
    } else if (!tri && pair === t && involvedSeqs.length === 2) {
      id = `sgy2_${t}`;
      label = `四歸二（${tileName(t)}）`;
      fan = 20;
    } else if (!tri && pair !== t && involvedSeqs.length === 4) {
      id = `sgy4_${t}`;
      label = `四歸四（${tileName(t)}）`;
      fan = 40;
    } else {
      continue;
    }
    const involved = tri ? [tri, ...involvedSeqs] : involvedSeqs;
    if (!allConcealed(involved)) fan /= 2;
    add(items, id, label, fan);
  }

  // ---- 全帶 X / 混帶 X ----
  const fullX: number[] = [];
  const mixedX: number[] = [];
  for (let x = 1; x <= 9; x++) {
    const hasX = (t: Tile) => !isHonor(t) && num(t) === x;
    const groupHasX = (s: SetInfo) => s.tiles.some(hasX);
    const pairX = hasX(pair);
    if (honors.length === 0 && sets.every(groupHasX) && pairX) fullX.push(x);
    else if (
      sets.every((s) => groupHasX(s) || s.tiles.every(isHonor)) &&
      (pairX || isHonor(pair)) &&
      all.some(hasX)
    )
      mixedX.push(x);
  }
  if (fullX.length > 0) {
    add(items, 'quandaiX', `全帶 ${fullX.join('、')}（滿庭芳）`, 100);
  } else if (mixedX.length > 0) {
    const total = 20 + (mixedX.length - 1) * 10;
    add(items, 'hundaiX', `混帶 ${mixedX.join('、')}`, total);
  }

  // ---- 組合（缺一門 / 五門齊 / 七門齊 / 數字組合） ----
  if (honors.length === 0 && suitsPresent.size === 2) add(items, 'queyimen', '缺一門', 5);

  const hasAllFiveTileGates =
    suitsPresent.size === 3 && all.some(isWind) && all.some(isDragon);
  if (hasAllFiveTileGates) {
    const setCats = new Set(
      sets.map((s) => (isWind(s.tiles[0]) ? 'w' : isDragon(s.tiles[0]) ? 'd' : String(suit(s.tiles[0]))))
    );
    const isBigGates = setCats.size === 5;
    const flowersTotal = input.zhengFlowers + input.lanFlowers;
    const hasBothFlowers =
      input.hasBothFlowerSeries ?? (flowersTotal >= 7 || (input.zhengFlowers === 2 && flowersTotal >= 2));
    if (hasBothFlowers) {
      add(items, 'qimenqi', isBigGates ? '大七門齊' : '七門齊', isBigGates ? 20 : 15);
    } else {
      add(items, 'wumenqi', isBigGates ? '大五門齊' : '五門齊', isBigGates ? 15 : 10);
    }
  }

  const nums = new Set(suitedTiles.map(num));
  if (honors.length === 0 && nums.size > 0) {
    if (nums.size === 2) add(items, 'ershu', '二數', 100);
    else if (nums.size === 3) add(items, 'sanshu', '三數', 50);
    const allOdd = [...nums].every((n) => n % 2 === 1);
    const allEven = [...nums].every((n) => n % 2 === 0);
    if (allOdd) add(items, 'quandanshu', '全單數', 60);
    if (allEven) add(items, 'quanshuangshu', '全雙數', 70);
    if ([...nums].every((n) => n === 2 || n === 5 || n === 8)) add(items, 'quanjiangyan', '全將眼', 80);
    if ([...nums].every((n) => n <= 4)) add(items, 'xiaoyuwu', '小於五', 50);
    if ([...nums].every((n) => n >= 6)) add(items, 'dayuwu', '大於五', 50);
  } else if (nums.size > 0) {
    const allOdd = [...nums].every((n) => n % 2 === 1);
    const allEven = [...nums].every((n) => n % 2 === 0);
    if (allOdd) add(items, 'hundanshu', '混單數', 10);
    if (allEven) add(items, 'hunshuangshu', '混雙數', 10);
    if ([...nums].every((n) => n === 2 || n === 5 || n === 8))
      add(items, 'hunjiangyan', '混將眼', 15);
    if ([...nums].every((n) => n <= 4)) add(items, 'hunxiao', '混細', 10);
    if ([...nums].every((n) => n >= 6)) add(items, 'hunda', '混大', 10);
  }

  // ---- 型式 / 狀態 ----
  if (!isHonor(pair) && [2, 5, 8].includes(num(pair))) add(items, 'jiangyan', '將眼', 2);
  const isSingleWait = waitingTiles.length === 1;
  if (isSingleWait) add(items, 'dudu', '獨獨', 2);
  if (exposedMelds === 5 && d.winInPair) {
    add(items, input.zimo ? 'banqiuren' : 'quanqiuren', input.zimo ? '半求人' : '全求人', input.zimo ? 15 : 30);
  }
  if (menqing && input.zimo) add(items, 'mqymb', '門清一摸八', 8);
  else {
    if (menqing) add(items, 'menqing', '門前清', 5);
    if (input.zimo) add(items, 'zimo', '自摸', 1);
  }
  if (input.dealer) add(items, 'zhuang', `莊家（冧 ${input.dealerStreak}）`, 2 * input.dealerStreak + 1);

  // ---- 花牌 ----
  const flowers = input.zhengFlowers + input.lanFlowers;
  if (flowers === 0) add(items, 'wuhua', '無花', 1);
  if (input.zhengFlowers > 0) add(items, 'zhenghua', `正花 ×${input.zhengFlowers}`, 2 * input.zhengFlowers);
  if (input.lanFlowers > 0) add(items, 'lanhua', `爛花 ×${input.lanFlowers}`, 1 * input.lanFlowers);
  if (honors.length === 0 && flowers === 0) add(items, 'wuzihua', '無字花', 5);
  if (honors.length === 0) add(items, 'wuzi', '無字', 1);

  // ---------- 不另計規則 ----------
  if (has(items, 'kkh')) items = remove(items, 'ddh');
  if (has(items, 'wuaike')) items = remove(items, 'ddh', 'siake', 'sanaike', 'shuangaike');
  if (has(items, 'hunyy') || has(items, 'qingyy')) items = remove(items, 'ddh', 'kkh');
  if (has(items, 'qingyy'))
    items = items.filter(
      (i) => i.id !== 'wuzi' && !i.id.startsWith('dstk') && !i.id.startsWith('xstk')
    );
  if (has(items, 'wzfdph')) items = remove(items, 'pinghu', 'wuzihua', 'wuzi', 'wuhua');
  if (has(items, 'wuzihua')) items = remove(items, 'wuzi', 'wuhua');
  if (has(items, 'duanyao') || has(items, 'quewu') || has(items, 'queyimen')) items = remove(items, 'wuzi');
  if (has(items, 'quandaiX') || has(items, 'hundaiX')) items = remove(items, 'wuzi');
  if (has(items, 'ergang') && nonGangConcealed < 2) items = remove(items, 'shuangaike');
  if (has(items, 'sangang') && nonGangConcealed < 3) items = remove(items, 'sanaike');
  if (has(items, 'sigang') && nonGangConcealed < 4) items = remove(items, 'siake');
  if (has(items, 'wugang')) items = remove(items, 'wuaike');
  if (
    has(items, 'ssts1') ||
    has(items, 'ssts2') ||
    has(items, 'ssts3') ||
    has(items, 'ssts4') ||
    has(items, 'ssts5') ||
    has(items, 'ssts6') ||
    has(items, 'ssts7')
  )
    items = items.filter((i) => !i.id.startsWith('xxf') && !['yibg', 'shuangbg', 'sanbg', 'sibg'].includes(i.id));
  if (has(items, 'ershu')) items = remove(items, 'quanjiangyan', 'sanshu');
  if (has(items, 'quanjiangyan')) items = remove(items, 'sanshu');
  if (items.some((i) => i.id.startsWith('liulk')))
    items = remove(items, 'ddh', 'kkh', 'qingyise');
  const liankeIds = ['sslk', 'xsslk', 'dslk3', 'xslk4', 'dslk4', 'xwlk5', 'dwlk5', 'liulk'];
  if (
    items.some((i) => liankeIds.some((p) => i.id.startsWith(p))) &&
    tris.some((s) => s.exposed)
  ) {
    items = remove(items, 'yibg', 'shuangbg', 'sanbg', 'sibg');
  }

  // ---- 雞糊（大雞） / 鴨胡（須番子眼、副露 1–4 次、無槓、叫兩扉以上且無其他牌型番） ----
  const patternItems = items.filter(
    (i) => !['zimo', 'wuhua', 'lanhua', 'zhenghua', 'zhuang'].includes(i.id)
  );
  if (
    patternItems.length === 0 &&
    exposedMelds >= 1 &&
    exposedMelds <= 4 &&
    gangs.length === 0 &&
    isHonor(pair) &&
    input.zhengFlowers === 0 &&
    input.lanFlowers <= 1 &&
    waitingTiles.length >= 2
  ) {
    if (input.zimo) {
      items = remove(items, 'zimo');
      items.unshift({ id: 'yahu', name: '鴨胡', fan: 15 });
    } else {
      items.unshift({ id: 'jihu', name: '雞糊（大雞）', fan: 30 });
    }
  }

  return items;
}

function appendCommonTail(items: FanResult[], input: HandInput) {
  if (input.zimo) items.push({ id: 'zimo', name: '自摸', fan: 1 });
  const flowers = input.zhengFlowers + input.lanFlowers;
  if (flowers === 0) items.push({ id: 'wuhua', name: '無花', fan: 1 });
  if (input.zhengFlowers > 0)
    items.push({ id: 'zhenghua', name: `正花 ×${input.zhengFlowers}`, fan: 2 * input.zhengFlowers });
  if (input.lanFlowers > 0)
    items.push({ id: 'lanhua', name: `爛花 ×${input.lanFlowers}`, fan: input.lanFlowers });
  if (input.dealer)
    items.push({ id: 'zhuang', name: `莊家（冧 ${input.dealerStreak}）`, fan: 2 * input.dealerStreak + 1 });
}

// ---------- 特殊牌型 ----------
function tryShiSanYao(input: HandInput): { items: FanResult[]; decomp: DecompView } | null {
  if (input.winTile == null || input.melds.length > 1) return null;
  const concealed = [...input.hand, input.winTile];
  const extracted = extractShiSanYaoSet(concealed, input.melds);
  if (!extracted) return null;

  const is13Way = isShiSanYao13WayWait(input.hand, input.melds);
  const items: FanResult[] = [
    {
      id: 'shisanyao',
      name: is13Way ? '十三么（十三飛）' : '十三么',
      fan: is13Way ? 120 : 100,
    },
  ];
  if (extracted.gang) {
    items.push({
      id: 'gang',
      name: extracted.exposed ? '明槓' : '暗槓',
      fan: extracted.exposed ? 1 : 2,
    });
  }
  appendCommonTail(items, input);

  // 組裝拆解視圖：13 張么九番子＋眼＋額外面子
  const remCounts = new Array(34).fill(0);
  for (const t of concealed) remCounts[t]++;
  if (input.melds.length === 0) {
    for (const t of extracted.extraSetTiles) remCounts[t]--;
  }
  let orphanPair = ORPHAN_TILES[0];
  for (const k of ORPHAN_TILES) {
    if (remCounts[k] >= 2) orphanPair = k;
  }
  const decomp: DecompView = {
    sets: [
      {
        kind: 'special',
        tiles: [...ORPHAN_TILES],
        exposed: false,
        gang: false,
        label: '十三么',
      },
      {
        kind: extracted.extraKind,
        tiles: extracted.extraSetTiles,
        exposed: extracted.exposed,
        gang: extracted.gang,
        label: extracted.gang
          ? extracted.exposed
            ? '明槓'
            : '暗槓'
          : extracted.exposed
            ? extracted.extraKind === 'seq'
              ? '上'
              : '碰'
            : extracted.extraKind === 'seq'
              ? '暗順'
              : '暗刻',
      },
    ],
    pair: [orphanPair, orphanPair],
    winTile: input.winTile,
  };
  return { items, decomp };
}

function tryLiGu(input: HandInput): { items: FanResult[]; decomp: DecompView } | null {
  if (input.melds.length > 0 || input.winTile == null) return null;
  const all = [...input.hand, input.winTile];
  const cnt = checkLiGuCounts(all);
  if (!cnt) return null;

  const is8Way = cnt[input.winTile] === 3;
  const items: FanResult[] = [
    {
      id: 'ligu',
      name: is8Way ? '嚦咕嚦咕（八飛）' : '嚦咕嚦咕',
      fan: is8Way ? 60 : 50,
    },
  ];

  // 自動判別嚦咕衍生牌型（連對、三色同對、三元嚦咕、四喜嚦咕）
  const kinds = Object.keys(cnt).map(Number).sort((a, b) => a - b);
  let maxRun = 0;
  for (const su of [0, 1, 2]) {
    const ns = kinds.filter((t) => suit(t) === su).map(num).sort((a, b) => a - b);
    let cur = 0;
    let prev = -99;
    for (const n of ns) {
      cur = n === prev + 1 ? cur + 1 : 1;
      prev = n;
      if (cur > maxRun) maxRun = cur;
    }
  }
  if (maxRun >= 8) items.push({ id: 'ttlg', name: '通天嚦咕', fan: 140 });
  else if (maxRun === 7) items.push({ id: 'qild', name: '七連對', fan: 80 });
  else if (maxRun === 6) items.push({ id: 'liuld', name: '六連對', fan: 40 });
  else if (maxRun === 5) items.push({ id: 'wuld', name: '五連對', fan: 20 });
  else if (maxRun === 4) items.push({ id: 'sild', name: '四連對', fan: 10 });
  else if (maxRun === 3) items.push({ id: 'sanld', name: '三連對', fan: 5 });

  for (let n = 1; n <= 9; n++) {
    if ([0, 1, 2].every((su) => (cnt[su * 9 + n - 1] || 0) >= 2)) {
      items.push({ id: `setongdui${n}`, name: `三色同對（${n}）`, fan: 10 });
    }
  }
  if ([31, 32, 33].every((t) => (cnt[t] || 0) >= 2)) {
    items.push({ id: 'sanyuanlg', name: '三元嚦咕', fan: 20 });
  }
  if ([27, 28, 29, 30].every((t) => (cnt[t] || 0) >= 2)) {
    items.push({ id: 'sixilg', name: '四喜嚦咕', fan: 30 });
  }

  appendCommonTail(items, input);

  const triTile = kinds.find((t) => cnt[t] === 3) ?? kinds[0];
  const pairTiles = kinds.filter((t) => cnt[t] === 2);
  const decomp: DecompView = {
    sets: [
      { kind: 'tri', tiles: [triTile, triTile, triTile], exposed: false, gang: false, label: '三張' },
      ...pairTiles.map((t) => ({
        kind: 'special' as const,
        tiles: [t, t],
        exposed: false,
        gang: false,
        label: '對子',
      })),
    ],
    pair: [],
    winTile: input.winTile,
  };
  return { items, decomp };
}

function tryShiLiuBuDa(input: HandInput): { items: FanResult[]; decomp: DecompView } | null {
  if (input.melds.length > 0 || input.winTile == null) return null;
  const all = [...input.hand, input.winTile];
  const checked = checkShiLiuCounts(all);
  if (!checked) return null;

  const is16Way = checked.cnt[input.winTile] === 2;
  const items: FanResult[] = [
    {
      id: 'shiliu',
      name: is16Way ? '十六不搭（十六飛）' : '十六不搭',
      fan: is16Way ? 60 : 50,
    },
  ];
  if (checked.hasMixedDragon) {
    items.push({ id: 'shiliu_zlong', name: '十六不搭雜龍', fan: 20 });
  }
  appendCommonTail(items, input);

  const kinds = Object.keys(checked.cnt).map(Number).sort((a, b) => a - b);
  const pairTile = kinds.find((t) => checked.cnt[t] === 2) ?? kinds[0];
  const decomp: DecompView = {
    sets: [
      {
        kind: 'special',
        tiles: kinds.filter((t) => t < 27),
        exposed: false,
        gang: false,
        label: '不搭數牌',
      },
      {
        kind: 'special',
        tiles: kinds.filter((t) => t >= 27),
        exposed: false,
        gang: false,
        label: '七番子',
      },
    ],
    pair: [pairTile, pairTile],
    winTile: input.winTile,
  };
  return { items, decomp };
}

function toDecompView(d: Decomp, melds: Meld[], winTile: Tile): DecompView {
  const meldViews: DecompSetView[] = melds.map((m) => ({
    kind: m.type === 'chow' ? 'seq' : 'tri',
    tiles: [...m.tiles],
    exposed: m.type !== 'an',
    gang: m.type === 'ming' || m.type === 'an',
    label: { pong: '碰', chow: '上', ming: '明槓', an: '暗槓' }[m.type],
  }));
  const concealedSets = d.sets.slice(melds.length).map((s) => ({
    kind: s.kind,
    tiles: [...s.tiles],
    exposed: false,
    gang: false,
    label: s.kind === 'seq' ? '暗順' : '暗刻',
  }));
  return {
    sets: [...meldViews, ...concealedSets],
    pair: [d.pair, d.pair],
    winTile,
  };
}

// ---------- 主入口 ----------
export function calculateFan(input: HandInput, overrides: FanOverrides = {}): CalcResult {
  if (input.melds.length > 5) {
    return { ok: false, error: '副露最多只可以有 5 組', items: [], total: 0 };
  }
  if (input.winTile == null) return { ok: false, error: '請先揀食糊嗰張牌', items: [], total: 0 };
  const meldTiles = input.melds.reduce((s, m) => s + m.tiles.length, 0);
  const gangCount = input.melds.filter((m) => m.type === 'ming' || m.type === 'an').length;
  const handTotal = input.hand.length + 1 + meldTiles;
  const expected = 17 + gangCount; // 每個槓補一張
  if (handTotal !== expected) {
    return {
      ok: false,
      error: `而家共 ${handTotal} 張（手牌 ${input.hand.length}＋食糊 1＋副露 ${meldTiles}），呢個組合要 ${expected} 張`,
      items: [],
      total: 0,
    };
  }
  // 每款牌最多 4 張
  const cntAll: Record<number, number> = {};
  for (const t of [...input.hand, input.winTile, ...input.melds.flatMap((m) => m.tiles)])
    cntAll[t] = (cntAll[t] || 0) + 1;
  for (const tStr of Object.keys(cntAll)) {
    if (cntAll[Number(tStr)] > 4)
      return { ok: false, error: `${tileName(Number(tStr))} 超過 4 張`, items: [], total: 0 };
  }

  const waitingTiles = findWaitingTiles(input.hand, input.melds);

  const ssy = tryShiSanYao(input);
  if (ssy) {
    const items = applyAutoFanOverrides(ssy.items, overrides, input);
    return {
      ok: true,
      items,
      total: items.reduce((s, i) => s + i.fan, 0),
      decomp: ssy.decomp,
      waitingTiles,
    };
  }
  const ligu = tryLiGu(input);
  if (ligu) {
    const items = applyAutoFanOverrides(ligu.items, overrides, input);
    return {
      ok: true,
      items,
      total: items.reduce((s, i) => s + i.fan, 0),
      decomp: ligu.decomp,
      waitingTiles,
    };
  }
  const shiliu = tryShiLiuBuDa(input);
  if (shiliu) {
    const items = applyAutoFanOverrides(shiliu.items, overrides, input);
    return {
      ok: true,
      items,
      total: items.reduce((s, i) => s + i.fan, 0),
      decomp: shiliu.decomp,
      waitingTiles,
    };
  }

  const counts = new Array(34).fill(0);
  for (const t of [...input.hand, input.winTile]) counts[t]++;
  const setsNeeded = 5 - input.melds.length;
  const decomps = decomposeConcealed(counts, setsNeeded, input.winTile);
  if (decomps.length === 0) {
    return { ok: false, error: '呢手牌組唔成食糊牌型，請檢查吓', items: [], total: 0 };
  }

  const meldSets: SetInfo[] = input.melds.map((m) => ({
    kind: m.type === 'chow' ? 'seq' : 'tri',
    tiles: [...m.tiles],
    exposed: m.type !== 'an',
    gang: m.type === 'ming' || m.type === 'an',
  }));

  let best: FanResult[] = [];
  let bestDecomp: Decomp | undefined;
  let bestTotal = -1;
  for (const d of decomps) {
    const full: Decomp = {
      ...d,
      sets: [...meldSets, ...d.sets.map((s) => ({ ...s, gang: false }))],
    };
    const items = applyAutoFanOverrides(scoreDecomp(full, { input, waitingTiles }), overrides, input);
    const total = items.reduce((s, i) => s + i.fan, 0);
    if (total > bestTotal) {
      bestTotal = total;
      best = items;
      bestDecomp = full;
    }
  }
  return {
    ok: true,
    items: best,
    total: bestTotal,
    decomp: bestDecomp ? toDecompView(bestDecomp, input.melds, input.winTile) : undefined,
    waitingTiles,
  };
}
