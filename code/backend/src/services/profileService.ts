import type { RowDataPacket } from 'mysql2';
import { db } from '../config/db.js';
import { decryptSecret } from '../utils/crypto.js';
import type { S3BucketConfig } from '../utils/s3.js';

export async function buildUserProfile(userId: number) {
  const [userRows] = await db.query<RowDataPacket[]>(
    `SELECT id, username, email, nickname, title, level, xp_percent, bio, sync_token, last_sync_at
     FROM users WHERE id = ? LIMIT 1`,
    [userId],
  );
  const u = userRows[0];
  if (!u) return null;

  const [gameStats] = await db.query<RowDataPacket[]>(
    `SELECT
       COUNT(*) AS total_games,
       SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_games,
       COALESCE(SUM(playtime_hours), 0) AS total_hours,
       COALESCE(AVG(completion_rate), 0) AS avg_completion_rate
     FROM user_games WHERE user_id = ?`,
    [userId],
  );
  const gs = gameStats[0] || {};

  const [trophyRows] = await db.query<RowDataPacket[]>(
    `SELECT a.tier, COUNT(*) AS cnt
     FROM user_achievements ua
     JOIN achievements a ON a.id = ua.achievement_id
     WHERE ua.user_id = ? AND ua.unlocked = 1
     GROUP BY a.tier`,
    [userId],
  );
  const trophies = { platinum: 0, gold: 0, silver: 0, bronze: 0 };
  for (const r of trophyRows) {
    const tier = String(r.tier) as keyof typeof trophies;
    if (tier in trophies) trophies[tier] = Number(r.cnt);
  }

  const [platRows] = await db.query<RowDataPacket[]>(
    `SELECT DISTINCT g.platform
     FROM user_games ug
     JOIN games g ON g.id = ug.game_id
     WHERE ug.user_id = ?`,
    [userId],
  );

  // 最近 6 个月趋势聚合
  const [trendRows] = await db.query<RowDataPacket[]>(
    `SELECT DATE_FORMAT(unlocked_at, '%c月') AS month,
            DATE_FORMAT(unlocked_at, '%Y-%m') AS ym,
            COUNT(*) AS unlocks
     FROM user_achievements
     WHERE user_id = ? AND unlocked = 1 AND unlocked_at IS NOT NULL
     GROUP BY ym, month
     ORDER BY ym DESC
     LIMIT 6`,
    [userId],
  );

  const avgRate = Math.round(Number(gs.avg_completion_rate || 0) * 10) / 10;
  const totalHours = Math.round(Number(gs.total_hours || 0) * 10) / 10;
  const monthlyTrend =
    trendRows.length > 0
      ? trendRows.reverse().map((r, idx) => ({
          month: String(r.month),
          hours: Math.max(8, Math.round((totalHours / Math.max(trendRows.length, 1)) * (0.7 + idx * 0.1))),
          unlocks: Number(r.unlocks),
          completionRate: Math.round(avgRate),
        }))
      : [
          { month: '本月', hours: totalHours, unlocks: trophies.platinum + trophies.gold + trophies.silver + trophies.bronze, completionRate: Math.round(avgRate) },
        ];

  const nickname = String(u.nickname || u.username);
  return {
    id: String(u.id),
    username: String(u.username),
    nickname,
    title: String(u.title || '成就猎人'),
    avatarText: nickname.slice(0, 1).toUpperCase(),
    level: Number(u.level || 1),
    xpPercent: Number(u.xp_percent || 0),
    bio: String(u.bio || '欢迎来到 AW Next Cloud 全平台成就社区'),
    totalGames: Number(gs.total_games || 0),
    completedGames: Number(gs.completed_games || 0),
    totalHours,
    avgCompletionRate: avgRate,
    trophies,
    syncToken: String(u.sync_token),
    lastSyncAt: u.last_sync_at ? String(u.last_sync_at) : '尚未同步',
    connectedPlatforms: platRows.map((p) => String(p.platform)),
    monthlyTrend,
  };
}

export async function loadUserByosConfig(userId: number): Promise<S3BucketConfig | null> {
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT endpoint, region, bucket, access_key_id, secret_access_key_enc, force_path_style
     FROM user_storage_configs WHERE user_id = ? LIMIT 1`,
    [userId],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    endpoint: String(row.endpoint),
    region: String(row.region),
    bucket: String(row.bucket),
    accessKeyId: String(row.access_key_id),
    secretAccessKey: decryptSecret(String(row.secret_access_key_enc)),
    forcePathStyle: Boolean(row.force_path_style),
  };
}
