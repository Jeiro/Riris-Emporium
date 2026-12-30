# Cancel and hide orders — design

Date: 2026-12-30 · Status: approved by the owner in conversation · Size: small change

## Why

The shop has no way to cancel an order or clear one out of view. Test and junk
orders (e.g. the QA order RE-F58AFBC6) sit in the staff dashboard and the
customer's My Orders forever, and an order that falls through before payment has
nowhere to go.

## Goals

- Staff can cancel any order whose payment has **not** been recorded, with a reason.
- Customers can cancel their own order before it is paid.
- Cancelled orders show as "Cancelled" to staff and the customer.
- Staff can **hide** ("Remove from list") a cancelled order: it disappears from the
  staff order list and dashboard and from the customer's My Orders.
- Every cancel and hide is recorded in the order's existing history (who, when, why).

## Non-goals

- Cancelling paid orders. The owner chose: once payment is recorded, the order goes
  through to delivery; any refund is arranged privately on WhatsApp.
- Erasing orders. Hiding never deletes; the record and its history stay.
- Refund handling, stock restoration (unpaid orders never had stock taken: stock is
  only reduced when a paid order starts processing), revenue changes (revenue counts
  recorded payments only).

## Anti-goals

- A real sale's record or history can be lost.
- A paid, processing, shipped or delivered order can be cancelled by anyone.
- A customer can cancel or hide someone else's order.
- A cancelled order can still get a delivery quote or a payment recorded.

## Constraints (from the live database, 2026-12-30)

- `orders.status` already allows `cancelled`; a check forbids `payment_status = 'paid'`
  together with `status = 'cancelled'`. Keep that rule.
- Order history (`riris_private.order_audit`) is append-only (trigger) and blocks
  order deletion (`on delete restrict`). Keep both.
- All order changes go through `security definer` RPCs using
  `riris_private.require_order_actor`; customers have select-only access to orders.
- Staff = `riris_private.staff_members`. Live DB changes are recorded as a migration
  plus an exact rollback in `supabase/`, applied by hand with the owner's OK.

## Approaches

1. **Hide, keep records (chosen).** "Remove from list" only on cancelled orders; sets
   a hidden marker; lists filter it out. Nothing is erased.
2. Truly erase. Rejected by the owner: requires disabling the history protection,
   and a mistaken erase of a real order would leave no record.
3. Cancel paid orders too (with stock return, revenue removal, refund reminder).
   Rejected by the owner in favour of unpaid-only.

## Decided

- Cancel is allowed only while payment is pending and the order is not already
  cancelled. Staff give a reason (choices: customer changed mind, item not
  available, customer not reachable, test order, other + note). Customers confirm
  in a dialog; their reason is optional.
- Hide is staff-only and only for cancelled orders. Customers see a cancelled order
  as "Cancelled" until staff remove it.
- Quote confirmation and payment recording refuse cancelled orders.
- Cancel and hide each write an `order_audit` entry; the staff "View audit history"
  shows them.

## Left to the builder

- Column names for the hidden/cancel markers, the RPC names and request shapes,
  following the existing `riris_*` conventions (idempotency, revision checks, error
  codes such as `CONFLICT` / `INVALID_TRANSITION`).
- Exact placement and wording of the buttons and dialogs, in the site's current style.
- Whether a direct link to a hidden order still opens for its customer (acceptable
  either way; hiding is tidying, not access control).
- How to verify on live without touching real customer orders: the QA order
  RE-F58AFBC6 is available to cancel and hide as the end-to-end test.
