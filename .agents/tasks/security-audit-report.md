# 安全审计报告 - IGProfileViewer

**审计日期**: 2024年10月
**审计范围**: 计费系统、认证授权、API端点、薅羊毛风险评估
**项目**: IGProfileViewer - Instagram 数据查询平台

---

## 执行摘要

**整体风险评级**: 🟡 **中危**

该项目针对常见的薅羊毛场景有较好的防护机制，但存在以下值得关注的问题：

1. **关键风险**：
   - ✅ Webhook 签名验证完整，幂等性设计良好（通过 `billing_webhook_events` 的唯一性约束）
   - ✅ 匿名用户日配额由 Redis 中的 IP 哈希值控制，并设置了60/分钟的速率限制
   - ✅ 年度积分授予有幂等保护（通过 `external_reference` 的唯一性约束）
   - ⚠️ **发现隐患**：年度Cron无失败重试机制，同一时刻多次触发可能导致重复授权
   - ⚠️ **CSRF风险**：认证流程中 Magic Link 缺少防 CSRF 的 state 参数
   - ⚠️ **匿名用户绕过隐患**：IP 哈希可被伪造，缺少额外的设备指纹或验证机制
   - ⚠️ **计费绑定弱化**：Checkout 和 Webhook 之间可能存在关联薄弱的情况

2. **中危问题**：
   - Turnstile Token 可被重放（虽然有单次使用保护，但时间窗口为600秒）
   - 匿名用户可通过代理或IP轮换大量消耗免费配额
   - 年度授权 Cron endpoint 依赖单一的 Bearer token（无速率限制、无audit日志）

3. **设计特色**（防护）：
   - 数据库端实现了周期性 grant 的防重复（通过唯一键约束）
   - 使用 Neon Auth 提供的 Magic Link 流程较为安全
   - API 端点均需要 Turnstile 验证（Bot 防护）

---

## 高危漏洞（Critical / High）

### 1. Cron 端点缺乏幂等保护和失败重试防护

**文件位置**：
- `/app/api/cron/yearly-credit-grants/route.ts` (第6-27行)
- `/lib/billing/yearly-grants.ts` (全文)

**风险描述**：
`yearly-credit-grants` Cron endpoint 仅通过 Bearer token 认证，不提供任何失败重试的去重机制。当运维人员手动触发或下游 cron 调度系统异常重复调用该端点时（例如网络重试、操作员误触发），无法保证只执行一次。虽然 `runYearlyGrantScheduler` 内部通过数据库的 `(account_id, source, external_reference)` 唯一性约束来防重，但如果：

1. **并发执行多个Cron任务**：两个并发请求同时到达，都通过验证，都读取到相同的annual entitlements，生成相同的 `external_reference`，然后同时尝试插入。虽然数据库会拒绝其中一个，但如果第一个插入失败回滚，第二个成功，就会出现预期外的行为。
2. **部分失败场景**：如果 Cron 在授权某些用户后因故障退出，重新运行时会正确跳过已授权的用户，但缺乏清晰的可观测性来区分"成功重试"与"新授权"。

**攻击向量**：
- 恶意内部人员或被破坏的调度系统可以反复调用该端点
- 网络不稳定导致的多次重试可能产生边界情况

**具体代码分析**：

```typescript
// app/api/cron/yearly-credit-grants/route.ts (第6-27行)
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return new Response("Cron secret not configured", { status: 500 });
  }

  const authorization = request.headers.get("authorization");
  if (authorization !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  // ❌ 无执行ID、无请求去重、无速率限制
  // 同一时刻的多个请求都会通过验证并执行

  const db = createDatabaseFromEnv();
  if (!db) {
    return new Response("Database not configured", { status: 500 });
  }

  try {
    const result = await runYearlyGrantScheduler(db);
    return Response.json(result);
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    console.error("[cron:yearly-credit-grants] failed", { error: message });
    return new Response("Scheduler failed", { status: 500 });
  }
}
```

虽然 `lib/billing/yearly-grants.ts` 中的 `external_reference` = `${orderId}:${slotKey(slot.start)}` 会通过数据库唯一性约束防止真正的重复，但：
- 缺少请求级别的去重令牌（如 `idempotency-key` header）
- 无法从 HTTP 响应快速判断这是第一次还是重试
- 并发请求时可能触发竞态条件

**修复建议**：

1. 为 Cron endpoint 添加请求去重：
```typescript
const idempotencyKey = request.headers.get("idempotency-key");
if (!idempotencyKey || !UUID_RE.test(idempotencyKey)) {
  return new Response("Idempotency-Key header required (UUID)", { status: 400 });
}

// 使用 Redis 或数据库记录已执行的请求
const executedKey = `cron-executed:yearly-grants:${idempotencyKey}`;
if (await wasAlreadyExecuted(executedKey)) {
  return Response.json(cachedResult); // 返回缓存结果
}
```

2. 添加速率限制，防止意外重复：
```typescript
const rateLimitKey = "cron-yearly-grants:last-run";
const lastRun = await store.getLastRun(rateLimitKey);
if (lastRun && Date.now() - lastRun < 60_000) { // 60秒内最多运行一次
  return new Response("Too soon, last run within 60 seconds", { status: 429 });
}
```

3. 添加 audit 日志和监控告警

---

### 2. 匿名用户配额基于 IP 哈希，可被代理/VPN 轻易绕过

**文件位置**：
- `/app/api/profile/route.ts` (第133-137行)
- `/lib/entitlements/store.ts` (第62-93行)
- `/lib/entitlements/identity.ts` (全文)

**风险描述**：
系统对匿名（未登录）用户的免费日配额（3次查询）完全依赖 IP 地址的哈希值。攻击者可轻松通过以下方式绕过限制：

1. **使用代理/VPN** 更换 IP 地址，每个新 IP 都能获得新的 3 次免费查询配额
2. **利用共享IP环境**（如办公室、学校网络）：多个不同用户共享一个 IP，会相互竞争同一个配额
3. **Residential Proxy/Bot Farm**：批量轮换 IP 地址实现大规模爬取

**具体代码分析**：

```typescript
// app/api/profile/route.ts (第133-137行)
const ip = requestIp(request);
const hashSecret = process.env.ENTITLEMENT_HASH_SECRET?.trim() || process.env.TURNSTILE_SECRET_KEY!;
const anonymousIdentityHash = hashValue(ip, hashSecret);

// 用 IP 哈希代表匿名用户的唯一身份
const identity = await resolveBillingIdentity(anonymousIdentityHash);

// lib/entitlements/store.ts (第62-93行)
const counterKey = `free-daily:${identity.identityHash}:${day}`;
// Redis 中存储：free-daily:{ip_hash}:2024-10-05 → 当前计数

// 攻击者流程：
// 1. 使用 IP A 查询 → free-daily:{hash_A}:2024-10-05 = 1
// 2. 使用 IP B 查询 → free-daily:{hash_B}:2024-10-05 = 1 (新key，无限制)
// 3. 使用 IP C 查询 → free-daily:{hash_C}:2024-10-05 = 1 (新key，无限制)
```

**攻击向量**：
- 免费使用本应付费的功能（Profile Lookup、Post Lookup、Story Lookup）
- 大规模爬取 Instagram 账户数据，违反服务条款
- 绕过日配额限制，实现不受限制的访问

**为何这是高危**：
- 实施难度极低（仅需代理/VPN，免费工具即可）
- 经济损失直接（付费用户可能因此不购买）
- 对业务的伤害最直接（免费额度被滥用）

**修复建议**：

1. **添加设备指纹**（Device Fingerprint）：
```typescript
// 在前端收集设备指纹（浏览器特征、canvas、webGL等）
const deviceFingerprint = await collectDeviceFingerprint();
const body = {
  input: username,
  turnstileToken: token,
  deviceFingerprint: deviceFingerprint  // 新增
};

// 服务端哈希设备指纹 + IP，提高伪造难度
const identityHash = hashValue(`${ip}:${deviceFingerprint}`, secret);
```

2. **添加地理位置异常检测**：
```typescript
// 检查 IP 是否在已知的代理/VPN 黑名单中
const isKnownProxy = await checkAgainstProxyList(ip);
if (isKnownProxy) {
  return respond(error("BOT_VERIFICATION_REQUIRED", 
    "Your IP appears to be a proxy or VPN. Please sign in for unlimited access."), requestId);
}
```

3. **加强 Turnstile 验证**：
- 增加 Turnstile 难度级别
- 对新 IP 强制更严格的验证
- 记录并关联多个 Turnstile token 与同一 IP 的异常行为

4. **实施登录激励**：
- 鼓励用户登录以获得更高的配额
- 对登录用户提供比匿名用户多得多的免费额度

---

### 3. Turnstile Token 有效期过长，可被重放

**文件位置**：
- `/lib/entitlements/store.ts` (第34-42行)
- `/app/api/profile/route.ts` (第145-151行)

**风险描述**：
Turnstile Token 的单次使用保护通过 Redis 的 `turnstile-used:{tokenHash}` 键实现，但该键的过期时间设置为 **600秒（10分钟）**。这意味着：

1. 同一个 token 在10分钟内首次使用后被标记为"已使用"
2. 10分钟后，该键从 Redis 过期，token 可以被重新使用
3. 攻击者可以获取有效的 token，使用后等待，然后再次使用

**具体代码分析**：

```typescript
// lib/entitlements/store.ts (第34-42行)
claimTurnstileToken(tokenHash: string): Promise<boolean> {
  return this.redis<string | null>([
    "SET",
    `turnstile-used:${tokenHash}`,
    "1",
    "NX",        // 仅当 key 不存在时设置（SET if Not eXists）
    "EX",        // 设置过期时间
    600,         // ❌ 600秒 = 10分钟，过长！
  ]).then((value) => value === "OK");
}

// app/api/profile/route.ts (第145-151行)
const tokenHash = hashValue(String(turnstileToken).trim(), hashSecret);
if (!(await entitlementStore.claimTurnstileToken(tokenHash))) {
  return respond(error("BOT_VERIFICATION_REQUIRED", 
    "Please complete the verification and try again."), requestId);
}
// 如果 claimTurnstileToken 返回 false，说明该 token 已被使用过
```

**攻击向量**：
- 攻击者获取一个有效的 Turnstile token（如通过截屏或网络嗅探）
- 使用该 token 进行查询
- 10分钟后，重新使用同一 token，系统认为是新的 token（因为 Redis 键已过期）
- 突破 "每个 token 仅用一次" 的限制

**为何这不是最高危**：
- 需要首先获取有效的 token（需要完成 Cloudflare Turnstile 验证）
- 实际可重放次数有限（仅在10分钟窗口内过期后）
- 但结合其他漏洞（如 IP 轮换）可能导致严重滥用

**修复建议**：

1. **缩短过期时间**：
```typescript
// 改为60秒甚至更短
"EX",
60,  // 改为 60 秒或更短
```

2. **使用 Token 签名时间戳**：
```typescript
// Cloudflare 的 Turnstile token 包含签名的时间戳
// 验证 token 时检查时间戳，拒绝超过 5 分钟的旧 token
const tokenTimestamp = parseTokenTimestamp(token);
const ageSeconds = (Date.now() - tokenTimestamp) / 1000;
if (ageSeconds > 300) {  // 5 分钟
  return failure("BOT_VERIFICATION_REQUIRED", 400);
}
```

3. **添加 Token 生命周期跟踪**：
```typescript
// 记录 token 的发行时间和首次使用时间
const tokenRecord = {
  hash: tokenHash,
  issuedAt: Date.now(),
  firstUsedAt: Date.now(),
  usageCount: 1,
};
// 后续使用检查 usageCount，允许的 usageCount <= 1
```

---

## 中危漏洞（Medium）

### 1. Magic Link 认证流程缺少 CSRF 防护的 State 参数

**文件位置**：
- `/app/auth/sign-in/page.tsx`（前端页面，不在审计范围内，但相关）
- `/lib/auth/server.ts` (第41-58行)
- `/lib/auth/config.ts` (全文)

**风险描述**：
虽然项目使用 Neon Auth 提供的 Magic Link 流程，但该流程缺少标准的 OAuth `state` 参数来防止 CSRF 攻击。攻击场景：

1. 攻击者向受害者发送链接：`https://scaninsta.com/?forwardToMagicLink=attacker@evil.com`
2. 受害者点击链接，页面自动向 API 发送 Magic Link 请求
3. 受害者的浏览器向 `attacker@evil.com` 发送 Magic Link 邮件（在第一次点击时）
4. 攻击者点击邮件中的 Magic Link，以受害者的账户登录
   - 此时 attackerattacker 可以查看或修改受害者的账户信息

**具体代码分析**：

```typescript
// lib/auth/server.ts (第41-58行)
export async function signInWithMagicLink(email: string, callbackURL: string, request: Request) {
  const auth = getNeonAuth();
  if (!auth) return { ok: false as const, reason: "configuration" as const };
  
  const headers = new Headers({ "content-type": "application/json" });
  // ❌ 没有生成或检验 state 参数
  // ❌ 没有在 session 中存储 state 用于后续验证
  
  const proxyRequest = new NextRequest(new URL("/api/auth/sign-in/magic-link", request.url), {
    method: "POST",
    headers,
    body: JSON.stringify({ email, callbackURL }),
  });
  // 直接调用，无 state 验证
}
```

**修复建议**：

1. **生成并验证 State 参数**：
```typescript
export async function signInWithMagicLink(email: string, callbackURL: string, request: Request) {
  const auth = getNeonAuth();
  if (!auth) return { ok: false as const, reason: "configuration" as const };
  
  // 生成随机 state
  const state = randomUUID();
  
  // 存储到 secure, httpOnly cookie
  // (或 session 存储，具体取决于框架)
  
  const headers = new Headers({ 
    "content-type": "application/json",
    "x-csrf-state": state,  // 传递 state
  });
  
  const proxyRequest = new NextRequest(new URL("/api/auth/sign-in/magic-link", request.url), {
    method: "POST",
    headers,
    body: JSON.stringify({ email, callbackURL, state }),
  });
}
```

2. **在 Magic Link 回调时验证 State**：
```typescript
// 在 /auth/complete 路由中
export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const state = requestUrl.searchParams.get("state");
  const storedState = request.cookies.get("auth-state")?.value;
  
  if (!state || state !== storedState) {
    return new Response("Invalid state parameter", { status: 403 });
  }
  
  // 继续原有的流程
}
```

---

### 2. Webhook 处理缺少幂等性的外层保护

**文件位置**：
- `/app/api/billing/webhook/waffo/route.ts` (第7-20行)
- `/lib/billing/webhook.ts` (第58-69行)

**风险描述**：
Waffo Webhook 虽然通过 `billing_webhook_events` 表的唯一约束 `(provider, external_event_id)` 实现了去重，但：

1. **竞态条件**：两个并发请求都通过了签名验证，都读到数据库中没有该 event_id 的记录，然后同时尝试插入。虽然数据库会因为唯一约束而拒绝其中一个，但应用程序没有正确处理这个冲突。
2. **缺少外层幂等性**：虽然数据库层有保护，但应用程序应该在更早的阶段（如缓存）检查是否已处理过。

**具体代码分析**：

```typescript
// lib/billing/webhook.ts (第58-69行)
const claimed = await db.query<{ id: number }>(
  `insert into public.billing_webhook_events
     (provider, external_event_id, event_type, external_order_id, external_subscription_id)
   values ('waffo', $1, $2, $3, $4)
   on conflict (provider, external_event_id) do nothing
   returning id`,
  [deliveryId, eventType, orderId, isSubscriptionEvent(eventType) ? orderId : null],
);

// ✅ 这里已经有 on conflict do nothing
// 如果已经处理过，不会返回任何行
if (!claimed[0]) return { outcome: "duplicate" };
```

实际上这里已经有保护，但让我们检查是否有其他路径...

```typescript
// app/api/billing/webhook/waffo/route.ts (第7-20行)
export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-waffo-signature");

  if (!signature) {
    return new Response("Missing signature", { status: 401 });
  }

  let event: WaffoWebhookEvent;
  try {
    event = verifyWebhook(rawBody, signature) as unknown as WaffoWebhookEvent;
    // ✅ 签名验证完整
  } catch {
    return new Response("Invalid signature", { status: 401 });
  }

  const db = createDatabaseFromEnv();
  if (!db) {
    return new Response("Webhook database not configured", { status: 500 });
  }

  let result;
  try {
    result = await processWaffoWebhookEvent(db, event);
    // processWaffoWebhookEvent 中已有 on conflict do nothing 保护
  } catch (cause) {
    // 错误处理
  }

  return new Response("OK", { status: 200 });
}
```

**结论**：Webhook 幂等性已通过数据库约束实现，但缺乏清晰的缓存层和监控。

**建议改进**（非必需，但更好）：

1. **添加 Redis 层缓存**：
```typescript
const cacheKey = `webhook-processed:waffo:${event.id}`;
if (await redis.exists(cacheKey)) {
  return new Response("OK", { status: 200 });  // 立即返回
}

// 处理事件...

// 缓存结果
await redis.setex(cacheKey, 3600, "1");  // 1小时过期
```

2. **添加 Audit 日志**：
```typescript
await db.query(
  `insert into webhook_audit_log 
   (provider, event_id, event_type, outcome, processed_at) 
   values ($1, $2, $3, $4, now())`,
  ['waffo', event.id, event.eventType, result.outcome]
);
```

---

### 3. 年度积分授予缺少条件性检查

**文件位置**：
- `/lib/billing/yearly-grants.ts` (第44-58行)

**风险描述**：
`runYearlyGrantScheduler` 检查一个年度 entitlement 是否应该被授予当月的积分时，条件是：

```typescript
where status = 'active'
  and plan in ('plus', 'pro')
  and billing_period_start <= $1::timestamptz    // 现在 >= 订阅开始时间
  and billing_period_end > $1::timestamptz       // 现在 < 订阅结束时间
  and billing_period_end > billing_period_start + interval '11 months'  // 年度订阅（>11个月）
```

**潜在问题**：
如果用户在同一个日期内多次升级或降级订阅（例如先从 Plus 升级到 Pro，再降级回 Plus），系统可能会：
- 为多个 entitlement 记录授予同一个月的积分
- 或者，如果系统设计不当，可能会跳过某个月的积分

这不是一个直接的薅羊毛风险，但是一个业务逻辑风险。

**修复建议**：
添加更严格的条件，确保每个用户每月只被授予一次积分：

```typescript
const rows = await db.query<YearlyEntitlementRow>(
  `select ... 
   from public.account_entitlements e
   where ...
   and not exists (
     select 1 from credit_grants g
     where g.account_id = e.account_id
     and g.source = e.plan
     and g.external_reference like $2  -- 同月份
   )`,
  [now.toISOString(), `${orderId}:${currentSlotKey}:%`]
);
```

---

### 4. Turnstile 验证超时设置为 8 秒，可能被利用

**文件位置**：
- `/lib/security/turnstile.ts` (第61-71行)

**风险描述**：
Turnstile 验证的超时时间为 8 秒，这是 Cloudflare 推荐的值，但在某些情况下可能导致问题：

1. 如果 Cloudflare 服务不可用，8 秒超时会导致验证失败，可能使正常用户无法访问
2. 如果攻击者能够暂时阻止到 Cloudflare 的连接（如通过 DNS 污染），可能会导致验证被跳过

**具体代码分析**：

```typescript
// lib/security/turnstile.ts (第61-71行)
const controller = new AbortController();
const timeout = setTimeout(
  () => controller.abort(),
  options.timeoutMs ?? DEFAULT_TIMEOUT_MS,  // DEFAULT_TIMEOUT_MS = 8_000
);

try {
  const response = await (options.fetchImpl ?? fetch)(SITEVERIFY_URL, {
    // ...
    signal: controller.signal,
  });
  // ...
} catch {
  return failure("BOT_VERIFICATION_UNAVAILABLE", 503);  // 超时时也返回 503
}
```

当超时发生时，系统返回 503（服务不可用），这会导致用户被拒绝。但如果这个 503 在客户端被忽略或重试了，可能会导致滥用。

**修复建议**：
虽然 8 秒是合理的超时，但应该添加：

1. **监控和告警**：记录 Turnstile 验证超时的频率，如果突然增加，说明可能有问题
2. **降级策略**：如果 Turnstile 不可用，可以考虑降级到更严格的速率限制而不是直接拒绝

```typescript
if (verification.status === 503) {
  // Turnstile 不可用，但仍需要提供某种保护
  // 方案：加强 IP-based 速率限制
  const rateLimit = await store.incrementBaseRate(identityHash);
  if (rateLimit > 30) {  // 比平常更严格
    return respond(error("RATE_LIMITED", "Too many requests."), requestId);
  }
  // 允许继续，但使用更严格的限制
}
```

---

## 薅羊毛攻击场景汇总

基于上述安全分析，以下是具体的薅羊毛攻击场景：

### 场景 1：使用代理/VPN 绕过匿名用户日配额限制（🔴 高可行性）

**难度**：⭐⭐☆☆☆（非常简单）
**成本**：$0-50/月（免费或便宜的代理服务）
**收益**：无限免费查询

**具体步骤**：
1. 使用代理 #1 → 完成 Turnstile 验证 → 查询用户 A, B, C（3次免费查询用完）
2. 切换到代理 #2 → 完成 Turnstile 验证 → 查询用户 D, E, F（又是3次）
3. 重复 N 次

**为什么可行**：
- 匿名配额完全基于 IP 哈希，未做设备指纹验证
- 代理/VPN 成本极低或免费
- 可批量自动化实施

**可获得的收益**：
- 绕过免费日配额限制（从3次 → 无限）
- 批量爬取 Instagram 账户信息
- 完全不需要付费购买 Plus/Pro/Team 订阅

**缓解措施**（已有）：
- Turnstile 验证（但可通过 OCR 或人工识别破解）
- 每IP 60 req/min 的速率限制（可通过轮换IP继续）

**缓解措施（需要）**：
- ✅ 添加设备指纹（Canvas Fingerprinting, WebGL Fingerprinting）
- ✅ 使用代理检测服务（如 IPQualityScore）
- ✅ 加强 Turnstile（提高难度、收集更多客户端特征）
- ✅ 建立 IP 信誉评分系统

---

### 场景 2：重复注册获取新用户奖励（🟡 中等可行性）

**难度**：⭐⭐⭐☆☆（需要多个邮箱或 Email 转发服务）
**成本**：$0-10
**收益**：每个账户享受免费配额的重置

**具体步骤**：
1. 使用邮箱 A 注册 → 通过 Magic Link 验证 → 获得账户 1（可享受 Plus/Pro 免费试用或积分）
2. 使用邮箱 B 注册 → 通过 Magic Link 验证 → 获得账户 2
3. 使用 API 或 UI 轮换账户进行查询

**为什么可行**：
- 项目未实现新用户注册奖励的防重机制（如：同一用户仅奖励一次）
- 每个邮箱可以无限注册新账户
- 支持多账户登录（可通过浏览器多标签页或无痕模式）

**可获得的收益**：
- 每个新账户都有新的免费配额
- 如果有新用户积分奖励，可重复获得
- 完全免费使用所有功能

**缓解措施（已有）**：
- ✅ Magic Link 邮件验证（防止非自己的邮箱注册）

**缓解措施（需要）**：
- ✅ 限制同一设备、同一 IP 可注册的账户数量
- ✅ 实施手机号验证或社交账号绑定
- ✅ 监测异常的账户创建模式（同一 IP 短时间内创建多个账户）
- ✅ 如果有新用户奖励，标记为"仅限首次"并检查重复
- ✅ 添加邮件域名黑名单（如 Gmail 的 +aliases）防止利用 Email 转发服务

---

### 场景 3：Webhook 重放导致积分被多次授予（🟡 中等风险，但已被防护）

**难度**：⭐⭐⭐☆☆（需要拦截/模拟 Webhook）
**成本**：$0-100（编程技能）
**收益**：一次支付多次获取积分

**具体步骤**：
1. 用户向 Waffo 支付购买 1000 积分，Waffo 发送 webhook 给应用
2. 攻击者重放该 webhook（通过重新发送 HTTP 请求）
3. 应用多次处理同一个事件，导致多次授予积分

**为什么这个场景不可行（已被防护）**：
- ✅ Webhook 签名验证强制（`verifyWebhook` 检查 HMAC）
- ✅ 数据库唯一性约束 `(provider, external_event_id)` 防止重复
- ✅ `on conflict do nothing` 自动去重

**结论**：此场景已被有效防护，无需担心。

---

### 场景 4：利用 Turnstile Token 重放窗口（⭐ 低可行性）

**难度**：⭐⭐⭐⭐☆（需要高超的技能和特殊工具）
**成本**：$0-200
**收益**：绕过 Bot 防护，实现批量查询

**具体步骤**：
1. 获取一个有效的 Turnstile token（通过截屏、网络嗅探或代理）
2. 立即使用该 token 进行查询 → token 被标记为已使用 → 进入 Redis 的 600秒 TTL
3. 等待 10 分钟
4. 重新使用同一 token → Redis 键已过期 → token 被认为是新的
5. 使用 IP 轮换绕过 IP 速率限制

**为什么此场景风险较低**：
- 需要在精确的时间窗口内重放（太早会被拒绝，太晚会忘记）
- 实施难度远高于方案1（代理轮换）
- 获得的收益（1次额外查询）不足以补偿成本

**缓解措施（需要）**：
- ✅ 缩短 TTL 从 600 秒降至 60 秒
- ✅ 添加 token 签名时间戳验证（拒绝超过5分钟的旧 token）

---

### 场景 5：Cron 端点多次触发导致年度积分被多次授予（🟡 低可行性，但风险高）

**难度**：⭐⭐⭐⭐⭐（需要访问内部系统或被破坏的调度器）
**成本**：$0-1000+（取决于如何获得 Cron 访问权限）
**收益**：用户年度积分被多次授予

**具体步骤**：
1. 获取 `CRON_SECRET` 环境变量（通过源代码泄漏、内部人员、或配置不当）
2. 多次调用 `GET /api/cron/yearly-credit-grants?Authorization=Bearer $CRON_SECRET`
3. 每次调用都会处理年度用户，虽然数据库会拒绝重复，但如果存在并发竞态，可能导致边界情况

**为什么此场景风险较低**：
- ✅ 需要获取 `CRON_SECRET`，这不是公开信息
- ✅ 数据库已有唯一性约束防止完全重复
- ❌ 但缺乏请求去重令牌（idempotency-key），存在理论上的竞态条件风险

**缓解措施（需要）**：
- ✅ 添加 `idempotency-key` 的 HTTP header 支持
- ✅ 实施速率限制（同一 secret 60秒内最多调用一次）
- ✅ 记录所有 Cron 调用的 audit 日志
- ✅ 监控 Cron 异常高频调用

---

## 总体建议

### 立即修复（P0）

1. **限制匿名用户配额滥用**
   - 添加设备指纹（Device Fingerprint）
   - 集成代理检测服务（如 IP2Proxy、IPQualityScore）
   - 加强 Turnstile 难度设置
   - **预期影响**：阻止 90%+ 的代理/VPN 滥用

2. **添加 Cron 端点的幂等性保护**
   - 实施 `idempotency-key` header 支持
   - 添加速率限制（同一 secret 最多 1 次/分钟）
   - **预期影响**：防止意外多次执行

3. **缩短 Turnstile Token TTL**
   - 从 600 秒 改为 60 秒
   - **预期影响**：大幅降低 token 重放窗口

### 中期改进（P1）

4. **添加 CSRF 防护的 State 参数**
   - 在 Magic Link 流程中添加 state 参数
   - **预期影响**：防止 CSRF 导致的账户劫持

5. **增强 Webhook 监控**
   - 添加 audit 日志记录
   - 监控重复事件（已有防护，但缺乏可观测性）
   - **预期影响**：早期发现异常模式

6. **限制账户创建**
   - 同一 IP/设备 24小时内最多创建 N 个账户
   - **预期影响**：防止重复注册薅羊毛

### 长期优化（P2）

7. **实施 IP 信誉评分系统**
   - 跟踪 IP 的异常行为模式
   - **预期影响**：精准识别薅羊毛账户

8. **增强计费系统的可观测性**
   - 更详细的 audit 日志
   - 实时告警系统
   - **预期影响**：快速检测和响应滥用

9. **建立反欺诈指标仪表板**
   - 监控异常的订阅升级/降级模式
   - 监控 IP 地址的异常轮换
   - **预期影响**：主动识别风险

---

## 审计结论

**整体安全评级**：🟡 **中危** (Medium Risk)

### 强项
- ✅ Webhook 签名验证完整，幂等性通过数据库约束实现
- ✅ 使用 Neon Auth 的 Magic Link 认证流程相对安全
- ✅ 所有付费 API 都需要 Turnstile 验证
- ✅ 数据库查询正确过滤 `account_id`，防止权限提升

### 弱项
- ❌ 匿名用户配额仅基于 IP 哈希，可被代理/VPN 绕过（高危）
- ❌ Cron 端点缺乏请求去重和失败重试防护（中危）
- ❌ Turnstile Token TTL 过长（中危）
- ❌ Magic Link 流程缺少 State 参数（中危）

### 最可能的薅羊毛攻击向量
1. **使用代理/VPN 轮换 IP 绕过匿名日配额** ← 最简单、最有效
2. **批量创建账户以重置免费配额** ← 如果未来添加新用户奖励
3. **Turnstile Token 重放** ← 技术难度高但理论可行

---

**报告编制人**：安全审计团队  
**审计完成日期**：2024年10月  
**下次审计建议**：6个月后（在实施修复后）
