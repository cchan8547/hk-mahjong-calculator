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
}

export interface FanResult {
  id: string;
  name: string;
  fan: number;
  note?: string;
}

export interface CalcResult {
  ok: boolean;
  error?: string;
  items: FanResult[];
  total: number;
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
  winInTri: boolean; // 食糊張落入某個刻子
}

const WINDS = ['東', '南', '西', '北'];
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
      // 淨返兩張做眼（如果仲未揀眼）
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
    // 攞最細嗰隻牌，試齊「做眼」「做刻」「做順」（完整列舉）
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

// ---------- 評分 ----------
interface Ctx {
  input: HandInput;
  allTiles: Tile[];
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

function scoreDecomp(d: Decomp, ctx: Ctx): FanResult[] {
  const { input } = ctx;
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

  // ---- 么九系列 ----
  const everyGroupHas = (pred: (t: Tile) => boolean) =>
    sets.every((s) => s.tiles.some(pred)) && pred(pair);
  if (allTri && honors.length > 0 && suitedTiles.every(isTerminal)) {
    add(items, 'hunyy', '混么九（花么）', 60);
  }
  if (allTri && honors.length === 0 && suitedTiles.every(isTerminal)) {
    add(items, 'qingyy', '清么九', 120);
  }
  if (!has(items, 'hunyy') && !has(items, 'qingyy') && !has(items, 'ziyise')) {
    if (honors.length === 0 && everyGroupHas(isTerminal)) {
      add(items, 'chunquandai', '純全帶么', 60);
    } else if (honors.length > 0 && everyGroupHas(isOrphan)) {
      add(items, 'hunquandai', '混全帶么', 30);
    }
  }
  if (honors.length === 0 && suitedTiles.every((t) => !isTerminal(t))) {
    add(items, 'duanyao', '斷么九', 5);
  }
  if (honors.length === 0 && suitedTiles.every((t) => num(t) !== 5)) {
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
  // 同刻
  const triByNum: Record<number, Tile[]> = {};
  for (const s of tris) {
    const t = s.tiles[0];
    if (isHonor(t)) continue;
    (triByNum[num(t)] ||= []).push(t);
  }
  for (const nStr of Object.keys(triByNum)) {
    const n = Number(nStr);
    const list = triByNum[n];
    if (list.length >= 3) add(items, `dstk${n}`, `大三色同刻（${n}）`, 30);
    else if (list.length === 2 && !isHonor(pair) && num(pair) === n)
      add(items, `xstk${n}`, `小三色同刻（${n}）`, 15);
    else if (list.length === 2) add(items, `stk${n}`, `雙同刻（${n}）`, 5);
  }
  // 連刻（同款數字相連，眼可延伸）
  for (const su of [0, 1, 2]) {
    const ns = [...new Set(triNumsBySuit[su] || [])].sort((a, b) => a - b);
    // 最長連續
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
    const suName = ['筒', '索', '萬'][su];
    if (r === 2) {
      if (pairAdj) add(items, `xsslk${su}`, `小三連刻（${suName}）`, 10);
      else add(items, `sslk${su}`, `雙連刻（${suName}）`, 5);
    } else if (r === 3) {
      if (pairAdj) add(items, `xslk4${su}`, `小四連刻（${suName}）`, 30);
      else add(items, `dslk3${su}`, `大三連刻（${suName}）`, 20);
    } else if (r === 4) {
      if (pairAdj) add(items, `xwlk5${su}`, `小五連刻（${suName}）`, 60);
      else add(items, `dslk4${su}`, `大四連刻（${suName}）`, 40);
    } else if (r >= 5) {
      if (pairAdj) add(items, `liulk${su}`, `六連刻（${suName}）`, 240);
      else add(items, `dwlk5${su}`, `大五連刻（${suName}）`, 100);
    }
  }

  // 暗刻
  const totalConcealed =
    tris.filter((s) => !s.exposed).length - (!input.zimo && d.winInTri && !d.winInPair ? 1 : 0);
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
    const starts = seqs.filter((s) => suit(s.tiles[0]) === su).map((s) => num(s.tiles[0]));
    if (starts.includes(1) && starts.includes(7)) {
      const involved = seqs.filter(
        (s) => suit(s.tiles[0]) === su && (num(s.tiles[0]) === 1 || num(s.tiles[0]) === 7)
      );
      add(items, `laoshao${su}`, `老少順（${['筒', '索', '萬'][su]}）`, allConcealed(involved) ? 5 : 3);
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
      add(items, `ssts${st}`, `三色同順（${st} 起）`, allConcealed(list) ? 20 : 10);
      hasSameShun = true;
    }
  }
  if (!hasSameShun) {
    for (const stStr of Object.keys(byStart)) {
      const st = Number(stStr);
      const list = byStart[st];
      const suitSet = new Set(list.map((s) => suit(s.tiles[0])));
      if (suitSet.size === 2) {
        add(items, `xxf${st}`, `喜相逢（${st} 起）`, allConcealed(list) ? 5 : 3);
      }
    }
  }
  // 清龍 / 雜龍
  let dragonFound = false;
  for (const su of [0, 1, 2]) {
    const starts = new Set(
      seqs.filter((s) => suit(s.tiles[0]) === su).map((s) => num(s.tiles[0]))
    );
    if (starts.has(1) && starts.has(4) && starts.has(7)) {
      const involved = seqs.filter((s) => suit(s.tiles[0]) === su);
      add(items, `qinglong${su}`, `清龍（一條龍）`, allConcealed(involved) ? 20 : 15);
      dragonFound = true;
    }
  }
  if (!dragonFound) {
    mixedDragon: for (const a of seqs.filter((s) => num(s.tiles[0]) === 1))
      for (const b of seqs.filter((s) => num(s.tiles[0]) === 4))
        for (const c of seqs.filter((s) => num(s.tiles[0]) === 7)) {
          const ss = new Set([suit(a.tiles[0]), suit(b.tiles[0]), suit(c.tiles[0])]);
          if (ss.size === 3) {
            add(items, 'zalong', '雜龍（彩龍）', allConcealed([a, b, c]) ? 15 : 10);
            dragonFound = true;
            break mixedDragon;
          }
        }
  }
  // 三步高
  const steps = (starts: number[]): boolean => {
    const u = [...new Set(starts)].sort((x, y) => x - y);
    for (let i = 0; i + 2 < u.length; i++) {
      const d1 = u[i + 1] - u[i];
      const d2 = u[i + 2] - u[i + 1];
      if (d1 === d2 && (d1 === 1 || d1 === 2)) return true;
    }
    return false;
  };
  for (const su of [0, 1, 2]) {
    const starts = seqs.filter((s) => suit(s.tiles[0]) === su).map((s) => num(s.tiles[0]));
    if (starts.length >= 3 && steps(starts)) {
      const involved = seqs.filter((s) => suit(s.tiles[0]) === su);
      add(items, `yssbg${su}`, `一色三步高（${['筒', '索', '萬'][su]}）`, allConcealed(involved) ? 20 : 15);
    }
  }
  {
    // 三色三步高：每色各一組，起步遞增 1 或 2
    outer: for (const dStep of [1, 2]) {
      for (let base = 1; base + 2 * dStep <= 9; base++) {
        const pick: SetInfo[] = [];
        for (let k = 0; k < 3; k++) {
          const s = seqs.find(
            (x) => suit(x.tiles[0]) === k && num(x.tiles[0]) === base + k * dStep
          );
          if (!s) continue outer;
          pick.push(s);
        }
        add(items, 'ssbg3', '三色三步高', allConcealed(pick) ? 15 : 10);
        break outer;
      }
    }
  }
  // 五步高（五組順子遞增一位）
  if (seqs.length === 5) {
    const starts = seqs.map((s) => num(s.tiles[0])).sort((a, b) => a - b);
    const isStep1 = starts.every((v, i) => i === 0 || v === starts[i - 1] + 1);
    if (isStep1) {
      if (suitsPresent.size === 1) {
        add(items, 'yswbg', '一色五步高（穿雲箭）', allConcealed(seqs) ? 80 : 60);
      } else if (suitsPresent.size === 3) {
        add(items, 'sswbg', '三色五步高', allConcealed(seqs) ? 60 : 40);
      }
    }
  }

  // ---- 四歸 ----
  // 四歸一：一刻＋一順；四歸二：兩順＋一眼；四歸四：四順。
  // 純粹開槓唔當四歸。
  const tileCount: Record<number, number> = {};
  for (const t of all) tileCount[t] = (tileCount[t] || 0) + 1;
  const extendedTiles = new Set<Tile>();
  // 兩／三個四歸一共用同一順子時，以八歸三／十二歸四取代細項。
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

  // ---- 組合 ----
  if (honors.length === 0 && suitsPresent.size === 2) add(items, 'queyimen', '缺一門', 5);
  const nums = new Set(suitedTiles.map(num));
  if (honors.length === 0) {
    if (nums.size === 2) add(items, 'ershu', '二數', 100);
    else if (nums.size === 3) add(items, 'sanshu', '三數', 50);
    const allOdd = [...nums].every((n) => n % 2 === 1);
    const allEven = [...nums].every((n) => n % 2 === 0);
    if (allOdd) add(items, 'quandanshu', '全單數', 60);
    if (allEven) add(items, 'quanshuangshu', '全雙數', 70);
    if ([...nums].every((n) => n === 2 || n === 5 || n === 8)) add(items, 'quanjiangyan', '全將眼', 80);
    if ([...nums].every((n) => n <= 4)) add(items, 'xiaoyuwu', '小於五', 50);
    if ([...nums].every((n) => n >= 6)) add(items, 'dayuwu', '大於五', 50);
  } else {
    const allOdd = [...nums].every((n) => n % 2 === 1);
    const allEven = [...nums].every((n) => n % 2 === 0);
    if (nums.size > 0 && allOdd) add(items, 'hundanshu', '混單數', 10);
    if (nums.size > 0 && allEven) add(items, 'hunshuangshu', '混雙數', 10);
    if (nums.size > 0 && [...nums].every((n) => n === 2 || n === 5 || n === 8))
      add(items, 'hunjiangyan', '混將眼', 15);
    if (nums.size > 0 && [...nums].every((n) => n <= 4)) add(items, 'hunxiao', '混細', 10);
    if (nums.size > 0 && [...nums].every((n) => n >= 6)) add(items, 'hunda', '混大', 10);
  }

  // ---- 型式 / 狀態 ----
  if (!isHonor(pair) && [2, 5, 8].includes(num(pair))) add(items, 'jiangyan', '將眼', 2);
  if (d.winInPair) add(items, 'dudu', '獨獨', 2);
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
  if (input.lanFlowers > 0) add(items, 'lanhua', `爛花 ×${input.lanFlowers}`, input.lanFlowers);
  if (honors.length === 0 && flowers === 0) add(items, 'wuzihua', '無字花', 5);
  if (honors.length === 0) add(items, 'wuzi', '無字', 1);

  // ---------- 不另計規則 ----------
  if (has(items, 'kkh')) items = remove(items, 'ddh');
  if (has(items, 'wuaike')) items = remove(items, 'ddh', 'kkh', 'siake', 'sanaike', 'shuangaike');
  if (has(items, 'hunyy') || has(items, 'qingyy')) items = remove(items, 'ddh', 'kkh');
  if (has(items, 'qingyy'))
    items = items.filter(
      (i) => i.id !== 'wuzi' && !i.id.startsWith('dstk') && !i.id.startsWith('xstk')
    );
  if (has(items, 'wzfdph')) items = remove(items, 'pinghu', 'wuzihua', 'wuzi', 'wuhua');
  if (has(items, 'wuzihua')) items = remove(items, 'wuzi', 'wuhua');
  if (has(items, 'duanyao') || has(items, 'quewu') || has(items, 'queyimen')) items = remove(items, 'wuzi');
  if (has(items, 'quandaiX') || has(items, 'hundaiX')) items = remove(items, 'wuzi');
  if (has(items, 'ergang')) items = remove(items, 'shuangaike');
  if (has(items, 'sangang')) items = remove(items, 'sanaike');
  if (has(items, 'sigang')) items = remove(items, 'siake');
  if (has(items, 'wugang')) items = remove(items, 'wuaike');
  if (has(items, 'ssts1') || has(items, 'ssts2') || has(items, 'ssts3') || has(items, 'ssts4') || has(items, 'ssts5') || has(items, 'ssts6') || has(items, 'ssts7'))
    items = items.filter((i) => !i.id.startsWith('xxf') && !['yibg', 'shuangbg', 'sanbg', 'sibg'].includes(i.id));
  if (has(items, 'quanjiangyan')) items = remove(items, 'sanshu');
  // 六連刻：不另計對對糊、清一色（坎坎胡屬對對糊系列，一併唔計）
  if (items.some((i) => i.id.startsWith('liulk')))
    items = remove(items, 'ddh', 'kkh', 'qingyise');
  // 連刻如已碰出：不計一般高／三般高（般高系列一併剔除）
  const liankeIds = ['sslk', 'xsslk', 'dslk3', 'xslk4', 'dslk4', 'xwlk5', 'dwlk5', 'liulk'];
  if (
    items.some((i) => liankeIds.some((p) => i.id.startsWith(p))) &&
    tris.some((s) => s.exposed)
  ) {
    items = remove(items, 'yibg', 'shuangbg', 'sanbg', 'sibg');
  }

  return items;
}

// ---------- 特殊牌型 ----------
function tryShiSanYao(input: HandInput): FanResult[] | null {
  if (input.melds.length > 0 || input.winTile == null) return null;
  const all = [...input.hand, input.winTile];
  if (all.length !== 17) return null;
  const orphans = all.filter(isOrphan);
  const others = all.filter((t) => !isOrphan(t));
  // 十三么各一＋一眼（14 張），另三張為順子或暗刻
  if (orphans.length !== 14 || others.length !== 3) return null;
  const cnt: Record<number, number> = {};
  for (const t of orphans) cnt[t] = (cnt[t] || 0) + 1;
  const kinds = Object.keys(cnt).map(Number);
  if (kinds.length !== 13) return null;
  const pairCount = kinds.filter((k) => cnt[k] === 2).length;
  if (pairCount !== 1 || kinds.some((k) => cnt[k] > 2)) return null;
  const [a, b, c] = others;
  const isSet =
    (a === b && b === c) ||
    (!isHonor(a) && suit(a) === suit(b) && suit(b) === suit(c) &&
      [...others].sort((x, y) => x - y).every((t, i, arr) => i === 0 || t === arr[i - 1] + 1));
  if (!isSet) return null;
  const items: FanResult[] = [{ id: 'shisanyao', name: '十三么', fan: 100, note: '十三飛（叫十三飛）請手動改 120' }];
  if (input.zimo) items.push({ id: 'zimo', name: '自摸', fan: 1 });
  const flowers = input.zhengFlowers + input.lanFlowers;
  if (flowers === 0) items.push({ id: 'wuhua', name: '無花', fan: 1 });
  if (input.zhengFlowers > 0) items.push({ id: 'zhenghua', name: `正花 ×${input.zhengFlowers}`, fan: 2 * input.zhengFlowers });
  if (input.lanFlowers > 0) items.push({ id: 'lanhua', name: `爛花 ×${input.lanFlowers}`, fan: input.lanFlowers });
  if (input.dealer) items.push({ id: 'zhuang', name: `莊家（冧 ${input.dealerStreak}）`, fan: 2 * input.dealerStreak + 1 });
  return items;
}

function tryLiGu(input: HandInput): FanResult[] | null {
  if (input.melds.length > 0 || input.winTile == null) return null;
  const all = [...input.hand, input.winTile];
  if (all.length !== 17) return null;
  const cnt: Record<number, number> = {};
  for (const t of all) cnt[t] = (cnt[t] || 0) + 1;
  const counts = Object.values(cnt);
  const pairs = counts.filter((c) => c === 2).length;
  const tris = counts.filter((c) => c === 3).length;
  if (pairs !== 7 || tris !== 1 || counts.length !== 8) return null;
  const items: FanResult[] = [
    { id: 'ligu', name: '嚦咕嚦咕（八飛）', fan: 60, note: '連對、三色同對等加番請手動補加' },
  ];
  if (input.zimo) items.push({ id: 'zimo', name: '自摸', fan: 1 });
  const flowers = input.zhengFlowers + input.lanFlowers;
  if (flowers === 0) items.push({ id: 'wuhua', name: '無花', fan: 1 });
  if (input.zhengFlowers > 0) items.push({ id: 'zhenghua', name: `正花 ×${input.zhengFlowers}`, fan: 2 * input.zhengFlowers });
  if (input.lanFlowers > 0) items.push({ id: 'lanhua', name: `爛花 ×${input.lanFlowers}`, fan: input.lanFlowers });
  if (input.dealer) items.push({ id: 'zhuang', name: `莊家（冧 ${input.dealerStreak}）`, fan: 2 * input.dealerStreak + 1 });
  return items;
}

// ---------- 主入口 ----------
export function calculateFan(input: HandInput, overrides: FanOverrides = {}): CalcResult {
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

  const ssy = tryShiSanYao(input);
  if (ssy) {
    const items = applyAutoFanOverrides(ssy, overrides, input);
    return { ok: true, items, total: items.reduce((s, i) => s + i.fan, 0) };
  }
  const ligu = tryLiGu(input);
  if (ligu) {
    const items = applyAutoFanOverrides(ligu, overrides, input);
    return { ok: true, items, total: items.reduce((s, i) => s + i.fan, 0) };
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
  let bestTotal = -1;
  for (const d of decomps) {
    const full: Decomp = {
      ...d,
      sets: [...meldSets, ...d.sets.map((s) => ({ ...s, gang: false }))],
    };
    const items = applyAutoFanOverrides(scoreDecomp(full, { input, allTiles: [] }), overrides, input);
    const total = items.reduce((s, i) => s + i.fan, 0);
    if (total > bestTotal) {
      bestTotal = total;
      best = items;
    }
  }
  return { ok: true, items: best, total: bestTotal };
}
