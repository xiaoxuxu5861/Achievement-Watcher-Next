import { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: 'dark' | 'light' | 'auto';
          callback?: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        },
      ) => string;
      remove?: (widgetId: string) => void;
    };
  }
}

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || '';

/**
 * Cloudflare Turnstile 封装：
 * - 若未配置 VITE_TURNSTILE_SITE_KEY（本地开发模式），提供轻量占位勾选，不依赖外网脚本；
 * - 若已配置真实 Site Key（CF Pages 上线模式），自动按需加载官方 Turnstile Widget 并回传 token。
 */
export function TurnstileWidget({
  onTokenChange,
}: {
  onTokenChange: (token: string | null) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [localChecked, setLocalChecked] = useState(true);
  const [scriptError, setScriptError] = useState(false);

  useEffect(() => {
    if (!SITE_KEY) {
      onTokenChange(localChecked ? 'local_dev_turnstile_token' : null);
      return;
    }

    let widgetId: string | null = null;
    let cancelled = false;

    const mountWidget = () => {
      if (cancelled || !containerRef.current || !window.turnstile) return;
      containerRef.current.innerHTML = '';
      widgetId = window.turnstile.render(containerRef.current, {
        sitekey: SITE_KEY,
        theme: 'dark',
        callback: (token) => onTokenChange(token),
        'expired-callback': () => onTokenChange(null),
        'error-callback': () => onTokenChange(null),
      });
    };

    if (window.turnstile) {
      mountWidget();
    } else {
      const existing = document.querySelector<HTMLScriptElement>(
        'script[data-cf-turnstile="true"]',
      );
      if (existing) {
        existing.addEventListener('load', mountWidget, { once: true });
      } else {
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.dataset.cfTurnstile = 'true';
        script.onload = mountWidget;
        script.onerror = () => setScriptError(true);
        document.head.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
      if (widgetId && window.turnstile?.remove) {
        window.turnstile.remove(widgetId);
      }
    };
  }, [localChecked, onTokenChange]);

  if (!SITE_KEY) {
    return (
      <div className="rounded-md border border-aw-border/50 bg-aw-sunken/75 p-3">
        <div className="flex items-center justify-between text-xs">
          <label className="inline-flex cursor-pointer items-center gap-2 text-aw-text">
            <input
              type="checkbox"
              checked={localChecked}
              onChange={(e) => setLocalChecked(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#5fd49a]"
            />
            通过人机安全验证
          </label>
          <span className="inline-flex items-center gap-1 text-[11px] text-aw-accent">
            <ShieldCheck className="h-3.5 w-3.5" />
            Cloudflare Turnstile
          </span>
        </div>
        <p className="mt-1 text-[11px] text-aw-muted">
          本地离线占位校验；上线 Cloudflare Pages 后填写 VITE_TURNSTILE_SITE_KEY 即自动启用真实人机组件。
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-md border border-aw-border/50 bg-aw-sunken/75 p-3 space-y-1.5">
      <div ref={containerRef} />
      {scriptError && (
        <p className="text-[11px] text-aw-danger">
          无法加载 Cloudflare Turnstile 验证脚本，请检查网络连接。
        </p>
      )}
    </div>
  );
}
