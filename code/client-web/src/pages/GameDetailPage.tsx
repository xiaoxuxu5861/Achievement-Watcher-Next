import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Camera,
  ChevronDown,
  ChevronRight,
  Clock,
  EyeOff,
  Film,
  Lock,
  Play,
  Search,
  ThumbsUp,
  Trophy,
  Unlock,
  X,
} from 'lucide-react';
import { GameCoverImg, PlatformBadge, TrophyBadge } from '../components/Badges';
import { useToast } from '../context/ToastContext';
import { fetchGameDetail } from '../services/api';
import type { AchievementItem, GameDetail, MediaCapture } from '../types';

type DetailTab = 'achievements' | 'gallery' | 'guides';

const TIER_FRAME: Record<AchievementItem['tier'], string> = {
  platinum: 'border-[#7fd3f7] shadow-[0_0_12px_rgba(127,211,247,0.38)] text-[#7fd3f7]',
  gold: 'border-[#ffd700] shadow-[0_0_12px_rgba(255,215,0,0.32)] text-[#ffd700]',
  silver: 'border-[#d3d8de]/80 text-[#d3d8de]',
  bronze: 'border-[#c7713f]/80 text-[#c7713f]',
};

export function GameDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { notify } = useToast();
  const [game, setGame] = useState<GameDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeTab, setActiveTab] = useState<DetailTab>('achievements');
  const [achSearch, setAchSearch] = useState('');
  const [sortRare, setSortRare] = useState(false);
  const [unlockedOpen, setUnlockedOpen] = useState(true);
  const [lockedOpen, setLockedOpen] = useState(true);
  const [lightboxMedia, setLightboxMedia] = useState<MediaCapture | null>(null);

  const loadDetail = () => {
    if (!id) return;
    setLoading(true);
    setLoadError('');
    fetchGameDetail(id)
      .then(setGame)
      .catch((err) => {
        const msg = err instanceof Error ? err.message : '加载游戏详情失败';
        setLoadError(msg);
        notify(msg, 'error');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const { unlockedList, lockedList } = useMemo(() => {
    if (!game) return { unlockedList: [], lockedList: [] };
    const q = achSearch.trim().toLowerCase();
    const matched = game.achievements.filter((a) =>
      q ? a.title.toLowerCase().includes(q) || a.description.toLowerCase().includes(q) : true,
    );
    const sortFn = (a: AchievementItem, b: AchievementItem) =>
      sortRare ? a.rarity - b.rarity : (b.unlockedAt || '').localeCompare(a.unlockedAt || '');

    return {
      unlockedList: matched.filter((a) => a.unlocked).sort(sortFn),
      lockedList: matched.filter((a) => !a.unlocked).sort((a, b) => a.rarity - b.rarity),
    };
  }, [game, achSearch, sortRare]);

  if (loading) {
    return <div className="aw-library-panel p-12 text-center text-sm text-aw-muted">正在加载游戏成就详情...</div>;
  }

  if (loadError) {
    return (
      <div className="aw-library-panel p-12 text-center space-y-3">
        <p className="text-sm text-aw-danger">{loadError}</p>
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={loadDetail}
            className="aw-control px-4 py-2 text-xs text-aw-accent"
          >
            重试加载
          </button>
          <Link to="/" className="aw-control inline-flex items-center gap-1.5 px-4 py-2 text-xs">
            <ArrowLeft className="h-3.5 w-3.5" /> 返回游戏库
          </Link>
        </div>
      </div>
    );
  }

  if (!game) {
    return (
      <div className="aw-library-panel p-12 text-center space-y-3">
        <p className="text-sm text-aw-muted">未找到该游戏的成就记录</p>
        <Link to="/" className="aw-control inline-flex items-center gap-1.5 px-4 py-2 text-xs">
          <ArrowLeft className="h-3.5 w-3.5" /> 返回游戏库
        </Link>
      </div>
    );
  }

  const renderAchievementRow = (ach: AchievementItem) => (
    <div
      key={ach.id}
      className={`flex flex-col gap-3 rounded-lg border px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between ${
        ach.unlocked
          ? 'border-aw-border/30 bg-[color-mix(in_srgb,var(--surface)_68%,var(--surface-sunken))] hover:bg-[color-mix(in_srgb,var(--surface)_82%,var(--surface-sunken))]'
          : 'border-aw-border/20 bg-aw-sunken/55 opacity-75 hover:opacity-100'
      }`}
    >
      <div className="flex items-center gap-4 min-w-0">
        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-[6px] border-2 bg-aw-sunken ${
            ach.unlocked ? TIER_FRAME[ach.tier] : 'border-aw-border/45 text-aw-muted'
          }`}
        >
          {ach.unlocked ? <Trophy className="h-5 w-5 fill-current" /> : <Lock className="h-4 w-4 opacity-70" />}
        </div>

        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[14px] font-bold text-aw-text">{ach.title}</h3>
            <TrophyBadge tier={ach.tier} rarity={ach.rarity} />
            {ach.hidden && (
              <span className="inline-flex items-center gap-1 rounded border border-aw-border/50 bg-aw-sunken/70 px-1.5 py-0.5 text-[10px] text-aw-muted">
                <EyeOff className="h-3 w-3" /> 隐藏
              </span>
            )}
            {ach.hasCapture && (
              <button
                type="button"
                onClick={() => setActiveTab('gallery')}
                className="inline-flex items-center gap-1 rounded border border-aw-accent/40 bg-aw-accent/15 px-1.5 py-0.5 text-[10px] font-medium text-aw-accent hover:bg-aw-accent/25"
              >
                <Camera className="h-3 w-3" /> 抓拍纪念
              </button>
            )}
          </div>
          <p className="text-[12px] text-aw-muted">{ach.description}</p>

          {ach.progressTarget && (
            <div className="flex items-center gap-2 pt-1 max-w-xs">
              <div className="aw-progress-track h-1.5 flex-1">
                <div
                  className="aw-progress-fill h-full"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(((ach.progressCurrent ?? 0) / ach.progressTarget) * 100),
                    )}%`,
                  }}
                />
              </div>
              <span className="text-[11px] text-aw-muted tabular-nums">
                {ach.progressCurrent ?? 0}/{ach.progressTarget}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 text-right text-xs tabular-nums sm:pl-4">
        {ach.unlocked ? (
          <div className="space-y-0.5">
            <div className="text-[11px] font-medium text-aw-success">已解锁</div>
            <div className="text-[11px] text-aw-muted">{ach.unlockedAt}</div>
          </div>
        ) : (
          <span className="text-[11px] text-aw-muted">全球 {ach.rarity.toFixed(1)}% 玩家达成</span>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative mx-auto max-w-5xl space-y-5 pt-2">
      {/* 原版全窗口固定模糊游戏背景（对齐 app.css line 768 body[style*='--game-backdrop-image']::before） */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <GameCoverImg
          src={game.bannerUrl}
          fallbackSrc={game.fallbackCoverUrl}
          alt=""
          className="h-full w-full scale-105 object-cover blur-[8px] opacity-35"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(20, 34, 54, 0.62) 0%, rgba(20, 34, 54, 0.88) 100%)',
          }}
        />
      </div>

      {/* 顶部标题与药丸栏（严格对齐 trophy-game-panel.png） */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <GameCoverImg
              src={game.coverUrl}
              fallbackSrc={game.fallbackCoverUrl}
              alt={game.title}
              className="h-11 w-11 rounded-[6px] border border-aw-border/60 object-cover shadow-awCard"
            />
            <h1 className="text-3xl font-bold tracking-tight text-white">{game.title}</h1>
            <span className="h-2 w-2 rounded-full bg-aw-warning" />
            <PlatformBadge platform={game.platform} iconOnly />
          </div>

          <Link
            to="/"
            className="aw-toolbar-btn inline-flex h-[34px] items-center gap-1.5 px-3.5 text-xs font-medium text-aw-text"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> 返回游戏库
          </Link>
        </div>

        {/* 药丸元数据栏 */}
        <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
          <span className="inline-flex h-[34px] items-center gap-2 rounded-md border border-aw-border/35 bg-aw-sunken/75 px-3.5 font-semibold text-aw-text">
            <Trophy className="h-3.5 w-3.5 text-aw-text" />
            {game.unlockedCount} / {game.totalCount} ({game.completionRate}%)
          </span>

          <span className="inline-flex h-[34px] items-center gap-3.5 rounded-md border border-aw-border/35 bg-aw-sunken/70 px-3.5 font-semibold">
            <span className="inline-flex items-center gap-1 text-[var(--trophy-platinum)]">
              <Trophy className="h-3 w-3 fill-current" /> {game.trophies.platinum}
            </span>
            <span className="inline-flex items-center gap-1 text-[var(--trophy-gold)]">
              <Trophy className="h-3 w-3 fill-current" /> {game.trophies.gold}
            </span>
            <span className="inline-flex items-center gap-1 text-[var(--trophy-silver)]">
              <Trophy className="h-3 w-3 fill-current" /> {game.trophies.silver}
            </span>
            <span className="inline-flex items-center gap-1 text-[var(--trophy-bronze)]">
              <Trophy className="h-3 w-3 fill-current" /> {game.trophies.bronze}
            </span>
          </span>

          <span className="inline-flex h-[34px] items-center gap-1.5 rounded-md border border-aw-border/35 bg-aw-sunken/65 px-3 text-aw-text">
            <Clock className="h-3.5 w-3.5 text-aw-muted" />
            {game.playtimeHours}h
          </span>

          <span className="inline-flex h-[34px] items-center gap-1.5 rounded-md border border-aw-border/35 bg-aw-sunken/65 px-3 text-aw-muted">
            <Calendar className="h-3.5 w-3.5" />
            {game.lastPlayedAt}
          </span>
        </div>

        {/* 柔和的页面子标签 */}
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: 'achievements', label: `成就列表 (${game.achievements.length})`, icon: Trophy },
              { key: 'gallery', label: `高光抓拍与录屏 (${game.captures.length})`, icon: Camera },
              { key: 'guides', label: `社区攻略 (${game.guides.length})`, icon: BookOpen },
            ] as const
          ).map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`inline-flex h-[34px] items-center gap-1.5 rounded-md border px-3.5 text-xs font-medium transition-all ${
                activeTab === key
                  ? 'aw-sort-active border-aw-accent/45 text-aw-text font-semibold'
                  : 'aw-toolbar-btn'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Tab 1: 搜索栏 + Unlocked / Locked 双分组 */}
      {activeTab === 'achievements' && (
        <section className="space-y-5">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-aw-muted" />
              <input
                type="search"
                value={achSearch}
                onChange={(e) => setAchSearch(e.target.value)}
                placeholder="Search achievements..."
                className="aw-input h-10 w-full pl-10 pr-3 text-sm placeholder:text-aw-muted/80"
              />
            </div>
            <button
              type="button"
              onClick={() => setSortRare((v) => !v)}
              className={`aw-toolbar-btn h-10 px-3.5 text-xs font-medium ${
                sortRare ? 'aw-sort-active border-aw-accent/45 text-aw-text' : ''
              }`}
            >
              {sortRare ? '已按最稀有排序' : '按稀有度排序'}
            </button>
          </div>

          {/* Unlocked */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setUnlockedOpen((v) => !v)}
              className="flex w-full items-center justify-between py-1 text-left"
            >
              <span className="inline-flex items-center gap-2 text-[17px] font-bold text-aw-text">
                <Unlock className="h-4 w-4 text-aw-success" />
                Unlocked
                <span className="text-[15px] font-normal text-aw-muted tabular-nums">
                  ({unlockedList.length})
                </span>
              </span>
              {unlockedOpen ? <ChevronDown className="h-4 w-4 text-aw-muted" /> : <ChevronRight className="h-4 w-4 text-aw-muted" />}
            </button>
            {unlockedOpen && (
              <div className="space-y-2.5">
                {unlockedList.length === 0 ? (
                  <div className="aw-panel p-6 text-center text-xs text-aw-muted">暂无匹配的已解锁成就</div>
                ) : (
                  unlockedList.map(renderAchievementRow)
                )}
              </div>
            )}
          </div>

          {/* Locked */}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => setLockedOpen((v) => !v)}
              className="flex w-full items-center justify-between py-1 text-left"
            >
              <span className="inline-flex items-center gap-2 text-[17px] font-bold text-aw-text">
                <Lock className="h-4 w-4 text-aw-muted" />
                Locked
                <span className="text-[15px] font-normal text-aw-muted tabular-nums">
                  ({lockedList.length})
                </span>
              </span>
              {lockedOpen ? <ChevronDown className="h-4 w-4 text-aw-muted" /> : <ChevronRight className="h-4 w-4 text-aw-muted" />}
            </button>
            {lockedOpen && (
              <div className="space-y-2.5">
                {lockedList.length === 0 ? (
                  <div className="aw-panel p-6 text-center text-xs text-aw-muted">所有成就已全部解锁！</div>
                ) : (
                  lockedList.map(renderAchievementRow)
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Tab 2: 高光抓拍画廊 */}
      {activeTab === 'gallery' && (
        <section>
          {game.captures.length === 0 ? (
            <div className="aw-panel p-12 text-center text-xs text-aw-muted">
              暂无同步到缤纷云 S4 的高光截图或 MP4 短视频。在 PC 端 AW Next 开启自动截屏/录屏后将自动展示。
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {game.captures.map((cap) =>
                cap.clientOnly ? (
                  <div
                    key={cap.id}
                    className="aw-game-box overflow-hidden border-aw-border/50"
                  >
                    <div className="relative flex aspect-video flex-col items-center justify-center gap-2.5 bg-aw-sunken/90 px-6 text-center">
                      <span className="flex h-11 w-11 items-center justify-center rounded-full border border-aw-border/60 bg-aw-panel text-aw-muted">
                        <Lock className="h-5 w-5" />
                      </span>
                      <div className="space-y-1">
                        <div className="text-sm font-bold text-aw-text">
                          个人私有高光 · 仅客户端查看
                        </div>
                        <p className="max-w-xs text-[11px] leading-relaxed text-aw-muted">
                          该{cap.type === 'clip' ? '录屏' : '截图'}存储在您的个人私有桶中。您当前未同意将个人桶配置保存至服务器，请在 PC 客户端浏览，或前往设置开启云端加密托管。
                        </p>
                      </div>
                      <Link
                        to="/settings"
                        className="aw-control mt-1 inline-flex h-8 items-center gap-1.5 px-3 text-[11px] font-medium text-aw-accent"
                      >
                        前往设置开启网页查看
                      </Link>
                      <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded border border-aw-border/50 bg-aw-panel/90 px-2 py-0.5 text-[11px] font-medium text-aw-muted">
                        <Lock className="h-3 w-3" /> 个人桶（未托管）
                      </span>
                    </div>
                    <div className="p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-aw-text">{cap.achievementTitle}</span>
                        <span className="text-aw-muted tabular-nums">{cap.capturedAt}</span>
                      </div>
                      <p className="text-xs text-aw-muted">{cap.note}</p>
                      <div className="flex items-center justify-between pt-1 text-[11px] text-aw-muted">
                        <span>{cap.resolution}</span>
                        <span>{cap.sizeLabel}</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    key={cap.id}
                    onClick={() => setLightboxMedia(cap)}
                    className="aw-game-box cursor-pointer"
                  >
                    <div className="relative aspect-video overflow-hidden bg-aw-sunken">
                      <img src={cap.previewUrl} alt={cap.achievementTitle} className="h-full w-full object-cover" />
                      {cap.type === 'clip' && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/40 bg-aw-sunken/80 text-white">
                            <Play className="ml-0.5 h-5 w-5 fill-current" />
                          </span>
                        </div>
                      )}
                      <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded bg-aw-sunken/85 border border-aw-border/50 px-2 py-0.5 text-[11px] font-medium text-aw-text">
                        {cap.type === 'clip' ? (
                          <>
                            <Film className="h-3 w-3 text-aw-accent" /> MP4 · {cap.durationSec}s
                          </>
                        ) : (
                          <>
                            <Camera className="h-3 w-3 text-aw-success" /> {cap.hdr ? '4K HDR 原图' : '解锁截图'}
                          </>
                        )}
                      </span>
                      {cap.storageScope && (
                        <span className="absolute right-3 top-3 rounded border border-aw-border/50 bg-aw-sunken/85 px-2 py-0.5 text-[10px] font-medium text-aw-muted">
                          {cap.storageScope === 'USER_BYOS' ? '个人私有桶' : '网站共享桶'}
                        </span>
                      )}
                    </div>
                    <div className="p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-aw-text">{cap.achievementTitle}</span>
                        <span className="text-aw-muted tabular-nums">{cap.capturedAt}</span>
                      </div>
                      <p className="text-xs text-aw-muted">{cap.note}</p>
                      <div className="flex items-center justify-between pt-1 text-[11px] text-aw-muted">
                        <span>{cap.resolution}</span>
                        <span className="text-aw-accent">{cap.sizeLabel}</span>
                      </div>
                    </div>
                  </div>
                ),
              )}
            </div>
          )}
        </section>
      )}

      {/* Tab 3: 社区攻略 */}
      {activeTab === 'guides' && (
        <section className="space-y-4">
          {game.guides.length === 0 ? (
            <div className="aw-panel p-12 text-center text-xs text-aw-muted">
              暂无攻略投稿，欢迎前往「社区动态」发布你的通关步骤。
            </div>
          ) : (
            game.guides.map((guide) => (
              <article key={guide.id} className="aw-panel p-5 space-y-3.5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="rounded border border-aw-accent/40 bg-aw-accent/15 px-2 py-0.5 font-medium text-aw-accent">
                        {guide.difficulty}
                      </span>
                      <span className="text-aw-muted">
                        作者：{guide.author} · 更新于 {guide.updatedAt}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-aw-text">{guide.title}</h3>
                  </div>
                  <span className="aw-control inline-flex items-center gap-1.5 px-3 py-1 text-xs tabular-nums">
                    <ThumbsUp className="h-3.5 w-3.5 text-aw-accent" />
                    {guide.likes}
                  </span>
                </div>
                <p className="text-xs text-aw-muted leading-relaxed sm:text-sm">{guide.summary}</p>
                <ol className="space-y-2 rounded-lg border border-aw-border/35 bg-aw-sunken/70 p-4 text-xs sm:text-sm text-aw-text">
                  {guide.steps.map((step, idx) => (
                    <li key={step} className="flex gap-2.5">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-aw-surface text-[11px] font-bold text-aw-accent tabular-nums">
                        {idx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </article>
            ))
          )}
        </section>
      )}

      {/* Lightbox */}
      {lightboxMedia && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setLightboxMedia(null)}
        >
          <div
            className="aw-panel relative max-w-4xl w-full overflow-hidden shadow-awDialog"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxMedia(null)}
              className="absolute right-3 top-3 z-10 rounded-md bg-aw-sunken/85 p-1.5 text-aw-muted hover:text-white border border-aw-border/50"
            >
              <X className="h-4 w-4" />
            </button>
            {lightboxMedia.type === 'clip' && lightboxMedia.mediaUrl ? (
              <video
                src={lightboxMedia.mediaUrl}
                poster={lightboxMedia.previewUrl}
                controls
                playsInline
                preload="metadata"
                className="w-full max-h-[65vh] bg-black"
              />
            ) : (
              <div className="relative bg-black">
                <img
                  src={lightboxMedia.mediaUrl || lightboxMedia.previewUrl}
                  alt={lightboxMedia.achievementTitle}
                  className="w-full max-h-[65vh] object-cover"
                />
                {lightboxMedia.type === 'clip' && (
                  <div className="absolute bottom-3 left-3 right-3 rounded-md border border-aw-border/50 bg-aw-sunken/85 px-3 py-2 text-xs text-aw-muted backdrop-blur-sm">
                    当前为 Mock 演示封面；对接后端缤纷云 S4 预签名 MP4 直链（<code className="text-aw-text">mediaUrl</code>）后将自动使用原生 HTML5 视频播放器在线播放。
                  </div>
                )}
              </div>
            )}
            <div className="p-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <strong className="text-aw-text">{lightboxMedia.achievementTitle}</strong>
                <span className="text-xs text-aw-accent">
                  {lightboxMedia.resolution} · {lightboxMedia.sizeLabel}
                </span>
              </div>
              <p className="text-xs text-aw-muted">{lightboxMedia.note}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
