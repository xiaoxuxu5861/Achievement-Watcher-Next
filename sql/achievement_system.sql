-- ============================================================================
-- Achievement Watcher Next Cloud · 全平台游戏成就管理与社区系统数据库脚本
-- 目标版本：MySQL 8.0+ (InnoDB / utf8mb4)
-- 使用方式：全新空库直接执行本文件即可完成建表（DDL）与初始演示数据导入（DML）
-- 注意：演示账号密码为脱敏示例 bcrypt 占位，请后端初始化或测试登录时按说明配置
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `achievement_system`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `achievement_system`;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `sync_logs`;
DROP TABLE IF EXISTS `community_post_likes`;
DROP TABLE IF EXISTS `community_comments`;
DROP TABLE IF EXISTS `community_posts`;
DROP TABLE IF EXISTS `game_guides`;
DROP TABLE IF EXISTS `media_captures`;
DROP TABLE IF EXISTS `user_storage_configs`;
DROP TABLE IF EXISTS `user_achievements`;
DROP TABLE IF EXISTS `achievements`;
DROP TABLE IF EXISTS `user_games`;
DROP TABLE IF EXISTS `games`;
DROP TABLE IF EXISTS `users`;

SET FOREIGN_KEY_CHECKS = 1;

-- ----------------------------------------------------------------------------
-- 1. 用户表 (普通玩家 / 管理员 RBAC + PC 端 Sync Token)
-- ----------------------------------------------------------------------------
CREATE TABLE `users` (
  `id`                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '用户主键',
  `username`          VARCHAR(50)     NOT NULL COMMENT '登录用户名（唯一）',
  `email`             VARCHAR(120)    NOT NULL COMMENT '注册邮箱（唯一，用于验证码防批量注册）',
  `email_verified_at` DATETIME        DEFAULT NULL COMMENT '邮箱验证通过时间',
  `password_hash`     VARCHAR(255)    NOT NULL COMMENT 'BCrypt 密码哈希',
  `nickname`          VARCHAR(64)     NOT NULL COMMENT '展示昵称',
  `role`              ENUM('USER','ADMIN') NOT NULL DEFAULT 'USER' COMMENT '角色权限',
  `status`            ENUM('ACTIVE','BANNED') NOT NULL DEFAULT 'ACTIVE' COMMENT '账号状态',
  `title`             VARCHAR(64)     NOT NULL DEFAULT '成就猎人' COMMENT '玩家称号',
  `avatar_url`        VARCHAR(255)    DEFAULT NULL COMMENT '头像地址',
  `level`             INT UNSIGNED    NOT NULL DEFAULT 1 COMMENT '生涯等级',
  `xp_percent`        TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '当前等级经验百分比(0-100)',
  `bio`               VARCHAR(300)    DEFAULT NULL COMMENT '个人简介',
  `sync_token`        VARCHAR(96)     NOT NULL COMMENT 'PC 端 AW Next 同步令牌（唯一）',
  `last_sync_at`      DATETIME        DEFAULT NULL COMMENT '最近一次 PC 同步时间',
  `register_ip`       VARCHAR(45)     DEFAULT NULL COMMENT '注册来源 IP（用于审计与防批量注册）',
  `created_at`        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_users_username` (`username`),
  UNIQUE KEY `uk_users_email` (`email`),
  UNIQUE KEY `uk_users_sync_token` (`sync_token`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户与同步鉴权表';

-- ----------------------------------------------------------------------------
-- 2. 游戏元数据表 (全平台归并)
-- ----------------------------------------------------------------------------
CREATE TABLE `games` (
  `id`                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '游戏主键',
  `slug`               VARCHAR(80)     NOT NULL COMMENT '前端路由唯一标识',
  `external_app_id`    VARCHAR(64)     DEFAULT NULL COMMENT '平台原始 AppID（如 Steam AppID）',
  `title`              VARCHAR(128)    NOT NULL COMMENT '游戏中文/主标题',
  `english_title`      VARCHAR(128)    NOT NULL COMMENT '英文原名',
  `platform`           ENUM('Steam','PlayStation','Xbox','GOG','Epic','Ubisoft','EA','Emulator') NOT NULL COMMENT '所属平台',
  `genre`              VARCHAR(64)     NOT NULL DEFAULT '动作冒险' COMMENT '游戏类型',
  `release_year`       SMALLINT UNSIGNED NOT NULL DEFAULT 2024 COMMENT '发售年份',
  `cover_url`          VARCHAR(512)    DEFAULT NULL COMMENT '封面 URL',
  `banner_url`         VARCHAR(512)    DEFAULT NULL COMMENT '详情页背景图 URL',
  `accent_color`       VARCHAR(16)     NOT NULL DEFAULT '#6c91ff' COMMENT '主题点缀色',
  `description`        TEXT            COMMENT '游戏简介',
  `total_achievements` INT UNSIGNED    NOT NULL DEFAULT 0 COMMENT '成就总数',
  `created_at`         DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`         DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_games_slug` (`slug`),
  KEY `idx_games_platform` (`platform`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='多平台游戏元数据表';

-- ----------------------------------------------------------------------------
-- 3. 玩家游戏库关联表
-- ----------------------------------------------------------------------------
CREATE TABLE `user_games` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`         BIGINT UNSIGNED NOT NULL,
  `game_id`         BIGINT UNSIGNED NOT NULL,
  `playtime_hours`  DECIMAL(8,1)    NOT NULL DEFAULT 0.0 COMMENT '累计游玩时长（小时）',
  `unlocked_count`  INT UNSIGNED    NOT NULL DEFAULT 0 COMMENT '已解锁成就数',
  `completion_rate` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '完成率(0-100)',
  `status`          ENUM('completed','in_progress','unplayed') NOT NULL DEFAULT 'unplayed',
  `has_platinum`    TINYINT(1)      NOT NULL DEFAULT 0 COMMENT '是否白金/全成就',
  `last_played_at`  DATETIME        DEFAULT NULL COMMENT '最近游玩时间',
  `synced_at`       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_game` (`user_id`, `game_id`),
  KEY `idx_ug_game` (`game_id`),
  CONSTRAINT `fk_ug_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ug_game` FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='玩家游戏库与进度统计表';

-- ----------------------------------------------------------------------------
-- 4. 成就元数据表
-- ----------------------------------------------------------------------------
CREATE TABLE `achievements` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `game_id`         BIGINT UNSIGNED NOT NULL,
  `code`            VARCHAR(80)     NOT NULL COMMENT '成就内部 API Key / ID',
  `title`           VARCHAR(128)    NOT NULL COMMENT '成就名称',
  `description`     VARCHAR(500)    NOT NULL COMMENT '成就解锁条件说明',
  `tier`            ENUM('platinum','gold','silver','bronze') NOT NULL DEFAULT 'bronze' COMMENT '奖杯分级',
  `rarity`          DECIMAL(5,2)    NOT NULL DEFAULT 50.00 COMMENT '全球解锁率百分比',
  `is_hidden`       TINYINT(1)      NOT NULL DEFAULT 0 COMMENT '是否隐藏成就',
  `progress_target` INT UNSIGNED    DEFAULT NULL COMMENT '计数型成就目标值（可空）',
  `icon_url`        VARCHAR(512)    DEFAULT NULL COMMENT '成就图标地址',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_game_ach_code` (`game_id`, `code`),
  KEY `idx_ach_tier` (`tier`),
  CONSTRAINT `fk_ach_game` FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='成就元数据表';

-- ----------------------------------------------------------------------------
-- 5. 玩家成就解锁记录表
-- ----------------------------------------------------------------------------
CREATE TABLE `user_achievements` (
  `id`               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`          BIGINT UNSIGNED NOT NULL,
  `game_id`          BIGINT UNSIGNED NOT NULL,
  `achievement_id`   BIGINT UNSIGNED NOT NULL,
  `unlocked`         TINYINT(1)      NOT NULL DEFAULT 0,
  `progress_current` INT UNSIGNED    DEFAULT NULL COMMENT '计数型成就当前进度',
  `unlocked_at`      DATETIME        DEFAULT NULL COMMENT '解锁时间',
  `updated_at`       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_ach` (`user_id`, `achievement_id`),
  KEY `idx_ua_user_game` (`user_id`, `game_id`),
  CONSTRAINT `fk_ua_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ua_game` FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ua_ach`  FOREIGN KEY (`achievement_id`) REFERENCES `achievements` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='玩家成就解锁记录表';

-- ----------------------------------------------------------------------------
-- 5.5 用户自备私有存储桶配置表 (BYOS: 个人截图/录屏存用户自己桶，不占平台容量)
-- ----------------------------------------------------------------------------
CREATE TABLE `user_storage_configs` (
  `id`                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`               BIGINT UNSIGNED NOT NULL COMMENT '所属玩家 ID（每用户一条）',
  `provider`              ENUM('bitiful','cloudflare_r2','aliyun_oss','tencent_cos','custom_s3') NOT NULL DEFAULT 'bitiful' COMMENT 'S3 兼容云厂商',
  `endpoint`              VARCHAR(255)    NOT NULL COMMENT 'S3 端点，如 https://s3.bitiful.net',
  `region`                VARCHAR(64)     NOT NULL DEFAULT 'cn-east-1',
  `bucket`                VARCHAR(128)    NOT NULL COMMENT '用户私有存储桶名',
  `access_key_id`         VARCHAR(128)    NOT NULL COMMENT '用户 AccessKey',
  `secret_access_key_enc` VARCHAR(512)    NOT NULL COMMENT 'AES-256-GCM 加密后的 SecretKey（接口永不明文回显）',
  `force_path_style`      TINYINT(1)      NOT NULL DEFAULT 0 COMMENT '是否启用 Path-Style（MinIO 等自建 S3 需开启）',
  `status`                ENUM('VERIFIED','UNVERIFIED','ERROR') NOT NULL DEFAULT 'UNVERIFIED',
  `last_tested_at`        DATETIME        DEFAULT NULL,
  `created_at`            DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`            DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_storage_user` (`user_id`),
  CONSTRAINT `fk_storage_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户自备私有 S3 存储桶配置表（BYOS）';

-- ----------------------------------------------------------------------------
-- 6. 高光截图与短视频表 (默认存于用户 BYOS 私有桶，按需签发预签名直链)
-- ----------------------------------------------------------------------------
CREATE TABLE `media_captures` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`         BIGINT UNSIGNED NOT NULL,
  `game_id`         BIGINT UNSIGNED NOT NULL,
  `achievement_id`  BIGINT UNSIGNED DEFAULT NULL,
  `storage_scope`   ENUM('USER_BYOS','PLATFORM_PUBLIC') NOT NULL DEFAULT 'USER_BYOS' COMMENT '个人私享默认存用户桶，不占平台空间',
  `media_type`      ENUM('screenshot','clip') NOT NULL COMMENT '截图或 MP4 短视频',
  `is_hdr`          TINYINT(1)      NOT NULL DEFAULT 0,
  `duration_sec`    SMALLINT UNSIGNED DEFAULT NULL COMMENT '短视频时长（秒）',
  `resolution`      VARCHAR(48)     DEFAULT NULL COMMENT '分辨率描述，如 3840x2160 HDR',
  `file_size_bytes` BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `s4_object_key`   VARCHAR(255)    NOT NULL COMMENT '对象路径 Key',
  `note`            VARCHAR(300)    DEFAULT NULL,
  `captured_at`     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_mc_user_game` (`user_id`, `game_id`),
  CONSTRAINT `fk_mc_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_mc_game` FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_mc_ach`  FOREIGN KEY (`achievement_id`) REFERENCES `achievements` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='个人高光媒体元数据表（默认存用户 BYOS 桶）';

-- ----------------------------------------------------------------------------
-- 7. 游戏成就攻略表
-- ----------------------------------------------------------------------------
CREATE TABLE `game_guides` (
  `id`            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `game_id`       BIGINT UNSIGNED NOT NULL,
  `author_id`     BIGINT UNSIGNED NOT NULL,
  `title`         VARCHAR(150)    NOT NULL,
  `difficulty`    ENUM('新手友好','进阶技巧','硬核全收集') NOT NULL DEFAULT '新手友好',
  `summary`       VARCHAR(500)    NOT NULL,
  `steps_json`    JSON            NOT NULL COMMENT '步骤数组 JSON',
  `likes_count`   INT UNSIGNED    NOT NULL DEFAULT 0,
  `review_status` ENUM('APPROVED','PENDING','REJECTED') NOT NULL DEFAULT 'APPROVED',
  `created_at`    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_guide_game` (`game_id`),
  CONSTRAINT `fk_guide_game`   FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_guide_author` FOREIGN KEY (`author_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='成就攻略表';

-- ----------------------------------------------------------------------------
-- 8. 社区动态表、评论表、点赞表
-- ----------------------------------------------------------------------------
CREATE TABLE `community_posts` (
  `id`                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `author_id`         BIGINT UNSIGNED NOT NULL,
  `game_id`           BIGINT UNSIGNED NOT NULL,
  `achievement_id`    BIGINT UNSIGNED DEFAULT NULL,
  `source_capture_id` BIGINT UNSIGNED DEFAULT NULL COMMENT '若从个人 BYOS 高光转存分享，记录源抓拍 ID',
  `tag`               ENUM('白金晒单','高难攻略','高光时刻','心得交流') NOT NULL DEFAULT '心得交流',
  `content`           TEXT            NOT NULL,
  `media_type`        ENUM('screenshot','clip') DEFAULT NULL,
  `storage_scope`     ENUM('PLATFORM_PUBLIC') NOT NULL DEFAULT 'PLATFORM_PUBLIC' COMMENT '公开分享副本统一存平台分享桶，保障稳定与审核',
  `s4_object_key`     VARCHAR(255)    DEFAULT NULL COMMENT '平台缤纷云 S4 分享桶对象路径（可空）',
  `likes_count`       INT UNSIGNED    NOT NULL DEFAULT 0,
  `review_status`     ENUM('APPROVED','PENDING','REJECTED') NOT NULL DEFAULT 'APPROVED',
  `created_at`        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_post_created` (`created_at`),
  KEY `idx_post_game` (`game_id`),
  CONSTRAINT `fk_post_author`  FOREIGN KEY (`author_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_post_game`    FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_post_ach`     FOREIGN KEY (`achievement_id`) REFERENCES `achievements` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_post_capture` FOREIGN KEY (`source_capture_id`) REFERENCES `media_captures` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='社区动态广场表（公开媒体转存至平台桶）';

CREATE TABLE `community_comments` (
  `id`            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `post_id`       BIGINT UNSIGNED NOT NULL,
  `author_id`     BIGINT UNSIGNED NOT NULL,
  `content`       VARCHAR(600)    NOT NULL,
  `review_status` ENUM('APPROVED','PENDING','REJECTED') NOT NULL DEFAULT 'APPROVED',
  `created_at`    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_comment_post` (`post_id`),
  CONSTRAINT `fk_comment_post`   FOREIGN KEY (`post_id`) REFERENCES `community_posts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_comment_author` FOREIGN KEY (`author_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='社区评论表';

CREATE TABLE `community_post_likes` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `post_id`    BIGINT UNSIGNED NOT NULL,
  `user_id`    BIGINT UNSIGNED NOT NULL,
  `created_at` DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_post_user_like` (`post_id`, `user_id`),
  CONSTRAINT `fk_like_post` FOREIGN KEY (`post_id`) REFERENCES `community_posts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_like_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='动态点赞去重表';

-- ----------------------------------------------------------------------------
-- 9. PC 端同步日志表（供管理后台数据大屏统计活跃度）
-- ----------------------------------------------------------------------------
CREATE TABLE `sync_logs` (
  `id`                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`             BIGINT UNSIGNED NOT NULL,
  `source_client`       VARCHAR(64)     NOT NULL DEFAULT 'aw-next-windows',
  `games_synced`        INT UNSIGNED    NOT NULL DEFAULT 0,
  `achievements_synced` INT UNSIGNED    NOT NULL DEFAULT 0,
  `status`              ENUM('SUCCESS','FAILED') NOT NULL DEFAULT 'SUCCESS',
  `created_at`          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_sync_user_time` (`user_id`, `created_at`),
  CONSTRAINT `fk_sync_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='PC 端同步流水日志';

-- ============================================================================
-- 初始演示数据（DML）
-- 演示密码统一为 demo123456（下方为标准 BCrypt 哈希示例，后端可直接校验）
-- ============================================================================

INSERT INTO `users` (`id`, `username`, `email`, `email_verified_at`, `password_hash`, `nickname`, `role`, `status`, `title`, `level`, `xp_percent`, `bio`, `sync_token`, `last_sync_at`) VALUES
(1, 'admin', 'admin@99131499.xyz', '2026-11-25 08:00:00', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', '系统管理员', 'ADMIN', 'ACTIVE', '平台守护者', 99, 100, 'AW Next Cloud 默认管理员账号', 'aw_sync_admin_demo_token_00000001', '2026-11-25 08:00:00'),
(2, 'nightowl_hunter', 'player@99131499.xyz', '2026-11-25 08:05:00', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Player', 'USER', 'ACTIVE', '全平台白金收藏家', 42, 76, '通过 AW Next 实时同步 Steam、PlayStation、Xbox、GOG 及模拟器成就。', 'aw_sync_live_8f93c2a4d71e4b609a12f5e8c3d04b77', '2026-11-25 08:12:40'),
(3, 'laozhang', 'laozhang@99131499.xyz', '2026-11-24 22:00:00', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', '褪色者老张', 'USER', 'ACTIVE', '魂系开荒王', 28, 45, '全成就攻略写手，专注魂系与类银河恶魔城。', 'aw_sync_live_7b11c0e4f9204a88991d4c55b0029a11', '2026-11-24 22:15:00');

INSERT INTO `games` (`id`, `slug`, `external_app_id`, `title`, `english_title`, `platform`, `genre`, `release_year`, `cover_url`, `banner_url`, `accent_color`, `description`, `total_achievements`) VALUES
(1, 'black-myth-wukong', '2358720', '黑神话：悟空', 'Black Myth: Wukong', 'Steam', '动作角色扮演', 2024, 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2358720/header.jpg', 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2358720/header.jpg', '#f59e0b', '以中国神话为背景的动作角色扮演游戏，扮演天命人历经八十一难。', 81),
(2, 'elden-ring', '1245620', 'ELDEN RING', 'ELDEN RING', 'Steam', '开放世界魂系', 2022, 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1245620/header.jpg', 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1245620/header.jpg', '#eab308', '辽阔的交界地与无缝地下迷宫，登临艾尔登之王宝座。', 42),
(3, 'ghost-of-tsushima', '2215430', 'Ghost of Tsushima', 'Ghost of Tsushima DIRECTOR’S CUT', 'PlayStation', '动作冒险', 2024, 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2215430/header.jpg', 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2215430/header.jpg', '#38bdf8', '十三世纪末的对马岛，境井仁在武士荣耀与战鬼之道间抉择。', 52),
(4, 'cyberpunk-2077', '1091500', 'Cyberpunk 2077', 'Cyberpunk 2077: Phantom Liberty', 'GOG', '开放世界 RPG', 2023, 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1091500/header.jpg', 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1091500/header.jpg', '#facc15', '在权力更迭和身体改造的夜之城中生存并探索狗镇谍战阴谋。', 57),
(5, 'hades', '1145360', 'Hades', 'Hades', 'Steam', '动作 Roguelike', 2020, 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1145360/header.jpg', 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1145360/header.jpg', '#ef4444', '扮演冥界王子扎格柔斯突破冥界重围。', 49),
(6, 'hollow-knight', '367520', 'Hollow Knight', 'Hollow Knight', 'Xbox', '类银河战士恶魔城', 2017, 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/367520/header.jpg', 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/367520/header.jpg', '#38bdf8', '穿越昆虫王国圣巢，挑战终极试炼圣巢万神殿。', 63);

INSERT INTO `user_games` (`user_id`, `game_id`, `playtime_hours`, `unlocked_count`, `completion_rate`, `status`, `has_platinum`, `last_played_at`) VALUES
(2, 1, 112.4, 81, 100, 'completed', 1, '2026-11-24 23:18:00'),
(2, 2, 168.0, 42, 100, 'completed', 1, '2026-11-18 20:05:00'),
(2, 3, 74.2,  52, 100, 'completed', 1, '2026-11-05 16:40:00'),
(2, 4, 96.5,  47, 82,  'in_progress', 0, '2026-11-22 00:35:00'),
(2, 5, 58.3,  32, 65,  'in_progress', 0, '2026-11-23 19:20:00'),
(2, 6, 64.0,  51, 81,  'in_progress', 0, '2026-11-19 14:22:00');

INSERT INTO `achievements` (`id`, `game_id`, `code`, `title`, `description`, `tier`, `rarity`, `is_hidden`, `progress_target`) VALUES
(1, 1, 'ACH_BMW_81', '全始全终八十一难', '历经八十一难，达成全成就，功德圆满。', 'platinum', 3.40, 0, NULL),
(2, 1, 'ACH_BMW_79', '梅山故人', '在隐·梅山击败显圣二郎真君与四大天王。', 'gold', 14.80, 0, NULL),
(3, 1, 'ACH_BMW_72', '种子齐备', '集齐全部 15 种珍稀药材种子并交予辰龙。', 'silver', 7.10, 0, 15),
(4, 2, 'ACH_ER_PLAT', '艾尔登法环', '获得所有成就。', 'platinum', 10.60, 0, NULL),
(5, 2, 'ACH_ER_MALENIA', '米凯拉的锋刃玛莲妮亚', '击败“米凯拉的锋刃”玛莲妮亚。', 'gold', 34.20, 0, NULL),
(6, 4, 'ACH_CP_VEHICLES', '十里长街', '购买所有可供出售的载具。', 'silver', 9.20, 0, 26),
(7, 4, 'ACH_CP_DEVIL', '恶魔', '帮助竹村为三郎复仇。', 'gold', 13.70, 1, NULL),
(8, 6, 'ACH_HK_STEEL', '钢铁之魂', '在钢铁之魂模式下通关游戏。', 'gold', 4.50, 0, NULL),
(9, 6, 'ACH_HK_VOID', '拥抱虚空', '登顶圣巢万神殿（五门），击败无上辐光。', 'gold', 2.10, 0, NULL);

INSERT INTO `user_achievements` (`user_id`, `game_id`, `achievement_id`, `unlocked`, `progress_current`, `unlocked_at`) VALUES
(2, 1, 1, 1, NULL, '2026-11-24 23:15:00'),
(2, 1, 2, 1, NULL, '2026-11-23 21:40:00'),
(2, 1, 3, 1, 15,   '2026-11-21 19:05:00'),
(2, 2, 4, 1, NULL, '2026-11-18 20:02:00'),
(2, 2, 5, 1, NULL, '2026-11-12 23:44:00'),
(2, 4, 6, 0, 21,   NULL),
(2, 4, 7, 0, NULL, NULL),
(2, 6, 8, 1, NULL, '2026-11-17 21:05:00'),
(2, 6, 9, 0, NULL, NULL);

INSERT INTO `media_captures` (`user_id`, `game_id`, `achievement_id`, `media_type`, `is_hdr`, `duration_sec`, `resolution`, `file_size_bytes`, `s4_object_key`, `note`, `captured_at`) VALUES
(2, 1, 1, 'screenshot', 1, NULL, '3840 x 2160 HDR', 4404019, 'captures/u2/bmw/ach_81_hdr.webp', '二周目最后一件珍玩到手瞬间触发八十一难弹窗，自动截存 HDR 原图并直传 S4。', '2026-11-24 23:15:10'),
(2, 1, 2, 'clip', 0, 28, '2560 x 1440 60FPS', 19503513, 'captures/u2/bmw/erlang_clip.mp4', '残血连识破接芭蕉扇破盾收尾，GPU 硬件录屏自动上传。', '2026-11-23 21:40:30');

INSERT INTO `game_guides` (`game_id`, `author_id`, `title`, `difficulty`, `summary`, `steps_json`, `likes_count`, `review_status`) VALUES
(1, 2, '二周目无遗漏八十一难速通路线（附易错收集清单）', '硬核全收集', '整理第四回紫云山晦月魔君前必触发支线与无量蝠前置条件。', JSON_ARRAY('第二回先拿拨浪鼓并打完疯虎与虎伥。', '第三回苦海北岸带猪八戒去右侧海岸触发无量蝠。', '第四回紫云山先找毒敌大王与靡道人，最后进晦月魔君 Boss 房。', '二周目补齐大力铁角制作全套披挂稳拿八十一难。'), 186, 'APPROVED'),
(2, 3, '王城变灰前必拿的唯一遗漏传说武器：古兰桑克斯的雷电', '新手友好', '击败黑剑玛利喀斯后罗德尔会变灰，古兰桑克斯的雷电将永久无法拾取。', JSON_ARRAY('击败葛孚雷幻影后从黄金树大教堂坐电梯下层。', '从护栏跳落至巨型金色长枪上，沿枪身向上攀爬即可拾取。'), 94, 'APPROVED');

INSERT INTO `community_posts` (`id`, `author_id`, `game_id`, `achievement_id`, `tag`, `content`, `media_type`, `s4_object_key`, `likes_count`, `review_status`) VALUES
(1, 2, 1, 1, '白金晒单', '112 小时终于集齐八十一难！弹白金瞬间 AW Next 自动截了 4K HDR 原图并推到云端，仪式感拉满。', 'screenshot', 'captures/u2/bmw/ach_81_hdr.webp', 48, 'APPROVED'),
(2, 3, 6, 8, '高难攻略', '钢铁之魂防翻车小技巧：进白色宫殿和梦境 Boss 战（除辐光本体）死亡不碎档，前期先拿易碎力量 + 萨满之石。', NULL, NULL, 73, 'APPROVED');

INSERT INTO `community_comments` (`post_id`, `author_id`, `content`, `review_status`) VALUES
(1, 3, '恭喜白金！那个种子收集我也是卡到最后，好在二周目补全了。', 'APPROVED'),
(2, 2, '太实用了，上次差点在水晶守卫二阶段翻车。', 'APPROVED');

INSERT INTO `community_post_likes` (`post_id`, `user_id`) VALUES
(1, 2),
(1, 3);

INSERT INTO `sync_logs` (`user_id`, `source_client`, `games_synced`, `achievements_synced`, `status`) VALUES
(2, 'aw-next-windows-3.12.8', 6, 295, 'SUCCESS'),
(3, 'aw-next-windows-3.12.8', 4, 142, 'SUCCESS');
