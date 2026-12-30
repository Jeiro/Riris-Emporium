import { WishlistButton } from '../components/product/WishlistButton';
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ShoppingBag,
  MessageCircle,
  Truck,
  ChevronLeft,
  Minus,
  Plus,
  Info
} from 'lucide-react';
import { productService } from '../services';
import type { Product } from '../types';
import { isProductInStock, isProductLowStock } from '../types';
import { useCart } from '../hooks';
import { useUIStore } from '../store';
import { TrustLine } from '../components/home/TrustLine';
import { MoreLikeThis } from '../components/product/MoreLikeThis';
import { initialOf } from '../lib/productCardView.ts';
import { whatsappShareUrl } from '../lib/productPageView.ts';

export const ProductDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [product, setProduct] = useState<Product | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [selectedImage, setSelectedImage] = useState(0);
  const [isAdding, setIsAdding] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);

  const { addItem } = useCart();
  const { openCart, addNotification } = useUIStore();

  // Arriving from "More like this" reuses this component: start fresh.
  useEffect(() => {
    setSelectedImage(0);
    setQuantity(1);
    setPhotoFailed(false);
    window.scrollTo(0, 0);
  }, [id]);

  useEffect(() => {
    setPhotoFailed(false);
  }, [selectedImage]);

  useEffect(() => {
    const fetchProduct = async () => {
      if (!id) return;

      setIsLoading(true);
      try {
        const data = await productService.getProduct(id);
        setProduct(data);
      } catch (error) {
        if (import.meta.env.DEV) {
          console.error('Error fetching product:', error);
        }
        navigate('/shop');
      } finally {
        setIsLoading(false);
      }
    };

    fetchProduct();
  }, [id, navigate]);

  const handleAddToCart = async () => {
    if (!product || isAdding) return;

    setIsAdding(true);
    try {
      const productImage = product.images && product.images.length > 0
        ? product.images[selectedImage]
        : '/placeholder-product.jpg';

      await addItem(product._id || (product as { id?: string }).id || '', {
        name: product.name,
        price: product.price,
        image: productImage,
        quantity: quantity
      });
      addNotification({
        type: 'success',
        message: `${product.name} added to cart`
      });
      openCart();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to add to cart';
      addNotification({
        type: 'error',
        message
      });
    } finally {
      setIsAdding(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF7F2]">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#8B5A2B]"></div>
          <p className="text-[#A67B5B] font-medium animate-pulse">Loading perfection...</p>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF7F2]">
        <div className="text-center">
          <Info size={48} className="mx-auto text-[#D4C4A8] mb-4" />
          <h2 className="text-2xl font-bold text-[#5D3A1A] mb-2" style={{ fontFamily: 'Playfair Display, serif' }}>Product Not Found</h2>
          <p className="text-[#A67B5B] mb-6">The item you're looking for might have been moved or removed.</p>
          <button onClick={() => navigate('/shop')} className="btn-primary">Back to Shop</button>
        </div>
      </div>
    );
  }

  const photo = (product.images ?? [])[selectedImage];
  const showPhoto = Boolean(photo && photo.trim()) && !photoFailed;
  const inStock = isProductInStock(product);

  return (
    <div className="min-h-screen bg-[#FAF7F2]">
      <div className="container-custom pt-8 lg:pt-12 pb-12">
        {/* Breadcrumb */}
        <button
          onClick={() => navigate(-1)}
          className="group flex items-center gap-2 text-[#A67B5B] hover:text-[#8B5A2B] mb-8 transition-all rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5A2B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2]"
        >
          <div className="w-8 h-8 rounded-full bg-white border border-[#E8DFD0] flex items-center justify-center group-hover:bg-[#8B5A2B] group-hover:text-white transition-all shadow-sm">
            <ChevronLeft size={18} />
          </div>
          <span className="text-sm font-medium pr-2">Back to collection</span>
        </button>

        <div className="grid lg:grid-cols-2 gap-12 lg:gap-20">
          {/* Left column: photos */}
          <div className="space-y-6">
            <div className="aspect-[4/5] bg-[#F5F1E8] rounded-3xl overflow-hidden shadow-sm border-[6px] border-white relative group">
              {showPhoto ? (
                <img loading="eager" fetchPriority="high" decoding="async"
                  src={photo}
                  alt={product.name}
                  onError={() => setPhotoFailed(true)}
                  className="w-full h-full object-cover transition-transform duration-700 motion-safe:group-hover:scale-105"
                />
              ) : (
                <div
                  role="img"
                  aria-label={product.name}
                  className="w-full h-full flex items-center justify-center bg-[#F5F1E8] text-[#D4C4A8] text-9xl"
                  style={{ fontFamily: 'Playfair Display, serif' }}
                >
                  {initialOf(product.name)}
                </div>
              )}
            </div>

            {product.images && product.images.length > 1 && (
              <div className="flex gap-4 overflow-x-auto p-1 pb-4 hide-scrollbar">
                {product.images.map((image, index) => (
                  <button
                    key={index}
                    onClick={() => setSelectedImage(index)}
                    aria-label={`Show photo ${index + 1} of ${product.images.length}`}
                    aria-pressed={selectedImage === index}
                    className={`flex-shrink-0 w-24 h-32 rounded-2xl overflow-hidden border-2 transition-all duration-300 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5A2B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2] ${selectedImage === index
                      ? 'border-[#8B5A2B] ring-4 ring-[#8B5A2B]/10 scale-95'
                      : 'border-transparent hover:border-[#D4C4A8]'
                      }`}
                  >
                    <img loading="lazy" decoding="async"
                      src={image}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right column: info */}
          <div className="flex flex-col rise">
            <span className="self-start px-3 py-1 bg-[#8B5A2B]/10 text-[#8B5A2B] text-[10px] font-bold uppercase tracking-widest rounded-full mb-4">
              {product.category}
            </span>
            <h1
              className="text-4xl lg:text-5xl font-bold text-[#5D3A1A] leading-tight mb-4"
              style={{ fontFamily: 'Playfair Display, serif' }}
            >
              {product.name}
            </h1>

            <div className="flex items-end gap-4 mb-6">
              <span
                className="text-4xl font-bold text-[#5D3A1A]"
                style={{ fontFamily: 'Playfair Display, serif' }}
              >
                ₦{product.price.toLocaleString()}
              </span>
              {product.compareAtPrice && product.compareAtPrice > product.price && (
                <span className="text-xl text-[#A67B5B] line-through mb-1">
                  ₦{product.compareAtPrice.toLocaleString()}
                </span>
              )}
            </div>

            <p className="text-[#5D3A1A]/80 leading-relaxed mb-8">{product.description}</p>

            <div className="flex flex-wrap items-center gap-4 mb-6">
              <div className="flex items-center bg-white border border-[#D4C4A8] rounded-2xl p-1 shadow-sm">
                <button
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  disabled={quantity <= 1}
                  aria-label="Decrease quantity"
                  className="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-[#F5F1E8] disabled:opacity-30 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5A2B]"
                >
                  <Minus size={16} />
                </button>
                <span className="w-12 text-center font-bold text-[#5D3A1A]" aria-live="polite">
                  {quantity}
                </span>
                <button
                  onClick={() => setQuantity(quantity + 1)}
                  disabled={quantity >= product.inventory.quantity}
                  aria-label="Increase quantity"
                  className="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-[#F5F1E8] disabled:opacity-30 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5A2B]"
                >
                  <Plus size={16} />
                </button>
              </div>

              <div className={`px-4 py-2.5 rounded-2xl flex items-center gap-2 text-xs font-bold border ${inStock
                ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
                : 'bg-red-50 text-red-700 border-red-100'
                }`}>
                <div className={`w-2 h-2 rounded-full ${inStock ? 'bg-emerald-500 motion-safe:animate-pulse' : 'bg-red-500'}`} />
                {inStock
                  ? isProductLowStock(product)
                    ? `Only ${product.inventory.quantity} left!`
                    : 'Available In Stock'
                  : 'Currently Out of Stock'}
              </div>
            </div>

            <div className="flex gap-3 mb-4">
              <button
                onClick={handleAddToCart}
                disabled={isAdding || !inStock}
                className="flex-1 h-14 rounded-full bg-[#5D3A1A] text-[#FAF7F2] flex items-center justify-center gap-3 font-semibold tracking-wide shadow-xl shadow-[#5D3A1A]/20 disabled:opacity-50 disabled:shadow-none transition-all motion-safe:hover:-translate-y-0.5 hover:bg-[#3B1F0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5A2B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2]"
              >
                <ShoppingBag size={20} />
                <span>{isAdding ? 'Adding...' : 'Add to bag'}</span>
              </button>

              <WishlistButton productId={product._id} size={22} className="w-14 h-14 bg-white border border-[#E8DFD0] rounded-full flex items-center justify-center text-[#5D3A1A] hover:bg-[#F5F1E8] hover:text-[#8B5A2B] transition-all shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5A2B]" />
            </div>

            <a
              href={whatsappShareUrl(product.name, window.location.href)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 h-12 rounded-full border border-[#D4C4A8] bg-white text-[#5D3A1A] font-medium hover:bg-[#F5F1E8] transition-colors mb-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5A2B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2]"
            >
              <MessageCircle size={18} /> Share on WhatsApp
            </a>

            <p className="flex items-center gap-2 text-sm text-[#A67B5B]">
              <Truck size={18} className="shrink-0" />
              Delivery is arranged with you on WhatsApp.
            </p>

            <p className="text-[11px] text-[#A67B5B] uppercase tracking-widest mt-6">
              SKU: <span className="text-[#5D3A1A] font-bold">{product.sku}</span>
            </p>
          </div>
        </div>
      </div>

      <TrustLine />
      <MoreLikeThis product={product} />
    </div>
  );
};
