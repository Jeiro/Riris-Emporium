import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { AdminOrder } from '../../../../server/src/supabaseOrders';
import { AdminLayout } from '../../components/layout/AdminLayout';
import { mainStore } from '../../lib/mainStore';
import { mainStaffOrders } from '../../services/staffOrders';
import { savedOrderService } from '../../services/savedOrderService';
import { verifiedSession } from '../../lib/verifiedSession';
import { checkoutAttempt, completeCheckoutAttempt } from '../../lib/checkoutAttempt';
import { ngnToMinor } from '../../lib/adminAmounts';
import { CANCEL_REASONS, attemptKeys, canCancel, canHide, staffCancelReason } from '../../lib/orderCancellation';

// Module-level: a retry after a timeout reuses its key even if the panel re-renders.
const staffAttempts = attemptKeys();

const staffService = mainStore ? mainStaffOrders : savedOrderService;
const money = (minor: number | null) => minor === null ? 'Awaiting delivery quote' : `₦${(minor / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;
const field = 'w-full p-3 border border-[#D4C4A8] rounded-lg bg-[#FAF7F2]';
const button = 'px-4 py-2 rounded-lg bg-[#8B5A2B] text-white disabled:opacity-50';

export function SavedOrders({ owner }: { owner: string }) {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [revenue, setRevenue] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const generation = useRef({ value: 0 });
  const current = useCallback(() => verifiedSession.getState().userId === owner, [owner]);
  const reload = useCallback(async () => {
    const request = ++generation.current.value;
    setLoading(true); setError(''); setOrders([]); setRevenue(null);
    try {
      const [rows, totals] = await Promise.all([staffService.listAdmin(), staffService.revenue()]);
      if (request !== generation.current.value || !current()) return;
      setOrders(rows); setRevenue(totals.verifiedRevenueMinor);
    } catch (err) {
      if (request === generation.current.value && current()) setError(err instanceof Error ? err.message : 'Could not load orders.');
    } finally { if (request === generation.current.value && current()) setLoading(false); }
  }, [current]);
  useEffect(() => {
    const counter = generation.current;
    const timer = setTimeout(() => void reload(), 0);
    return () => { clearTimeout(timer); counter.value++; };
  }, [reload]);
  const order = orders.find(row => row.id === selected);
  return <AdminLayout><div className="p-6 lg:p-8 text-[#5D3A1A]">
    <div className="flex justify-between gap-4 mb-6"><h1 className="text-3xl font-bold">Orders</h1>
      <button className={button} disabled={loading} onClick={() => void reload()}>Refresh orders</button></div>
    <p className="mb-4">Verified bank payments: {revenue === null ? 'Unavailable' : money(revenue)}</p>
    <p className="mb-4 text-sm">Showing the latest 100 orders.</p>
    {error && <p role="alert" className="p-4 bg-red-50 text-red-700 rounded-lg mb-4">{error}</p>}
    {loading ? <p role="status">Loading orders…</p> : !error && orders.length === 0 ? <p>No orders found.</p> : null}
    {!loading && <div className="bg-white rounded-2xl border border-[#E8DFD0] overflow-x-auto mb-6"><table className="w-full text-sm">
      <thead><tr>{['Order', 'Customer', 'Product subtotal', 'Final amount', 'Quote', 'Payment', 'Fulfillment', 'Review'].map(label => <th className="p-3 text-left" key={label}>{label}</th>)}</tr></thead>
      <tbody>{orders.map(row => <tr key={row.id} className="border-t border-[#E8DFD0]">
        <td className="p-3 break-all">{row.reference}</td><td className="p-3">{row.customer.firstName} {row.customer.lastName}</td>
        <td className="p-3">{money(row.subtotalMinor)}</td><td className="p-3">{money(row.totalMinor)}</td>
        <td className="p-3">{row.quoteStatus.replaceAll('_', ' ')}</td><td className="p-3">{row.paymentStatus}</td><td className="p-3">{row.fulfillmentStatus}</td>
        <td className="p-3"><button className={button} onClick={() => setSelected(row.id)}>Review order</button></td>
      </tr>)}</tbody></table></div>}
    {order && <OrderReview key={`${order.id}:${order.revision}`} order={order} owner={owner} refresh={reload} onRemoved={() => setSelected(null)} />}
  </div></AdminLayout>;
}
function OrderReview({ order, owner, refresh, onRemoved }: { order: AdminOrder; owner: string; refresh: () => Promise<void>; onRemoved: () => void }) {
  const [cancelChoice, setCancelChoice] = useState('');
  const [cancelNote, setCancelNote] = useState('');
  const [fee, setFee] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [informed, setInformed] = useState(false);
  const [credited, setCredited] = useState(false);
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [message, setMessage] = useState('');
  const [history, setHistory] = useState<Record<string, unknown>[] | null>(null);
  const current = () => verifiedSession.getState().userId === owner;
  const editable = order.paymentStatus === 'pending' && order.fulfillmentStatus !== 'cancelled';
  async function submit(event: FormEvent, kind: 'quote' | 'payment') {
    event.preventDefault();
    if (lock.current || !current()) return;
    lock.current = true; setBusy(true); setMessage('');
    try {
      let request: Record<string, unknown>;
      if (kind === 'quote') {
        if (!informed || !reason.trim()) throw new Error('Record the agreement and confirm the customer has been informed.');
        request = { orderId: order.id, expectedRevision: order.revision, deliveryMinor: ngnToMinor(fee), currency: 'NGN', reason: reason.trim(), customerInformed: true };
      } else {
        if (!credited || order.quoteStatus !== 'confirmed' || order.totalMinor === null) throw new Error('Verify actual bank credit against a confirmed final quote first.');
        const received = ngnToMinor(amount);
        if (received !== order.totalMinor) throw new Error('The received amount must match the confirmed final amount exactly.');
        request = { orderId: order.id, expectedRevision: order.revision, expectedQuoteRevision: order.quoteRevision,
          amountMinor: received, currency: 'NGN', bankCreditConfirmed: true, ...(reference.trim() ? { transactionReference: reference.trim() } : {}) };
      }
      const idempotencyKey = await checkoutAttempt(sessionStorage, owner, { kind, request });
      if (!current()) return;
      await (kind === 'quote' ? staffService.quote : staffService.verifyPayment)({ ...request, idempotencyKey });
      if (!current()) return;
      completeCheckoutAttempt(sessionStorage, owner, idempotencyKey);
      setMessage('Saved. Refreshing the recorded order…');
      await refresh();
    } catch (err) { if (current()) setMessage(err instanceof Error ? err.message : 'Could not confirm this operation. Retry the same request.'); }
    finally { lock.current = false; if (current()) setBusy(false); }
  }
  const nextStatus = mainStore && order.paymentStatus === 'paid'
    ? ({pending:'Start processing',processing:'Mark as shipped',shipped:'Mark as delivered'} as Record<string,string>)[order.fulfillmentStatus] : undefined;
  async function advance() {
    if (lock.current || !current()) return;
    lock.current = true; setBusy(true); setMessage('');
    try { await mainStaffOrders.advance(order.id,order.fulfillmentStatus); if (current()) await refresh(); }
    catch (err) { if (current()) setMessage(err instanceof Error ? err.message : 'Could not update fulfillment.'); }
    finally { lock.current = false; if (current()) setBusy(false); }
  }
  // Cancel and remove only exist on the live store (the demo service has no audited command).
  async function cancel(event: FormEvent) {
    event.preventDefault();
    if (lock.current || !current()) return;
    let why: string;
    try { why = staffCancelReason(cancelChoice, cancelNote); } catch (err) { setMessage(err instanceof Error ? err.message : 'Choose a reason for cancelling.'); return; }
    if (!window.confirm(`Cancel order ${order.reference}? This cannot be undone.`)) return;
    lock.current = true; setBusy(true); setMessage('');
    const signature = `cancel:${order.id}:${order.revision}:${why}`;
    try { await mainStaffOrders.cancel(order.id, order.revision, why, staffAttempts.for(signature)); staffAttempts.done(signature); if (current()) await refresh(); }
    catch (err) { if (current()) setMessage(err instanceof Error ? err.message : 'The order could not be updated. Refresh and try again.'); }
    finally { lock.current = false; if (current()) setBusy(false); }
  }
  async function remove() {
    if (lock.current || !current()) return;
    if (!window.confirm(`Remove ${order.reference} from the order list? The record and its history are kept.`)) return;
    lock.current = true; setBusy(true); setMessage('');
    const signature = `hide:${order.id}:${order.revision}`;
    try { await mainStaffOrders.hide(order.id, order.revision, staffAttempts.for(signature)); staffAttempts.done(signature); if (current()) { onRemoved(); await refresh(); } }
    catch (err) { if (current()) setMessage(err instanceof Error ? err.message : 'The order could not be updated. Refresh and try again.'); }
    finally { lock.current = false; if (current()) setBusy(false); }
  }
  async function loadHistory() {
    if (lock.current) return;
    lock.current = true; setBusy(true); setMessage(''); setHistory(null);
    try { const result = await staffService.history(order.id); if (current()) setHistory(result); }
    catch (err) { if (current()) setMessage(err instanceof Error ? err.message : 'History unavailable.'); }
    finally { lock.current = false; if (current()) setBusy(false); }
  }
  return <section className="bg-white rounded-2xl border border-[#E8DFD0] p-5 space-y-4">
    <h2 className="text-xl font-bold break-all">{order.reference}</h2>
    <p>{order.customer.firstName} {order.customer.lastName} · {order.customer.email} · {order.customer.phone}</p>
    <p>{[order.customer.address, order.customer.city, order.customer.state, order.customer.zipCode].filter(Boolean).join(', ')}</p>
    <ul>{order.items.map(item => <li key={item.productId}>{item.name} × {item.quantity} — {money(item.lineAmountMinor)}</li>)}</ul>
    <p>Verified product subtotal: {money(order.subtotalMinor)}. Delivery: {order.deliveryMinor === null ? 'Not agreed' : money(order.deliveryMinor)}. Final amount: {money(order.totalMinor)}.</p>
    <p>Order revision {order.revision}; quote revision {order.quoteRevision}. {order.quotedAt ? `Quote confirmed ${new Date(order.quotedAt).toLocaleString()}` : 'Awaiting delivery quote'}</p>
    {message && <p role="status" className="p-3 bg-[#FAF7F2]">{message}</p>}
    {editable ? <div className="grid md:grid-cols-2 gap-6">
      <form onSubmit={event => void submit(event, 'quote')} className="space-y-3">
        <h3 className="font-bold">Confirm delivery quote</h3>
        <label className="block">Agreed delivery fee (NGN)<input className={field} value={fee} onChange={e => setFee(e.target.value)} inputMode="decimal" required disabled={busy} /></label>
        <label className="block">Agreement or revision reason<textarea className={field} value={reason} onChange={e => setReason(e.target.value)} maxLength={300} required disabled={busy} /></label>
        <label className="block"><input type="checkbox" checked={informed} onChange={e => setInformed(e.target.checked)} required disabled={busy} /> I have informed the customer of this agreed final amount.</label>
        <button className={button} disabled={busy}>Confirm final quote</button>
      </form>
      <form onSubmit={event => void submit(event, 'payment')} className="space-y-3">
        <h3 className="font-bold">Verify bank payment</h3>
        <p className="text-sm">Confirm bank credit independently. A screenshot or WhatsApp message is insufficient.</p>
        <label className="block">Bank credit received (NGN)<input className={field} value={amount} onChange={e => setAmount(e.target.value)} inputMode="decimal" required disabled={busy || order.quoteStatus !== 'confirmed'} /></label>
        <label className="block">Transaction reference (optional)<input className={field} value={reference} onChange={e => setReference(e.target.value)} maxLength={120} disabled={busy} /></label>
        <label className="block"><input type="checkbox" checked={credited} onChange={e => setCredited(e.target.checked)} required disabled={busy} /> I independently verified this credit in the business bank account.</label>
        <button className={button} disabled={busy || order.quoteStatus !== 'confirmed'}>Record verified payment</button>
      </form>
    </div> : <p>Quote and payment changes are unavailable for this order.</p>}
    {order.fulfillmentStatus === 'cancelled' && <p className="p-3 rounded-lg bg-red-50 text-red-800">
      Cancelled{order.cancelledAt ? ` ${new Date(order.cancelledAt).toLocaleString()}` : ''}{order.cancelReason ? ` — ${order.cancelReason}` : ''}</p>}
    {mainStore && canCancel(order) && <form onSubmit={event => void cancel(event)} className="space-y-3 border-t border-[#E8DFD0] pt-4">
      <h3 className="font-bold">Cancel order</h3>
      <p className="text-sm">Only unpaid orders can be cancelled. The order and its history are kept.</p>
      <label className="block">Reason<select className={field} value={cancelChoice} onChange={e => setCancelChoice(e.target.value)} required disabled={busy}>
        <option value="" disabled>Choose a reason</option>
        {CANCEL_REASONS.map(choice => <option key={choice} value={choice}>{choice}</option>)}
      </select></label>
      {cancelChoice === 'Other' && <label className="block">Note<textarea className={field} value={cancelNote} onChange={e => setCancelNote(e.target.value)} maxLength={290} required disabled={busy} /></label>}
      <button className="px-4 py-2 rounded-lg bg-red-700 text-white disabled:opacity-50" disabled={busy}>Cancel order</button>
    </form>}
    {mainStore && canHide(order) && <button className={button} disabled={busy} onClick={() => void remove()}>Remove from list</button>}
    {nextStatus && <button className={button} disabled={busy} onClick={() => void advance()}>{nextStatus}</button>}
    <button className={button} disabled={busy} onClick={() => void loadHistory()}>View audit history</button>
    {history && <ol className="space-y-3">{history.map((event, index) => <li key={index} className="border-t pt-3 break-words">
      {String(event.action)} · {String(event.at)} · actor {String(event.actor_id)} · order revision {String(event.order_revision)}, quote revision {String(event.quote_revision)}
      {typeof event.reason === 'string' && <p>{event.reason}</p>}
      {typeof event.amount_minor === 'number' && <p>Recorded amount: {money(event.amount_minor)}</p>}
    </li>)}</ol>}
  </section>;
}
