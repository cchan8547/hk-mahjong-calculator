import { describe, it, expect } from 'vitest';
import { FANS, fanValue, normalizeFanOverrides } from '@/data/fans';
import { calculateFan, previewWaits, type HandInput, type Tile } from './mahjong';

const T = (s: 't' | 's' | 'w', n: number): Tile =>
  (s === 't' ? 0 : s === 's' ? 9 : 18) + n - 1;
const DONG = 27, NAN = 28, ZHONG = 31, FA = 32, BAI = 33;

function base(hand: Tile[], winTile: Tile, extra: Partial<HandInput> = {}): HandInput {
  return {
    hand,
    winTile,
    melds: [],
    zimo: false,
    dealer: false,
    dealerStreak: 0,
    roundWind: 0,
    seatWind: 0,
    zhengFlowers: 0,
    lanFlowers: 0,
    ...extra,
  };
}

const names = (r: ReturnType<typeof calculateFan>) => r.items.map((i) => i.name).join(' | ');

describe('港式台牌判番', () => {
  it('平糊：全順子', () => {
    // 123筒 456筒 789索 234萬 56萬 + 眼 99索，食 7萬
    const hand = [
      T('t',1),T('t',2),T('t',3),
      T('t',4),T('t',5),T('t',6),
      T('s',7),T('s',8),T('s',9),
      T('w',2),T('w',3),T('w',4),
      T('w',5),T('w',6),
      T('s',9),T('s',9),
    ];
    const r = calculateFan(base(hand, T('w',7)));
    expect(r.ok).toBe(true);
    expect(names(r)).toContain('平糊');
    expect(names(r)).toContain('無字花大平糊');
    expect(names(r)).not.toContain('對對糊');
  });

  it('對對糊＋混一色', () => {
    // 碰出 111筒；手牌 333 555 777筒 99筒 東東，食 9筒
    const hand = [
      T('t',3),T('t',3),T('t',3),
      T('t',5),T('t',5),T('t',5),
      T('t',7),T('t',7),T('t',7),
      T('t',9),T('t',9),
      DONG,DONG,
    ];
    const r = calculateFan(base(hand, T('t',9), {
      melds: [{ type: 'pong', tiles: [T('t',1),T('t',1),T('t',1)] }],
    }));
    expect(r.ok).toBe(true);
    expect(names(r)).toContain('對對糊');
    expect(names(r)).toContain('混一色');
    expect(names(r)).toContain('老少刻'); // 一筒九筒刻
  });

  it('清一色', () => {
    const hand = [
      T('s',1),T('s',2),T('s',3),
      T('s',2),T('s',3),T('s',4),
      T('s',5),T('s',6),T('s',7),
      T('s',6),T('s',7),T('s',8),
      T('s',9),T('s',9),
      T('s',4),T('s',5),
    ];
    const r = calculateFan(base(hand, T('s',6)));
    expect(r.ok).toBe(true);
    expect(names(r)).toContain('清一色');
    expect(names(r)).not.toContain('混一色');
  });

  it('大三元', () => {
    const hand = [
      ZHONG,ZHONG,ZHONG, FA,FA,FA, BAI,BAI,
      T('t',2),T('t',3),T('t',4),
      T('s',5),T('s',6),T('s',7),
      T('w',8),T('w',8),
    ];
    const r = calculateFan(base(hand, BAI));
    expect(r.ok).toBe(true);
    expect(names(r)).toContain('大三元');
    expect(names(r)).not.toContain('三元牌');
  });

  it('清么九：全么九刻，不另計對對糊', () => {
    const hand = [
      T('t',1),T('t',1),T('t',1),
      T('t',9),T('t',9),T('t',9),
      T('s',1),T('s',1),T('s',1),
      T('w',9),T('w',9),T('w',9),
      T('s',9),T('s',9),
      T('w',1),T('w',1),
    ];
    const r = calculateFan(base(hand, T('w',1)));
    expect(r.ok).toBe(true);
    expect(names(r)).toContain('清么九');
    expect(names(r)).not.toContain('對對糊');
  });

  it('門清一摸八', () => {
    const hand = [
      T('t',1),T('t',2),T('t',3),
      T('t',4),T('t',5),T('t',6),
      T('s',7),T('s',8),T('s',9),
      T('w',2),T('w',3),T('w',4),
      T('w',5),T('w',6),
      T('s',9),T('s',9),
    ];
    const r = calculateFan(base(hand, T('w',7), { zimo: true }));
    expect(names(r)).toContain('門清一摸八');
    expect(names(r)).not.toContain('門前清');
  });

  it('有副露就唔係門清', () => {
    const hand = [
      T('t',4),T('t',5),T('t',6),
      T('s',7),T('s',8),T('s',9),
      T('w',2),T('w',3),T('w',4),
      T('w',5),T('w',6),
      T('s',9),T('s',9),
    ];
    const r = calculateFan(base(hand, T('w',7), {
      zimo: true,
      melds: [{ type: 'pong', tiles: [T('t',1),T('t',1),T('t',1)] }],
    }));
    expect(r.ok).toBe(true);
    expect(names(r)).not.toContain('門清一摸八');
    expect(names(r)).not.toContain('門前清');
    expect(names(r)).toContain('自摸');
  });

  it('十三么', () => {
    const hand = [
      T('t',1),T('t',9),T('s',1),T('s',9),T('w',1),T('w',9),
      DONG,NAN,29,30,ZHONG,FA,BAI,
      DONG, // 東做眼
      T('t',2),T('t',3),
    ];
    const r = calculateFan(base(hand, T('t',4)));
    expect(r.ok).toBe(true);
    expect(names(r)).toContain('十三么');
    expect(r.total).toBeGreaterThanOrEqual(100);
  });

  it('嚦咕八飛：七對＋一刻', () => {
    const hand = [
      T('t',1),T('t',1), T('t',2),T('t',2), T('s',3),T('s',3),
      T('s',4),T('s',4), T('w',5),T('w',5), T('w',6),T('w',6),
      ZHONG,ZHONG,
      T('t',7),T('t',7),
    ];
    const r = calculateFan(base(hand, T('t',7)));
    expect(r.ok).toBe(true);
    expect(names(r)).toContain('嚦咕嚦咕（八飛）');
  });

  it('老少刻：三個一筒＋三個九筒', () => {
    const hand = [
      T('t',1),T('t',1),T('t',1),
      T('t',9),T('t',9),T('t',9),
      T('s',2),T('s',3),T('s',4),
      T('w',5),T('w',6),T('w',7),
      ZHONG,ZHONG,
      T('s',6),T('s',7),
    ];
    const r = calculateFan(base(hand, T('s',8)));
    expect(r.ok).toBe(true);
    expect(names(r)).toContain('老少刻（筒）');
    expect(r.items.find((i) => i.name.startsWith('老少刻'))?.fan).toBe(5);
  });

  it('莊家冧莊 2n+1', () => {
    const hand = [
      T('t',1),T('t',2),T('t',3),
      T('t',4),T('t',5),T('t',6),
      T('s',7),T('s',8),T('s',9),
      T('w',2),T('w',3),T('w',4),
      T('w',5),T('w',6),
      T('s',9),T('s',9),
    ];
    const r = calculateFan(base(hand, T('w',7), { dealer: true, dealerStreak: 2 }));
    expect(r.items.find((i) => i.id === 'zhuang')?.fan).toBe(5);
  });

  it('全求人：五副露＋單吊出銃', () => {
    const hand = [ZHONG];
    const r = calculateFan(base(hand, ZHONG, {
      melds: [
        { type: 'pong', tiles: [T('t',1),T('t',1),T('t',1)] },
        { type: 'pong', tiles: [T('s',2),T('s',2),T('s',2)] },
        { type: 'chow', tiles: [T('w',3),T('w',4),T('w',5)] },
        { type: 'chow', tiles: [T('t',4),T('t',5),T('t',6)] },
        { type: 'ming', tiles: [T('s',9),T('s',9),T('s',9),T('s',9)] },
      ],
    }));
    expect(r.ok).toBe(true);
    expect(names(r)).toContain('全求人');
  });

  it('六連刻：不另計對對糊、清一色、坎坎胡', () => {
    // 111 222 333 444 555筒＋66筒眼，食 5筒
    const hand = [0,0,0,1,1,1,2,2,2,3,3,3,4,4,5,5];
    const r = calculateFan(base(hand, 4));
    expect(r.ok).toBe(true);
    expect(names(r)).toContain('六連刻');
    expect(names(r)).not.toContain('對對糊');
    expect(names(r)).not.toContain('清一色');
    expect(names(r)).not.toContain('坎坎胡');
  });

  it('無字花取代無字、無花', () => {
    // 111 222 333 444筒 55筒＋66筒眼，全無字無花
    const hand = [0,0,0,1,1,1,2,2,2,3,3,3,4,4,5,5];
    const r = calculateFan(base(hand, 4));
    expect(r.ok).toBe(true);
    expect(names(r)).toContain('無字花');
    expect(r.items.some((i) => i.id === 'wuzi')).toBe(false);
    expect(r.items.some((i) => i.id === 'wuhua')).toBe(false);
  });

  it('門清一摸八已包含門前清同自摸', () => {
    const hand = [
      T('t',1),T('t',2),T('t',3),
      T('t',4),T('t',5),T('t',6),
      T('s',7),T('s',8),T('s',9),
      T('w',2),T('w',3),T('w',4),
      T('w',5),T('w',6),
      T('s',9),T('s',9),
    ];
    const r = calculateFan(base(hand, T('w',7), { zimo: true }));
    expect(r.items.some((i) => i.id === 'mqymb')).toBe(true);
    expect(r.items.some((i) => i.id === 'menqing')).toBe(false);
    expect(r.items.some((i) => i.id === 'zimo')).toBe(false);
  });

  it('食糊張係 1筒（內部編號 0）都計到', () => {
    // 手牌 11筒 222索 333萬 444筒 999索 中中，食 1筒 補成 111筒刻
    const hand = [0,0, 10,10,10, 20,20,20, 3,3,3, 17,17,17, 31,31];
    const r = calculateFan(base(hand, 0));
    expect(r.ok).toBe(true);
    expect(names(r)).toContain('坎坎胡');
    expect(r.total).toBeGreaterThan(0);
  });

  it('張數唔啱會報錯', () => {
    const r = calculateFan(base([T('t',1), T('t',2)], T('t',3)));
    expect(r.ok).toBe(false);
  });

  it('雜龍有多種配搭都只計一次', () => {
    // 123筒×2、456索、789萬、555筒、中眼
    const hand = [0,1,2,0,1,2,12,13,14,24,25,26,4,4,4,ZHONG];
    const r = calculateFan(base(hand, ZHONG));
    expect(r.ok).toBe(true);
    expect(r.items.filter((i) => i.id === 'zalong')).toHaveLength(1);
    expect(r.total).toBe(31);
  });

  it('四歸一：一刻＋一順', () => {
    // 222萬＋123萬、456筒、789索、東刻、中眼
    const hand = [19,19,19,18,19,20,3,4,5,15,16,17,DONG,DONG,DONG,ZHONG];
    const r = calculateFan(base(hand, ZHONG));
    expect(r.ok).toBe(true);
    expect(r.items.filter((i) => i.id.startsWith('sgy1_'))).toHaveLength(1);
    expect(r.items.find((i) => i.id.startsWith('sgy1_'))?.fan).toBe(10);
    expect(r.items.some((i) => i.id.startsWith('sgy2_'))).toBe(false);
  });

  it('四歸二：兩順＋一眼', () => {
    // 55萬眼＋345萬＋456萬、111筒、789索、東刻
    const hand = [22,22,20,21,22,21,22,23,0,0,0,15,16,17,DONG,DONG];
    const r = calculateFan(base(hand, DONG));
    expect(r.ok).toBe(true);
    expect(r.items.filter((i) => i.id.startsWith('sgy2_'))).toHaveLength(1);
    expect(r.items.find((i) => i.id.startsWith('sgy2_'))?.fan).toBe(20);
    expect(r.items.some((i) => i.id.startsWith('sgy1_'))).toBe(false);
  });

  it('四歸四：四個順子各用一張', () => {
    // 123筒×4、東刻、中眼；1／2／3筒各自四歸四
    const hand = [0,1,2,0,1,2,0,1,2,0,1,2,DONG,DONG,DONG,ZHONG];
    const r = calculateFan(base(hand, ZHONG));
    expect(r.ok).toBe(true);
    expect(r.items.filter((i) => i.id.startsWith('sgy4_'))).toHaveLength(3);
    expect(r.items.some((i) => i.id.startsWith('sgy1_') || i.id.startsWith('sgy2_'))).toBe(false);
  });

  it('八歸三取代兩個四歸一', () => {
    // 333萬＋444萬＋345萬、111筒、東刻、中眼
    const hand = [20,20,20,21,21,21,20,21,22,0,0,0,DONG,DONG,DONG,ZHONG];
    const r = calculateFan(base(hand, ZHONG));
    expect(r.ok).toBe(true);
    expect(r.items.filter((i) => i.id === 'bgs3')).toHaveLength(1);
    expect(r.items.find((i) => i.id === 'bgs3')?.fan).toBe(50);
    expect(r.items.some((i) => i.id.startsWith('sgy1_'))).toBe(false);
  });

  it('五槓計 160，唔會誤落四槓', () => {
    const r = calculateFan(base([ZHONG], ZHONG, {
      melds: [
        { type: 'an', tiles: [0,0,0,0] },
        { type: 'ming', tiles: [1,1,1,1] },
        { type: 'an', tiles: [11,11,11,11] },
        { type: 'ming', tiles: [21,21,21,21] },
        { type: 'an', tiles: [DONG,DONG,DONG,DONG] },
      ],
    }));
    expect(r.ok).toBe(true);
    expect(r.items.find((i) => i.id === 'wugang')?.fan).toBe(160);
    expect(r.items.some((i) => i.id === 'sigang')).toBe(false);
  });

  it('自訂大三風會用 60 番取代預設 40 番', () => {
    // 東南西三刻＋123筒＋456索＋88萬眼
    const hand = [DONG,DONG,DONG,NAN,NAN,NAN,29,29,29,0,1,2,12,13,14,25];
    const standard = calculateFan(base(hand, 25));
    const custom = calculateFan(base(hand, 25), { dasanfeng: 60 });
    expect(standard.items.find((i) => i.id === 'dasanfeng')?.fan).toBe(40);
    expect(custom.items.find((i) => i.id === 'dasanfeng')?.fan).toBe(60);
    expect(custom.total).toBe(standard.total + 20);
  });

  it('明暗兩計會揀自訂暗番，手動計值亦用同一設定', () => {
    const hand = [0,1,2,0,1,2,12,13,14,24,25,26,4,4,4,ZHONG];
    const r = calculateFan(base(hand, ZHONG), { yibg: [7, 16] });
    expect(r.items.find((i) => i.id === 'yibg')?.fan).toBe(16);
    const item = FANS.find((f) => f.id === 'dasanfeng')!;
    expect(fanValue(item, false, 60)).toBe(60);
  });

  it('自訂正花係每隻番數，會乘返花牌數目', () => {
    const hand = [
      T('t',1),T('t',2),T('t',3),
      T('t',4),T('t',5),T('t',6),
      T('s',7),T('s',8),T('s',9),
      T('w',2),T('w',3),T('w',4),
      T('w',5),T('w',6),
      T('s',9),T('s',9),
    ];
    const r = calculateFan(base(hand, T('w',7), { zhengFlowers: 2 }), { zhenghua: 3 });
    expect(r.items.find((i) => i.id === 'zhenghua')?.fan).toBe(6);
  });

  it('自訂番數資料會過濾無效數值同未修改項目', () => {
    expect(normalizeFanOverrides({
      dasanfeng: 60,
      qingyise: 100,
      yibg: [7, 16],
      wuhua: -1,
      zimo: 1.5,
      zlong: [10, 'bad'],
    })).toEqual({ dasanfeng: 60, yibg: [7, 16] });
  });

  it('三色三步高：支援筒、萬、索等全部 6 種花色順序', () => {
    // 123筒、234萬、345索、567索、678萬 + 99筒眼，食 9筒
    const hand = [
      T('t', 1), T('t', 2), T('t', 3),
      T('w', 2), T('w', 3), T('w', 4),
      T('s', 3), T('s', 4), T('s', 5),
      T('s', 5), T('s', 6), T('s', 7),
      T('w', 6), T('w', 7), T('w', 8),
      T('t', 9),
    ];
    const r = calculateFan(base(hand, T('t', 9), { zimo: true, dealer: true, dealerStreak: 1, zhengFlowers: 1 }));
    expect(r.ok).toBe(true);
    expect(r.items.find((i) => i.id === 'ssbg3')?.fan).toBe(15); // 全暗三色三步高 15
    const rExposed = calculateFan(
      base(
        [
          T('w', 2), T('w', 3), T('w', 4),
          T('s', 3), T('s', 4), T('s', 5),
          T('s', 5), T('s', 6), T('s', 7),
          T('w', 6), T('w', 7), T('w', 8),
          T('t', 9),
        ],
        T('t', 9),
        {
          zimo: true,
          dealer: true,
          dealerStreak: 1,
          zhengFlowers: 1,
          melds: [{ type: 'chow', tiles: [T('t', 1), T('t', 2), T('t', 3)] }],
        }
      )
    );
    expect(rExposed.ok).toBe(true);
    expect(rExposed.items.find((i) => i.id === 'ssbg3')?.fan).toBe(10);
  });

  it('十三么（17 張）：支援配 123 順子、番子刻子及十三飛判定', () => {
    // 13 么九番子 + 1筒做眼 + 123萬順子（食 3萬 -> 一般十三么 100 番）
    const handWith123 = [
      T('t', 1), T('t', 9), T('s', 1), T('s', 9), T('w', 1), T('w', 9),
      DONG, NAN, 29, 30, ZHONG, FA, BAI,
      T('t', 1),
      T('w', 1), T('w', 2),
    ];
    const r1 = calculateFan(base(handWith123, T('w', 3)));
    expect(r1.ok).toBe(true);
    expect(r1.items.find((i) => i.id === 'shisanyao')?.fan).toBe(100);

    // 13 么九番子 + 123萬已完成 + 食發財成眼 -> 十三飛 120 番
    const hand13Way = [
      T('t', 1), T('t', 9), T('s', 1), T('s', 9), T('w', 1), T('w', 9),
      DONG, NAN, 29, 30, ZHONG, FA, BAI,
      T('w', 1), T('w', 2), T('w', 3),
    ];
    const r2 = calculateFan(base(hand13Way, FA));
    expect(r2.ok).toBe(true);
    expect(r2.items.find((i) => i.id === 'shisanyao')?.fan).toBe(120);

    // 13 么九番子 + 1筒眼 + 東東東刻子
    const handHonorTri = [
      T('t', 1), T('t', 9), T('s', 1), T('s', 9), T('w', 1), T('w', 9),
      DONG, NAN, 29, 30, ZHONG, FA, BAI,
      T('t', 1),
      DONG, DONG,
    ];
    const r3 = calculateFan(base(handHonorTri, DONG));
    expect(r3.ok).toBe(true);
    expect(r3.items.some((i) => i.id === 'shisanyao')).toBe(true);
  });

  it('字一色：唔會誤觸混么九，並保留坎坎胡／對對糊', () => {
    const hand = [
      DONG, DONG, DONG,
      NAN, NAN, NAN,
      29, 29, 29,
      ZHONG, ZHONG, ZHONG,
      FA, FA, FA,
      BAI,
    ];
    const r = calculateFan(base(hand, BAI));
    expect(r.ok).toBe(true);
    expect(r.items.some((i) => i.id === 'ziyise')).toBe(true);
    expect(r.items.some((i) => i.id === 'kkh')).toBe(true);
    expect(r.items.some((i) => i.id === 'hunyy')).toBe(false);
  });

  it('三色五步高唔會因對眼係第三門花色而誤判；一色三步高唔受第四組明順降級', () => {
    // 五組順子只有筒、索兩門，對眼係 99萬 -> 唔可以計三色五步高
    const handFalse5 = [
      T('t', 1), T('t', 2), T('t', 3),
      T('t', 2), T('t', 3), T('t', 4),
      T('s', 3), T('s', 4), T('s', 5),
      T('s', 4), T('s', 5), T('s', 6),
      T('s', 5), T('s', 6), T('s', 7),
      T('w', 9),
    ];
    const rFalse = calculateFan(base(handFalse5, T('w', 9)));
    expect(rFalse.items.some((i) => i.id === 'sswbg')).toBe(false);

    // 暗牌 123、234、345筒 + 明上 789筒 + 東刻 + 中眼 -> 一色三步高仍計暗 20 番
    const handYssbg = [
      T('t', 1), T('t', 2), T('t', 3),
      T('t', 2), T('t', 3), T('t', 4),
      T('t', 3), T('t', 4), T('t', 5),
      DONG, DONG, DONG,
      ZHONG,
    ];
    const rYssbg = calculateFan(
      base(handYssbg, ZHONG, {
        melds: [{ type: 'chow', tiles: [T('t', 7), T('t', 8), T('t', 9)] }],
      })
    );
    expect(rYssbg.items.find((i) => i.id === 'yssbg0')?.fan).toBe(20);
  });

  it('獨獨真・唯一聽牌判定：22345 叫二五唔計獨獨，純卡窿 13 食 2 計獨獨', () => {
    // 2345筒 (叫 2, 5筒) + 789索 + 123萬 + 789萬 + 東刻，食 2筒 -> 唔係獨獨
    const multiWaitHand = [
      T('t', 2), T('t', 3), T('t', 4), T('t', 5),
      T('s', 7), T('s', 8), T('s', 9),
      T('w', 1), T('w', 2), T('w', 3),
      T('w', 7), T('w', 8), T('w', 9),
      DONG, DONG, DONG,
    ];
    const rMulti = calculateFan(base(multiWaitHand, T('t', 2)));
    expect(rMulti.ok).toBe(true);
    expect(rMulti.items.some((i) => i.id === 'dudu')).toBe(false);

    // 純卡窿：13筒 + 789索 + 123萬 + 789萬 + 東刻 + 中中眼，食 2筒 -> 唯一叫 2筒，計獨獨 2 番
    const closedWaitHand = [
      T('t', 1), T('t', 3),
      T('s', 7), T('s', 8), T('s', 9),
      T('w', 1), T('w', 2), T('w', 3),
      T('w', 7), T('w', 8), T('w', 9),
      DONG, DONG, DONG,
      ZHONG, ZHONG,
    ];
    const rClosed = calculateFan(base(closedWaitHand, T('t', 2)));
    expect(rClosed.ok).toBe(true);
    expect(rClosed.items.find((i) => i.id === 'dudu')?.fan).toBe(2);
  });

  it('十六不搭與十六飛、五門齊與大七門齊、雞糊與鴨胡、聽牌預覽', () => {
    // 十六飛：1,4,7筒 + 2,5,8索 + 3,6,9萬 + 東南西北中發白（16張全不搭），食白板成眼 -> 60 + 雜龍 20
    const shiliu16 = [
      T('t', 1), T('t', 4), T('t', 7),
      T('s', 2), T('s', 5), T('s', 8),
      T('w', 3), T('w', 6), T('w', 9),
      DONG, NAN, 29, 30, ZHONG, FA, BAI,
    ];
    const rShiliu = calculateFan(base(shiliu16, BAI));
    expect(rShiliu.ok).toBe(true);
    expect(rShiliu.items.find((i) => i.id === 'shiliu')?.fan).toBe(60);
    expect(rShiliu.items.find((i) => i.id === 'shiliu_zlong')?.fan).toBe(20);

    // 大七門齊：123筒 + 456索 + 234萬 + 東刻 + 中刻 + 99筒眼，兼有四季及四君子花
    const sevenGatesHand = [
      T('t', 1), T('t', 2), T('t', 3),
      T('s', 4), T('s', 5), T('s', 6),
      T('w', 2), T('w', 3), T('w', 4),
      DONG, DONG, DONG,
      ZHONG, ZHONG, ZHONG,
      T('t', 9),
    ];
    const rSeven = calculateFan(
      base(sevenGatesHand, T('t', 9), { zhengFlowers: 1, lanFlowers: 1, hasBothFlowerSeries: true })
    );
    expect(rSeven.items.find((i) => i.id === 'qimenqi')?.fan).toBe(20);

    // 雞糊（大雞 30）與鴨胡（15）：碰 222筒、上 456索，手牌 789索 234萬 67萬 + 中中眼（叫 5, 8萬兩扉）
    const jihuHand = [
      T('s', 7), T('s', 8), T('s', 9),
      T('w', 2), T('w', 3), T('w', 4),
      T('w', 6), T('w', 7),
      ZHONG, ZHONG,
    ];
    const jihuMelds = [
      { type: 'pong' as const, tiles: [T('t', 2), T('t', 2), T('t', 2)] },
      { type: 'chow' as const, tiles: [T('s', 4), T('s', 5), T('s', 6)] },
    ];
    const rJihu = calculateFan(base(jihuHand, T('w', 5), { melds: jihuMelds, zimo: false }));
    expect(rJihu.items.find((i) => i.id === 'jihu')?.fan).toBe(30);

    const rYahu = calculateFan(base(jihuHand, T('w', 5), { melds: jihuMelds, zimo: true }));
    expect(rYahu.items.find((i) => i.id === 'yahu')?.fan).toBe(15);
    expect(rYahu.items.some((i) => i.id === 'zimo')).toBe(false);

    // 16 張聽牌預覽
    const { winTile: _w, ...withoutWin } = base(jihuHand, T('w', 5), { melds: jihuMelds });
    void _w;
    const waits = previewWaits(withoutWin);
    expect(waits.map((w) => w.tile)).toEqual([T('w', 5), T('w', 8)]);
  });
});
