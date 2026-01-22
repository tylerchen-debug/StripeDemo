# 🎓 Stripe Demo - 课堂演示

这是一个用于课堂演示 Stripe 支付集成的项目，包含：

1. **一次性支付 (Checkout)** - 使用 Stripe Checkout 完成 $12.34 的支付
2. **订阅开通 (Subscription)** - 创建 PRO ($9.99/月) 或 PLUS ($19.99/月) 订阅
3. **订阅升级 (Change Plan)** - 升级/降级现有订阅（自动计算 proration）
4. **Webhook 实时日志** - 查看 Stripe 发送的所有事件

---

## 🚀 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 配置 Stripe (Sandbox/Test Mode)

#### 获取 API Keys
1. 登录 [Stripe Dashboard](https://dashboard.stripe.com/test/apikeys)
2. 确保切换到 **Test mode** (右上角开关)
3. 复制 **Secret key** (sk_test_xxx)

#### 创建订阅产品和价格
1. 进入 [Products](https://dashboard.stripe.com/test/products)
2. 点击 **Add product**
3. 创建两个订阅产品：

**PRO Plan:**
- Name: `PRO Plan`
- Price: `$9.99` / month (recurring)
- 创建后复制 Price ID (price_xxx)

**PLUS Plan:**
- Name: `PLUS Plan`  
- Price: `$19.99` / month (recurring)
- 创建后复制 Price ID (price_yyy)

#### 更新 .env 文件

```env
STRIPE_SECRET_KEY=sk_test_你的密钥
STRIPE_WEBHOOK_SECRET=   # 先留空，下一步配置
DOMAIN=http://localhost:4242
PRICE_PRO=price_xxx      # PRO 的 Price ID
PRICE_PLUS=price_yyy     # PLUS 的 Price ID
```

### 3. 启动服务器

```bash
npm start
```

服务器运行在 http://localhost:4242

### 4. 配置 Webhook (本地测试)

打开新终端，运行 Stripe CLI：

```bash
# 安装 Stripe CLI (如果没有)
brew install stripe/stripe-cli/stripe

# 登录
stripe login

# 转发 webhook 到本地
stripe listen --forward-to localhost:4242/webhook
```

复制显示的 webhook signing secret (whsec_xxx) 到 `.env` 的 `STRIPE_WEBHOOK_SECRET`

---

## 📱 演示流程

### 流程一：一次性支付

1. 打开 http://localhost:4242
2. 点击 **"💳 Pay $12.34"**
3. 使用测试卡完成支付
4. 观察 Webhook 事件日志

### 流程二：订阅开通 + 升级

1. 点击 **"🚀 Subscribe PRO"** 创建 PRO 订阅
2. 使用测试卡完成支付
3. 点击 **"🔄 Load Last Subscription"** 加载订阅 ID
4. 点击 **"⬆️ Upgrade to PLUS"** 升级到 PLUS
5. 观察 Webhook 事件：
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `invoice.paid`

---

## 💳 测试卡号

| 卡号 | 场景 |
|------|------|
| `4242 4242 4242 4242` | 成功支付 |
| `4000 0000 0000 3220` | 3D Secure 验证 |
| `4000 0000 0000 9995` | 支付失败 |

其他信息随意填写：
- 有效期：任意未来日期
- CVC：任意 3 位数
- 邮编：任意 5 位数

---

## 🔔 关键 Webhook 事件

| 事件 | 说明 |
|------|------|
| `checkout.session.completed` | 结账完成，可以发放商品/开通服务 |
| `customer.subscription.created` | 新订阅创建 |
| `customer.subscription.updated` | 订阅更新（升级/降级/取消） |
| `invoice.paid` | 发票支付成功 |
| `invoice.payment_succeeded` | 发票付款成功（包含账单原因、金额等详情） |
| `payment_intent.succeeded` | 支付意图成功（一次性支付） |

---


