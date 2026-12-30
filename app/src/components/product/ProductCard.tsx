import { WishlistButton } from './WishlistButton';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';
import type { Product } from '../../types';
import { isProductInStock } from '../../types';
import { useCart, useAuth } from '../../hooks';
import { useUIStore } from '../../store';
import { cardPhoto, initialOf } from '../../lib/productCardView.ts';

interface ProductCardProps {
  product: Product;
}

export const ProductCard = ({ product }: ProductCardProps) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addItem } = useCart();
  const { openCart, addNotification } = useUIStore();
  const [broken, setBroken] = useState(false);
  const [isAdding, setIsAdding] = useState(false);

  if (!product) return null;

  const productId = (product as { _id?: string; id?: string })._id || (product as { id?: string }).id || '';
  if (!productId) return null;

  const handleAddToCart = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user) {
      addNotification({ type: 'warning', message: 'Please sign in to add pieces to your bag' });
      navigate('/login');
      return;
    }
    if (isAdding) return;

    setIsAdding(true);
    try {
      await addItem(productId, {
        name: product.name,
        price: product.price,
        image: photo ?? '',
        quantity: 1
      });
      addNotification({ type: 'success', message: `${product.name} added to your bag` });
      openCart();
    } catch (error) {
      addNotification({ type: 'error', message: error instanceof Error ? error.message : 'Could not add to your bag' });
    } finally {
      setIsAdding(false);
    }
  };

  const discount = product.compareAtPrice && product.price
    ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
    : 0;

  const photo = cardPhoto(product as Parameters<typeof cardPhoto>[0]);
  const showPhoto = photo !== null && !broken;
  const inStock = isProductInStock(product);
  const isFeatured = (product as { isFeatured?: boolean; featured?: boolean }).isFeatured
    || (product as { featured?: boolean }).featured;
  // Visible by default (phones have no hover); hidden until hover only where hover exists.
  const reveal = '[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100 transition-opacity duration-300';

  return (
    <div className="group relative bg-white rounded-3xl overflow-hidden border border-[#E8DFD0] lift">
      <Link to={`/product/${productId}`} className="block relative aspect-[3/4] overflow-hidden bg-[#F5F1E8]">
        {showPhoto ? (
          <img loading="lazy" decoding="async"
            src={photo}
            alt={product.name}
            className="w-full h-full object-cover motion-safe:transition-transform motion-safe:duration-500 ease-out motion-safe:group-hover:scale-105"
            onError={() => setBroken(true)}
          />
        ) : (
          <div className="w-full h-full bg-[#F5F1E8] flex items-center justify-center" aria-hidden="true">
            <span className="font-['Playfair_Display'] text-6xl text-[#D4C4A8]">{initialOf(product.name)}</span>
          </div>
        )}

        <div className="absolute top-3 left-3 flex flex-col gap-1.5">
          {discount > 0 && (
            <span className="badge bg-red-500 text-white shadow-sm">-{discount}%</span>
          )}
          {isFeatured && discount === 0 && (
            <span className="badge bg-[#8B5A2B] text-white shadow-sm">✦ Featured</span>
          )}
          {!inStock && (
            <span className="badge bg-gray-500/90 text-white">Out of Stock</span>
          )}
        </div>

        <div className={`absolute right-3 top-3 flex flex-col gap-2 ${reveal}`}>
          <WishlistButton productId={productId} size={16}
            className="w-10 h-10 bg-white rounded-full shadow-md flex items-center justify-center text-[#5D3A1A] hover:text-red-400 transition-all duration-200" />
          <button
            onClick={handleAddToCart}
            disabled={isAdding || !inStock}
            aria-label={`Add ${product.name} to bag`}
            className="w-10 h-10 bg-white rounded-full shadow-md flex items-center justify-center text-[#5D3A1A] hover:bg-[#8B5A2B] hover:text-white transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ShoppingBag size={16} />
          </button>
        </div>
      </Link>

      <div className="p-3 sm:p-4">
        <p className="section-label mb-1">{product.category || 'Uncategorized'}</p>
        <Link to={`/product/${productId}`}>
          <h3 className="font-['Playfair_Display'] font-semibold text-[#5D3A1A] mb-2 line-clamp-2 hover:text-[#8B5A2B] transition-colors leading-snug text-sm sm:text-base">
            {product.name}
          </h3>
        </Link>
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className="text-base font-bold text-[#8B5A2B]">
            ₦{product.price.toLocaleString()}
          </span>
          {product.compareAtPrice && product.compareAtPrice > product.price && (
            <span className="text-xs text-[#A67B5B] line-through">
              ₦{product.compareAtPrice.toLocaleString()}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
