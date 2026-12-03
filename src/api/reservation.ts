import { supabase } from '@/lib/supabase';
import type { Reservation, PaymentStatus, ReservationStatus } from '@/types';
import { createAuditLog, getCurrentAdminUser } from './auditLog';
import { handleReservationError, handleDatabaseError } from '@/utils/databaseErrors';

// Payment method type
export type PaymentMethod = 'yape' | 'plin' | 'bank_transfer';

// Reservation data for creating a new reservation
export interface ReservationData {
  courtId: number;
  date: string; // YYYY-MM-DD
  startHour: number; // 7-21
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  paymentMethod: PaymentMethod;
  referenceNumber?: string;
  price: number;
}

// Extended data including voucher file for upload
export interface ReservationDataWithVoucher extends ReservationData {
  voucherImage?: File;
}

// API response structure
export interface ReservationResponse {
  success: boolean;
  reservationId?: string;
  message?: string;
  error?: string;
}

// Upload response
interface UploadResponse {
  success: boolean;
  url?: string;
  error?: string;
}

/**
 * Upload voucher image to Supabase Storage
 */
async function uploadVoucher(
  reservationId: string,
  file: File
): Promise<UploadResponse> {
  try {
    const fileExtension = file.name.split('.').pop() || 'jpg';
    const filePath = `vouchers/${reservationId}.${fileExtension}`;

    const { error } = await supabase.storage
      .from('vouchers')
      .upload(filePath, file, {
        upsert: true,
        contentType: file.type,
      });

    if (error) {
      return { success: false, error: error.message };
    }

    const { data } = supabase.storage
      .from('vouchers')
      .getPublicUrl(filePath);

    return { success: true, url: data.publicUrl };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Error al subir voucher',
    };
  }
}

/**
 * Create a new reservation with optional voucher upload
 */
export async function createReservation(
  data: ReservationDataWithVoucher
): Promise<ReservationResponse> {
  try {
    // First, create the reservation record
    const reservationPayload = {
      court_id: data.courtId,
      date: data.date,
      start_hour: data.startHour,
      status: 'pending_confirmation',
      payment_status: 'pending' as PaymentStatus,
      price: data.price,
      customer_name: data.customerName,
      customer_phone: data.customerPhone,
      voucher_url: null,
      block_reason: null,
      user_id: null, // Guest reservation
      created_by: null,
    };

    const { data: reservation, error: reservationError } = await supabase
      .from('reservations')
      .insert(reservationPayload)
      .select()
      .single();

    if (reservationError) {
      // Handle database errors with user-friendly messages
      const handledError = handleReservationError(reservationError);
      console.error('[Reservation] Database error:', handledError.logMessage);
      return {
        success: false,
        message: handledError.userMessage,
        error: reservationError.message,
      };
    }

    // If voucher is provided, upload it
    if (data.voucherImage) {
      const uploadResult = await uploadVoucher(reservation.id, data.voucherImage);

      if (uploadResult.success && uploadResult.url) {
        // Update reservation with voucher URL and payment status
        const { error: updateError } = await supabase
          .from('reservations')
          .update({
            voucher_url: uploadResult.url,
            payment_status: 'voucher_received' as PaymentStatus,
          })
          .eq('id', reservation.id);

        if (updateError) {
          return {
            success: true,
            reservationId: reservation.id,
            message: 'Reserva creada, pero hubo un error al subir el voucher',
          };
        }
      } else {
        return {
          success: true,
          reservationId: reservation.id,
          message: 'Reserva creada, pero el voucher no pudo ser subido',
        };
      }
    }

    // Log reservation creation
    await createAuditLog({
      reservationId: reservation.id,
      userId: null, // Guest reservation
      action: 'CREATED',
      newValue: {
        court_id: data.courtId,
        date: data.date,
        start_hour: data.startHour,
        customer_name: data.customerName,
        customer_phone: data.customerPhone,
        price: data.price,
        payment_status: 'pending',
      },
    });

    return {
      success: true,
      reservationId: reservation.id,
      message: 'Reserva creada exitosamente',
    };
  } catch (error) {
    const handledError = handleDatabaseError(error);
    console.error('[Reservation] Error:', handledError.logMessage);
    return {
      success: false,
      message: handledError.userMessage,
      error: error instanceof Error ? error.message : 'Error desconocido',
    };
  }
}

/**
 * Get a reservation by ID
 */
export async function getReservationById(
  reservationId: string
): Promise<{ data: Reservation | null; error: string | null }> {
  try {
    const { data, error } = await supabase
      .from('reservations')
      .select('*')
      .eq('id', reservationId)
      .single();

    if (error) {
      return { data: null, error: error.message };
    }

    return { data: data as Reservation, error: null };
  } catch (error) {
    return {
      data: null,
      error: error instanceof Error ? error.message : 'Error desconocido',
    };
  }
}

/**
 * Upload payment voucher for existing reservation
 */
export async function uploadReservationVoucher(
  reservationId: string,
  voucherFile: File
): Promise<UploadResponse> {
  try {
    const uploadResult = await uploadVoucher(reservationId, voucherFile);

    if (!uploadResult.success || !uploadResult.url) {
      return uploadResult;
    }

    // Update the reservation with voucher URL
    const { error: updateError } = await supabase
      .from('reservations')
      .update({
        voucher_url: uploadResult.url,
        payment_status: 'voucher_received' as PaymentStatus,
      })
      .eq('id', reservationId);

    if (updateError) {
      return { success: false, error: updateError.message };
    }

    // Log voucher upload
    await createAuditLog({
      reservationId,
      userId: null, // Guest upload
      action: 'VOUCHER_UPLOADED',
      newValue: {
        voucher_url: uploadResult.url,
        payment_status: 'voucher_received',
      },
    });

    return { success: true, url: uploadResult.url };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Error al subir voucher',
    };
  }
}

/**
 * Check if a time slot is available
 */
export async function checkSlotAvailability(
  courtId: number,
  date: string,
  startHour: number
): Promise<{ available: boolean; error?: string }> {
  try {
    const { data, error } = await supabase
      .from('reservations')
      .select('id')
      .eq('court_id', courtId)
      .eq('date', date)
      .eq('start_hour', startHour)
      .not('status', 'eq', 'rejected')
      .single();

    if (error && error.code !== 'PGRST116') {
      return { available: false, error: error.message };
    }

    // If data exists, slot is not available
    return { available: !data };
  } catch (error) {
    const handledError = handleDatabaseError(error);
    console.error('[Reservation] Slot availability check error:', handledError.logMessage);
    return {
      available: false,
      error: handledError.userMessage,
    };
  }
}

/**
 * Cancel a reservation
 */
export async function cancelReservation(
  reservationId: string,
  reason?: string
): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    // Get current reservation data for audit log
    const { data: existingReservation } = await getReservationById(reservationId);

    const { error } = await supabase
      .from('reservations')
      .update({
        status: 'rejected',
        block_reason: reason || 'Cancelled by user',
        updated_at: new Date().toISOString(),
      })
      .eq('id', reservationId);

    if (error) {
      const handledError = handleDatabaseError(error);
      console.error('[Reservation] Cancel error:', handledError.logMessage);
      return {
        success: false,
        message: handledError.userMessage,
        error: error.message,
      };
    }

    // Log the cancellation with before/after values
    if (existingReservation) {
      await createAuditLog({
        reservationId,
        userId: null, // User self-cancellation
        action: 'CANCELLED',
        oldValue: {
          status: existingReservation.status,
          payment_status: existingReservation.payment_status,
        },
        newValue: {
          status: 'rejected',
          payment_status: existingReservation.payment_status,
        },
        reason: reason || 'Cancelled by user',
      });
    }

    return {
      success: true,
      message: 'Reserva cancelada exitosamente',
    };
  } catch (error) {
    const handledError = handleDatabaseError(error);
    console.error('[Reservation] Cancel error:', handledError.logMessage);
    return {
      success: false,
      message: handledError.userMessage,
      error: error instanceof Error ? error.message : 'Error desconocido',
    };
  }
}

// ============================================
// Admin Operations with Audit Logging
// ============================================

/**
 * Update reservation status (admin operation)
 */
export async function updateReservationStatus(
  reservationId: string,
  newStatus: ReservationStatus,
  reason?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    // Get current reservation data for audit log
    const { data: existingReservation } = await getReservationById(reservationId);
    const oldStatus = existingReservation?.status;

    const { error } = await supabase
      .from('reservations')
      .update({
        status: newStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', reservationId);

    if (error) {
      const handledError = handleDatabaseError(error);
      console.error('[Reservation] Status update error:', handledError.logMessage);
      return { success: false, error: handledError.userMessage };
    }

    // Get admin user for audit log
    const { id: adminUserId } = await getCurrentAdminUser();

    // Log the status change
    await createAuditLog({
      reservationId,
      userId: adminUserId,
      action: 'STATUS_CHANGED',
      oldValue: { status: oldStatus },
      newValue: { status: newStatus },
      reason: reason ?? null,
    });

    return { success: true };
  } catch (error) {
    const handledError = handleDatabaseError(error);
    console.error('[Reservation] Status update error:', handledError.logMessage);
    return {
      success: false,
      error: handledError.userMessage,
    };
  }
}

/**
 * Confirm payment for a reservation (admin operation)
 */
export async function confirmPayment(
  reservationId: string,
  referenceNumber?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    // Get current reservation data for audit log
    const { data: existingReservation } = await getReservationById(reservationId);
    const oldPaymentStatus = existingReservation?.payment_status;

    const { error } = await supabase
      .from('reservations')
      .update({
        status: 'confirmed' as ReservationStatus,
        payment_status: 'paid' as PaymentStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', reservationId);

    if (error) {
      const handledError = handleDatabaseError(error);
      console.error('[Reservation] Payment confirm error:', handledError.logMessage);
      return { success: false, error: handledError.userMessage };
    }

    // Get admin user for audit log
    const { id: adminUserId } = await getCurrentAdminUser();

    // Log the payment confirmation
    await createAuditLog({
      reservationId,
      userId: adminUserId,
      action: 'PAYMENT_STATUS_CHANGED',
      oldValue: { payment_status: oldPaymentStatus },
      newValue: {
        payment_status: 'paid',
        status: 'confirmed',
        reference_number: referenceNumber,
      },
      reason: 'Pago confirmado por administrador',
    });

    return { success: true };
  } catch (error) {
    const handledError = handleDatabaseError(error);
    console.error('[Reservation] Payment confirm error:', handledError.logMessage);
    return {
      success: false,
      error: handledError.userMessage,
    };
  }
}

/**
 * Reject payment for a reservation (admin operation)
 */
export async function rejectPayment(
  reservationId: string,
  reason: string
): Promise<{ success: boolean; error?: string }> {
  try {
    // Get current reservation data for audit log
    const { data: existingReservation } = await getReservationById(reservationId);
    const oldPaymentStatus = existingReservation?.payment_status;
    const oldStatus = existingReservation?.status;

    const { error } = await supabase
      .from('reservations')
      .update({
        status: 'rejected' as ReservationStatus,
        payment_status: 'rejected' as PaymentStatus,
        block_reason: reason,
        updated_at: new Date().toISOString(),
      })
      .eq('id', reservationId);

    if (error) {
      const handledError = handleDatabaseError(error);
      console.error('[Reservation] Payment reject error:', handledError.logMessage);
      return { success: false, error: handledError.userMessage };
    }

    // Get admin user for audit log
    const { id: adminUserId } = await getCurrentAdminUser();

    // Log the payment rejection
    await createAuditLog({
      reservationId,
      userId: adminUserId,
      action: 'PAYMENT_STATUS_CHANGED',
      oldValue: { payment_status: oldPaymentStatus, status: oldStatus },
      newValue: {
        payment_status: 'rejected',
        status: 'rejected',
      },
      reason,
    });

    return { success: true };
  } catch (error) {
    const handledError = handleDatabaseError(error);
    console.error('[Reservation] Payment reject error:', handledError.logMessage);
    return {
      success: false,
      error: handledError.userMessage,
    };
  }
}

/**
 * Create a direct reservation (admin operation)
 */
export async function createDirectReservation(
  data: {
    courtId: number;
    date: string;
    startHour: number;
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    price: number;
    paymentMethod: 'cash' | 'direct';
    notes?: string;
  }
): Promise<{ success: boolean; reservationId?: string; error?: string }> {
  try {
    const { id: adminUserId } = await getCurrentAdminUser();

    const status = data.paymentMethod === 'cash' ? 'confirmed' : 'confirmed';
    const paymentStatus = data.paymentMethod === 'cash' ? 'pending' : 'pending';

    const { data: reservation, error: createError } = await supabase
      .from('reservations')
      .insert({
        court_id: data.courtId,
        date: data.date,
        start_hour: data.startHour,
        status,
        payment_status: paymentStatus,
        price: data.price,
        customer_name: data.customerName,
        customer_phone: data.customerPhone,
        customer_email: data.customerEmail || null,
        voucher_url: null,
        block_reason: null,
        user_id: null,
        created_by: adminUserId,
      })
      .select()
      .single();

    if (createError) {
      const handledError = handleReservationError(createError);
      console.error('[Reservation] Direct reservation error:', handledError.logMessage);
      return { success: false, error: handledError.userMessage };
    }

    // Log the direct reservation creation
    await createAuditLog({
      reservationId: reservation.id,
      userId: adminUserId,
      action: 'CREATED',
      newValue: {
        court_id: data.courtId,
        date: data.date,
        start_hour: data.startHour,
        customer_name: data.customerName,
        customer_phone: data.customerPhone,
        price: data.price,
        payment_method: data.paymentMethod,
        payment_status: paymentStatus,
        admin_created: true,
      },
      reason: data.notes ?? null,
    });

    return { success: true, reservationId: reservation.id };
  } catch (error) {
    const handledError = handleDatabaseError(error);
    console.error('[Reservation] Direct reservation error:', handledError.logMessage);
    return {
      success: false,
      error: handledError.userMessage,
    };
  }
}

/**
 * Block a slot (admin operation)
 */
export async function blockSlot(
  data: {
    courtId: number | 'all';
    date: string;
    startHour: number;
    endHour: number;
    reason: string;
    notes?: string;
  }
): Promise<{ success: boolean; error?: string }> {
  try {
    const { id: adminUserId } = await getCurrentAdminUser();

    // For blocking, we need to insert a special reservation with block_reason
    const courtIds = data.courtId === 'all'
      ? [1, 2] // In production, fetch from courts table
      : [data.courtId as number];

    const insertedIds: string[] = [];

    for (const courtId of courtIds) {
      const { data: reservation, error: createError } = await supabase
        .from('reservations')
        .insert({
          court_id: courtId,
          date: data.date,
          start_hour: data.startHour,
          status: 'confirmed',
          payment_status: 'pending',
          price: 0,
          customer_name: 'BLOQUEADO',
          customer_phone: '',
          customer_email: null,
          voucher_url: null,
          block_reason: data.reason,
          user_id: null,
          created_by: adminUserId,
        })
        .select()
        .single();

      if (createError) {
        const handledError = handleDatabaseError(createError);
        console.error('[Reservation] Block slot error:', handledError.logMessage);
        return { success: false, error: handledError.userMessage };
      }

      insertedIds.push(reservation.id);

      // Log the slot blocking
      await createAuditLog({
        reservationId: reservation.id,
        userId: adminUserId,
        action: 'BLOCKED',
        newValue: {
          court_id: courtId,
          date: data.date,
          start_hour: data.startHour,
          end_hour: data.endHour,
          reason: data.reason,
          admin_created: true,
        },
        reason: data.reason,
      });
    }

    return { success: true };
  } catch (error) {
    const handledError = handleDatabaseError(error);
    console.error('[Reservation] Block slot error:', handledError.logMessage);
    return {
      success: false,
      error: handledError.userMessage,
    };
  }
}

/**
 * Unblock a slot (admin operation)
 */
export async function unblockSlot(reservationId: string): Promise<{ success: boolean; error?: string }> {
  try {
    const { id: adminUserId } = await getCurrentAdminUser();

    // Get current reservation for audit log
    const { data: existingReservation } = await getReservationById(reservationId);

    const { error } = await supabase
      .from('reservations')
      .delete()
      .eq('id', reservationId);

    if (error) {
      const handledError = handleDatabaseError(error);
      console.error('[Reservation] Unblock slot error:', handledError.logMessage);
      return { success: false, error: handledError.userMessage };
    }

    // Log the slot unblocking
    if (existingReservation) {
      await createAuditLog({
        reservationId,
        userId: adminUserId,
        action: 'UNBLOCKED',
        oldValue: {
          court_id: existingReservation.court_id,
          date: existingReservation.date,
          start_hour: existingReservation.start_hour,
          block_reason: existingReservation.block_reason,
        },
        newValue: null,
        reason: 'Bloqueo removido por administrador',
      });
    }

    return { success: true };
  } catch (error) {
    const handledError = handleDatabaseError(error);
    console.error('[Reservation] Unblock slot error:', handledError.logMessage);
    return {
      success: false,
      error: handledError.userMessage,
    };
  }
}