// ============================================
// Enums
// ============================================

export enum ReservationStatus {
  PENDING_CONFIRMATION = 'pending_confirmation',
  CONFIRMED = 'confirmed',
  REJECTED = 'rejected',
  PAID = 'paid'
}

export enum PaymentStatus {
  PENDING = 'pending',
  VOUCHER_RECEIVED = 'voucher_received',
  PAID = 'paid',
  REJECTED = 'rejected'
}

export enum UserRole {
  CLIENT = 'client',
  ADMINISTRATOR = 'administrator'
}

// ============================================
// Data Interfaces
// ============================================

export interface Court {
  id: number;
  name: string;
  is_active: boolean;
  created_at: string;
}

export interface FareRange {
  id: number;
  start_hour: number;
  end_hour: number;
  price: number;
  court_id: number | null; // null = applies to all courts
  is_active: boolean;
  created_at: string;
}

export interface Reservation {
  id: string;
  court_id: number;
  user_id: string | null;
  date: string;
  start_hour: number;
  status: ReservationStatus;
  payment_status: PaymentStatus;
  price: number;
  customer_name: string;
  customer_phone: string;
  voucher_url: string | null;
  block_reason: string | null;
  /** Why the reservation was rejected or cancelled by the customer */
  rejection_reason?: string | null;
  /** When the administrator told the client (by WhatsApp) that the reservation was confirmed */
  confirmation_notified_at?: string | null;
  /** When the administrator thanked the client for the payment */
  payment_notified_at?: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface TimeSlot {
  hour: number;
  available: boolean;
  reservation?: Reservation;
  blocked_reason?: string;
}

export interface UserProfile {
  id: string;
  full_name: string;
  role: UserRole;
  phone?: string | null;
  /** Public URL of the profile photo; null/absent shows the initials */
  avatar_url?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLogEntry {
  id: number;
  reservation_id: string | null;
  user_id: string | null;
  action: AuditAction;
  old_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
  reason: string | null;
  ip_address?: string | null;
  created_at: string;
}

export interface Settings {
  id: number;
  key: SettingsKey;
  value: string | null;
  created_at: string;
  updated_at: string;
}

// ============================================
// Audit Log Actions
// ============================================

export type AuditAction =
  | 'CREATED'
  | 'STATUS_CHANGED'
  | 'PAYMENT_STATUS_CHANGED'
  | 'PAYMENT_CONFIRMED'
  | 'PAYMENT_RECEIVED'
  | 'BLOCKED'
  | 'UNBLOCKED'
  | 'CANCELLED'
  | 'REJECTED'
  | 'VOUCHER_UPLOADED'
  | 'ROLE_CHANGED'
  | 'UPDATED';

// ============================================
// Settings Keys
// ============================================

export type SettingsKey =
  | 'yape_number'
  | 'plin_number'
  | 'whatsapp_number'
  | 'club_name'
  | 'opening_hour'
  | 'closing_hour'
  | 'slot_duration'
  | 'buffer_time'
  | 'max_days_advance'
  | 'cancellation_policy'
  | 'default_deposit'
  | 'theme';

// ============================================
// Form Types
// ============================================

export interface BlockSlotFormData {
  court_id: number;
  date: string;
  start_hour: number;
  reason: string;
}

export interface FareRangeFormData {
  start_hour: number;
  end_hour: number;
  price: number;
  court_id: number | null;
  is_active: boolean;
}

export interface ContactConfigFormData {
  yape_number: string;
  plin_number: string;
  whatsapp_number: string;
  club_name: string;
}

// ============================================
// API Response Types
// ============================================

export interface ApiResponse<T> {
  data: T | null;
  error: string | null;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// ============================================
// Filter and Sort Types
// ============================================

export interface ReservationFilters {
  status?: ReservationStatus[];
  payment_status?: PaymentStatus[];
  court_id?: number;
  startDate?: string;
  endDate?: string;
  user_id?: string;
}

export interface SortConfig {
  field: string;
  direction: 'asc' | 'desc';
}

// ============================================
// Auth Types
// ============================================

export interface AuthUser {
  id: string;
  email: string;
  created_at: string;
}

export interface Session {
  user: AuthUser;
  access_token: string;
  refresh_token: string;
  expires_at: number;
}

// ============================================
// Notification Types
// ============================================

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
  duration?: number;
}

// ============================================
// Currency Types
// ============================================

export interface PriceBreakdown {
  hourlyRate: number;
  hours: number;
  total: number;
  fareRange: FareRange | null;
}

// ============================================
// Calendar Types
// ============================================

export interface CalendarDay {
  date: Date;
  isCurrentMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
}

export interface CourtAvailability {
  court: Court;
  slots: TimeSlot[];
  totalAvailable: number;
  totalBlocked: number;
  totalReserved: number;
}

// ============================================
// Payment Types
// ============================================

export interface PaymentInstructions {
  yapeNumber: string;
  plinNumber: string;
  whatsappNumber: string;
  clubName: string;
  amount: number;
  reservationDetails: string;
}

// ============================================
// Audit Log Types for Display
// ============================================

export interface AuditLogDisplay {
  id: number;
  timestamp: string;
  action: string;
  user: string | null;
  reason: string | null;
  changes: {
    field: string;
    oldValue: unknown;
    newValue: unknown;
  }[];
}