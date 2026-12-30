import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Minus, Plus, Trash2 } from 'lucide-react';
import type { CartItem } from '../../types';
import { bagLinePhoto, formatNaira, lineProductId } from '../../lib/bagView.ts';
import { initialOf } from '../../lib/productCardView.ts';

interface BagLineProps {
  item: CartItem;
  onDecrease?: () => void;
  onIncrease?: () => void;
  onRemove?: () => void;
  increaseDisabled?: boolean;
  busy?: boolean;
  onNavigate?: () => void;
  size?: 'compact' | 'roomy';
}

export const BagLine = ({
  item,
  onDecrease,
  onIncrease,
  onRemove,
  increaseDisabled = false,
  busy = false,
  onNavigate,
  size = 'compact',
}: BagLineProps) => {
  const [broken, setBroken] = useState(false);
  const photo = bagLinePhoto(item);
  const showPhoto = photo !== null && !broken;
  const editable = Boolean(onDecrease || onIncrease || onRemove);
  const thumb = size === 'roomy' ? 'h-24 w-24' : 'h-20 w-20';
  const productId = lineProductId(item.productId);

  const thumbInner = showPhoto ? (
    <img
      loading="lazy"
      decoding="async"
      src={photo}
      alt={item.name}
      className="h-full w-full object-cover"
      onError={() => setBroken(true)}
    />
  ) : (
    <div className="flex h-full w-full items-center justify-center bg-[#F5F1E8]" aria-hidden="true">
      <span className="font-['Playfair_Display'] text-3xl text-[#D4C4A8]">{initialOf(item.name)}</span>
    </div>
  );
  return (
    <div className="flex gap-3 sm:gap-4">
      {editable ? (
        <Link
          to={`/product/${productId}`}
          onClick={onNavigate}
          tabIndex={-1}
          aria-hidden="true"
          className={`${thumb} block shrink-0 overflow-hidden rounded-2xl border border-[#E8DFD0] bg-[#F5F1E8]`}
        >
          {thumbInner}
        </Link>
      ) : (
        <div className={`${thumb} block shrink-0 overflow-hidden rounded-2xl border border-[#E8DFD0] bg-[#F5F1E8]`}>{thumbInner}</div>
      )}

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {editable ? (
              <Link
                to={`/product/${productId}`}
                onClick={onNavigate}
                className="inline-block min-h-11 py-1 font-['Playfair_Display'] font-semibold leading-snug text-[#5D3A1A] motion-safe:transition-colors hover:text-[#8B5A2B]"
              >
                <span className="line-clamp-2 break-words">{item.name}</span>
              </Link>
            ) : (
              <p className="py-1 font-['Playfair_Display'] font-semibold leading-snug text-[#5D3A1A]">
                <span className="line-clamp-2 break-words">{item.name}</span>
              </p>
            )}
            <p className="mt-0.5 text-sm text-[#8B5A2B]">{formatNaira(item.price)}</p>
          </div>
          <p className="shrink-0 font-semibold text-[#5D3A1A]">{formatNaira(item.price * item.quantity)}</p>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2">
          {editable ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onDecrease}
                disabled={busy || !onDecrease}
                aria-label={`Decrease quantity of ${item.name}`}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-[#E8DFD0] text-[#5D3A1A] motion-safe:transition-colors hover:bg-[#F5F1E8] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Minus size={16} />
              </button>
              <span className="min-w-8 text-center text-sm font-medium text-[#5D3A1A]" aria-live="polite">
                {item.quantity}
              </span>
              <button
                type="button"
                onClick={onIncrease}
                disabled={busy || increaseDisabled || !onIncrease}
                title={increaseDisabled ? 'No more in stock' : undefined}
                aria-label={`Increase quantity of ${item.name}`}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-[#E8DFD0] text-[#5D3A1A] motion-safe:transition-colors hover:bg-[#F5F1E8] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus size={16} />
              </button>
            </div>
          ) : (
            <p className="text-sm text-[#8B5A2B]">Qty {item.quantity}</p>
          )}

          {onRemove && (
            <button
              type="button"
              onClick={onRemove}
              disabled={busy}
              aria-label={`Remove ${item.name} from bag`}
              className="flex h-11 w-11 items-center justify-center rounded-full text-[#8B5A2B] motion-safe:transition-colors hover:bg-[#F5F1E8] hover:text-[#5D3A1A] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 size={18} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
