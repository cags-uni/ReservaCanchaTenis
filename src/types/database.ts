// Database types for Supabase client
// This file provides type definitions for Supabase tables

import type { ReservationStatus, PaymentStatus, UserRole } from './index';

// Helper type for optional fields
type Optional<T, K extends keyof T> = Pick<Partial<T>, K> & Omit<T, K>;

// ============================================
// Courts Table
// ============================================

export interface CourtsRow {
  id: number;
  name: string;
  is_active: boolean;
  created_at: string;
}

export interface CourtsInsert {
  name: string;
  is_active?: boolean;
}

export interface CourtsUpdate {
  name?: string;
  is_active?: boolean;
}

// ============================================
// Profiles Table
// ============================================

export interface ProfilesRow {
  id: string;
  full_name: string;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface ProfilesInsert {
  id: string;
  full_name: string;
  role?: UserRole;
}

export interface ProfilesUpdate {
  full_name?: string;
  role?: UserRole;
}

// ============================================
// Fare Ranges Table
// ============================================

export interface FareRangesRow {
  id: number;
  start_hour: number;
  end_hour: number;
  price: number;
  is_active: boolean;
  created_at: string;
}

export interface FareRangesInsert {
  start_hour: number;
  end_hour: number;
  price: number;
  is_active?: boolean;
}

export interface FareRangesUpdate {
  start_hour?: number;
  end_hour?: number;
  price?: number;
  is_active?: boolean;
}

// ============================================
// Settings Table
// ============================================

export interface SettingsRow {
  id: number;
  key: string;
  value: string | null;
  created_at: string;
  updated_at: string;
}

export interface SettingsInsert {
  key: string;
  value?: string | null;
}

export interface SettingsUpdate {
  key?: string;
  value?: string | null;
}

// ============================================
// Reservations Table
// ============================================

export interface ReservationsRow {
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
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReservationsInsert {
  court_id: number;
  user_id?: string | null;
  date: string;
  start_hour: number;
  status?: ReservationStatus;
  payment_status?: PaymentStatus;
  price: number;
  customer_name: string;
  customer_phone: string;
  voucher_url?: string | null;
  block_reason?: string | null;
  created_by?: string | null;
}

export interface ReservationsUpdate {
  court_id?: number;
  user_id?: string | null;
  date?: string;
  start_hour?: number;
  status?: ReservationStatus;
  payment_status?: PaymentStatus;
  price?: number;
  customer_name?: string;
  customer_phone?: string;
  voucher_url?: string | null;
  block_reason?: string | null;
  created_by?: string | null;
}

// ============================================
// Reservation Audit Log Table
// ============================================

export interface ReservationAuditLogRow {
  id: number;
  reservation_id: string;
  user_id: string | null;
  action: string;
  old_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
  reason: string | null;
  created_at: string;
}

export interface ReservationAuditLogInsert {
  reservation_id: string;
  user_id?: string | null;
  action: string;
  old_value?: Record<string, unknown> | null;
  new_value?: Record<string, unknown> | null;
  reason?: string | null;
}

export interface ReservationAuditLogUpdate {
  reservation_id?: string;
  user_id?: string | null;
  action?: string;
  old_value?: Record<string, unknown> | null;
  new_value?: Record<string, unknown> | null;
  reason?: string | null;
}

// ============================================
// Database Interface
// ============================================

export interface Database {
  public: {
    Tables: {
      courts: {
        Row: CourtsRow;
        Insert: CourtsInsert;
        Update: CourtsUpdate;
      };
      profiles: {
        Row: ProfilesRow;
        Insert: ProfilesInsert;
        Update: ProfilesUpdate;
      };
      fare_ranges: {
        Row: FareRangesRow;
        Insert: FareRangesInsert;
        Update: FareRangesUpdate;
      };
      settings: {
        Row: SettingsRow;
        Insert: SettingsInsert;
        Update: SettingsUpdate;
      };
      reservations: {
        Row: ReservationsRow;
        Insert: ReservationsInsert;
        Update: ReservationsUpdate;
      };
      reservation_audit_log: {
        Row: ReservationAuditLogRow;
        Insert: ReservationAuditLogInsert;
        Update: ReservationAuditLogUpdate;
      };
    };
    Enums: {
      reservation_status: ReservationStatus;
      payment_status: PaymentStatus;
      user_role: UserRole;
    };
  };
}

export default Database;