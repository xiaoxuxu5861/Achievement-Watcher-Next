import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Clock,
  Cookie,
  Gamepad2,
  HardDrive,
  Layers,
  LayoutGrid,
  Percent,
  PieChart,
  Plus,
  Search,
  Trophy,
} from 'lucide-react';
import { GameCoverImg, PlatformBadge } from '../components/Badges';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { fetchGames } from '../services/api';
import type { GameItem, GameStatus, Platform } from '../types';

type ViewMode = 'landscape' | 'compact' | 'list';
type SortField = 'alpha' | 'percent' | 'hours' | 'recent';

const PLATFORMS: Array<'ALL' | Platform> = [
  'ALL',
  'Steam',
  'PlayStation',
  'Xbox',
  'GOG',
  'Epic',
  'Ubisoft',
  'EA',
  'Emulator',
];

export function CareerHomePage() {
  const { user, loading: authLoading } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [games, setGames] = useState<GameItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [compactProfile, setCompactProfile] = useState(false);

  // 原版悬停氛围背景（#library-ambient）
  const [hoveredCover, setHoveredCover] = useState<string | null>(null);

  // 工具栏状态
  const [viewMode, setViewMode] = useState<ViewMode>('landscape');
  const [platform, setPlatform] = useState<'ALL' | Platform>('ALL');
  const [platformMenuOpen, setPlatformMenuOpen] = useState(false);
  const [status, setStatus] = useState<'ALL' | GameStatus>('ALL');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('alpha');
  const [sortAsc, setSortAsc] = useState(true);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const loadGames = () => {
    setLoading(true);
    setLoadError('');
    fetchGames()
      .then(setGames)
      .catch((err) => {
        const msg = err instanceof Error ? err.message : '加载游戏库失败';
        setLoadError(msg);
        notify(msg, 'error');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadGames();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  const handleSortClick = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((v) => !v);
    } else {
      setSortField(field);
      setSortAsc(field === 'alpha');
    }
  };

  const filteredGames = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = games
      .filter((g) => (platform === 'ALL' ? true : g.platform === platform))
      .filter((g) => (status === 'ALL' ? true : g.status === status))
      .filter((g) =>
        q
          ? g.title.toLowerCase().includes(q) ||
            g.englishTitle.toLowerCase().includes(q) ||
            g.genre.toLowerCase().includes(q)
          : true,
      );

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'alpha') cmp = a.title.localeCompare(b.title, 'en');
      else if (sortField === 'percent') cmp = a.completionRate - b.completionRate;
      else if (sortField === 'hours') cmp = a.playtimeHours - b.playtimeHours;
      else cmp = a.lastPlayedAt.localeCompare(b.lastPlayedAt);
      return sortAsc ? cmp : -cmp;
    });
  }, [games, platform, status, query, sortField, sortAsc]);

  const totalUnlocked = useMemo(
    () => games.reduce((sum, g) => sum + g.unlockedCount, 0),
    [games],
  );

  const toggleCompletedOnly = () => {
    setStatus((prev) => (prev === 'completed' ? 'ALL' : 'completed'));
  };

  return (
    <div className="relative space-y-3">
      {/* 原版 #library-ambient：悬停卡片时柔和映出游戏封面的氛围背景光 */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 transition-opacity duration-500"
        style={{ opacity: hoveredCover ? 0.22 : 0 }}
      >
        {hoveredCover && (
          <img
            src={hoveredCover}
            alt=""
            className="h-full w-full scale-110 object-cover blur-[70px] saturate-125"
          />
        )}
      </div>

      {/* 1. 严格复刻原版 #home-header：单行三栏（左工具栏 | 中玩家档案 | 右排序组），底部齐平 */}
      <section className="aw-home-header pt-2 pb-1">
        {/* 左侧 #search-bar（对齐 home.png 左下角：[Landscape ▾] [+] [🔍]） */}
        <div style={{ gridArea: 'search' }} className="flex items-center gap-2 pb-1">
          <div className="relative inline-flex items-center">
            <LayoutGrid className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-aw-muted" />
            <select
              value={viewMode}
              onChange={(e) => setViewMode(e.target.value as ViewMode)}
              aria-label="视图布局"
              className="aw-toolbar-btn h-[34px] w-[148px] pl-8 pr-7 text-[12px] text-aw-text appearance-none cursor-pointer"
            >
              <option value="landscape" className="bg-[#192a40] text-[#e7edf6]">Landscape</option>
              <option value="compact" className="bg-[#192a40] text-[#e7edf6]">Compact</option>
              <option value="list" className="bg-[#192a40] text-[#e7edf6]">List</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-aw-muted" />
          </div>

          <button
            type="button"
            onClick={() => navigate('/community')}
            title="发帖晒出最新成就"
            className="aw-toolbar-btn grid h-[34px] w-[34px] place-items-center"
          >
            <Plus className="h-4 w-4" />
          </button>

          {searchOpen || query ? (
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-aw-muted" />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onBlur={() => {
                  if (!query) setSearchOpen(false);
                }}
                placeholder="搜索游戏..."
                className="aw-input h-[34px] w-44 pl-8 pr-2.5 text-[12px] placeholder:text-aw-muted/80"
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              title="搜索游戏库"
              className="aw-toolbar-btn grid h-[34px] w-[34px] place-items-center"
            >
              <Search className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* 中间 #user-info（严格复刻 trophy-profile.png） */}
        <div
          style={{ gridArea: 'profile' }}
          className={`flex items-center justify-center gap-4 ${compactProfile ? 'py-1' : 'py-2'}`}
        >
          {/* 96x96 圆形头像 + 原版双环投影 */}
          <button
            type="button"
            onClick={() => navigate('/settings')}
            title="管理账号与 PC 同步"
            className={`relative shrink-0 overflow-hidden rounded-full border-2 border-[var(--avatar-ring)] bg-aw-surface shadow-[0_10px_26px_rgba(0,0,0,0.38)] transition-transform hover:-translate-y-0.5 ${
              compactProfile ? 'h-14 w-14' : 'h-24 w-24'
            }`}
          >
            <img
              src="/icons/avatar.png"
              alt={user?.nickname || 'Player'}
              className="h-full w-full object-cover opacity-90"
            />
          </button>

          {/* 右侧玩家名 + 两行药丸 + 奖杯条 + 320px 蓝色进度条 */}
          <div className="min-w-0">
            <h1
              className={`font-bold leading-tight tracking-tight text-aw-text truncate ${
                compactProfile ? 'text-xl' : 'text-[32px]'
              }`}
            >
              {authLoading ? 'Loading...' : user ? user.nickname : 'Player'}
            </h1>

            {/* 第一行统计药丸 */}
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px]">
              <span className="aw-stat-chip inline-flex items-center gap-1.5 px-2.5 py-1 text-aw-text tabular-nums">
                <Trophy className="h-3.5 w-3.5 text-aw-accent" />
                <span>{totalUnlocked} Achievements</span>
              </span>
              <span className="aw-stat-chip inline-flex items-center gap-1.5 px-2.5 py-1 text-aw-text tabular-nums">
                <Gamepad2 className="h-3.5 w-3.5 text-aw-accent" />
                <span>{games.length} Games</span>
              </span>
            </div>

            {/* 第二行平均完成率药丸 + 饼图按钮 + 折叠按钮 */}
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px]">
              <span className="aw-stat-chip inline-flex items-center gap-1.5 px-2.5 py-1 text-aw-text tabular-nums">
                <Cookie className="h-3.5 w-3.5 text-aw-accent" />
                <span>{user ? Math.round(user.avgCompletionRate) : 0}% Avg. Game Completion Rate</span>
              </span>

              <button
                type="button"
                onClick={() => navigate('/stats')}
                title="查看生涯统计图表与白金殿堂"
                className="aw-stat-chip grid h-7 w-7 place-items-center text-aw-accent hover:bg-aw-surface/80 transition-colors"
              >
                <PieChart className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setCompactProfile((v) => !v)}
                title={compactProfile ? '展开奖杯概览' : '收起档案栏'}
                className="aw-stat-chip grid h-7 w-7 place-items-center text-aw-muted hover:text-aw-text hover:bg-aw-surface/80 transition-colors"
              >
                {compactProfile ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
              </button>
            </div>

            {/* 奖杯计数条 + 8px 完成率条 */}
            {!compactProfile && user && (
              <>
                <div className="mt-2.5 flex items-center gap-4 pl-1 text-[13px] font-bold tabular-nums">
                  <span className="inline-flex items-center gap-1.5 text-[var(--trophy-platinum)]" title="白金">
                    <Trophy className="h-3.5 w-3.5 fill-current" />
                    <span className="text-aw-text">{user.trophies.platinum}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--trophy-gold)]" title="金杯">
                    <Trophy className="h-3.5 w-3.5 fill-current" />
                    <span className="text-aw-text">{user.trophies.gold}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--trophy-silver)]" title="银杯">
                    <Trophy className="h-3.5 w-3.5 fill-current" />
                    <span className="text-aw-text">{user.trophies.silver}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--trophy-bronze)]" title="铜杯">
                    <Trophy className="h-3.5 w-3.5 fill-current" />
                    <span className="text-aw-text">{user.trophies.bronze}</span>
                  </span>
                </div>

                <div className="aw-progress-track mt-2.5 h-[8px] w-[320px] max-w-full">
                  <div
                    className="aw-progress-fill h-full"
                    style={{ width: `${user.avgCompletionRate}%` }}
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {/* 右侧 #sort-box（对齐 home.png 右下角：[Layers] [HDD] [A↑ | % | 🕒 | 🎮]） */}
        <div style={{ gridArea: 'sort' }} className="relative flex items-center justify-end gap-2 pb-1">
          {/* 平台筛选弹出按钮（复刻 .collection-filter） */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setPlatformMenuOpen((v) => !v)}
              title={platform === 'ALL' ? '按平台来源筛选' : `当前平台：${platform}`}
              className={`aw-toolbar-btn grid h-[34px] w-[34px] place-items-center ${
                platform !== 'ALL' ? 'aw-sort-active border-aw-accent/40' : ''
              }`}
            >
              <Layers className="h-4 w-4" />
            </button>

            {platformMenuOpen && (
              <div
                className="absolute right-0 top-[40px] z-30 w-44 rounded-lg border border-aw-border/55 bg-aw-panel/95 p-1.5 shadow-awDialog backdrop-blur-md"
                onMouseLeave={() => setPlatformMenuOpen(false)}
              >
                <div className="px-2 py-1 text-[11px] font-semibold text-aw-muted">平台来源筛选</div>
                {PLATFORMS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setPlatform(p);
                      setPlatformMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                      platform === p
                        ? 'aw-sort-active text-aw-text font-semibold'
                        : 'text-aw-muted hover:bg-aw-surface/65 hover:text-aw-text'
                    }`}
                  >
                    <span>{p === 'ALL' ? '全部平台' : p === 'Emulator' ? '模拟器 / 本地' : p}</span>
                    {p !== 'ALL' && <PlatformBadge platform={p} iconOnly />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 100% 白金快捷过滤（复刻 .installed-filter） */}
          <button
            type="button"
            onClick={toggleCompletedOnly}
            title={status === 'completed' ? '取消仅看 100% 白金' : '仅看 100% 全成就游戏'}
            className={`aw-toolbar-btn grid h-[34px] w-[34px] place-items-center ${
              status === 'completed' ? 'aw-sort-active border-aw-accent/40' : ''
            }`}
          >
            <HardDrive className="h-4 w-4" />
          </button>

          {/* 原版 .sort-group 分段排序条 */}
          <div className="aw-toolbar-btn inline-flex h-[34px] items-center gap-[3px] p-[3px]">
            {(
              [
                {
                  id: 'alpha',
                  label: '按名称排序',
                  render: () => <span className="font-serif text-[14px] font-bold leading-none">A</span>,
                },
                { id: 'percent', label: '按完成度排序', render: () => <Percent className="h-3.5 w-3.5" /> },
                { id: 'hours', label: '按游玩时长排序', render: () => <Clock className="h-3.5 w-3.5" /> },
                { id: 'recent', label: '按最近游玩排序', render: () => <Gamepad2 className="h-3.5 w-3.5" /> },
              ] as const
            ).map((item) => {
              const active = sortField === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  onClick={() => handleSortClick(item.id)}
                  className={`inline-flex h-[26px] items-center justify-center gap-1 rounded-[6px] px-3 text-xs transition-all ${
                    active ? 'aw-sort-active font-semibold' : 'text-aw-muted hover:text-aw-text'
                  }`}
                >
                  {item.render()}
                  {active &&
                    (sortAsc ? (
                      <ArrowUp className="h-3 w-3 opacity-85" />
                    ) : (
                      <ArrowDown className="h-3 w-3 opacity-85" />
                    ))}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. 原版 #game-list 半透明内嵌游戏库面板 */}
      <section className="aw-library-panel px-5 py-6 sm:px-7">
        {/* 当前激活筛选条（仅在筛选生效时显示，保持默认界面极致干净） */}
        {(platform !== 'ALL' || status !== 'ALL' || query) && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-aw-muted">
            <div className="flex flex-wrap items-center gap-2">
              <span>当前筛选：</span>
              {platform !== 'ALL' && <span className="aw-stat-chip px-2.5 py-0.5 text-aw-text">{platform}</span>}
              {status !== 'ALL' && <span className="aw-stat-chip px-2.5 py-0.5 text-aw-text">仅看 100% 白金</span>}
              {query && <span className="aw-stat-chip px-2.5 py-0.5 text-aw-text">“{query}”</span>}
            </div>
            <button
              type="button"
              onClick={() => {
                setPlatform('ALL');
                setStatus('ALL');
                setQuery('');
                setSearchOpen(false);
              }}
              className="text-aw-accent hover:underline"
            >
              重置全部筛选
            </button>
          </div>
        )}

        {loading ? (
          <div className="py-20 text-center text-sm text-aw-muted">正在加载游戏库...</div>
        ) : loadError ? (
          <div className="py-20 text-center space-y-3">
            <p className="text-sm text-aw-danger">{loadError}</p>
            <button
              type="button"
              onClick={loadGames}
              className="aw-control px-3.5 py-1.5 text-xs text-aw-accent"
            >
              重新加载游戏库
            </button>
          </div>
        ) : filteredGames.length === 0 ? (
          <div className="py-20 text-center space-y-3">
            <p className="text-sm text-aw-muted">没有找到匹配的游戏</p>
            <button
              type="button"
              onClick={() => {
                setPlatform('ALL');
                setStatus('ALL');
                setQuery('');
              }}
              className="aw-control px-3.5 py-1.5 text-xs text-aw-accent"
            >
              显示全部游戏
            </button>
          </div>
        ) : viewMode === 'list' ? (
          <div className="space-y-2.5">
            {filteredGames.map((game) => (
              <Link
                key={game.id}
                to={`/games/${game.id}`}
                onMouseEnter={() => setHoveredCover(game.coverUrl)}
                onMouseLeave={() => setHoveredCover(null)}
                className="aw-game-box flex flex-col gap-3 p-2.5 sm:flex-row sm:items-center"
              >
                <GameCoverImg
                  src={game.coverUrl}
                  fallbackSrc={game.fallbackCoverUrl}
                  alt={game.title}
                  className="h-14 w-32 shrink-0 rounded-[6px] object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-aw-text">{game.title}</span>
                    <PlatformBadge platform={game.platform} iconOnly />
                  </div>
                  <div className="mt-0.5 text-xs text-aw-muted tabular-nums">
                    {game.genre} · {game.playtimeHours}h · {game.unlockedCount}/{game.totalCount} 成就
                  </div>
                </div>
                <div className="flex items-center gap-3 sm:w-52 pr-1">
                  <div className="aw-progress-track h-[6px] flex-1">
                    <div className="aw-progress-fill h-full" style={{ width: `${game.completionRate}%` }} />
                  </div>
                  <span className="w-9 text-right text-xs font-semibold text-aw-muted tabular-nums">
                    {game.completionRate}%
                  </span>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          /* 原版经典 4 列横版 Steam 游戏卡（与 home.png 逐项对齐） */
          <div
            className={`grid ${
              viewMode === 'compact'
                ? 'grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5'
                : 'grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4'
            }`}
          >
            {filteredGames.map((game) => (
              <Link
                key={game.id}
                to={`/games/${game.id}`}
                onMouseEnter={() => setHoveredCover(game.coverUrl)}
                onMouseLeave={() => setHoveredCover(null)}
                className="aw-game-box group flex flex-col"
              >
                <div className="aspect-[460/215] w-full overflow-hidden bg-aw-sunken">
                  <GameCoverImg
                    src={game.coverUrl}
                    fallbackSrc={game.fallbackCoverUrl}
                    alt={game.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>

                {/* 原版极简双行底栏：标题 + 状态点 + 官方平台图标 / 6px 蓝进度条 + 百分比 */}
                <div className="px-3.5 pt-2.5 pb-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="truncate text-[13px] font-medium text-aw-text group-hover:text-white">
                      {game.title}
                    </h2>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        title={
                          game.completionRate === 100
                            ? '全成就达成'
                            : game.completionRate > 0
                              ? '同步追踪正常'
                              : '尚未解锁'
                        }
                        className={`h-[7px] w-[7px] rounded-full ${
                          game.completionRate >= 60
                            ? 'bg-aw-success'
                            : game.completionRate > 0
                              ? 'bg-aw-warning'
                              : 'bg-aw-border'
                        }`}
                      />
                      <PlatformBadge platform={game.platform} iconOnly />
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="aw-progress-track h-[6px] flex-1">
                      <div
                        className="aw-progress-fill h-full"
                        style={{ width: `${game.completionRate}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-aw-muted tabular-nums">
                      {game.completionRate}%
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
