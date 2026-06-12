// Load .env.local first; fall back to .env without overwriting existing variables
require("dotenv").config({ path: ".env.local" });
require("dotenv").config(); // .env as fallback, will not overwrite existing variables

const express = require("express");
const bodyParser = require("body-parser");
const Stripe = require("stripe");

const path = require("path");

const app = express();
const stripe = Stripe(process.env.STRIPE_SECRET_KEY);

// Store demo data (for classroom demo only; use a database in production)
let demoData = {
  lastSubscriptionId: null,
  lastCustomerId: null,
  webhookEvents: [],
};

// 1) Standard JSON middleware (for checkout session creation)
app.use("/api", express.json());

// 2) Static page
app.get("/", (_, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

/**
 * A) One-time payment: create a checkout session
 */
app.post("/api/create-checkout-session", async (req, res) => {
  // Demo: hardcoded $12.34 line item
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
 * B) Subscription: create a subscription checkout session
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
 * C) Change plan: update subscription price (proration calculated automatically)
 * Classroom tip: print the subscription_id in the webhook, then copy it here
 */
app.post("/api/change-plan", async (req, res) => {
  const { subscriptionId, targetPlan } = req.body;
  const newPrice =
    targetPlan === "PLUS" ? process.env.PRICE_PLUS : process.env.PRICE_PRO;

  // Retrieve current subscription items
  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  const itemId = sub.items.data[0].id;

  const updated = await stripe.subscriptions.update(subscriptionId, {
    items: [{ id: itemId, price: newPrice }],
    proration_behavior: "create_prorations",
  });

  res.json({ subscriptionId: updated.id, status: updated.status });
});

/**
 * Webhook: must use raw body
 */
app.post(
  "/webhook",
  bodyParser.raw({ type: "application/json" }),
  (req, res) => {
    const sig = req.headers["stripe-signature"];
    let event;
    
    try {
      // Verify signature if STRIPE_WEBHOOK_SECRET is configured
      if (process.env.STRIPE_WEBHOOK_SECRET) {
        event = stripe.webhooks.constructEvent(
          req.body,
          sig,
          process.env.STRIPE_WEBHOOK_SECRET
        );
      } else {
        // Demo mode: skip signature verification, parse directly
        event = JSON.parse(req.body.toString());
      }
    } catch (err) {
      console.log(`⚠️ Webhook signature verification failed.`, err.message);
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log(`🔔 Webhook received: ${event.type}`);
    console.log(`   Event ID: ${event.id}`);
    
    // Extract key fields for demo display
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
        // Save subscription ID for demo use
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

    // Save event for frontend display
    demoData.webhookEvents.unshift({
      type: event.type,
      time: new Date().toLocaleTimeString(),
      data: keyData,
    });
    // Keep only the latest 20 events
    if (demoData.webhookEvents.length > 20) {
      demoData.webhookEvents = demoData.webhookEvents.slice(0, 20);
    }

    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

    res.json({ received: true });
  }
);

// Get demo data
app.get("/api/demo-data", (req, res) => {
  res.json(demoData);
});

// Get webhook event list
app.get("/api/webhook-events", (req, res) => {
  res.json({ events: demoData.webhookEvents });
});

// Clear events
app.post("/api/clear-events", (req, res) => {
  demoData.webhookEvents = [];
  res.json({ cleared: true });
});

app.get("/success", (req, res) => {
  res.send(`Success! session_id=${req.query.session_id}`);
});
app.get("/cancel", (_, res) => res.send("Canceled"));

app.listen(4242, () => console.log("Server running on http://localhost:4242"));
