import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Package,
  Truck,
  CheckCircle2,
  Clock,
  MapPin,
  CreditCard,
  Download,
  Printer,
  XCircle
} from 'lucide-react';
import { orderService } from '../services/orderService';
import { useVerifiedUser } from '../hooks/useVerifiedUser';
import type { CustomerOrder } from '../lib/orderDetails';
import { isOrderId } from '../lib/orderDetails';
import { attemptKeys, canCancel } from '../lib/orderCancellation';
import { livePreview } from '../lib/mainStore';

const customerAttempts = attemptKeys();
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle
} from '../components/ui/alert-dialog';

const money = (value: number | undefined) => value === undefined ? 'Not recorded' : `₦${value.toLocaleString()}`;

const statusConfig: Record<string, { label: string; color: string; bgColor: string; icon: typeof Clock; description: string }> = {
  pending: {
    label: 'Pending',
    color: 'text-yellow-600',
    bgColor: 'bg-yellow-100',
    icon: Clock,
    description: 'Order received; review quote and payment details below'
  },
  processing: {
    label: 'Processing',
    color: 'text-blue-600',
    bgColor: 'bg-blue-100',
    icon: Package,
    description: 'Your order is being prepared'
  },
  shipped: {
    label: 'Shipped',
    color: 'text-purple-600',
    bgColor: 'bg-purple-100',
    icon: Truck,
    description: 'Your order is on the way'
  },
  delivered: {
    label: 'Delivered',
    color: 'text-green-600',
    bgColor: 'bg-green-100',
    icon: CheckCircle2,
    description: 'Your order has been delivered'
  },
  cancelled: {
    label: 'Cancelled',
    color: 'text-red-600',
    bgColor: 'bg-red-100',
    icon: Clock,
    description: 'Your order has been cancelled'
  }
};

export const OrderDetail = () => {
  const { id } = useParams<{ id: string }>();
  const identity = useVerifiedUser();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; order: CustomerOrder | null; error?: string }>();
  const key = JSON.stringify([id, identity.userId, attempt]);
  const invalid = !id || !isOrderId(id);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (!id || invalid || !identity.userId) return;
    let active = true;
    orderService.getOrder(id).then(order => {
      if (active) setResult({ key, order });
    }).catch(error => {
      if (active) setResult({ key, order: null, error: error instanceof Error ? error.message : 'Could not load this order. Please retry.' });
    });
    return () => { active = false; };
  }, [id, invalid, identity.userId, key]);
  const current = result?.key === key ? result : undefined;
  const order = current?.order;
  const error = identity.error || (invalid ? 'This order link is invalid.' : !identity.isLoading && !identity.userId ? 'Please sign in again to view this order.' : current?.error);
  const isLoading = identity.isLoading || (!error && !current);
  const handlePrint = () => window.print();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelNote, setCancelNote] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const confirmCancel = async () => {
    if (!order || order.revision === undefined || cancelling) return;
    setCancelling(true); setCancelError('');
    try {
      const note = cancelNote.replace(/\s+/g, ' ').trim();
      const signature = `cancel:${order.id}:${order.revision}:${note}`;
      await orderService.cancelOrder(order.id, order.revision, note, customerAttempts.for(signature));
      customerAttempts.done(signature);
      setCancelOpen(false); setCancelNote('');
      setAttempt(value => value + 1);
    } catch (err) {
      setCancelOpen(false);
      setCancelError(err instanceof Error ? err.message : 'The order could not be updated. Refresh and try again.');
    } finally { setCancelling(false); }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#8B5A2B]"></div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen">
        <div className="container-custom py-16 lg:py-24">
          <div className="max-w-md mx-auto text-center">
            <Package className="mx-auto text-[#D4C4A8] mb-4" size={48} />
            <h1 className="text-2xl font-bold text-[#5D3A1A] mb-2">{error ? 'Order unavailable' : 'Order Not Found'}</h1>
            <p className="text-[#A67B5B] mb-6">{error || 'This order was not found in your account.'}</p>
            {error && !invalid && <button className="btn-primary mr-3" onClick={() => { setAttempt(value => value + 1); void identity.retry(); }}>Retry</button>}
            <Link to="/orders" className="btn-primary">
              View All Orders
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const status = (Object.hasOwn(statusConfig, order.status) ? statusConfig[order.status] : undefined) || { label: order.status, color: 'text-[#5D3A1A]', bgColor: 'bg-[#F5F1E8]', icon: Package, description: 'Status reported by the store' };
  const StatusIcon = status.icon;

  return (
    <div className="min-h-screen">
      <div className="container-custom py-8 lg:py-12">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-[#A67B5B] mb-8">
          <Link to="/" className="hover:text-[#8B5A2B]">Home</Link>
          <span>/</span>
          <Link to="/orders" className="hover:text-[#8B5A2B]">Orders</Link>
          <span>/</span>
          <span className="text-[#5D3A1A]">{order.orderNumber}</span>
        </nav>

        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-8">
          <div>
            <Link
              to="/orders"
              className="inline-flex items-center gap-2 text-[#A67B5B] hover:text-[#8B5A2B] transition-colors mb-2"
            >
              <ArrowLeft size={18} />
              Back to Orders
            </Link>
            <h1
              className="text-3xl lg:text-4xl font-bold text-[#5D3A1A]"
              style={{ fontFamily: 'Playfair Display, serif' }}
            >
              Order {order.orderNumber}
            </h1>
            <p className="text-[#A67B5B] mt-1">
              {order.createdAt && Number.isFinite(Date.parse(order.createdAt)) ? `Placed on ${new Date(order.createdAt).toLocaleDateString('en-NG', {
                year: 'numeric',
                month: 'long',
                day: 'numeric'
              })}` : 'Order date not recorded'}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {!livePreview && canCancel(order) && order.revision !== undefined && (
              <button
                onClick={() => { setCancelError(''); setCancelOpen(true); }}
                className="flex items-center gap-2 px-4 py-2 border border-red-300 rounded-lg text-red-700 hover:bg-red-50 transition-colors"
              >
                <XCircle size={18} />
                Cancel order
              </button>
            )}
            <button
              onClick={handlePrint}
              className="flex items-center gap-2 px-4 py-2 border border-[#D4C4A8] rounded-lg text-[#5D3A1A] hover:bg-[#F5F1E8] transition-colors"
            >
              <Printer size={18} />
              Print
            </button>
            <button
              disabled title="Invoice downloads are not available"
              className="flex items-center gap-2 px-4 py-2 bg-[#8B5A2B] text-white rounded-lg hover:bg-[#6B4423] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download size={18} />
              Invoice
            </button>
          </div>
        </div>

        {cancelError && <p role="alert" className="mb-6 p-4 rounded-lg bg-red-50 text-red-700">{cancelError}</p>}
        {order.status === 'cancelled' && order.cancelReason && order.cancelledBy === order.userId && <p className="mb-6 text-[#A67B5B]">Your reason: {order.cancelReason}</p>}
        <AlertDialog open={cancelOpen} onOpenChange={open => { if (!cancelling) setCancelOpen(open); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel this order?</AlertDialogTitle>
              <AlertDialogDescription>
                Order {order.orderNumber} will be cancelled. This cannot be undone. You can tell us why (optional).
              </AlertDialogDescription>
            </AlertDialogHeader>
            <label className="block text-sm text-[#5D3A1A]">
              Reason (optional)
              <textarea
                className="mt-1 w-full p-3 border border-[#D4C4A8] rounded-lg bg-[#FAF7F2]"
                value={cancelNote}
                onChange={event => setCancelNote(event.target.value)}
                maxLength={300}
                disabled={cancelling}
              />
            </label>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={cancelling}>Keep order</AlertDialogCancel>
              <AlertDialogAction
                className="bg-red-700 hover:bg-red-800"
                disabled={cancelling}
                onClick={event => { event.preventDefault(); void confirmCancel(); }}
              >
                {cancelling ? 'Cancelling…' : 'Cancel order'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Status Banner */}
        <div className={`${status.bgColor} rounded-xl p-6 mb-8`}>
          <div className="flex items-center gap-4">
            <div className={`w-14 h-14 ${status.bgColor} rounded-full flex items-center justify-center`}>
              <StatusIcon className={status.color} size={28} />
            </div>
            <div>
              <p className={`text-lg font-semibold ${status.color}`}>{status.label}</p>
              <p className="text-[#5D3A1A]">{status.description}</p>
              {order.quoteStatus && <p>Quote: {order.quoteStatus.replaceAll('_', ' ')} · Payment: {order.paymentStatus} · Fulfillment: {order.fulfillmentStatus}</p>}
            </div>
          </div>
          {order.trackingNumber && (
            <div className="mt-4 pt-4 border-t border-current border-opacity-20">
              <p className="text-sm text-[#5D3A1A]">
                <strong>Tracking Number:</strong> {order.trackingNumber}
              </p>
            </div>
          )}
        </div>

        <div className="grid lg:grid-cols-3 gap-8">
          {/* Order Items */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-xl border border-[#E8DFD0] overflow-hidden">
              <div className="p-6 border-b border-[#E8DFD0]">
                <h2 className="text-xl font-semibold text-[#5D3A1A]">Order Items</h2>
              </div>
              <div className="divide-y divide-[#E8DFD0]">
                {order.items.length === 0 && <p className="p-6 text-[#A67B5B]">Order items were not recorded.</p>}
                {order.items.map((item) => (
                  <div key={item.id} className="p-6 flex gap-4">
                    {item.image ? <img loading="lazy" decoding="async"
                      src={item.image}
                      alt={item.name}
                      className="w-20 h-20 object-cover rounded-lg"
                    /> : <div aria-hidden="true" className="w-20 h-20 rounded-lg bg-[#F5F1E8] flex items-center justify-center">
                      <Package className="text-[#D4C4A8]" size={28} />
                    </div>}
                    <div className="flex-1">
                      {item.productId ? <Link
                        to={`/product/${item.productId}`}
                        className="font-medium text-[#5D3A1A] hover:text-[#8B5A2B] transition-colors"
                      >
                        {item.name}
                      </Link> : <span className="font-medium text-[#5D3A1A]">{item.name}</span>}
                      <p className="text-[#A67B5B] text-sm mt-1">
                        Qty: {item.quantity ?? 'Not recorded'}
                      </p>
                      <p className="font-semibold text-[#8B5A2B] mt-2">
                        {money(item.price)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-[#5D3A1A]">
                        {money(item.price !== undefined && item.quantity !== undefined ? item.price * item.quantity : undefined)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Order Summary */}
          <div className="space-y-6">
            {/* Order Info */}
            <div className="bg-white rounded-xl border border-[#E8DFD0] overflow-hidden">
              <div className="p-6 border-b border-[#E8DFD0]">
                <h2 className="text-xl font-semibold text-[#5D3A1A]">Order Summary</h2>
              </div>
              <div className="p-6 space-y-3">
                <div className="flex justify-between text-[#A67B5B]">
                  <span>Subtotal</span>
                  <span>{money(order.subtotal)}</span>
                </div>
                <div className="flex justify-between text-[#A67B5B]">
                  <span>Shipping</span>
                  <span>{order.quoteStatus === 'awaiting_delivery_quote' ? 'To be confirmed through WhatsApp' : money(order.shipping)}</span>
                </div>
                <div className="flex justify-between text-[#A67B5B]"><span>Tax</span><span>{order.quoteStatus ? 'Not applied' : money(order.tax)}</span></div>
                {order.discount !== undefined && order.discount > 0 && (
                  <div className="flex justify-between text-green-600">
                    <span>Discount</span>
                    <span>-{money(order.discount)}</span>
                  </div>
                )}
                <div className="pt-3 border-t border-[#E8DFD0] flex justify-between">
                  <span className="font-semibold text-[#5D3A1A]">Total</span>
                  <span className="font-bold text-xl text-[#8B5A2B]">
                    {order.quoteStatus === 'awaiting_delivery_quote' ? 'Awaiting delivery quote' : money(order.total)}
                  </span>
                </div>
              </div>
            </div>

            {/* Shipping Address */}
            <div className="bg-white rounded-xl border border-[#E8DFD0] overflow-hidden">
              <div className="p-6 border-b border-[#E8DFD0]">
                <div className="flex items-center gap-2">
                  <MapPin className="text-[#8B5A2B]" size={20} />
                  <h2 className="text-lg font-semibold text-[#5D3A1A]">Shipping Address</h2>
                </div>
              </div>
              <div className="p-6">
                <p className="font-medium text-[#5D3A1A]">{order.shippingAddress.name || 'Recipient name not recorded'}</p>
                <p className="text-[#A67B5B] mt-1">{order.shippingAddress.street || 'Street address not recorded'}</p>
                <p className="text-[#A67B5B]">{[order.shippingAddress.city, order.shippingAddress.state, order.shippingAddress.zipCode, order.shippingAddress.country].filter(Boolean).join(', ') || 'Location not recorded'}</p>
                <p className="text-[#A67B5B] mt-2">{order.shippingAddress.phone}</p>
              </div>
            </div>

            {/* Payment Method */}
            <div className="bg-white rounded-xl border border-[#E8DFD0] overflow-hidden">
              <div className="p-6 border-b border-[#E8DFD0]">
                <div className="flex items-center gap-2">
                  <CreditCard className="text-[#8B5A2B]" size={20} />
                  <h2 className="text-lg font-semibold text-[#5D3A1A]">Payment Method</h2>
                </div>
              </div>
              <div className="p-6">
                <p className="text-sm text-[#A67B5B] mb-2">Payment confirmation is not available on this page. Order status alone is not proof of payment.</p>
                <p className="text-[#5D3A1A]">{order.paymentMethod || 'Not recorded'}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Need Help */}
        <div className="mt-12 bg-[#F5F1E8] rounded-xl p-6">
          <h3 className="text-lg font-semibold text-[#5D3A1A] mb-2">Need Help?</h3>
          <p className="text-[#A67B5B] mb-4">
            If you have any questions about your order, please contact our customer support team.
          </p>
          <Link
            to="/contact"
            className="inline-flex items-center gap-2 text-[#8B5A2B] hover:text-[#6B4423] font-medium transition-colors"
          >
            Contact Support
            <ArrowLeft size={18} className="rotate-180" />
          </Link>
        </div>
      </div>
    </div>
  );
};
