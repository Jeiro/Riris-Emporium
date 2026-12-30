import { useEffect, useState, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { ProductGrid } from '../components/product/ProductGrid';
import { productService } from '../services';
import { categoryTiles, type CategoryTile } from '../lib/homeShowcase';
import { shopChips, withCategory, type Catalogue } from '../lib/shopView';
import type { Product, ProductFilters } from '../types';

const sortOptions = [
  { value: '-createdAt', label: 'Newest First' },
  { value: 'createdAt', label: 'Oldest First' },
  { value: 'price', label: 'Price: Low to High' },
  { value: '-price', label: 'Price: High to Low' },
  { value: 'name', label: 'Name: A to Z' },
  { value: '-name', label: 'Name: Z to A' },
];

export const Shop = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState<Product[]>([]);
  const [tiles, setTiles] = useState<CategoryTile[]>([]);
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const requestVersion = useRef(0);
  const [filters, setFilters] = useState<ProductFilters>({
    page: 1,
    limit: 12
  });

  // Parse URL params on mount
  useEffect(() => {
    const urlFilters: ProductFilters = {
      page: Number(searchParams.get('page')) || 1,
      limit: Number(searchParams.get('limit')) || 12,
      sort: searchParams.get('sort') || undefined,
      category: searchParams.get('category') || undefined,
      search: searchParams.get('search') || undefined,
      minPrice: searchParams.get('minPrice') ? Number(searchParams.get('minPrice')) : undefined,
      maxPrice: searchParams.get('maxPrice') ? Number(searchParams.get('maxPrice')) : undefined,
      featured: searchParams.get('featured') === 'true' || undefined,
      inStock: searchParams.get('inStock') === 'true' || undefined
    };
    setFilters(urlFilters);
  }, [searchParams]);

  // Fetch categories
  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const all = await productService.getProducts({ limit: 100 });
        setTiles(categoryTiles(all.data));
        setCatalogue({ total: all.meta.total, complete: all.data.length >= all.meta.total });
      } catch (error) {
        setTiles([]);
        setCatalogue(null);
        if (import.meta.env.DEV) console.error('Error fetching categories:', error);
      }
    };
    fetchCategories();
  }, []);

  // Fetch products
  const fetchProducts = useCallback(async () => {
    const request = ++requestVersion.current;
    setIsLoading(true);
    try {
      const response = await productService.getProducts(filters);
      if (request !== requestVersion.current) return;
      setProducts(response.data);
      setTotal(response.meta.total);
      setProductsError(null);
    } catch (error) {
      if (request !== requestVersion.current) return;
      const msg = error instanceof Error ? error.message : 'Could not load products. Please retry.';
      setProducts([]);
      setTotal(0);
      setProductsError(msg);
      if (import.meta.env.DEV) console.error('Error fetching products:', error);
    } finally {
      if (request === requestVersion.current) setIsLoading(false);
    }
  }, [filters]);

  const invalidateRequests = useCallback(() => { ++requestVersion.current; }, []);
  useEffect(() => {
    void fetchProducts();
    return invalidateRequests;
  }, [fetchProducts, invalidateRequests]);

  // Update URL when filters change
  const handleFilterChange = (newFilters: ProductFilters) => {
    const params = new URLSearchParams();
    Object.entries(newFilters).forEach(([key, value]) => {
      if (value !== undefined && value !== '' && value !== false) {
        params.set(key, String(value));
      }
    });
    setSearchParams(params);
  };

  const totalPages = Math.ceil(total / (filters.limit || 12));

  const ring = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5A2B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2]';
  const toggle = (on: boolean) =>
    `px-4 py-2 rounded-full text-sm font-medium border transition-colors ${ring} ${
      on ? 'bg-[#5D3A1A] text-[#FAF7F2] border-[#5D3A1A]' : 'bg-white text-[#5D3A1A] border-[#D4C4A8] hover:bg-[#F5F1E8]'
    }`;
  const chips = shopChips(tiles, filters.category, catalogue);

  return (
    <div className="min-h-screen bg-[#FAF7F2]">
      {/* Page header */}
      <div className="bg-[#F5F1E8] py-12 lg:py-16 rise">
        <div className="container-custom">
          <p className="text-xs tracking-[0.2em] text-[#A67B5B] mb-3">JEWELLERY · ORDERED ON WHATSAPP</p>
          <h1 className="text-4xl lg:text-5xl font-bold text-[#3B1F0A] mb-3" style={{ fontFamily: 'Playfair Display, serif' }}>
            Our pieces
          </h1>
          <p className="text-[#5D3A1A]/80">Tap a category, or search for something you have in mind.</p>
        </div>
      </div>

      <div className="container-custom py-8 lg:py-12">
        {/* Category chips */}
        <div className="flex gap-2 overflow-x-auto sm:flex-wrap pb-3 mb-6 -mx-1 px-1">
          {chips.map((chip) => (
            <button
              key={chip.label}
              type="button"
              aria-pressed={chip.active}
              onClick={() => handleFilterChange(withCategory(filters, chip.category))}
              className={`shrink-0 px-4 py-2 rounded-full text-sm font-medium border transition-colors ${ring} ${
                chip.active
                  ? 'bg-[#5D3A1A] text-[#FAF7F2] border-[#5D3A1A]'
                  : 'bg-white text-[#5D3A1A] border-[#D4C4A8] hover:bg-[#F5F1E8]'
              }`}
            >
              {chip.label}{chip.count !== null && <span className="font-normal opacity-70"> {chip.count}</span>}
            </button>
          ))}
        </div>

        {/* Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center gap-4 mb-8">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[#A67B5B]" size={18} />
            <input
              type="text"
              aria-label="Search products"
              placeholder="Search products..."
              value={filters.search || ''}
              onChange={(e) => handleFilterChange({ ...filters, search: e.target.value || undefined, page: 1 })}
              className="w-full pl-11 pr-4 py-3 bg-white border border-[#D4C4A8] rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5A2B] focus:border-[#8B5A2B] transition-all text-sm"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Sort products"
              value={filters.sort || '-createdAt'}
              onChange={(e) => handleFilterChange({ ...filters, sort: e.target.value, page: 1 })}
              className={`bg-white border border-[#D4C4A8] rounded-full px-4 py-2 text-sm text-[#5D3A1A] cursor-pointer ${ring}`}
            >
              {sortOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <button
              type="button"
              aria-pressed={!!filters.featured}
              onClick={() => handleFilterChange({ ...filters, featured: filters.featured ? undefined : true, page: 1 })}
              className={toggle(!!filters.featured)}
            >
              Featured
            </button>
            <button
              type="button"
              aria-pressed={!!filters.inStock}
              onClick={() => handleFilterChange({ ...filters, inStock: filters.inStock ? undefined : true, page: 1 })}
              className={toggle(!!filters.inStock)}
            >
              In stock
            </button>
          </div>
          <p className="text-sm text-[#A67B5B] lg:ml-auto">
            Showing <span className="text-[#5D3A1A] font-semibold">{products.length}</span> of <span className="text-[#5D3A1A] font-semibold">{total}</span>
          </p>
        </div>

        {/* Products Grid */}
        {productsError ? (
          <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 rounded-lg mb-6">
            <div className="flex items-start gap-3">
              <div className="text-yellow-600 font-semibold">Notice</div>
              <div className="text-sm text-[#5D3A1A]">
                Products are temporarily unavailable. Please try again in a few moments.
                {import.meta.env.DEV && productsError ? (
                  <div className="mt-2 text-xs text-[#A67B5B]">{productsError}</div>
                ) : null}
              </div>
            </div>
          </div>
        ) : (
          <ProductGrid
            products={products}
            isLoading={isLoading}
            emptyMessage="No products found matching your criteria"
          />
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-16 flex justify-center items-center gap-2">
            <button
              type="button"
              onClick={() => handleFilterChange({ ...filters, page: (filters.page || 1) - 1 })}
              disabled={filters.page === 1}
              className="px-4 py-2 bg-white border border-[#D4C4A8] rounded-xl text-sm font-medium text-[#5D3A1A] hover:bg-[#F5F1E8] disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            >
              Previous
            </button>

            <div className="flex items-center gap-1.5">
              {[...Array(totalPages)].map((_, i) => {
                const page = i + 1;
                const isActive = page === filters.page;

                if (
                  page === 1 ||
                  page === totalPages ||
                  (page >= (filters.page || 1) - 1 && page <= (filters.page || 1) + 1)
                ) {
                  return (
                    <button
                      type="button"
                      key={page}
                      onClick={() => handleFilterChange({ ...filters, page })}
                      className={`w-10 h-10 rounded-xl text-sm font-bold transition-all ${isActive
                          ? 'bg-[#8B5A2B] text-white shadow-md shadow-[#8B5A2B]/20'
                          : 'bg-white border border-[#D4C4A8] text-[#5D3A1A] hover:bg-[#F5F1E8]'
                        }`}
                    >
                      {page}
                    </button>
                  );
                }

                if (
                  page === (filters.page || 1) - 2 ||
                  page === (filters.page || 1) + 2
                ) {
                  return <span key={page} className="px-1 text-[#A67B5B]">...</span>;
                }

                return null;
              })}
            </div>

            <button
              type="button"
              onClick={() => handleFilterChange({ ...filters, page: (filters.page || 1) + 1 })}
              disabled={filters.page === totalPages}
              className="px-4 py-2 bg-white border border-[#D4C4A8] rounded-xl text-sm font-medium text-[#5D3A1A] hover:bg-[#F5F1E8] disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
