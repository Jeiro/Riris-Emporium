// Transport contract only. No browser field is authority for pricing or payment.
export interface OrderCustomer {
  firstName: string; lastName: string; email: string; phone: string;
  address: string; city: string; state: string; zipCode: string;
}
export interface OrderLineSnapshot {
  productId: string; name: string; quantity: number;
  unitAmountMinor: number; lineAmountMinor: number;
}
export interface PendingOrderReceipt {
  id: string;
  reference: string;
  currency: 'NGN';
  paymentStatus: 'pending';
  fulfillmentStatus: 'pending';
  quoteStatus: 'awaiting_delivery_quote' | 'confirmed';
  revision: number;
  quoteRevision: number;
  subtotalMinor: number;
  deliveryMinor: number | null;
  totalMinor: number | null;
  items: OrderLineSnapshot[];
  customer: OrderCustomer;
}
