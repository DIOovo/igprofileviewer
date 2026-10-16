# ScanInsta 可复用工具站模板：架构审计与提炼

> 审计基线：2026-10-14，`main`，HEAD `7e3f79ad9c7eae56cdc1ace477f7864c7ec4242f`。本报告只依据仓库中的现有代码和迁移，不把页面文案或第三方 SDK 的潜在能力当成已实现功能。

## 1. 当前技术架构

### 1.1 技术栈

| 层 | 当前实现 | 主要文件 |
|---|---|---|
| Web 框架 | Next.js 15.5.25，App Router | `package.json`、`app/` |
| UI | React 19.0.0、TypeScript 5.7、Tailwind CSS 3.4 | `package.json`、`app/globals.css`、`tailwind.config.ts` |
| 国际化 | next-intl 4.14.9，英文无前缀，DE/FR/PT-BR 有前缀 | `i18n/`、`messages/`、`middleware.ts` |
| 身份 | Neon Auth 0.5.0-beta，当前登录 UI 使用 Email OTP | `lib/auth/`、`components/auth/EmailOtpSignIn.tsx`、`app/api/auth/[...path]/route.ts` |
| 数据库 | Neon PostgreSQL，通过 `@neondatabase/serverless` 运行参数化 SQL | `lib/db/`、`db/migrations/` |
| 缓存/免费额度 | Upstash Redis REST；支持 `KV_REST_API_*` 兼容变量 | `lib/entitlements/store.ts`、各工具的 `cache.ts` |
| 支付 | Waffo Pancake SDK 0.25；托管 Checkout、Webhook、订阅及积分入账 | `lib/billing/`、`app/api/billing/` |
| Bot 防护 | Cloudflare Turnstile，服务端校验 action、IP 和 token 重放 | `lib/security/turnstile.ts`、`components/TurnstileWidget.tsx` |
| 测试 | Vitest 5、Testing Library、jsdom；另有真实 PostgreSQL 验证脚本 | `vitest.config.*`、`scripts/verify-entitlements-postgres.sh` |
| 部署 | Vercel；每天 03:17 UTC 运行年付月度积分 Cron | `vercel.json`、`app/api/cron/yearly-credit-grants/route.ts` |

### 1.2 App Router 与页面外壳

- 根布局 `app/layout.tsx` 只加载全局 CSS并透传子树；真正的 `<html>`、`<body>`、全站 Header/Footer、国际化 Provider 和分析脚本在 `app/[locale]/layout.tsx`。
- 公共页面全部位于 `app/[locale]/`，API 位于 `app/api/`，不会被语言前缀或 next-intl 中间件改写。
- 当前公开内容路径共 12 类：首页、About、Privacy、Terms、Contact、Pricing、Post Viewer、Highlights Viewer、Anonymous Story Viewer、Guides 和两篇指南。
- `components/Header.tsx` 与 `components/Footer.tsx` 是全站共享组件。Header 同时包含响应式导航、余额、语言选择器、统一账户入口；Footer 包含法律/内容链接和外部目录 Badge。
- 响应式基础由 Tailwind 完成；`.container-page` 统一为 `max-w-6xl`，Header 在小于 1800px 时折叠为菜单，Footer 使用 flex-wrap 防止 Badge 横向溢出。
- 公共组件包括 Viewer 表单与结果组件、FAQ、对比表、广告位、JSON-LD、Logo、余额、语言切换器、Turnstile 和 FeedLog。
- 只有 `app/[locale]/not-found.tsx`；仓库没有全局/路由级 `error.tsx` 或 `loading.tsx`。模板若需要一致的异常和加载体验，需要补齐。

### 1.3 当前核心业务

四个 Instagram 工具分别有独立 adapter、缓存和 UI：

- Profile：SocialCrawl `/v1/instagram/profile/about` + `/v1/instagram/profile/posts`，滚动 24 小时缓存，支持 about 成功/posts 失败的部分结果。
- Post：SocialCrawl `/v1/instagram/post`，滚动 24 小时缓存。
- Highlights：list 与 detail 两次独立 lookup；列表缓存 10 分钟，detail 缓存 5 分钟。
- Stories：SocialCrawl `/v1/instagram/stories`；有 active 时缓存 120 秒，empty 时缓存 60 秒。

这些模块都有进程内 in-flight 去重、Redis 分布式锁和稳定的上游幂等键，但 endpoint、字段映射、错误语义、缓存时长与 credits 都是 Instagram/Provider 专属实现，不属于通用模板核心。

## 2. 可复用模块清单

### 2.1 A 类：可以直接复用

| 模块 | 真实文件路径 | 依赖 | 难度 | 复用注意事项 |
|---|---|---|---|---|
| 基础 App Router/Tailwind 外壳 | `app/layout.tsx`、`app/globals.css` | Next、Tailwind | 低 | 页面仍应放在 `[locale]` 下，或同步调整 middleware 与布局。 |
| 基础 UI 结构 | `components/FAQ.tsx`、`components/JsonLd.tsx`、`components/ComparisonTable.tsx` 等 | Tailwind、next-intl | 低 | 组件外观可复用，传入的内容和 schema 必须换站。 |
| Neon Auth SDK 封装 | `lib/auth/config.ts`、`lib/auth/client.ts`、`lib/auth/server.ts`、`app/api/auth/[...path]/route.ts` | Neon Auth 环境变量 | 中 | 当前主流程是 Email OTP；`MagicLinkSignIn.tsx` 和 legacy `/auth/magic-link` 仍存在，不能误认为两套流程都在用。 |
| Session 到应用账户映射 | `lib/db/entitlements.ts` 中 `ensureAppUser` | `app_users` 表、Neon session | 中 | 以 provider user ID 为稳定键，email 只更新资料，适合跨设备恢复权益。 |
| 账户余额读取与展示 | `app/api/account/balance/route.ts`、`components/CreditBalance.tsx` | Session、Neon DB | 中 | 余额 API 必须继续在服务端鉴权；当前错误时静默隐藏。 |
| 付费积分预留状态机 | `lib/entitlements/store.ts`、`lib/db/entitlements.ts` | PostgreSQL 函数、Redis | 高 | reserve/commit/release 与 request UUID 提供幂等和失败回滚；函数名含 `profile`，实际已被所有 lookup 共用。 |
| Turnstile 服务端验证骨架 | `lib/security/turnstile.ts`、`lib/security/response-headers.ts` | Cloudflare keys | 中 | action 常量和 UI 文案需按新工具配置。 |
| Waffo 客户端与签名入口 | `lib/billing/waffo.ts`、`app/api/billing/webhook/waffo/route.ts` | Waffo SDK、环境变量 | 高 | 原始 body 验签、Store ID 校验和失败返回 5xx 可复用；业务 fulfillment 仍是 B 类。 |
| Webhook 原子处理模式 | `lib/billing/webhook.ts`、`db/migrations/20261011160000_atomic_waffo_webhook.sql` | billing 表与 grant 函数 | 高 | 事件 claim、权益写入、grant、processed 在一个事务中；SQL 内的 SKU/套餐规则必须配置化。 |
| Checkout 幂等模式 | `components/BillingCheckoutButton.tsx`、`app/api/billing/checkout/route.ts` | 登录、Waffo SDK | 中 | 同一前端购买意图复用 UUID；用户主动再次购买可生成新 intent。 |
| 年付按月发放算法 | `lib/billing/subscription-slots.ts`、`lib/billing/yearly-grants.ts` | entitlement、Cron | 高 | 从 annual start + N months 计算并保留 UTC 时分秒；具体计划和额度需替换。 |
| i18n 路由基础设施 | `i18n/config.ts`、`i18n/navigation.ts`、`i18n/request.ts`、`middleware.ts` | next-intl | 中 | locale 列表和语言名称属于配置；认证 callback matcher 必须保留。 |
| 翻译发布门控 | `lib/i18n/published-pages.ts`、`lib/i18n/page-metadata.ts` | site config、页面路径 | 中 | 只有审核完成的语言页进入 sitemap/hreflang；未发布页自动 noindex/follow。 |
| SEO 生成模式 | `app/sitemap.ts`、`app/robots.ts`、`components/JsonLd.tsx` | site config、发布状态 | 中 | 生成机制可复用，内容、路径、优先级、schema 必须换站。 |

### 2.2 B 类：需要配置后复用

| 模块 | 文件 | 必须替换/核对 | 难度与风险 |
|---|---|---|---|
| 品牌和主域名 | `lib/site.ts`、`messages/*.json`、`components/Logo.tsx`、`public/` | 品牌、域名、邮箱、favicon、OG 图、标题、描述、免责声明 | 中；品牌词仍分散在约 45 个非测试文件，不能只改 `site.ts`。 |
| Header/Footer 导航 | `components/Header.tsx`、`components/Footer.tsx` | 工具路径、锚点、Badge 和外部链接 | 低；语言文案位于 messages。 |
| 分析/广告 | `app/[locale]/layout.tsx`、`components/FeedLogWidget.tsx`、`components/AdSlot.tsx` | Plausible URL、GA ID、FeedLog URL、AdSense client | 低；Plausible/GA 当前无站级配置对象。 |
| Locale 范围 | `i18n/config.ts`、`messages/*.json`、`components/LanguageSwitcher.tsx` | locale、名称、旗帜、全部翻译 | 中；新增语言还要更新发布状态和 SEO 测试。 |
| 页面发布与 SEO 路径 | `lib/i18n/published-pages.ts`、`app/sitemap.ts`、各 `page.tsx` | 页面清单、索引状态、canonical、hreflang、优先级 | 中；当前 sitemap 是 27 个 URL，不应复制为新站默认。 |
| 套餐/积分包 | `lib/entitlements/plans.ts`、`lib/pricing.ts`、`app/[locale]/pricing/page.tsx`、messages | 价格、credits、权益、周期、FAQ | 高；同一数值还存在 SQL 和翻译中。 |
| Waffo 商品目录 | `lib/billing/products.ts`、`scripts/update-waffo-catalog.mjs` | 8 个 Product ID、SKU、商品类型、目录脚本名称 | 高；Product ID 当前硬编码，不来自环境变量。 |
| Waffo 店铺连接 | `lib/billing/waffo.ts`、checkout/webhook route | Merchant ID、Store ID、私钥、Webhook、APP_URL | 高；凭证走环境变量，但货币在 Checkout 中硬编码为 USD。 |
| Waffo fulfillment | `lib/billing/webhook.ts`、原子 Webhook migration | event 类型、SKU-plan 映射、额度、有效期 | 高；TS 和 SQL 必须同步，否则会验签成功但入账失败。 |
| 年付 Cron | `vercel.json`、cron route、`lib/billing/yearly-grants.ts` | 路径、CRON_SECRET、计划集合、发放周期 | 高；漏配 Cron 会导致年付第二个月起漏发。 |
| 免费额度/feature flag | `lib/entitlements/store.ts`、`lib/feature-flags/`、`db/migrations/20261013120000_site_feature_flags.sql` | 每日次数、共享范围、key、是否启用 | 高；当前标准 Viewer 共用 3/day，Stories 另有 1/day。 |
| 数据库 schema | `db/migrations/` | 新库、运行角色权限、operation constraint、业务 SKU | 高；迁移是 ScanInsta 演进历史，不是干净的模板基线。 |

### 2.3 C 类：新网站必须重新开发

| 模块 | 文件范围 | 原因 | 可保留的模式 |
|---|---|---|---|
| 核心 Provider adapter | `lib/profile/`、`lib/post/`、`lib/highlights/`、`lib/stories/` 中 `socialcrawl.ts` | endpoint、输入、字段和错误码均为 Instagram/SocialCrawl 专属 | timeout、retry、同操作稳定幂等键。 |
| 工具缓存服务 | 上述目录的 `cache.ts`、`service.ts` | key、TTL、partial failure 和媒体 URL 生命周期依赖业务 | in-flight + Redis lock + 成功结果缓存。 |
| 工具 API | `app/api/profile`、`post`、`highlights`、`stories` | 校验、扣费时点、错误分类和上游成本不同 | Turnstile → rate → identity → reserve → provider/cache → commit/release → ledger。 |
| 工具页面和交互 | `app/[locale]` 下四个 Viewer、对应 components | 输入模型、结果卡片、空状态和内容完全属于 Instagram | 页面分段结构、FAQ/JSON-LD 共用数据源的模式。 |
| Instagram 类型与 URL 规则 | `lib/types.ts`、`lib/profile/username.ts`、`lib/post/url.ts` | 数据结构和规范化规则不可通用 | 新工具应定义自己的 domain types。 |
| SEO 正文、FAQ、指南 | `messages/*.json`、`lib/faq.ts`、`lib/*/content.ts`、guides 页面 | 搜索意图与事实承诺属于具体产品 | metadata/FAQPage/WebApplication/Breadcrumb 生成方式。 |
| 业务额度规则 | 每个 API route、`lib/entitlements/types.ts` | operation 名称、每次 credits、business error 是否扣费依赖工具 | 通用 reservation 接口。 |

## 3. 必须替换的品牌及业务内容

### 3.1 硬编码清单

1. **域名与品牌**：`lib/site.ts` 是部分单一来源，但 `ScanInsta`、`scaninsta.com`、support email 还存在于 messages、工具 content、页面 JSON-LD、测试、Footer Badge URL 和脚本中。审计搜索命中约 45 个非测试文件。
2. **Instagram 业务词**：约 76 个非测试文件包含 Instagram 语义，包括 UI、adapter、错误、类型、SEO 和测试。它们大部分属于 C 类，不能批量替换品牌词后继续使用。
3. **Waffo Product ID**：8 个 Product ID 完整硬编码于 `lib/billing/products.ts`，并在 `lib/billing/products.test.ts`、checkout 测试和 `scripts/update-waffo-catalog.mjs` 重复。
4. **Store/Merchant ID**：运行时代码读取 `WAFFO_STORE_ID`/`WAFFO_MERCHANT_ID`；`.env.example` 当前带有 ScanInsta 店铺的非秘密示例值。模板应只留占位符。
5. **价格/权益**：`lib/entitlements/plans.ts`、`lib/pricing.ts`、四份 messages 和 SQL grant 函数均有额度/价格/权益。Checkout 的 `currency: "USD"` 也是硬编码。
6. **数据库业务字段**：plan 限定为 free/plus/pro/team；grant source 限定 monthly/pack_1000/pack_2500；usage operation 限定五种 Instagram lookup。WebHook SQL 逐项硬编码 SKU-plan 映射。
7. **SEO 内容**：`lib/site.ts`、`lib/faq.ts`、`lib/post/content.ts`、`lib/highlights/content.ts`、各 page、messages 和 guides 都是 ScanInsta 内容。部分页面仍直接拼 `https://scaninsta.com/...`，未统一使用 `site.url`。
8. **分析与外链**：GA measurement ID、Plausible script URL、FeedLog base URL、四个 Footer Badge 链接/图片均硬编码。
9. **回调与路径**：Waffo success URL 由 `APP_URL + /billing/success` 生成；Webhook 路径、Auth callback、账户回跳、Cron path、工具 API path 均固定在代码或 Vercel 配置中。
10. **Provider/图片域名**：`next.config.mjs` 只允许当前 Instagram/Facebook CDN 模式；新工具的远程图片 host 必须最小化重新配置。

### 3.2 不应作为已实现能力复用的内容

Pricing 声称 batch、CSV export、profile tracking、API access、Team seats 和 priority processing；仓库搜索只找到套餐常量/展示文案，没有对应生产 API、队列、tracking 数据模型、团队成员模型或导出流程。因此它们当前是商业配置/页面声明，不是模板中的成熟能力。新站上线前必须删去、实现或单独验证。

退款与取消也不是完整产品能力：代码能接收 `subscription.canceled`/`past_due` Webhook 并更新 entitlement，但没有自助取消 UI、客户门户或应用内退款流程。Pricing FAQ 明确要求用户邮件联系，且说明没有已发布的正式退款政策。

## 4. Waffo 新店铺接入步骤

1. 在新店铺创建与新站业务一致的订阅/一次性商品；先核对 currency、价格、周期、Active 状态，不能复用 ScanInsta Product ID。
2. 确定内部 SKU，并同时更新 `lib/billing/products.ts`、套餐 UI/翻译、tests 和目录核验脚本。若 SKU/计划/积分规则变化，还必须新增数据库 migration 更新原子 Webhook 函数，不能只改 TypeScript。
3. 在 Vercel Production 配置 `WAFFO_STORE_ID`、`WAFFO_MERCHANT_ID`、`WAFFO_PRIVATE_KEY`、`APP_URL`。私钥只放环境变量。
4. 将 Production Webhook 指向 `https://<新域名>/api/billing/webhook/waffo`，订阅代码实际处理的订单/订阅事件。运行时会先验证原始 body 的 RSA 签名，再严格比较 event store ID。
5. SDK 的公钥解析顺序为显式参数、SDK config、`WAFFO_WEBHOOK_PROD_PUBLIC_KEY`/TEST、`WAFFO_WEBHOOK_PUBLIC_KEY`、内置 key。当前 route 直接调用 `verifyWebhook`，所以默认使用环境变量或 SDK 内置 key。只有 Waffo 给新店铺单独公钥且内置 key 不适用时才配置覆盖值。
6. 先应用 billing/entitlement migrations 并核对运行时角色对表和 `SECURITY INVOKER` 函数具有权限。`PUBLIC` 权限已 revoke，连接角色必须被明确授权或是对象 owner。
7. 验证 Checkout 会把稳定的 app user UUID 作为 buyer identity，并把内部 SKU 放在 metadata。Webhook fulfillment 不依赖客户端金额、商品名称或 email。
8. 年付计划除首月外依赖 `/api/cron/yearly-credit-grants`。保留 Vercel Cron、设置 `CRON_SECRET`，并验证首月 Webhook grant 与 Cron 的 external reference 去重一致。
9. 用新店测试环境/小额专用商品做签名与状态验收时，不能把测试 SKU 映射为正式积分包。仓库仍包含 `20261013000000_waffo_test_orders.sql`，但现有应用代码已经不引用该表；模板基线应单独决定是否保留这段历史 migration。

## 5. Vercel 环境变量清单

以下只列变量名，不包含任何值。

| 变量名 | 用途 | 必填条件 |
|---|---|---|
| `APP_URL` | Waffo 支付成功回跳基址 | 启用 Checkout 时必填 |
| `DATABASE_URL` | 应用运行时 Neon 连接 | Auth 用户映射、账户、积分、支付、feature flag 必填 |
| `DATABASE_DIRECT_URL` | migration/维护直连 | 执行数据库迁移时必填；应用代码不读取 |
| `NEON_AUTH_BASE_URL` | Neon Auth 服务地址 | 启用登录必填 |
| `NEON_AUTH_COOKIE_SECRET` | Neon Auth cookie 签名/加密 | 启用登录必填 |
| `UPSTASH_REDIS_REST_URL` | Redis REST 地址 | lookup 缓存、免费额度、rate limit 必填 |
| `UPSTASH_REDIS_REST_TOKEN` | Redis REST 凭证 | 同上 |
| `KV_REST_API_URL` | Redis URL 兼容别名 | 仅未设置 Upstash 主变量时使用 |
| `KV_REST_API_TOKEN` | Redis token 兼容别名 | 同上 |
| `ENTITLEMENT_HASH_SECRET` | IP/输入 HMAC | 强烈建议独立配置；缺失时当前代码回退 Turnstile secret |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | 浏览器 Turnstile site key | 受保护工具必填，可公开 |
| `TURNSTILE_SECRET_KEY` | 服务端 Turnstile 验证 | 受保护工具必填 |
| `WAFFO_STORE_ID` | 限定 Webhook 必须来自目标店铺 | 启用 Waffo Webhook 必填 |
| `WAFFO_MERCHANT_ID` | 创建 Waffo SDK client | 启用 Checkout 必填 |
| `WAFFO_PRIVATE_KEY` | Waffo 服务端 API 凭证 | 启用 Checkout 必填，Secret |
| `WAFFO_WEBHOOK_PROD_PUBLIC_KEY` | 覆盖 SDK 生产验签公钥 | 仅 Waffo 要求店铺专用公钥时 |
| `WAFFO_WEBHOOK_PUBLIC_KEY` | 通用验签公钥覆盖 | 可选；若配置 PROD 专用值通常不需同时配置 |
| `CRON_SECRET` | 保护年付月度 grant Cron | 存在年付按月发积分时必填 |
| `SOCIALCRAWL_API_KEY` | 当前 Instagram Provider | 仅保留 ScanInsta 工具时必填；新工具应替换 |
| `PROFILE_LOOKUP_ENABLED` | Profile kill switch，严格等于 `true` 才启用 | 保留 Profile 时必填 |
| `STORY_LOOKUP_ENABLED` | Story kill switch，严格等于 `true` 才启用 | 保留 Story 时必填 |
| `ENABLE_MOCK` | 非生产 mock Profile | 仅本地开发，生产不要启用 |
| `NEXT_PUBLIC_ADSENSE_CLIENT` | AdSense client ID | 启用广告位时必填，可公开 |

当前 Plausible、GA4 和 FeedLog 标识不在环境变量中；模板化时应移入站点配置或环境变量。`NODE_ENV` 由运行平台管理。

## 6. Neon 数据库与 Auth 的新站接入步骤

1. 为新站创建独立 Neon project/database 和 Neon Auth 配置，不复用 ScanInsta production 数据库。
2. 配置同一套 `NEON_AUTH_BASE_URL` 和 `NEON_AUTH_COOKIE_SECRET` 给 route handler 与 middleware；两处都调用 `getNeonAuthConfig()`，避免 session verifier 与 cookie 配置漂移。
3. 保留 `/api/auth/[...path]` SDK proxy 和 `/auth/complete` middleware matcher。当前登录页实际调用 Email OTP SDK；登录成功后 `/auth/complete` 用 `ensureAppUser()` 创建/更新 `app_users`。
4. 使用 direct connection 执行经过审查的 migrations；运行时使用 `DATABASE_URL`。不要修改 Neon Auth provider 管理的 schema。
5. 最少需要 `app_users`、`account_entitlements`、`credit_grants`、`credit_reservations`、`credit_reservation_allocations`、`usage_ledger`、`billing_webhook_events`、`site_feature_flags` 及相关函数。
6. 重新设计 usage operation constraint 和业务命名。现有三个增量 migration 仅把 post/highlights/story operation 加入最初只有 profile 的约束。
7. 核对连接角色对所有表、sequence 和 `SECURITY INVOKER` 函数的权限。迁移只做了 `revoke ... from public`，没有在文件中给某个标准应用角色统一 grant，因此权限依赖实际数据库 owner/部署流程。
8. 用隔离 PostgreSQL 验证 reserve/commit/release、Webhook 失败回滚/重试、并发同 event 去重、月付/年付/积分包入账；再对生产库做只读 schema compatibility 检查和备份。
9. 账户页 `/account` 依赖登录和 DB；未登录跳转到 `/auth/sign-in?returnTo=/account`。Header 的 My Account 在所有状态保持同一名称。

## 7. 新网站从复制到上线的操作流程

1. 从稳定模板 tag/分支复制，不直接以持续演进的 ScanInsta `main` 当长期模板源。
2. 删除 C 类 Instagram 工具代码与无关 migrations/tests，保留通用 shell、auth、billing、entitlement、i18n 和 SEO 生成器。
3. 建立单一 `site.config`：品牌、域名、邮箱、locale、分析 ID、导航、外部 Badge、默认 currency；禁止继续散落常量。
4. 定义新工具 domain types、输入校验、Provider adapter、错误合同、缓存策略和 lookup cost。
5. 通过通用 accounting pipeline 接入新 operation；同步 TypeScript operation union 和数据库 constraint migration。
6. 确定免费额度是否共享、何时扣费、哪些 business error 扣费、哪些 provider error release，并为这些规则写回归测试。
7. 创建新 Neon DB/Auth，应用整理后的 baseline migrations，配置运行角色权限；设置 feature flag 初始值。
8. 在新 Waffo 店铺创建商品，更新内部 SKU/Product ID/计划/积分映射，配置 Checkout、Webhook 和年付 Cron。
9. 重写所有品牌、SEO、FAQ、法律页面、指南和 translations；逐页完成翻译/SEO 审核后才加入 `published-pages.ts`。
10. 配置 Vercel 环境变量、域名、Cron、Turnstile allowed host、Provider、Redis 和 analytics。Secret 不进入 Git。
11. 运行 test/typecheck/lint/build、真实 PostgreSQL 隔离测试、sitemap/canonical/hreflang/noindex 验证和移动端浏览器验收。
12. 先部署 Preview；检查登录 callback、Checkout 创建但不付款、Webhook route、Cron auth、图片域名和页面 404/500。经授权后再做真实支付和生产发布。

## 8. 当前代码距离真正可复用模板还差什么

### P0：复制前必须处理

- **统一配置缺失**：品牌、域名、分析 ID、Provider、Product ID、currency、套餐和路径散落；容易形成“页面已换品牌但 Webhook/SEO/分析仍指向旧站”的混合部署。
- **计费规则重复在 TS 与 SQL**：plan、SKU、credits、pack 有效期至少分布在 `plans.ts`、`products.ts`、Pricing/messages 和 migrations。任何一处漏改都会产生错误权益或付款后 500。
- **迁移不是干净 baseline**：当前目录保留按日期累积的业务演进和已结束测试表 migration。新站应从已验证的最终 schema 生成 baseline，同时保存历史迁移仅用于 ScanInsta 自身。
- **套餐宣传与实现不一致**：batch、CSV、tracking、API、seats 没有对应应用能力，模板不能默认带入这些卖点。

### P1：建议模板化时处理

- 提取统一的 `LookupPipeline`，减少四个 API 对 Turnstile、rate、reserve、ledger、错误映射的大量复制，同时保留每个工具可配置的扣费规则。
- 把 Product ID 改为环境驱动或经 schema 校验的部署配置；内部 SKU 仍可留在代码，但启动/构建时应 fail closed 验证完整性。
- 把 Waffo fulfillment SQL 生成/迁移流程与计划配置绑定，或至少增加一致性测试覆盖全部 SKU。
- 增加全局 `error.tsx`、`loading.tsx` 和明确的 500 状态体验。
- 统一所有 JSON-LD/absolute URL 使用 `site.url`，清除页面直接写死域名。
- 将 GA/Plausible/FeedLog/AdSense 归入 analytics config，并记录各自 consent 行为。当前 Plausible 和 GA 都在 layout 中无条件 afterInteractive 加载。
- 明确废弃或删除未使用的 legacy Magic Link wrapper、未使用的 Magic Link UI 和临时 Waffo test migration，减少误用入口。

### P2：可后续演进

- 为 Header/Footer、导航、页面清单、SEO schema 和 Footer Badge 建立类型安全配置。
- 将语言发布状态与翻译校验加入 CI，防止未完成翻译进入 sitemap。
- 为支付状态增加服务端订单查询/同步页面；当前 success page 只提示“正在确认”，账户状态主要依赖 Webhook。
- 建立正式的取消订阅/退款产品流程，或明确保持人工支持并发布政策。

## 9. 最小改造方案及风险

### 建议的最小方案

不做大重构，先分三步：

1. 新增一个类型化站点配置，收拢品牌、domain、email、locale、analytics、导航和 assets；让 metadata、sitemap、robots、Header/Footer 和 JSON-LD 只读该配置。
2. 新增一个 billing catalog 配置，收拢 SKU、Product ID、plan、周期、currency、credits；保留现有 Checkout/Webhook/SQL 结构，并用测试保证 catalog 与 SQL migration 映射一致。
3. 保留现有 entitlement store 接口，把每个新工具接到统一的 reserve/commit/release/ledger 编排；Provider adapter、cache、页面仍按业务独立开发。

### 主要风险

- **财务风险**：只改 Waffo Product ID 而未同步 SKU、SQL grant 或价格，会导致付错商品、漏发/错发积分。
- **年付风险**：漏配 Cron 或 external reference 规则变化，会从第二个 monthly slice 起漏发或重复发放。
- **权限风险**：新 Neon runtime role 若不是对象 owner且未显式 grant，会在生产运行时失败；反之授予过宽权限会扩大攻击面。
- **额度风险**：复制当前 Redis key 会默认让多个工具共享免费次数，而 Story 使用独立额度；新业务必须显式决定。
- **SEO 风险**：只替换 messages 不足以替换 content modules、hardcoded JSON-LD URL 和发布清单，可能产生跨站 canonical/hreflang。
- **隐私风险**：GA、Plausible、FeedLog 当前随 layout 无条件加载；新站的 Privacy/consent 文案必须与实际行为一致。
- **产品真实性风险**：Pricing 中未实现的功能会随模板复制并继续公开展示。
- **供应商风险**：SocialCrawl 字段、成本、媒体 URL 生命周期和 CDN allowlist 不能作为新工具通用默认值。

结论：ScanInsta 已具备一套成熟的“模式库”，尤其是 Neon Auth 账户映射、积分事务、Waffo 原子 fulfillment、年付月度 grant 和多语言 SEO 发布门控；但它目前仍是业务应用，不是复制后只改环境变量即可上线的模板。按上述最小方案先收拢配置、清理 migration baseline，并把工具业务与 accounting 编排分界后，才适合作为可靠的新站起点。
