import { catalogQuery } from '../lib/catalogQuery';
import { productWritePayload } from '../lib/productPayload';
import { productPhotoUrls, unusedPhotoPaths } from '../lib/productGallery';
import { supabase } from '../lib/supabase';
import { assertStoreWritable } from '../lib/previewWrites';
import { mapSupabaseProductToFrontend } from '../lib/dataMapping';
import type { Product, ProductFilters, PaginationMeta } from '../types';

interface ProductsResponse {
  data: Product[];
  meta: PaginationMeta;
}

export const productService = {
  getProductsByIds: async (ids: string[]): Promise<Product[]> => {
    if (!ids.length) return [];
    const { data, error } = await supabase.from('products').select('*').in('id', ids);
    if (error) throw error;
    return (data || []).map(mapSupabaseProductToFrontend);
  },

  // Get all products
  getProducts: async (filters?: ProductFilters): Promise<ProductsResponse> => {
    try {
      const { page, limit, offset, sort, searchExpression } = catalogQuery(filters);
      // One filtered request provides both rows and the matching count.
      let query = supabase.from('products').select('*', { count: 'exact' });
      if (filters?.category) query = query.eq('category', filters.category);
      if (searchExpression) query = query.or(searchExpression);
      if (filters?.minPrice !== undefined) query = query.gte('price', filters.minPrice);
      if (filters?.maxPrice !== undefined) query = query.lte('price', filters.maxPrice);
      if (filters?.featured) query = query.eq('featured', true);
      if (filters?.inStock) query = query.gt('stock', 0);
      const { data, count, error } = await query.order(sort.column, { ascending: sort.ascending })
        .order('id', { ascending: true }).range(offset, offset + limit - 1);

      if (error) throw error;

      return {
        data: (data || []).map(mapSupabaseProductToFrontend),
        meta: {
          page,
          limit,
          total: count || 0,
          totalPages: Math.ceil((count || 0) / limit)
        }
      };
    } catch (error) {
      console.error('Supabase error fetching products:', error);
      throw error;
    }
  },

  // Get single product
  getProduct: async (id: string): Promise<Product> => {
    try {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('id', id)
        .single();

      if (error) throw error;

      return mapSupabaseProductToFrontend(data);
    } catch (error) {
      console.error('Supabase error fetching product:', error);
      throw error;
    }
  },

  // Get categories
  getCategories: async (): Promise<string[]> => {
    try {
      const { data, error } = await supabase
        .from('products')
        .select('category')
        .not('category', 'is', null);

      if (error) throw error;

      // Get unique categories
      const categories = Array.from(new Set(data?.map(p => p.category).filter(Boolean) || []));
      return categories as string[];
    } catch (error) {
      console.error('Supabase error fetching categories:', error);
      throw error;
    }
  },

  // Get products by category
  getProductsByCategory: async (category: string, page = 1, limit = 12): Promise<ProductsResponse> => {
    try {
      const offset = (page - 1) * limit;

      const { count } = await supabase
        .from('products')
        .select('*', { count: 'exact', head: true })
        .eq('category', category);

      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('category', category)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) throw error;

      return {
        data: (data || []).map(mapSupabaseProductToFrontend),
        meta: {
          page,
          limit,
          total: count || 0,
          totalPages: Math.ceil((count || 0) / limit)
        }
      };
    } catch (error) {
      console.error('Supabase error fetching products by category:', error);
      throw error;
    }
  },

  // Get featured products
  getFeaturedProducts: async (limit = 8): Promise<Product[]> => {
    try {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('featured', true)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) throw error;

      return (data || []).map(mapSupabaseProductToFrontend);
    } catch (error) {
      console.error('Supabase error fetching featured products:', error);
      throw error;
    }
  },

  // Create product (admin)
  createProduct: async (data: Partial<Product>): Promise<Product> => {
    assertStoreWritable();
    try {
      const now = new Date().toISOString();
      const insertPayload = {
        ...productWritePayload(data),
        stock: data.inventory?.quantity ?? 0,
        featured: data.isFeatured ?? false,
        created_at: now,
        updated_at: now
      };

      const { data: newProduct, error } = await supabase
        .from('products')
        .insert(insertPayload)
        .select()
        .single();

      if (error) throw error;

      return mapSupabaseProductToFrontend(newProduct);
    } catch (error) {
      console.error('Supabase error creating product:', error);
      throw error;
    }
  },

  // Update product (admin)
  updateProduct: async (id: string, data: Partial<Product>): Promise<Product> => {
    assertStoreWritable();
    try {
      const { data: updatedProduct, error } = await supabase
        .from('products')
        .update({
          ...productWritePayload(data),
          updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      return mapSupabaseProductToFrontend(updatedProduct);
    } catch (error) {
      console.error('Supabase error updating product:', error);
      throw error;
    }
  },

  // Delete product (admin)
  deleteProduct: async (id: string): Promise<void> => {
    assertStoreWritable();
    try {
      const { data: removed, error } = await supabase.from('products').delete().eq('id', id).select('image,images');
      if (error) throw error;
      // Remove its photos too, unless another product still shows them. Best effort: the
      // product is already gone, so a failed cleanup only leaves unused files.
      const stillUsed = async (url: string) => {
        const [cover, gallery] = await Promise.all([
          supabase.from('products').select('id', { count: 'exact', head: true }).eq('image', url),
          supabase.from('products').select('id', { count: 'exact', head: true }).contains('images', [url]),
        ]);
        if (cover.error || gallery.error || cover.count === null || gallery.count === null) throw new Error('Photo check failed');
        return cover.count + gallery.count > 0;
      };
      const paths = await unusedPhotoPaths(productPhotoUrls(removed?.[0] ?? {}), stillUsed);
      if (paths.length) await supabase.storage.from('product-images').remove(paths).catch(() => undefined);
    } catch (error) {
      console.error('Supabase error deleting product:', error);
      throw error;
    }
  },

  // Add review
  addReview: async (productId: string, rating: number, comment: string): Promise<Product> => {
    try {
      // Insert review
      const { error: reviewError } = await supabase.from('reviews').insert({
        product_id: productId,
        rating,
        comment,
        created_at: new Date().toISOString()
      });

      if (reviewError) throw reviewError;

      // Get updated product
      const { data: product, error } = await supabase
        .from('products')
        .select('*')
        .eq('id', productId)
        .single();

      if (error) throw error;

      return mapSupabaseProductToFrontend(product);
    } catch (error) {
      console.error('Supabase error adding review:', error);
      throw error;
    }
  }
};
