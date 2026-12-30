# New-order alerts — options for the owner to choose

Status: research only. Nothing built, because the channel and the accounts it needs are
the owner's decisions, and every option needs a key that only the owner should create.

## The problem
When a customer places an order on the site, nobody at the shop is told. Staff only find it
if the customer messages on WhatsApp or someone opens the admin Orders screen.

## What already exists in the code
`server/src/shopNotification.ts` + `app/api/shop-notifications.ts` (built earlier, never
switched on) send each new order to the shop's WhatsApp number (2348072105878) through
Meta's official **WhatsApp Business Cloud API**:
- message = order reference, customer name, a wa.me link to the customer, delivery
  address, items and subtotal, split into parts of up to 700 characters;
- off unless `RIRIS_SHOP_NOTIFICATIONS=true` and every key is set, production only.

Missing pieces:
1. Database queue: `riris_claim_shop_notification` / `riris_finish_shop_notification` do
   not exist on live (not in `supabase/live-schema-snapshot.sql`).
2. Something to run it: no Vercel cron, no database webhook.
3. Accounts and keys: a Meta Business account with a WhatsApp Cloud API number, an
   approved message template, an access token, and a Supabase **secret** key on Vercel
   (`RIRIS_WORKER_SUPABASE_KEY`, `sb_secret_…`).

## Options

| | A. WhatsApp (existing code) | B. Telegram bot | C. Email |
|---|---|---|---|
| Where staff see it | Shop's WhatsApp | Telegram app (phone push) | Inbox |
| Setup by owner | Meta Business verification, new sending number, template approval (days) | Create bot with @BotFather, add staff to a group (10 minutes) | Sign up to an email service (e.g. Resend), verify a domain or sender |
| Cost | Meta charges per business-initiated message (small, per message) | Free | Free tier is enough |
| Build left | queue + trigger (code to send exists) | queue + trigger + ~40 lines to send | queue + trigger + ~40 lines to send |
| Reliability | High, but template wording is locked by Meta | High | Can land in spam |

Trigger (same for all): a Supabase **Database Webhook** on new `orders` rows calling a
Vercel function with a shared secret header. No queue table or cron needed for a shop of
this size; a failed send is retried by Supabase's webhook retries. (The existing queue
design is sturdier but needs the secret database key on Vercel.)

## My recommendation
**B, Telegram**, to get alerts working this week at no cost, with the message text the
existing WhatsApp code already builds. Keep A for later if the owner wants everything in
WhatsApp and is ready for Meta's setup.

## What I need from the owner to build it
- Which option (A, B or C).
- For B: create the bot with @BotFather and put its token in Vercel yourself
  (`TELEGRAM_BOT_TOKEN`, never in chat), create a group with Merhime and Ejiro and add the bot.
- For the webhook: OK to add a database webhook on `orders` (I would write it as a
  migration; the shared secret is set by the owner in Vercel and Supabase).
