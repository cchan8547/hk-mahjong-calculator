import { describe, expect, it } from 'vitest';
import type { FanResult, HandInput } from './mahjong';
import { applyManualOverrides, manualBlockReason } from './manualRules';

const baseInput: HandInput = {
  hand: [0, 1, 2, 3, 4, 5, 9, 10, 11, 18, 19, 20, 22, 22, 31, 31],
  winTile: 31,
  melds: [],
  zimo: false,
  dealer: false,
  dealerStreak: 0,
  roundWind: 0,
  seatWind: 0,
  zhengFlowers: 0,
  lanFlowers: 0,
};

const auto = (id: string, fan = 5): FanResult => ({ id, name: id, fan });

describe('手動補加防重複及矛盾規則', () => {
  it('同一手動項目唔可以重複加入', () => {
    expect(manualBlockReason('ding', baseInput, [], ['ding'])).toBe('已經手動加咗呢項');
  });

  it('自動已計嘅項目唔可以再手動加，包括帶後綴嘅自動 ID', () => {
    expect(manualBlockReason('zlong', baseInput, [auto('zalong', 15)], [])).toBe('自動判番已經計咗');
    expect(manualBlockReason('sgy1', baseInput, [auto('sgy1_19', 10)], [])).toBe('自動判番已經計咗');
  });

  it('有碰或上唔可以揀門清叮', () => {
    const input = { ...baseInput, melds: [{ type: 'pong' as const, tiles: [0, 0, 0] }] };
    expect(manualBlockReason('mqding', input, [], [])).toContain('唔符合門清');
  });

  it('天叮同地叮唔可以一齊揀', () => {
    expect(manualBlockReason('diding', baseInput, [], ['tianding'])).toContain('唔可以同時計');
  });

  it('自摸同出銃狀態會限制相關番種', () => {
    expect(manualBlockReason('gangshang', baseInput, [], [])).toContain('要自摸');
    expect(manualBlockReason('qianggang', { ...baseInput, zimo: true }, [], [])).toContain('要出銃');
  });

  it('無花同有花、無字同有字會互相矛盾', () => {
    expect(manualBlockReason('wuhua', { ...baseInput, zhengFlowers: 1 }, [], [])).toContain('唔可以計無花');
    expect(manualBlockReason('wuzi', baseInput, [], [])).toContain('有番子');
  });

  it('門清叮可以取代自動門前清，而唔係重複疊加', () => {
    const before = [auto('menqing')];
    expect(manualBlockReason('mqding', baseInput, before, [])).toBeNull();
    const after = applyManualOverrides(before, ['mqding']);
    expect(after.some((i) => i.id === 'menqing')).toBe(false);
  });

  it('特殊自摸喺門清時保留門前清、取代門清一摸八', () => {
    const input = { ...baseInput, zimo: true };
    const before = [auto('mqymb', 8)];
    expect(manualBlockReason('gangshang', input, before, [])).toBeNull();
    const after = applyManualOverrides(before, ['gangshang']);
    expect(after).toHaveLength(1);
    expect(after[0].id).toBe('menqing');
    expect(after[0].fan).toBe(5);
  });

  it('特殊自摸取代門清一摸八時會保留自訂門前清番數', () => {
    const after = applyManualOverrides([auto('mqymb', 8)], ['gangshang'], 7);
    expect(after).toHaveLength(1);
    expect(after[0].id).toBe('menqing');
    expect(after[0].fan).toBe(7);
  });

  it('自動高階牌型已包含嘅細項唔可以再手動加', () => {
    expect(manualBlockReason('sanyuan', baseInput, [auto('dasanyuan', 60)], [])).toContain('已經包含');
    expect(manualBlockReason('ddh', baseInput, [auto('kkh', 120)], [])).toContain('唔可以同時計');
  });

  it('獨獨、假獨、對碰嚴格互斥；非嚦咕牌型唔可以亂加嚦咕連對', () => {
    expect(manualBlockReason('duipeng', baseInput, [auto('dudu', 2)], [])).toContain('唔可以同時計');
    expect(manualBlockReason('jiadu', baseInput, [], ['duipeng'])).toContain('唔可以同時計');
    expect(manualBlockReason('ttlg', baseInput, [auto('wzfdph', 15)], [])).toContain('只適用於嚦咕嚦咕');
    expect(manualBlockReason('sild', baseInput, [auto('ligu', 60)], ['ttlg'])).toContain('唔可以同時計');
  });

  it('大花糊會取代正花及爛花，避免重複計番', () => {
    const eightFlowerInput = { ...baseInput, zhengFlowers: 2, lanFlowers: 6 };
    const before = [auto('zhenghua', 4), auto('lanhua', 6), auto('pinghu', 5)];
    expect(manualBlockReason('dahuahu', eightFlowerInput, before, [])).toBeNull();
    const after = applyManualOverrides(before, ['dahuahu']);
    expect(after.some((i) => i.id === 'zhenghua' || i.id === 'lanhua')).toBe(false);
    expect(after.some((i) => i.id === 'pinghu')).toBe(true);
  });
});
