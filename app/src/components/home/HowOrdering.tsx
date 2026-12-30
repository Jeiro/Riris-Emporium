import { useEffect, useRef } from 'react';
import { ShoppingBag, MessageCircle, BadgeCheck } from 'lucide-react';

const STEPS = [
  { icon: ShoppingBag, title: 'Pick your pieces', text: 'Add what you love to your cart. No account needed to browse.' },
  { icon: MessageCircle, title: 'Send it on WhatsApp', text: 'Your order arrives in our chat with every detail filled in.' },
  { icon: BadgeCheck, title: 'Confirm and pay', text: 'We confirm the price and delivery with you, then you pay by bank transfer.' },
];

// Fades an element in the first time it scrolls into view.
function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      el.classList.add('is-visible');
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          el.classList.add('is-visible');
          observer.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return ref;
}

export function HowOrdering() {
  const ref = useReveal<HTMLDivElement>();
  return (
    <section id="how-ordering" className="scroll-mt-24 bg-[#5D3A1A] py-16 lg:py-24">
      <div className="container-custom">
        <h2
          className="text-3xl lg:text-5xl font-bold text-[#F5F1E8] mb-10 lg:mb-14"
          style={{ fontFamily: 'Playfair Display, serif' }}
        >
          How ordering works
        </h2>
        <div ref={ref} className="reveal grid gap-5 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <div key={step.title} className="rounded-3xl border border-[#F5F1E8]/15 bg-[#F5F1E8]/5 p-6 lg:p-8">
              <div className="mb-5 flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#E2B97F] text-[#3B1F0A]">
                  <step.icon size={20} />
                </span>
                <span className="text-sm font-semibold tracking-[0.2em] text-[#E2B97F]">0{i + 1}</span>
              </div>
              <h3 className="text-xl font-bold text-[#F5F1E8]" style={{ fontFamily: 'Playfair Display, serif' }}>
                {step.title}
              </h3>
              <p className="mt-2 leading-relaxed text-[#E8DFD0]/85">{step.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
