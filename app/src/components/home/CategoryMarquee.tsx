import { Link } from 'react-router-dom';
import type { CategoryTile } from '../../lib/homeShowcase';

// A tilted brown band of the shop's categories that drifts sideways.
// Each half of the track repeats the list until it is wide enough to loop without a gap.
export function CategoryMarquee({ tiles }: { tiles: CategoryTile[] }) {
  if (tiles.length === 0) return null;
  const repeats = Math.max(1, Math.ceil(8 / tiles.length));
  const half = Array.from({ length: repeats }, () => tiles).flat();

  const renderHalf = (copy: number) =>
    half.map((tile, i) => (
      <span key={`${copy}-${i}`} className="flex items-center gap-12 pr-12" aria-hidden={copy > 0 || i >= tiles.length}>
        <Link
          to={tile.href}
          tabIndex={copy > 0 || i >= tiles.length ? -1 : undefined}
          className="whitespace-nowrap text-[#F5F1E8] hover:text-[#E2B97F] transition-colors"
        >
          {tile.name}
        </Link>
        <span className="text-[#E2B97F]" aria-hidden="true">✦</span>
      </span>
    ));

  return (
    <div className="overflow-hidden py-6">
      <nav
        aria-label="Shop by category"
        className="marquee-band -mx-5 -rotate-2 bg-[#5D3A1A] py-5"
      >
        <div
          className="marquee-track text-2xl sm:text-[28px] italic"
          style={{ fontFamily: 'Playfair Display, serif' }}
        >
          <div className="flex">{renderHalf(0)}</div>
          <div className="flex">{renderHalf(1)}</div>
        </div>
      </nav>
    </div>
  );
}
