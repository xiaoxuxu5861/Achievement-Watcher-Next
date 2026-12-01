import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Clock, Crown, Gamepad2, Trophy } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { GameCoverImg, PlatformBadge } from '../components/Badges';
import { useAuth } from '../context/AuthContext';
import { fetchGames } from '../services/api';
import type { GameItem } from '../types';

export function StatsPage() {
  const { user } = useAuth();
  const [games, setGames] = useState<GameItem[]>([]);
  const [chartMode, setChartMode] = useState<'hours' | 'completion'>('hours');

  useEffect(() => {
    fetchGames().then(setGames).catch(console.error);
  }, []);

  if (!user) {
    return (
      <div className="aw-panel p-10 text-center text-sm text-aw-muted">
        请先登录账号查看生涯统计数据。
      </div>
    );
  }

  const platinumGames = games.filter((g) => g.hasPlatinum);
  const platformSummary = Array.from(
    games.reduce((map, g) => {
      const prev = map.get(g.platform) ?? { count: 0, unlocked: 0, hours: 0 };
      map.set(g.platform, {
        count: prev.count + 1,
        unlocked: prev.unlocked + g.unlockedCount,
        hours: prev.hours + g.playtimeHours,
      });
      return map;
    }, new Map<string, { count: number; unlocked: number; hours: number }>()),
  ).sort((a, b) => b[1].hours - a[1].hours);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs text-aw-muted hover:text-aw-accent mb-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> 返回游戏库
          </Link>
          <h1 className="text-xl font-bold text-aw-text">玩家生涯统计与白金殿堂</h1>
        </div>
        <div className="text-xs text-aw-muted tabular-nums">
          最近同步：{user.lastSyncAt}
        </div>
      </div>

      {/* 顶部概览条 */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="aw-card p-4">
          <div className="flex items-center justify-between text-xs text-aw-muted">
            <span>白金全成就游戏</span>
            <Crown className="h-4 w-4 text-[var(--trophy-platinum)]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-aw-text tabular-nums">
            {user.trophies.platinum}
            <span className="ml-1.5 text-xs font-normal text-aw-muted">/ {games.length} 款</span>
          </div>
        </div>

        <div className="aw-card p-4">
          <div className="flex items-center justify-between text-xs text-aw-muted">
            <span>累计奖杯总数</span>
            <Trophy className="h-4 w-4 text-[var(--trophy-gold)]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-aw-text tabular-nums">
            {user.trophies.platinum + user.trophies.gold + user.trophies.silver + user.trophies.bronze}
          </div>
        </div>

        <div className="aw-card p-4">
          <div className="flex items-center justify-between text-xs text-aw-muted">
            <span>累计游玩时长</span>
            <Clock className="h-4 w-4 text-aw-accent" />
          </div>
          <div className="mt-2 text-2xl font-bold text-aw-text tabular-nums">
            {user.totalHours}h
          </div>
        </div>

        <div className="aw-card p-4">
          <div className="flex items-center justify-between text-xs text-aw-muted">
            <span>平均成就完成率</span>
            <Gamepad2 className="h-4 w-4 text-aw-success" />
          </div>
          <div className="mt-2 text-2xl font-bold text-aw-text tabular-nums">
            {user.avgCompletionRate}%
          </div>
        </div>
      </section>

      {/* 趋势图表 + 各平台分布 */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="aw-panel p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-aw-text">近 6 个月游玩与解锁趋势</h2>
              <p className="text-xs text-aw-muted">数据来自 AW Next 桌面端增量同步记录</p>
            </div>
            <div className="inline-flex rounded-md border border-aw-border/55 bg-aw-sunken/70 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setChartMode('hours')}
                className={`rounded px-2.5 py-1 font-medium ${
                  chartMode === 'hours' ? 'bg-aw-accent text-[#0d1726]' : 'text-aw-muted hover:text-aw-text'
                }`}
              >
                时长与解锁数
              </button>
              <button
                type="button"
                onClick={() => setChartMode('completion')}
                className={`rounded px-2.5 py-1 font-medium ${
                  chartMode === 'completion' ? 'bg-aw-accent text-[#0d1726]' : 'text-aw-muted hover:text-aw-text'
                }`}
              >
                平均完成率 (%)
              </button>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'hours' ? (
                <BarChart data={user.monthlyTrend} barGap={6}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(62,80,101,0.35)" vertical={false} />
                  <XAxis dataKey="month" stroke="#94a5ba" fontSize={12} tickLine={false} />
                  <YAxis stroke="#94a5ba" fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#192a40',
                      borderColor: '#3e5065',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#e7edf6',
                    }}
                  />
                  <Bar dataKey="hours" name="游玩时长 (h)" fill="#6c91ff" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="unlocks" name="解锁成就数" fill="#5fd49a" radius={[4, 4, 0, 0]} />
                </BarChart>
              ) : (
                <AreaChart data={user.monthlyTrend}>
                  <defs>
                    <linearGradient id="steamBlueGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6c91ff" stopOpacity={0.38} />
                      <stop offset="95%" stopColor="#6c91ff" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(62,80,101,0.35)" vertical={false} />
                  <XAxis dataKey="month" stroke="#94a5ba" fontSize={12} tickLine={false} />
                  <YAxis domain={[50, 100]} stroke="#94a5ba" fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#192a40',
                      borderColor: '#3e5065',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="completionRate"
                    name="平均完成率 (%)"
                    stroke="#7fd3f7"
                    strokeWidth={2}
                    fill="url(#steamBlueGrad)"
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* 右侧：平台来源时长分布 */}
        <div className="aw-panel p-5 space-y-4">
          <h2 className="text-sm font-bold text-aw-text">各平台游戏与时长分布</h2>
          <div className="space-y-3">
            {platformSummary.map(([plat, stat]) => {
              const pct = user.totalHours > 0 ? Math.min(100, (stat.hours / user.totalHours) * 100) : 0;
              return (
                <div key={plat} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-medium text-aw-text">
                      {plat === 'Emulator' ? '模拟器 / 本地' : plat}
                    </span>
                    <span className="text-aw-muted">
                      {stat.count} 款 · {stat.unlocked} 成就 · {stat.hours.toFixed(1)}h
                    </span>
                  </div>
                  <div className="aw-progress-track h-1.5">
                    <div className="aw-progress-fill h-full" style={{ width: `${Math.max(4, pct)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 白金陈列柜 */}
      <section className="aw-panel p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-aw-text flex items-center gap-2">
            <Crown className="h-4 w-4 text-[var(--trophy-platinum)]" />
            白金奖杯陈列墙 ({platinumGames.length})
          </h2>
          <span className="text-xs text-aw-muted">100% 达成游戏自动入驻</span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {platinumGames.map((game) => (
            <Link
              key={game.id}
              to={`/games/${game.id}`}
              className="aw-game-box overflow-hidden flex flex-col"
            >
              <div className="aspect-[460/215] overflow-hidden">
                <GameCoverImg
                  src={game.coverUrl}
                  fallbackSrc={game.fallbackCoverUrl}
                  alt={game.title}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                <div>
                  <div className="font-semibold text-aw-text">{game.title}</div>
                  <div className="mt-0.5 text-aw-muted tabular-nums">
                    {game.unlockedCount}/{game.totalCount} · {game.playtimeHours}h
                  </div>
                </div>
                <PlatformBadge platform={game.platform} iconOnly />
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
