import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { CategoryTile } from '../../lib/homeShowcase';

export function CategoryTiles({ tiles }: { tiles: CategoryTile[] }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 lg:gap-6">
      {tiles.map((tile) => (
        <Link
          key={tile.name}
          to={tile.href}
          className="lift group relative block aspect-square overflow-hidden rounded-3xl bg-[#E8DFD0]"
        >
          {tile.image ? (
            <img
              src={tile.image}
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <span
              aria-hidden="true"
              className="flex h-full w-full items-center justify-center bg-[#F5F1E8] text-7xl text-[#D4C4A8]"
              style={{ fontFamily: 'Playfair Display, serif' }}
            >
              {tile.name.charAt(0).toUpperCase()}
            </span>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#3B1F0A]/80 via-transparent to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-4 lg:p-5">
            <h3 className="text-lg lg:text-xl font-bold text-white" style={{ fontFamily: 'Playfair Display, serif' }}>
              {tile.name}
            </h3>
            <p className="mt-1 flex items-center gap-1 text-xs text-white/75 group-hover:text-white">
              {tile.count} {tile.count === 1 ? 'piece' : 'pieces'} <ArrowRight size={12} />
            </p>
          </div>
        </Link>
      ))}
    </div>
  );
}
