import { useEffect, useMemo, useState } from 'react';
import { calculateFan, tileName, type HandInput, type Meld, type Tile } from '@/lib/mahjong';
import { CATEGORIES, CASH, FANS, fanLabel, fanValue, type FanItem } from '@/data/fans';
import { applyManualOverrides, manualBlockReason } from '@/lib/manualRules';
import TileFace from '@/components/TileFace';

type Mode = 'hand' | 'win' | 'pong' | 'chow' | 'ming' | 'an';

const MODES: [Mode, string][] = [
  ['hand', '手牌'],
  ['win', '食糊張'],
  ['pong', '碰'],
  ['chow', '上'],
  ['ming', '明槓'],
  ['an', '暗槓'],
];

const WINDS = ['東', '南', '西', '北'];

// 牌仔樣式
function TileChip({ t, onClick, gold }: { t: Tile; onClick?: () => void; gold?: boolean }) {
  return (
    <button
      onClick={onClick}
      aria-label={tileName(t)}
      className={`rounded-md shadow-sm cursor-pointer active:scale-95 transition ${
        gold ? 'ring-3 ring-[#e8b93c] rounded-lg' : 'hover:brightness-105'
      }`}
    >
      <TileFace t={t} w={30} />
    </button>
  );
}

interface ManualInstance {
  uid: number;
  id: string;
  concealed: boolean;
}
let uidSeq = 1;

export default function Home() {
  const [hand, setHand] = useState<Tile[]>([]);
  const [winTile, setWinTile] = useState<Tile | null>(null);
  const [melds, setMelds] = useState<Meld[]>([]);
  const [mode, setMode] = useState<Mode>('hand');
  const [suitGroup, setSuitGroup] = useState<'tong' | 'sok' | 'wan' | 'zi'>('tong');
  const [zimo, setZimo] = useState(true);
  const [dealer, setDealer] = useState(false);
  const [dealerStreak, setDealerStreak] = useState(0);
  const [roundWind, setRoundWind] = useState(0);
  const [seatWind, setSeatWind] = useState(0);
  const [zhengFlowers, setZhengFlowers] = useState(0);
  const [lanFlowers, setLanFlowers] = useState(0);
  const [showTable, setShowTable] = useState(false);
  const [activeCat, setActiveCat] = useState<string>('時態類');
  const [manual, setManual] = useState<ManualInstance[]>([]);
  const [cashCounts, setCashCounts] = useState<Record<string, number>>({});

  const input: HandInput = {
    hand, winTile, melds, zimo, dealer, dealerStreak, roundWind, seatWind, zhengFlowers, lanFlowers,
  };
  const result = useMemo(() => calculateFan(input), [hand, winTile, melds, zimo, dealer, dealerStreak, roundWind, seatWind, zhengFlowers, lanFlowers]);

  const itemMap = useMemo(() => new Map(FANS.map((f) => [f.id, f])), []);

  // 逐項覆核手動紀錄：狀態改變後變成矛盾嘅項目會自動移除。
  const validManual: ManualInstance[] = [];
  let autoItems = result.ok ? result.items : [];
  for (const p of manual) {
    const item = itemMap.get(p.id);
    if (!item) continue;
    const reason = manualBlockReason(p.id, input, autoItems, validManual.map((x) => x.id), item.repeatable);
    if (reason) continue;
    validManual.push(p);
    autoItems = applyManualOverrides(result.ok ? result.items : [], validManual.map((x) => x.id));
  }
  useEffect(() => {
    if (validManual.length !== manual.length) setManual(validManual);
  }, [manual.length, validManual.length]);

  const manualIds = validManual.map((p) => p.id);
  const manualTotal = validManual.reduce((s, p) => {
    const item = itemMap.get(p.id);
    return item ? s + fanValue(item, p.concealed) : s;
  }, 0);
  const cashTotal = CASH.reduce((s, c) => s + (cashCounts[c.id] || 0) * c.dai, 0);
  const autoTotal = autoItems.reduce((s, i) => s + i.fan, 0);
  const grandTotal = autoTotal + manualTotal;

  function addManual(item: FanItem) {
    const reason = manualBlockReason(item.id, input, autoItems, manualIds, item.repeatable);
    if (reason) return;
    setManual((prev) => [...prev, { uid: uidSeq++, id: item.id, concealed: false }]);
  }

  // 每款牌已用幾多張（防多過 4）
  const used = useMemo(() => {
    const c = new Array(34).fill(0);
    for (const t of hand) c[t]++;
    if (winTile != null) c[winTile]++;
    for (const m of melds) for (const t of m.tiles) c[t]++;
    return c;
  }, [hand, winTile, melds]);

  const totalTiles = hand.length + (winTile != null ? 1 : 0) + melds.reduce((s, m) => s + m.tiles.length, 0);
  const gangCount = melds.filter((m) => m.type === 'ming' || m.type === 'an').length;
  const expectedTiles = 17 + gangCount;

  function tapTile(t: Tile) {
    const need = mode === 'ming' || mode === 'an' ? 4 : mode === 'pong' || mode === 'chow' ? 3 : 1;
    if (mode === 'chow') {
      if (t >= 27 || t % 9 > 6) return; // 順子要筒索萬且 1-7 起
      if (used[t] > 0 || used[t + 1] > 0 || used[t + 2] > 0) {
        // 只檢查上限，實際可共用
      }
      if (used[t] >= 4 || used[t + 1] >= 4 || used[t + 2] >= 4) return;
      setMelds((m) => [...m, { type: 'chow', tiles: [t, t + 1, t + 2] }]);
      setMode('hand');
      return;
    }
    if (used[t] + need > 4) return;
    if (mode === 'hand') setHand((h) => [...h, t].sort((a, b) => a - b));
    else if (mode === 'win') setWinTile(t);
    else {
      const tiles = Array(need).fill(t);
      setMelds((m) => [...m, { type: mode as Meld['type'], tiles }]);
      setMode('hand');
    }
  }

  function clearAll() {
    setHand([]);
    setWinTile(null);
    setMelds([]);
    setManual([]);
    setCashCounts({});
    setMode('hand');
  }

  const visibleFans = FANS.filter((f) => f.cat === activeCat);
  const manualCountById: Record<string, number> = {};
  for (const p of validManual) manualCountById[p.id] = (manualCountById[p.id] || 0) + 1;

  return (
    <div className="min-h-100dvh bg-[#123f31] text-[#f4ecd8] pb-36">
      <header className="px-4 pt-4 pb-3 border-b border-[#2c6350]">
        <h1 className="text-xl font-bold tracking-wide">港式台牌計番器</h1>
        <p className="text-xs text-[#a8c9b8] mt-0.5">撳牌入型 · 自動計番 · 番表速查補加</p>
      </header>

      <main className="px-3 py-3 space-y-3">
        {/* 牌區 */}
        <section className="bg-[#185041]/60 rounded-xl p-3 border border-[#2c6350]/40 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#a8c9b8]">
              已入 {totalTiles}/{expectedTiles} 張
            </span>
            <button onClick={clearAll} className="text-xs text-[#e07a5f] cursor-pointer hover:underline">
              清空重入
            </button>
          </div>

          {melds.length > 0 && (
            <div>
              <div className="text-xs text-[#a8c9b8] mb-1.5">副露</div>
              <div className="space-y-1.5">
                {melds.map((m, i) => (
                  <div key={i} className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs w-9 text-[#e8b93c]">
                      {{ pong: '碰', chow: '上', ming: '明槓', an: '暗槓' }[m.type]}
                    </span>
                    {m.tiles.map((t, j) => (
                      <TileChip key={j} t={t} />
                    ))}
                    <button
                      onClick={() => setMelds((ms) => ms.filter((_, k) => k !== i))}
                      className="ml-1 w-8 h-8 rounded-lg text-[#e07a5f] cursor-pointer hover:bg-[#1c5240]"
                      aria-label="刪除副露"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="text-xs text-[#a8c9b8] mb-1.5">手牌（撳一張可移除）</div>
            <div className="flex flex-wrap gap-1.5 min-h-11">
              {hand.map((t, i) => (
                <TileChip key={i} t={t} onClick={() => setHand((h) => h.filter((_, k) => k !== i))} />
              ))}
              {hand.length === 0 && <span className="text-xs text-[#6d9683] self-center">未入牌</span>}
            </div>
          </div>

          <div>
            <div className="text-xs text-[#a8c9b8] mb-1.5">食糊嗰張</div>
            {winTile != null ? (
              <TileChip t={winTile} gold onClick={() => setWinTile(null)} />
            ) : (
              <span className="text-xs text-[#6d9683]">揀「食糊張」模式再撳牌</span>
            )}
          </div>
        </section>

        {/* 入牌 */}
        <section className="bg-[#185041]/60 rounded-xl p-3 border border-[#2c6350]/40">
          <div className="grid grid-cols-6 gap-1.5 mb-3">
            {MODES.map(([m, label]) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`py-2 rounded-lg text-xs font-medium cursor-pointer transition active:scale-95 ${
                  mode === m ? 'bg-[#e8b93c] text-[#123f31]' : 'bg-[#1c5240] text-[#cfe6d8]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {/* 先揀花色 */}
          <div className="grid grid-cols-4 gap-1.5 mb-3">
            {(
              [
                ['tong', '筒子'],
                ['sok', '索子'],
                ['wan', '萬子'],
                ['zi', '番子'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setSuitGroup(key)}
                className={`py-2.5 rounded-lg text-sm font-medium cursor-pointer transition active:scale-95 ${
                  suitGroup === key ? 'bg-[#e8b93c] text-[#123f31]' : 'bg-[#1c5240] text-[#cfe6d8]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {/* 數字鍵盤 */}
          <div className={`grid gap-2 ${suitGroup === 'zi' ? 'grid-cols-4' : 'grid-cols-3'}`}>
            {(suitGroup === 'tong'
              ? Array.from({ length: 9 }, (_, i) => i)
              : suitGroup === 'sok'
                ? Array.from({ length: 9 }, (_, i) => 9 + i)
                : suitGroup === 'wan'
                  ? Array.from({ length: 9 }, (_, i) => 18 + i)
                  : [27, 28, 29, 30, 31, 32, 33]
            ).map((t) => (
              <button
                key={t}
                onClick={() => tapTile(t)}
                disabled={mode !== 'win' && used[t] >= 4}
                aria-label={tileName(t)}
                className="flex items-center justify-center py-2 rounded-xl bg-[#0d3328]/60 border border-[#2c6350]/50 cursor-pointer active:scale-95 transition hover:bg-[#1c5240] disabled:opacity-25 disabled:cursor-not-allowed"
              >
                <TileFace t={t} w={40} />
              </button>
            ))}
          </div>
        </section>

        {/* 狀態 */}
        <section className="bg-[#185041]/60 rounded-xl p-3 border border-[#2c6350]/40 space-y-3">
          <div className="flex gap-2">
            {([['自摸', true], ['出銃', false]] as [string, boolean][]).map(([label, v]) => (
              <button
                key={label}
                onClick={() => setZimo(v)}
                className={`flex-1 py-2.5 rounded-lg text-sm font-medium cursor-pointer transition active:scale-95 ${
                  zimo === v ? 'bg-[#e8b93c] text-[#123f31]' : 'bg-[#1c5240] text-[#cfe6d8]'
                }`}
              >
                {label}
              </button>
            ))}
            <button
              onClick={() => setDealer((d) => !d)}
              className={`flex-1 py-2.5 rounded-lg text-sm font-medium cursor-pointer transition active:scale-95 ${
                dealer ? 'bg-[#e8b93c] text-[#123f31]' : 'bg-[#1c5240] text-[#cfe6d8]'
              }`}
            >
              莊家{dealer ? ' ✓' : ''}
            </button>
          </div>
          {dealer && (
            <div className="flex items-center gap-3">
              <span className="text-xs text-[#a8c9b8]">冧莊次數 n（計 2n+1 番）</span>
              <button
                onClick={() => setDealerStreak((n) => Math.max(0, n - 1))}
                className="w-9 h-9 rounded-lg bg-[#1c5240] cursor-pointer"
              >
                −
              </button>
              <span className="font-bold text-[#e8b93c]">{dealerStreak}</span>
              <button
                onClick={() => setDealerStreak((n) => n + 1)}
                className="w-9 h-9 rounded-lg bg-[#1c5240] cursor-pointer"
              >
                +
              </button>
            </div>
          )}
          {(
            [
              ['圈風', roundWind, setRoundWind],
              ['門風', seatWind, setSeatWind],
            ] as [string, number, (n: number) => void][]
          ).map(([label, val, setter]) => (
            <div key={label} className="flex items-center gap-2">
              <span className="text-xs text-[#a8c9b8] w-10">{label}</span>
              <div className="grid grid-cols-4 gap-1.5 flex-1">
                {WINDS.map((w, i) => (
                  <button
                    key={w}
                    onClick={() => setter(i)}
                    className={`py-2 rounded-lg text-sm cursor-pointer transition active:scale-95 ${
                      val === i ? 'bg-[#e8b93c] text-[#123f31] font-bold' : 'bg-[#1c5240] text-[#cfe6d8]'
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {(
            [
              ['正花', zhengFlowers, setZhengFlowers, 2],
              ['爛花', lanFlowers, setLanFlowers, 1],
            ] as [string, number, (n: number) => void, number][]
          ).map(([label, val, setter, per]) => (
            <div key={label} className="flex items-center gap-2">
              <span className="text-xs text-[#a8c9b8] w-20">
                {label}（每隻 {per} 番）
              </span>
              <button
                onClick={() => setter(Math.max(0, val - 1))}
                className="w-9 h-9 rounded-lg bg-[#1c5240] cursor-pointer"
              >
                −
              </button>
              <span className="w-6 text-center font-bold text-[#e8b93c]">{val}</span>
              <button
                onClick={() => setter(Math.min(4, val + 1))}
                className="w-9 h-9 rounded-lg bg-[#1c5240] cursor-pointer"
              >
                +
              </button>
              <span className="text-xs text-[#6d9683] ml-1">兩個都 0 即無花</span>
            </div>
          ))}
        </section>

        {/* 自動計算結果 */}
        <section className="bg-[#0d3328] rounded-xl p-3 border border-[#2c6350]/50">
          <h2 className="text-sm font-bold text-[#a8c9b8] mb-2">自動判番</h2>
          {!result.ok ? (
            <p className="text-sm text-[#e8b93c]">{result.error}</p>
          ) : (
            <div className="space-y-1.5">
              {autoItems.map((i) => (
                <div key={i.id} className="flex items-baseline justify-between gap-2 text-sm">
                  <span>
                    {i.name}
                    {i.note && <span className="block text-xs text-[#9dc0ae]">{i.note}</span>}
                  </span>
                  <span className="text-[#e8b93c] font-bold shrink-0">{i.fan} 番</span>
                </div>
              ))}
              <div className="border-t border-[#2c6350]/60 pt-1.5 flex justify-between text-sm font-bold">
                <span>自動小計</span>
                <span className="text-[#e8b93c]">{autoTotal} 番</span>
              </div>
            </div>
          )}
          <p className="text-xs text-[#6d9683] mt-2 leading-relaxed">
            自動判常見牌型；時態（海底、槓上等）、叮、對碰假獨、嚦咕加番等請喺下面番表手動補加。重複或矛盾項目會停用；高階牌型會取代包含嘅細項。
          </p>
        </section>

        {/* 手動已加 */}
        {validManual.length > 0 && (
          <section className="bg-[#185041]/60 rounded-xl p-3 border border-[#2c6350]/40 space-y-2">
            <h2 className="text-sm font-bold text-[#a8c9b8]">手動補加（{manualTotal} 番）</h2>
            <p className="text-xs text-[#9dc0ae]">高階牌型會自動取代已包含嘅細項，唔會重複計。</p>
            {validManual.map((p) => {
              const item = itemMap.get(p.id)!;
              const dual = Array.isArray(item.fan);
              return (
                <div key={p.uid} className="flex items-center gap-2 text-sm">
                  <span className="flex-1 min-w-0 truncate">{item.name}</span>
                  {dual && (
                    <button
                      onClick={() =>
                        setManual((prev) =>
                          prev.map((x) => (x.uid === p.uid ? { ...x, concealed: !x.concealed } : x))
                        )
                      }
                      className="px-2 py-0.5 rounded-full text-xs cursor-pointer bg-[#1c5240] text-[#cfe6d8]"
                    >
                      {p.concealed ? '暗' : '明'}
                    </button>
                  )}
                  <span className="text-[#e8b93c] font-bold">{fanValue(item, p.concealed)} 番</span>
                  <button
                    onClick={() => setManual((prev) => prev.filter((x) => x.uid !== p.uid))}
                    className="w-8 h-8 rounded-lg text-[#e07a5f] cursor-pointer hover:bg-[#1c5240]"
                    aria-label={`移除 ${item.name}`}
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </section>
        )}

        {/* 番表 */}
        <section className="bg-[#185041]/60 rounded-xl border border-[#2c6350]/40 overflow-hidden">
          <button
            onClick={() => setShowTable((v) => !v)}
            className="w-full px-3 py-3 flex items-center justify-between cursor-pointer"
          >
            <span className="text-sm font-bold">全部牌型番表（撳 + 手動補加）</span>
            <span className="text-[#e8b93c]">{showTable ? '▲' : '▼'}</span>
          </button>
          {showTable && (
            <div className="px-3 pb-3">
              <div className="flex gap-2 overflow-x-auto pb-2 mb-2">
                {CATEGORIES.map((c) => (
                  <button
                    key={c}
                    onClick={() => setActiveCat(c)}
                    className={`shrink-0 px-3 py-2 rounded-full text-xs font-medium cursor-pointer transition ${
                      activeCat === c ? 'bg-[#e8b93c] text-[#123f31]' : 'bg-[#1c5240] text-[#cfe6d8]'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <div className="space-y-1.5">
                {visibleFans.map((item) => {
                  const cnt = manualCountById[item.id] || 0;
                  const locked = item.fan === 0 && !item.repeatable;
                  const blockReason = locked ? null : manualBlockReason(item.id, input, autoItems, manualIds, item.repeatable);
                  return (
                    <div key={item.id} className="flex items-center gap-2 bg-[#0d3328]/70 rounded-lg px-2.5 py-2">
                      <div className="flex-1 min-w-0">
                        <span className="text-sm">{item.name}</span>
                        <span className="text-[#e8b93c] text-xs font-bold ml-2">{fanLabel(item)} 番</span>
                        {item.note && <p className="text-xs text-[#9dc0ae] mt-0.5">{item.note}</p>}
                        {blockReason && <p className="text-xs text-[#e7a58f] mt-0.5">{blockReason}</p>}
                      </div>
                      {!locked && (
                        <>
                          {cnt > 0 && <span className="text-xs text-[#e8b93c] font-bold">×{cnt}</span>}
                          <button
                            onClick={() => addManual(item)}
                            disabled={!!blockReason}
                            title={blockReason ?? `加入 ${item.name}`}
                            className={`w-8 h-8 rounded-lg transition shrink-0 ${
                              blockReason
                                ? 'bg-[#173c30] text-[#5f8976] cursor-not-allowed'
                                : 'bg-[#1c5240] cursor-pointer hover:bg-[#256a54] active:scale-95'
                            }`}
                            aria-label={`加入 ${item.name}`}
                          >
                            +
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* 現金獎 */}
        <section>
          <h2 className="text-sm font-bold text-[#a8c9b8] px-1 mb-2">現金獎（底）</h2>
          <div className="grid grid-cols-2 gap-2">
            {CASH.map((c) => {
              const cnt = cashCounts[c.id] || 0;
              return (
                <div key={c.id} className="flex items-center justify-between bg-[#185041]/60 rounded-xl px-3 py-2 border border-[#2c6350]/40">
                  <div className="min-w-0">
                    <div className="text-sm truncate">{c.name}</div>
                    <div className={`text-xs font-bold ${c.dai > 0 ? 'text-[#e8b93c]' : 'text-[#e07a5f]'}`}>
                      {c.dai > 0 ? '+' : ''}{c.dai} 底
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 ml-2">
                    <button
                      onClick={() => setCashCounts((p) => ({ ...p, [c.id]: Math.max(0, (p[c.id] || 0) - 1) }))}
                      className="w-8 h-8 rounded-lg bg-[#1c5240] cursor-pointer"
                      aria-label={`減少 ${c.name}`}
                    >
                      −
                    </button>
                    <span className="w-5 text-center text-sm font-bold">{cnt}</span>
                    <button
                      onClick={() => setCashCounts((p) => ({ ...p, [c.id]: (p[c.id] || 0) + 1 }))}
                      className="w-8 h-8 rounded-lg bg-[#1c5240] cursor-pointer"
                      aria-label={`增加 ${c.name}`}
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* 底部總計 */}
      <footer className="fixed bottom-0 left-0 right-0 z-20 bg-[#0d3328]/97 backdrop-blur border-t border-[#2c6350] px-4 py-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-4">
          <div>
            <div className="text-xs text-[#a8c9b8]">總番數（自動 {autoTotal}＋手動 {manualTotal}）</div>
            <div className="text-2xl font-black text-[#e8b93c] leading-tight">{grandTotal} 番</div>
          </div>
          <div className="border-l border-[#2c6350] pl-4">
            <div className="text-xs text-[#a8c9b8]">現金獎</div>
            <div className={`text-lg font-bold leading-tight ${cashTotal > 0 ? 'text-[#7fd6a4]' : cashTotal < 0 ? 'text-[#e07a5f]' : ''}`}>
              {cashTotal > 0 ? '+' : ''}{cashTotal} 底
            </div>
          </div>
          <button
            onClick={clearAll}
            className="ml-auto px-4 py-2.5 rounded-xl bg-[#1c5240] text-sm cursor-pointer hover:bg-[#256a54] active:scale-95 transition"
          >
            清零
          </button>
        </div>
      </footer>
    </div>
  );
}
