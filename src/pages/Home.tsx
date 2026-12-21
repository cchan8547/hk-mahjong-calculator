import { useEffect, useMemo, useRef, useState } from 'react';
import {
  calculateFan,
  previewWaits,
  tileName,
  type HandInput,
  type Meld,
  type Tile,
} from '@/lib/mahjong';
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
const ACTIVE_STATE_KEY = 'hk-mahjong-active-state-v1';
const RECENT_HANDS_KEY = 'hk-mahjong-recent-v1';

const FLOWER_TILES: { id: number; label: string; num: number; series: 'season' | 'plant' }[] = [
  { id: 0, label: '春', num: 1, series: 'season' },
  { id: 1, label: '夏', num: 2, series: 'season' },
  { id: 2, label: '秋', num: 3, series: 'season' },
  { id: 3, label: '冬', num: 4, series: 'season' },
  { id: 4, label: '梅', num: 1, series: 'plant' },
  { id: 5, label: '蘭', num: 2, series: 'plant' },
  { id: 6, label: '竹', num: 3, series: 'plant' },
  { id: 7, label: '菊', num: 4, series: 'plant' },
];

function loadTheme(): Theme {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return THEMES.some((theme) => theme.id === saved) ? (saved as Theme) : 'classic';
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

function TileChip({
  t,
  onClick,
  gold,
  size = 30,
  compact = false,
}: {
  t: Tile;
  onClick?: () => void;
  gold?: boolean;
  size?: number;
  compact?: boolean;
}) {
  const boxClass = compact ? 'min-w-8 min-h-9 px-0.5' : 'min-w-11 min-h-11';
  const classes = `inline-flex ${boxClass} items-center justify-center rounded-md shadow-sm transition ${
    gold ? 'ring-2 ring-[var(--accent)] rounded-lg' : ''
  }`;
  if (!onClick)
    return (
      <span className={classes}>
        <TileFace t={t} w={size} />
      </span>
    );
  return (
    <button
      onClick={onClick}
      aria-label={tileName(t)}
      className={`${classes} cursor-pointer hover:brightness-105 active:scale-95`}
    >
      <TileFace t={t} w={size} />
    </button>
  );
}

interface ManualInstance {
  uid: number;
  id: string;
  concealed: boolean;
}

interface PersistedState {
  hand: Tile[];
  winTile: Tile | null;
  melds: Meld[];
  zimo: boolean;
  dealer: boolean;
  dealerStreak: number;
  roundWind: number;
  seatWind: number;
  zhengFlowers: number;
  lanFlowers: number;
  pickedFlowers: number[];
  manual: { id: string; concealed: boolean }[];
  cashCounts: Record<string, number>;
}

interface RecentSnapshot {
  id: string;
  savedAt: string;
  summary: string;
  grandTotal: number;
  cashTotal: number;
  previewTiles: Tile[];
  state: PersistedState;
}

let uidSeq = 1;

function loadActiveState(): Partial<PersistedState> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_STATE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return null;
    const validTile = (t: unknown): t is Tile => typeof t === 'number' && Number.isInteger(t) && t >= 0 && t < 34;
    const hand = Array.isArray(data.hand) ? data.hand.filter(validTile) : [];
    const winTile = validTile(data.winTile) ? data.winTile : null;
    const melds: Meld[] = Array.isArray(data.melds)
      ? data.melds.filter(
          (m: unknown): m is Meld =>
            !!m &&
            typeof m === 'object' &&
            ['pong', 'chow', 'ming', 'an'].includes((m as Meld).type) &&
            Array.isArray((m as Meld).tiles) &&
            (m as Meld).tiles.every(validTile)
        )
      : [];
    const pickedFlowers = Array.isArray(data.pickedFlowers)
      ? data.pickedFlowers.filter((f: unknown): f is number => typeof f === 'number' && f >= 0 && f <= 7)
      : [];
    return {
      hand,
      winTile,
      melds,
      zimo: typeof data.zimo === 'boolean' ? data.zimo : true,
      dealer: typeof data.dealer === 'boolean' ? data.dealer : false,
      dealerStreak: typeof data.dealerStreak === 'number' && data.dealerStreak >= 0 ? Math.floor(data.dealerStreak) : 0,
      roundWind: typeof data.roundWind === 'number' && data.roundWind >= 0 && data.roundWind <= 3 ? data.roundWind : 0,
      seatWind: typeof data.seatWind === 'number' && data.seatWind >= 0 && data.seatWind <= 3 ? data.seatWind : 0,
      zhengFlowers:
        typeof data.zhengFlowers === 'number' ? Math.max(0, Math.min(2, Math.floor(data.zhengFlowers))) : 0,
      lanFlowers: typeof data.lanFlowers === 'number' ? Math.max(0, Math.min(6, Math.floor(data.lanFlowers))) : 0,
      pickedFlowers,
      manual: Array.isArray(data.manual)
        ? data.manual
            .filter((x: unknown): x is { id: string; concealed: boolean } => !!x && typeof (x as { id: unknown }).id === 'string')
            .map((x: { id: string; concealed?: boolean }) => ({ id: x.id, concealed: !!x.concealed }))
        : [],
      cashCounts: data.cashCounts && typeof data.cashCounts === 'object' ? data.cashCounts : {},
    };
  } catch {
    return null;
  }
}

function loadRecentHands(): RecentSnapshot[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_HANDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
  } catch {
    return [];
  }
}

// 處理可重複進階牌型（如花上自摸 2n+1、槓上槓 20/40/80/160、混花槓 10/20/40/70/100/140、混帶X 20+10(n-1)）
function calcManualGroupTotal(
  id: string,
  instances: ManualInstance[],
  item: FanItem,
  overrides: FanOverrides
): number {
  const count = instances.length;
  if (count === 0) return 0;
  const custom = overrides[id];
  if (custom === undefined) {
    if (id === 'huashang') return 2 * count + 1;
    if (id === 'gsgzimo') {
      const table = [20, 40, 80, 160];
      return table[Math.min(count - 1, table.length - 1)];
    }
    if (id === 'hunhuagang') {
      const table = [10, 20, 40, 70, 100, 140];
      return table[Math.min(count - 1, table.length - 1)];
    }
    if (id === 'hundaiX') return 20 + (count - 1) * 10;
  }
  return instances.reduce((sum, inst) => sum + fanValue(item, inst.concealed, custom), 0);
}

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
        <header className="px-4 py-3 border-b border-[var(--theme-border)] flex items-center gap-2">
          <button
            onClick={onClose}
            className="min-h-11 px-3 rounded-lg bg-[var(--control)] text-sm cursor-pointer hover:bg-[var(--control-hover)] shrink-0"
            aria-label="取消並關閉番數設定"
          >
            取消
          </button>
          <div className="flex-1 min-w-0 text-center">
            <h2 id="fan-settings-title" className="text-base sm:text-lg font-bold truncate">番數設定</h2>
            <p className="text-[11px] text-[var(--muted-text)] truncate">
              {modifiedCount > 0 ? `已自訂 ${modifiedCount} 項` : '可逐項修改預設番數'}
            </p>
          </div>
          <button
            onClick={saveDraft}
            className="min-h-11 px-3.5 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] text-sm font-bold cursor-pointer hover:bg-[var(--accent-hover)] shrink-0"
          >
            保存設定
          </button>
        </header>

        <div className="px-4 pt-3 space-y-3">
          <input
            ref={searchRef}
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="搜尋牌型，例如：大三風、五門齊"
            aria-label="搜尋要修改嘅牌型"
            className="w-full h-11 rounded-lg bg-[var(--surface)] border border-[var(--theme-border)] px-3 text-base text-[var(--text)] placeholder:text-[var(--placeholder)]"
          />
          <div className="flex gap-2 overflow-x-auto pb-1 thin-scroll">
            {['全部', ...CATEGORIES].map((category) => (
              <button
                key={category}
                onClick={() => setActiveCat(category)}
                className={`shrink-0 min-h-11 px-3 rounded-lg text-sm cursor-pointer transition-colors ${
                  activeCat === category
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-bold'
                    : 'bg-[var(--control)] text-[var(--control-text)]'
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
                const labels = item.dualLabels ?? ['明', '暗'];
                return (
                  <div id={`fan-setting-${item.id}`} key={item.id} className="py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex-1 min-w-32">
                        <div className="text-sm font-medium">
                          {item.name}
                          {changed && <span className="text-xs text-[var(--accent)] ml-2">已改</span>}
                        </div>
                        <div className="text-xs text-[var(--muted-text)] mt-0.5">
                          預設：{fanLabel(item)}
                          {item.fan !== 0 ? ' 番' : ''}
                        </div>
                      </div>
                      {item.fan === 0 ? (
                        <span className="text-xs text-[var(--muted-text)] py-2">按牌姿／副露自動計</span>
                      ) : Array.isArray(item.fan) ? (
                        <div className="flex gap-2">
                          {(['first', 'second'] as const).map((field, index) => (
                            <label key={field} className="flex items-center gap-1.5 text-xs text-[var(--control-text)]">
                              {labels[index]}
                              <input
                                type="number"
                                inputMode="numeric"
                                min="0"
                                max="9999"
                                step="1"
                                value={row[field]}
                                onChange={(event) => updateRow(item.id, field, event.target.value)}
                                aria-label={`${item.name}${labels[index]}番數`}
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

        {/* 手機底部右側預留安全區，避開任何託管平台右下角浮動徽章遮擋 */}
        <footer className="px-4 pr-28 sm:pr-4 py-3 border-t border-[var(--theme-border)] bg-[var(--surface)] flex items-center gap-2 pb-[calc(12px+env(safe-area-inset-bottom))]">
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
          <div className="hidden sm:block ml-auto text-xs text-[var(--muted-text)]">
            {modifiedCount} 項同預設不同
          </div>
        </footer>
      </section>
    </div>
  );
}

export default function Home() {
  const initial = useMemo(() => loadActiveState(), []);
  const [hand, setHand] = useState<Tile[]>(() => initial?.hand ?? []);
  const [winTile, setWinTile] = useState<Tile | null>(() => initial?.winTile ?? null);
  const [melds, setMelds] = useState<Meld[]>(() => initial?.melds ?? []);
  const [mode, setMode] = useState<Mode>('hand');
  const [suitGroup, setSuitGroup] = useState<'tong' | 'sok' | 'wan' | 'zi'>('tong');
  const [zimo, setZimo] = useState<boolean>(() => initial?.zimo ?? true);
  const [dealer, setDealer] = useState<boolean>(() => initial?.dealer ?? false);
  const [dealerStreak, setDealerStreak] = useState<number>(() => initial?.dealerStreak ?? 0);
  const [roundWind, setRoundWind] = useState<number>(() => initial?.roundWind ?? 0);
  const [seatWind, setSeatWind] = useState<number>(() => initial?.seatWind ?? 0);
  const [zhengFlowers, setZhengFlowers] = useState<number>(() => initial?.zhengFlowers ?? 0);
  const [lanFlowers, setLanFlowers] = useState<number>(() => initial?.lanFlowers ?? 0);
  const [pickedFlowers, setPickedFlowers] = useState<number[]>(() => initial?.pickedFlowers ?? []);
  const [showTable, setShowTable] = useState(false);
  const [activeCat, setActiveCat] = useState<string>('全部');
  const [tableSearch, setTableSearch] = useState('');
  const [manual, setManual] = useState<ManualInstance[]>(() =>
    (initial?.manual ?? []).map((x) => ({ uid: uidSeq++, id: x.id, concealed: x.concealed }))
  );
  const [cashCounts, setCashCounts] = useState<Record<string, number>>(() => initial?.cashCounts ?? {});
  const [fanOverrides, setFanOverrides] = useState<FanOverrides>(() => loadFanOverrides());
  const [showFanSettings, setShowFanSettings] = useState(false);
  const [theme, setTheme] = useState<Theme>(loadTheme);
  const [recentHands, setRecentHands] = useState<RecentSnapshot[]>(() => loadRecentHands());
  const [showRecent, setShowRecent] = useState(false);
  const [copiedToast, setCopiedToast] = useState(false);

  const scoreSheetRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const themeColor = THEMES.find((item) => item.id === theme)?.background ?? '#151a16';
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.backgroundColor = themeColor;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // 瀏覽器不支援儲存時仍可即時切換主題
    }
  }, [theme]);

  // 當有點選具體 8 隻花牌時，轉門風會自動重算幾隻正花、幾隻爛花
  useEffect(() => {
    if (pickedFlowers.length === 0) return;
    const zheng = pickedFlowers.filter((id) => id % 4 === seatWind).length;
    const lan = pickedFlowers.length - zheng;
    setZhengFlowers(zheng);
    setLanFlowers(lan);
  }, [pickedFlowers, seatWind]);

  // 自動暫存手牌及牌姿，防止手機意外 Refresh 丟失進度
  useEffect(() => {
    const payload: PersistedState = {
      hand,
      winTile,
      melds,
      zimo,
      dealer,
      dealerStreak,
      roundWind,
      seatWind,
      zhengFlowers,
      lanFlowers,
      pickedFlowers,
      manual: manual.map((m) => ({ id: m.id, concealed: m.concealed })),
      cashCounts,
    };
    try {
      window.localStorage.setItem(ACTIVE_STATE_KEY, JSON.stringify(payload));
    } catch {
      // 忽略私密模式配額限制
    }
  }, [
    hand,
    winTile,
    melds,
    zimo,
    dealer,
    dealerStreak,
    roundWind,
    seatWind,
    zhengFlowers,
    lanFlowers,
    pickedFlowers,
    manual,
    cashCounts,
  ]);

  const hasSeasonPicked = pickedFlowers.some((f) => f < 4);
  const hasPlantPicked = pickedFlowers.some((f) => f >= 4);
  const allSeasonsPicked = [0, 1, 2, 3].every((f) => pickedFlowers.includes(f));
  const allPlantsPicked = [4, 5, 6, 7].every((f) => pickedFlowers.includes(f));
  const hasBothFlowerSeries =
    pickedFlowers.length > 0
      ? hasSeasonPicked && hasPlantPicked
      : zhengFlowers + lanFlowers >= 7 || (zhengFlowers === 2 && zhengFlowers + lanFlowers >= 2);

  const input: HandInput = {
    hand,
    winTile,
    melds,
    zimo,
    dealer,
    dealerStreak,
    roundWind,
    seatWind,
    zhengFlowers,
    lanFlowers,
    hasBothFlowerSeries,
  };

  const result = useMemo(
    () => calculateFan(input, fanOverrides),
    [
      hand,
      winTile,
      melds,
      zimo,
      dealer,
      dealerStreak,
      roundWind,
      seatWind,
      zhengFlowers,
      lanFlowers,
      hasBothFlowerSeries,
      fanOverrides,
    ]
  );

  const meldTileCount = melds.reduce((s, m) => s + m.tiles.length, 0);
  const gangCount = melds.filter((m) => m.type === 'ming' || m.type === 'an').length;
  const expectedTiles = 17 + gangCount;
  const totalTiles = hand.length + (winTile != null ? 1 : 0) + meldTileCount;
  const isWaiting16State = winTile == null && hand.length + meldTileCount === expectedTiles - 1;

  const waitOptions = useMemo(() => {
    if (!isWaiting16State) return [];
    const { winTile: _unused, ...withoutWin } = input;
    void _unused;
    return previewWaits(withoutWin, fanOverrides);
  }, [
    isWaiting16State,
    hand,
    melds,
    zimo,
    dealer,
    dealerStreak,
    roundWind,
    seatWind,
    zhengFlowers,
    lanFlowers,
    hasBothFlowerSeries,
    fanOverrides,
  ]);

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
    const reason = manualBlockReason(
      p.id,
      input,
      autoItems,
      validManual.map((x) => x.id),
      item.repeatable
    );
    if (reason) continue;
    validManual.push(p);
    autoItems = applyManualOverrides(
      result.ok ? result.items : [],
      validManual.map((x) => x.id),
      menqingFan
    );
  }
  useEffect(() => {
    if (validManual.length !== manual.length) setManual(validManual);
  }, [manual.length, validManual.length]);

  const manualIds = validManual.map((p) => p.id);
  const manualGroups = useMemo(() => {
    const map = new Map<string, ManualInstance[]>();
    for (const inst of validManual) {
      const list = map.get(inst.id) ?? [];
      list.push(inst);
      map.set(inst.id, list);
    }
    return [...map.entries()];
  }, [validManual]);

  const manualTotal = manualGroups.reduce((sum, [id, instances]) => {
    const item = itemMap.get(id);
    return item ? sum + calcManualGroupTotal(id, instances, item, fanOverrides) : sum;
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

  function canTapTile(t: Tile): boolean {
    if (mode === 'win') {
      const currentWithoutOldWin = used[t] - (winTile === t ? 1 : 0);
      return currentWithoutOldWin < 4;
    }
    if (mode === 'hand') {
      if (used[t] >= 4) return false;
      const maxHand = expectedTiles - meldTileCount - 1;
      if (hand.length < maxHand) return true;
      // 手牌已入滿 16 張而未揀食糊張時，直接允許下一張作為食糊張
      return hand.length === maxHand && winTile == null;
    }
    // 副露模式（碰 / 上 / 明槓 / 暗槓）
    if (melds.length >= 5) return false;
    const maxRemainingMelds = Math.floor((expectedTiles - 1 - hand.length - meldTileCount) / 3);
    if (maxRemainingMelds < 1) return false;
    if (mode === 'chow') {
      if (t >= 27 || t % 9 > 6) return false;
      return used[t] < 4 && used[t + 1] < 4 && used[t + 2] < 4;
    }
    const need = mode === 'ming' || mode === 'an' ? 4 : 3;
    return used[t] + need <= 4;
  }

  function tapTile(t: Tile) {
    if (!canTapTile(t)) return;
    if (mode === 'win') {
      setWinTile(t);
      return;
    }
    if (mode === 'hand') {
      const maxHand = expectedTiles - meldTileCount - 1;
      if (hand.length >= maxHand && winTile == null) {
        setWinTile(t);
        setMode('win');
        return;
      }
      const nextLen = hand.length + 1;
      setHand((h) => [...h, t].sort((a, b) => a - b));
      if (nextLen >= maxHand && winTile == null) {
        setMode('win');
      }
      return;
    }
    if (mode === 'chow') {
      setMelds((m) => [...m, { type: 'chow', tiles: [t, t + 1, t + 2] }]);
      setMode('hand');
      return;
    }
    const need = mode === 'ming' || mode === 'an' ? 4 : 3;
    const tiles = Array(need).fill(t);
    setMelds((m) => [...m, { type: mode as Meld['type'], tiles }]);
    setMode('hand');
  }

  function toggleFlowerTile(flowerId: number) {
    setPickedFlowers((prev) => {
      const next = prev.includes(flowerId)
        ? prev.filter((id) => id !== flowerId)
        : [...prev, flowerId].sort((a, b) => a - b);
      if (next.length === 0) {
        setZhengFlowers(0);
        setLanFlowers(0);
      } else {
        const zheng = next.filter((id) => id % 4 === seatWind).length;
        setZhengFlowers(zheng);
        setLanFlowers(next.length - zheng);
      }
      return next;
    });
  }

  function adjustManualFlower(kind: 'zheng' | 'lan', delta: number) {
    setPickedFlowers([]);
    if (kind === 'zheng') {
      setZhengFlowers((prev) => {
        const maxAllowed = Math.min(2, 8 - lanFlowers);
        return Math.max(0, Math.min(maxAllowed, prev + delta));
      });
    } else {
      setLanFlowers((prev) => {
        const maxAllowed = Math.min(6, 8 - zhengFlowers);
        return Math.max(0, Math.min(maxAllowed, prev + delta));
      });
    }
  }

  function archiveIfValid() {
    if (!result.ok || winTile == null) return;
    const allNames = [
      ...autoItems.map((i) => `${i.name} ${i.fan}番`),
      ...manualGroups.map(([id, list]) => {
        const item = itemMap.get(id)!;
        const f = calcManualGroupTotal(id, list, item, fanOverrides);
        return `${item.name}${list.length > 1 ? `×${list.length}` : ''} ${f}番`;
      }),
    ].join(' · ');
    const snap: RecentSnapshot = {
      id: `${Date.now()}`,
      savedAt: new Date().toLocaleTimeString('zh-HK', { hour: '2-digit', minute: '2-digit' }),
      summary: allNames || '0 番',
      grandTotal,
      cashTotal,
      previewTiles: [...melds.flatMap((m) => m.tiles), ...hand, winTile].slice(0, 10),
      state: {
        hand,
        winTile,
        melds,
        zimo,
        dealer,
        dealerStreak,
        roundWind,
        seatWind,
        zhengFlowers,
        lanFlowers,
        pickedFlowers,
        manual: validManual.map((m) => ({ id: m.id, concealed: m.concealed })),
        cashCounts,
      },
    };
    setRecentHands((prev) => {
      const duplicate =
        prev[0] &&
        prev[0].grandTotal === snap.grandTotal &&
        prev[0].summary === snap.summary &&
        JSON.stringify(prev[0].state.hand) === JSON.stringify(snap.state.hand) &&
        prev[0].state.winTile === snap.state.winTile;
      const next = duplicate ? prev : [snap, ...prev].slice(0, 5);
      try {
        window.localStorage.setItem(RECENT_HANDS_KEY, JSON.stringify(next));
      } catch {
        // 忽略儲存限制
      }
      return next;
    });
  }

  // 主清零按鈕：徹底重置手牌、副露、手動番、現金獎及所有牌姿（莊家、冧莊、正花、爛花）
  function clearAll() {
    archiveIfValid();
    setHand([]);
    setWinTile(null);
    setMelds([]);
    setManual([]);
    setCashCounts({});
    setMode('hand');
    setZimo(true);
    setDealer(false);
    setDealerStreak(0);
    setZhengFlowers(0);
    setLanFlowers(0);
    setPickedFlowers([]);
  }

  // 次要按鈕：只清空手牌與今鋪花/莊，保留圈風及門風方便同位計下一鋪
  function clearTilesKeepWinds() {
    archiveIfValid();
    setHand([]);
    setWinTile(null);
    setMelds([]);
    setManual([]);
    setCashCounts({});
    setMode('hand');
    setDealer(false);
    setDealerStreak(0);
    setZhengFlowers(0);
    setLanFlowers(0);
    setPickedFlowers([]);
  }

  function restoreSnapshot(snap: RecentSnapshot) {
    const s = snap.state;
    setHand(s.hand);
    setWinTile(s.winTile);
    setMelds(s.melds);
    setZimo(s.zimo);
    setDealer(s.dealer);
    setDealerStreak(s.dealerStreak);
    setRoundWind(s.roundWind);
    setSeatWind(s.seatWind);
    setZhengFlowers(s.zhengFlowers);
    setLanFlowers(s.lanFlowers);
    setPickedFlowers(s.pickedFlowers ?? []);
    setManual((s.manual ?? []).map((x) => ({ uid: uidSeq++, id: x.id, concealed: x.concealed })));
    setCashCounts(s.cashCounts ?? {});
    setShowRecent(false);
  }

  async function copyScoreSummary() {
    const windText = `${WINDS[roundWind]}圈${WINDS[seatWind]}位`;
    const stateText = `${zimo ? '自摸' : '出銃'}${dealer ? ` · 莊家(冧${dealerStreak})` : ''}`;
    const lines = [
      `【港式台牌計番】${windText} · ${stateText}`,
      ...autoItems.map((i) => `- ${i.name}：${i.fan} 番`),
      ...manualGroups.map(([id, list]) => {
        const item = itemMap.get(id)!;
        const f = calcManualGroupTotal(id, list, item, fanOverrides);
        return `- ${item.name}${list.length > 1 ? ` ×${list.length}` : ''}：${f} 番`;
      }),
      `總計：${grandTotal} 番${cashTotal !== 0 ? `（另現金獎：${cashTotal > 0 ? '+' : ''}${cashTotal} 底）` : ''}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedToast(true);
      window.setTimeout(() => setCopiedToast(false), 2000);
    } catch {
      // Clipboard API fallback
    }
  }

  const visibleFans = FANS.filter((f) => {
    const inCat = activeCat === '全部' || f.cat === activeCat;
    const q = tableSearch.trim().toLowerCase();
    const match = !q || `${f.name} ${f.note ?? ''} ${f.cat}`.toLowerCase().includes(q);
    return inCat && match;
  });

  const manualCountById: Record<string, number> = {};
  for (const p of validManual) manualCountById[p.id] = (manualCountById[p.id] || 0) + 1;

  return (
    <div className="app-shell min-h-100dvh text-[var(--text)] pb-40">
      <header className="px-4 pt-5 pb-4 border-b border-[var(--theme-border)]">
        <div className="flex items-center gap-3.5 max-w-3xl mx-auto">
          <div className="brand-mark" aria-hidden="true">台</div>
          <div className="flex-1 min-w-0">
            <div className="text-[10px] font-semibold tracking-[0.18em] text-[var(--accent)] mb-1">
              HONG KONG · 17 TILES
            </div>
            <h1 className="display-font text-xl sm:text-2xl leading-tight">港式台牌計番器</h1>
            <p className="text-xs text-[var(--muted-text)] mt-0.5">
              撳牌入型 · 聽牌預覽 · 點花自動判番
            </p>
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

      <main className="px-3 sm:px-4 py-4 space-y-4 max-w-3xl mx-auto">
        {customFanCount > 0 && (
          <section className="border-l-2 border-[var(--accent)] bg-[var(--surface)] px-4 py-2 flex items-center gap-3 rounded-r-lg">
            <p className="flex-1 text-sm text-[var(--text)]">已套用 {customFanCount} 項自訂番數</p>
            <button
              onClick={() => setShowFanSettings(true)}
              className="min-h-11 px-2 text-sm text-[var(--accent)] cursor-pointer hover:underline"
            >
              檢查／修改
            </button>
          </section>
        )}

        {recentHands.length > 0 && (
          <section className="panel overflow-hidden">
            <button
              onClick={() => setShowRecent((v) => !v)}
              className="w-full min-h-11 px-4 py-2.5 flex items-center justify-between cursor-pointer text-xs"
              aria-expanded={showRecent}
            >
              <span className="font-semibold text-[var(--muted-text)]">
                最近計番紀錄（{recentHands.length} 手，撳此回看）
              </span>
              <span className="text-[var(--accent)]">{showRecent ? '▲' : '▼'}</span>
            </button>
            {showRecent && (
              <div className="px-3 pb-3 space-y-2 border-t border-[var(--theme-border)] pt-2.5">
                {recentHands.map((snap) => (
                  <div
                    key={snap.id}
                    className="bg-[var(--surface)] rounded-lg px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-bold text-[var(--accent)] text-sm">{snap.grandTotal} 番</span>
                        {snap.cashTotal !== 0 && (
                          <span className="text-[var(--muted-text)]">
                            （{snap.cashTotal > 0 ? '+' : ''}
                            {snap.cashTotal} 底）
                          </span>
                        )}
                        <span className="text-[var(--muted-text)] ml-auto">{snap.savedAt}</span>
                      </div>
                      <p className="text-xs text-[var(--muted-text)] truncate mt-0.5">{snap.summary}</p>
                    </div>
                    <button
                      onClick={() => restoreSnapshot(snap)}
                      className="min-h-11 px-3 rounded-lg bg-[var(--control)] text-xs font-medium cursor-pointer hover:bg-[var(--control-hover)] shrink-0"
                    >
                      載入
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        <section className="panel p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <div className="section-kicker mb-1.5">01 · 牌局</div>
              <span className="text-xs text-[var(--muted-text)]">
                已入 <strong className="text-[var(--text)] text-sm">{totalTiles}</strong>/{expectedTiles} 張
                {totalTiles < expectedTiles && (
                  <span className="ml-1.5 text-[var(--accent)]">
                    （仲差 {expectedTiles - totalTiles} 張）
                  </span>
                )}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={clearTilesKeepWinds}
                className="min-h-11 px-2.5 rounded-lg bg-[var(--control)] text-xs text-[var(--control-text)] cursor-pointer hover:bg-[var(--control-hover)]"
              >
                只清牌（留風位）
              </button>
              <button
                onClick={clearAll}
                className="min-h-11 px-2.5 rounded-lg bg-[var(--surface)] border border-[var(--theme-border)] text-xs text-[var(--danger)] cursor-pointer hover:bg-[var(--control)]"
              >
                全部清零
              </button>
            </div>
          </div>

          {melds.length > 0 && (
            <div>
              <div className="text-xs text-[var(--muted-text)] mb-1.5">副露（{melds.length}/5 組）</div>
              <div className="space-y-1.5">
                {melds.map((m, i) => (
                  <div key={i} className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs w-9 text-[var(--accent)] font-medium">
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
                <TileChip
                  key={i}
                  t={t}
                  onClick={() => setHand((h) => h.filter((_, k) => k !== i))}
                />
              ))}
              {hand.length === 0 && (
                <span className="text-xs text-[var(--muted-text)] self-center">未入牌</span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <div className="text-xs text-[var(--muted-text)] mb-1.5">食糊嗰張</div>
              {winTile != null ? (
                <div className="flex items-center gap-2">
                  <TileChip t={winTile} gold onClick={() => setWinTile(null)} />
                  <span className="text-xs text-[var(--muted-text)]">
                    {tileName(winTile)}（撳牌可移除）
                  </span>
                </div>
              ) : (
                <span className="text-xs text-[var(--muted-text)]">
                  入夠 16 張會自動跳去揀食糊張，或直接撳下面聽牌預覽
                </span>
              )}
            </div>
          </div>

          {/* 16 張牌即時聽牌 / 叫糊番數預覽 */}
          {isWaiting16State && (
            <div className="rounded-xl border border-[var(--accent)] bg-[var(--surface)] p-3 space-y-2">
              {waitOptions.length > 0 ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--accent)]">
                      聽牌預覽（叫 {waitOptions.length} 扉{waitOptions.length === 1 ? ' · 獨獨' : ''}）
                    </span>
                    <span className="text-[11px] text-[var(--muted-text)]">撳牌即設為食糊張</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {waitOptions.map((opt) => (
                      <button
                        key={opt.tile}
                        onClick={() => setWinTile(opt.tile)}
                        className="min-h-12 px-2.5 py-2 rounded-lg bg-[var(--control)] hover:bg-[var(--control-hover)] flex items-center gap-2 text-left cursor-pointer transition active:scale-95"
                      >
                        <TileFace t={opt.tile} w={26} />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold truncate">{tileName(opt.tile)}</div>
                          <div className="text-[11px] text-[var(--accent)] font-semibold tabular-nums">
                            摸 {opt.zimoTotal} / 銃 {opt.discardTotal} 番
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-xs text-[var(--danger)]">
                  目前 16 張牌未組成叫糊牌型，請檢查手牌或副露有冇入錯。
                </p>
              )}
            </div>
          )}
        </section>

        <section className="panel p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="section-kicker">02 · 入牌</div>
            <span className="text-xs text-[var(--accent)] font-medium">
              當前模式：{MODES.find(([m]) => m === mode)?.[1]}
            </span>
          </div>
          {/* 手機改為 3×2 兩排大掣，字體清晰唔會逼埋一排誤觸 */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-3.5" aria-label="入牌模式">
            {MODES.map(([m, label]) => {
              const meldDisabled =
                (m === 'pong' || m === 'chow' || m === 'ming' || m === 'an') && melds.length >= 5;
              return (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  disabled={meldDisabled}
                  aria-pressed={mode === m}
                  className={`control-button min-h-11 py-2 px-2 rounded-[10px] text-sm font-medium cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                    mode === m
                      ? 'control-active font-bold'
                      : 'bg-[var(--control)] text-[var(--control-text)] hover:bg-[var(--control-hover)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-4 gap-1.5 mb-3.5" aria-label="牌類">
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
                  suitGroup === key
                    ? 'control-active font-bold'
                    : 'bg-[var(--control)] text-[var(--control-text)] hover:bg-[var(--control-hover)]'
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
            ).map((t) => {
              const countUsed = used[t];
              const disabled = !canTapTile(t);
              return (
                <button
                  key={t}
                  onClick={() => tapTile(t)}
                  disabled={disabled}
                  aria-label={`${tileName(t)}，已用 ${countUsed} 張`}
                  className="tile-button flex items-center justify-center min-h-[4.5rem] py-2 rounded-[10px] cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed"
                >
                  <TileFace t={t} w={40} />
                  {countUsed > 0 && (
                    <span className="absolute top-1 right-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] leading-none">
                      {countUsed}/4
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <section className="panel p-4 space-y-4">
          <div className="section-kicker">03 · 牌姿與花牌</div>
          <div className="flex gap-2">
            {([['自摸', true], ['出銃', false]] as [string, boolean][]).map(([label, v]) => (
              <button
                key={label}
                onClick={() => setZimo(v)}
                aria-pressed={zimo === v}
                className={`control-button flex-1 min-h-11 py-2.5 rounded-[10px] text-sm font-medium cursor-pointer ${
                  zimo === v
                    ? 'control-active font-bold'
                    : 'bg-[var(--control)] text-[var(--control-text)] hover:bg-[var(--control-hover)]'
                }`}
              >
                {label}
              </button>
            ))}
            <button
              onClick={() => setDealer((d) => !d)}
              aria-pressed={dealer}
              className={`control-button flex-1 min-h-11 py-2.5 rounded-[10px] text-sm font-medium cursor-pointer ${
                dealer
                  ? 'control-active font-bold'
                  : 'bg-[var(--control)] text-[var(--control-text)] hover:bg-[var(--control-hover)]'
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
              <span className="font-bold text-[var(--accent)] min-w-5 text-center">{dealerStreak}</span>
              <button
                onClick={() => setDealerStreak((n) => n + 1)}
                className="w-11 h-11 rounded-lg bg-[var(--control)] cursor-pointer"
                aria-label="增加冧莊次數"
              >
                +
              </button>
              <span className="text-xs text-[var(--accent)] font-semibold">
                = {2 * dealerStreak + 1} 番
              </span>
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
                      val === i
                        ? 'control-active font-bold'
                        : 'bg-[var(--control)] text-[var(--control-text)] hover:bg-[var(--control-hover)]'
                    }`}
                  >
                    {w}
                    {label === '門風' && <span className="text-[11px] opacity-75 ml-0.5">({i + 1})</span>}
                  </button>
                ))}
              </div>
            </div>
          ))}

          {/* 直覺 8 隻花牌點選器：自動跟門風（東1 南2 西3 北4）分正花／爛花 */}
          <div className="space-y-2 pt-1 border-t border-[var(--theme-border)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[var(--muted-text)]">
                點花自動對門風（{WINDS[seatWind]}位＝{seatWind + 1}號正花 ★）
              </span>
              {(zhengFlowers > 0 || lanFlowers > 0) && (
                <button
                  onClick={() => {
                    setPickedFlowers([]);
                    setZhengFlowers(0);
                    setLanFlowers(0);
                  }}
                  className="text-xs text-[var(--danger)] cursor-pointer hover:underline px-1 py-1"
                >
                  清花
                </button>
              )}
            </div>
            <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="點選花牌">
              {FLOWER_TILES.map((f) => {
                const active = pickedFlowers.includes(f.id);
                const isSeatMatch = f.id % 4 === seatWind;
                return (
                  <button
                    key={f.id}
                    onClick={() => toggleFlowerTile(f.id)}
                    aria-pressed={active}
                    className={`control-button min-h-11 px-2 py-1.5 rounded-[10px] text-xs font-medium cursor-pointer flex items-center justify-center gap-1 ${
                      active
                        ? 'control-active font-bold'
                        : 'bg-[var(--control)] text-[var(--control-text)] hover:bg-[var(--control-hover)]'
                    }`}
                  >
                    <span>
                      {f.num}
                      {f.label}
                    </span>
                    {isSeatMatch && (
                      <span className="text-[10px]" title="正花">
                        ★
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {(allSeasonsPicked || allPlantsPicked) && (
              <div className="flex flex-wrap gap-2 pt-1">
                {allSeasonsPicked && (
                  <button
                    onClick={() =>
                      setCashCounts((p) => ({ ...p, yitaihua: Math.max(1, p.yitaihua || 0) }))
                    }
                    className="min-h-9 px-3 rounded-lg bg-[var(--surface)] border border-[var(--accent)] text-xs text-[var(--accent)] cursor-pointer"
                  >
                    {cashCounts.yitaihua ? '已計一台花 (+1底) ✓' : '齊春夏秋冬 → 撳此加「一台花 +1底」'}
                  </button>
                )}
                {allPlantsPicked && (
                  <button
                    onClick={() =>
                      setCashCounts((p) => ({ ...p, yitaicao: Math.max(1, p.yitaicao || 0) }))
                    }
                    className="min-h-9 px-3 rounded-lg bg-[var(--surface)] border border-[var(--accent)] text-xs text-[var(--accent)] cursor-pointer"
                  >
                    {cashCounts.yitaicao ? '已計一台草 (+0.5底) ✓' : '齊梅蘭竹菊 → 撳此加「一台草 +0.5底」'}
                  </button>
                )}
              </div>
            )}

            {/* 保留直接加減數目（正花最多 2 隻，爛花最多 6 隻，總花數 <= 8） */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <div className="flex items-center justify-between bg-[var(--surface)] rounded-lg px-3 py-1.5">
                <span className="text-xs text-[var(--muted-text)]">正花（2番，最多2）</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => adjustManualFlower('zheng', -1)}
                    disabled={zhengFlowers <= 0}
                    className="w-11 h-11 rounded-lg bg-[var(--control)] cursor-pointer disabled:opacity-30"
                    aria-label="減少正花"
                  >
                    −
                  </button>
                  <span className="w-5 text-center font-bold text-[var(--accent)]">{zhengFlowers}</span>
                  <button
                    onClick={() => adjustManualFlower('zheng', 1)}
                    disabled={zhengFlowers >= 2 || zhengFlowers + lanFlowers >= 8}
                    className="w-11 h-11 rounded-lg bg-[var(--control)] cursor-pointer disabled:opacity-30"
                    aria-label="增加正花"
                  >
                    +
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between bg-[var(--surface)] rounded-lg px-3 py-1.5">
                <span className="text-xs text-[var(--muted-text)]">爛花（1番，最多6）</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => adjustManualFlower('lan', -1)}
                    disabled={lanFlowers <= 0}
                    className="w-11 h-11 rounded-lg bg-[var(--control)] cursor-pointer disabled:opacity-30"
                    aria-label="減少爛花"
                  >
                    −
                  </button>
                  <span className="w-5 text-center font-bold text-[var(--accent)]">{lanFlowers}</span>
                  <button
                    onClick={() => adjustManualFlower('lan', 1)}
                    disabled={lanFlowers >= 6 || zhengFlowers + lanFlowers >= 8}
                    className="w-11 h-11 rounded-lg bg-[var(--control)] cursor-pointer disabled:opacity-30"
                    aria-label="增加爛花"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section ref={scoreSheetRef} id="score-sheet" className="score-sheet p-5 sm:p-6">
          <div className="relative z-10">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <div className="text-[10px] font-bold tracking-[0.18em] text-[var(--accent)] mb-1">
                  SCORE SHEET
                </div>
                <h2 className="display-font text-xl">判番明細</h2>
              </div>
              <div className="flex items-center gap-3">
                {result.ok && (
                  <button
                    onClick={copyScoreSummary}
                    className="min-h-11 px-3 rounded-lg bg-[var(--control)] text-xs font-medium cursor-pointer hover:bg-[var(--control-hover)]"
                  >
                    {copiedToast ? '已複製 ✓' : '複製番單'}
                  </button>
                )}
                <div className="text-right">
                  <div className="text-xs text-[var(--muted-text)] mb-1">總番數</div>
                  <div className="score-number">
                    {grandTotal}
                    <span className="text-base ml-1 tracking-normal">番</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 最佳拆牌組合視覺化，方便同牌友對牌 */}
            {result.ok && result.decomp && (
              <div className="mb-4 p-2.5 rounded-lg bg-[var(--bg)]/50 border border-[var(--theme-border)]">
                <div className="text-[11px] text-[var(--muted-text)] mb-1.5">最佳拆牌組合</div>
                <div className="flex flex-wrap items-center gap-2">
                  {result.decomp.sets.map((s, idx) => (
                    <div
                      key={idx}
                      className="inline-flex items-center gap-0.5 bg-[var(--surface)] px-1.5 py-1 rounded-md border border-[var(--theme-border)]"
                    >
                      <span className="text-[10px] text-[var(--accent)] mr-1">{s.label}</span>
                      {s.tiles.map((t, j) => (
                        <TileChip key={j} t={t} size={20} compact />
                      ))}
                    </div>
                  ))}
                  {result.decomp.pair.length > 0 && (
                    <div className="inline-flex items-center gap-0.5 bg-[var(--surface)] px-1.5 py-1 rounded-md border border-[var(--accent)]">
                      <span className="text-[10px] text-[var(--accent)] mr-1">眼</span>
                      {result.decomp.pair.map((t, j) => (
                        <TileChip key={j} t={t} size={20} compact />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {!result.ok ? (
              <p className="text-sm font-medium text-[var(--accent)] border-t border-[var(--theme-border)] pt-4">
                {isWaiting16State && waitOptions.length > 0
                  ? `已入 16 張（叫緊 ${waitOptions.length} 扉），請喺上方「聽牌預覽」撳食糊嗰張牌`
                  : result.error}
              </p>
            ) : (
              <div className="divide-y divide-[var(--theme-border)] border-y border-[var(--theme-border)]">
                {autoItems.map((i) => (
                  <div key={i.id} className="flex items-baseline justify-between gap-3 py-2.5 text-sm">
                    <span className="font-medium">
                      {i.name}
                      {i.note && (
                        <span className="block text-xs font-normal text-[var(--muted-text)] mt-0.5">
                          {i.note}
                        </span>
                      )}
                    </span>
                    <span className="text-[var(--accent)] font-bold shrink-0 tabular-nums">
                      {i.fan} 番
                      {isAutoFanCustomized(i.id, fanOverrides) && (
                        <span className="block text-[10px] text-right tracking-wider">自訂</span>
                      )}
                    </span>
                  </div>
                ))}
                {manualGroups.map(([id, list]) => {
                  const item = itemMap.get(id)!;
                  const f = calcManualGroupTotal(id, list, item, fanOverrides);
                  return (
                    <div
                      key={`manual-${id}`}
                      className="flex items-baseline justify-between gap-3 py-2.5 text-sm"
                    >
                      <span className="font-medium">
                        {item.name}
                        {list.length > 1 ? ` ×${list.length}` : ''}
                        <span className="ml-2 text-[11px] text-[var(--muted-text)]">手動補加</span>
                      </span>
                      <span className="text-[var(--accent)] font-bold shrink-0 tabular-nums">{f} 番</span>
                    </div>
                  );
                })}
              </div>
            )}
            <p className="text-xs text-[var(--muted-text)] mt-4 leading-relaxed max-w-xl">
              自動判別牌型、聽牌獨獨及花位；時態、叮、對碰／假獨、大花糊（不拉計番時）等可喺下方番表搜尋補加。矛盾或重複項目會自動防呆停用。
            </p>
          </div>
        </section>

        {validManual.length > 0 && (
          <section className="panel p-4 space-y-2">
            <h2 className="text-sm font-bold text-[var(--muted-text)]">已選取手動項目（{manualTotal} 番）</h2>
            {validManual.map((p) => {
              const item = itemMap.get(p.id)!;
              const dual = Array.isArray(item.fan);
              const labels = item.dualLabels ?? ['明', '暗'];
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
                      {p.concealed ? labels[1] : labels[0]}
                    </button>
                  )}
                  <span className="text-[var(--accent)] font-bold">
                    {fanValue(item, p.concealed, fanOverrides[p.id])} 番
                  </span>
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
            className="w-full min-h-11 px-4 py-3 flex items-center justify-between cursor-pointer"
            aria-expanded={showTable}
          >
            <span className="text-sm font-bold">全部牌型番表（搜尋／撳 + 手動補加）</span>
            <span className="text-[var(--accent)]">{showTable ? '▲' : '▼'}</span>
          </button>
          {showTable && (
            <div className="px-3 pb-3 space-y-2.5">
              <input
                type="search"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="快速搜尋番種，例如：槓上、叮、對碰、大花糊"
                aria-label="搜尋牌型番表"
                className="w-full h-11 rounded-lg bg-[var(--surface)] border border-[var(--theme-border)] px-3 text-base text-[var(--text)] placeholder:text-[var(--placeholder)]"
              />
              <div className="flex gap-2 overflow-x-auto pb-1 thin-scroll">
                {['全部', ...CATEGORIES].map((c) => (
                  <button
                    key={c}
                    onClick={() => setActiveCat(c)}
                    className={`shrink-0 min-h-11 px-3 py-2 rounded-full text-xs font-medium cursor-pointer transition ${
                      activeCat === c
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-bold'
                        : 'bg-[var(--control)] text-[var(--control-text)]'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <div className="space-y-1.5 max-h-[26rem] overflow-y-auto pr-0.5 thin-scroll">
                {visibleFans.map((item) => {
                  const cnt = manualCountById[item.id] || 0;
                  const locked = item.fan === 0 && !item.repeatable;
                  const blockReason = locked
                    ? null
                    : manualBlockReason(item.id, input, autoItems, manualIds, item.repeatable);
                  return (
                    <div
                      key={item.id}
                      className="flex items-center gap-2 bg-[var(--surface)] rounded-lg px-2.5 py-2"
                    >
                      <div className="flex-1 min-w-0">
                        <span className="text-sm font-medium">{item.name}</span>
                        <span className="text-[var(--accent)] text-xs font-bold ml-2">
                          {fanLabel(item, fanOverrides[item.id])}
                          {item.fan !== 0 ? ' 番' : ''}
                        </span>
                        {item.note && (
                          <p className="text-xs text-[var(--muted-text)] mt-0.5">{item.note}</p>
                        )}
                        {blockReason && (
                          <p className="text-xs text-[var(--danger)] mt-0.5">{blockReason}</p>
                        )}
                      </div>
                      {!locked && (
                        <>
                          {cnt > 0 && (
                            <span className="text-xs text-[var(--accent)] font-bold">×{cnt}</span>
                          )}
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
                    <div
                      className={`text-xs font-bold shrink-0 tabular-nums ${
                        c.dai > 0 ? 'text-[var(--accent)]' : 'text-[var(--danger)]'
                      }`}
                    >
                      {c.dai > 0 ? '+' : ''}
                      {c.dai} 底
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      onClick={() =>
                        setCashCounts((p) => ({ ...p, [c.id]: Math.max(0, (p[c.id] || 0) - 1) }))
                      }
                      className="control-button min-w-11 w-11 h-11 rounded-[10px] bg-[var(--control)] cursor-pointer hover:bg-[var(--control-hover)]"
                      aria-label={`減少 ${c.name}`}
                    >
                      −
                    </button>
                    <span className="min-w-6 text-center text-lg font-bold tabular-nums">{cnt}</span>
                    <button
                      onClick={() => setCashCounts((p) => ({ ...p, [c.id]: (p[c.id] || 0) + 1 }))}
                      className="control-button min-w-11 w-11 h-11 rounded-[10px] bg-[var(--control)] cursor-pointer hover:bg-[var(--control-hover)]"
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
                    theme === item.id
                      ? 'control-active font-bold'
                      : 'text-[var(--control-text)] hover:bg-[var(--control)]'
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

      {/* 手機底部右側預留 pr-28 安全區，確保「番單」及「清零」按鈕絕不會被任何右下角浮動水印遮擋 */}
      <footer className="total-dock fixed bottom-0 left-0 right-0 z-20 pl-3 pr-28 sm:px-4 py-2.5 pb-[calc(10px+env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2 sm:gap-4 max-w-3xl mx-auto">
          <button
            onClick={() => scoreSheetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="text-left cursor-pointer min-w-0 flex-1 sm:flex-initial"
            aria-label="跳至判番明細"
          >
            <div className="text-[10px] font-semibold tracking-wide text-[var(--dock-muted)] truncate">
              {isWaiting16State && waitOptions.length > 0
                ? `叫 ${waitOptions.length} 扉 · 最高 ${Math.max(...waitOptions.map((o) => o.currentTotal))} 番`
                : `總番 (${totalTiles}/${expectedTiles}張) · 撳此睇明細`}
            </div>
            <div className="flex items-baseline gap-2">
              <div className="score-number text-2xl sm:text-3xl">
                {grandTotal}
                <span className="text-xs sm:text-sm ml-0.5 tracking-normal">番</span>
              </div>
              <span
                className={`text-xs sm:text-base font-bold tabular-nums ${
                  cashTotal > 0
                    ? 'text-[var(--cash-positive)]'
                    : cashTotal < 0
                      ? 'text-[var(--cash-negative)]'
                      : 'text-[var(--dock-muted)]'
                }`}
              >
                {cashTotal > 0 ? '+' : ''}
                {cashTotal}底
              </span>
            </div>
          </button>

          <div className="ml-auto flex items-center gap-1.5 shrink-0">
            <button
              onClick={clearAll}
              className="control-button min-h-11 px-3.5 py-2 rounded-[10px] border border-[var(--dock-border)] bg-transparent text-xs sm:text-sm font-bold cursor-pointer hover:bg-[var(--accent-ink)] hover:text-[var(--text)]"
            >
              清零
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
