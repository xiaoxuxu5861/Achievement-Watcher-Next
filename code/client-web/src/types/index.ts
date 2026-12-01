export type Platform =
  | 'Steam'
  | 'PlayStation'
  | 'Xbox'
  | 'GOG'
  | 'Epic'
  | 'Ubisoft'
  | 'EA'
  | 'Emulator';

export type TrophyTier = 'platinum' | 'gold' | 'silver' | 'bronze';

export type GameStatus = 'completed' | 'in_progress' | 'unplayed';

export interface TrophyCounts {
  platinum: number;
  gold: number;
  silver: number;
  bronze: number;
}

export interface TrendPoint {
  month: string;
  hours: number;
  unlocks: number;
  completionRate: number;
}

export interface UserProfile {
  id: string;
  username: string;
  nickname: string;
  title: string;
  avatarText: string;
  level: number;
  xpPercent: number;
  bio: string;
  totalGames: number;
  completedGames: number;
  totalHours: number;
  avgCompletionRate: number;
  trophies: TrophyCounts;
  syncToken: string;
  lastSyncAt: string;
  connectedPlatforms: Platform[];
  monthlyTrend: TrendPoint[];
}

export interface AchievementItem {
  id: string;
  gameId: string;
  title: string;
  description: string;
  tier: TrophyTier;
  rarity: number; // 全球解锁率百分比，例如 4.2 表示 4.2%
  unlocked: boolean;
  unlockedAt?: string;
  hidden?: boolean;
  hasCapture?: boolean;
  progressCurrent?: number;
  progressTarget?: number;
}

export interface MediaCapture {
  id: string;
  gameId: string;
  achievementTitle: string;
  type: 'screenshot' | 'clip';
  hdr?: boolean;
  durationSec?: number;
  capturedAt: string;
  resolution: string;
  sizeLabel: string;
  /** USER_BYOS = 存个人私有桶；PLATFORM_PUBLIC = 已公开转存至网站分享桶 */
  storageScope?: 'USER_BYOS' | 'PLATFORM_PUBLIC';
  /** 用户未同意将个人桶配置托管至服务器时，私有媒体标记为仅客户端可查看 */
  clientOnly?: boolean;
  previewUrl: string;
  /** 缤纷云 S4 预签名直链（截图原图或 MP4 短视频流地址） */
  mediaUrl?: string;
  accentFrom: string;
  accentTo: string;
  note: string;
}

export interface GuideItem {
  id: string;
  gameId: string;
  title: string;
  author: string;
  difficulty: '新手友好' | '进阶技巧' | '硬核全收集';
  updatedAt: string;
  likes: number;
  summary: string;
  steps: string[];
}

export interface GameItem {
  id: string;
  title: string;
  englishTitle: string;
  platform: Platform;
  genre: string;
  releaseYear: number;
  playtimeHours: number;
  unlockedCount: number;
  totalCount: number;
  completionRate: number;
  status: GameStatus;
  hasPlatinum: boolean;
  lastPlayedAt: string;
  coverUrl: string;
  fallbackCoverUrl?: string;
  bannerUrl: string;
  accentColor: string;
  trophies: TrophyCounts;
}

export interface GameDetail extends GameItem {
  description: string;
  achievements: AchievementItem[];
  captures: MediaCapture[];
  guides: GuideItem[];
}

export type PostTag = '白金晒单' | '高难攻略' | '高光时刻' | '心得交流';

export interface CommunityComment {
  id: string;
  author: string;
  avatarText: string;
  content: string;
  createdAt: string;
}

export interface CommunityPost {
  id: string;
  author: string;
  authorTitle: string;
  avatarText: string;
  tag: PostTag;
  gameId: string;
  gameTitle: string;
  platform: Platform;
  achievementBadge?: {
    title: string;
    tier: TrophyTier;
    rarity: number;
  };
  content: string;
  mediaPreviewUrl?: string;
  mediaType?: 'screenshot' | 'clip';
  createdAt: string;
  likes: number;
  likedByMe: boolean;
  comments: CommunityComment[];
}

export interface AuthSession {
  token: string;
  user: UserProfile;
}

export type StorageProvider =
  | 'bitiful'
  | 'cloudflare_r2'
  | 'aliyun_oss'
  | 'tencent_cos'
  | 'custom_s3';

export interface UserStorageConfig {
  configured: boolean;
  /** 是否明确同意将个人存储桶配置加密托管到服务器，用于网页端随时预览私有高光 */
  consentSaveToServer: boolean;
  provider: StorageProvider;
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  /** 仅保存/修改时提交，查询接口永不回显明文 SecretKey */
  hasSecretKey: boolean;
  forcePathStyle: boolean;
  status: 'VERIFIED' | 'UNVERIFIED' | 'ERROR';
  lastTestedAt?: string;
}
