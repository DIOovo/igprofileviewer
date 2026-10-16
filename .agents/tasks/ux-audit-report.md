# UX Audit Report: ScanInsta Production Issues

**Report Generated:** October 15, 2024
**Project:** ScanInsta (Next.js 14+ with next-intl)
**Status:** CRITICAL ISSUES FOUND

---

## 执行摘要 (Executive Summary)

### 关键发现
- **发现的问题总数：** 8 个（3 🔴 严重 + 3 🟡 中等 + 2 🟢 轻微）
- **登录后 404 的根本原因：** 已识别并详细说明 — 见下文
- **用户受影响程度：** 所有新注册用户 + 跨设备使用场景

### 登录后 404 的直接根因
当用户通过 magic link 登录时，重定向链条中存在 **locale 前缀不匹配**：
1. EmailOtpSignIn 组件将用户导向 `/auth/complete` 或 `/auth/complete?returnTo=%2Faccount`
2. 但这些路径缺少 locale 前缀（应为 `/en/auth/complete` 等）
3. middleware 要求所有路由带 locale 前缀；无效的请求被转送到 `[locale]/not-found.tsx`
4. 最终用户看到 404 页面

---

## 流程健康状态检查

| 流程 | 状态 | 备注 |
|------|------|------|
| 认证 & 登录 | ❌ 错误 | magic link 重定向缺少 locale 前缀 |
| 账户页面访问 | ⚠️ 警告 | 页面存在，但登录流程失败导致无法访问 |
| 首页 & 搜索 | ✅ 正常 | 无路由问题，功能完整 |
| Post Viewer | ✅ 正常 | 无认证要求，正常工作 |
| Highlights Viewer | ✅ 正常 | 无认证要求，正常工作 |
| Anonymous Story Viewer | ✅ 正常 | 无认证要求，正常工作 |
| 价格页面 | ✅ 正常 | 功能完整，无路由问题 |
| 支付流程 | ⚠️ 警告 | 成功页面存在但支付后重定向可能缺少 locale 前缀 |
| 登出 | ⚠️ 警告 | 重定向可能缺少 locale 前缀 |
| 静态页面 (关于、隐私等) | ✅ 正常 | 正确带有 locale 前缀 |

---

## 详细问题列表

### 🔴 严重问题

---

#### 问题 #1：登录完成重定向缺少 Locale 前缀导致 404

**严重程度：** 🔴 严重  
**受影响用户：** 所有新用户（100%）  
**复现路径：**
1. 访问 `https://scaninsta.com/en/auth/sign-in`
2. 输入邮箱并点击 "Send code"
3. 检查邮箱中的 magic link
4. 点击 magic link（通常格式为 `/auth/complete?...`，缺少 `/en` 前缀）
5. **结果：** 被重定向到 404 页面

**根因分析：**
- **文件：** `app/[locale]/auth/sign-in/page.tsx`（第 18 行）
- **代码片段：**
  ```typescript
  const returnTo = requestedReturnTo === "/account" ? "/account" : "/";
  ```
  这里的 `returnTo` 没有 locale 前缀。

- **文件：** `components/auth/EmailOtpSignIn.tsx`（第 74-76 行）
- **代码片段：**
  ```typescript
  const completionUrl = returnTo === "/account"
    ? "/auth/complete?returnTo=%2Faccount"
    : "/auth/complete";
  window.location.assign(completionUrl);
  ```
  这直接分配了 `/auth/complete` 而不是 `/{locale}/auth/complete`。

- **文件：** `app/[locale]/auth/magic-link/route.ts`（第 13 行）
- **代码片段：**
  ```typescript
  new URL("/auth/complete", request.url).toString()
  ```
  同样缺少 locale 前缀。

- **middleware 配置：** `middleware.ts` 的 `localePrefix: "as-needed"` 规则要求所有非根路径都包含 locale。
- **结果：** middleware 在 `POST` 回调中找不到匹配的 locale 路由，最终转给 `[locale]/not-found.tsx`。

**修复建议：**
1. 在 `EmailOtpSignIn` 组件中获取当前 locale（通过 `useLocale()` 或从 DOM 的 `<html lang>` 属性）
2. 构建完整的 locale 化路由：`/{locale}/auth/complete?returnTo=...`
3. 同样修复 `app/[locale]/auth/magic-link/route.ts` 中的回调 URL 生成
4. 验证所有重定向都包含正确的 locale 前缀

---

#### 问题 #2：登出后可能重定向到非 Locale 化路由

**严重程度：** 🔴 严重  
**受影响用户：** 已登录用户在使用非英文 locale 时（多语言用户）  
**复现路径：**
1. 以登录用户身份访问 `https://scaninsta.com/de/account`（德语）
2. 点击 "Sign out" 按钮
3. 表单提交 `POST /auth/logout`
4. **结果：** 可能被重定向到 `/` 而不是 `/de/`，导致 locale 丢失

**根因分析：**
- **文件：** `app/[locale]/auth/logout/route.ts`（第 19 行）
- **代码片段：**
  ```typescript
  return NextResponse.redirect(new URL("/", request.url), { status: 303 });
  ```
  这个重定向硬编码了 `/`（根路径），没有保留 locale。

**修复建议：**
从 `request` 中提取当前 locale（或从路由参数获取），然后构造：
```typescript
const locale = params.locale || "en";  // 从路由参数
return NextResponse.redirect(new URL(`/${locale}`, request.url), { status: 303 });
```

---

#### 问题 #3：支付成功重定向到非 Locale 化路由

**严重程度：** 🔴 严重  
**受影响用户：** 完成支付的用户  
**复现路径：**
1. 从 `https://scaninsta.com/en/pricing` 进入支付流程
2. 完成支付
3. Waffo 根据 `successUrl` 重定向
4. **结果：** 可能重定向到 `/billing/success` 而不是 `/en/billing/success`，导致 404

**根因分析：**
- **文件：** `app/api/billing/checkout/route.ts`（第 72 行）
- **代码片段：**
  ```typescript
  const successUrl = appUrl ? `${appUrl.replace(/\/+$/, "")}/billing/success` : undefined;
  ```
  这个 URL 构建中没有 locale 前缀。

- **文件：** `app/[locale]/billing/success/page.tsx` 存在，但 API 生成的 `successUrl` 不包含 locale。

**修复建议：**
支付 API 需要知道用户的 locale。解决方案：
1. 在支付前存储 locale（可在 `intentId` 中编码或在 metadata 中）
2. 或者让客户端在 webhook 处理后进行重定向
3. 或者在 `successUrl` 中硬编码默认 locale 并让 middleware 重写

推荐方案是在支付初始化时从当前请求中获取 locale：
```typescript
// 从请求头或 body 获取 locale
const locale = /* 从某处获取 */;
const successUrl = appUrl ? `${appUrl.replace(/\/+$/, "")}/${locale}/billing/success` : undefined;
```

---

### 🟡 中等问题

---

#### 问题 #4：Account 页面认证重定向缺少 Locale 前缀

**严重程度：** 🟡 中等  
**受影响用户：** 未登录用户访问 `/account` 页面  
**复现路径：**
1. 访问 `https://scaninsta.com/en/account` 而未登录
2. 被 `getCurrentUser()` 检查拦截
3. 调用 `redirect("/auth/sign-in?returnTo=/account")`
4. **结果：** 重定向到 `/auth/sign-in` 而不是 `/en/auth/sign-in`，导致 404

**根因分析：**
- **文件：** `app/[locale]/account/page.tsx`（第 31 行）
- **代码片段：**
  ```typescript
  if (!user) redirect("/auth/sign-in?returnTo=/account");
  ```
  `redirect()` 被调用时没有 locale 前缀。

**修复建议：**
Next.js 的 `redirect()` 是相对于当前 locale 路由段的。应该改用：
```typescript
if (!user) redirect("../auth/sign-in?returnTo=/account");
```
或者使用绝对路径并包含 locale：
```typescript
// 从 params 获取 locale
const { locale } = await params;
if (!user) redirect(`/${locale}/auth/sign-in?returnTo=/${locale}/account`);
```

---

#### 问题 #5：Sign-in 页面的 returnTo 参数处理不当

**严重程度：** 🟡 中等  
**受影响用户：** 尝试从 `/account` 跳转到登录的用户  
**复现路径：**
1. 访问 `https://scaninsta.com/en/account`（未登录）
2. 被重定向到 `/auth/sign-in?returnTo=/account`
3. 完成登录后应返回 `/account`
4. **实际结果：** 由于登录流程的 locale 问题，无法完成（见问题 #1）

**根因分析：**
- **文件：** `app/[locale]/auth/sign-in/page.tsx`（第 18 行）
- **代码片段：**
  ```typescript
  const returnTo = requestedReturnTo === "/account" ? "/account" : "/";
  ```
  这里进行了值检查，但 `returnTo` 仍然缺少 locale 前缀。

- **文件：** `components/auth/EmailOtpSignIn.tsx`（第 73-76 行）
  当处理 `returnTo` 时，构建的 URL 仍然不包含 locale。

**修复建议：**
1. Sign-in 页面应该接收并验证 `returnTo` 参数
2. 确保 `returnTo` 包含正确的 locale 前缀（或由 EmailOtpSignIn 组件在运行时添加）
3. 在 `/auth/complete` 处理时，应该将用户重定向到正确的 locale 化 `returnTo` URL

---

#### 问题 #6：BillingCheckoutButton 可能导致支付后的混乱状态

**严重程度：** 🟡 中等  
**受影响用户：** 在定价页面购买的用户  
**复现路径：**
1. 访问 `https://scaninsta.com/pricing`（任何 locale）
2. 点击 "Buy" 按钮购买信用卡包
3. 完成支付后被重定向到支付成功页面
4. **潜在问题：** locale 可能在过程中丢失（见问题 #3）

**根因分析：**
- **文件：** `app/api/billing/checkout/route.ts`
- 支付 API 在生成 `successUrl` 时不知道用户的 locale，因此无法生成正确的 locale 化 URL

**修复建议：**
1. 修改 checkout API 以接收 locale 作为请求参数
2. 在客户端（BillingCheckoutButton）发送当前 locale
3. 构建正确的 locale 化 `successUrl`

---

### 🟢 轻微问题

---

#### 问题 #7：缺乏通用 Root 404 处理程序

**严重程度：** 🟢 轻微  
**受影响用户：** 访问无效根路径的用户（如 `/invalid-page`）  
**复现路径：**
1. 访问 `https://scaninsta.com/invalid-page`（没有 locale 前缀）
2. **结果：** 可能返回默认 Next.js 404 或其他意外响应，而不是自定义的 404 页面

**根因分析：**
- 项目在 `app/[locale]/not-found.tsx` 中有 locale 化的 404，但在 `app/not-found.tsx` 中没有根级别的 404 处理程序
- 当请求到达根级别的无效路由时（不匹配任何 locale 模式），可能会导致默认的 Next.js 错误页面

**修复建议：**
在 `app/not-found.tsx` 中添加根级别的 404 页面：
```typescript
export default function RootNotFound() {
  return (
    <html>
      <body>
        <p>404 - Page not found</p>
        <a href="/">Go to home</a>
      </body>
    </html>
  );
}
```

---

#### 问题 #8：API 路由缺少国际化 URL 前缀导致跨域问题的潜力

**严重程度：** 🟢 轻微  
**受影响用户：** 在特定配置下可能的跨域用户  
**复现路径：**
1. 从 `https://scaninsta.com/de/pricing` 上的 BillingCheckoutButton 进行支付
2. API 调用到 `/api/billing/checkout`（根 API 路由）
3. **潜在问题：** 某些 CDN/WAF 规则可能对 locale 化和非 locale 化请求的处理不同

**根因分析：**
- 所有 API 路由在 `app/api/` 下，没有 `app/[locale]/api/` 层
- 这是正确的设计（API 不应该被 locale 化），但要确保客户端正确调用

**修复建议：**
1. 确保所有客户端 API 调用都使用绝对路径 `/api/...`（不带 locale）
2. 在 middleware 中明确排除 API 路由，以防止 locale 重写（已正确配置）
3. 验证 CORS 和安全头不会因 locale 差异而受影响

---

## 优先修复清单

### P0（立即修复 - 阻止所有新用户）

1. **问题 #1：** 修复登录完成重定向的 locale 前缀
   - **工作量：** 小（1-2 小时）
   - **影响：** 修复后所有新用户都能登录

2. **问题 #3：** 修复支付成功重定向的 locale 前缀
   - **工作量：** 小-中（2-3 小时）
   - **影响：** 修复后支付流程恢复

3. **问题 #2：** 修复登出重定向的 locale 处理
   - **工作量：** 小（1 小时）
   - **影响：** 多语言用户的会话管理改进

### P1（本周 - 影响用户体验）

4. **问题 #4：** 修复 Account 页面认证重定向
   - **工作量：** 小（1 小时）
   - **影响：** 改进未登录用户的体验

5. **问题 #5：** 改进 returnTo 参数处理
   - **工作量：** 中（2 小时）
   - **影响：** 修复后用户登录后能正确返回目标页面

6. **问题 #6：** 改进 BillingCheckoutButton 的 locale 处理
   - **工作量：** 小-中（2 小时）
   - **影响：** 支付后用户体验改进

### P2（本月 - 长期改进）

7. **问题 #7：** 添加根级别 404 处理程序
   - **工作量：** 小（30 分钟）
   - **影响：** 改进错误处理的完整性

8. **问题 #8：** 审核 API 路由的 locale 配置
   - **工作量：** 小（1 小时）
   - **影响：** 长期的可维护性

---

## 代码位置总结

| 问题 | 相关文件 | 行号 |
|------|----------|------|
| #1 | `components/auth/EmailOtpSignIn.tsx` | 74-76 |
| #1 | `app/[locale]/auth/sign-in/page.tsx` | 18 |
| #1 | `app/[locale]/auth/magic-link/route.ts` | 13 |
| #2 | `app/[locale]/auth/logout/route.ts` | 19 |
| #3 | `app/api/billing/checkout/route.ts` | 72 |
| #4 | `app/[locale]/account/page.tsx` | 31 |
| #5 | `app/[locale]/auth/sign-in/page.tsx` | 18 |
| #5 | `components/auth/EmailOtpSignIn.tsx` | 73-76 |
| #6 | `app/api/billing/checkout/route.ts` | 72 |
| #7 | `app/` | 缺失 |
| #8 | `middleware.ts` | 配置检查 |

---

## 额外发现 & 建议

### 正面发现 ✅
- **Middleware 配置良好：** `localePrefix: "as-needed"` 和排除 API 的配置正确
- **认证架构合理：** Neon Auth 集成和 magic link 流程设计很好
- **路由结构清晰：** `[locale]` 参数化路由正确使用
- **UI 完整性：** 所有公开页面都正确实现

### 潜在的长期改进
1. **创建 locale 工具函数：** 避免手工构造 locale 化 URL
   ```typescript
   // 建议添加到 lib/i18n/routing.ts
   export function getLocalizedUrl(path: string, locale: string): string {
     return `/${locale}${path.startsWith('/') ? path : '/' + path}`;
   }
   ```

2. **使用 `useRouter().push()` 而不是 `window.location.assign()`：**
   这样 Next.js 可以在客户端处理 locale 重定向

3. **创建认证守卫中间件：**
   在 middleware 中处理认证检查，而不是在每个页面中单独处理

4. **对支付流程进行测试：**
   创建端到端测试覆盖支付成功重定向场景

---

## 结论

该项目的核心问题是 **locale 前缀在关键重定向点的缺失**，特别是在登录、登出和支付完成流程中。这些都是相对容易修复的问题（通常是 1-2 行代码），但修复顺序很重要：

1. **最优先：** 修复登录流程（#1）— 这是最严重的，阻止了所有新用户
2. **其次：** 修复支付流程（#3）— 影响收入路径
3. **然后：** 修复登出和其他重定向（#2, #4, #5）

估计总修复时间：**6-10 小时**（包括测试）

---

**审计完成日期：** 2024-10-15  
**审计人员：** 系统分析  
**下一步：** 建议立即开始 P0 问题的修复
