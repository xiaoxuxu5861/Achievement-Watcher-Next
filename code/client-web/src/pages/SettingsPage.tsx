import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  LogOut,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  UserCircle2,
  UserPlus,
  Wifi,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  API_BASE_URL,
  fetchUserStorageConfig,
  saveUserStorageConfig,
  testUserStorageConfig,
  USE_MOCK,
} from '../services/api';
import type { StorageProvider } from '../types';

const PROVIDER_PRESETS: Record<
  StorageProvider,
  { label: string; endpoint: string; region: string; pathStyle: boolean }
> = {
  bitiful: {
    label: '缤纷云 S4（推荐 · 50G 免费）',
    endpoint: 'https://s3.bitiful.net',
    region: 'cn-east-1',
    pathStyle: false,
  },
  cloudflare_r2: {
    label: 'Cloudflare R2（10G 免费 · 零流量费）',
    endpoint: 'https://<account_id>.r2.cloudflarestorage.com',
    region: 'auto',
    pathStyle: false,
  },
  aliyun_oss: {
    label: '阿里云 OSS（S3 兼容端点）',
    endpoint: 'https://oss-cn-hangzhou.aliyuncs.com',
    region: 'oss-cn-hangzhou',
    pathStyle: false,
  },
  tencent_cos: {
    label: '腾讯云 COS（S3 兼容端点）',
    endpoint: 'https://cos.ap-guangzhou.myqcloud.com',
    region: 'ap-guangzhou',
    pathStyle: false,
  },
  custom_s3: {
    label: '自建 MinIO / 其他 S3 兼容存储',
    endpoint: 'https://s3.example.com',
    region: 'us-east-1',
    pathStyle: true,
  },
};

export function SettingsPage() {
  const { user, logout, regenerateSyncToken } = useAuth();
  const { notify } = useToast();

  const [openAccount, setOpenAccount] = useState(true);
  const [openSync, setOpenSync] = useState(true);
  const [openStorage, setOpenStorage] = useState(true);
  const [openEnv, setOpenEnv] = useState(false);

  const [showToken, setShowToken] = useState(false);
  const [copied, setCopied] = useState(false);
  const [resetting, setResetting] = useState(false);

  // BYOS 个人私有 S3 存储桶状态
  const [provider, setProvider] = useState<StorageProvider>('bitiful');
  const [endpoint, setEndpoint] = useState('https://s3.bitiful.net');
  const [region, setRegion] = useState('cn-east-1');
  const [bucket, setBucket] = useState('');
  const [accessKeyId, setAccessKeyId] = useState('');
  const [secretAccessKey, setSecretAccessKey] = useState('');
  const [hasSecretKey, setHasSecretKey] = useState(false);
  const [forcePathStyle, setForcePathStyle] = useState(false);
  const [storageStatus, setStorageStatus] = useState<'VERIFIED' | 'UNVERIFIED' | 'ERROR'>('UNVERIFIED');
  const [lastTestedAt, setLastTestedAt] = useState<string | undefined>();
  const [savingStorage, setSavingStorage] = useState(false);
  const [testingStorage, setTestingStorage] = useState(false);

  useEffect(() => {
    if (!user) return;
    fetchUserStorageConfig()
      .then((cfg) => {
        setProvider(cfg.provider);
        setEndpoint(cfg.endpoint);
        setRegion(cfg.region);
        setBucket(cfg.bucket);
        setAccessKeyId(cfg.accessKeyId);
        setHasSecretKey(cfg.hasSecretKey);
        setForcePathStyle(cfg.forcePathStyle);
        setStorageStatus(cfg.status);
        setLastTestedAt(cfg.lastTestedAt);
      })
      .catch(() => {
        // 首次未配置时静默保持默认模板
      });
  }, [user]);

  const handleProviderChange = (next: StorageProvider) => {
    setProvider(next);
    const preset = PROVIDER_PRESETS[next];
    setEndpoint(preset.endpoint);
    setRegion(preset.region);
    setForcePathStyle(preset.pathStyle);
  };

  const handleSaveStorage = async (e: FormEvent) => {
    e.preventDefault();
    if (savingStorage) return;
    setSavingStorage(true);
    try {
      const updated = await saveUserStorageConfig({
        provider,
        endpoint,
        region,
        bucket,
        accessKeyId,
        secretAccessKey: secretAccessKey.trim() || undefined,
        forcePathStyle,
      });
      setHasSecretKey(updated.hasSecretKey);
      setSecretAccessKey('');
      setStorageStatus(updated.status);
      notify('个人 S3 存储桶配置已加密保存', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '保存存储配置失败', 'error');
    } finally {
      setSavingStorage(false);
    }
  };

  const handleTestStorage = async () => {
    if (testingStorage) return;
    setTestingStorage(true);
    try {
      const res = await testUserStorageConfig();
      if (res.ok) {
        setStorageStatus('VERIFIED');
        setLastTestedAt(res.testedAt);
        notify(`${res.message}（${res.latencyMs}ms）`, 'success');
      } else {
        setStorageStatus('ERROR');
        notify(res.message || '存储桶连通性测试失败', 'error');
      }
    } catch (err) {
      setStorageStatus('ERROR');
      notify(err instanceof Error ? err.message : '存储桶连通性测试失败', 'error');
    } finally {
      setTestingStorage(false);
    }
  };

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

  return (
    <div className="mx-auto max-w-4xl space-y-4 pt-2">
      <div>
        <h1 className="text-xl font-bold text-aw-text">设置、个人存储桶与 PC 云同步</h1>
        <p className="mt-0.5 text-xs text-aw-muted">
          管理玩家账号、PC 端同步令牌与个人自备 S3 对象存储（BYOS）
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
              <div className="flex flex-col items-center gap-3 py-4 text-center">
                <p className="text-xs text-aw-muted">
                  当前未登录。请前往独立认证页完成邮箱验证注册或账号登录，再配置个人 S3 存储桶与 PC 同步令牌。
                </p>
                <div className="flex items-center gap-2.5">
                  <Link
                    to="/auth?mode=login"
                    className="aw-sort-active inline-flex h-9 items-center gap-1.5 rounded-md border border-aw-accent/45 px-4 text-xs font-semibold text-white"
                  >
                    <LogIn className="h-3.5 w-3.5" /> 前往登录
                  </Link>
                  <Link
                    to="/auth?mode=register"
                    className="aw-control inline-flex h-9 items-center gap-1.5 px-4 text-xs font-medium"
                  >
                    <UserPlus className="h-3.5 w-3.5" /> 邮箱验证注册
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 折叠面板 2：个人自备 S3 存储桶（双桶分层：私享走个人桶，分享转存平台桶） */}
      {user && (
        <section className="overflow-hidden rounded-lg border border-aw-border/40 bg-aw-panel">
          <button
            type="button"
            onClick={() => setOpenStorage((v) => !v)}
            className="flex w-full items-center justify-between bg-aw-surface/80 px-4 py-3 text-left text-sm font-bold text-aw-text hover:bg-aw-elevated transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <Database className="h-4 w-4 text-aw-accent" />
              Personal Storage (BYOS) · 个人私有 S3 存储桶
              <span
                className={`ml-1 rounded px-2 py-0.5 text-[10px] font-semibold ${
                  storageStatus === 'VERIFIED'
                    ? 'bg-aw-success/15 text-aw-success'
                    : storageStatus === 'ERROR'
                      ? 'bg-aw-danger/15 text-aw-danger'
                      : 'bg-aw-warning/15 text-aw-warning'
                }`}
              >
                {storageStatus === 'VERIFIED'
                  ? '已连通'
                  : storageStatus === 'ERROR'
                    ? '连接异常'
                    : '未测试'}
              </span>
            </span>
            {openStorage ? <ChevronDown className="h-4 w-4 text-aw-muted" /> : <ChevronRight className="h-4 w-4 text-aw-muted" />}
          </button>

          {openStorage && (
            <form onSubmit={handleSaveStorage} className="border-t border-aw-border/30 p-4 sm:p-5 space-y-4">
              <div className="rounded-md border border-aw-accent/30 bg-aw-accent/10 px-3.5 py-2.5 text-xs text-aw-text leading-relaxed">
                <strong>双桶分层说明：</strong>你个人的海量 4K HDR 成就截图与 MP4 短视频全部同步到<strong>你自己的 S3 私有桶</strong>（支持缤纷云、Cloudflare R2、阿里云 OSS、腾讯云 COS、MinIO 等）；仅当你主动将某条动态<strong>公开分享到社区广场</strong>时，系统才会复制一份精选副本到平台分享桶供他人浏览。
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-aw-muted">对象存储服务商（S3 协议兼容）</label>
                  <select
                    value={provider}
                    onChange={(e) => handleProviderChange(e.target.value as StorageProvider)}
                    className="aw-input h-9 w-full px-3 text-xs"
                  >
                    {(Object.keys(PROVIDER_PRESETS) as StorageProvider[]).map((key) => (
                      <option key={key} value={key} className="bg-[#192a40]">
                        {PROVIDER_PRESETS[key].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-aw-muted">S3 Endpoint</label>
                  <input
                    type="url"
                    required
                    value={endpoint}
                    onChange={(e) => setEndpoint(e.target.value)}
                    placeholder="https://s3.bitiful.net"
                    className="aw-input h-9 w-full px-3 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-aw-muted">Region（区域）</label>
                  <input
                    type="text"
                    required
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    placeholder="cn-east-1"
                    className="aw-input h-9 w-full px-3 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-aw-muted">私有存储桶名（Bucket）</label>
                  <input
                    type="text"
                    required
                    value={bucket}
                    onChange={(e) => setBucket(e.target.value)}
                    placeholder="例如：my-aw-captures"
                    className="aw-input h-9 w-full px-3 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-aw-muted">Access Key ID</label>
                  <input
                    type="text"
                    required
                    value={accessKeyId}
                    onChange={(e) => setAccessKeyId(e.target.value)}
                    placeholder="粘贴你的子密钥 AccessKey"
                    className="aw-input h-9 w-full px-3 text-xs font-mono"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 flex items-center justify-between text-xs text-aw-muted">
                    <span>Secret Access Key（后端 AES-256 加密存储，永不明文回显）</span>
                    {hasSecretKey && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-aw-success">
                        <ShieldCheck className="h-3 w-3" /> 已加密保存，不修改请留空
                      </span>
                    )}
                  </label>
                  <input
                    type="password"
                    required={!hasSecretKey}
                    value={secretAccessKey}
                    onChange={(e) => setSecretAccessKey(e.target.value)}
                    placeholder={hasSecretKey ? '••••••••••••••••（留空表示沿用已保存密钥）' : '粘贴你的 SecretKey'}
                    className="aw-input h-9 w-full px-3 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-aw-muted hover:text-aw-text">
                  <input
                    type="checkbox"
                    checked={forcePathStyle}
                    onChange={(e) => setForcePathStyle(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#6c91ff]"
                  />
                  启用 Path-Style 路径访问（自建 MinIO 通常需要勾选，缤纷云/OSS/COS 默认关闭）
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleTestStorage}
                    disabled={testingStorage || !bucket}
                    className="aw-control inline-flex h-9 items-center gap-1.5 px-3.5 text-xs text-aw-accent disabled:opacity-50"
                  >
                    <Wifi className={`h-3.5 w-3.5 ${testingStorage ? 'animate-pulse' : ''}`} />
                    {testingStorage ? '测试中...' : '测试连通性'}
                  </button>
                  <button
                    type="submit"
                    disabled={savingStorage}
                    className="aw-sort-active inline-flex h-9 items-center gap-1.5 rounded-md border border-aw-accent/45 px-4 text-xs font-semibold text-aw-text hover:brightness-110 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingStorage ? '保存中...' : '保存配置'}
                  </button>
                </div>
              </div>

              {lastTestedAt && (
                <div className="text-[11px] text-aw-muted tabular-nums">
                  最近一次连通性测试通过时间：{lastTestedAt}
                </div>
              )}
            </form>
          )}
        </section>
      )}

      {/* 折叠面板 3：PC 端 Sync Token 绑定 */}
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
                在 PC 端 Achievement Watcher Next 的「云同步设置」中填入下方 API 地址与 Sync Token，即可自动把本地多平台成就上报到云端，并将抓拍媒体直传至上方配置的个人私有存储桶。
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

      {/* 折叠面板 4：后端连接与部署模式 */}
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
