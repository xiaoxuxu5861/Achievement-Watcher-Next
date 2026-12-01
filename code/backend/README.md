# AW Next Cloud · 云端后端服务 (`code/backend`)

基于 **Node.js 20 + Express + TypeScript + MySQL 8.0 + Redis 7**，原生支持 `linux/arm64`（甲骨文云 ARM 机型）和 `linux/amd64`。

## 核心能力
- **鉴权与防批量注册**：Resend HTTPS API 发 6 位邮箱验证码 + Cloudflare Turnstile `siteverify` + 主流可信邮箱白名单 + `CF-Connecting-IP` 单 IP 频控 + 全站 90 封/天熔断 + BCrypt + JWT。
- **双桶分层存储（BYOS + 平台分享桶）**：用户个人 S3 密钥经 AES-256-GCM 加密存库 + 连通性实测；`personal_capture` 走用户私有桶，`community` 走平台缤纷云 S4 分享桶，发帖支持跨桶转存副本。
- **多平台成就同步**：支持 `X-Sync-Token` 鉴权的 PC 端增量/全量上报。

## 本地开发
```bash
cd code/backend
cp .env.example .env   # 填入本地 MySQL/Redis/Resend/S4 配置
npm install
npm run dev
```

## Docker Compose 部署（甲骨文服务器）
已集成到根目录 `deploy/docker-compose.yml` 的 `backend` 服务，执行 `sudo docker compose up -d --build` 即可自动构建并启动在 `8080` 端口。
