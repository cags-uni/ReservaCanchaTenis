import { supabase } from '@/lib/supabase';
import type { AuditAction, AuditLogEntry } from '@/types';

// ============================================
// Audit Log Data Types
// ============================================

export interface AuditLogData {
  reservationId?: string;
  userId: string | null;
  action: AuditAction;
  oldValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  reason?: string | null;
}

// ============================================
// Audit Log API
// ============================================

/**
 * Create an audit log entry for a reservation operation
 */
export async function createAuditLog(data: AuditLogData): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from('reservation_audit_log')
      .insert({
        reservation_id: data.reservationId,
        user_id: data.userId,
        action: data.action,
        old_value: data.oldValue ?? null,
        new_value: data.newValue ?? null,
        reason: data.reason ?? null,
        created_at: new Date().toISOString(),
      });

    if (error) {
      console.error('Error creating audit log:', error);
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (error) {
    console.error('Exception creating audit log:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Get audit logs for a specific reservation
 */
export async function getAuditLogsByReservation(
  reservationId: string
): Promise<{ data: AuditLogEntry[]; error: string | null }> {
  try {
    const { data, error } = await supabase
      .from('reservation_audit_log')
      .select('*')
      .eq('reservation_id', reservationId)
      .order('created_at', { ascending: false });

    if (error) {
      return { data: [], error: error.message };
    }

    return { data: (data as AuditLogEntry[]) || [], error: null };
  } catch (error) {
    return {
      data: [],
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Get recent audit logs with optional filtering
 */
export async function getRecentAuditLogs(
  options?: {
    limit?: number;
    startDate?: string;
    endDate?: string;
    action?: AuditAction;
    userId?: string;
  }
): Promise<{ data: AuditLogEntry[]; error: string | null }> {
  try {
    const limit = options?.limit ?? 100;
    const startDate = options?.startDate;
    const endDate = options?.endDate;
    const action = options?.action;
    const userId = options?.userId;

    let query = supabase
      .from('reservation_audit_log')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (startDate) {
      query = query.gte('created_at', startDate);
    }

    if (endDate) {
      query = query.lte('created_at', endDate);
    }

    if (action) {
      query = query.eq('action', action);
    }

    if (userId) {
      query = query.eq('user_id', userId);
    }

    const { data, error } = await query;

    if (error) {
      return { data: [], error: error.message };
    }

    return { data: (data as AuditLogEntry[]) || [], error: null };
  } catch (error) {
    return {
      data: [],
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Get admin user ID from current session
 */
export async function getCurrentAdminUser(): Promise<{ id: string | null; fullName: string | null }> {
  try {
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return { id: null, fullName: null };
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('id, full_name')
      .eq('id', user.id)
      .single();

    return {
      id: profile?.id || user.id,
      fullName: profile?.full_name || null,
    };
  } catch {
    return { id: null, fullName: null };
  }
}

// ============================================
// Audit Log Helper Functions
// ============================================

/**
 * Create audit log with full context including who performed the action
 */
export async function logReservationAction(
  reservationId: string,
  action: AuditAction,
  options: {
    newValue?: Record<string, unknown>;
    oldValue?: Record<string, unknown>;
    reason?: string;
  } = {}
): Promise<{ success: boolean; error?: string }> {
  const { id: userId } = await getCurrentAdminUser();

  return createAuditLog({
    reservationId,
    userId,
    action,
    oldValue: options.oldValue ?? null,
    newValue: options.newValue ?? null,
    reason: options.reason ?? null,
  });
}

/**
 * Log reservation creation
 */
export async function logReservationCreated(
  reservationId: string,
  reservationData: {
    courtId: number;
    date: string;
    startHour: number;
    customerName: string;
    price: number;
    paymentStatus: string;
  },
  adminUserId?: string | null
): Promise<{ success: boolean; error?: string }> {
  return createAuditLog({
    reservationId,
    userId: adminUserId ?? null,
    action: 'CREATED',
    newValue: {
      court_id: reservationData.courtId,
      date: reservationData.date,
      start_hour: reservationData.startHour,
      customer_name: reservationData.customerName,
      price: reservationData.price,
      payment_status: reservationData.paymentStatus,
    },
  });
}

/**
 * Log reservation status change
 */
export async function logStatusChange(
  reservationId: string,
  oldStatus: string,
  newStatus: string,
  adminUserId: string,
  reason?: string
): Promise<{ success: boolean; error?: string }> {
  return createAuditLog({
    reservationId,
    userId: adminUserId,
    action: 'STATUS_CHANGED',
    oldValue: { status: oldStatus },
    newValue: { status: newStatus },
    reason: reason ?? null,
  });
}

/**
 * Log payment status change
 */
export async function logPaymentStatusChange(
  reservationId: string,
  oldPaymentStatus: string,
  newPaymentStatus: string,
  adminUserId: string,
  reason?: string
): Promise<{ success: boolean; error?: string }> {
  return createAuditLog({
    reservationId,
    userId: adminUserId,
    action: 'PAYMENT_STATUS_CHANGED',
    oldValue: { payment_status: oldPaymentStatus },
    newValue: { payment_status: newPaymentStatus },
    reason: reason ?? null,
  });
}

/**
 * Log slot blocking
 */
export async function logSlotBlocked(
  reservationId: string,
  blockData: {
    courtId: number | 'all';
    date: string;
    startHour: number;
    endHour: number;
    reason: string;
  },
  adminUserId: string
): Promise<{ success: boolean; error?: string }> {
  return createAuditLog({
    reservationId,
    userId: adminUserId,
    action: 'BLOCKED',
    newValue: {
      court_id: blockData.courtId,
      date: blockData.date,
      start_hour: blockData.startHour,
      end_hour: blockData.endHour,
      reason: blockData.reason,
    },
    reason: blockData.reason,
  });
}

/**
 * Log slot unblocking
 */
export async function logSlotUnblocked(
  reservationId: string,
  unblockData: {
    courtId: number;
    date: string;
    startHour: number;
  },
  adminUserId: string,
  reason?: string
): Promise<{ success: boolean; error?: string }> {
  return createAuditLog({
    reservationId,
    userId: adminUserId,
    action: 'UNBLOCKED',
    newValue: {
      court_id: unblockData.courtId,
      date: unblockData.date,
      start_hour: unblockData.startHour,
    },
    reason: reason ?? null,
  });
}

/**
 * Log reservation cancellation
 */
export async function logReservationCancelled(
  reservationId: string,
  oldValues: {
    status: string;
    paymentStatus: string;
  },
  newValues: {
    status: string;
    paymentStatus: string;
  },
  adminUserId: string,
  reason: string
): Promise<{ success: boolean; error?: string }> {
  return createAuditLog({
    reservationId,
    userId: adminUserId,
    action: 'CANCELLED',
    oldValue: oldValues,
    newValue: newValues,
    reason,
  });
}

/**
 * Log voucher upload
 */
export async function logVoucherUploaded(
  reservationId: string,
  adminUserId: string
): Promise<{ success: boolean; error?: string }> {
  return createAuditLog({
    reservationId,
    userId: adminUserId,
    action: 'VOUCHER_UPLOADED',
    newValue: {
      voucher_uploaded_at: new Date().toISOString(),
    },
  });
}
// ============================================
// Audit Log Helper Utilities (for display)
// ============================================

/**
 * Mapping of audit actions to display labels (Spanish)
 */
export const AUDIT_ACTION_LABELS: Partial<Record<AuditAction, string>> = {
  CREATED: 'Creado',
  STATUS_CHANGED: 'Estado Cambiado',
  PAYMENT_STATUS_CHANGED: 'Pago Actualizado',
  PAYMENT_CONFIRMED: 'Pago Confirmado',
  PAYMENT_RECEIVED: 'Pago Recibido',
  BLOCKED: 'Bloqueado',
  UNBLOCKED: 'Desbloqueado',
  CANCELLED: 'Cancelado',
  REJECTED: 'Rechazado',
  VOUCHER_UPLOADED: 'Comprobante Subido',
  ROLE_CHANGED: 'Rol Cambiado',
  UPDATED: 'Actualizado',
};

/**
 * Color coding for action types
 */
export const AUDIT_ACTION_COLORS: Partial<Record<AuditAction, string>> = {
  CREATED: 'bg-green-100 text-green-800 border-green-200',
  STATUS_CHANGED: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  PAYMENT_STATUS_CHANGED: 'bg-blue-100 text-blue-800 border-blue-200',
  PAYMENT_CONFIRMED: 'bg-green-100 text-green-800 border-green-200',
  PAYMENT_RECEIVED: 'bg-blue-100 text-blue-800 border-blue-200',
  BLOCKED: 'bg-red-100 text-red-800 border-red-200',
  UNBLOCKED: 'bg-gray-100 text-gray-800 border-gray-200',
  CANCELLED: 'bg-red-100 text-red-800 border-red-200',
  REJECTED: 'bg-red-100 text-red-800 border-red-200',
  VOUCHER_UPLOADED: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  ROLE_CHANGED: 'bg-purple-100 text-purple-800 border-purple-200',
  UPDATED: 'bg-orange-100 text-orange-800 border-orange-200',
};

/**
 * Format a date for display in the audit log
 */
export function formatAuditDate(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleString('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Extract changes from old_value and new_value
 */
export interface ChangeDetail {
  field: string;
  oldValue: unknown;
  newValue: unknown;
}

export function extractChanges(
  oldValue: Record<string, unknown> | null,
  newValue: Record<string, unknown> | null
): ChangeDetail[] {
  const changes: ChangeDetail[] = [];
  const allKeys = new Set([
    ...(oldValue ? Object.keys(oldValue) : []),
    ...(newValue ? Object.keys(newValue) : []),
  ]);

  for (const key of allKeys) {
    const oldVal = oldValue?.[key];
    const newVal = newValue?.[key];

    // Skip if both values are the same
    if (JSON.stringify(oldVal) === JSON.stringify(newVal)) {
      continue;
    }

    changes.push({
      field: key,
      oldValue: oldVal ?? '-',
      newValue: newVal ?? '-',
    });
  }

  return changes;
}

/**
 * Format a value for display in changes
 */
export function formatChangeValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '-';
  }
  if (typeof value === 'object') {
    return JSON.stringify(value, null, 2);
  }
  return String(value);
}

/**
 * Get action badge info for rendering
 * Returns color class and label for use in components
 */
export function getActionBadgeInfo(action: AuditAction): { colorClass: string; label: string } {
  const colorClass = AUDIT_ACTION_COLORS[action] || 'bg-gray-100 text-gray-800';
  const label = AUDIT_ACTION_LABELS[action] || action;

  return { colorClass, label };
}