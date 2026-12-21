// 港式台牌番表（依據「港式台牌番表Wfc」整理）
// fan: 單一番數；[明, 暗]：可分明暗兩種計法

export type FanValue = number | [number, number];
export type FanOverrides = Record<string, FanValue>;

export interface FanItem {
  id: string;
  cat: string;
  name: string;
  fan: FanValue;
  note?: string;
  dualLabels?: [string, string];
  // 可重複疊加（如 槓上槓自摸 20/40/80/160、混帶X 疊加）
  repeatable?: boolean;
}

export interface CashItem {
  id: string;
  name: string;
  dai: number; // 底數，負數為賠
}

export const CATEGORIES = [
  '型式類',
  '花牌類',
  '狀態類',
  '時態類',
  '番子類',
  '四歸類',
  '般高類',
  '順子類',
  '刻子類',
  '么牌數字類',
  '組合類',
] as const;

export const FANS: FanItem[] = [
  // 型式類
  { id: 'duipeng', cat: '型式類', name: '對碰', fan: 1, note: '叫糊階段兩對對子叫糊' },
  { id: 'jiadu', cat: '型式類', name: '假獨', fan: 1, note: '看似單吊，實則叫幾扉' },
  { id: 'dudu', cat: '型式類', name: '獨獨', fan: 2, note: '食糊只叫一張牌' },
  { id: 'jiangyan', cat: '型式類', name: '將眼', fan: 2, note: '以二、五、八為眼' },
  { id: 'zhuang', cat: '型式類', name: '莊家', fan: 0, note: '2n+1，n 為冧莊次數，請自行乘計' },
  // 花牌類
  { id: 'wuhua', cat: '花牌類', name: '無花', fan: 1 },
  { id: 'lanhua', cat: '花牌類', name: '爛花', fan: 1, note: '摸到與方位不符的花牌' },
  { id: 'zhenghua', cat: '花牌類', name: '正花', fan: 2, note: '摸到與方位相符的花牌' },
  { id: 'wuzihua', cat: '花牌類', name: '無字花', fan: 5, note: '不含番子及花牌；不再計無字、無花' },
  { id: 'dahuahu', cat: '花牌類', name: '大花糊（八仙過海）', fan: 80, note: '集齊八花，可拉可計底' },
  // 狀態類
  { id: 'zimo', cat: '狀態類', name: '自摸', fan: 1 },
  { id: 'menqing', cat: '狀態類', name: '門前清（門清）', fan: 5, note: '無上碰明槓，允許暗槓' },
  { id: 'mqymb', cat: '狀態類', name: '門清一摸八', fan: 8, note: '門清自摸，已含自摸＋2 獎勴' },
  { id: 'ding', cat: '狀態類', name: '叮（叫糊、立直）', fan: 5 },
  { id: 'mqding', cat: '狀態類', name: '門清叮', fan: 15, note: '自摸另計門清一摸七' },
  { id: 'yifa', cat: '狀態類', name: '一發（即叮即食）', fan: 5 },
  { id: 'shiding', cat: '狀態類', name: '食叮', fan: 5 },
  { id: 'diding', cat: '狀態類', name: '地叮', fan: 30, note: '閒家摸第一張後叫糊（無上碰）' },
  { id: 'tianding', cat: '狀態類', name: '天叮（雙立直）', fan: 50, note: '起手叫糊' },
  { id: 'banqiuren', cat: '狀態類', name: '半求人', fan: 15, note: '全副落地獨獨自摸' },
  { id: 'quanqiuren', cat: '狀態類', name: '全求人', fan: 30, note: '全副落地獨獨出銃食糊' },
  { id: 'ypshuang', cat: '狀態類', name: '一炮雙響', fan: 5 },
  { id: 'ypsan', cat: '狀態類', name: '一炮三響', fan: 10 },
  { id: 'jstianhua', cat: '狀態類', name: '錦上添花', fan: [5, 10], dualLabels: ['雙響', '三響'], note: '一炮雙響 5／一炮三響 10（自摸踢半）' },
  // 時態類
  { id: 'gangshang', cat: '時態類', name: '槓上自摸', fan: 5, note: '不另計自摸' },
  { id: 'qianggang', cat: '時態類', name: '搶槓', fan: 5, note: '明槓出銃者全包' },
  { id: 'gsgzimo', cat: '時態類', name: '槓上槓自摸', fan: 20, note: '20/40/80/160，從槓兩次起計', repeatable: true },
  { id: 'qggs', cat: '時態類', name: '搶槓上槓', fan: 30 },
  { id: 'huashang', cat: '時態類', name: '花上自摸', fan: 3, note: '2n+1（1 花 3 番，每多加一次 +2 番）', repeatable: true },
  { id: 'hunhuagang', cat: '時態類', name: '混花槓自摸', fan: 10, note: '10/20/40/70/100/140', repeatable: true },
  { id: 'haidi', cat: '時態類', name: '海底撈月', fan: 5 },
  { id: 'hedi', cat: '時態類', name: '河底撈魚', fan: 5 },
  { id: 'mingsijue', cat: '時態類', name: '明四絕', fan: 5 },
  { id: 'mingbajue', cat: '時態類', name: '明八絕', fan: 10 },
  { id: 'mingshier', cat: '時態類', name: '明十二絕', fan: 20 },
  { id: 'shizhinei', cat: '時態類', name: '十隻內', fan: 10 },
  { id: 'qizhinei', cat: '時態類', name: '七隻內', fan: 20 },
  { id: 'sizhinei', cat: '時態類', name: '四隻內', fan: 40 },
  { id: 'renhu', cat: '時態類', name: '人糊', fan: 80 },
  { id: 'dihu', cat: '時態類', name: '地糊', fan: 100, note: '莊家打出第一隻出銃' },
  { id: 'tianhu', cat: '時態類', name: '天糊', fan: 120 },
  // 番子類
  { id: 'wuzi', cat: '番子類', name: '無字', fan: 1 },
  { id: 'fengpai', cat: '番子類', name: '風牌', fan: 1, note: '一組風牌刻子', repeatable: true },
  { id: 'zhengfeng', cat: '番子類', name: '正風', fan: 1, note: '與圈風相符另加' },
  { id: 'zhengwei', cat: '番子類', name: '正位', fan: 1, note: '與門風相符另加' },
  { id: 'sanyuan', cat: '番子類', name: '三元牌', fan: 2, note: '中／發／白刻子', repeatable: true },
  { id: 'xiaosanfeng', cat: '番子類', name: '小三風', fan: 20, note: '兩款風刻＋一款風眼' },
  { id: 'dasanfeng', cat: '番子類', name: '大三風', fan: 40 },
  { id: 'xiaosanyuan', cat: '番子類', name: '小三元', fan: 30 },
  { id: 'dasanyuan', cat: '番子類', name: '大三元', fan: 60 },
  { id: 'xiaosixi', cat: '番子類', name: '小四喜', fan: 80 },
  { id: 'dasixi', cat: '番子類', name: '大四喜', fan: 100 },
  { id: 'ziyise', cat: '番子類', name: '字一色', fan: 100 },
  // 四歸類
  { id: 'sgy1', cat: '四歸類', name: '四歸一', fan: [5, 10] },
  { id: 'sgy2', cat: '四歸類', name: '四歸二', fan: [10, 20] },
  { id: 'sgy4', cat: '四歸類', name: '四歸四', fan: [20, 40] },
  { id: 'bgs3', cat: '四歸類', name: '八歸三', fan: [30, 50] },
  { id: 'segs4', cat: '四歸類', name: '十二歸四', fan: [60, 100] },
  // 般高類
  { id: 'yibg', cat: '般高類', name: '一般高', fan: [5, 8] },
  { id: 'sanbg', cat: '般高類', name: '三般高', fan: [15, 30] },
  { id: 'sibg', cat: '般高類', name: '四般高', fan: [30, 60] },
  { id: 'shuangbg', cat: '般高類', name: '雙般高', fan: [15, 30] },
  // 順子類
  { id: 'pinghu', cat: '順子類', name: '平糊', fan: 5, note: '全順子，眼可為番子' },
  { id: 'wzfdph', cat: '順子類', name: '無字花大平糊', fan: 15 },
  { id: 'laoshao', cat: '順子類', name: '老少順', fan: [3, 5] },
  { id: 'xixiangfeng', cat: '順子類', name: '喜相逢', fan: [3, 5] },
  { id: 'sanetongshun', cat: '順子類', name: '三色同順', fan: [10, 20] },
  { id: 'sansbg', cat: '順子類', name: '三色三步高', fan: [10, 15] },
  { id: 'yssbg', cat: '順子類', name: '一色三步高', fan: [15, 20] },
  { id: 'sanwbg', cat: '順子類', name: '三色五步高', fan: [40, 60] },
  { id: 'yswbg', cat: '順子類', name: '一色五步高（穿雲箭）', fan: [60, 80] },
  { id: 'zlong', cat: '順子類', name: '雜龍（彩龍）', fan: [10, 15] },
  { id: 'qinglong', cat: '順子類', name: '清龍（一條龍）', fan: [15, 20] },
  // 刻子類
  { id: 'gang', cat: '刻子類', name: '槓', fan: 0, note: '明／加槓 1，暗槓 2；請用現金獎欄的暗槓或自行加 1' },
  { id: 'shuangaike', cat: '刻子類', name: '雙暗刻', fan: 5 },
  { id: 'sanaike', cat: '刻子類', name: '三暗刻', fan: 10 },
  { id: 'siake', cat: '刻子類', name: '四暗刻', fan: 30 },
  { id: 'wuaike', cat: '刻子類', name: '五暗刻', fan: 80, note: '不另計對對糊' },
  { id: 'ergang', cat: '刻子類', name: '二槓', fan: 10 },
  { id: 'sangang', cat: '刻子類', name: '三槓', fan: 30 },
  { id: 'sigang', cat: '刻子類', name: '四槓', fan: 70 },
  { id: 'wugang', cat: '刻子類', name: '五槓', fan: 160 },
  { id: 'laoshaoke', cat: '刻子類', name: '老少刻', fan: 5, note: '同一花色一、九兩刻' },
  { id: 'shuangtongke', cat: '刻子類', name: '雙同刻', fan: 5 },
  { id: 'xsstke', cat: '刻子類', name: '小三色同刻', fan: 15 },
  { id: 'dsstke', cat: '刻子類', name: '大三色同刻', fan: 30 },
  { id: 'quanxiongdi', cat: '刻子類', name: '全兄弟', fan: 80 },
  { id: 'shuanglianke', cat: '刻子類', name: '雙連刻', fan: 5 },
  { id: 'xsslk', cat: '刻子類', name: '小三連刻', fan: 10 },
  { id: 'dsslk', cat: '刻子類', name: '大三連刻', fan: 20 },
  { id: 'xsslk4', cat: '刻子類', name: '小四連刻', fan: 30 },
  { id: 'dsslk4', cat: '刻子類', name: '大四連刻', fan: 40 },
  { id: 'xwlk5', cat: '刻子類', name: '小五連刻', fan: 60 },
  { id: 'dwlk5', cat: '刻子類', name: '大五連刻', fan: 100, note: '另計對對糊' },
  { id: 'liulk', cat: '刻子類', name: '六連刻', fan: 240 },
  { id: 'ddh', cat: '刻子類', name: '對對糊', fan: 40 },
  { id: 'kkh', cat: '刻子類', name: '坎坎胡', fan: 120, note: '門清對對糊無槓' },
  { id: 'nali', cat: '刻子類', name: '廿二羅漢', fan: 160, note: '五對槓' },
  { id: 'xszlk', cat: '刻子類', name: '小三雜連刻', fan: 5 },
  { id: 'dszlk', cat: '刻子類', name: '大三雜連刻', fan: 10 },
  { id: 'xszlk4', cat: '刻子類', name: '小四雜連刻', fan: 15 },
  { id: 'dszlk4', cat: '刻子類', name: '大四雜連刻', fan: 20 },
  { id: 'xwzlk5', cat: '刻子類', name: '小五雜連刻', fan: 30 },
  { id: 'dwzlk5', cat: '刻子類', name: '大五雜連刻', fan: 50 },
  { id: 'liuzlk', cat: '刻子類', name: '六雜連刻', fan: 80 },
  // 么牌數字類
  { id: 'duanyao', cat: '么牌數字類', name: '斷么九', fan: 5 },
  { id: 'quewu', cat: '么牌數字類', name: '缺五', fan: 5 },
  { id: 'hunquandai', cat: '么牌數字類', name: '混全帶么', fan: 30 },
  { id: 'chunquandai', cat: '么牌數字類', name: '純全帶么', fan: 60 },
  { id: 'hunyy', cat: '么牌數字類', name: '混么九（花么）', fan: 60 },
  { id: 'qingyy', cat: '么牌數字類', name: '清么九', fan: 120 },
  { id: 'hundaiX', cat: '么牌數字類', name: '混帶X', fan: 20, note: '每多一個 X 加 10', repeatable: true },
  { id: 'quandaiX', cat: '么牌數字類', name: '全帶X（滿庭芳）', fan: 100 },
  // 組合類
  { id: 'queyimen', cat: '組合類', name: '缺一門', fan: 5 },
  { id: 'wumenqi', cat: '組合類', name: '五門齊', fan: [10, 15], dualLabels: ['小', '大'], note: '小五門齊 10／大五門齊 15' },
  { id: 'qimenqi', cat: '組合類', name: '七門齊', fan: [15, 20], dualLabels: ['小', '大'], note: '小七門齊 15／大七門齊 20' },
  { id: 'hunyise', cat: '組合類', name: '混一色', fan: 40 },
  { id: 'qingyise', cat: '組合類', name: '清一色', fan: 100 },
  { id: 'jihu', cat: '組合類', name: '雞糊（大雞）', fan: 30, note: '須番子眼、副露1-4次、叫兩扉' },
  { id: 'yahu', cat: '組合類', name: '鴨胡', fan: 15, note: '自摸雞糊' },
  { id: 'ligu', cat: '組合類', name: '嚦咕嚦咕', fan: [50, 60], dualLabels: ['八對', '八飛'], note: '八對子 50／八飛 60' },
  { id: 'sanld', cat: '組合類', name: '三連對', fan: 5 },
  { id: 'sild', cat: '組合類', name: '四連對', fan: 10 },
  { id: 'wuld', cat: '組合類', name: '五連對', fan: 20 },
  { id: 'liuld', cat: '組合類', name: '六連對', fan: 40 },
  { id: 'qild', cat: '組合類', name: '七連對', fan: 80 },
  { id: 'ttlg', cat: '組合類', name: '通天嚦咕', fan: 140 },
  { id: 'setongdui', cat: '組合類', name: '三色同對', fan: 10 },
  { id: 'sanyuanlg', cat: '組合類', name: '三元嚦咕', fan: 20 },
  { id: 'sixilg', cat: '組合類', name: '四喜嚦咕', fan: 30 },
  { id: 'shiliu', cat: '組合類', name: '十六不搭', fan: [50, 60], dualLabels: ['一般', '十六飛'], note: '50；十六飛 60；不搭雜龍另加 20' },
  { id: 'xydayuwu', cat: '組合類', name: '小／大於五', fan: 50 },
  { id: 'hunxd', cat: '組合類', name: '混大／細', fan: 10 },
  { id: 'ershu', cat: '組合類', name: '二數', fan: 100 },
  { id: 'sanshu', cat: '組合類', name: '三數', fan: 50 },
  { id: 'quandanshu', cat: '組合類', name: '全單數', fan: 60 },
  { id: 'hundanshu', cat: '組合類', name: '混單數', fan: 10 },
  { id: 'quanshuangshu', cat: '組合類', name: '全雙數', fan: 70 },
  { id: 'hunshuangshu', cat: '組合類', name: '混雙數', fan: 10 },
  { id: 'quanjiangyan', cat: '組合類', name: '全將眼', fan: 80 },
  { id: 'hunjiangyan', cat: '組合類', name: '混將眼', fan: 15 },
  { id: 'quanzimei', cat: '組合類', name: '全姊妹', fan: 30 },
  { id: 'shisanyao', cat: '組合類', name: '十三么', fan: [100, 120], dualLabels: ['一般', '十三飛'], note: '100／十三飛 120' },
];

export const CASH: CashItem[] = [
  { id: 'weitou', name: '圍骰', dai: 1 },
  { id: 'sanchat', name: '123 / 456', dai: -1 },
  { id: 'angang', name: '暗槓', dai: 1 },
  { id: 'tiangang', name: '天槓', dai: 2 },
  { id: 'yitaicao', name: '一台草', dai: 0.5 },
  { id: 'yitaihua', name: '一台花', dai: 1 },
  { id: 'zhui', name: '追', dai: -1 },
  { id: 'jiazhui', name: '假追', dai: -0.5 },
  { id: 'banzhui', name: '半追', dai: -0.5 },
  { id: 'xxg', name: '小相公', dai: -1 },
  { id: 'dxg', name: '大相公', dai: -2 },
  { id: 'qiqiangyi', name: '七搶一／一搶七', dai: 6 },
];

export function fanValue(item: FanItem, concealed: boolean, override?: FanValue): number {
  const value = override ?? item.fan;
  if (Array.isArray(value)) return concealed ? value[1] : value[0];
  return value;
}

export function fanLabel(item: FanItem, override?: FanValue): string {
  const value = override ?? item.fan;
  if (Array.isArray(value)) return `${value[0]}/${value[1]}`;
  if (value > 0 || override !== undefined) return `${value}`;
  return '—';
}

// 自動判番 ID 對應番表 ID；有啲自動 ID 會帶花色、數字或牌張後綴。
const AUTO_PATTERNS: Record<string, RegExp> = {
  laoshao: /^laoshao[012]$/,
  laoshaoke: /^laoshaoke[012]?$/,
  xixiangfeng: /^xxf\d+$/,
  sanetongshun: /^ssts\d+$/,
  sansbg: /^ssbg3$/,
  yssbg: /^yssbg[012]$/,
  sanwbg: /^sswbg$/,
  zlong: /^zalong$/,
  qinglong: /^qinglong[012]$/,
  shuangtongke: /^stk\d+$/,
  xsstke: /^xstk\d+$/,
  dsstke: /^dstk\d+$/,
  shuanglianke: /^sslk[012]$/,
  xsslk: /^xsslk[012]$/,
  dsslk: /^dslk3[012]$/,
  xsslk4: /^xslk4[012]$/,
  dsslk4: /^dslk4[012]$/,
  xwlk5: /^xwlk5[012]$/,
  dwlk5: /^dwlk5[012]$/,
  liulk: /^liulk[012]$/,
  sgy1: /^sgy1_\d+$/,
  sgy2: /^sgy2_\d+$/,
  sgy4: /^sgy4_\d+$/,
  fengpai: /^feng[0-3]$/,
  zhengfeng: /^zhengfeng[0-3]$/,
  zhengwei: /^zhengwei[0-3]$/,
  sanyuan: /^sy\d+$/,
  xydayuwu: /^(xiaoyuwu|dayuwu)$/,
  hunxd: /^(hunxiao|hunda)$/,
  setongdui: /^setongdui\d*$/,
};

export function covers(manualId: string, autoId: string): boolean {
  return manualId === autoId || !!AUTO_PATTERNS[manualId]?.test(autoId);
}

export function autoFanId(autoId: string): string | null {
  if (FANS.some((f) => f.id === autoId)) return autoId;
  return Object.keys(AUTO_PATTERNS).find((id) => covers(id, autoId)) ?? null;
}

export function isAutoFanCustomized(autoId: string, overrides: FanOverrides): boolean {
  const id = autoFanId(autoId);
  return !!id && overrides[id] !== undefined;
}

interface AutoFanLike {
  id: string;
  name: string;
  fan: number;
  note?: string;
}

// 每個拆解都套用自訂番數，再比較總番；正花／爛花按每隻嘅設定乘返數目。
export function applyAutoFanOverrides<T extends AutoFanLike>(
  items: T[],
  overrides: FanOverrides,
  flowers?: { zhengFlowers: number; lanFlowers: number }
): T[] {
  return items.map((item) => {
    const id = autoFanId(item.id);
    const definition = id ? FANS.find((f) => f.id === id) : undefined;
    const custom = id ? overrides[id] : undefined;
    if (!definition || custom === undefined) return item;

    let fan = item.fan;
    if (Array.isArray(definition.fan) && Array.isArray(custom)) {
      const concealed = item.fan === definition.fan[1] && definition.fan[0] !== definition.fan[1];
      fan = custom[concealed ? 1 : 0];
    } else if (typeof definition.fan === 'number' && typeof custom === 'number') {
      fan = custom;
      if (item.id === 'zhenghua') fan = custom * Math.max(1, flowers?.zhengFlowers ?? 1);
      if (item.id === 'lanhua') fan = custom * Math.max(1, flowers?.lanFlowers ?? 1);
    }
    return fan === item.fan ? item : { ...item, fan };
  });
}

const STORAGE_KEY = 'hk-mahjong-fan-overrides-v1';
const validNumber = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 9999;

// 只保留有效而且同預設不同嘅數值，避免舊版資料或手改 localStorage 整壞計算。
export function normalizeFanOverrides(value: unknown): FanOverrides {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const source = value as Record<string, unknown>;
  const result: FanOverrides = {};
  for (const item of FANS) {
    if (item.fan === 0) continue;
    const candidate = source[item.id];
    if (Array.isArray(item.fan)) {
      if (
        Array.isArray(candidate) &&
        candidate.length === 2 &&
        validNumber(candidate[0]) &&
        validNumber(candidate[1])
      ) {
        if (candidate[0] !== item.fan[0] || candidate[1] !== item.fan[1])
          result[item.id] = [candidate[0], candidate[1]];
      }
    } else if (validNumber(candidate) && candidate !== item.fan) {
      result[item.id] = candidate;
    }
  }
  return result;
}

export function loadFanOverrides(): FanOverrides {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeFanOverrides(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

export function saveFanOverrides(overrides: FanOverrides): FanOverrides {
  const clean = normalizeFanOverrides(overrides);
  try {
    if (Object.keys(clean).length === 0) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // 私密瀏覽或儲存額滿時仍可在今次使用，只係唔保證重新整理後保留。
  }
  return clean;
}
