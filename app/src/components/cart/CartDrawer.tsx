import { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { X, ShoppingBag } from 'lucide-react';
import { useCart } from '../../hooks';
import { atStockLimit, cartUnitCount } from '../../lib/cartCalculations';
import { formatNaira, lineProductId } from '../../lib/bagView.ts';
import { nextFocusIndex } from '../../lib/siteNav.ts';
import { useUIStore } from '../../store';
import { BagLine } from './BagLine';

const FOCUSABLE = 'a[href], button:not([disabled])';
const RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5A2B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2]';
const PRIMARY = `flex min-h-11 w-full items-center justify-center rounded-full bg-[#5D3A1A] px-5 text-sm font-medium text-white motion-safe:transition-colors hover:bg-[#3B1F0A] disabled:cursor-not-allowed disabled:opacity-50 ${RING}`;
const SECONDARY = `flex min-h-11 w-full items-center justify-center rounded-full border border-[#8B5A2B] px-5 text-sm font-medium text-[#5D3A1A] motion-safe:transition-colors hover:bg-[#F5F1E8] ${RING}`;

export const CartDrawer = () => {
  const { isCartOpen, closeCart } = useUIStore();
  const {
    cart,
    items = [],
    isLoading = false,
    updateQuantity,
    removeItem,
    subtotal: calculatedSubtotal,
    total: calculatedTotal,
    discount, error, retry, notices, canCheckout, status,
  } = useCart();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const lastPath = useRef(pathname);

  // Close when the route changes (e.g. tapping a line's name).
  useEffect(() => {
    if (lastPath.current !== pathname) {
      lastPath.current = pathname;
      if (isCartOpen) closeCart();
    }
  }, [pathname, isCartOpen, closeCart]);

  // While open: lock page scroll, focus the close button, close on Escape,
  // and give focus and scroll back on the way out.
  useEffect(() => {
    if (!isCartOpen) return;
    const opener = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeCart();
        return;
      }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const focusable = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (focusable.length === 0) return;
      e.preventDefault();
      const current = focusable.indexOf(document.activeElement as HTMLElement);
      focusable[nextFocusIndex(current, focusable.length, e.shiftKey)].focus();
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      opener?.focus?.();
    };
  }, [isCartOpen, closeCart]);

  const handleCheckout = () => {
    closeCart();
    navigate('/checkout');
  };

  const handleSignIn = () => {
    closeCart();
    navigate('/login', { state: { from: { pathname: '/cart' } } });
  };

  if (!isCartOpen) return null;

  const units = cartUnitCount(items);
  const noticeList = notices.map((notice, index) => (
    <p key={index} role="status" className="mb-3 text-sm text-[#8B5A2B]">{notice}</p>
  ));

  return (
    <div className="fixed inset-0 z-[100]">
      <div
        className="absolute inset-0 bg-[#3B1F0A]/40 motion-safe:animate-[rrFade_.2s_ease-out]"
        onClick={closeCart}
        aria-hidden="true"
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Your bag"
        className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-[#FAF7F2] shadow-xl motion-safe:animate-[rrSlideInRight_.3s_ease-out]"
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#E8DFD0] px-4">
          <h2 className="font-['Playfair_Display'] text-xl font-semibold text-[#5D3A1A]">
            Your bag ({units})
          </h2>
          <button
            ref={closeRef}
            type="button"
            aria-label="Close bag"
            onClick={closeCart}
            className={`flex h-11 w-11 items-center justify-center rounded-full text-[#5D3A1A] hover:bg-[#F5F1E8] ${RING}`}
          >
            <X size={22} aria-hidden="true" />
          </button>
        </div>

        {isLoading && !cart ? (
          <div role="status" className="flex-1 p-8 text-center text-[#8B5A2B]">Loading cart…</div>
        ) : error ? (
          <div role="alert" className="flex-1 p-8 text-center text-[#5D3A1A]">
            <p>{error}</p>
            <button type="button" className={`${PRIMARY} mt-4`} onClick={() => void retry()}>Retry</button>
          </div>
        ) : status === 'guest' ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
            <p className="font-['Playfair_Display'] text-lg text-[#5D3A1A]">Sign in to see your bag</p>
            <button type="button" className={PRIMARY} onClick={handleSignIn}>Sign in</button>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-[#F5F1E8]">
              <ShoppingBag className="text-[#8B5A2B]" size={32} aria-hidden="true" />
            </div>
            {noticeList}
            <h3 className="mb-2 font-['Playfair_Display'] text-xl font-semibold text-[#5D3A1A]">Your bag is empty</h3>
            <p className="mb-6 text-sm text-[#8B5A2B]">Nothing here yet. Have a look around.</p>
            <Link to="/shop" onClick={closeCart} className={PRIMARY}>Browse pieces</Link>
          </div>
        ) : (
          <>
            <div className="custom-scrollbar flex-1 overflow-y-auto p-4">
              {noticeList}
              <ul className="space-y-5">
                {items.map((item) => (
                  <li key={`${lineProductId(item.productId)}-${item.variantId ?? ''}`}>
                    <BagLine
                      item={item}
                      size="compact"
                      busy={isLoading}
                      onNavigate={closeCart}
                      onDecrease={
                        (item.quantity || 1) > 1
                          ? () => updateQuantity(item.productId, (item.quantity || 1) - 1, item.variantId)
                          : undefined
                      }
                      onIncrease={() => updateQuantity(item.productId, (item.quantity || 1) + 1, item.variantId)}
                      increaseDisabled={atStockLimit(item)}
                      onRemove={() => removeItem(item.productId, item.variantId)}
                    />
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-4 border-t border-[#E8DFD0] bg-white p-4">
              <div className="space-y-2 text-sm">
                {discount > 0 && (
                  <div className="flex justify-between text-[#8B5A2B]">
                    <span>Subtotal</span>
                    <span>{formatNaira(calculatedSubtotal)}</span>
                  </div>
                )}
                {discount > 0 && (
                  <div className="flex justify-between text-[#8B5A2B]">
                    <span>Estimated discount</span>
                    <span>-{formatNaira(discount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[#E8DFD0] pt-2 text-lg font-semibold text-[#5D3A1A]">
                  <span>Items total</span>
                  <span>{formatNaira(calculatedTotal)}</span>
                </div>
                <p className="text-xs text-[#8B5A2B]">Delivery is arranged with you on WhatsApp.</p>
              </div>

              <button type="button" onClick={handleCheckout} disabled={!canCheckout} className={PRIMARY}>
                Go to checkout
              </button>
              <Link to="/shop" onClick={closeCart} className={SECONDARY}>Keep shopping</Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
