import { capabilityDigest, recoveryResponse, type RecoveryInput } from '../_shared/walkin-recovery.ts';

type Result = { data: unknown; error: { code?: string; message?: string } | null };
export type WalkinRpc = (name: string, args: Record<string, unknown>, timeout: number) => Promise<Result>;

export async function requestStagingCashWalkin(capability: string, call: WalkinRpc) {
  const unavailable = { status: 503, body: { error: 'REQUEST_UNAVAILABLE' } };
  const throttled = { status: 429, body: { error: 'REQUEST_UNAVAILABLE' } };
  const input: RecoveryInput = { action: 'create', paymentMethod: 'cash', capability };
  let ticket: string | undefined;
  let dispatched = false;
  try {
    const { data, error } = await call('public_walkin_admit', {}, 2500);
    if (error || !data || typeof data !== 'object' || !('status' in data)) return unavailable;
    if (data.status === 'denied') return throttled;
    if (data.status !== 'allowed' || !('ticket' in data) || typeof data.ticket !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(data.ticket)) return unavailable;
    ticket = data.ticket;
    const args = { p_ticket: ticket, p_digest: await capabilityDigest(capability), p_action: 'create', p_method: 'cash' };
    const binding = await call('public_walkin_bind', args, 1000);
    if (binding.error || !binding.data || typeof binding.data !== 'object' || !('status' in binding.data)) return unavailable;
    if (binding.data.status !== 'allowed') return binding.data.status === 'denied' ? throttled : unavailable;
    dispatched = true;
    const result = await call('public_walkin_execute', args, 5000);
    if (result.error?.code === 'P0001' && result.error.message === 'WALKIN_RATE_LIMITED') return throttled;
    return !result.error ? recoveryResponse(result.data, input) ?? unavailable : unavailable;
  } catch {
    return unavailable;
  } finally {
    if (ticket && !dispatched) {
      try { await call('public_walkin_finish', { p_ticket: ticket, p_kind: 'unavailable' }, 1000); }
      catch { /* The existing lease sweep remains authoritative. */ }
    }
  }
}
