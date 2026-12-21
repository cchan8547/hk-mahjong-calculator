import { covers, FANS } from '@/data/fans';
import { findWaitingTiles, type FanResult, type HandInput } from './mahjong';

function nameOf(id: string): string {
  return FANS.find((f) => f.id === id)?.name ?? id;
}

// 同一事件只可以揀一個；唔包括番表明言可以另計嘅組合。
const EXCLUSIVE_GROUPS: string[][] = [
  ['dudu', 'jiadu', 'duipeng'],
  ['tianding', 'diding'],
  ['quanqiuren', 'banqiuren'],
  ['ypshuang', 'ypsan'],
  ['sizhinei', 'qizhinei', 'shizhinei'],
  ['mingsijue', 'mingbajue', 'mingshier'],
  ['tianhu', 'dihu', 'renhu'],
  ['jihu', 'yahu'],
  ['qingyise', 'hunyise', 'ziyise'],
  ['pinghu', 'wzfdph', 'ddh', 'kkh', 'shisanyao', 'ligu', 'shiliu'],
  ['shuangaike', 'sanaike', 'siake', 'wuaike'],
  ['ergang', 'sangang', 'sigang', 'wugang'],
  ['wugang', 'nali'],
  ['yibg', 'sanbg', 'sibg', 'shuangbg'],
  ['gangshang', 'gsgzimo', 'huashang', 'hunhuagang'],
  ['hunquandai', 'chunquandai', 'hunyy', 'qingyy'],
  ['quandaiX', 'hundaiX'],
  ['ershu', 'sanshu', 'quanjiangyan'],
  ['quandanshu', 'quanshuangshu'],
  ['hundanshu', 'hunshuangshu'],
  ['quanjiangyan', 'hunjiangyan'],
  ['xydayuwu', 'hunxd'],
  ['xiaosanyuan', 'dasanyuan'],
  ['xiaosanfeng', 'dasanfeng', 'xiaosixi', 'dasixi'],
  ['wumenqi', 'qimenqi'],
  ['sanld', 'sild', 'wuld', 'liuld', 'qild', 'ttlg'],
  ['shuanglianke', 'xsslk', 'dsslk', 'xsslk4', 'dsslk4', 'xwlk5', 'dwlk5', 'liulk'],
  ['xszlk', 'dszlk', 'xszlk4', 'dszlk4', 'xwzlk5', 'dwzlk5', 'liuzlk'],
  ['shuangtongke', 'xsstke', 'dsstke', 'quanxiongdi'],
  ['zlong', 'qinglong'],
];

// 左邊成立時，右邊唔可以重複另計。手動高階牌型可以取代自動低階牌型。
const INCLUDES: Record<string, string[]> = {
  mqding: ['menqing'],
  mqymb: ['menqing', 'zimo'],
  gangshang: ['zimo'],
  gsgzimo: ['zimo', 'gangshang'],
  huashang: ['zimo'],
  hunhuagang: ['zimo'],
  yahu: ['zimo', 'jihu'],
  dahuahu: ['zhenghua', 'lanhua'],
  qimenqi: ['wumenqi'],
  sanwbg: ['sansbg'],
  yswbg: ['yssbg'],
  wuzihua: ['wuzi', 'wuhua'],
  wzfdph: ['pinghu', 'wuzihua', 'wuzi', 'wuhua'],
  duanyao: ['wuzi'],
  quewu: ['wuzi'],
  queyimen: ['wuzi'],
  hundaiX: ['wuzi'],
  quandaiX: ['wuzi'],
  kkh: ['ddh'],
  wuaike: ['ddh', 'siake', 'sanaike', 'shuangaike'],
  hunyy: ['ddh', 'kkh', 'hunquandai'],
  qingyy: ['ddh', 'kkh', 'wuzi', 'xsstke', 'dsstke', 'chunquandai'],
  nali: ['ddh'],
  liulk: ['ddh', 'kkh', 'qingyise'],
  dasanyuan: ['sanyuan'],
  xiaosanyuan: ['sanyuan'],
  dasanfeng: ['fengpai', 'zhengfeng', 'zhengwei'],
  xiaosanfeng: ['fengpai', 'zhengfeng', 'zhengwei'],
  xiaosixi: ['fengpai', 'zhengfeng', 'zhengwei', 'dasanfeng'],
  dasixi: ['fengpai', 'zhengfeng', 'zhengwei'],
  ergang: ['shuangaike', 'gang'],
  sangang: ['sanaike', 'gang'],
  sigang: ['siake', 'gang'],
  wugang: ['wuaike', 'sigang', 'gang'],
  sanetongshun: ['xixiangfeng', 'yibg', 'shuangbg', 'sanbg', 'sibg'],
  ershu: ['quanjiangyan', 'sanshu'],
  quanjiangyan: ['sanshu'],
  quanxiongdi: ['shuangtongke', 'xsstke', 'dsstke'],
  quanzimei: ['shuanglianke', 'xsslk', 'dsslk', 'xsslk4', 'dsslk4', 'xwlk5', 'dwlk5'],
  bgs3: ['sgy1'],
  segs4: ['sgy1', 'bgs3'],
};

function autoToManualIds(autoItems: FanResult[]): string[] {
  const ids = new Set<string>();
  for (const f of FANS) {
    if (autoItems.some((a) => covers(f.id, a.id))) ids.add(f.id);
  }
  return [...ids];
}

function stateReason(candidate: string, input: HandInput): string | null {
  const exposed = input.melds.some((m) => m.type !== 'an');
  const exposedCount = input.melds.filter((m) => m.type !== 'an').length;
  const gangCount = input.melds.filter((m) => m.type === 'ming' || m.type === 'an').length;
  const all = [...input.hand, ...(input.winTile == null ? [] : [input.winTile]), ...input.melds.flatMap((m) => m.tiles)];
  const suited = all.filter((t) => t < 27);
  const honors = all.filter((t) => t >= 27);
  const suits = new Set(suited.map((t) => Math.floor(t / 9)));
  const flowers = input.zhengFlowers + input.lanFlowers;

  if (exposed && ['menqing', 'mqding', 'mqymb', 'kkh', 'wuaike', 'renhu', 'tianding', 'diding'].includes(candidate))
    return '有碰／上／明槓，唔符合門清或起手叮';
  if (gangCount > 0 && ['kkh', 'renhu'].includes(candidate)) return '有槓牌，唔符合呢個牌型';

  const zimoOnly = ['zimo', 'mqymb', 'banqiuren', 'gangshang', 'gsgzimo', 'huashang', 'hunhuagang', 'haidi', 'yahu', 'tianhu', 'jstianhua'];
  const discardOnly = ['quanqiuren', 'shiding', 'qianggang', 'qggs', 'hedi', 'ypshuang', 'ypsan', 'dihu', 'jihu'];
  if (!input.zimo && zimoOnly.includes(candidate)) return '呢項要自摸，而家設定係出銃';
  if (input.zimo && discardOnly.includes(candidate)) return '呢項要出銃，而家設定係自摸';

  if (candidate === 'nali' && gangCount < 5) return '廿二羅漢要有五組槓（共 22 張牌）';

  if (input.winTile != null && all.length === 17 + gangCount && candidate === 'dudu') {
    const waits = findWaitingTiles(input.hand, input.melds);
    if (waits.length > 1) return '呢手牌叫多過一隻牌，唔屬於獨獨';
  }

  if (['quanqiuren', 'banqiuren'].includes(candidate) && exposedCount !== 5)
    return '全／半求人要先有五組副露，再單釣食糊';
  if (candidate === 'tianhu' && !input.dealer) return '天糊只限莊家';
  if (candidate === 'dihu' && input.dealer) return '地糊只限閒家';
  if (candidate === 'diding' && input.dealer) return '地叮只限閒家';

  if (['jihu', 'yahu'].includes(candidate)) {
    if (exposedCount < 1 || exposedCount > 4 || gangCount > 0) return '雞糊／鴨胡要副露 1 至 4 次，而且唔可以開槓';
    if (input.zhengFlowers > 0 || input.lanFlowers > 1) return '雞糊／鴨胡只可以計無花或爛花一番';
  }

  if (candidate === 'wuhua' && flowers > 0) return '有花牌，唔可以計無花';
  if (candidate === 'zhenghua' && input.zhengFlowers === 0) return '正花數目係 0';
  if (candidate === 'lanhua' && input.lanFlowers === 0) return '爛花數目係 0';
  if (candidate === 'dahuahu' && flowers !== 8) return '大花糊要集齊八種花牌';
  if (['wuzihua', 'wzfdph'].includes(candidate) && flowers > 0) return '有花牌，唔符合無字花條件';

  if (honors.length > 0 && ['wuzi', 'wuzihua', 'wzfdph', 'duanyao', 'quewu', 'queyimen', 'hundaiX', 'quandaiX', 'qingyise', 'qingyy', 'chunquandai', 'xydayuwu', 'ershu', 'sanshu', 'quandanshu', 'quanshuangshu', 'quanjiangyan'].includes(candidate))
    return '手牌有番子，唔符合呢個無字牌型';
  if (honors.length === 0 && ['hunyise', 'ziyise', 'hunyy', 'hunquandai', 'hunxd', 'hundanshu', 'hunshuangshu', 'hunjiangyan'].includes(candidate))
    return '呢個牌型要有番子';

  if (['qingyise', 'hunyise'].includes(candidate) && suits.size !== 1) return '清一色／混一色只可以用一門數字牌';
  if (candidate === 'ziyise' && suits.size !== 0) return '字一色唔可以有筒索萬';
  if (candidate === 'queyimen' && suits.size !== 2) return '缺一門要啱啱有兩門數字牌';

  const isTerminal = (t: number) => t < 27 && (t % 9 === 0 || t % 9 === 8);
  const isOrphan = (t: number) => t >= 27 || isTerminal(t);
  if (candidate === 'duanyao' && all.some(isOrphan)) return '斷么九唔可以有么九或番子';
  if (candidate === 'quewu' && suited.some((t) => t % 9 === 4)) return '手牌有五，唔可以計缺五';
  if (candidate === 'qingyy' && !all.every(isTerminal)) return '清么九要全副都係么九';
  if (candidate === 'hunyy' && !all.every(isOrphan)) return '混么九只可以有么九及番子';

  const low = suited.filter((t) => t % 9 <= 3).length;
  const high = suited.filter((t) => t % 9 >= 5).length;
  const hasFive = suited.some((t) => t % 9 === 4);
  if (['xydayuwu', 'hunxd'].includes(candidate) && (hasFive || (low > 0 && high > 0)))
    return '大／小於五唔可以有五，亦唔可以大小兩邊混合';

  const nums = suited.map((t) => (t % 9) + 1);
  const uniqueNums = new Set(nums);
  if (candidate === 'ershu' && uniqueNums.size !== 2) return '二數要啱啱只有兩個數字';
  if (candidate === 'sanshu' && uniqueNums.size !== 3) return '三數要啱啱只有三個數字';
  if (candidate === 'quandanshu' && nums.some((n) => n % 2 === 0)) return '全單數唔可以有雙數';
  if (candidate === 'quanshuangshu' && nums.some((n) => n % 2 === 1)) return '全雙數唔可以有單數';
  if (candidate === 'hundanshu' && nums.some((n) => n % 2 === 0)) return '混單數嘅數字牌全部要係單數';
  if (candidate === 'hunshuangshu' && nums.some((n) => n % 2 === 1)) return '混雙數嘅數字牌全部要係雙數';
  if (['quanjiangyan', 'hunjiangyan'].includes(candidate) && nums.some((n) => ![2, 5, 8].includes(n)))
    return '將眼系列只可以有二、五、八';

  return null;
}

export function manualBlockReason(
  candidate: string,
  input: HandInput,
  autoItems: FanResult[],
  manualIds: string[],
  repeatable = false
): string | null {
  if (!repeatable && manualIds.includes(candidate)) return '已經手動加咗呢項';
  if (autoItems.some((a) => covers(candidate, a.id))) return '自動判番已經計咗';

  const state = stateReason(candidate, input);
  if (state) return state;

  const activeAuto = autoToManualIds(autoItems);
  const active = [...new Set([...activeAuto, ...manualIds])];
  const liguOnly = ['sanld', 'sild', 'wuld', 'liuld', 'qild', 'ttlg', 'setongdui', 'sanyuanlg', 'sixilg'];
  if (liguOnly.includes(candidate) && !active.includes('ligu')) {
    return '呢項只適用於嚦咕嚦咕牌型';
  }
  for (const group of EXCLUSIVE_GROUPS) {
    if (!group.includes(candidate)) continue;
    const conflict = group.find((id) => id !== candidate && active.includes(id));
    if (conflict) return `同「${nameOf(conflict)}」唔可以同時計`;
  }

  for (const [source, targets] of Object.entries(INCLUDES)) {
    if (active.includes(source) && targets.includes(candidate)) return `已經包含喺「${nameOf(source)}」入面`;
  }

  // 高手動牌型可以取代自動低階牌型；若低階已係手動加入，就先叫用家移除。
  const covered = INCLUDES[candidate] ?? [];
  const manualConflict = covered.find((id) => manualIds.includes(id));
  if (manualConflict) return `請先移除手動加入嘅「${nameOf(manualConflict)}」`;
  return null;
}

// 手動高階牌型成立後，自動結果入面被包含嘅細項唔再重複計。
export function applyManualOverrides(
  autoItems: FanResult[],
  manualIds: string[],
  menqingFan = 5
): FanResult[] {
  let items = [...autoItems];
  for (const source of manualIds) {
    const targets = INCLUDES[source] ?? [];
    items = items.filter((a) => !targets.some((target) => covers(target, a.id)));
  }

  // 特殊自摸番種不另計自摸；若自動結果係門清一摸八，保留應有嘅門前清 5 番。
  const replacesZimo = manualIds.some((id) => (INCLUDES[id] ?? []).includes('zimo'));
  if (replacesZimo && items.some((i) => i.id === 'mqymb')) {
    items = items.flatMap((i) =>
      i.id === 'mqymb' ? [{ id: 'menqing', name: '門前清', fan: menqingFan, note: '特殊自摸牌型已取代自摸部分' }] : [i]
    );
  }
  return items;
}
