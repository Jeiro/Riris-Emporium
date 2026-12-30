import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  ShoppingBag,
  User,
  Menu,
  Search,
  Heart,
  LogOut,
  ChevronDown,
  LayoutDashboard
} from 'lucide-react';
import { useAuth } from '../../hooks';
import { useCartStore, useUIStore } from '../../store';
import { NAV_LINKS, isActivePath } from '../../lib/siteNav.ts';
import { MobileMenu } from './MobileMenu';

const RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5A2B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2]';
const ICON_BTN = `relative flex h-11 w-11 items-center justify-center rounded-full text-[#5D3A1A] hover:bg-[#F5F1E8] motion-safe:transition-colors ${RING}`;
const ITEM = `flex min-h-11 items-center gap-3 px-4 text-sm text-[#5D3A1A] hover:bg-[#F5F1E8] motion-safe:transition-colors focus-visible:outline-none focus-visible:bg-[#F5F1E8] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8B5A2B]`;

export const Navbar = () => {
  const { user, isAuthenticated, logout, isAdmin } = useAuth();
  const { itemCount } = useCartStore();
  const { openCart, openMobileMenu, isMobileMenuOpen, openSearch } = useUIStore();
  const [isScrolled, setIsScrolled] = useState(false);
  // The path the dropdown was opened on; it counts as closed once the route changes.
  const [openOnPath, setOpenOnPath] = useState<string | null>(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const accountRef = useRef<HTMLDivElement>(null);
  const accountButtonRef = useRef<HTMLButtonElement>(null);
  const isUserMenuOpen = openOnPath === pathname;

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 40);
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // While the dropdown is open: close on outside click and on Escape (focus returns to its button).
  useEffect(() => {
    if (!isUserMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!accountRef.current?.contains(e.target as Node)) setOpenOnPath(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenOnPath(null);
        accountButtonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isUserMenuOpen]);

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/');
    } finally {
      setOpenOnPath(null);
    }
  };

  const closeDropdown = () => setOpenOnPath(null);

  return (
    <header
      className={`fixed top-0 inset-x-0 z-50 border-b motion-safe:transition-colors motion-safe:duration-300 ${isScrolled
          ? 'bg-[#FAF7F2]/90 backdrop-blur-xl border-[#E8DFD0]'
          : 'bg-[#FAF7F2] border-transparent'
        }`}
    >
      <nav className="container-custom" aria-label="Main">
        <div className="flex h-16 lg:h-20 items-center justify-between">
          {/* Menu button (phones) */}
          <button
            id="mobile-menu-button"
            type="button"
            onClick={openMobileMenu}
            className={`order-1 lg:hidden ${ICON_BTN} -ml-2`}
            aria-label="Open menu"
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-menu"
          >
            <Menu size={22} />
          </button>

          {/* Logo */}
          <Link
            to="/"
            aria-label="Riris Emporium home"
            className={`order-2 lg:order-1 flex items-center gap-2 rounded-lg ${RING}`}
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#8B5A2B] to-[#5D3A1A] shadow-sm">
              <span className="text-sm font-bold text-white" style={{ fontFamily: 'Playfair Display, serif' }}>R</span>
            </span>
            <span className="flex flex-col leading-none">
              <span className="text-xl lg:text-2xl font-bold text-[#5D3A1A]" style={{ fontFamily: 'Playfair Display, serif' }}>
                Riris
              </span>
              <span className="text-[9px] uppercase tracking-[0.2em] text-[#A67B5B]">Emporium</span>
            </span>
          </Link>

          {/* Desktop navigation */}
          <div className="order-2 hidden lg:flex items-center gap-8">
            {NAV_LINKS.map((link) => {
              const active = isActivePath(pathname, link.href);
              return (
                <Link
                  key={link.name}
                  to={link.href}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex min-h-11 items-center rounded-sm text-sm font-medium motion-safe:transition-colors after:absolute after:inset-x-0 after:bottom-1.5 after:h-0.5 after:bg-[#8B5A2B] ${RING} ${active
                      ? 'text-[#8B5A2B] after:block'
                      : 'text-[#5D3A1A] hover:text-[#8B5A2B] after:hidden'
                    }`}
                >
                  {link.name}
                </Link>
              );
            })}
          </div>

          {/* Actions */}
          <div className="order-3 flex items-center gap-1">
            <button type="button" onClick={openSearch} className={`hidden lg:flex ${ICON_BTN}`} aria-label="Search">
              <Search size={19} />
            </button>

            <Link to="/wishlist" className={`hidden lg:flex ${ICON_BTN}`} aria-label="Wishlist">
              <Heart size={19} />
            </Link>

            {isAuthenticated ? (
              <div ref={accountRef} className="relative hidden lg:block">
                <button
                  ref={accountButtonRef}
                  type="button"
                  onClick={() => setOpenOnPath(isUserMenuOpen ? null : pathname)}
                  className={`flex min-h-11 items-center gap-1.5 rounded-full px-2 text-[#5D3A1A] hover:bg-[#F5F1E8] motion-safe:transition-colors ${RING}`}
                  aria-label="Account"
                  aria-haspopup="menu"
                  aria-expanded={isUserMenuOpen}
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#8B5A2B] to-[#5D3A1A] text-xs font-semibold text-white">
                    {user?.firstName?.[0]?.toUpperCase() || <User size={14} />}
                  </span>
                  <span className="hidden xl:inline text-sm font-medium">{user?.firstName}</span>
                  <ChevronDown
                    size={14}
                    className={`motion-safe:transition-transform ${isUserMenuOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {isUserMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Account"
                    className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl border border-[#E8DFD0] bg-[#FAF7F2] py-1.5 shadow-xl"
                  >
                    <div className="mb-1 border-b border-[#E8DFD0] px-4 py-2.5">
                      <p className="text-sm font-semibold text-[#5D3A1A]">{user?.firstName} {user?.lastName}</p>
                      <p className="truncate text-xs text-[#A67B5B]">{user?.email}</p>
                    </div>
                    <Link to="/profile" role="menuitem" onClick={closeDropdown} className={ITEM}>
                      <User size={16} className="text-[#A67B5B]" />
                      My Profile
                    </Link>
                    <Link to="/orders" role="menuitem" onClick={closeDropdown} className={ITEM}>
                      <ShoppingBag size={16} className="text-[#A67B5B]" />
                      My Orders
                    </Link>
                    <Link to="/wishlist" role="menuitem" onClick={closeDropdown} className={ITEM}>
                      <Heart size={16} className="text-[#A67B5B]" />
                      My Wishlist
                    </Link>
                    {isAdmin && (
                      <Link to="/admin" role="menuitem" onClick={closeDropdown} className={`${ITEM} font-medium text-[#8B5A2B]`}>
                        <LayoutDashboard size={16} />
                        Admin Dashboard
                      </Link>
                    )}
                    <div className="mt-1 border-t border-[#E8DFD0] pt-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="flex min-h-11 w-full items-center gap-3 px-4 text-left text-sm text-red-600 hover:bg-red-50 motion-safe:transition-colors focus-visible:outline-none focus-visible:bg-red-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-400"
                      >
                        <LogOut size={16} />
                        Sign Out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <Link
                to="/login"
                className={`hidden lg:flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-medium text-[#5D3A1A] hover:bg-[#F5F1E8] hover:text-[#8B5A2B] motion-safe:transition-colors ${RING}`}
              >
                <User size={18} />
                Sign in
              </Link>
            )}

            <button type="button" onClick={openCart} className={`${ICON_BTN} -mr-2 lg:mr-0`} aria-label="Bag">
              <ShoppingBag size={19} />
              {itemCount > 0 && (
                <span className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#8B5A2B] px-1 text-[10px] font-bold leading-none text-white">
                  {itemCount > 99 ? '99+' : itemCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </nav>

      <MobileMenu />
    </header>
  );
};
