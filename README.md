# 🎓 Stripe Demo - Classroom Demo

A project for demonstrating Stripe payment integration in class, including:

1. **One-time Payment (Checkout)** - Use Stripe Checkout to process a $12.34 payment
2. **Subscription** - Create a PRO ($9.99/mo) or PLUS ($19.99/mo) subscription
3. **Change Plan** - Upgrade or downgrade an existing subscription (proration calculated automatically)
4. **Webhook Live Log** - View all events sent by Stripe in real time

---

## 🚀 Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Stripe (Sandbox/Test Mode)

#### Get API Keys
1. Log in to the [Stripe Dashboard](https://dashboard.stripe.com/test/apikeys)
2. Make sure you are in **Test mode** (toggle in the top-right corner)
3. Copy your **Secret key** (sk_test_xxx)

#### Create Subscription Products and Prices
1. Go to [Products](https://dashboard.stripe.com/test/products)
2. Click **Add product**
3. Create two subscription products:

**PRO Plan:**
- Name: `PRO Plan`
- Price: `$9.99` / month (recurring)
- Copy the Price ID after creation (price_xxx)

**PLUS Plan:**
- Name: `PLUS Plan`
- Price: `$19.99` / month (recurring)
- Copy the Price ID after creation (price_yyy)

#### Update the .env File

```env
STRIPE_SECRET_KEY=sk_test_your_key
STRIPE_WEBHOOK_SECRET=   # Leave blank for now; configure in the next step
DOMAIN=http://localhost:4242
PRICE_PRO=price_xxx      # Price ID for PRO
PRICE_PLUS=price_yyy     # Price ID for PLUS
```

### 3. Start the Server

```bash
npm start
```

Server runs at http://localhost:4242

### 4. Configure Webhook (Local Testing)

Open a new terminal and run the Stripe CLI:

```bash
# Install Stripe CLI (if not already installed)
brew install stripe/stripe-cli/stripe

# Log in
stripe login

# Forward webhooks to local server
stripe listen --all-snapshot --forward-to localhost:4242/webhook
```

Copy the displayed webhook signing secret (whsec_xxx) into `STRIPE_WEBHOOK_SECRET` in your `.env` file.

---

## 📱 Demo Walkthrough

### Flow 1: One-time Payment

1. Open http://localhost:4242
2. Click **"💳 Pay $12.34"**
3. Complete the payment using a test card
4. Observe the webhook event log

### Flow 2: Subscribe + Upgrade

1. Click **"🚀 Subscribe PRO"** to create a PRO subscription
2. Complete the payment using a test card
3. Click **"🔄 Load Last Subscription"** to load the subscription ID
4. Click **"⬆️ Upgrade to PLUS"** to upgrade
5. Observe the webhook events:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `invoice.paid`

---

## 💳 Test Card Numbers

| Card Number | Scenario |
|-------------|----------|
| `4242 4242 4242 4242` | Successful payment |
| `4000 0000 0000 3220` | 3D Secure authentication |
| `4000 0000 0000 9995` | Payment failure |

Other fields can be anything:
- Expiry: any future date
- CVC: any 3 digits
- ZIP: any 5 digits

---

## 🔔 Key Webhook Events

| Event | Description |
|-------|-------------|
| `checkout.session.completed` | Checkout complete — grant access or fulfill order |
| `customer.subscription.created` | New subscription created |
| `customer.subscription.updated` | Subscription updated (upgrade/downgrade/cancel) |
| `invoice.paid` | Invoice paid successfully |
| `invoice.payment_succeeded` | Payment succeeded (includes billing reason, amount, etc.) |
| `payment_intent.succeeded` | Payment intent succeeded (one-time payment) |

---


