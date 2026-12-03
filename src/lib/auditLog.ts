import { supabase } from './supabase';
import { AuditAction, AuditLogEntry } from '@/types';

/**
 * Parameters for creating an audit log entry
 */
export interface CreateAuditLogParams {
  reservationId?: string;
  userId?: string;
  action: AuditAction;
  oldValue?: Record<string, unknown>;
  newValue?: Record<string, unknown>;
  reason?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}

/**
 * Create an audit log entry in Supabase
 * Inserts into reservation_audit_log table with auto-generated ID and timestamp
 */
export async function createAuditLog(params: CreateAuditLogParams): Promise<void> {
  const { reservationId, userId, action, oldValue, newValue, reason, metadata, ipAddress } = params;

  try {
    const { error } = await supabase.from('reservation_audit_log').insert({
      reservation_id: reservationId || null,
      user_id: userId || null,
      action,
      old_value: oldValue || null,
      new_value: newValue || null,
      reason: reason || null,
      metadata: metadata || null,
      ip_address: ipAddress || null,
    });

    if (error) {
      console.error('Error creating audit log:', error);
      // Don't throw - audit logging should not break main functionality
    }
  } catch (err) {
    console.error('Unexpected error creating audit log:', err);
    // Don't throw - audit logging should not break main functionality
  }
}

/**
 * Create audit log using the current user's ID from auth context
 * Convenience function that auto-includes the user ID
 */
export async function logAuditEvent(
  params: Omit<CreateAuditLogParams, 'userId'>,
  userId?: string
): Promise<void> {
  return createAuditLog({
    ...params,
    userId,
  });
}

/**
 * Get audit logs for a specific reservation
 */
export async function getReservationAuditLogs(
  reservationId: string
): Promise<AuditLogEntry[]> {
  try {
    const { data, error } = await supabase
      .from('reservation_audit_log')
      .select('*')
      .eq('reservation_id', reservationId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching audit logs:', error);
      return [];
    }

    return (data as AuditLogEntry[]) || [];
  } catch (err) {
    console.error('Unexpected error fetching audit logs:', err);
    return [];
  }
}

/**
 * Get recent audit logs with optional limit
 */
export async function getRecentAuditLogs(limit: number = 50): Promise<AuditLogEntry[]> {
  try {
    const { data, error } = await supabase
      .from('reservation_audit_log')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('Error fetching recent audit logs:', error);
      return [];
    }

    return (data as AuditLogEntry[]) || [];
  } catch (err) {
    console.error('Unexpected error fetching recent audit logs:', err);
    return [];
  }
}

/**
 * Get audit logs by user (admin actions)
 */
export async function getUserAuditLogs(userId: string): Promise<AuditLogEntry[]> {
  try {
    const { data, error } = await supabase
      .from('reservation_audit_log')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching user audit logs:', error);
      return [];
    }

    return (data as AuditLogEntry[]) || [];
  } catch (err) {
    console.error('Unexpected error fetching user audit logs:', err);
    return [];
  }
}

/**
 * Helper to create audit log for reservation creation
 */
export async function logReservationCreated(
  reservationId: string,
  adminUserId: string,
  reservationDetails: Record<string, unknown>
): Promise<void> {
  return createAuditLog({
    reservationId,
    userId: adminUserId,
    action: 'CREATED',
    newValue: reservationDetails,
  });
}

/**
 * Helper to create audit log for status changes
 */
export async function logStatusChanged(
  reservationId: string,
  adminUserId: string,
  oldStatus: string,
  newStatus: string,
  reason?: string
): Promise<void> {
  return createAuditLog({
    reservationId,
    userId: adminUserId,
    action: 'STATUS_CHANGED',
    oldValue: { status: oldStatus },
    newValue: { status: newStatus },
    reason,
  });
}

/**
 * Helper to create audit log for payment status changes
 */
export async function logPaymentStatusChanged(
  reservationId: string,
  adminUserId: string,
  oldPaymentStatus: string,
  newPaymentStatus: string,
  reason?: string
): Promise<void> {
  return createAuditLog({
    reservationId,
    userId: adminUserId,
    action: 'PAYMENT_STATUS_CHANGED',
    oldValue: { payment_status: oldPaymentStatus },
    newValue: { payment_status: newPaymentStatus },
    reason,
  });
}

/**
 * Helper to create audit log for slot blocking
 */
export async function logSlotBlocked(
  reservationId: string | undefined,
  adminUserId: string,
  blockDetails: Record<string, unknown>
): Promise<void> {
  return createAuditLog({
    reservationId,
    userId: adminUserId,
    action: 'BLOCKED',
    newValue: blockDetails,
  });
}

/**
 * Helper to create audit log for slot unblocking
 */
export async function logSlotUnblocked(
  reservationId: string | undefined,
  adminUserId: string,
  unblockDetails: Record<string, unknown>
): Promise<void> {
  return createAuditLog({
    reservationId,
    userId: adminUserId,
    action: 'UNBLOCKED',
    newValue: unblockDetails,
  });
}

/**
 * Helper to create audit log for reservation cancellation
 */
export async function logReservationCancelled(
  reservationId: string,
  adminUserId: string,
  oldStatus: string,
  cancellationReason: string
): Promise<void> {
  return createAuditLog({
    reservationId,
    userId: adminUserId,
    action: 'CANCELLED',
    oldValue: { status: oldStatus },
    newValue: { status: 'rejected' },
    reason: cancellationReason,
  });
}

/**
 * Helper to create audit log for voucher upload
 */
export async function logVoucherUploaded(
  reservationId: string,
  userId: string,
  voucherUrl: string
): Promise<void> {
  return createAuditLog({
    reservationId,
    userId,
    action: 'VOUCHER_UPLOADED',
    newValue: { voucher_url: voucherUrl },
  });
}

/**
 * Helper to create audit log for general updates
 */
export async function logReservationUpdated(
  reservationId: string,
  adminUserId: string,
  oldValues: Record<string, unknown>,
  newValues: Record<string, unknown>,
  reason?: string
): Promise<void> {
  return createAuditLog({
    reservationId,
    userId: adminUserId,
    action: 'UPDATED',
    oldValue: oldValues,
    newValue: newValues,
    reason,
  });
}