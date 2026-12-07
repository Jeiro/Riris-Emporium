import { mainStore } from '../lib/mainStore';
import { mainStaffOrders } from './staffOrders';
import { supabase } from '../lib/supabase';

// Only recorded, verified bank payments count as revenue. Pending order estimates do not.
export async function verifiedRevenue(): Promise<number> {
  if (mainStore) {
    const {verifiedRevenueMinor} = await mainStaffOrders.revenue();
    if (!Number.isSafeInteger(verifiedRevenueMinor) || verifiedRevenueMinor < 0) throw new Error('Verified revenue is unavailable.');
    return verifiedRevenueMinor / 100;
  }
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) throw new Error('Please sign in again.');
  const actor = auth.user.id;
  async function authorize() {
    const { data, error } = await supabase.from('users').select('id,role').eq('id', actor).single();
    const { data: session, error: authError } = await supabase.auth.getUser();
    if (error || authError || session.user?.id !== actor || data?.id !== actor || data.role !== 'admin') {
      throw new Error('Current administrator access required.');
    }
  }
  await authorize();
  let minor = 0;
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.from('payments').select('amount_minor')
      .eq('status', 'paid').order('id').range(offset, offset + 499);
    if (error) throw new Error('Verified revenue is unavailable.');
    for (const row of data || []) {
      const amount = Number(row.amount_minor);
      if (!Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(minor + amount)) throw new Error('Invalid recorded payment.');
      minor += amount;
    }
    if ((data?.length || 0) < 500) break;
    if (offset >= 49500) throw new Error('Revenue requires a reviewed aggregation endpoint.');
  }
  await authorize();
  return minor / 100;
}
