# 云端基建与上线部署清单

本目录存放服务器编排、缤纷云 S4 连通性测试脚本与 Cloudflare 上线步骤。**本地开发阶段不需要部署，等前端/后端成型后按顺序执行即可。**

## 1. 服务器基础环境（新加坡甲骨文云）

1. 安装 Docker 与 Docker Compose。
2. 服务器防火墙仅放行 SSH（22），**不要**对外开放 3306 / 6379 / 8080。
3. 把 `deploy/.env.example` 复制为 `deploy/.env` 并填写真实密码和 Token。
4. 启动 MySQL、Redis 和 Cloudflare Tunnel：
   ```bash
   cd deploy
   docker compose up -d
   docker compose ps
   ```

## 2. 缤纷云（Bitiful）S4 私有存储桶

1. 在缤纷云控制台新建 **私有（Private）** 存储桶。
2. **不要绑定自定义 CDN 加速域名**（需要 ICP 备案），直接使用默认 S4 Endpoint（如 `https://s3.bitiful.net`）。
3. 在存储桶的 **CORS 跨域设置** 中参考 `s4-test/cors-policy.json` 添加规则（把 `your-domain.com` 换成你的真实域名，保留 `localhost` 便于本地调试）。
4. 本地验证预签名直传与下载：
   ```bash
   cd deploy/s4-test
   npm install
   npm test
   ```

## 3. 域名解析与 Cloudflare 配置

推荐子域名规划：

| 子域名 | 托管方式 | 指向目标 |
| --- | --- | --- |
| `www.你的域名` | Cloudflare Pages | `code/client-web`（玩家展示端） |
| `admin.你的域名` | Cloudflare Pages | `code/admin-web`（队友的管理后台） |
| `api.你的域名` | Cloudflare Tunnel | 甲骨文服务器本机后端端口（如 `http://host.docker.internal:8080`） |

### Cloudflare Pages 部署 `code/client-web`

1. 登录 Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**。
2. 构建配置填写：
   - **Root directory**：`code/client-web`
   - **Build command**：`npm run build`
   - **Build output directory**：`dist`
3. 在 **Environment variables** 中配置：
   - `VITE_USE_MOCK=false`
   - `VITE_API_BASE_URL=https://api.你的域名`
   - `VITE_TURNSTILE_SITE_KEY=你的 Turnstile Site Key`
4. 工程内已包含 `public/_redirects`（`/* /index.html 200`），SPA 路由刷新不会 404。

### Cloudflare 防护避坑（必看）

- **切勿对 `api.你的域名/api/*` 开启全站 JS 人机质询（Managed Challenge）**，否则手机端 APK 和 PC 同步端请求会直接返回 `403`。
- 正确做法：网页端登录/注册表单使用 **Cloudflare Turnstile**，API 接口使用 **JWT + 速率限制（Rate Limiting）**。
- **答辩双保险**：如现场网络访问 Cloudflare 波动，把 `code/client-web/.env.local` 中 `VITE_API_BASE_URL` 指向局域网后端地址（或 `VITE_USE_MOCK=true`）即可本地秒开演示。
