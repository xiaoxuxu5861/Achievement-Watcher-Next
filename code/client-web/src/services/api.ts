import {
  INITIAL_COMMUNITY_POSTS,
  INITIAL_GAME_DETAILS,
  INITIAL_USER_PROFILE,
  makeGameArt,
} from '../data/mockData';
import type {
  AuthSession,
  CommunityComment,
  CommunityPost,
  GameDetail,
  GameItem,
  PostTag,
  StorageProvider,
  UserProfile,
  UserStorageConfig,
} from '../types';

export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080').replace(
  /\/$/,
  '',
);

const TOKEN_STORAGE_KEY = 'aw_next_jwt_token';

// 内存态 Mock 数据库，保证本地开发期间点赞、发帖、评论、重置 Sync Token 等交互实时生效
let mockUser: UserProfile = structuredClone(INITIAL_USER_PROFILE);
let mockPosts: CommunityPost[] = structuredClone(INITIAL_COMMUNITY_POSTS);
const mockGames: GameDetail[] = structuredClone(INITIAL_GAME_DETAILS);
let mockStorageConfig: UserStorageConfig = {
  configured: false,
  consentSaveToServer: false,
  provider: 'bitiful',
  endpoint: 'https://s3.bitiful.net',
  region: 'cn-east-1',
  bucket: '',
  accessKeyId: '',
  hasSecretKey: false,
  forcePathStyle: false,
  status: 'UNVERIFIED',
};

function delay(ms = 160): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取本地图片失败'));
    reader.readAsDataURL(file);
  });
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new Error(`无法连接后端服务（${API_BASE_URL}），请确认服务已启动或切换本地 Mock 模式`);
  }

  const rawText = await res.text().catch(() => '');
  let parsed: { code?: number; message?: string; data?: T } | null = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    if (res.status === 401) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
    throw new Error(parsed?.message || rawText || `请求失败（HTTP ${res.status}）`);
  }

  if (parsed && typeof parsed.code === 'number' && parsed.code !== 0) {
    throw new Error(parsed.message || `业务请求失败（错误码 ${parsed.code}）`);
  }

  return (parsed && parsed.data !== undefined ? parsed.data : parsed) as T;
}

export async function fetchUserProfile(): Promise<UserProfile> {
  if (USE_MOCK) {
    await delay(100);
    return structuredClone(mockUser);
  }
  return request<UserProfile>('/api/user/profile');
}

export async function fetchGames(): Promise<GameItem[]> {
  if (USE_MOCK) {
    await delay(120);
    return mockGames.map(
      ({ description: _d, achievements: _a, captures: _c, guides: _g, ...summary }) =>
        structuredClone(summary),
    );
  }
  return request<GameItem[]>('/api/games');
}

export async function fetchGameDetail(gameId: string): Promise<GameDetail | null> {
  if (USE_MOCK) {
    await delay(120);
    const found = mockGames.find((g) => g.id === gameId);
    if (!found) return null;
    const cloned = structuredClone(found);
    // 在本地 Mock 模式下也真实模拟「未托管个人桶 → 私有高光仅客户端可看，已分享至网站桶的可公开查看」
    cloned.captures = cloned.captures.map((cap, idx) => {
      const scope = cap.storageScope || (idx === 0 ? 'PLATFORM_PUBLIC' : 'USER_BYOS');
      const clientOnly = scope === 'USER_BYOS' && !mockStorageConfig.consentSaveToServer;
      return {
        ...cap,
        storageScope: scope,
        clientOnly,
      };
    });
    return cloned;
  }
  return request<GameDetail>(`/api/games/${encodeURIComponent(gameId)}`);
}

export async function fetchCommunityPosts(): Promise<CommunityPost[]> {
  if (USE_MOCK) {
    await delay(120);
    return structuredClone(mockPosts);
  }
  return request<CommunityPost[]>('/api/community/posts');
}

export interface UploadedMediaResult {
  objectKey: string;
  previewUrl: string;
}

/**
 * 缤纷云 S4 预签名直传封装：
 * - 真实模式：先向后端 POST /api/media/presign-upload 申请短时效 PUT 预签名 URL，再由浏览器直传 S4；
 * - Mock 模式：直接读取本地文件为 DataURL 用于即时预览。
 */
export async function uploadCommunityImage(file: File): Promise<UploadedMediaResult> {
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('单张图片不能超过 10 MB');
  }

  if (USE_MOCK) {
    await delay(180);
    const previewUrl = await readFileAsDataUrl(file);
    return {
      objectKey: `mock/community/${Date.now()}-${file.name}`,
      previewUrl,
    };
  }

  const presign = await request<{
    objectKey: string;
    uploadUrl: string;
    previewUrl: string;
  }>('/api/media/presign-upload', {
    method: 'POST',
    body: JSON.stringify({
      scene: 'community',
      fileName: file.name,
      contentType: file.type || 'application/octet-stream',
      size: file.size,
    }),
  });

  const putRes = await fetch(presign.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type || 'application/octet-stream' },
    body: file,
  });

  if (!putRes.ok) {
    throw new Error(`图片直传缤纷云 S4 失败（HTTP ${putRes.status}）`);
  }

  return {
    objectKey: presign.objectKey,
    previewUrl: presign.previewUrl,
  };
}

export async function createCommunityPost(input: {
  gameId: string;
  tag: PostTag;
  content: string;
  attachHighlight?: boolean;
  mediaObjectKey?: string;
  mediaPreviewUrl?: string;
}): Promise<CommunityPost> {
  if (USE_MOCK) {
    await delay(180);
    const game = mockGames.find((g) => g.id === input.gameId) ?? mockGames[0];
    const unlockedAch = game.achievements.find((a) => a.unlocked);
    const resolvedPreview =
      input.mediaPreviewUrl ||
      (input.attachHighlight
        ? makeGameArt(
            `${game.title} · 玩家高光`,
            `${game.platform} · 同步自 AW Next`,
            '#1e1b4b',
            game.accentColor,
          )
        : undefined);

    const newPost: CommunityPost = {
      id: `post-${Date.now()}`,
      author: mockUser.nickname,
      authorTitle: mockUser.title,
      avatarText: mockUser.avatarText,
      tag: input.tag,
      gameId: game.id,
      gameTitle: game.title,
      platform: game.platform,
      achievementBadge: unlockedAch
        ? {
            title: unlockedAch.title,
            tier: unlockedAch.tier,
            rarity: unlockedAch.rarity,
          }
        : undefined,
      content: input.content.trim(),
      mediaPreviewUrl: resolvedPreview,
      mediaType: resolvedPreview ? 'screenshot' : undefined,
      createdAt: '刚刚',
      likes: 1,
      likedByMe: true,
      comments: [],
    };
    mockPosts = [newPost, ...mockPosts];
    return structuredClone(newPost);
  }

  return request<CommunityPost>('/api/community/posts', {
    method: 'POST',
    body: JSON.stringify({
      gameId: input.gameId,
      tag: input.tag,
      content: input.content.trim(),
      mediaObjectKey: input.mediaObjectKey,
    }),
  });
}

export async function toggleCommunityPostLike(postId: string): Promise<CommunityPost> {
  if (USE_MOCK) {
    await delay(80);
    const target = mockPosts.find((p) => p.id === postId);
    if (!target) throw new Error('动态不存在');
    target.likedByMe = !target.likedByMe;
    target.likes += target.likedByMe ? 1 : -1;
    return structuredClone(target);
  }
  return request<CommunityPost>(`/api/community/posts/${encodeURIComponent(postId)}/like`, {
    method: 'POST',
  });
}

export async function addCommunityComment(
  postId: string,
  content: string,
): Promise<CommunityComment> {
  if (USE_MOCK) {
    await delay(100);
    const target = mockPosts.find((p) => p.id === postId);
    if (!target) throw new Error('动态不存在');
    const comment: CommunityComment = {
      id: `c-${Date.now()}`,
      author: mockUser.nickname,
      avatarText: mockUser.avatarText,
      content: content.trim(),
      createdAt: '刚刚',
    };
    target.comments.push(comment);
    return structuredClone(comment);
  }
  return request<CommunityComment>(`/api/community/posts/${encodeURIComponent(postId)}/comments`, {
    method: 'POST',
    body: JSON.stringify({ content }),
  });
}

export async function resetUserSyncToken(): Promise<{ syncToken: string; updatedAt: string }> {
  if (USE_MOCK) {
    await delay(180);
    const randomHex = Array.from({ length: 32 }, () =>
      Math.floor(Math.random() * 16).toString(16),
    ).join('');
    mockUser.syncToken = `aw_sync_live_${randomHex}`;
    mockUser.lastSyncAt = new Date().toLocaleString('zh-CN', { hour12: false });
    return { syncToken: mockUser.syncToken, updatedAt: mockUser.lastSyncAt };
  }
  return request<{ syncToken: string; updatedAt: string }>('/api/user/sync-token/reset', {
    method: 'POST',
  });
}

export async function loginAccount(payload: {
  username: string;
  password: string;
  turnstileToken?: string;
}): Promise<AuthSession> {
  if (USE_MOCK) {
    await delay(200);
    mockUser = {
      ...mockUser,
      username: payload.username.trim() || mockUser.username,
    };
    const token = `mock_jwt_${Date.now()}`;
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
    return { token, user: structuredClone(mockUser) };
  }
  const session = await request<AuthSession>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  localStorage.setItem(TOKEN_STORAGE_KEY, session.token);
  return session;
}

let mockEmailCodeMap: Record<string, string> = {};

export async function sendRegisterEmailCode(payload: {
  email: string;
  turnstileToken: string;
}): Promise<{ cooldownSec: number; expiresInSec: number; devMockCode?: string }> {
  if (USE_MOCK) {
    await delay(260);
    const code = String(Math.floor(100000 + Math.random() * 900000));
    mockEmailCodeMap[payload.email.trim().toLowerCase()] = code;
    return { cooldownSec: 60, expiresInSec: 300, devMockCode: code };
  }
  return request<{ cooldownSec: number; expiresInSec: number }>('/api/auth/send-email-code', {
    method: 'POST',
    body: JSON.stringify({
      email: payload.email.trim().toLowerCase(),
      scene: 'register',
      turnstileToken: payload.turnstileToken,
    }),
  });
}

export async function registerAccount(payload: {
  username: string;
  email: string;
  emailCode: string;
  nickname: string;
  password: string;
  turnstileToken?: string;
}): Promise<AuthSession> {
  if (USE_MOCK) {
    await delay(240);
    const key = payload.email.trim().toLowerCase();
    const expected = mockEmailCodeMap[key];
    if (!expected || payload.emailCode.trim() !== expected) {
      throw new Error('邮箱验证码不正确或已过期，请先点击「发送验证码」');
    }
    delete mockEmailCodeMap[key];
    mockUser = {
      ...mockUser,
      username: payload.username.trim() || 'new_player',
      nickname: payload.nickname.trim() || 'Player',
      avatarText: (payload.nickname.trim() || 'P').slice(0, 1),
    };
    const token = `mock_jwt_${Date.now()}`;
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
    return { token, user: structuredClone(mockUser) };
  }
  const session = await request<AuthSession>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  localStorage.setItem(TOKEN_STORAGE_KEY, session.token);
  return session;
}

export function logoutAccount(): void {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

/**
 * 双桶分层架构 - 个人私有 S3 存储桶（BYOS）配置接口
 * 个人成就截图/录屏存用户自己桶；仅公开分享到社区广场时由后端复制一份到平台分享桶
 */
export async function fetchUserStorageConfig(): Promise<UserStorageConfig> {
  if (USE_MOCK) {
    await delay(100);
    return structuredClone(mockStorageConfig);
  }
  return request<UserStorageConfig>('/api/user/storage-config');
}

export async function saveUserStorageConfig(payload: {
  consentSaveToServer: boolean;
  provider: StorageProvider;
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey?: string;
  forcePathStyle: boolean;
}): Promise<UserStorageConfig> {
  if (!payload.consentSaveToServer) {
    throw new Error('请先勾选同意将个人桶配置加密保存至服务器');
  }
  if (USE_MOCK) {
    await delay(180);
    mockStorageConfig = {
      configured: true,
      consentSaveToServer: true,
      provider: payload.provider,
      endpoint: payload.endpoint.trim(),
      region: payload.region.trim(),
      bucket: payload.bucket.trim(),
      accessKeyId: payload.accessKeyId.trim(),
      hasSecretKey: Boolean(payload.secretAccessKey?.trim() || mockStorageConfig.hasSecretKey),
      forcePathStyle: payload.forcePathStyle,
      status: 'UNVERIFIED',
      lastTestedAt: mockStorageConfig.lastTestedAt,
    };
    return structuredClone(mockStorageConfig);
  }
  return request<UserStorageConfig>('/api/user/storage-config', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function revokeUserStorageConfig(): Promise<UserStorageConfig> {
  if (USE_MOCK) {
    await delay(160);
    mockStorageConfig = {
      configured: false,
      consentSaveToServer: false,
      provider: 'bitiful',
      endpoint: 'https://s3.bitiful.net',
      region: 'cn-east-1',
      bucket: '',
      accessKeyId: '',
      hasSecretKey: false,
      forcePathStyle: false,
      status: 'UNVERIFIED',
    };
    return structuredClone(mockStorageConfig);
  }
  return request<UserStorageConfig>('/api/user/storage-config', {
    method: 'DELETE',
  });
}

export async function testUserStorageConfig(): Promise<{
  ok: boolean;
  latencyMs: number;
  message: string;
  testedAt: string;
}> {
  if (USE_MOCK) {
    await delay(320);
    const testedAt = new Date().toLocaleString('zh-CN', { hour12: false });
    mockStorageConfig.status = 'VERIFIED';
    mockStorageConfig.lastTestedAt = testedAt;
    return {
      ok: true,
      latencyMs: 86,
      message: `已通过 PUT/GET 预签名校验（桶：${mockStorageConfig.bucket}）`,
      testedAt,
    };
  }
  return request<{ ok: boolean; latencyMs: number; message: string; testedAt: string }>(
    '/api/user/storage-config/test',
    { method: 'POST' },
  );
}
