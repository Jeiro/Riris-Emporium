import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, MessageCircle, Info } from 'lucide-react';
import { useCart } from '../hooks';
import { useAuth } from '../hooks';
import { Button } from '../components/ui/button';
import { createWhatsAppOrder, validateCheckoutCustomer, WHATSAPP_URL, WHATSAPP_CHECKOUT_NOTICE } from '../lib/whatsappCheckout';
import { useCartStore } from '../store/cartStore';
import { savedOrderConfig, savedOrderService } from '../services/savedOrderService';
import { submitSavedOrder } from '../lib/savedOrderCheckout';
import { mainStore } from '../lib/mainStore';
import { placeChatOrder } from '../services/chatOrderService';
import { checkoutAttempt, completeCheckoutAttempt } from '../lib/checkoutAttempt';
import { verifiedSession } from '../lib/verifiedSession';
import { cartService } from '../services/cartService';
import { BagLine } from '../components/cart/BagLine';
import { formatNaira } from '../lib/bagView.ts';

export const Checkout = () => {
  const { user } = useAuth();
  return <CheckoutForm key={user?.id || 'guest'} />;
};

const CheckoutForm = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { cart, items, subtotal: calculatedSubtotal, isLoading: cartLoading,
    status: cartStatus, error: cartError, retry, canCheckout, notices } = useCart();

  const [formData, setFormData] = useState({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    email: user?.email || '',
    phone: user?.phone || '',
    address: '',
    city: '',
    state: '',
    zipCode: ''
  });

  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ url: string | null; message: string; cart: typeof cart; userId: string; orderId?: string; attemptKey?: string; notice?: string } | null>(null);
  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const currentDraft = draft?.cart === cart && draft?.userId === user?.id ? draft : null;

  useEffect(() => {
    if (!cartLoading && !cartError && cartStatus === 'ready' && items.length === 0) {
      navigate('/cart', { replace: true });
    }
  }, [cartLoading, cartError, cartStatus, items.length, navigate]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    setDraft(null);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || currentDraft?.orderId) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    setDraft(null);
    try {
      const latest = useCartStore.getState();
      if (!user || !cart || cartLoading || cartError || cartStatus !== 'ready' || !canCheckout ||
          latest.cart !== cart || latest.ownerId !== user.id || latest.isLoading || latest.status !== 'ready') {
        throw new Error('Please wait for your cart to load and review any unavailable products.');
      }
      if (mainStore || savedOrderConfig.enabled) {
        validateCheckoutCustomer(formData);
        if (items.length > 100 || items.some(item => !item.productId || item.variantId)) {
          throw new Error('Please review the items in your cart before ordering.');
        }
        const owner = user.id;
        const request = { items: items.map(item => ({ productId: item.productId, quantity: item.quantity }))
          .sort((a, b) => a.productId.localeCompare(b.productId)),
          customer: Object.fromEntries(Object.entries(formData).map(([key, value]) => [key, value.trim().replace(/\s+/g, ' ')])) };
        const idempotencyKey = await checkoutAttempt(sessionStorage, owner, request);
        const saved = await submitSavedOrder({ ...request, idempotencyKey }, {
          createPendingOrder: mainStore ? payload => placeChatOrder(payload, owner) : savedOrderService.create,
          isCurrent: () => verifiedSession.getState().userId === owner,
          open: (url, target, features) => mainStore ? window.location.assign(url) : window.open(url, target, features),
          // Empty the saved cart, not this page's copy: an empty cart here would redirect
          // to /cart and cut off the WhatsApp handoff. The cart reloads on return.
          afterSaved: mainStore ? async () => {
            await cartService.clearCart({ userId: owner, isCurrent: () => verifiedSession.getState().userId === owner });
          } : undefined,
        });
        if (verifiedSession.getState().userId === owner) {
          setDraft({ ...saved, orderId: saved.receipt.id, attemptKey: idempotencyKey, cart, userId: owner });
          if (mainStore) return;
          try {
            completeCheckoutAttempt(sessionStorage, owner, idempotencyKey);
          } catch {
            setError('Your order was saved. Before placing the same order again, open My Orders to review it.');
          }
        }
        return;
      }
      const order = createWhatsAppOrder(items, formData, canCheckout);
      setDraft({ ...order, cart, userId: user.id });
      // Browser handoff only. No order/payment writes, cart clearing or sent-message claim.
      // noopener can return null even on success; always provide a fallback link.
      try { window.open(order.url, '_blank', 'noopener,noreferrer'); }
      catch { setError('Your browser could not open WhatsApp. Use the prepared link below.'); }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not prepare your WhatsApp order. Please check your details.');
    } finally { submittingRef.current = false; setSubmitting(false); }
  };

  if (cartLoading) return <div role="status" className="min-h-screen flex items-center justify-center text-[#8B5A2B]">Loading cart…</div>;
  if (cartError) return <div role="alert" className="container-custom py-24 text-center text-[#5D3A1A]">
    <h1 className="text-2xl font-bold mb-3">Checkout unavailable</h1><p>{cartError}</p>
    <button className="btn-primary mt-4" onClick={() => void retry()}>Retry</button>
  </div>;
  if (cartStatus !== 'ready' || items.length === 0) return null;

  return (
    <div className="min-h-screen bg-[#FAF7F2] pb-20">
      <div className="container-custom pt-10">
        <div className="mb-8 flex items-center gap-4">
          <button
            type="button"
            onClick={() => navigate('/cart')}
            aria-label="Back to bag"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#E8DFD0] bg-white text-[#5D3A1A] motion-safe:transition-colors hover:bg-[#F5F1E8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5A2B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2]"
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
          <div>
            <h1 className="font-['Playfair_Display'] text-3xl font-bold text-[#5D3A1A]">Checkout</h1>
            <p className="mt-0.5 text-sm text-[#8B5A2B]">Check your bag and tell us where to deliver.</p>
          </div>
        </div>

        <div id="whatsapp-checkout-info" role="status" className="bg-white border border-[#E8DFD0] rounded-2xl p-4 mb-8 text-[#5D3A1A] text-sm flex items-center gap-3">
          <Info size={18} className="shrink-0" aria-hidden="true" /> <p>{mainStore || savedOrderConfig.enabled ? 'We save your order and open WhatsApp with your cart and delivery details. Tap Send to share them with Riris Emporium. The shop replies with the final total and bank account details.' : WHATSAPP_CHECKOUT_NOTICE}</p>
        </div>

        {error && <p role="alert" className="bg-red-50 border border-red-100 rounded-2xl p-4 mb-6 text-red-700 text-sm">{error}</p>}
        {currentDraft && <div className="bg-white border border-[#E8DFD0] rounded-2xl p-4 mb-8 text-[#5D3A1A] text-sm space-y-3">
          <p role="status">{currentDraft.notice || 'Your draft is ready. Nothing has been sent. Review and send the message in WhatsApp. Your cart has not been changed.'}</p>
          {currentDraft.url && <a href={currentDraft.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline font-semibold">Open WhatsApp if it did not open automatically</a>}
          {currentDraft.orderId && <p><Link className="inline-flex min-h-11 items-center underline font-semibold" to={`/orders/${currentDraft.orderId}`}>View saved order</Link></p>}
          {currentDraft.orderId && <button type="button" className="min-h-11 underline" onClick={() => {
            if (currentDraft.attemptKey) completeCheckoutAttempt(sessionStorage, currentDraft.userId, currentDraft.attemptKey);
            setDraft(null);
          }}>Start a separate order</button>}
          {!currentDraft.url && currentDraft.orderId && <p><a className="underline" href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">Contact the store on WhatsApp</a> with reference RE-{currentDraft.orderId.toUpperCase()}.</p>}
          <details><summary className="cursor-pointer min-h-11 py-2">Review order message</summary><pre className="whitespace-pre-wrap break-words mt-3 font-sans">{currentDraft.message}</pre></details>
        </div>}

        <div className="grid gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <form onSubmit={handleSubmit} noValidate className="space-y-6">
              <section className="rounded-2xl border border-[#E8DFD0] bg-white p-5 sm:p-6">
                <h2 className="mb-5 font-['Playfair_Display'] text-xl font-bold text-[#5D3A1A]">Delivery details</h2>
                <div className="space-y-5">
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label htmlFor="firstName" className="text-sm font-medium text-[#5D3A1A]">First name <span className="text-[#8B5A2B]">(required)</span></label>
                      <input
                        id="firstName"
                        name="firstName"
                        value={formData.firstName}
                        onChange={handleChange}
                        className="min-h-11 w-full rounded-xl border border-[#D4C4A8] bg-[#FAF7F2] px-4 py-2.5 text-[#5D3A1A] focus:outline-none focus:ring-2 focus:ring-[#8B5A2B]/40 motion-safe:transition-colors"
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="lastName" className="text-sm font-medium text-[#5D3A1A]">Last name</label>
                      <input
                        id="lastName"
                        name="lastName"
                        value={formData.lastName}
                        onChange={handleChange}
                        className="min-h-11 w-full rounded-xl border border-[#D4C4A8] bg-[#FAF7F2] px-4 py-2.5 text-[#5D3A1A] focus:outline-none focus:ring-2 focus:ring-[#8B5A2B]/40 motion-safe:transition-colors"
                      />
                    </div>
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label htmlFor="email" className="text-sm font-medium text-[#5D3A1A]">Email <span className="text-[#8B5A2B]">(required)</span></label>
                      <input
                        id="email"
                        name="email"
                        type="email"
                        value={formData.email}
                        onChange={handleChange}
                        className="min-h-11 w-full rounded-xl border border-[#D4C4A8] bg-[#FAF7F2] px-4 py-2.5 text-[#5D3A1A] focus:outline-none focus:ring-2 focus:ring-[#8B5A2B]/40 motion-safe:transition-colors"
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="phone" className="text-sm font-medium text-[#5D3A1A]">Phone <span className="text-[#8B5A2B]">(required)</span></label>
                      <input
                        id="phone"
                        type="tel"
                        required
                        name="phone"
                        value={formData.phone}
                        onChange={handleChange}
                        placeholder="+234..."
                        className="min-h-11 w-full rounded-xl border border-[#D4C4A8] bg-[#FAF7F2] px-4 py-2.5 text-[#5D3A1A] focus:outline-none focus:ring-2 focus:ring-[#8B5A2B]/40 motion-safe:transition-colors"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="address" className="text-sm font-medium text-[#5D3A1A]">Delivery address <span className="text-[#8B5A2B]">(required)</span></label>
                    <textarea
                      id="address"
                      name="address"
                      value={formData.address}
                      onChange={handleChange}
                      placeholder="Street address, apartment, suite, etc."
                      rows={3}
                      className="min-h-11 w-full rounded-xl border border-[#D4C4A8] bg-[#FAF7F2] px-4 py-2.5 text-[#5D3A1A] focus:outline-none focus:ring-2 focus:ring-[#8B5A2B]/40 motion-safe:transition-colors"
                      required
                    />
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label htmlFor="city" className="text-sm font-medium text-[#5D3A1A]">City <span className="text-[#8B5A2B]">(required)</span></label>
                      <input id="city" required name="city" value={formData.city} onChange={handleChange} className="min-h-11 w-full rounded-xl border border-[#D4C4A8] bg-[#FAF7F2] px-4 py-2.5 text-[#5D3A1A] focus:outline-none focus:ring-2 focus:ring-[#8B5A2B]/40 motion-safe:transition-colors" />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="state" className="text-sm font-medium text-[#5D3A1A]">State <span className="text-[#8B5A2B]">(required)</span></label>
                      <input id="state" required name="state" value={formData.state} onChange={handleChange} className="min-h-11 w-full rounded-xl border border-[#D4C4A8] bg-[#FAF7F2] px-4 py-2.5 text-[#5D3A1A] focus:outline-none focus:ring-2 focus:ring-[#8B5A2B]/40 motion-safe:transition-colors" />
                    </div>
                  </div>
                </div>
              </section>

              <section className="rounded-2xl border border-[#E8DFD0] bg-white p-5 sm:p-6">
                <h2 className="mb-5 font-['Playfair_Display'] text-xl font-bold text-[#5D3A1A]">Payment</h2>
                <div className="flex items-center gap-4 rounded-2xl border-2 border-[#8B5A2B] bg-[#FAF7F2] p-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#8B5A2B] text-white">
                    <MessageCircle size={20} aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#5D3A1A]">Bank transfer via WhatsApp</p>
                    <p className="mt-0.5 text-sm text-[#8B5A2B]">Our team sends the final total and bank account details on WhatsApp</p>
                  </div>
                </div>
              </section>

              <Button
                type="submit"
                disabled={submitting || cartLoading || !canCheckout || Boolean(currentDraft?.orderId)}
                aria-describedby="whatsapp-checkout-info"
                className="min-h-11 w-full rounded-full bg-[#5D3A1A] px-5 text-sm font-medium text-white motion-safe:transition-colors hover:bg-[#3B1F0A] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5A2B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2]"
              >
                {currentDraft?.orderId ? 'Order saved' : submitting ? 'Saving order…' : 'Order via WhatsApp'}
              </Button>
            </form>
          </div>

          <div className="lg:col-span-1">
            <div className="rounded-2xl border border-[#E8DFD0] bg-white p-6 lg:sticky lg:top-24">
              <h2 className="mb-5 font-['Playfair_Display'] text-xl font-bold text-[#5D3A1A]">Order summary</h2>
              {notices.map((notice, index) => <p key={index} role="status" className="mb-4 text-sm text-[#8B5A2B]">{notice}</p>)}
              <div className="mb-5 max-h-[360px] space-y-4 overflow-y-auto">
                {items.map((item, index) => (
                  <BagLine key={`${item.productId}-${index}`} item={item} size="compact" />
                ))}
              </div>
              <div className="mb-3 flex justify-between border-t border-[#E8DFD0] pt-4 font-semibold text-[#5D3A1A]">
                <span className="text-lg">Items total</span>
                <span className="text-xl">{formatNaira(calculatedSubtotal)}</span>
              </div>
              <p className="text-xs text-[#8B5A2B]">Delivery is arranged with you on WhatsApp.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
