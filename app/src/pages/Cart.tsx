import { useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { ShoppingBag, ArrowLeft } from 'lucide-react';
import { useCart, useAuth } from '../hooks';
import { atStockLimit, cartUnitCount } from '../lib/cartCalculations';
import { bagCountLabel, formatNaira, lineProductId } from '../lib/bagView.ts';
import { BagLine } from '../components/cart/BagLine';

const RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5A2B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2]';
const PRIMARY = `flex min-h-11 w-full items-center justify-center rounded-full bg-[#5D3A1A] px-5 text-sm font-medium text-white motion-safe:transition-colors hover:bg-[#3B1F0A] disabled:cursor-not-allowed disabled:opacity-50 ${RING}`;
const SECONDARY = `flex min-h-11 w-full items-center justify-center rounded-full border border-[#8B5A2B] px-5 text-sm font-medium text-[#5D3A1A] motion-safe:transition-colors hover:bg-[#F5F1E8] ${RING}`;

export const CartPage = () => {
  const navigate = useNavigate();
  const { user, isLoading: authLoading } = useAuth();
  const location = useLocation();
  const { cart, items, isLoading, updateQuantity, removeItem, subtotal, total, discount, error, retry, status, canCheckout, notices } = useCart();

  useEffect(() => {
    if (!authLoading && !error && !user) navigate('/login', { replace: true, state: { from: location } });
  }, [user, authLoading, error, navigate, location]);

  if (authLoading || (isLoading && !cart)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF7F2]">
        <div role="status" className="flex flex-col items-center gap-4">
          <div className="h-12 w-12 rounded-full border-[3px] border-[#E8DFD0] border-t-[#8B5A2B] motion-safe:animate-spin" />
          <p className="text-sm text-[#8B5A2B]">Loading cart…</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="container-custom mx-auto max-w-md py-24 text-center text-[#5D3A1A]">
        <h1 className="mb-3 font-['Playfair_Display'] text-2xl font-bold">Cart unavailable</h1>
        <p>{error}</p>
        <button type="button" onClick={() => void retry()} className={`${PRIMARY} mt-4`}>Retry</button>
      </div>
    );
  }
  if (status === 'guest') return null;

  const noticeList = notices.map((notice, index) => (
    <p key={index} role="status" className="mb-4 text-sm text-[#8B5A2B]">{notice}</p>
  ));

  if (items.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF7F2] p-4">
        <div className="max-w-sm text-center">
          <div className="mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-[#F5F1E8]">
            <ShoppingBag size={36} className="text-[#8B5A2B]" aria-hidden="true" />
          </div>
          {noticeList}
          <h1 className="mb-3 font-['Playfair_Display'] text-2xl font-bold text-[#5D3A1A]">Your bag is empty</h1>
          <p className="mb-8 text-[#8B5A2B]">Nothing here yet. Have a look around the shop.</p>
          <Link to="/shop" className={PRIMARY}>Browse pieces</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2]">
      <div className="container-custom py-10 sm:py-12">
        <div className="mb-8 flex items-center gap-4">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#E8DFD0] bg-white text-[#5D3A1A] motion-safe:transition-colors hover:bg-[#F5F1E8] ${RING}`}
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
          <div>
            <h1 className="font-['Playfair_Display'] text-3xl font-bold text-[#5D3A1A]">Your bag</h1>
            <p className="mt-0.5 text-sm text-[#8B5A2B]">{bagCountLabel(cartUnitCount(items))}</p>
          </div>
        </div>

        {noticeList}
        <div className="grid gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <ul className="space-y-4">
              {items.map((item) => {
                const id = lineProductId(item.productId);
                return (
                  <li key={`${lineProductId(item.productId)}-${item.variantId ?? ''}`} className="rounded-2xl border border-[#E8DFD0] bg-white p-4 sm:p-5">
                    <BagLine
                      item={item}
                      size="roomy"
                      busy={isLoading}
                      onDecrease={item.quantity > 1 ? () => updateQuantity(id, item.quantity - 1, item.variantId) : undefined}
                      onIncrease={() => updateQuantity(id, item.quantity + 1, item.variantId)}
                      increaseDisabled={atStockLimit(item)}
                      onRemove={() => removeItem(id, item.variantId)}
                    />
                  </li>
                );
              })}
            </ul>
            <Link
              to="/shop"
              className={`mt-4 inline-flex min-h-11 items-center gap-2 rounded-full text-sm font-medium text-[#8B5A2B] hover:text-[#5D3A1A] ${RING}`}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Keep shopping
            </Link>
          </div>

          <div className="lg:col-span-1">
            <div className="rounded-2xl border border-[#E8DFD0] bg-white p-6 lg:sticky lg:top-24">
              <h2 className="mb-5 font-['Playfair_Display'] text-xl font-bold text-[#5D3A1A]">Order summary</h2>
              <div className="mb-4 space-y-2 text-sm">
                {discount > 0 && (
                  <div className="flex justify-between text-[#8B5A2B]">
                    <span>Subtotal</span>
                    <span>{formatNaira(subtotal)}</span>
                  </div>
                )}
                {discount > 0 && (
                  <div className="flex justify-between text-[#8B5A2B]">
                    <span>Estimated discount</span>
                    <span>-{formatNaira(discount)}</span>
                  </div>
                )}
              </div>
              <div className="mb-3 flex justify-between border-t border-[#E8DFD0] pt-4 font-semibold text-[#5D3A1A]">
                <span className="text-lg">Items total</span>
                <span className="text-xl">{formatNaira(total)}</span>
              </div>
              <p className="mb-5 text-xs text-[#8B5A2B]">Delivery is arranged with you on WhatsApp.</p>
              <button type="button" onClick={() => navigate('/checkout')} disabled={!canCheckout} className={PRIMARY}>
                Go to checkout
              </button>
              <Link to="/shop" className={`${SECONDARY} mt-3`}>Keep shopping</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
