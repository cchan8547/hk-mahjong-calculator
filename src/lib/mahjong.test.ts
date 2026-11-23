import { describe, it, expect } from 'vitest';
import { FANS, fanValue, normalizeFanOverrides } from '@/data/fans';
import { calculateFan, type HandInput, type Tile } from './mahjong';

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
});
