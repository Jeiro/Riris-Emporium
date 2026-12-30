export interface StoredUserRow {
  id: string; email: string | null; name?: string | null; last_name?: string | null;
  phone?: string | null; role?: string | null; created_at?: string | null;
}
export interface OrderSummaryRow { ownerId: string; paymentStatus: string; totalMinor: number | null }
export interface AdminUserRow {
  id: string; firstName: string; lastName: string; email: string; phone?: string;
  role: string; createdAt: string; orderCount: number; totalSpent: number;
}

// Maps public.users rows for the staff Users page. "Spent" counts verified payments only.
export function adminUserRows(users: StoredUserRow[], orders: OrderSummaryRow[]): AdminUserRow[] {
  const stats = new Map<string, { count: number; paidMinor: number }>();
  for (const order of orders) {
    const entry = stats.get(order.ownerId) ?? { count: 0, paidMinor: 0 };
    entry.count++;
    if (order.paymentStatus === 'paid' && order.totalMinor !== null) entry.paidMinor += order.totalMinor;
    stats.set(order.ownerId, entry);
  }
  return users.map(user => {
    const entry = stats.get(user.id);
    return {
      id: user.id, firstName: user.name?.trim() ?? '', lastName: user.last_name?.trim() ?? '',
      email: user.email ?? '', phone: user.phone ?? undefined, role: user.role ?? 'customer',
      createdAt: user.created_at ?? '',
      orderCount: entry?.count ?? 0, totalSpent: (entry?.paidMinor ?? 0) / 100,
    };
  });
}
