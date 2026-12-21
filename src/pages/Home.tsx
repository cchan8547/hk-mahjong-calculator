import { useEffect, useMemo, useRef, useState } from 'react';
import { calculateFan, tileName, type HandInput, type Meld, type Tile } from '@/lib/mahjong';
import {
  CATEGORIES,
  CASH,
  FANS,
  fanLabel,
  fanValue,
  isAutoFanCustomized,
  loadFanOverrides,
  saveFanOverrides,
  type FanItem,
  type FanOverrides,
} from '@/data/fans';
import { applyManualOverrides, manualBlockReason } from '@/lib/manualRules';
import TileFace from '@/components/TileFace';

type Mode = 'hand' | 'win' | 'pong' | 'chow' | 'ming' | 'an';
type Theme = 'classic' | 'calculator' | 'ocean' | 'paper' | 'lavender';

const THEMES: { id: Theme; label: string; background: string; accent: string }[] = [
  { id: 'classic', label: '柔和綠', background: '#151a16', accent: '#82a488' },
  { id: 'calculator', label: '黑橙', background: '#000000', accent: '#ff9f0a' },
  { id: 'ocean', label: '深海藍', background: '#101c24', accent: '#00aaff' },
  { id: 'paper', label: '暖米白', background: '#f3ece4', accent: '#c72a00' },
  { id: 'lavender', label: '霧紫色', background: '#211c24', accent: '#c4b5c0' },
];

const THEME_STORAGE_KEY = 'hk-mahjong-theme-v1';

function loadTheme(): Theme {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return THEMES.some((theme) => theme.id === saved) ? saved as Theme : 'classic';
  } catch {
    return 'classic';
  }
}

const MODES: [Mode, string][] = [
  ['hand', '手牌'],
  ['win', '食糊張'],
  ['pong', '碰'],
  ['chow', '上'],
  ['ming', '明槓'],
  ['an', '暗槓'],
];

const WINDS = ['東', '南', '西', '北'];

function TileChip({ t, onClick, gold }: { t: Tile; onClick?: () => void; gold?: boolean }) {
  const classes = `inline-flex min-w-11 min-h-11 items-center justify-center rounded-md shadow-sm transition ${
    gold ? 'ring-3 ring-[var(--accent)] rounded-lg' : ''
  }`;
  if (!onClick) return <span className={classes}><TileFace t={t} w={30} /></span>;
  return (
    <button
      onClick={onClick}
      aria-label={tileName(t)}
      className={`${classes} cursor-pointer hover:brightness-105 active:scale-95`}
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

type FanDraft = Record<string, { first: string; second: string }>;

function makeFanDraft(overrides: FanOverrides): FanDraft {
  const draft: FanDraft = {};
  for (const item of FANS) {
    const value = overrides[item.id] ?? item.fan;
    draft[item.id] = Array.isArray(value)
      ? { first: String(value[0]), second: String(value[1]) }
      : { first: String(value), second: '' };
  }
  return draft;
}

function FanSettings({
  open,
  overrides,
  onClose,
  onSave,
}: {
  open: boolean;
  overrides: FanOverrides;
  onClose: () => void;
  onSave: (next: FanOverrides) => void;
}) {
  const [draft, setDraft] = useState<FanDraft>(() => makeFanDraft(overrides));
  const [activeCat, setActiveCat] = useState('全部');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [errorId, setErrorId] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(makeFanDraft(overrides));
    setActiveCat('全部');
    setSearch('');
    setError('');
    setErrorId('');
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => searchRef.current?.focus(), 50);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = oldOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, overrides, onClose]);

  const differsFromDefault = (item: FanItem) => {
    const row = draft[item.id];
    if (!row || item.fan === 0) return false;
    if (Array.isArray(item.fan))
      return row.first !== String(item.fan[0]) || row.second !== String(item.fan[1]);
    return row.first !== String(item.fan);
  };
  const modifiedCount = FANS.filter(differsFromDefault).length;
  const visible = FANS.filter((item) => {
    const inCategory = activeCat === '全部' || item.cat === activeCat;
    const query = search.trim().toLowerCase();
    const matches = !query || `${item.name} ${item.note ?? ''}`.toLowerCase().includes(query);
    return inCategory && matches;
  });

  function updateRow(id: string, field: 'first' | 'second', value: string) {
    setDraft((prev) => ({ ...prev, [id]: { ...prev[id], [field]: value } }));
    if (errorId === id) {
      setError('');
      setErrorId('');
    }
  }

  function resetItem(item: FanItem) {
    setDraft((prev) => ({
      ...prev,
      [item.id]: Array.isArray(item.fan)
        ? { first: String(item.fan[0]), second: String(item.fan[1]) }
        : { first: String(item.fan), second: '' },
    }));
  }

  function saveDraft() {
    const next: FanOverrides = {};
    for (const item of FANS) {
      if (item.fan === 0) continue;
      const row = draft[item.id];
      const firstText = row.first.trim();
      const secondText = row.second.trim();
      const valid = (text: string) => /^\d+$/.test(text) && Number(text) <= 9999;
      if (!valid(firstText) || (Array.isArray(item.fan) && !valid(secondText))) {
        setErrorId(item.id);
        setError(`「${item.name}」請輸入 0 至 9999 嘅整數。`);
        setActiveCat(item.cat);
        setSearch('');
        return;
      }
      if (Array.isArray(item.fan)) {
        const value: [number, number] = [Number(firstText), Number(secondText)];
        if (value[0] !== item.fan[0] || value[1] !== item.fan[1]) next[item.id] = value;
      } else {
        const value = Number(firstText);
        if (value !== item.fan) next[item.id] = value;
      }
    }
    onSave(next);
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end md:items-center justify-center bg-[var(--overlay)] backdrop-blur-sm md:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="fan-settings-title"
        className="h-[94dvh] md:h-[85dvh] w-full md:max-w-3xl bg-[var(--bg)] text-[var(--text)] border border-[var(--theme-border)] md:rounded-2xl rounded-t-2xl overflow-hidden flex flex-col shadow-2xl"
      >
        <header className="px-4 py-3 border-b border-[var(--theme-border)] flex items-start gap-3">
          <div className="flex-1">
            <h2 id="fan-settings-title" className="text-lg font-bold">番數設定</h2>
            <p className="text-xs text-[var(--muted-text)] mt-1 leading-relaxed">
              固定番數可逐項修改；明暗兩計可分開設定。公式類維持原本計法。
            </p>
          </div>
          <button
            onClick={onClose}
            className="min-h-11 px-3 rounded-lg bg-[var(--control)] text-sm cursor-pointer hover:bg-[var(--control-hover)]"
            aria-label="取消並關閉番數設定"
          >
            取消
          </button>
        </header>

        <div className="px-4 pt-3 space-y-3">
          <p className="text-xs text-[var(--muted-text)]">
            保存後會即刻用於自動判番同手動補加；設定只儲存喺呢個瀏覽器。
          </p>
          <input
            ref={searchRef}
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="搜尋牌型，例如：大三風"
            aria-label="搜尋要修改嘅牌型"
            className="w-full h-11 rounded-lg bg-[var(--surface)] border border-[var(--theme-border)] px-3 text-base text-[var(--text)] placeholder:text-[var(--placeholder)]"
          />
          <div className="flex gap-2 overflow-x-auto pb-1">
            {['全部', ...CATEGORIES].map((category) => (
              <button
                key={category}
                onClick={() => setActiveCat(category)}
                className={`shrink-0 min-h-11 px-3 rounded-lg text-sm cursor-pointer transition-colors ${
                  activeCat === category ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-bold' : 'bg-[var(--control)] text-[var(--control-text)]'
                }`}
              >
                {category}
              </button>
            ))}
          </div>
          {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 mt-2">
          {visible.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--muted-text)]">搵唔到相關牌型。</p>
          ) : (
            <div className="divide-y divide-[var(--theme-border)]">
              {visible.map((item) => {
                const row = draft[item.id];
                const changed = differsFromDefault(item);
                return (
                  <div id={`fan-setting-${item.id}`} key={item.id} className="py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex-1 min-w-32">
                        <div className="text-sm font-medium">
                          {item.name}
                          {changed && <span className="text-xs text-[var(--accent)] ml-2">已改</span>}
                        </div>
                        <div className="text-xs text-[var(--muted-text)] mt-0.5">預設：{fanLabel(item)}{item.fan !== 0 ? ' 番' : ''}</div>
                      </div>
                      {item.fan === 0 ? (
                        <span className="text-xs text-[var(--muted-text)] py-2">按公式／情況計</span>
                      ) : Array.isArray(item.fan) ? (
                        <div className="flex gap-2">
                          {(['first', 'second'] as const).map((field, index) => (
                            <label key={field} className="flex items-center gap-1.5 text-xs text-[var(--control-text)]">
                              {index === 0 ? '明' : '暗'}
                              <input
                                type="number"
                                inputMode="numeric"
                                min="0"
                                max="9999"
                                step="1"
                                value={row[field]}
                                onChange={(event) => updateRow(item.id, field, event.target.value)}
                                aria-label={`${item.name}${index === 0 ? '明' : '暗'}番數`}
                                aria-invalid={errorId === item.id}
                                className="h-11 w-20 rounded-lg bg-[var(--surface)] border border-[var(--theme-border)] px-2 text-right text-base text-[var(--text)]"
                              />
                            </label>
                          ))}
                        </div>
                      ) : (
                        <label className="flex items-center gap-1.5 text-xs text-[var(--control-text)]">
                          番數
                          <input
                            type="number"
                            inputMode="numeric"
                            min="0"
                            max="9999"
                            step="1"
                            value={row.first}
                            onChange={(event) => updateRow(item.id, 'first', event.target.value)}
                            aria-label={`${item.name}番數`}
                            aria-invalid={errorId === item.id}
                            className="h-11 w-24 rounded-lg bg-[var(--surface)] border border-[var(--theme-border)] px-2 text-right text-base text-[var(--text)]"
                          />
                        </label>
                      )}
                    </div>
                    <div className="flex items-start justify-between gap-2 mt-1">
                      <p className="text-xs text-[var(--muted-text)] leading-relaxed">{item.note ?? ' '}</p>
                      {changed && (
                        <button
                          onClick={() => resetItem(item)}
                          className="shrink-0 min-h-11 px-2 text-xs text-[var(--accent)] cursor-pointer hover:underline"
                          aria-label={`還原${item.name}預設番數`}
                        >
                          還原
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <footer className="px-4 py-3 border-t border-[var(--theme-border)] bg-[var(--surface)] flex items-center gap-2 pb-[calc(12px+env(safe-area-inset-bottom))]">
          <div className="flex-1 text-xs text-[var(--muted-text)]">{modifiedCount} 項同預設不同</div>
          <button
            onClick={() => {
              setDraft(makeFanDraft({}));
              setError('');
              setErrorId('');
            }}
            className="min-h-11 px-3 rounded-lg bg-[var(--control)] text-sm cursor-pointer hover:bg-[var(--control-hover)]"
          >
            還原全部
          </button>
          <button
            onClick={saveDraft}
            className="min-h-11 px-4 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] text-sm font-bold cursor-pointer hover:bg-[var(--accent-hover)]"
          >
            保存設定
          </button>
        </footer>
      </section>
    </div>
  );
}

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
  const [fanOverrides, setFanOverrides] = useState<FanOverrides>(() => loadFanOverrides());
  const [showFanSettings, setShowFanSettings] = useState(false);
  const [theme, setTheme] = useState<Theme>(loadTheme);

  useEffect(() => {
    const themeColor = THEMES.find((item) => item.id === theme)?.background ?? '#151a16';
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.backgroundColor = themeColor;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // The selected theme still works when browser storage is unavailable.
    }
  }, [theme]);

  const input: HandInput = {
    hand, winTile, melds, zimo, dealer, dealerStreak, roundWind, seatWind, zhengFlowers, lanFlowers,
  };
  const result = useMemo(
    () => calculateFan(input, fanOverrides),
    [hand, winTile, melds, zimo, dealer, dealerStreak, roundWind, seatWind, zhengFlowers, lanFlowers, fanOverrides]
  );

  const itemMap = useMemo(() => new Map(FANS.map((f) => [f.id, f])), []);
  const menqingFan = fanValue(itemMap.get('menqing')!, false, fanOverrides.menqing);
  const customFanCount = Object.keys(fanOverrides).length;

  function updateFanOverrides(next: FanOverrides) {
    setFanOverrides(saveFanOverrides(next));
    setShowFanSettings(false);
  }

  const validManual: ManualInstance[] = [];
  let autoItems = result.ok ? result.items : [];
  for (const p of manual) {
    const item = itemMap.get(p.id);
    if (!item) continue;
    const reason = manualBlockReason(p.id, input, autoItems, validManual.map((x) => x.id), item.repeatable);
    if (reason) continue;
    validManual.push(p);
    autoItems = applyManualOverrides(result.ok ? result.items : [], validManual.map((x) => x.id), menqingFan);
  }
  useEffect(() => {
    if (validManual.length !== manual.length) setManual(validManual);
  }, [manual.length, validManual.length]);

  const manualIds = validManual.map((p) => p.id);
  const manualTotal = validManual.reduce((s, p) => {
    const item = itemMap.get(p.id);
    return item ? s + fanValue(item, p.concealed, fanOverrides[p.id]) : s;
  }, 0);
  const cashTotal = CASH.reduce((s, c) => s + (cashCounts[c.id] || 0) * c.dai, 0);
  const autoTotal = autoItems.reduce((s, i) => s + i.fan, 0);
  const grandTotal = autoTotal + manualTotal;

  function addManual(item: FanItem) {
    const reason = manualBlockReason(item.id, input, autoItems, manualIds, item.repeatable);
    if (reason) return;
    setManual((prev) => [...prev, { uid: uidSeq++, id: item.id, concealed: false }]);
  }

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
      if (t >= 27 || t % 9 > 6) return;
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
    <div className="app-shell min-h-100dvh text-[var(--text)] pb-36">
      <header className="px-4 pt-5 pb-5 border-b border-[var(--theme-border)]">
        <div className="flex items-center gap-4 max-w-3xl mx-auto">
          <div className="brand-mark" aria-hidden="true">台</div>
          <div className="flex-1 min-w-0">
            <div className="text-[10px] font-semibold tracking-[0.18em] text-[var(--accent)] mb-1">HONG KONG · 17 TILES</div>
            <h1 className="display-font text-xl sm:text-2xl leading-tight">港式台牌計番器</h1>
            <p className="text-xs text-[var(--muted-text)] mt-1">撳牌入型 · 自動計番 · 番表速查補加</p>
          </div>
          <button
            onClick={() => setShowFanSettings(true)}
            className="control-button min-h-11 px-3 rounded-[10px] border-[var(--accent)] bg-transparent text-sm text-[var(--text)] cursor-pointer hover:bg-[var(--accent)] hover:text-[var(--accent-ink)] shrink-0"
            aria-label={`番數設定${customFanCount > 0 ? `，已自訂 ${customFanCount} 項` : ''}`}
          >
            設定{customFanCount > 0 ? ` · ${customFanCount}` : ''}
          </button>
        </div>
      </header>

      <main className="px-3 sm:px-4 py-5 space-y-5 max-w-3xl mx-auto">
        {customFanCount > 0 && (
          <section className="border-l-2 border-[var(--accent)] bg-[var(--surface)] px-4 py-2 flex items-center gap-3">
            <p className="flex-1 text-sm text-[var(--text)]">已套用 {customFanCount} 項自訂番數</p>
            <button
              onClick={() => setShowFanSettings(true)}
              className="min-h-11 px-2 text-sm text-[var(--accent)] cursor-pointer hover:underline"
            >
              檢查／修改
            </button>
          </section>
        )}

        <section className="panel p-4 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="section-kicker mb-2">01 · 牌局</div>
              <span className="text-xs text-[var(--muted-text)]">
                已入 <strong className="text-[var(--text)] text-sm">{totalTiles}</strong>/{expectedTiles} 張
              </span>
            </div>
            <button onClick={clearAll} className="min-h-11 px-2 text-xs text-[var(--danger)] cursor-pointer hover:underline">
              清空重入
            </button>
          </div>

          {melds.length > 0 && (
            <div>
              <div className="text-xs text-[var(--muted-text)] mb-1.5">副露</div>
              <div className="space-y-1.5">
                {melds.map((m, i) => (
                  <div key={i} className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs w-9 text-[var(--accent)]">
                      {{ pong: '碰', chow: '上', ming: '明槓', an: '暗槓' }[m.type]}
                    </span>
                    {m.tiles.map((t, j) => (
                      <TileChip key={j} t={t} />
                    ))}
                    <button
                      onClick={() => setMelds((ms) => ms.filter((_, k) => k !== i))}
                      className="ml-1 w-11 h-11 rounded-lg text-[var(--danger)] cursor-pointer hover:bg-[var(--control)]"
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
            <div className="text-xs text-[var(--muted-text)] mb-1.5">手牌（撳一張可移除）</div>
            <div className="flex flex-wrap gap-1.5 min-h-11">
              {hand.map((t, i) => (
                <TileChip key={i} t={t} onClick={() => setHand((h) => h.filter((_, k) => k !== i))} />
              ))}
              {hand.length === 0 && <span className="text-xs text-[var(--muted-text)] self-center">未入牌</span>}
            </div>
          </div>

          <div>
            <div className="text-xs text-[var(--muted-text)] mb-1.5">食糊嗰張</div>
            {winTile != null ? (
              <TileChip t={winTile} gold onClick={() => setWinTile(null)} />
            ) : (
              <span className="text-xs text-[var(--muted-text)]">揀「食糊張」模式再撳牌</span>
            )}
          </div>
        </section>

        <section className="panel p-4">
          <div className="section-kicker mb-4">02 · 入牌</div>
          <div className="grid grid-cols-6 gap-1.5 mb-4" aria-label="入牌模式">
            {MODES.map(([m, label]) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                aria-pressed={mode === m}
                className={`control-button min-h-11 py-2 rounded-[10px] text-xs font-medium cursor-pointer ${
                  mode === m ? 'control-active' : 'bg-[var(--control)] text-[var(--control-text)] hover:bg-[var(--control-hover)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-1.5 mb-4" aria-label="牌類">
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
                aria-pressed={suitGroup === key}
                className={`control-button min-h-11 py-2.5 rounded-[10px] text-sm font-medium cursor-pointer ${
                  suitGroup === key ? 'control-active' : 'bg-[var(--control)] text-[var(--control-text)] hover:bg-[var(--control-hover)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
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
                className="tile-button flex items-center justify-center min-h-[4.5rem] py-2 rounded-[10px] cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed"
              >
                <TileFace t={t} w={40} />
              </button>
            ))}
          </div>
        </section>

        <section className="panel p-4 space-y-4">
          <div className="section-kicker">03 · 牌姿</div>
          <div className="flex gap-2">
            {([['自摸', true], ['出銃', false]] as [string, boolean][]).map(([label, v]) => (
              <button
                key={label}
                onClick={() => setZimo(v)}
                aria-pressed={zimo === v}
                className={`control-button flex-1 min-h-11 py-2.5 rounded-[10px] text-sm font-medium cursor-pointer ${
                  zimo === v ? 'control-active' : 'bg-[var(--control)] text-[var(--control-text)] hover:bg-[var(--control-hover)]'
                }`}
              >
                {label}
              </button>
            ))}
            <button
              onClick={() => setDealer((d) => !d)}
              aria-pressed={dealer}
              className={`control-button flex-1 min-h-11 py-2.5 rounded-[10px] text-sm font-medium cursor-pointer ${
                dealer ? 'control-active' : 'bg-[var(--control)] text-[var(--control-text)] hover:bg-[var(--control-hover)]'
              }`}
            >
              莊家{dealer ? ' ✓' : ''}
            </button>
          </div>
          {dealer && (
            <div className="flex items-center gap-3">
              <span className="text-xs text-[var(--muted-text)]">冧莊次數 n（計 2n+1 番）</span>
              <button
                onClick={() => setDealerStreak((n) => Math.max(0, n - 1))}
                className="w-11 h-11 rounded-lg bg-[var(--control)] cursor-pointer"
                aria-label="減少冧莊次數"
              >
                −
              </button>
              <span className="font-bold text-[var(--accent)]">{dealerStreak}</span>
              <button
                onClick={() => setDealerStreak((n) => n + 1)}
                className="w-11 h-11 rounded-lg bg-[var(--control)] cursor-pointer"
                aria-label="增加冧莊次數"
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
              <span className="text-xs text-[var(--muted-text)] w-10">{label}</span>
              <div className="grid grid-cols-4 gap-1.5 flex-1">
                {WINDS.map((w, i) => (
                  <button
                    key={w}
                    onClick={() => setter(i)}
                    aria-pressed={val === i}
                    className={`control-button min-h-11 py-2 rounded-[10px] text-sm cursor-pointer ${
                      val === i ? 'control-active font-bold' : 'bg-[var(--control)] text-[var(--control-text)] hover:bg-[var(--control-hover)]'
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
              <span className="text-xs text-[var(--muted-text)] w-20">
                {label}（每隻 {per} 番）
              </span>
              <button
                onClick={() => setter(Math.max(0, val - 1))}
                className="w-11 h-11 rounded-lg bg-[var(--control)] cursor-pointer"
                aria-label={`減少${label}`}
              >
                −
              </button>
              <span className="w-6 text-center font-bold text-[var(--accent)]">{val}</span>
              <button
                onClick={() => setter(Math.min(4, val + 1))}
                className="w-11 h-11 rounded-lg bg-[var(--control)] cursor-pointer"
                aria-label={`增加${label}`}
              >
                +
              </button>
              <span className="text-xs text-[var(--muted-text)] ml-1">兩個都 0 即無花</span>
            </div>
          ))}
        </section>

        <section className="score-sheet p-5 sm:p-6">
          <div className="relative z-10">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <div className="text-[10px] font-bold tracking-[0.18em] text-[var(--accent)] mb-1">SCORE SHEET</div>
                <h2 className="display-font text-xl">自動判番</h2>
              </div>
              <div className="text-right">
                <div className="text-xs text-[var(--muted-text)] mb-1">自動小計</div>
                <div className="score-number">{autoTotal}<span className="text-base ml-1 tracking-normal">番</span></div>
              </div>
            </div>
            {!result.ok ? (
              <p className="text-sm font-medium text-[var(--accent)] border-t border-[var(--theme-border)] pt-4">{result.error}</p>
            ) : (
              <div className="divide-y divide-[var(--theme-border)] border-y border-[var(--theme-border)]">
                {autoItems.map((i) => (
                  <div key={i.id} className="flex items-baseline justify-between gap-3 py-2.5 text-sm">
                    <span className="font-medium">
                      {i.name}
                      {i.note && <span className="block text-xs font-normal text-[var(--muted-text)] mt-0.5">{i.note}</span>}
                    </span>
                    <span className="text-[var(--accent)] font-bold shrink-0 tabular-nums">
                      {i.fan} 番
                      {isAutoFanCustomized(i.id, fanOverrides) && <span className="block text-[10px] text-right tracking-wider">自訂</span>}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <p className="text-xs text-[var(--muted-text)] mt-4 leading-relaxed max-w-xl">
              自動判常見牌型；時態、叮、對碰假獨、嚦咕加番等請喺下面番表手動補加。重複或矛盾項目會停用，高階牌型會取代包含嘅細項。
            </p>
          </div>
        </section>

        {validManual.length > 0 && (
          <section className="panel p-4 space-y-2">
            <h2 className="text-sm font-bold text-[var(--muted-text)]">手動補加（{manualTotal} 番）</h2>
            <p className="text-xs text-[var(--muted-text)]">高階牌型會自動取代已包含嘅細項，唔會重複計。</p>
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
                      className="min-h-11 px-3 rounded-full text-xs cursor-pointer bg-[var(--control)] text-[var(--control-text)]"
                    >
                      {p.concealed ? '暗' : '明'}
                    </button>
                  )}
                  <span className="text-[var(--accent)] font-bold">{fanValue(item, p.concealed, fanOverrides[p.id])} 番</span>
                  <button
                    onClick={() => setManual((prev) => prev.filter((x) => x.uid !== p.uid))}
                    className="w-11 h-11 rounded-lg text-[var(--danger)] cursor-pointer hover:bg-[var(--control)]"
                    aria-label={`移除 ${item.name}`}
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </section>
        )}

        <section className="panel overflow-hidden">
          <button
            onClick={() => setShowTable((v) => !v)}
            className="w-full min-h-11 px-3 py-3 flex items-center justify-between cursor-pointer"
            aria-expanded={showTable}
          >
            <span className="text-sm font-bold">全部牌型番表（撳 + 手動補加）</span>
            <span className="text-[var(--accent)]">{showTable ? '▲' : '▼'}</span>
          </button>
          {showTable && (
            <div className="px-3 pb-3">
              <div className="flex gap-2 overflow-x-auto pb-2 mb-2">
                {CATEGORIES.map((c) => (
                  <button
                    key={c}
                    onClick={() => setActiveCat(c)}
                    className={`shrink-0 min-h-11 px-3 py-2 rounded-full text-xs font-medium cursor-pointer transition ${
                      activeCat === c ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : 'bg-[var(--control)] text-[var(--control-text)]'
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
                    <div key={item.id} className="flex items-center gap-2 bg-[var(--surface)] rounded-lg px-2.5 py-2">
                      <div className="flex-1 min-w-0">
                        <span className="text-sm">{item.name}</span>
                        <span className="text-[var(--accent)] text-xs font-bold ml-2">{fanLabel(item, fanOverrides[item.id])} 番</span>
                        {item.note && <p className="text-xs text-[var(--muted-text)] mt-0.5">{item.note}</p>}
                        {blockReason && <p className="text-xs text-[var(--danger)] mt-0.5">{blockReason}</p>}
                      </div>
                      {!locked && (
                        <>
                          {cnt > 0 && <span className="text-xs text-[var(--accent)] font-bold">×{cnt}</span>}
                          <button
                            onClick={() => addManual(item)}
                            disabled={!!blockReason}
                            title={blockReason ?? `加入 ${item.name}`}
                            className={`w-11 h-11 rounded-lg transition shrink-0 ${
                              blockReason
                                ? 'bg-[var(--disabled)] text-[var(--muted-text)] cursor-not-allowed'
                                : 'bg-[var(--control)] cursor-pointer hover:bg-[var(--control-hover)] active:scale-95'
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

        <section>
          <div className="section-kicker px-1 mb-3">04 · 現金獎（底）</div>
          <div className="grid grid-cols-2 gap-2.5">
            {CASH.map((c) => {
              const cnt = cashCounts[c.id] || 0;
              return (
                <div key={c.id} className="panel px-3 py-3 flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2 min-h-10">
                    <div className="text-sm font-medium leading-snug">{c.name}</div>
                    <div className={`text-xs font-bold shrink-0 tabular-nums ${c.dai > 0 ? 'text-[var(--accent)]' : 'text-[var(--danger)]'}`}>
                      {c.dai > 0 ? '+' : ''}{c.dai} 底
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      onClick={() => setCashCounts((p) => ({ ...p, [c.id]: Math.max(0, (p[c.id] || 0) - 1) }))}
                      className="control-button w-11 h-11 rounded-[10px] bg-[var(--control)] cursor-pointer hover:bg-[var(--control-hover)]"
                      aria-label={`減少 ${c.name}`}
                    >
                      −
                    </button>
                    <span className="min-w-6 text-center text-lg font-bold tabular-nums">{cnt}</span>
                    <button
                      onClick={() => setCashCounts((p) => ({ ...p, [c.id]: (p[c.id] || 0) + 1 }))}
                      className="control-button w-11 h-11 rounded-[10px] bg-[var(--control)] cursor-pointer hover:bg-[var(--control-hover)]"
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

        <section className="panel p-4" aria-labelledby="theme-picker-title">
          <h2 id="theme-picker-title" className="text-sm font-bold">外觀主題</h2>
          <p className="text-xs text-[var(--muted-text)] mt-1">五款配色，選擇會自動保存。</p>
          <div className="theme-switch mt-4" role="group" aria-label="選擇外觀主題">
            <div className="theme-switch-options">
              {THEMES.map((item, index) => (
                <button
                  key={item.id}
                  onClick={() => setTheme(item.id)}
                  aria-pressed={theme === item.id}
                  className={`theme-option control-button min-h-11 rounded-lg px-3 text-sm cursor-pointer ${
                    index === THEMES.length - 1 ? 'col-span-2' : ''
                  } ${
                    theme === item.id ? 'control-active font-bold' : 'text-[var(--control-text)] hover:bg-[var(--control)]'
                  }`}
                >
                  <span
                    className="theme-preview"
                    style={{ backgroundColor: item.background }}
                    aria-hidden="true"
                  >
                    <span className="theme-preview-dot" style={{ backgroundColor: item.accent }} />
                  </span>
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </section>
      </main>

      <FanSettings
        open={showFanSettings}
        overrides={fanOverrides}
        onClose={() => setShowFanSettings(false)}
        onSave={updateFanOverrides}
      />

      <footer className="total-dock fixed bottom-0 left-0 right-0 z-20 px-4 py-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-4 max-w-3xl mx-auto">
          <div>
            <div className="text-[10px] font-semibold tracking-wide text-[var(--dock-muted)]">總番數 · 自動 {autoTotal}＋手動 {manualTotal}</div>
            <div className="score-number text-3xl">{grandTotal}<span className="text-sm ml-1 tracking-normal">番</span></div>
          </div>
          <div className="border-l border-[var(--dock-border)] pl-4">
            <div className="text-[10px] font-semibold tracking-wide text-[var(--dock-muted)]">現金獎</div>
            <div className={`text-xl font-bold leading-tight tabular-nums ${cashTotal > 0 ? 'text-[var(--cash-positive)]' : cashTotal < 0 ? 'text-[var(--cash-negative)]' : ''}`}>
              {cashTotal > 0 ? '+' : ''}{cashTotal} 底
            </div>
          </div>
          <button
            onClick={clearAll}
            className="control-button ml-auto min-h-11 px-4 py-2.5 rounded-[10px] border border-[var(--dock-border)] bg-transparent text-sm cursor-pointer hover:bg-[var(--accent-ink)] hover:text-[var(--text)]"
          >
            清零
          </button>
        </div>
      </footer>
    </div>
  );
}
