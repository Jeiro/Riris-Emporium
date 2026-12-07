import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, Send } from 'lucide-react';
import { BUSINESS_EMAIL, prepareContactDraft } from '../lib/contact';
import { WHATSAPP_URL } from '../lib/whatsappCheckout';

export const Contact = () => {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    message: ''
  });
  const [draft, setDraft] = useState<ReturnType<typeof prepareContactDraft> | null>(null);
  const [error, setError] = useState('');
  const [isCopying, setIsCopying] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setDraft(null); setError(''); setCopied(false);
    setFormData(prev => ({
      ...prev,
      [e.target.name]: e.target.value
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setCopied(false);
    try { setDraft(prepareContactDraft(formData)); }
    catch (error) { setDraft(null); setError(error instanceof Error ? error.message : 'Could not prepare your email.'); }
  };
  const copyDraft = async () => {
    if (!draft || isCopying) return;
    setIsCopying(true); setCopied(false); setError('');
    try { await navigator.clipboard.writeText(draft.body); setCopied(true); }
    catch { setError('Could not copy the draft. Select the text below and copy it manually.'); }
    finally { setIsCopying(false); }
  };

  return (
    <div className="min-h-screen">
      {/* Hero Section */}
      <section className="relative py-20 lg:py-28 bg-[#5D3A1A]">
        <div className="absolute inset-0 opacity-10">
          <div 
            className="absolute inset-0"
            style={{
              backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='0.4'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`,
            }}
          />
        </div>
        <div className="container-custom relative z-10">
          <div className="max-w-3xl mx-auto text-center">
            <p className="text-[#D4C4A8] uppercase tracking-widest text-sm mb-4">
              Get In Touch
            </p>
            <h1 
              className="text-4xl md:text-5xl lg:text-6xl font-bold text-white mb-6"
              style={{ fontFamily: 'Playfair Display, serif' }}
            >
              Contact Us
            </h1>
            <p className="text-xl text-[#FAF7F2]/80 leading-relaxed">
              We would love to hear from you. Reach out to us for any inquiries, 
              feedback, or assistance.
            </p>
          </div>
        </div>
      </section>

      {/* Contact Form Section */}
      <section className="py-16 lg:py-24">
        <div className="container-custom">
          <div className="grid lg:grid-cols-2 gap-12">
            {/* Form */}
            <div>
              <p className="text-[#A67B5B] uppercase tracking-widest text-sm mb-4">
                Prepare an Email
              </p>
              <h2 
                className="text-3xl lg:text-4xl font-bold text-[#5D3A1A] mb-6"
                style={{ fontFamily: 'Playfair Display, serif' }}
              >
                How Can We Help?
              </h2>
              <p className="text-[#A67B5B] mb-8">
                Prepare an email to Ririsemporium@gmail.com. You will need to send it from your email app. This website does not send or store your message.
              </p>

              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid sm:grid-cols-2 gap-6">
                  <div>
                    <label htmlFor="contact-name" className="block text-sm font-medium text-[#5D3A1A] mb-2">
                      Your Name
                    </label>
                    <input
                      type="text"
                      id="contact-name" name="name" maxLength={100}
                      value={formData.name}
                      onChange={handleChange}
                      required
                      className="w-full px-4 py-3 border border-[#D4C4A8] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8B5A2B]/30 bg-white"
                      placeholder="John Doe"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-email" className="block text-sm font-medium text-[#5D3A1A] mb-2">
                      Email Address
                    </label>
                    <input
                      type="email"
                      id="contact-email" name="email" maxLength={254}
                      value={formData.email}
                      onChange={handleChange}
                      required
                      className="w-full px-4 py-3 border border-[#D4C4A8] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8B5A2B]/30 bg-white"
                      placeholder="john@example.com"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="contact-subject" className="block text-sm font-medium text-[#5D3A1A] mb-2">
                    Subject
                  </label>
                  <select
                    id="contact-subject" name="subject"
                    value={formData.subject}
                    onChange={handleChange}
                    required
                    className="w-full px-4 py-3 border border-[#D4C4A8] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8B5A2B]/30 bg-white"
                  >
                    <option value="">Select a subject</option>
                    <option value="general">General Inquiry</option>
                    <option value="order">Order Status</option>
                    <option value="returns">Returns & Refunds</option>
                    <option value="product">Product Information</option>
                    <option value="feedback">Feedback</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="contact-message" className="block text-sm font-medium text-[#5D3A1A] mb-2">
                    Message
                  </label>
                  <textarea
                    id="contact-message" name="message" maxLength={2000}
                    value={formData.message}
                    onChange={handleChange}
                    required
                    rows={5}
                    className="w-full px-4 py-3 border border-[#D4C4A8] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8B5A2B]/30 bg-white resize-none"
                    placeholder="Tell us how we can help you..."
                  />
                </div>

                <button
                  type="submit"
                  className="btn-primary w-full sm:w-auto flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  <Send size={18} />
                  Prepare Email
                </button>
                {error && <p role="alert" className="text-red-600">{error}</p>}
                {draft && <div className="bg-[#F5F1E8] p-4 rounded-xl space-y-3">
                  <p role="status">Your draft is ready. Nothing has been sent. Open your email app, review the draft and send it yourself.</p>
                  <a href={draft.mailto} className="btn-primary inline-flex">Open email app</a>
                  <p>If no email app opens, copy the draft into an email to {BUSINESS_EMAIL}.</p>
                  <textarea aria-label="Email draft" readOnly value={draft.body} rows={6} className="w-full p-3 border rounded-lg" />
                  <button type="button" disabled={isCopying} onClick={copyDraft} className="text-[#8B5A2B] font-medium">{isCopying ? 'Copying…' : 'Copy draft'}</button>
                  {copied && <p role="status">Draft copied. Paste it into your email app to send.</p>}
                </div>}
              </form>
            </div>

            <aside className="self-start bg-[#F5F1E8] rounded-xl p-8 space-y-4">
              <MessageCircle size={28} className="text-[#8B5A2B]" aria-hidden="true" />
              <h2 className="text-2xl font-semibold text-[#5D3A1A]">Chat with the store</h2>
              <p className="text-[#5D3A1A]">Ask about a product, delivery, or payment for an order. If you have an order number, include it in your message.</p>
              <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="btn-primary inline-flex">Message us on WhatsApp</a>
              <p><Link to="/faq" className="text-[#8B5A2B] underline">Frequently asked questions</Link></p>
            </aside>
          </div>
        </div>
      </section>
    </div>
  );
};
