import { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Search, X, MessageCircle } from 'lucide-react';
import { useAuth, useCategoryCounts } from '../../hooks';
import { useUIStore } from '../../store';
import { NAV_LINKS, isActivePath, nextFocusIndex } from '../../lib/siteNav.ts';
import { WHATSAPP_URL } from '../../lib/whatsappCheckout.ts';

const FOCUSABLE = 'a[href], button:not([disabled])';
const RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5A2B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2]';
const ROW = `flex min-h-11 items-center rounded-full px-4 text-sm font-medium text-[#5D3A1A] hover:bg-[#F5F1E8] ${RING}`;

export function MobileMenu() {
  const { isMobileMenuOpen, closeMobileMenu, openSearch } = useUIStore();
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const categories = useCategoryCounts(isMobileMenuOpen);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const lastPath = useRef(pathname);

  // Close when the route changes.
  useEffect(() => {
    if (lastPath.current !== pathname) {
      lastPath.current = pathname;
      if (isMobileMenuOpen) closeMobileMenu();
    }
  }, [pathname, isMobileMenuOpen, closeMobileMenu]);

  // While open: lock page scroll, focus the close button, handle Escape and Tab.
  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    const mq = window.matchMedia('(min-width: 1024px)');
    if (mq.matches) closeMobileMenu();
    const onViewportChange = (e: MediaQueryListEvent) => {
      if (e.matches) closeMobileMenu();
    };
    mq.addEventListener('change', onViewportChange);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeMobileMenu();
        return;
      }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;
      e.preventDefault();
      const current = items.indexOf(document.activeElement as HTMLElement);
      items[nextFocusIndex(current, items.length, e.shiftKey)].focus();
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      mq.removeEventListener('change', onViewportChange);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      document.getElementById('mobile-menu-button')?.focus();
    };
  }, [isMobileMenuOpen, closeMobileMenu]);

  if (!isMobileMenuOpen) return null;

  const handleSearch = () => {
    closeMobileMenu();
    openSearch();
  };

  const handleLogout = async () => {
    await logout();
    closeMobileMenu();
    navigate('/');
  };

  return (
    <div className="lg:hidden">
      <div
        className="fixed inset-0 z-[60] bg-[#3B1F0A]/40 motion-safe:animate-[rrFade_.2s_ease-out]"
        onClick={closeMobileMenu}
        aria-hidden="true"
      />
      <div
        id="mobile-menu"
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        className="fixed inset-y-0 left-0 z-[60] flex w-[85vw] max-w-[360px] flex-col overflow-y-auto bg-[#FAF7F2] shadow-xl motion-safe:animate-[rrSlideInLeft_.3s_ease-out]"
      >
        <div className="flex h-16 shrink-0 items-center justify-between px-4">
          <Link to="/" onClick={closeMobileMenu} className={`flex min-h-11 items-center rounded-full px-2 ${RING}`}>
            <span className="text-xl font-bold text-[#5D3A1A]" style={{ fontFamily: 'Playfair Display, serif' }}>
              Riris
            </span>
            <span className="ml-2 text-[9px] uppercase tracking-[0.2em] text-[#8B5A2B]">Emporium</span>
          </Link>
          <button
            ref={closeRef}
            type="button"
            onClick={closeMobileMenu}
            aria-label="Close menu"
            className={`flex h-11 w-11 items-center justify-center rounded-full text-[#5D3A1A] hover:bg-[#F5F1E8] ${RING}`}
          >
            <X size={22} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-6 px-4 pb-6">
          <button
            type="button"
            onClick={handleSearch}
            className={`flex min-h-11 w-full items-center gap-3 rounded-full border border-[#E8DFD0] bg-white px-4 text-sm text-[#8B5A2B] ${RING}`}
          >
            <Search size={18} aria-hidden="true" />
            Search pieces…
          </button>

          <nav aria-label="Main">
            <ul>
              {NAV_LINKS.map((link) => {
                const active = isActivePath(pathname, link.href);
                return (
                  <li key={link.href}>
                    <Link
                      to={link.href}
                      onClick={closeMobileMenu}
                      aria-current={active ? 'page' : undefined}
                      className={`flex min-h-11 items-center rounded-full px-4 text-2xl hover:bg-[#F5F1E8] ${RING} ${
                        active ? 'text-[#8B5A2B]' : 'text-[#3B1F0A]'
                      }`}
                      style={{ fontFamily: 'Playfair Display, serif' }}
                    >
                      {link.name}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          {categories.length > 0 && (
            <div>
              <h2
                className="px-4 text-xs font-semibold uppercase tracking-[0.2em] text-[#8B5A2B]"
                style={{ fontFamily: 'Playfair Display, serif' }}
              >
                Shop by category
              </h2>
              <ul className="mt-2">
                {categories.map((c) => (
                  <li key={c.name}>
                    <Link to={c.href} onClick={closeMobileMenu} className={`${ROW} justify-between`}>
                      <span>{c.name}</span>
                      <span className="text-xs text-[#8B5A2B]">{c.count}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-col border-t border-[#E8DFD0] pt-4">
            {isAuthenticated && user ? (
              <>
                <Link to="/profile" onClick={closeMobileMenu} className={ROW}>My Profile</Link>
                <Link to="/orders" onClick={closeMobileMenu} className={ROW}>My Orders</Link>
                <Link to="/wishlist" onClick={closeMobileMenu} className={ROW}>My Wishlist</Link>
                {isAdmin && (
                  <Link to="/admin" onClick={closeMobileMenu} className={ROW}>Admin Dashboard</Link>
                )}
                <button type="button" onClick={handleLogout} className={`${ROW} w-full text-left`}>
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={closeMobileMenu} className={ROW}>Sign in</Link>
                <Link to="/register" onClick={closeMobileMenu} className={ROW}>Create account</Link>
              </>
            )}
          </div>

          <a
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={closeMobileMenu}
            className={`mt-auto flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#5D3A1A] px-5 text-sm font-medium text-white hover:bg-[#3B1F0A] ${RING}`}
          >
            <MessageCircle size={18} aria-hidden="true" />
            Chat with us on WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
