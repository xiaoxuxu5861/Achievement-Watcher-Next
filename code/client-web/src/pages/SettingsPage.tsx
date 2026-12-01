import { useState, type FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  RefreshCw,
  Server,
  UserCircle2,
} from 'lucide-react';
import { TurnstileWidget } from '../components/TurnstileWidget';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API_BASE_URL, USE_MOCK } from '../services/api';

export function SettingsPage() {
  const { user, login, register, logout, regenerateSyncToken } = useAuth();
  const { notify } = useToast();

  const [openSync, setOpenSync] = useState(true);
  const [openEnv, setOpenEnv] = useState(true);
  const [openAccount, setOpenAccount] = useState(true);

  const [showToken, setShowToken] = useState(false);
  const [copied, setCopied] = useState(false);
  const [resetting, setResetting] = useState(false);

  // 登录/注册表单
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('nightowl_hunter');
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('demo123456');
  const [turnstileToken, setTurnstileToken] = useState<string | null>('local_dev_turnstile_token');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const handleCopyToken = async () => {
    if (!user) return;
    try {
      await navigator.clipboard.writeText(user.syncToken);
      setCopied(true);
      notify('已复制 PC 同步 Token 到剪贴板', 'success');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      notify('复制失败，请手动选中复制', 'error');
    }
  };

  const handleResetToken = async () => {
    if (resetting) return;
    setResetting(true);
    try {
      await regenerateSyncToken();
      setShowToken(true);
      notify('Sync Token 已重置，请更新 PC 端 AW Next 配置', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '重置 Token 失败', 'error');
    } finally {
      setResetting(false);
    }
  };

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!turnstileToken) {
      setAuthError('请先完成 Cloudflare Turnstile 人机校验');
      return;
    }
    setAuthLoading(true);
    try {
      if (authMode === 'login') {
        await login(username, password, turnstileToken);
        notify('登录成功', 'success');
      } else {
        await register(username, nickname || username, password, turnstileToken);
        notify('注册并登录成功', 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '操作失败';
      setAuthError(msg);
      notify(msg, 'error');
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4 pt-2">
      <div>
        <h1 className="text-xl font-bold text-aw-text">设置与 PC 云同步</h1>
        <p className="mt-0.5 text-xs text-aw-muted">
          管理玩家账号、PC 端 Achievement Watcher Next 同步凭据与后端连接状态
        </p>
      </div>

      {/* 折叠面板 1：账号登录 / 个人资料 */}
      <section className="overflow-hidden rounded-lg border border-aw-border/40 bg-aw-panel">
        <button
          type="button"
          onClick={() => setOpenAccount((v) => !v)}
          className="flex w-full items-center justify-between bg-aw-surface/80 px-4 py-3 text-left text-sm font-bold text-aw-text hover:bg-aw-elevated transition-colors"
        >
          <span className="inline-flex items-center gap-2">
            <UserCircle2 className="h-4 w-4 text-aw-accent" />
            Account · 玩家账号与登录
          </span>
          {openAccount ? <ChevronDown className="h-4 w-4 text-aw-muted" /> : <ChevronRight className="h-4 w-4 text-aw-muted" />}
        </button>

        {openAccount && (
          <div className="border-t border-aw-border/30 p-4 sm:p-5">
            {user ? (
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3.5">
                  <div className="h-12 w-12 overflow-hidden rounded-full border-2 border-[var(--avatar-ring)] bg-aw-surface">
                    <img src="/icons/avatar.png" alt={user.nickname} className="h-full w-full object-cover" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-aw-text">{user.nickname}</div>
                    <div className="text-xs text-aw-muted">
                      @{user.username} · Lv.{user.level} · 最近同步 {user.lastSyncAt}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    notify('已退出登录', 'info');
                  }}
                  className="aw-control inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-aw-danger hover:border-aw-danger/60"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  退出登录（切换账号 / 查看登录表单）
                </button>
              </div>
            ) : (
              <form onSubmit={handleAuthSubmit} className="mx-auto max-w-md space-y-3.5">
                <div className="grid grid-cols-2 rounded-md border border-aw-border/45 bg-aw-sunken/70 p-0.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setAuthMode('login')}
                    className={`rounded py-1.5 ${
                      authMode === 'login' ? 'aw-sort-active text-aw-text' : 'text-aw-muted'
                    }`}
                  >
                    账号登录
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('register')}
                    className={`rounded py-1.5 ${
                      authMode === 'register' ? 'aw-sort-active text-aw-text' : 'text-aw-muted'
                    }`}
                  >
                    注册新账号
                  </button>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-aw-muted">用户名</label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="aw-input h-9 w-full px-3 text-xs"
                  />
                </div>

                {authMode === 'register' && (
                  <div>
                    <label className="mb-1 block text-xs text-aw-muted">展示昵称</label>
                    <input
                      type="text"
                      required
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      placeholder="例如：夜枭奖杯猎人"
                      className="aw-input h-9 w-full px-3 text-xs"
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs text-aw-muted">密码</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="aw-input h-9 w-full px-3 text-xs"
                  />
                </div>

                <TurnstileWidget onTokenChange={setTurnstileToken} />

                {authError && <p className="text-xs text-aw-danger">{authError}</p>}

                <button
                  type="submit"
                  disabled={authLoading}
                  className="aw-sort-active w-full rounded-md border border-aw-accent/45 py-2 text-xs font-bold text-aw-text hover:brightness-110 disabled:opacity-50"
                >
                  {authLoading ? '提交中...' : authMode === 'login' ? '登录' : '注册并登录'}
                </button>
              </form>
            )}
          </div>
        )}
      </section>

      {/* 折叠面板 2：PC 端 Sync Token 绑定 */}
      {user && (
        <section className="overflow-hidden rounded-lg border border-aw-border/40 bg-aw-panel">
          <button
            type="button"
            onClick={() => setOpenSync((v) => !v)}
            className="flex w-full items-center justify-between bg-aw-surface/80 px-4 py-3 text-left text-sm font-bold text-aw-text hover:bg-aw-elevated transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-aw-accent" />
              Cloud Sync Token · PC 采集端绑定
            </span>
            {openSync ? <ChevronDown className="h-4 w-4 text-aw-muted" /> : <ChevronRight className="h-4 w-4 text-aw-muted" />}
          </button>

          {openSync && (
            <div className="border-t border-aw-border/30 p-4 sm:p-5 space-y-4">
              <p className="text-xs text-aw-muted leading-relaxed">
                在 PC 端 Achievement Watcher Next 的「云同步设置」中填入下方 API 地址与 Sync Token，即可自动把本地多平台成就和 HDR 抓拍同步到个人库。
              </p>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <code className="aw-input flex-1 overflow-x-auto px-3 py-2 font-mono text-xs text-aw-text">
                  {showToken ? user.syncToken : `${user.syncToken.slice(0, 16)}••••••••••••••••••••••••`}
                </code>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowToken((v) => !v)}
                    className="aw-control inline-flex h-9 items-center gap-1.5 px-3 text-xs"
                  >
                    {showToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showToken ? '隐藏' : '显示'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyToken}
                    className="aw-control inline-flex h-9 items-center gap-1.5 px-3 text-xs text-aw-accent"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? '已复制' : '复制'}
                  </button>
                  <button
                    type="button"
                    onClick={handleResetToken}
                    disabled={resetting}
                    className="aw-control inline-flex h-9 items-center gap-1.5 px-3 text-xs text-aw-danger"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${resetting ? 'animate-spin' : ''}`} />
                    重置
                  </button>
                </div>
              </div>

              <pre className="overflow-x-auto rounded-md border border-aw-border/35 bg-aw-sunken/85 p-3.5 font-mono text-xs text-aw-muted">
{`{
  "cloudSyncEnabled": true,
  "apiBaseUrl": "${API_BASE_URL}",
  "syncToken": "${showToken ? user.syncToken : 'aw_sync_live_****************'}"
}`}
              </pre>
            </div>
          )}
        </section>
      )}

      {/* 折叠面板 3：后端连接与部署模式 */}
      <section className="overflow-hidden rounded-lg border border-aw-border/40 bg-aw-panel">
        <button
          type="button"
          onClick={() => setOpenEnv((v) => !v)}
          className="flex w-full items-center justify-between bg-aw-surface/80 px-4 py-3 text-left text-sm font-bold text-aw-text hover:bg-aw-elevated transition-colors"
        >
          <span className="inline-flex items-center gap-2">
            <Server className="h-4 w-4 text-aw-accent" />
            Connection · 数据源与部署环境
          </span>
          {openEnv ? <ChevronDown className="h-4 w-4 text-aw-muted" /> : <ChevronRight className="h-4 w-4 text-aw-muted" />}
        </button>

        {openEnv && (
          <div className="border-t border-aw-border/30 p-4 sm:p-5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-md border border-aw-border/30 bg-aw-sunken/60 px-3.5 py-2.5">
              <span className="text-aw-muted">当前数据模式</span>
              <span className={`font-semibold ${USE_MOCK ? 'text-aw-warning' : 'text-aw-success'}`}>
                {USE_MOCK ? '本地 Mock 演示（离线可用）' : '已连接云端后端 API'}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-md border border-aw-border/30 bg-aw-sunken/60 px-3.5 py-2.5">
              <span className="text-aw-muted">API Base URL</span>
              <code className="font-mono text-aw-text">{API_BASE_URL}</code>
            </div>
            <p className="pt-1 text-[11px] text-aw-muted">
              后端就绪后，在 <code className="text-aw-text">code/client-web/.env.local</code> 中设置{' '}
              <code className="text-aw-text">VITE_USE_MOCK=false</code> 即可无缝切换真接口；部署 Cloudflare Pages 时在控制台配置同名环境变量。
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
