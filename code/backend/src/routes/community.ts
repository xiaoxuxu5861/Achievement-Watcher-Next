import crypto from 'node:crypto';
import path from 'node:path';
import { Router } from 'express';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { db } from '../config/db.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { loadUserByosConfig } from '../services/profileService.js';
import { AppError, ok } from '../utils/response.js';
import { copyObjectBetweenBuckets, getPlatformS4Config, signGetUrl } from '../utils/s3.js';

export const communityRouter = Router();

const VALID_TAGS = new Set(['白金晒单', '高难攻略', '高光时刻', '心得交流']);

async function hydratePosts(postRows: RowDataPacket[], viewerUserId?: number) {
  if (postRows.length === 0) return [];
  const postIds = postRows.map((p) => Number(p.id));

  const [commentRows] = await db.query<RowDataPacket[]>(
    `SELECT c.id, c.post_id, c.content, c.created_at, u.nickname
     FROM community_comments c
     JOIN users u ON u.id = c.author_id
     WHERE c.post_id IN (?) AND c.review_status = 'APPROVED'
     ORDER BY c.created_at ASC`,
    [postIds],
  );

  const likedSet = new Set<number>();
  if (viewerUserId) {
    const [likeRows] = await db.query<RowDataPacket[]>(
      'SELECT post_id FROM community_post_likes WHERE user_id = ? AND post_id IN (?)',
      [viewerUserId, postIds],
    );
    for (const lr of likeRows) likedSet.add(Number(lr.post_id));
  }

  let platformCfg: ReturnType<typeof getPlatformS4Config> | null = null;
  try {
    platformCfg = getPlatformS4Config();
  } catch {
    platformCfg = null;
  }

  return Promise.all(
    postRows.map(async (p) => {
      const pid = Number(p.id);
      const authorName = String(p.author_name || 'Player');
      let mediaPreviewUrl: string | undefined;
      if (p.s4_object_key && platformCfg) {
        try {
          mediaPreviewUrl = await signGetUrl(platformCfg, String(p.s4_object_key), 900);
        } catch {
          mediaPreviewUrl = undefined;
        }
      }

      return {
        id: String(pid),
        author: authorName,
        authorTitle: String(p.author_title || '成就猎人'),
        avatarText: authorName.slice(0, 1).toUpperCase(),
        tag: String(p.tag),
        gameId: String(p.game_slug),
        gameTitle: String(p.game_title),
        platform: String(p.platform),
        achievementBadge: p.ach_title
          ? {
              title: String(p.ach_title),
              tier: String(p.ach_tier),
              rarity: Number(p.ach_rarity || 0),
            }
          : undefined,
        content: String(p.content),
        mediaPreviewUrl,
        mediaType: p.media_type ? String(p.media_type) : undefined,
        createdAt: String(p.created_at).slice(0, 16),
        likes: Number(p.likes_count || 0),
        likedByMe: likedSet.has(pid),
        comments: commentRows
          .filter((c) => Number(c.post_id) === pid)
          .map((c) => {
            const cname = String(c.nickname || '玩家');
            return {
              id: String(c.id),
              author: cname,
              avatarText: cname.slice(0, 1).toUpperCase(),
              content: String(c.content),
              createdAt: String(c.created_at).slice(0, 16),
            };
          }),
      };
    }),
  );
}

/** GET /api/community/posts (未登录游客也可公开浏览) */
communityRouter.get('/posts', optionalAuth, async (req, res, next) => {
  try {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT cp.*, u.nickname AS author_name, u.title AS author_title,
              g.slug AS game_slug, g.title AS game_title, g.platform,
              a.title AS ach_title, a.tier AS ach_tier, a.rarity AS ach_rarity
       FROM community_posts cp
       JOIN users u ON u.id = cp.author_id
       JOIN games g ON g.id = cp.game_id
       LEFT JOIN achievements a ON a.id = cp.achievement_id
       WHERE cp.review_status = 'APPROVED'
       ORDER BY cp.created_at DESC
       LIMIT 50`,
    );
    const hydrated = await hydratePosts(rows, req.auth?.userId);
    ok(res, hydrated);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/community/posts
 * 支持直接传 mediaObjectKey（已直传平台桶），或传 sourceCaptureId（从用户 BYOS 个人桶复制一份到平台分享桶）
 */
communityRouter.post('/posts', requireAuth, async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    const gameSlug = String(req.body?.gameId || '').trim();
    const tag = String(req.body?.tag || '心得交流');
    const content = String(req.body?.content || '').trim();
    let mediaObjectKey = req.body?.mediaObjectKey ? String(req.body.mediaObjectKey).trim() : null;
    const sourceCaptureId = req.body?.sourceCaptureId ? Number(req.body.sourceCaptureId) : null;

    if (!content) throw new AppError(400, 40001, '动态内容不能为空');
    if (!VALID_TAGS.has(tag)) throw new AppError(400, 40001, '无效的动态标签');

    const [gameRows] = await db.query<RowDataPacket[]>(
      'SELECT id FROM games WHERE slug = ? LIMIT 1',
      [gameSlug],
    );
    const game = gameRows[0];
    if (!game) throw new AppError(404, 40401, '关联的游戏不存在');
    const gameId = Number(game.id);

    let mediaType: 'screenshot' | 'clip' | null = mediaObjectKey ? 'screenshot' : null;
    let achievementId: number | null = null;

    // 若指定了个人高光抓拍 ID，则跨桶复制一份副本到平台缤纷云 S4 分享桶
    if (sourceCaptureId) {
      const [capRows] = await db.query<RowDataPacket[]>(
        'SELECT * FROM media_captures WHERE id = ? AND user_id = ? LIMIT 1',
        [sourceCaptureId, userId],
      );
      const cap = capRows[0];
      if (!cap) throw new AppError(404, 40402, '未找到要分享的个人高光记录');
      achievementId = cap.achievement_id ? Number(cap.achievement_id) : null;
      mediaType = cap.media_type === 'clip' ? 'clip' : 'screenshot';

      if (cap.storage_scope === 'USER_BYOS') {
        const userCfg = await loadUserByosConfig(userId);
        if (!userCfg) throw new AppError(400, 40009, '请先配置个人存储桶后再分享该高光');
        const platformCfg = getPlatformS4Config();
        const ext = path.extname(String(cap.s4_object_key)) || '.webp';
        const dstKey = `community/shared/u${userId}/${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
        await copyObjectBetweenBuckets(userCfg, String(cap.s4_object_key), platformCfg, dstKey);
        mediaObjectKey = dstKey;
      } else {
        mediaObjectKey = String(cap.s4_object_key);
      }
    }

    const [insertRes] = await db.query<ResultSetHeader>(
      `INSERT INTO community_posts
         (author_id, game_id, achievement_id, source_capture_id, tag, content, media_type, storage_scope, s4_object_key, likes_count, review_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'PLATFORM_PUBLIC', ?, 0, 'APPROVED')`,
      [userId, gameId, achievementId, sourceCaptureId, tag, content, mediaType, mediaObjectKey],
    );

    const [createdRows] = await db.query<RowDataPacket[]>(
      `SELECT cp.*, u.nickname AS author_name, u.title AS author_title,
              g.slug AS game_slug, g.title AS game_title, g.platform,
              a.title AS ach_title, a.tier AS ach_tier, a.rarity AS ach_rarity
       FROM community_posts cp
       JOIN users u ON u.id = cp.author_id
       JOIN games g ON g.id = cp.game_id
       LEFT JOIN achievements a ON a.id = cp.achievement_id
       WHERE cp.id = ? LIMIT 1`,
      [insertRes.insertId],
    );

    const [hydrated] = await hydratePosts(createdRows, userId);
    ok(res, hydrated, '发布成功');
  } catch (err) {
    next(err);
  }
});

/** POST /api/community/posts/:postId/like */
communityRouter.post('/posts/:postId/like', requireAuth, async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    const postId = Number(req.params.postId);
    if (!Number.isFinite(postId)) throw new AppError(400, 40001, '无效的动态 ID');

    const [existing] = await db.query<RowDataPacket[]>(
      'SELECT id FROM community_post_likes WHERE post_id = ? AND user_id = ? LIMIT 1',
      [postId, userId],
    );

    if (existing.length > 0) {
      await db.query('DELETE FROM community_post_likes WHERE id = ?', [existing[0].id]);
      await db.query(
        'UPDATE community_posts SET likes_count = GREATEST(likes_count - 1, 0) WHERE id = ?',
        [postId],
      );
    } else {
      await db.query('INSERT INTO community_post_likes (post_id, user_id) VALUES (?, ?)', [
        postId,
        userId,
      ]);
      await db.query('UPDATE community_posts SET likes_count = likes_count + 1 WHERE id = ?', [
        postId,
      ]);
    }

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT cp.*, u.nickname AS author_name, u.title AS author_title,
              g.slug AS game_slug, g.title AS game_title, g.platform,
              a.title AS ach_title, a.tier AS ach_tier, a.rarity AS ach_rarity
       FROM community_posts cp
       JOIN users u ON u.id = cp.author_id
       JOIN games g ON g.id = cp.game_id
       LEFT JOIN achievements a ON a.id = cp.achievement_id
       WHERE cp.id = ? LIMIT 1`,
      [postId],
    );
    if (rows.length === 0) throw new AppError(404, 40401, '动态不存在');
    const [hydrated] = await hydratePosts(rows, userId);
    ok(res, hydrated);
  } catch (err) {
    next(err);
  }
});

/** POST /api/community/posts/:postId/comments */
communityRouter.post('/posts/:postId/comments', requireAuth, async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    const postId = Number(req.params.postId);
    const content = String(req.body?.content || '').trim();
    if (!Number.isFinite(postId) || !content) {
      throw new AppError(400, 40001, '评论内容不能为空');
    }

    const [insertRes] = await db.query<ResultSetHeader>(
      `INSERT INTO community_comments (post_id, author_id, content, review_status)
       VALUES (?, ?, ?, 'APPROVED')`,
      [postId, userId, content.slice(0, 600)],
    );

    const [uRows] = await db.query<RowDataPacket[]>(
      'SELECT nickname FROM users WHERE id = ? LIMIT 1',
      [userId],
    );
    const author = String(uRows[0]?.nickname || req.auth!.username);
    ok(res, {
      id: String(insertRes.insertId),
      author,
      avatarText: author.slice(0, 1).toUpperCase(),
      content: content.slice(0, 600),
      createdAt: '刚刚',
    });
  } catch (err) {
    next(err);
  }
});
