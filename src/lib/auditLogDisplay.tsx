import React from 'react';
import { AuditAction } from '@/types';

/**
 * Mapping of audit actions to display labels (Spanish)
 */
export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  CREATED: 'Creado',
  STATUS_CHANGED: 'Estado Cambiado',
  PAYMENT_STATUS_CHANGED: 'Pago Actualizado',
  BLOCKED: 'Bloqueado',
  UNBLOCKED: 'Desbloqueado',
  CANCELLED: 'Cancelado',
  REJECTED: 'Rechazado',
  PAYMENT_CONFIRMED: 'Pago Confirmado',
  PAYMENT_RECEIVED: 'Pago Recibido',
  VOUCHER_UPLOADED: 'Comprobante Subido',
  ROLE_CHANGED: 'Rol Cambiado',
  UPDATED: 'Actualizado',
};

/**
 * Color coding for action types
 * Green: created, payment_confirmed
 * Yellow: status_changed
 * Red: cancelled, rejected
 * Blue: payment_received
 */
export const AUDIT_ACTION_COLORS: Record<AuditAction, string> = {
  CREATED: 'bg-green-100 text-green-800 border-green-200',
  STATUS_CHANGED: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  PAYMENT_STATUS_CHANGED: 'bg-blue-100 text-blue-800 border-blue-200',
  BLOCKED: 'bg-red-100 text-red-800 border-red-200',
  UNBLOCKED: 'bg-gray-100 text-gray-800 border-gray-200',
  CANCELLED: 'bg-red-100 text-red-800 border-red-200',
  REJECTED: 'bg-red-100 text-red-800 border-red-200',
  PAYMENT_CONFIRMED: 'bg-green-100 text-green-800 border-green-200',
  PAYMENT_RECEIVED: 'bg-blue-100 text-blue-800 border-blue-200',
  VOUCHER_UPLOADED: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  ROLE_CHANGED: 'bg-purple-100 text-purple-800 border-purple-200',
  UPDATED: 'bg-orange-100 text-orange-800 border-orange-200',
};

/**
 * Icons for different action types (inline SVG)
 */
export const AUDIT_ACTION_ICONS: Record<AuditAction, React.ReactNode> = {
  CREATED: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
    </svg>
  ),
  STATUS_CHANGED: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
    </svg>
  ),
  PAYMENT_STATUS_CHANGED: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
    </svg>
  ),
  BLOCKED: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
    </svg>
  ),
  UNBLOCKED: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  CANCELLED: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
  ),
  REJECTED: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
  ),
  PAYMENT_CONFIRMED: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  PAYMENT_RECEIVED: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  VOUCHER_UPLOADED: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  ),
  ROLE_CHANGED: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
    </svg>
  ),
  UPDATED: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
    </svg>
  ),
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
 * Get action badge JSX with icon and color
 */
export function getActionBadge(action: AuditAction): React.ReactElement {
  const colorClass = AUDIT_ACTION_COLORS[action] || 'bg-gray-100 text-gray-800';
  const label = AUDIT_ACTION_LABELS[action] || action;
  const icon = AUDIT_ACTION_ICONS[action];

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${colorClass}`}>
      {icon}
      {label}
    </span>
  );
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