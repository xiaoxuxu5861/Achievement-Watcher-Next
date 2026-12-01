# AW Next Cloud · Web 玩家展示端 (`code/client-web`)

基于 **React 18 + Vite + TypeScript + Tailwind CSS** 构建的暗黑游戏风成就展示与社区前端，独立于管理后台（`admin-web`），可直接托管于 **Cloudflare Pages**。

## 核心模块

- **个人生涯主页 (`/`)**：全平台白金 / 金 / 银 / 铜奖杯墙、完成率与近 6 个月游玩时长/解锁趋势图、最近解锁动态。
- **全平台游戏库 (`/library`)**：支持按 Steam / PlayStation / Xbox / GOG / Epic / Ubisoft / EA / 模拟器 筛选、完成状态过滤、关键词搜索与排序。
- **单游戏详情页 (`/games/:id`)**：成就列表（支持已解锁/未解锁筛选、稀有度分级）、高光 HDR 截图与 MP4 短视频画廊、社区攻略区。
- **社区动态广场 (`/community`)**：晒成就发帖、标签筛选、点赞与评论互动。
- **账号设置与同步绑定 (`/settings`)**：登录/注册（预留 Cloudflare Turnstile 组件位）、PC 端 `Sync Token` 查看 / 一键复制 / 重置、数据源模式查看。

## 本地启动

```bash
cd code/client-web
npm install
npm run dev
```

默认开启 `VITE_USE_MOCK=true`（见 `.env.development`），**无需启动后端即可本地完整演示**。

## 切换真实后端

复制 `.env.example` 为 `.env.local` 并修改：

```env
VITE_USE_MOCK=false
VITE_API_BASE_URL=http://localhost:8080
VITE_TURNSTILE_SITE_KEY=你的_Turnstile_Site_Key
```
