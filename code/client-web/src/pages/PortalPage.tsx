import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Compass,
  Database,
  LogIn,
  MonitorSmartphone,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserPlus,
} from 'lucide-react';
import { GameCoverImg, PlatformBadge, TrophyBadge } from '../components/Badges';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { INITIAL_GAMES } from '../data/mockData';
import { fetchCommunityPosts, USE_MOCK } from '../services/api';
import type { CommunityPost, Platform } from '../types';

const SHOWCASE_PLATFORMS: Platform[] = [
  'Steam',
  'PlayStation',
  'Xbox',
  'GOG',
  'Epic',
  'Ubisoft',
  'EA',
  'Emulator',
];

export function PortalPage() {
  const { isAuthenticated, enterDemoSession } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [enteringDemo, setEnteringDemo] = useState(false);

  useEffect(() => {
    fetchCommunityPosts()
      .then((list) => setPosts(list.slice(0, 3)))
      .catch(() => setPosts([]));
  }, []);

  const handleDemoEnter = async () => {
    if (enteringDemo) return;
    setEnteringDemo(true);
    try {
      await enterDemoSession();
      notify('已进入本地演示玩家库（退出登录可回到门户页）', 'success');
      navigate('/');
    } finally {
      setEnteringDemo(false);
    }
  };

  const previewGames = INITIAL_GAMES.slice(0, 4);

  return (
    <div className="space-y-8 pt-4 pb-8">
      {/* 顶部 Hero：AW Next Steam 深海蓝门户展示 */}
      <section className="aw-library-panel relative overflow-hidden p-6 sm:p-10">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          {/* 左侧文案与操作 */}
          <div className="space-y-5 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-aw-border/45 bg-aw-sunken/70 px-3 py-1 text-xs text-aw-muted">
              <span className="status-dot-green" />
              <span>基于 Achievement Watcher Next 构建 · 全平台成就云同步系统</span>
            </div>

            <h1 className="text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
              一个成就库，统一收纳你横跨全平台的游戏生涯与高光瞬间
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-aw-muted">
              通过桌面端 AW Next 自动监听多平台成就解锁与游玩时长，个人海量 4K HDR 截图与 MP4 短视频直存你自备的 S3 私有桶，公开晒单与攻略一键同步到玩家社区。
            </p>

            {/* 支持平台图标条 */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {SHOWCASE_PLATFORMS.map((p) => (
                <PlatformBadge key={p} platform={p} />
              ))}
            </div>

            {/* 主行动按钮 */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {isAuthenticated ? (
                <Link
                  to="/"
                  className="aw-sort-active inline-flex h-10 items-center gap-2 rounded-lg border border-aw-accent/50 px-5 text-sm font-semibold text-white hover:brightness-110"
                >
                  进入我的游戏库 <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <>
                  <Link
                    to="/auth?mode=register"
                    className="aw-sort-active inline-flex h-10 items-center gap-2 rounded-lg border border-aw-accent/50 px-5 text-sm font-semibold text-white hover:brightness-110"
                  >
                    <UserPlus className="h-4 w-4" />
                    免费注册（邮箱验证）
                  </Link>
                  <Link
                    to="/auth?mode=login"
                    className="aw-control inline-flex h-10 items-center gap-2 px-5 text-sm font-medium text-aw-text"
                  >
                    <LogIn className="h-4 w-4" />
                    已有账号登录
                  </Link>
                  {USE_MOCK && (
                    <button
                      type="button"
                      disabled={enteringDemo}
                      onClick={handleDemoEnter}
                      className="aw-toolbar-btn inline-flex h-10 items-center gap-1.5 px-4 text-xs font-medium text-aw-accent"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {enteringDemo ? '进入中...' : '一键体验演示库'}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* 右侧：真实产品界面微缩预览 */}
          <div className="lg:col-span-5">
            <div className="rounded-xl border border-aw-border/35 bg-aw-sunken/70 p-4 shadow-awDialog space-y-3">
              <div className="flex items-center justify-between border-b border-aw-border/25 pb-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <img
                    src="/icons/avatar.png"
                    alt="Player"
                    className="h-7 w-7 rounded-full border border-[var(--avatar-ring)]"
                  />
                  <div>
                    <div className="font-bold text-aw-text">Player · 全平台奖杯墙</div>
                    <div className="text-[11px] text-aw-muted tabular-nums">
                      12 Games · 401 Achievements · 64% Avg
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
                  <span className="inline-flex items-center gap-0.5 text-[var(--trophy-platinum)]">
                    <Trophy className="h-3 w-3 fill-current" /> 3
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-[var(--trophy-gold)]">
                    <Trophy className="h-3 w-3 fill-current" /> 34
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {previewGames.map((g) => (
                  <div key={g.id} className="aw-game-box pointer-events-none">
                    <div className="aspect-[460/215] overflow-hidden bg-aw-sunken">
                      <GameCoverImg
                        src={g.coverUrl}
                        fallbackSrc={g.fallbackCoverUrl}
                        alt={g.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="px-2.5 py-2 space-y-1.5">
                      <div className="flex items-center justify-between gap-1 text-[11px]">
                        <span className="truncate font-medium text-aw-text">{g.title}</span>
                        <PlatformBadge platform={g.platform} iconOnly />
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="aw-progress-track h-1 flex-1">
                          <div className="aw-progress-fill h-full" style={{ width: `${g.completionRate}%` }} />
                        </div>
                        <span className="text-[10px] text-aw-muted tabular-nums">{g.completionRate}%</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 核心特性三栏 */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="aw-card p-5 space-y-2.5">
          <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-aw-accent/15 text-aw-accent">
            <MonitorSmartphone className="h-5 w-5" />
          </div>
          <h2 className="text-sm font-bold text-aw-text">PC 采集 + 多端实时同步</h2>
          <p className="text-xs leading-relaxed text-aw-muted">
            复用 Achievement Watcher Next 本地监听能力，覆盖 8 大平台与主机模拟器，凭专属 Sync Token 自动上报成就与时长，Web 与手机端随时查看。
          </p>
        </div>

        <div className="aw-card p-5 space-y-2.5">
          <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-aw-accent/15 text-aw-accent">
            <Database className="h-5 w-5" />
          </div>
          <h2 className="text-sm font-bold text-aw-text">双桶分层存储（BYOS 自备桶）</h2>
          <p className="text-xs leading-relaxed text-aw-muted">
            私人海量 4K HDR 截图与 MP4 短视频默认存于玩家自备的 S3 私有桶（缤纷云 / R2 / OSS / COS / MinIO）；仅公开分享社区时才转存精选副本至平台分享桶。
          </p>
        </div>

        <div className="aw-card p-5 space-y-2.5">
          <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-aw-accent/15 text-aw-accent">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h2 className="text-sm font-bold text-aw-text">安全防护与防批量注册</h2>
          <p className="text-xs leading-relaxed text-aw-muted">
            全站零源站端口暴露（Cloudflare Tunnel），注册环节采用 Turnstile 人机校验 + 6 位邮箱一次性验证码 + 60 秒冷却与 IP 限流四层联防。
          </p>
        </div>
      </section>

      {/* 游客可浏览的社区精选预览 */}
      <section className="aw-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-aw-text flex items-center gap-2">
              <Compass className="h-4 w-4 text-aw-accent" />
              社区精选晒单与攻略
            </h2>
            <p className="text-xs text-aw-muted">无需登录即可浏览玩家分享的白金时刻与避坑心得</p>
          </div>
          <Link
            to="/community"
            className="aw-toolbar-btn inline-flex h-8 items-center gap-1 px-3 text-xs text-aw-text"
          >
            浏览全部动态 <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {posts.map((post) => (
            <article key={post.id} className="aw-card p-4 flex flex-col justify-between gap-3">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-aw-text">{post.author}</span>
                  <span className="rounded border border-aw-border/45 bg-aw-sunken/70 px-2 py-0.5 text-[11px] text-aw-accent">
                    #{post.tag}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <PlatformBadge platform={post.platform} iconOnly />
                  <span className="font-semibold text-aw-text">{post.gameTitle}</span>
                  {post.achievementBadge && (
                    <TrophyBadge
                      tier={post.achievementBadge.tier}
                      rarity={post.achievementBadge.rarity}
                      compact
                    />
                  )}
                </div>
                <p className="line-clamp-3 text-xs leading-relaxed text-aw-muted">{post.content}</p>
              </div>
              <div className="flex items-center justify-between border-t border-aw-border/25 pt-2 text-[11px] text-aw-muted">
                <span>{post.createdAt}</span>
                <span>{post.likes} 赞 · {post.comments.length} 评论</span>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
