# Cancel and Hide Orders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Staff and customers can cancel unpaid orders; staff can hide cancelled orders; every change lands in the order history.

**Architecture:** Two new `security definer` RPCs in the live Supabase project (`riris_cancel_order`, `riris_hide_order`) following the existing `riris_*` pattern (input helpers, idempotency key + request hash, revision check, one `order_audit` row per revision bump). Lists filter `hidden_at is null`. The React app calls the RPCs through `staffOrders.ts` (staff) and `orderService.ts` (customer); pure rules live in `src/lib/orderCancellation.ts`.

**Tech Stack:** Postgres (Supabase), React 19 + TypeScript, node:test with `--experimental-strip-types`.

**Spec:** `docs/superpowers/specs/2026-12-30-cancel-and-hide-orders-design.md`

## Global Constraints

- Cancel only when `payment_status = 'pending'` and `status = 'pending'`. Never cancel paid orders; keep the `orders_check2` rule (paid ⇒ not cancelled).
- Hide only when `status = 'cancelled'`; staff only; never delete rows. Keep `order_audit` append-only and `on delete restrict`.
- Every update that bumps `orders.revision` inserts exactly one `order_audit` row with `order_revision = new revision` and `quote_revision = orders.quote_revision` (enforced by the deferred `order_commit_check` trigger).
- Staff reasons: `Customer changed mind`, `Item not available`, `Customer not reachable`, `Test order`, `Other` (+ note); reason text ≤ 300 chars. Customer reason optional.
- Live DB changes: one migration + exact rollback in `supabase/`, applied with `npx --yes supabase@3.8.0 db query --remote=zsbsvlizuisbjnbtyezq --agent no --yes -f <file>`.
- Never touch real customer orders; the only order used for live testing is the QA order `f58afbc6-23f8-4dd8-b6d8-4be7ef6c7e3e` (RE-F58AFBC6).
- Commits: explicit paths, no AI attribution.

## Review Focus

1. Double-click or retry of Cancel/Remove → one history entry, same result (idempotency key replay).
2. Stale page: staff confirms a quote or records payment while the customer's page is open → customer's cancel is refused with a readable message, not a generic error.
3. Customer sends another customer's order id → `NOT_FOUND`, nothing changes.
4. Cancelled order → quote and payment forms are hidden and the existing RPCs still refuse (`fulfillment_status <> 'pending'`).
5. Hidden orders → gone from staff list, dashboard counts and My Orders; revenue unchanged.

---

### Task 1: Database — cancel/hide RPCs, markers, list filter

**Files:**
- Create: `supabase/migrations/20261230090000_cancel_and_hide_orders.sql`
- Create: `supabase/rollback/20261230090000_cancel_and_hide_orders.sql`
- Create (scratch, not committed): `<scratchpad>/db/test_cancel_hide.sql`

**Interfaces:**
- Produces: `public.riris_cancel_order(request jsonb) returns jsonb` — request keys exactly `orderId` (uuid), `expectedRevision` (int ≥1), `idempotencyKey` (uuid), `reason` (text ≤300, optional for the order's customer, required for staff). Returns `{orderId, status:'cancelled', revision}`. Errors: `NOT_FOUND`, `CONFLICT`, `INVALID_TRANSITION`, `INVALID_REQUEST`, `FORBIDDEN`.
- Produces: `public.riris_hide_order(request jsonb) returns jsonb` — keys `orderId`, `expectedRevision`, `idempotencyKey`; staff only; returns `{orderId, hidden:true, revision}`.
- Produces: `orders` columns `cancelled_at timestamptz`, `cancelled_by uuid → users(id)`, `cancel_reason text`, `hidden_at timestamptz`, `hidden_by uuid → users(id)`; check `hidden_at is null or status = 'cancelled'`.
- Produces: `riris_staff_orders()` output gains `"cancelReason"`, `"cancelledAt"`, and excludes `hidden_at is not null`.

- [ ] **Step 1: Write the SQL test** (`test_cancel_hide.sql`, one transaction ending in `rollback;`): as role `authenticated` with JWT claims of the QA customer (`bd649695-e661-47e8-9c15-2a720f04bfc2`) on the QA order: cancel with the current revision → status `cancelled`, one `order.cancelled` audit row; replay same key → same result, still one row; `riris_confirm_delivery_quote` on it → `INVALID_TRANSITION`; `riris_hide_order` as customer → `FORBIDDEN`. Then insert the QA customer into `staff_members` (inside the same transaction) and hide → `hidden_at` set, one `order.hidden` row, `riris_staff_orders()` no longer lists it. Separately: cancel with a stale revision → `CONFLICT`; a customer cancelling an order id they don't own → `NOT_FOUND`. Use `DO` blocks that `raise exception` on any unexpected outcome, and `raise notice 'ALL CANCEL/HIDE CHECKS PASSED'` at the end.
- [ ] **Step 2: Run it before the migration** — Expected: fails with `function public.riris_cancel_order(jsonb) does not exist`.
- [ ] **Step 3: Write the migration** — columns + check; replace `order_audit_action_check` to add `'order.cancelled','order.hidden'`; the two RPCs modelled on `riris_confirm_delivery_quote` (`check_object`, `input_uuid`, `input_integer`, `input_text(…,300,true)`, `request_hash`, advisory lock on `'riris:cancel:'|'riris:hide:' || actor || key`, replay lookup by `(actor_id, action, idempotency_key)`); audit `amount_minor = coalesce(total_minor, subtotal_minor)`; non-staff actor on someone else's order raises `NOT_FOUND`; `revoke all … from public; grant execute … to authenticated`; recreate `riris_staff_orders` with the filter and new fields; `notify pgrst, 'reload schema'`. Rollback drops both functions, restores the old `riris_staff_orders` body and action check, drops the columns (only if no `order.cancelled`/`order.hidden` audit rows exist — otherwise raise and stop).
- [ ] **Step 4: Apply to live and re-run the test** — Expected: `ALL CANCEL/HIDE CHECKS PASSED`; afterwards a read-only query shows the QA order still `pending`, `hidden_at` null, and no new audit rows.
- [ ] **Step 5: Commit** migration + rollback.

### Task 2: App rules and services

**Files:**
- Create: `app/src/lib/orderCancellation.ts`
- Modify: `app/src/services/staffOrders.ts`, `app/src/services/orderService.ts`, `app/src/lib/orderDetails.ts`, `app/src/pages/admin/Dashboard.tsx`, `server/src/supabaseOrders.ts` (AdminOrder type)
- Test: `app/tests/cancel-orders.test.mjs`

**Interfaces:**
- Consumes: Task 1 RPC names and request keys.
- Produces: `CANCEL_REASONS: readonly ['Customer changed mind','Item not available','Customer not reachable','Test order','Other']`; `canCancel(order: { paymentStatus?: string; fulfillmentStatus?: string }): boolean`; `canHide(order: { fulfillmentStatus?: string }): boolean`; `staffCancelReason(choice: string, note: string): string` (throws `'Add a short note for "Other".'` when choice is `Other` and note is blank; returns `Other: <note>` trimmed to 300); `cancelErrorMessage(code: string): string`.
- Produces: `mainStaffOrders.cancel(orderId: string, expectedRevision: number, reason: string): Promise<unknown>`, `mainStaffOrders.hide(orderId: string, expectedRevision: number): Promise<unknown>` (fresh `crypto.randomUUID()` key per user action, reused on retry of the same click).
- Produces: `orderService.cancelOrder(id: string, expectedRevision: number, reason?: string): Promise<void>`; `CustomerOrder.revision?: number` mapped from `row.revision`; `AdminOrder.cancelReason: string | null`.

- [ ] **Step 1: Write failing tests** — `canCancel` true only for `{paymentStatus:'pending', fulfillmentStatus:'pending'}` (false for paid, processing, cancelled, missing fields); `canHide` true only for `cancelled`; `staffCancelReason('Other','  ')` throws, `('Other','dup order')` → `'Other: dup order'`, `('Test order','')` → `'Test order'`, 400-char note → length 300; `cancelErrorMessage('INVALID_TRANSITION')` → `'This order can no longer be cancelled: it may have been paid or already cancelled. Refresh to see its latest status.'`, `('CONFLICT')` → `'This order changed. Refresh and try again.'`, `('NOT_FOUND')` → `'Order not found.'`.
- [ ] **Step 2: Run** `node --test --experimental-strip-types tests/cancel-orders.test.mjs` — Expected: FAIL (module not found).
- [ ] **Step 3: Implement** the lib, the two staff methods (map errors through `cancelErrorMessage` inside `staffRpc` for these codes), `orderService.cancelOrder` (rpc `riris_cancel_order`, same error mapping), `revision` in `mapCustomerOrder`, and add `.is('hidden_at', null)` to `orderService.getOrders` (both the count and the data query) and to the Dashboard orders query.
- [ ] **Step 4: Run** `npm test` and `npm run typecheck` in `app/` — Expected: all pass, typecheck clean.
- [ ] **Step 5: Commit.**

### Task 3: Staff screen — cancel and remove

**Files:**
- Modify: `app/src/pages/admin/SavedOrders.tsx` (`OrderReview`)

**Interfaces:**
- Consumes: `canCancel`, `canHide`, `CANCEL_REASONS`, `staffCancelReason`, `mainStaffOrders.cancel/hide` (Task 2).

- [ ] **Step 1: Implement** — when `canCancel(order)`: a "Cancel order" form (reason `<select>` from `CANCEL_REASONS`, note textarea shown for `Other`, button "Cancel order" behind `window.confirm('Cancel order <reference>? This cannot be undone.')`). When cancelled: show "Cancelled — <cancelReason>", hide quote/payment forms (`editable` already false because `fulfillmentStatus !== 'pending'`; confirm), and show "Remove from list" behind `window.confirm('Remove <reference> from the order list? The record and its history are kept.')`. Use the existing `busy`/`lock`/`message`/`refresh()` pattern; after hide, clear the selection.
- [ ] **Step 2: Verify** `npm run typecheck`; lint shows no new problems in the file.
- [ ] **Step 3: Commit.**

### Task 4: Customer screen — cancel own unpaid order

**Files:**
- Modify: `app/src/pages/OrderDetail.tsx`, `app/src/pages/FAQ.tsx` (the "modified or cancelled within 2 hours" answer)

**Interfaces:**
- Consumes: `canCancel`, `orderService.cancelOrder` (Task 2).

- [ ] **Step 1: Implement** — when `canCancel(order)`: a "Cancel order" button opening the existing `AlertDialog` ("Cancel this order?", optional reason textarea, actions "Keep order" / "Cancel order"); on success re-fetch the order (status card already renders `cancelled`); errors shown in a `role="alert"` box. FAQ answer becomes exactly: `You can cancel an order yourself from My Orders until it has been paid. After payment, message us on WhatsApp and we'll help.`
- [ ] **Step 2: Verify** `npm run typecheck`, `npm test`.
- [ ] **Step 3: Commit.**

### Task 5: Live end-to-end check and PR

**Files:** none committed (scratch Playwright script).

- [ ] **Step 1:** Build `app/` in production mode against live into `<scratchpad>/live-dist` (served on 127.0.0.1:4173).
- [ ] **Step 2:** As the QA customer: open RE-F58AFBC6 → "Cancel order" → confirm with reason "Test order placed during site checks" → page shows Cancelled; My Orders shows it as Cancelled.
- [ ] **Step 3:** With the owner's earlier approval for temporary test staff access, add the QA account to `staff_members`; in the staff Orders screen the order shows "Cancelled — …", no quote/payment forms; "Remove from list" → gone from the list and dashboard; audit history (before removal) lists `order.cancelled`. Remove the QA account from `staff_members`; confirm `riris_current_staff` is false for it.
- [ ] **Step 4:** As the QA customer: My Orders no longer lists RE-F58AFBC6.
- [ ] **Step 5:** Push branch, open PR (Summary / Evidence / Merge danger), wait for green checks, report to owner; do not merge without their yes.
