import { useState } from 'react';
import { Gamepad2, Trophy } from 'lucide-react';
import type { Platform, TrophyTier } from '../types';

const TROPHY_STYLE: Record<TrophyTier, { label: string; color: string; ring: string }> = {
  platinum: {
    label: '白金',
    color: 'text-[var(--trophy-platinum)]',
    ring: 'border-[#7fd3f7]/45 bg-[#7fd3f7]/10',
  },
  gold: {
    label: '金杯',
    color: 'text-[var(--trophy-gold)]',
    ring: 'border-[#ffd700]/40 bg-[#ffd700]/10',
  },
  silver: {
    label: '银杯',
    color: 'text-[var(--trophy-silver)]',
    ring: 'border-[#d3d8de]/35 bg-[#d3d8de]/10',
  },
  bronze: {
    label: '铜杯',
    color: 'text-[var(--trophy-bronze)]',
    ring: 'border-[#c7713f]/40 bg-[#c7713f]/10',
  },
};

export function TrophyBadge({
  tier,
  rarity,
  compact = false,
}: {
  tier: TrophyTier;
  rarity?: number;
  compact?: boolean;
}) {
  const meta = TROPHY_STYLE[tier];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${meta.ring} ${meta.color}`}
    >
      <Trophy className="h-3 w-3 shrink-0 fill-current" />
      {!compact && <span>{meta.label}</span>}
      {rarity !== undefined && <span>{rarity.toFixed(1)}%</span>}
    </span>
  );
}

const PLATFORM_ICON_SRC: Partial<Record<Platform, string>> = {
  Steam: '/icons/steam.png',
  PlayStation: '/icons/playstation.svg',
  Xbox: '/icons/xbox.svg',
  GOG: '/icons/gog.svg',
  Epic: '/icons/epic.svg',
  Ubisoft: '/icons/ubisoft.svg',
  EA: '/icons/ea.svg',
};

/**
 * 直接使用原版 AW Next 的官方平台图标（app/resources/img/）
 */
export function PlatformBadge({
  platform,
  minimal = false,
  iconOnly = false,
}: {
  platform: Platform;
  minimal?: boolean;
  iconOnly?: boolean;
}) {
  const src = PLATFORM_ICON_SRC[platform];
  const label = platform === 'Emulator' ? '模拟器' : platform;

  const iconEl = src ? (
    <img
      src={src}
      alt={label}
      title={label}
      className={`h-4 w-4 object-contain opacity-90 ${
        platform === 'Ubisoft' || platform === 'Epic' || platform === 'GOG' || platform === 'EA'
          ? 'brightness-125'
          : ''
      }`}
    />
  ) : (
    <span title="主机模拟器 / 本地存档" className="inline-flex text-rose-400">
      <Gamepad2 className="h-4 w-4" />
    </span>
  );

  if (iconOnly) {
    return <span className="inline-flex items-center shrink-0">{iconEl}</span>;
  }

  if (minimal) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-aw-muted">
        {iconEl}
        <span>{label}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-aw-border/45 bg-aw-sunken/70 px-2 py-0.5 text-xs font-medium text-aw-text">
      {iconEl}
      <span>{label}</span>
    </span>
  );
}

/**
 * 智能游戏封面组件：优先加载真实 Steam 460x215 封面，若处于无网/受限网络则自动无缝回退到离线艺术图
 */
export function GameCoverImg({
  src,
  fallbackSrc,
  alt,
  className = '',
}: {
  src: string;
  fallbackSrc?: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const effectiveSrc = failed && fallbackSrc ? fallbackSrc : src;

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      loading="lazy"
      onError={() => {
        if (!failed && fallbackSrc) setFailed(true);
      }}
      className={className}
    />
  );
}
