import { Link } from 'react-router-dom';
import { Mail, MessageCircle, Phone } from 'lucide-react';
import { useCategoryCounts } from '../../hooks';
import { formatNgPhone } from '../../lib/siteNav.ts';
import { BUSINESS_EMAIL } from '../../lib/contact';
import { WHATSAPP_NUMBER, WHATSAPP_URL } from '../../lib/whatsappCheckout';

const RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E2B97F] focus-visible:ring-offset-2 focus-visible:ring-offset-[#3B1F0A]';
const LINK = `inline-flex min-h-11 items-center rounded text-sm text-[#E8DFD0] hover:text-white hover:underline motion-safe:transition-colors ${RING}`;
const HEADING = 'text-xs font-semibold uppercase tracking-[0.2em] text-[#D4C4A8]';

const HELP_LINKS = [
  { name: 'Shipping', href: '/shipping' },
  { name: 'Size guide', href: '/size-guide' },
  { name: 'FAQs', href: '/faq' },
  { name: 'My orders', href: '/orders' },
];

const RIRIS_LINKS = [
  { name: 'Our story', href: '/about' },
  { name: 'Contact', href: '/contact' },
  { name: 'Privacy', href: '/privacy' },
  { name: 'Terms', href: '/terms' },
  { name: 'Cookies', href: '/cookies' },
];

export const Footer = () => {
  const currentYear = new Date().getFullYear();
  const categories = useCategoryCounts();

  return (
    <footer className="bg-[#3B1F0A] text-[#FAF7F2]">
      <div className="container-custom">
        <div className="flex flex-col gap-6 border-b border-white/10 py-12 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-2xl lg:text-3xl" style={{ fontFamily: 'Playfair Display, serif' }}>
            Pieces that catch the light.
          </p>
          <a
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#E2B97F] px-6 text-sm font-semibold text-[#3B1F0A] hover:bg-[#D4C4A8] ${RING}`}
          >
            <MessageCircle size={18} aria-hidden="true" />
            Order on WhatsApp
          </a>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-10 py-12 md:grid-cols-3">
          <nav aria-label="Shop">
            <h2 className={HEADING}>Shop</h2>
            <ul className="mt-3">
              <li>
                <Link to="/shop" className={LINK}>All pieces</Link>
              </li>
              {categories.length > 0 &&
                categories.map((c) => (
                  <li key={c.name}>
                    <Link to={c.href} className={`${LINK} gap-2`}>
                      <span>{c.name}</span>
                      <span className="text-xs text-[#D4C4A8]">{c.count}</span>
                    </Link>
                  </li>
                ))}
            </ul>
          </nav>

          <nav aria-label="Help">
            <h2 className={HEADING}>Help</h2>
            <ul className="mt-3">
              {HELP_LINKS.map((l) => (
                <li key={l.href}>
                  <Link to={l.href} className={LINK}>{l.name}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Riris">
            <h2 className={HEADING}>Riris</h2>
            <ul className="mt-3">
              {RIRIS_LINKS.map((l) => (
                <li key={l.href}>
                  <Link to={l.href} className={LINK}>{l.name}</Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="flex flex-col gap-x-8 border-t border-white/10 py-6 sm:flex-row sm:flex-wrap">
          <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className={`${LINK} gap-2`}>
            <MessageCircle size={16} aria-hidden="true" />
            WhatsApp
          </a>
          <a href={`tel:+${WHATSAPP_NUMBER}`} className={`${LINK} gap-2`}>
            <Phone size={16} aria-hidden="true" />
            {formatNgPhone(WHATSAPP_NUMBER)}
          </a>
          <a href={`mailto:${BUSINESS_EMAIL}`} className={`${LINK} gap-2 break-all`}>
            <Mail size={16} aria-hidden="true" />
            {BUSINESS_EMAIL}
          </a>
        </div>

        <p className="border-t border-white/10 py-6 text-xs text-[#D4C4A8]">
          &copy; {currentYear} Riris Emporium
        </p>
      </div>
    </footer>
  );
};
