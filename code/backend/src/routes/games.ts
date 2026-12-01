import { Router } from 'express';
import type { RowDataPacket } from 'mysql2';
import { db } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { loadUserByosConfig } from '../services/profileService.js';
import { AppError, ok } from '../utils/response.js';
import { getPlatformS4Config, signGetUrl } from '../utils/s3.js';

export const gamesRouter = Router();

async function getTrophiesByGame(userId: number, gameIds: number[]) {
  const map = new Map<number, { platinum: number; gold: number; silver: number; bronze: number }>();
  if (gameIds.length === 0) return map;

  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT ua.game_id, a.tier, COUNT(*) AS cnt
     FROM user_achievements ua
     JOIN achievements a ON a.id = ua.achievement_id
     WHERE ua.user_id = ? AND ua.unlocked = 1 AND ua.game_id IN (?)
     GROUP BY ua.game_id, a.tier`,
    [userId, gameIds],
  );

  for (const r of rows) {
    const gid = Number(r.game_id);
    const cur = map.get(gid) || { platinum: 0, gold: 0, silver: 0, bronze: 0 };
    const tier = String(r.tier) as keyof typeof cur;
    if (tier in cur) cur[tier] = Number(r.cnt);
    map.set(gid, cur);
  }
  return map;
}

/** GET /api/games */
gamesRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT g.id AS game_id, g.slug, g.title, g.english_title, g.platform, g.genre,
              g.release_year, g.cover_url, g.banner_url, g.accent_color, g.total_achievements,
              ug.playtime_hours, ug.unlocked_count, ug.completion_rate, ug.status,
              ug.has_platinum, ug.last_played_at
       FROM user_games ug
       JOIN games g ON g.id = ug.game_id
       WHERE ug.user_id = ?
       ORDER BY ug.last_played_at DESC, g.id ASC`,
      [userId],
    );

    const gameIds = rows.map((r) => Number(r.game_id));
    const trophyMap = await getTrophiesByGame(userId, gameIds);

    const items = rows.map((r) => ({
      id: String(r.slug),
      title: String(r.title),
      englishTitle: String(r.english_title),
      platform: String(r.platform),
      genre: String(r.genre),
      releaseYear: Number(r.release_year),
      playtimeHours: Number(r.playtime_hours || 0),
      unlockedCount: Number(r.unlocked_count || 0),
      totalCount: Number(r.total_achievements || 0),
      completionRate: Number(r.completion_rate || 0),
      status: String(r.status),
      hasPlatinum: Boolean(r.has_platinum),
      lastPlayedAt: r.last_played_at ? String(r.last_played_at).slice(0, 16) : '尚未开坑',
      coverUrl: String(r.cover_url || ''),
      bannerUrl: String(r.banner_url || r.cover_url || ''),
      accentColor: String(r.accent_color || '#6c91ff'),
      trophies: trophyMap.get(Number(r.game_id)) || {
        platinum: 0,
        gold: 0,
        silver: 0,
        bronze: 0,
      },
    }));

    ok(res, items);
  } catch (err) {
    next(err);
  }
});

/** GET /api/games/:slug */
gamesRouter.get('/:slug', requireAuth, async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    const slug = String(req.params.slug || '').trim();

    const [gameRows] = await db.query<RowDataPacket[]>(
      `SELECT g.*, ug.playtime_hours, ug.unlocked_count, ug.completion_rate,
              ug.status, ug.has_platinum, ug.last_played_at
       FROM games g
       LEFT JOIN user_games ug ON ug.game_id = g.id AND ug.user_id = ?
       WHERE g.slug = ? LIMIT 1`,
      [userId, slug],
    );
    const g = gameRows[0];
    if (!g) throw new AppError(404, 40401, '未找到该游戏记录');

    const gameId = Number(g.id);
    const trophyMap = await getTrophiesByGame(userId, [gameId]);

    // 1. 成就列表
    const [achRows] = await db.query<RowDataPacket[]>(
      `SELECT a.id, a.code, a.title, a.description, a.tier, a.rarity, a.is_hidden, a.progress_target,
              ua.unlocked, ua.progress_current, ua.unlocked_at,
              EXISTS(
                SELECT 1 FROM media_captures mc
                WHERE mc.user_id = ? AND mc.achievement_id = a.id
              ) AS has_capture
       FROM achievements a
       LEFT JOIN user_achievements ua ON ua.achievement_id = a.id AND ua.user_id = ?
       WHERE a.game_id = ?
       ORDER BY ua.unlocked DESC, a.rarity ASC`,
      [userId, userId, gameId],
    );

    // 2. 高光截图/短视频（按 storage_scope 自动选用户 BYOS 桶或平台桶签发短时效直链）
    const [capRows] = await db.query<RowDataPacket[]>(
      `SELECT mc.*, a.title AS ach_title
       FROM media_captures mc
       LEFT JOIN achievements a ON a.id = mc.achievement_id
       WHERE mc.user_id = ? AND mc.game_id = ?
       ORDER BY mc.captured_at DESC`,
      [userId, gameId],
    );

    const userByos = capRows.some((c) => c.storage_scope === 'USER_BYOS')
      ? await loadUserByosConfig(userId).catch(() => null)
      : null;

    const captures = await Promise.all(
      capRows.map(async (c) => {
        const isUserByos = c.storage_scope === 'USER_BYOS';
        const clientOnly = isUserByos && !userByos;
        let signedUrl = '';
        if (!clientOnly) {
          try {
            if (isUserByos && userByos) {
              signedUrl = await signGetUrl(userByos, String(c.s4_object_key), 900);
            } else if (c.storage_scope === 'PLATFORM_PUBLIC') {
              signedUrl = await signGetUrl(getPlatformS4Config(), String(c.s4_object_key), 900);
            }
          } catch {
            signedUrl = '';
          }
        }

        const sizeMb = (Number(c.file_size_bytes || 0) / (1024 * 1024)).toFixed(1);
        return {
          id: String(c.id),
          gameId: slug,
          achievementTitle: String(c.ach_title || g.title),
          type: c.media_type === 'clip' ? 'clip' : 'screenshot',
          hdr: Boolean(c.is_hdr),
          durationSec: c.duration_sec ? Number(c.duration_sec) : undefined,
          capturedAt: String(c.captured_at).slice(0, 16),
          resolution: String(c.resolution || '1920 × 1080'),
          sizeLabel: `${sizeMb} MB · ${isUserByos ? '个人 BYOS 私有桶' : '网站公共分享桶'}`,
          storageScope: isUserByos ? 'USER_BYOS' : 'PLATFORM_PUBLIC',
          clientOnly,
          previewUrl: clientOnly ? '' : signedUrl || String(g.banner_url || g.cover_url || ''),
          mediaUrl: clientOnly ? undefined : signedUrl || undefined,
          accentFrom: '#142236',
          accentTo: String(g.accent_color || '#6c91ff'),
          note: String(c.note || ''),
        };
      }),
    );

    // 3. 攻略列表
    const [guideRows] = await db.query<RowDataPacket[]>(
      `SELECT gg.*, u.nickname AS author_name
       FROM game_guides gg
       JOIN users u ON u.id = gg.author_id
       WHERE gg.game_id = ? AND gg.review_status = 'APPROVED'
       ORDER BY gg.likes_count DESC, gg.updated_at DESC`,
      [gameId],
    );

    const guides = guideRows.map((gr) => {
      let steps: string[] = [];
      try {
        steps = Array.isArray(gr.steps_json)
          ? gr.steps_json.map(String)
          : JSON.parse(String(gr.steps_json || '[]'));
      } catch {
        steps = [];
      }
      return {
        id: String(gr.id),
        gameId: slug,
        title: String(gr.title),
        author: String(gr.author_name),
        difficulty: String(gr.difficulty),
        updatedAt: String(gr.updated_at).slice(0, 10),
        likes: Number(gr.likes_count || 0),
        summary: String(gr.summary),
        steps,
      };
    });

    ok(res, {
      id: slug,
      title: String(g.title),
      englishTitle: String(g.english_title),
      platform: String(g.platform),
      genre: String(g.genre),
      releaseYear: Number(g.release_year),
      playtimeHours: Number(g.playtime_hours || 0),
      unlockedCount: Number(g.unlocked_count || 0),
      totalCount: Number(g.total_achievements || 0),
      completionRate: Number(g.completion_rate || 0),
      status: String(g.status || 'unplayed'),
      hasPlatinum: Boolean(g.has_platinum),
      lastPlayedAt: g.last_played_at ? String(g.last_played_at).slice(0, 16) : '尚未开坑',
      coverUrl: String(g.cover_url || ''),
      bannerUrl: String(g.banner_url || g.cover_url || ''),
      accentColor: String(g.accent_color || '#6c91ff'),
      description: String(g.description || ''),
      trophies: trophyMap.get(gameId) || { platinum: 0, gold: 0, silver: 0, bronze: 0 },
      achievements: achRows.map((a) => ({
        id: String(a.id),
        gameId: slug,
        title: String(a.title),
        description: String(a.description),
        tier: String(a.tier),
        rarity: Number(a.rarity || 0),
        unlocked: Boolean(a.unlocked),
        unlockedAt: a.unlocked_at ? String(a.unlocked_at).slice(0, 16) : undefined,
        hidden: Boolean(a.is_hidden),
        hasCapture: Boolean(a.has_capture),
        progressCurrent: a.progress_current != null ? Number(a.progress_current) : undefined,
        progressTarget: a.progress_target != null ? Number(a.progress_target) : undefined,
      })),
      captures,
      guides,
    });
  } catch (err) {
    next(err);
  }
});
