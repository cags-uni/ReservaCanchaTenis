import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { AuditAction, AuditLogEntry } from '@/types';
import {
  createAuditLog,
  getCurrentAdminUser,
} from '@/api/auditLog';

export interface CreateAuditLogParams {
  reservationId?: string;
  action: AuditAction;
  oldValue?: Record<string, unknown>;
  newValue?: Record<string, unknown>;
  reason?: string;
  metadata?: Record<string, unknown>;
}

export interface AuditLogWithUser extends AuditLogEntry {
  user_full_name?: string;
  user_email?: string;
}

/**
 * Hook for audit logging operations
 * Automatically includes the current user ID from auth context
 */
export default function useAuditLog() {
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Get current user on mount
  useEffect(() => {
    const getUser = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        setCurrentUserId(user?.id || null);
      } catch (error) {
        console.error('Error getting current user:', error);
        setCurrentUserId(null);
      } finally {
        setLoading(false);
      }
    };

    void getUser();

    // Subscribe to auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setCurrentUserId(session?.user?.id || null);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  /**
   * Create an audit log entry with the current user
   */
  const log = useCallback(async (params: CreateAuditLogParams): Promise<void> => {
    const { id: userId } = await getCurrentAdminUser();
    await createAuditLog({
      reservationId: params.reservationId ?? undefined,
      userId,
      action: params.action,
      oldValue: params.oldValue ?? null,
      newValue: params.newValue ?? null,
      reason: params.reason ?? null,
    });
  }, []);

  /**
   * Create an audit log entry with an explicit user ID (for system actions or other users)
   */
  const logAs = useCallback(async (
    params: CreateAuditLogParams,
    userId: string
  ): Promise<void> => {
    await createAuditLog({
      reservationId: params.reservationId ?? undefined,
      userId,
      action: params.action,
      oldValue: params.oldValue ?? null,
      newValue: params.newValue ?? null,
      reason: params.reason ?? null,
    });
  }, []);

  /**
   * Get audit logs for a specific reservation with user info joined
   */
  const getReservationAuditLogs = useCallback(async (
    reservationId: string
  ): Promise<AuditLogWithUser[]> => {
    try {
      const { data, error } = await supabase
        .from('reservation_audit_log')
        .select(`
          *,
          user:user_id (full_name, email)
        `)
        .eq('reservation_id', reservationId)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching audit logs:', error);
        return [];
      }

      return (data || []).map((entry: Record<string, unknown>) => ({
        ...entry,
        user_full_name: (entry.user as Record<string, unknown> | undefined)?.full_name as string | undefined,
        user_email: (entry.user as Record<string, unknown> | undefined)?.email as string | undefined,
      })) as AuditLogWithUser[];
    } catch (err) {
      console.error('Unexpected error fetching audit logs:', err);
      return [];
    }
  }, []);

  /**
   * Get recent audit logs with user info joined
   */
  const getRecentAuditLogs = useCallback(async (
    limit: number = 50
  ): Promise<AuditLogWithUser[]> => {
    try {
      const { data, error } = await supabase
        .from('reservation_audit_log')
        .select(`
          *,
          user:user_id (full_name, email)
        `)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) {
        console.error('Error fetching recent audit logs:', error);
        return [];
      }

      return (data || []).map((entry: Record<string, unknown>) => ({
        ...entry,
        user_full_name: (entry.user as Record<string, unknown> | undefined)?.full_name as string | undefined,
        user_email: (entry.user as Record<string, unknown> | undefined)?.email as string | undefined,
      })) as AuditLogWithUser[];
    } catch (err) {
      console.error('Unexpected error fetching recent audit logs:', err);
      return [];
    }
  }, []);

  /**
   * Log reservation creation
   */
  const logReservationCreated = useCallback(async (
    reservationId: string,
    reservationDetails: Record<string, unknown>
  ): Promise<void> => {
    return log({
      reservationId,
      action: 'CREATED',
      newValue: reservationDetails,
    });
  }, [log]);

  /**
   * Log status change
   */
  const logStatusChanged = useCallback(async (
    reservationId: string,
    oldStatus: string,
    newStatus: string,
    reason?: string
  ): Promise<void> => {
    return log({
      reservationId,
      action: 'STATUS_CHANGED',
      oldValue: { status: oldStatus },
      newValue: { status: newStatus },
      reason,
    });
  }, [log]);

  /**
   * Log payment status change
   */
  const logPaymentStatusChanged = useCallback(async (
    reservationId: string,
    oldPaymentStatus: string,
    newPaymentStatus: string,
    reason?: string
  ): Promise<void> => {
    return log({
      reservationId,
      action: 'PAYMENT_STATUS_CHANGED',
      oldValue: { payment_status: oldPaymentStatus },
      newValue: { payment_status: newPaymentStatus },
      reason,
    });
  }, [log]);

  /**
   * Log slot blocking
   */
  const logSlotBlocked = useCallback(async (
    reservationId: string | undefined,
    blockDetails: Record<string, unknown>
  ): Promise<void> => {
    return log({
      reservationId,
      action: 'BLOCKED',
      newValue: blockDetails,
    });
  }, [log]);

  /**
   * Log slot unblocking
   */
  const logSlotUnblocked = useCallback(async (
    reservationId: string | undefined,
    unblockDetails: Record<string, unknown>
  ): Promise<void> => {
    return log({
      reservationId,
      action: 'UNBLOCKED',
      newValue: unblockDetails,
    });
  }, [log]);

  /**
   * Log reservation cancellation
   */
  const logReservationCancelled = useCallback(async (
    reservationId: string,
    oldStatus: string,
    cancellationReason: string
  ): Promise<void> => {
    return log({
      reservationId,
      action: 'CANCELLED',
      oldValue: { status: oldStatus },
      newValue: { status: 'rejected' },
      reason: cancellationReason,
    });
  }, [log]);

  /**
   * Log voucher upload
   */
  const logVoucherUploaded = useCallback(async (
    reservationId: string,
    voucherUrl: string
  ): Promise<void> => {
    return log({
      reservationId,
      action: 'VOUCHER_UPLOADED',
      newValue: { voucher_url: voucherUrl },
    });
  }, [log]);

  /**
   * Log general reservation update
   */
  const logReservationUpdated = useCallback(async (
    reservationId: string,
    oldValues: Record<string, unknown>,
    newValues: Record<string, unknown>,
    reason?: string
  ): Promise<void> => {
    return log({
      reservationId,
      action: 'UPDATED',
      oldValue: oldValues,
      newValue: newValues,
      reason,
    });
  }, [log]);

  return {
    // State
    loading,
    currentUserId,
    // Core logging functions
    log,
    logAs,
    // Query functions
    getReservationAuditLogs,
    getRecentAuditLogs,
    // Convenience functions for common actions
    logReservationCreated,
    logStatusChanged,
    logPaymentStatusChanged,
    logSlotBlocked,
    logSlotUnblocked,
    logReservationCancelled,
    logVoucherUploaded,
    logReservationUpdated,
  };
}