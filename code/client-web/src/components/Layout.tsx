import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Compass,
  Gamepad2,
  Home,
  LogIn,
  Palette,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { USE_MOCK } from '../services/api';

const THEMES = [
  { id: 'steam', label: 'Steam 蓝' },
  { id: 'nord', label: 'Nord' },
  { id: 'graphite', label: 'Graphite' },
  { id: 'oled', label: 'OLED' },
] as const;

type ThemeId = (typeof THEMES)[number]['id'];

export function Layout() {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [theme, setTheme] = useState<ThemeId>(() => {
    return (localStorage.getItem('aw_web_theme') as ThemeId) || 'steam';
  });
  const [syncingSpin, setSyncingSpin] = useState(false);

  const navItems = isAuthenticated
    ? [
        { to: '/', label: '游戏库', icon: Gamepad2, end: true },
        { to: '/stats', label: '生涯统计', icon: BarChart3, end: false },
        { to: '/community', label: '社区动态', icon: Compass, end: false },
        { to: '/settings', label: '设置', icon: Settings, end: false },
      ]
    : [
        { to: '/', label: '门户首页', icon: Home, end: true },
        { to: '/community', label: '社区广场', icon: Compass, end: false },
        { to: '/auth?mode=login', label: '登录 / 注册', icon: LogIn, end: false },
      ];

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'steam') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
    localStorage.setItem('aw_web_theme', theme);
  }, [theme]);

  const cycleTheme = () => {
    const idx = THEMES.findIndex((t) => t.id === theme);
    setTheme(THEMES[(idx + 1) % THEMES.length].id);
  };

  const triggerRefresh = () => {
    setSyncingSpin(true);
    setTimeout(() => setSyncingSpin(false), 600);
  };

  const currentThemeLabel = THEMES.find((t) => t.id === theme)?.label ?? 'Steam 蓝';

  return (
    <div className="min-h-screen flex flex-col text-aw-text">
      {/* 1:1 复刻原版 AW Next 顶部细状态条 */}
      <header
        className="sticky top-0 z-40 h-9 border-b border-aw-border/20 backdrop-blur-md"
        style={{ backgroundColor: 'color-mix(in srgb, var(--bg-glow) 72%, transparent)' }}
      >
        <div className="mx-auto flex h-full w-[min(97%,1680px)] items-center justify-between gap-3">
          {/* 左侧：Watchdog / Cloud Sync 状态点 */}
          <div className="flex items-center gap-2.5 min-w-0 text-[12px]">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex items-center gap-2 text-aw-text hover:text-white transition-colors shrink-0"
            >
              <span className="status-dot-green" />
              <span className="font-semibold tracking-tight">Watchdog active</span>
            </button>
            <span className="hidden lg:inline text-aw-border/70">|</span>
            <span className="hidden lg:inline truncate text-aw-muted">
              {USE_MOCK
                ? 'Game and achievement cloud sync operational (本地演示模式)'
                : 'Game and achievement cloud sync operational'}
            </span>
          </div>

          {/* 右侧：克制的桌面级导航与小图标组 */}
          <div className="flex items-center gap-1">
            <nav className="hidden md:flex items-center gap-0.5 mr-2">
              {navItems.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
                      isActive
                        ? 'aw-sort-active text-aw-text'
                        : 'text-aw-muted hover:bg-aw-surface/55 hover:text-aw-text'
                    }`
                  }
                >
                  <Icon className="h-3.5 w-3.5 opacity-90" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>

            <button
              type="button"
              onClick={cycleTheme}
              title={`切换主题（当前：${currentThemeLabel}）`}
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] text-aw-muted hover:bg-aw-surface/60 hover:text-aw-text transition-colors"
            >
              <Palette className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">{currentThemeLabel}</span>
            </button>

            <button
              type="button"
              onClick={triggerRefresh}
              title="刷新同步状态"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-aw-muted hover:bg-aw-surface/60 hover:text-aw-text transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncingSpin ? 'animate-spin text-aw-accent' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => navigate(isAuthenticated ? '/settings' : '/auth?mode=login')}
              title={user ? `${user.nickname} · 设置` : '登录 / 注册'}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-aw-muted hover:bg-aw-surface/60 hover:text-aw-text transition-colors"
            >
              {isAuthenticated ? <Settings className="h-3.5 w-3.5" /> : <LogIn className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </header>

      {/* 主容器 */}
      <main className="mx-auto w-[min(97%,1680px)] flex-1 pt-2 pb-20 md:pb-8">
        <Outlet />
      </main>

      {/* 移动端底部导航 */}
      <nav
        className={`fixed bottom-0 left-0 right-0 z-40 grid border-t border-aw-border/35 bg-aw-panel/95 backdrop-blur-md md:hidden ${
          isAuthenticated ? 'grid-cols-4' : 'grid-cols-3'
        }`}
      >
        {navItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium ${
                isActive ? 'text-aw-accent' : 'text-aw-muted'
              }`
            }
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
