import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Lock,
  Mail,
  Send,
  ShieldCheck,
  User,
} from 'lucide-react';
import { TurnstileWidget } from '../components/TurnstileWidget';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { sendRegisterEmailCode, USE_MOCK } from '../services/api';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-zA-Z0-9_]{3,24}$/;

/** 主流可信邮箱白名单（防随机垃圾域名与接码平台批量注册；支持 *.edu.cn 校园邮箱） */
const ALLOWED_EMAIL_DOMAINS = new Set([
  'qq.com',
  'foxmail.com',
  '163.com',
  '126.com',
  'yeah.net',
  'gmail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'icloud.com',
  'me.com',
  'sina.com',
  'aliyun.com',
]);

function isAllowedEmailDomain(rawEmail: string): boolean {
  const domain = rawEmail.trim().toLowerCase().split('@')[1] || '';
  if (!domain) return false;
  return ALLOWED_EMAIL_DOMAINS.has(domain) || domain.endsWith('.edu.cn');
}

function calcPasswordStrength(pwd: string): { score: number; label: string; color: string } {
  if (!pwd) return { score: 0, label: '未输入', color: 'bg-aw-border' };
  let score = 0;
  if (pwd.length >= 8) score += 1;
  if (/[a-zA-Z]/.test(pwd) && /\d/.test(pwd)) score += 1;
  if (/[^a-zA-Z0-9]/.test(pwd) || pwd.length >= 12) score += 1;
  if (score <= 1) return { score: 1, label: '较弱（建议 8 位以上含字母数字）', color: 'bg-aw-danger' };
  if (score === 2) return { score: 2, label: '中等', color: 'bg-aw-warning' };
  return { score: 3, label: '强', color: 'bg-aw-success' };
}

export function AuthPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, login, register } = useAuth();
  const { notify } = useToast();

  const initialMode = searchParams.get('mode') === 'register' ? 'register' : 'login';
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);

  // 表单字段
  const [username, setUsername] = useState(initialMode === 'login' ? 'nightowl_hunter' : '');
  const [email, setEmail] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState(initialMode === 'login' ? 'demo123456' : '');
  const [confirmPassword, setConfirmPassword] = useState('');

  // 安全防刷状态
  const [turnstileToken, setTurnstileToken] = useState<string | null>('local_dev_turnstile_token');
  const [cooldown, setCooldown] = useState(0);
  const [sendingCode, setSendingCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const strength = useMemo(() => calcPasswordStrength(password), [password]);

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    setErrorMsg('');
    setSearchParams({ mode: next }, { replace: true });
    if (next === 'login') {
      if (!username) setUsername('nightowl_hunter');
      if (!password) setPassword('demo123456');
    } else {
      if (username === 'nightowl_hunter') setUsername('');
      if (password === 'demo123456') setPassword('');
    }
  };

  const handleSendCode = async () => {
    setErrorMsg('');
    if (!EMAIL_RE.test(email.trim())) {
      setErrorMsg('请先输入有效的电子邮箱地址');
      return;
    }
    if (!isAllowedEmailDomain(email)) {
      setErrorMsg('为防止批量垃圾注册，仅支持 QQ / 163 / 126 / Gmail / Outlook / iCloud / 阿里云 / 高校 .edu.cn 邮箱');
      return;
    }
    if (!turnstileToken) {
      setErrorMsg('请先完成下方 Cloudflare Turnstile 人机校验后再发送验证码');
      return;
    }
    if (cooldown > 0 || sendingCode) return;

    setSendingCode(true);
    try {
      const res = await sendRegisterEmailCode({
        email: email.trim(),
        turnstileToken,
      });
      setCooldown(res.cooldownSec || 60);
      if (res.devMockCode) {
        notify(`【本地 Mock】验证码已生成：${res.devMockCode}（5 分钟有效）`, 'success');
      } else {
        notify('6 位邮箱验证码已发送，请查收邮件（5 分钟内有效）', 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '发送验证码失败';
      setErrorMsg(msg);
      notify(msg, 'error');
    } finally {
      setSendingCode(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!turnstileToken) {
      setErrorMsg('请先完成 Cloudflare Turnstile 人机校验');
      return;
    }

    if (mode === 'register') {
      if (!USERNAME_RE.test(username.trim())) {
        setErrorMsg('用户名需为 3–24 位字母、数字或下划线');
        return;
      }
      if (!EMAIL_RE.test(email.trim())) {
        setErrorMsg('请输入有效的电子邮箱地址');
        return;
      }
      if (!isAllowedEmailDomain(email)) {
        setErrorMsg('仅支持 QQ / 163 / 126 / Gmail / Outlook / iCloud / 阿里云 / 高校 .edu.cn 邮箱注册');
        return;
      }
      if (!/^\d{6}$/.test(emailCode.trim())) {
        setErrorMsg('请输入收到的 6 位数字邮箱验证码');
        return;
      }
      if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
        setErrorMsg('密码至少 8 位，且需同时包含字母和数字');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('两次输入的密码不一致');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(username.trim(), password, turnstileToken);
        notify('欢迎回来，已进入个人成就库', 'success');
      } else {
        await register({
          username: username.trim(),
          email: email.trim().toLowerCase(),
          emailCode: emailCode.trim(),
          nickname: nickname.trim() || username.trim(),
          password,
          turnstileToken,
        });
        notify('邮箱验证通过，账号注册成功！', 'success');
      }
      navigate('/', { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '提交失败，请稍后重试';
      setErrorMsg(msg);
      notify(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg space-y-5 pt-4 pb-10">
      <Link
        to="/portal"
        className="inline-flex items-center gap-1.5 text-xs text-aw-muted hover:text-aw-text transition-colors"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> 返回门户首页
      </Link>

      <section className="aw-panel p-6 sm:p-7 space-y-5 shadow-awDialog">
        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-bold text-white">
            {mode === 'login' ? '登录 AW Next Cloud' : '注册玩家账号'}
          </h1>
          <p className="text-xs text-aw-muted">
            {mode === 'login'
              ? '同步你的全平台游戏成就、生涯奖杯墙与高光抓拍'
              : '通过邮箱验证与人机防护，开启跨平台成就同步与个人 BYOS 存储'}
          </p>
        </div>

        {/* 登录 / 注册双 Tab */}
        <div className="grid grid-cols-2 rounded-lg border border-aw-border/45 bg-aw-sunken/75 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`rounded-md py-2 transition-colors ${
              mode === 'login' ? 'aw-sort-active text-aw-text' : 'text-aw-muted hover:text-aw-text'
            }`}
          >
            账号登录
          </button>
          <button
            type="button"
            onClick={() => switchMode('register')}
            className={`rounded-md py-2 transition-colors ${
              mode === 'register' ? 'aw-sort-active text-aw-text' : 'text-aw-muted hover:text-aw-text'
            }`}
          >
            邮箱注册
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* 用户名 */}
          <div>
            <label className="mb-1 block text-xs text-aw-muted">
              {mode === 'login' ? '用户名或注册邮箱' : '用户名（3-24位字母、数字、下划线）'}
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-aw-muted" />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={mode === 'login' ? '输入用户名或邮箱' : '例如：nightowl_hunter'}
                className="aw-input h-9 w-full pl-9 pr-3 text-xs"
              />
            </div>
          </div>

          {mode === 'register' && (
            <>
              {/* 展示昵称 */}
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

              {/* 邮箱 + 发送验证码 */}
              <div>
                <label className="mb-1 block text-xs text-aw-muted">
                  电子邮箱（支持 QQ / 163 / Gmail / Outlook / iCloud / .edu.cn 等主流邮箱）
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-aw-muted" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="aw-input h-9 w-full pl-9 pr-3 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={cooldown > 0 || sendingCode || !email.trim()}
                    onClick={handleSendCode}
                    className="aw-control inline-flex h-9 shrink-0 items-center gap-1.5 px-3 text-xs font-medium text-aw-accent disabled:opacity-50 tabular-nums"
                  >
                    <Send className="h-3 w-3" />
                    {sendingCode
                      ? '发送中...'
                      : cooldown > 0
                        ? `${cooldown}s 后重发`
                        : '发送验证码'}
                  </button>
                </div>
              </div>

              {/* 6 位邮箱验证码 */}
              <div>
                <label className="mb-1 block text-xs text-aw-muted">6 位邮箱验证码</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={emailCode}
                  onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder={USE_MOCK ? '点击上方发送，右下角会弹出本地测试码' : '输入邮件中收到的 6 位数字'}
                  className="aw-input h-9 w-full px-3 text-xs font-mono tracking-[0.25em]"
                />
              </div>
            </>
          )}

          {/* 密码 */}
          <div>
            <label className="mb-1 block text-xs text-aw-muted">密码</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-aw-muted" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? '至少 8 位，需含字母与数字' : '输入密码'}
                className="aw-input h-9 w-full pl-9 pr-3 text-xs"
              />
            </div>

            {mode === 'register' && password && (
              <div className="mt-1.5 space-y-1">
                <div className="grid grid-cols-3 gap-1.5">
                  {[1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className={`h-1 rounded-full ${
                        strength.score >= idx ? strength.color : 'bg-aw-sunken'
                      }`}
                    />
                  ))}
                </div>
                <div className="text-[11px] text-aw-muted">密码强度：{strength.label}</div>
              </div>
            )}
          </div>

          {mode === 'register' && (
            <div>
              <label className="mb-1 block text-xs text-aw-muted">确认密码</label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="再次输入密码"
                className="aw-input h-9 w-full px-3 text-xs"
              />
            </div>
          )}

          {/* Cloudflare Turnstile 人机校验 */}
          <TurnstileWidget onTokenChange={setTurnstileToken} />

          {errorMsg && <p className="text-xs text-aw-danger">{errorMsg}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="aw-sort-active w-full rounded-lg border border-aw-accent/50 py-2.5 text-sm font-bold text-white hover:brightness-110 disabled:opacity-50"
          >
            {submitting ? '提交中...' : mode === 'login' ? '立即登录' : '完成验证并注册'}
          </button>
        </form>

        {/* 防批量注册机制透明说明 */}
        <div className="rounded-lg border border-aw-border/30 bg-aw-sunken/60 p-3 text-[11px] text-aw-muted space-y-1">
          <div className="flex items-center gap-1.5 font-semibold text-aw-text">
            <ShieldCheck className="h-3.5 w-3.5 text-aw-success" />
            五层防随机邮箱批量注册保护
          </div>
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3 text-aw-accent" /> Turnstile 人机校验前置
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3 text-aw-accent" /> 主流可信邮箱后缀白名单
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3 text-aw-accent" /> 真实 IP 频控 + 全站发信熔断
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3 text-aw-accent" /> 6 位一次性码 & 60s 冷却
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
