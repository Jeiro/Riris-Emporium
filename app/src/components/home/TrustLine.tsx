import { MessageCircle } from 'lucide-react';
import { WHATSAPP_NUMBER } from '../../lib/whatsappCheckout';

export function TrustLine() {
  return (
    <section className="container-custom py-12 lg:py-16">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 rounded-3xl border border-[#E8DFD0] bg-[#FAF7F2] p-6 lg:p-8">
        <p className="text-xl lg:text-2xl text-[#5D3A1A]" style={{ fontFamily: 'Playfair Display, serif' }}>
          Every order is confirmed with you personally, on WhatsApp.
        </p>
        <a
          href={`https://wa.me/${WHATSAPP_NUMBER}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#5D3A1A] px-6 py-3 font-semibold text-[#FAF7F2] motion-safe:transition-transform motion-safe:hover:-translate-y-0.5"
        >
          <MessageCircle size={18} /> Chat with us
        </a>
      </div>
    </section>
  );
}
