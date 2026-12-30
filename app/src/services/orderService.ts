import { verifiedRevenue } from './revenueService';
import { rejectUnverifiedPayment } from '../lib/paymentAvailability';
import { fillItemImages, isOrderId, mapCustomerOrder, OrderDetailError } from '../lib/orderDetails';
import type { CustomerOrder } from '../lib/orderDetails';
import { supabase } from '../lib/supabase';
import { cancelErrorMessage } from '../lib/orderCancellation';
import { assertStoreWritable } from '../lib/previewWrites';
import type { Order, PaginationMeta } from '../types';

interface OrdersResponse {
  data: Order[];
  meta: PaginationMeta;
}

export const orderService = {
  // Do not create even a zero-total order through an unverified browser workflow.
  createOrder: rejectUnverifiedPayment,

  // Get user orders
  getOrders: async (params?: { page?: number; limit?: number; status?: string }): Promise<OrdersResponse> => {
    try {
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        throw new Error('User not authenticated');
      }

      const page = params?.page || 1;
      const limit = params?.limit || 10;
      const offset = (page - 1) * limit;

      let query = supabase
        .from('orders')
        .select('*')
        .eq('user_id', user.id)
        .is('hidden_at', null);

      if (params?.status) {
        query = query.eq('status', params.status);
      }

      // Get total count
      const { count } = await supabase
        .from('orders')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .is('hidden_at', null);

      const { data, error } = await query
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) throw error;

      return {
        data: (data || []).map(o => ({
          id: o.id,
          userId: o.user_id,
          items: o.items || [],
          total: o.total,
          status: o.status,
          shippingAddress: o.shipping_address,
          billingAddress: o.billing_address,
          notes: o.notes,
          createdAt: o.created_at,
          updatedAt: o.updated_at
        })),
        meta: {
          page,
          limit,
          total: count || 0,
          totalPages: Math.ceil((count || 0) / limit)
        }
      };
    } catch (error) {
      console.error('Supabase error fetching orders:', error);
      throw error;
    }
  },

  // Client checks complement (and cannot replace) database RLS.
  getOrder: async (id: string): Promise<CustomerOrder | null> => {
    if (!isOrderId(id)) throw new OrderDetailError('invalid', 'This order link is invalid.');
    const orderId = id.toLowerCase();
    const { data: auth, error: authError } = await supabase.auth.getUser();
    if (authError || !auth.user) throw new OrderDetailError('auth', 'Please sign in again to view this order.');
    const { data, error, status } = await supabase.from('orders').select('*')
      .eq('id', orderId).eq('user_id', auth.user.id).maybeSingle();
    if (error) {
      if (status === 401 || status === 403 || error.code === '42501') {
        throw new OrderDetailError('permission', 'You do not have permission to view this order.');
      }
      throw new OrderDetailError('load', 'Could not load this order. Please retry.');
    }
    const { data: current, error: currentError } = await supabase.auth.getUser();
    if (currentError || current.user?.id !== auth.user.id) {
      throw new OrderDetailError('auth', 'Your account changed. Please reload your orders.');
    }
    if (!data || data.user_id !== auth.user.id || data.id !== orderId) return null;
    const order = mapCustomerOrder(data);
    const ids = [...new Set(order.items.filter(item => !item.image && item.productId).map(item => item.productId!))];
    if (ids.length) {
      // Photos are cosmetic: a failed lookup still shows the order.
      const { data: products } = await supabase.from('products').select('id,image').in('id', ids);
      const images = new Map((products ?? []).filter(p => typeof p.image === 'string' && p.image).map(p => [p.id as string, p.image as string]));
      order.items = fillItemImages(order.items, images);
    }
    return order;
  },

  // Customer cancels their own unpaid order through the audited database command.
  // idempotencyKey: held by the caller per action (attemptKeys) so a retry replays.
  cancelOrder: async (id: string, expectedRevision: number, reason: string | undefined, idempotencyKey: string): Promise<void> => {
    assertStoreWritable();
    const note = reason?.replace(/\s+/g, ' ').trim();
    const request: Record<string, unknown> = { orderId: id, expectedRevision, idempotencyKey };
    if (note) request.reason = note.slice(0, 300);
    const { error } = await supabase.rpc('riris_cancel_order', { request });
    if (error) throw new Error(cancelErrorMessage(error.message));
  },

  // Get all orders (admin)
  getAllOrders: async (
    page = 1,
    limit = 20,
    filters?: { status?: string; search?: string }
  ): Promise<OrdersResponse> => {
    try {
      const offset = (page - 1) * limit;

      let query = supabase.from('orders').select('*');

      if (filters?.status) {
        query = query.eq('status', filters.status);
      }

      // Get total count
      const { count } = await supabase
        .from('orders')
        .select('*', { count: 'exact', head: true });

      const { data, error } = await query
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) throw error;

      return {
        data: (data || []).map(o => ({
          id: o.id,
          userId: o.user_id,
          items: o.items || [],
          total: o.total,
          status: o.status,
          shippingAddress: o.shipping_address,
          billingAddress: o.billing_address,
          notes: o.notes,
          createdAt: o.created_at,
          updatedAt: o.updated_at
        })),
        meta: {
          page,
          limit,
          total: count || 0,
          totalPages: Math.ceil((count || 0) / limit)
        }
      };
    } catch (error) {
      console.error('Supabase error fetching all orders:', error);
      throw error;
    }
  },

  updateOrderStatus: async (_id: string, _status: string, _trackingNumber?: string): Promise<Order> => {
    void _id; void _status; void _trackingNumber;
    throw new Error('Fulfillment updates are unavailable until an audited command is approved.');
  },

  // Get order stats (admin)
  getOrderStats: async (): Promise<{
    overview: {
      total: number;
      pending: number;
      processing: number;
      shipped: number;
      delivered: number;
      cancelled: number;
    };
    totalRevenue: number;
    recentOrders: Order[];
  }> => {
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;

      const orders = data || [];
      const statusCounts = {
        total: orders.length,
        pending: orders.filter(o => o.status === 'pending').length,
        processing: orders.filter(o => o.status === 'processing').length,
        shipped: orders.filter(o => o.status === 'shipped').length,
        delivered: orders.filter(o => o.status === 'delivered').length,
        cancelled: orders.filter(o => o.status === 'cancelled').length
      };

      const totalRevenue = await verifiedRevenue();

      return {
        overview: statusCounts,
        totalRevenue,
        recentOrders: orders.slice(0, 10).map(o => ({
          id: o.id,
          userId: o.user_id,
          items: o.items || [],
          total: o.total,
          status: o.status,
          shippingAddress: o.shipping_address,
          billingAddress: o.billing_address,
          notes: o.notes,
          createdAt: o.created_at,
          updatedAt: o.updated_at
        }))
      };
    } catch (error) {
      console.error('Supabase error fetching order stats:', error);
      throw error;
    }
  }
};
