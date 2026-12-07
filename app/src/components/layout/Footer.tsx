import { Link } from 'react-router-dom';
import { Mail, MessageCircle, Phone, Store } from 'lucide-react';
import { BUSINESS_EMAIL } from '../../lib/contact';
import { WHATSAPP_NUMBER, WHATSAPP_URL } from '../../lib/whatsappCheckout';

export const Footer = () => {
  const currentYear = new Date().getFullYear();

  const footerLinks = {
    shop: [
      { name: 'All Products', href: '/shop' },
      { name: 'New Arrivals', href: '/shop?sort=-createdAt' },
      { name: 'Featured Products', href: '/shop?featured=true' }
    ],
    company: [
      { name: 'Our Story', href: '/about' },
      { name: 'Contact Us', href: '/contact' },
    ],
    support: [
      { name: 'Size Guide', href: '/size-guide' },
      { name: 'Shipping Info', href: '/shipping' },
      { name: 'My Orders', href: '/orders' },
      { name: 'Common FAQs', href: '/faq' },
      { name: 'Return Policy', href: '/returns' }
    ],
    legal: [
      { name: 'Privacy', href: '/privacy' },
      { name: 'Terms', href: '/terms' },
      { name: 'Cookies', href: '/cookies' }
    ]
  };

  return (
    <footer className="bg-[#3B1F0A] text-[#FAF7F2] pt-20 overflow-hidden relative">
      {/* Decorative Circles */}
      <div className="absolute top-0 left-0 w-96 h-96 bg-[#8B5A2B]/10 rounded-full blur-[100px] -translate-x-1/2 -translate-y-1/2" />
      <div className="absolute bottom-0 right-0 w-64 h-64 bg-[#D4C4A8]/5 rounded-full blur-[100px] translate-x-1/2 translate-y-1/2" />

      <div className="container-custom relative z-10">
        <div className="grid lg:grid-cols-12 gap-12 lg:gap-16 pb-16">
          {/* Brand */}
          <div className="lg:col-span-4 space-y-8">
            <div>
              <Link to="/" className="flex items-center gap-3 mb-6 group">
                <div className="w-10 h-10 bg-gradient-to-br from-[#D4C4A8] to-[#8B5A2B] rounded-xl flex items-center justify-center shadow-lg group-hover:rotate-12 transition-transform duration-500">
                  <Store size={20} className="text-[#3B1F0A]" />
                </div>
                <div>
                  <span className="text-3xl font-bold block leading-none" style={{ fontFamily: 'Playfair Display, serif' }}>Riris</span>
                  <span className="text-[10px] text-[#A67B5B] uppercase tracking-[0.3em] font-bold">Emporium</span>
                </div>
              </Link>
              <p className="text-[#A67B5B] text-sm leading-relaxed max-w-sm">
                Exquisite collections for the modern connoisseur. We bridge the gap between legacy craftsmanship and contemporary luxury.
              </p>
            </div>

          </div>

          <div className="lg:col-span-8">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
              {Object.entries(footerLinks).map(([title, links]) => (
                <div key={title}>
                  <h4 className="text-xs font-bold uppercase tracking-widest text-[#D4C4A8] mb-6">{title}</h4>
                  <ul className="space-y-4">
                    {links.map((link) => (
                      <li key={link.name}>
                        <Link
                          to={link.href}
                          className="text-sm text-[#A67B5B] hover:text-[#D4C4A8] hover:translate-x-1 inline-block transition-all duration-300"
                        >
                          {link.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Contact Strip */}
        <div className="grid md:grid-cols-3 gap-6 py-10 border-t border-white/5">
          <a href={`mailto:${BUSINESS_EMAIL}`} className="group flex items-center gap-4 p-4 bg-white/5 rounded-2xl hover:bg-white/10 transition-all">
            <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center text-[#8B5A2B] group-hover:scale-110 transition-transform">
              <Mail size={18} />
            </div>
            <div>
              <p className="text-[10px] font-bold text-[#A67B5B] uppercase tracking-wider">Email Us</p>
              <p className="text-sm font-medium text-white">{BUSINESS_EMAIL}</p>
            </div>
          </a>
          <a href={`tel:+${WHATSAPP_NUMBER}`} className="group flex items-center gap-4 p-4 bg-white/5 rounded-2xl hover:bg-white/10 transition-all">
            <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center text-[#8B5A2B] group-hover:scale-110 transition-transform">
              <Phone size={18} />
            </div>
            <div>
              <p className="text-[10px] font-bold text-[#A67B5B] uppercase tracking-wider">Call Directly</p>
              <p className="text-sm font-medium text-white">+234 807 210 5878</p>
            </div>
          </a>
          <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-4 p-4 bg-white/5 rounded-2xl hover:bg-white/10 transition-all">
            <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center text-[#8B5A2B]">
              <MessageCircle size={18} />
            </div>
            <span className="text-sm font-medium text-white">Chat on WhatsApp</span>
          </a>
        </div>

        {/* Bottom copyright stuff */}
        <div className="py-8 border-t border-white/5 flex flex-col md:flex-row items-center justify-between gap-6">
          <p className="text-[#A67B5B] text-[11px] uppercase tracking-widest font-bold">
            &copy; {currentYear} Riris Emporium. Curated for the few.
          </p>
        </div>
      </div>
    </footer>
  );
};
