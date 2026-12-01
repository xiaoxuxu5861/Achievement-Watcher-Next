# AW Next Cloud · 前后端 API 接口契约文档（v1.0）

本文档严格对齐 `code/client-web/src/services/api.ts` 与 `sql/achievement_system.sql`，供 **后端、Web 玩家端、移动端与 PC 采集端** 并行开发和联调使用。

---

## 1. 约定与认证方式

### 1.1 Base URL
- 本地联调：`http://localhost:8080`
- 线上环境：`https://api.你的域名`（由 Cloudflare Tunnel 映射至甲骨文服务器后端）

### 1.2 统一响应信封（JSON）
```json
{
  "code": 0,
  "message": "ok",
  "data": {}
}
```
> 兼容说明：`client-web` 同时兼容带 `{ code, message, data }` 信封或直接返回 `data` 实体；建议后端统一返回上述信封，`code = 0` 代表成功，非 `0` 代表业务失败。

### 1.3 鉴权方式
| 客户端 | 鉴权 Header | 说明 |
| --- | --- | --- |
| Web 玩家端 / 移动端 / 管理后台 | `Authorization: Bearer <JWT>` | 登录后由后端签发，有效期建议 7 天 |
| PC 采集端（AW Next） | `X-Sync-Token: <sync_token>` | 玩家在 Web 端「设置」页复制或重置 |

### 1.4 常见错误码
| HTTP 状态码 | 业务 `code` | 含义 |
| --- | --- | --- |
| `400` | `40001` | 请求参数校验失败 / Turnstile 验证不通过 |
| `401` | `40101` | 未登录、JWT 过期或 `X-Sync-Token` 无效 |
| `403` | `40301` | 账号被封禁或无管理员权限 |
| `404` | `40401` | 游戏、成就或动态不存在 |
| `429` | `42901` | 触发 Cloudflare 或后端速率限制 |
| `500` | `50000` | 服务器内部异常 |

---

## 2. 用户与鉴权接口

### 2.1 玩家登录
- **POST** `/api/auth/login`
- **Body**:
```json
{
  "username": "nightowl_hunter",
  "password": "demo123456",
  "turnstileToken": "0.xxx..."
}
```
- **Response (`data`)**:
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": "2",
    "username": "nightowl_hunter",
    "nickname": "Player",
    "title": "全平台白金收藏家",
    "avatarText": "P",
    "level": 42,
    "xpPercent": 76,
    "bio": "通过 AW Next 实时同步多平台成就",
    "totalGames": 12,
    "completedGames": 3,
    "totalHours": 786.4,
    "avgCompletionRate": 63.5,
    "trophies": { "platinum": 3, "gold": 34, "silver": 96, "bronze": 268 },
    "syncToken": "aw_sync_live_8f93c2a4d71e4b609a12f5e8c3d04b77",
    "lastSyncAt": "2026-11-25 08:12:40",
    "connectedPlatforms": ["Steam", "PlayStation", "GOG", "Xbox"],
    "monthlyTrend": [
      { "month": "11月", "hours": 68, "unlocks": 47, "completionRate": 64 }
    ]
  }
}
```
> 后端注意：网页端登录/注册时若携带 `turnstileToken`，需向 `https://challenges.cloudflare.com/turnstile/v0/siteverify` 校验（本地开发可配开关放行 `local_dev_turnstile_token`）；移动端 App 登录不强制 Turnstile。

### 2.2 玩家注册
- **POST** `/api/auth/register`
- **Body**: `{ "username": "...", "nickname": "...", "password": "...", "turnstileToken": "..." }`
- **Response (`data`)**: 同 `/api/auth/login`

### 2.3 获取当前玩家生涯档案
- **GET** `/api/user/profile`（需 JWT）
- **Response (`data`)**: 同上方 `user` 对象。

### 2.4 重置 PC 端 Sync Token
- **POST** `/api/user/sync-token/reset`（需 JWT）
- **Response (`data`)**:
```json
{
  "syncToken": "aw_sync_live_new_random_hex_32",
  "updatedAt": "2026-11-25 11:00:00"
}
```

---

## 3. 游戏库与单游戏详情接口

### 3.1 获取当前玩家全平台游戏库
- **GET** `/api/games`（需 JWT，可选查询参数 `?platform=Steam&status=completed&q=wukong`）
- **Response (`data`)**: `GameItem[]`
```json
[
  {
    "id": "black-myth-wukong",
    "title": "黑神话：悟空",
    "englishTitle": "Black Myth: Wukong",
    "platform": "Steam",
    "genre": "动作角色扮演",
    "releaseYear": 2024,
    "playtimeHours": 112.4,
    "unlockedCount": 81,
    "totalCount": 81,
    "completionRate": 100,
    "status": "completed",
    "hasPlatinum": true,
    "lastPlayedAt": "2026-11-24 23:18",
    "coverUrl": "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2358720/header.jpg",
    "bannerUrl": "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2358720/header.jpg",
    "accentColor": "#f59e0b",
    "trophies": { "platinum": 1, "gold": 8, "silver": 22, "bronze": 50 }
  }
]
```

### 3.2 获取单游戏成就详情、高光画廊与攻略
- **GET** `/api/games/:slug`（需 JWT）
- **Response (`data`)**: 在 `GameItem` 基础上增加 `description`、`achievements[]`、`captures[]`、`guides[]`：
```json
{
  "id": "black-myth-wukong",
  "description": "...",
  "achievements": [
    {
      "id": "bmw-81",
      "gameId": "black-myth-wukong",
      "title": "全始全终八十一难",
      "description": "历经八十一难，达成全成就，功德圆满。",
      "tier": "platinum",
      "rarity": 3.4,
      "unlocked": true,
      "unlockedAt": "2026-11-24 23:15",
      "hidden": false,
      "hasCapture": true,
      "progressCurrent": null,
      "progressTarget": null
    }
  ],
  "captures": [
    {
      "id": "cap-bmw-1",
      "gameId": "black-myth-wukong",
      "achievementTitle": "全始全终八十一难",
      "type": "clip",
      "hdr": false,
      "durationSec": 28,
      "capturedAt": "2026-11-23 21:40",
      "resolution": "2560 × 1440 60FPS",
      "sizeLabel": "18.6 MB · MP4 片段",
      "previewUrl": "https://s3.bitiful.net/...(短时效封面预签名URL)",
      "mediaUrl": "https://s3.bitiful.net/...(短时效 MP4/原图预签名URL，有效期建议 15 分钟)",
      "note": "残血识破反杀录屏"
    }
  ],
  "guides": [
    {
      "id": "guide-bmw-1",
      "gameId": "black-myth-wukong",
      "title": "二周目无遗漏八十一难速通路线",
      "author": "Player",
      "difficulty": "硬核全收集",
      "updatedAt": "2026-11-24",
      "likes": 186,
      "summary": "...",
      "steps": ["步骤一", "步骤二"]
    }
  ]
}
```

---

## 4. 缤纷云 S4 媒体预签名直传接口

> **安全红线**：存储桶必须设为 **Private**，前端与 PC 端绝不保存 `AccessKey/SecretKey`，一律先向后端申请短时效预签名 URL，再直接 `PUT` 到缤纷云 S4。

### 4.1 申请上传预签名 URL（Web 端 / 移动端 / PC 端通用）
- **POST** `/api/media/presign-upload`（支持 JWT 或 `X-Sync-Token`）
- **Body**:
```json
{
  "scene": "community",
  "fileName": "wukong_platinum.png",
  "contentType": "image/png",
  "size": 2481200
}
```
- **Response (`data`)**:
```json
{
  "objectKey": "community/u2/20261125/wukong_platinum.png",
  "uploadUrl": "https://<bucket>.s3.bitiful.net/...?X-Amz-Signature=...",
  "previewUrl": "https://<bucket>.s3.bitiful.net/...?X-Amz-Signature=..."
}
```
- **直传步骤**：客户端拿到 `uploadUrl` 后直接执行 `PUT uploadUrl`（Header 带对应 `Content-Type`），上传成功后把 `objectKey` 提交给发帖或成就上报接口入库。

---

## 5. 社区动态广场接口

### 5.1 获取社区动态流
- **GET** `/api/community/posts`（可选 `?tag=白金晒单&page=1&size=20`）
- **Response (`data`)**: `CommunityPost[]`（含作者、关联游戏、成就徽章、已签名的 `mediaPreviewUrl`、点赞数、`likedByMe` 及 `comments[]`）。

### 5.2 发布动态
- **POST** `/api/community/posts`（需 JWT）
- **Body**:
```json
{
  "gameId": "black-myth-wukong",
  "tag": "白金晒单",
  "content": "终于集齐八十一难！",
  "mediaObjectKey": "community/u2/20261125/wukong_platinum.png"
}
```
- **Response (`data`)**: 新建的 `CommunityPost` 对象。

### 5.3 点赞 / 取消点赞
- **POST** `/api/community/posts/:postId/like`（需 JWT）
- **Response (`data`)**: 更新后的 `CommunityPost` 对象。

### 5.4 发表评论
- **POST** `/api/community/posts/:postId/comments`（需 JWT）
- **Body**: `{ "content": "恭喜白金！" }`
- **Response (`data`)**: 新建的 `CommunityComment` 对象。

---

## 6. PC 采集端同步与实时推送接口（供 PC 端与移动端队友对齐）

### 6.1 PC 端全量 / 增量上报成就与时长
- **POST** `/api/sync/report`（Header：`X-Sync-Token: <sync_token>`）
- **Body**:
```json
{
  "clientVersion": "aw-next-3.12.8",
  "mode": "incremental",
  "games": [
    {
      "slug": "black-myth-wukong",
      "externalAppId": "2358720",
      "title": "黑神话：悟空",
      "platform": "Steam",
      "playtimeHours": 112.4,
      "achievements": [
        {
          "code": "ACH_BMW_81",
          "title": "全始全终八十一难",
          "unlocked": true,
          "unlockedAt": "2026-11-24T23:15:00+08:00",
          "captureObjectKey": "captures/u2/bmw/ach_81_hdr.webp"
        }
      ]
    }
  ]
}
```

### 6.2 WebSocket 成就解锁实时推送（移动端副屏 / Web 可选）
- **WS** `wss://api.你的域名/ws/notifications?token=<JWT>`
- **服务端推送事件示例**：
```json
{
  "event": "achievement.unlocked",
  "payload": {
    "gameId": "black-myth-wukong",
    "gameTitle": "黑神话：悟空",
    "platform": "Steam",
    "achievementTitle": "全始全终八十一难",
    "tier": "platinum",
    "rarity": 3.4,
    "captureUrl": "https://s3.bitiful.net/...(短时效预签名 URL)",
    "unlockedAt": "2026-11-24 23:15:00"
  }
}
```
