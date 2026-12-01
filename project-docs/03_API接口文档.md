# AW Next Cloud · 前后端 API 接口契约文档（v1.0）

本文档严格对齐 `code/client-web/src/services/api.ts` 与 `sql/achievement_system.sql`，供 **后端、Web 玩家端、移动端与 PC 采集端** 并行开发和联调使用。

---

## 1. 约定与认证方式

### 1.1 域名与 Base URL 规划（Cloudflare 免费 SSL 一级子域名）
| 服务 | 线上地址 | 部署方式 |
| --- | --- | --- |
| Web 玩家展示端 | `https://awn.99131499.xyz` | Cloudflare Pages（`code/client-web`） |
| 管理后台前端 | `https://awn-admin.99131499.xyz` | Cloudflare Pages（`code/admin-web`） |
| 云端后端统一 API | `https://awn-api.99131499.xyz`（本地 `http://localhost:8080`） | 甲骨文云 + Cloudflare Tunnel |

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

### 2.2 发送注册邮箱验证码（防随机邮箱批量注册核心门禁）
- **POST** `/api/auth/send-email-code`
- **发信服务**：Resend HTTPS API（`https://api.resend.com/emails`，走 443 端口避开甲骨文封禁 25 端口；发件人 `AW Next Cloud <noreply@99131499.xyz>`）。
- **五层防随机邮箱批量注册策略（后端 + Redis + CF WAF）**：
  1. **前置 Turnstile 人机校验**：请求必须携带有效一次性 `turnstileToken`，后端调用 Cloudflare `siteverify` 通过后才允许发信。
  2. **真实 IP 频控 + 全站每日发信熔断（专防随机邮箱狂刷）**：后端读取 `CF-Connecting-IP`（防伪造 `X-Forwarded-For`）：同一 IP 无论更换多少随机邮箱，**每小时最多发 5 次验证码、每天最多成功注册 3 个账号**；Redis 维护全站每日发信计数器（上限 **90 封/天**，低于 Resend 免费 100 封/天），达到阈值自动熔断停发。
  3. **主流可信邮箱后缀白名单（方案 A）**：仅放行 `qq.com`、`foxmail.com`、`163.com`、`126.com`、`yeah.net`、`gmail.com`、`outlook.com`、`hotmail.com`、`live.com`、`icloud.com`、`me.com`、`sina.com`、`aliyun.com` 及 `*.edu.cn` 高校邮箱，直接封堵接码平台与自建 Catch-All 随机域名。
  4. **邮箱别名归一化**：对 Gmail 等邮箱去除 `+alias` 与本地部分点号后再判重（防同号无限变体注册）。
  5. **单邮箱 60 秒冷却 + 5 分钟失效**：Redis 按完整地址限流 `email:cd:<normalized_email>`（60s），6 位验证码 5 分钟过期、连续输错 5 次立即作废。
- **Body**:
```json
{
  "email": "player@example.com",
  "scene": "register",
  "turnstileToken": "0.xxx..."
}
```
- **Response (`data`)**:
```json
{
  "cooldownSec": 60,
  "expiresInSec": 300
}
```

### 2.3 玩家注册（需邮箱验证码 + Turnstile）
- **POST** `/api/auth/register`
- **Body**:
```json
{
  "username": "nightowl_hunter",
  "email": "player@example.com",
  "emailCode": "842916",
  "nickname": "Player",
  "password": "StrongPassword123",
  "turnstileToken": "0.xxx..."
}
```
- **Response (`data`)**: 同 `/api/auth/login`

### 2.4 获取当前玩家生涯档案
- **GET** `/api/user/profile`（需 JWT）
- **Response (`data`)**: 同上方 `user` 对象。

### 2.5 重置 PC 端 Sync Token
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
      "sizeLabel": "18.6 MB · 个人 BYOS 私有桶",
      "storageScope": "USER_BYOS",
      "clientOnly": false,
      "previewUrl": "https://s3.bitiful.net/...(短时效封面预签名URL；若 clientOnly=true 则为空)",
      "mediaUrl": "https://s3.bitiful.net/...(短时效 MP4/原图预签名URL，有效期建议 15 分钟；若 clientOnly=true 则不返回)",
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

## 4. 双桶分层存储架构（个人私有 BYOS 桶 + 平台公开分享桶）

> **核心隐私与双桶分层设计**：
> - **个人桶隐私托管开关（默认不上传）**：
>   - **模式 A（仅客户端本地保管，默认）**：用户不同意将个人桶 S4/S3 配置上传至服务器，服务器数据库零保存个人桶密钥。网页端可正常查看成就列表与统计，个人私有高光截图/录屏标记为 `clientOnly: true` 仅在 PC 客户端查看；社区发帖分享依然正常（直接走网站公共分享桶）。
>   - **模式 B（同意加密托管至服务器）**：用户在设置页明确勾选授权后，密钥经 **AES-256-GCM 加密**存入 `user_storage_configs` 表，即可在任意浏览器实时预览个人私有高光并支持一键跨桶分享到社区，且可随时调用 `DELETE /api/user/storage-config` 物理销毁云端记录。
> - **社区公开分享媒体（网站公共分享桶）**：仅当用户主动发帖分享到社区广场时，将精选图片/短片段上传或跨桶复制到**平台缤纷云 S4 分享桶**（限制单文件体积，如图片 ≤ 10MB、视频 ≤ 20MB），确保社区内容长期稳定不裂图、不消耗发帖人个人公网流量，且便于管理后台统一审核清理。

### 4.1 查询个人私有 S3 存储配置（脱敏，永不回显 SecretKey）
- **GET** `/api/user/storage-config`（需 JWT）
- **Response (`data`)**:
```json
{
  "configured": true,
  "consentSaveToServer": true,
  "provider": "bitiful",
  "endpoint": "https://s3.bitiful.net",
  "region": "cn-east-1",
  "bucket": "my-personal-aw-bucket",
  "accessKeyId": "AKIA_xxx",
  "hasSecretKey": true,
  "forcePathStyle": false,
  "status": "VERIFIED",
  "lastTestedAt": "2026-12-01 16:45:00"
}
```

### 4.2 保存/更新个人私有 S3 存储配置（需显式同意授权）
- **PUT** `/api/user/storage-config`（需 JWT）
- **Body**:
```json
{
  "consentSaveToServer": true,
  "provider": "bitiful",
  "endpoint": "https://s3.bitiful.net",
  "region": "cn-east-1",
  "bucket": "my-personal-aw-bucket",
  "accessKeyId": "AKIA_xxx",
  "secretAccessKey": "仅新增或更换密钥时传入，留空则沿用已加密密钥",
  "forcePathStyle": false
}
```
- **校验规则**：`consentSaveToServer` 必须为 `true`，否则返回 `400` 拒绝入库。
- **Response (`data`)**: 更新后的脱敏 `UserStorageConfig` 对象。

### 4.3 撤销托管授权并物理销毁服务器中的个人桶配置
- **DELETE** `/api/user/storage-config`（需 JWT）
- 后端执行 `DELETE FROM user_storage_configs WHERE user_id = ?`，物理删除加密密钥，立即切回「仅客户端本地查看」模式。
- **Response (`data`)**: `{ "configured": false, "consentSaveToServer": false, ... }`。

### 4.4 测试个人私有存储桶连通性
- **POST** `/api/user/storage-config/test`（需 JWT）
- 后端解密当前用户的 S3 配置并执行一次轻量 `PUT → GET → DELETE` 探活校验，返回：
```json
{
  "ok": true,
  "latencyMs": 86,
  "message": "已通过 PUT/GET 预签名校验",
  "testedAt": "2026-12-01 17:20:00"
}
```

### 4.5 申请上传预签名 URL（按 `scene` 自动路由至个人桶或平台分享桶）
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
- **路由规则**：
  - `scene = "personal_capture"`（PC 端 / 个人高光同步）→ 签发指向 **当前用户 `user_storage_configs` 私有桶** 的预签名 URL（未配置时返回业务错误码提示先在设置页绑定 S3 桶）。
  - `scene = "community"`（社区公开晒单）→ 签发指向 **平台缤纷云 S4 分享桶** 的预签名 URL（校验大小上限）。
- **Response (`data`)**:
```json
{
  "objectKey": "community/u2/20261201/wukong_platinum.png",
  "uploadUrl": "https://<bucket>.s3.bitiful.net/...?X-Amz-Signature=...",
  "previewUrl": "https://<bucket>.s3.bitiful.net/...?X-Amz-Signature=..."
}
```

### 4.5 发帖时从个人桶一键转存分享到平台桶（可选）
- `POST /api/community/posts` 支持传入 `sourceCaptureId`（替代直接上传 `mediaObjectKey`）：后端从作者的 BYOS 私有桶读取该高光对象，转存一份副本至平台缤纷云 S4 分享桶后入库展示。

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
