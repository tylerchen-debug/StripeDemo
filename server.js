// 优先加载 .env.local，如果不存在则加载 .env
require("dotenv").config({ path: ".env.local" });
require("dotenv").config(); // .env 作为后备，不会覆盖已存在的变量

const express = require("express");
const bodyParser = require("body-parser");
const Stripe = require("stripe");

const path = require("path");

const app = express();
const stripe = Stripe(process.env.STRIPE_SECRET_KEY);

// 存储演示数据（课堂演示用，生产环境请用数据库）
let demoData = {
  lastSubscriptionId: null,
  lastCustomerId: null,
  webhookEvents: [],
};

// 1) 普通 JSON API（创建 checkout session 用）
app.use("/api", express.json());

// 2) 静态页面
app.get("/", (_, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

/**
 * A) 一次性支付：创建 checkout session
 */
app.post("/api/create-checkout-session", async (req, res) => {
  // 演示用：写死一个 $12.34 的 line item
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [
      {
        price_data: {
          currency: "usd",
          product_data: { name: "AI Design Checkout Demo" },
          unit_amount: 1234,
        },
        quantity: 1,
      },
    ],
    success_url: `${process.env.DOMAIN}/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.DOMAIN}/cancel`,
    metadata: { order_id: "demo_order_001" }, 
  });

  res.json({ url: session.url, id: session.id });
});

/**
 * B) 订阅：创建 subscription checkout session
 */
app.post("/api/create-subscription-session", async (req, res) => {
  const { plan } = req.body; // "PRO" or "PLUS"
  const price =
    plan === "PLUS" ? process.env.PRICE_PLUS : process.env.PRICE_PRO;

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price, quantity: 1 }],
    success_url: `${process.env.DOMAIN}/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.DOMAIN}/cancel`,
    metadata: { user_id: "demo_user_001", target_plan: plan || "PRO" },
  });

  res.json({ url: session.url, id: session.id });
});

/**
 * C) 订阅升级：更新 subscription price（proration 默认会算）
 * 课堂演示建议：先在 webhook 里打印 subscription_id，再复制回来调用这个接口
 */
app.post("/api/change-plan", async (req, res) => {
  const { subscriptionId, targetPlan } = req.body;
  const newPrice =
    targetPlan === "PLUS" ? process.env.PRICE_PLUS : process.env.PRICE_PRO;

  // 读取 subscription 当前 items
  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  const itemId = sub.items.data[0].id;

  const updated = await stripe.subscriptions.update(subscriptionId, {
    items: [{ id: itemId, price: newPrice }],
    proration_behavior: "create_prorations",
  });

  res.json({ subscriptionId: updated.id, status: updated.status });
});

/**
 * Webhook：一定要 raw body
 */
app.post(
  "/webhook",
  bodyParser.raw({ type: "application/json" }),
  (req, res) => {
    const sig = req.headers["stripe-signature"];
    let event;
    
    try {
      // 如果配置了 STRIPE_WEBHOOK_SECRET，则验证签名
      if (process.env.STRIPE_WEBHOOK_SECRET) {
        event = stripe.webhooks.constructEvent(
          req.body,
          sig,
          process.env.STRIPE_WEBHOOK_SECRET
        );
      } else {
        // 演示模式：不验签，直接解析
        event = JSON.parse(req.body.toString());
      }
    } catch (err) {
      console.log(`⚠️ Webhook signature verification failed.`, err.message);
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log(`🔔 Webhook received: ${event.type}`);
    console.log(`   Event ID: ${event.id}`);
    
    // 提取关键信息用于演示
    let keyData = {};
    
    switch (event.type) {
      case "checkout.session.completed":
        const session = event.data.object;
        keyData = {
          mode: session.mode,
          customer: session.customer,
          subscription: session.subscription,
          payment_status: session.payment_status,
          amount_total: session.amount_total,
          metadata: session.metadata,
        };
        // 保存订阅 ID 供演示使用
        if (session.subscription) {
          demoData.lastSubscriptionId = session.subscription;
          demoData.lastCustomerId = session.customer;
        }
        console.log("   ✅ Checkout completed!");
        console.log("   Mode:", session.mode);
        console.log("   Customer:", session.customer);
        if (session.subscription) {
          console.log("   Subscription:", session.subscription);
        }
        console.log("   Key Data:", JSON.stringify(keyData, null, 2));
        break;

      case "customer.subscription.created":
        const subCreated = event.data.object;
        keyData = {
          subscription_id: subCreated.id,
          customer: subCreated.customer,
          status: subCreated.status,
          plan: subCreated.items.data[0]?.price?.id,
        };
        demoData.lastSubscriptionId = subCreated.id;
        console.log("   🆕 Subscription created!");
        console.log("   Subscription ID:", subCreated.id);
        console.log("   Status:", subCreated.status);
        console.log("   Key Data:", JSON.stringify(keyData, null, 2));
        break;

      case "customer.subscription.updated":
        const subUpdated = event.data.object;
        keyData = {
          subscription_id: subUpdated.id,
          status: subUpdated.status,
          plan: subUpdated.items.data[0]?.price?.id,
          cancel_at_period_end: subUpdated.cancel_at_period_end,
        };
        console.log("   🔄 Subscription updated!");
        console.log("   Subscription ID:", subUpdated.id);
        console.log("   New Plan:", subUpdated.items.data[0]?.price?.id);
        console.log("   Key Data:", JSON.stringify(keyData, null, 2));
        break;

      case "invoice.paid":
        const invoice = event.data.object;
        keyData = {
          invoice_id: invoice.id,
          customer: invoice.customer,
          amount_paid: invoice.amount_paid,
          subscription: invoice.subscription,
        };
        console.log("   💰 Invoice paid!");
        console.log("   Amount:", (invoice.amount_paid / 100).toFixed(2), invoice.currency.toUpperCase());
        console.log("   Key Data:", JSON.stringify(keyData, null, 2));
        break;

      case "invoice.payment_succeeded":
        const invoiceSuccess = event.data.object;
        keyData = {
          invoice_id: invoiceSuccess.id,
          amount: invoiceSuccess.amount_paid,
          billing_reason: invoiceSuccess.billing_reason,
        };
        console.log("   ✅ Payment succeeded!");
        console.log("   Key Data:", JSON.stringify(keyData, null, 2));
        break;

      case "payment_intent.succeeded":
        const paymentIntent = event.data.object;
        keyData = {
          payment_intent_id: paymentIntent.id,
          amount: paymentIntent.amount,
          currency: paymentIntent.currency,
        };
        console.log("   💳 Payment intent succeeded!");
        console.log("   Amount:", (paymentIntent.amount / 100).toFixed(2), paymentIntent.currency.toUpperCase());
        console.log("   Key Data:", JSON.stringify(keyData, null, 2));
        break;

      default:
        keyData = { raw: "See server logs for full event data" };
        console.log("   📦 Event data:", JSON.stringify(event.data.object, null, 2).substring(0, 500));
    }

    // 保存事件用于前端显示
    demoData.webhookEvents.unshift({
      type: event.type,
      time: new Date().toLocaleTimeString(),
      data: keyData,
    });
    // 只保留最近 20 条
    if (demoData.webhookEvents.length > 20) {
      demoData.webhookEvents = demoData.webhookEvents.slice(0, 20);
    }

    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

    res.json({ received: true });
  }
);

// 获取演示数据
app.get("/api/demo-data", (req, res) => {
  res.json(demoData);
});

// 获取 webhook 事件列表
app.get("/api/webhook-events", (req, res) => {
  res.json({ events: demoData.webhookEvents });
});

// 清空事件
app.post("/api/clear-events", (req, res) => {
  demoData.webhookEvents = [];
  res.json({ cleared: true });
});

app.get("/success", (req, res) => {
  res.send(`Success! session_id=${req.query.session_id}`);
});
app.get("/cancel", (_, res) => res.send("Canceled"));

app.listen(4242, () => console.log("Server running on http://localhost:4242"));
