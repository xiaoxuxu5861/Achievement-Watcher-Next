import { Router } from 'express';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { db } from '../config/db.js';
import { requireSyncOrJwt } from '../middleware/auth.js';
import { AppError, ok } from '../utils/response.js';

export const syncRouter = Router();

interface IncomingAchievement {
  code: string;
  title: string;
  description?: string;
  tier?: 'platinum' | 'gold' | 'silver' | 'bronze';
  rarity?: number;
  unlocked: boolean;
  unlockedAt?: string;
  progressCurrent?: number;
  progressTarget?: number;
  captureObjectKey?: string;
  captureType?: 'screenshot' | 'clip';
}

interface IncomingGame {
  slug: string;
  externalAppId?: string;
  title: string;
  englishTitle?: string;
  platform: string;
  playtimeHours?: number;
  coverUrl?: string;
  totalAchievements?: number;
  achievements?: IncomingAchievement[];
}

/** POST /api/sync/report (PC 端 AW Next 全量/增量同步上报，Header: X-Sync-Token) */
syncRouter.post('/report', requireSyncOrJwt, async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    const clientVersion = String(req.body?.clientVersion || 'aw-next-client').slice(0, 64);
    const games = req.body?.games as IncomingGame[] | undefined;

    if (!Array.isArray(games) || games.length === 0) {
      throw new AppError(400, 40001, 'games 数组不能为空');
    }

    let syncedAchievements = 0;

    for (const g of games) {
      if (!g.slug || !g.title || !g.platform) continue;
      const totalAch = Number(g.totalAchievements || g.achievements?.length || 0);

      // 1. Upsert 游戏元数据
      await db.query(
        `INSERT INTO games (slug, external_app_id, title, english_title, platform, cover_url, banner_url, total_achievements)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           title = VALUES(title),
           cover_url = COALESCE(VALUES(cover_url), cover_url),
           total_achievements = GREATEST(total_achievements, VALUES(total_achievements))`,
        [
          g.slug,
          g.externalAppId || null,
          g.title,
          g.englishTitle || g.title,
          g.platform,
          g.coverUrl || null,
          g.coverUrl || null,
          totalAch,
        ],
      );

      const [gRows] = await db.query<RowDataPacket[]>(
        'SELECT id, total_achievements FROM games WHERE slug = ? LIMIT 1',
        [g.slug],
      );
      const gameId = Number(gRows[0].id);

      // 2. Upsert 成就与玩家解锁记录
      if (Array.isArray(g.achievements)) {
        for (const a of g.achievements) {
          if (!a.code || !a.title) continue;
          await db.query(
            `INSERT INTO achievements (game_id, code, title, description, tier, rarity, progress_target)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               title = VALUES(title),
               description = VALUES(description),
               rarity = VALUES(rarity)`,
            [
              gameId,
              a.code,
              a.title,
              a.description || a.title,
              a.tier || 'bronze',
              Number(a.rarity ?? 50),
              a.progressTarget ?? null,
            ],
          );

          const [aRows] = await db.query<RowDataPacket[]>(
            'SELECT id FROM achievements WHERE game_id = ? AND code = ? LIMIT 1',
            [gameId, a.code],
          );
          const achId = Number(aRows[0].id);

          await db.query(
            `INSERT INTO user_achievements (user_id, game_id, achievement_id, unlocked, progress_current, unlocked_at)
             VALUES (?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               unlocked = GREATEST(unlocked, VALUES(unlocked)),
               progress_current = COALESCE(VALUES(progress_current), progress_current),
               unlocked_at = COALESCE(unlocked_at, VALUES(unlocked_at))`,
            [
              userId,
              gameId,
              achId,
              a.unlocked ? 1 : 0,
              a.progressCurrent ?? null,
              a.unlocked ? a.unlockedAt || new Date() : null,
            ],
          );
          syncedAchievements += 1;

          // 若随成就附带个人 BYOS 存储桶抓拍 Key，写入 media_captures
          if (a.captureObjectKey) {
            await db.query(
              `INSERT INTO media_captures (user_id, game_id, achievement_id, storage_scope, media_type, s4_object_key)
               VALUES (?, ?, ?, 'USER_BYOS', ?, ?)`,
              [userId, gameId, achId, a.captureType === 'clip' ? 'clip' : 'screenshot', a.captureObjectKey],
            );
          }
        }
      }

      // 3. 重算玩家该游戏完成率并 Upsert user_games
      const [cntRows] = await db.query<RowDataPacket[]>(
        'SELECT COUNT(*) AS cnt FROM user_achievements WHERE user_id = ? AND game_id = ? AND unlocked = 1',
        [userId, gameId],
      );
      const unlockedCount = Number(cntRows[0]?.cnt || 0);
      const finalTotal = Math.max(Number(gRows[0].total_achievements || 0), unlockedCount);
      const rate = finalTotal > 0 ? Math.min(100, Math.round((unlockedCount / finalTotal) * 100)) : 0;
      const status = rate === 100 && finalTotal > 0 ? 'completed' : unlockedCount > 0 ? 'in_progress' : 'unplayed';

      await db.query(
        `INSERT INTO user_games (user_id, game_id, playtime_hours, unlocked_count, completion_rate, status, has_platinum, last_played_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE
           playtime_hours = GREATEST(playtime_hours, VALUES(playtime_hours)),
           unlocked_count = VALUES(unlocked_count),
           completion_rate = VALUES(completion_rate),
           status = VALUES(status),
           has_platinum = VALUES(has_platinum),
           last_played_at = NOW()`,
        [userId, gameId, Number(g.playtimeHours || 0), unlockedCount, rate, status, rate === 100 ? 1 : 0],
      );
    }

    await db.query('UPDATE users SET last_sync_at = NOW() WHERE id = ?', [userId]);
    await db.query<ResultSetHeader>(
      `INSERT INTO sync_logs (user_id, source_client, games_synced, achievements_synced, status)
       VALUES (?, ?, ?, ?, 'SUCCESS')`,
      [userId, clientVersion, games.length, syncedAchievements],
    );

    ok(res, { gamesSynced: games.length, achievementsSynced: syncedAchievements }, '同步成功');
  } catch (err) {
    next(err);
  }
});
