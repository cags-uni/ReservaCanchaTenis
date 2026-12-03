# Design Document

## Overview

This document describes the technical design for a PWA reservation system for a tennis club. The system enables clients to reserve tennis courts and allows administrators to manage reservations, pricing, and payments. Key features include real-time availability checking, WhatsApp notification integration, payment voucher upload, and a complete administrative dashboard.

## Architecture

### Stack Tecnológico
- **Frontend Framework**: Vite + React 18 with TypeScript 5
- **Styling**: Tailwind CSS 3.4 for responsive design
- **PWA Support**: Serwist for Service Worker and manifest management
- **Backend**: Supabase (PostgreSQL 15, Authentication, Storage)
- **Time Zone**: America/Lima
- **Language**: Spanish (UI and content)

### System Architecture

```mermaid
graph TD
    Client[PWA Client] -->|HTTPS| Supabase[Supabase Backend]
    Supabase -->|PostgreSQL| DB[(PostgreSQL Database)]
    Supabase -->|Auth| Auth[Authentication]
    Supabase -->|Storage| Storage[Object Storage]
    Client -->|WhatsApp API| WhatsApp[WhatsApp Notifications]
    
    subgraph PWA Features
        Client -->|Service Worker| SW[Serwist SW]
        SW -->|Offline Support| Cache[Cache API]
    end
```

## Components and Interfaces

### Frontend Component Structure

```
src/
├── components/
│   ├── common/
│   │   ├── Button.tsx          # Reusable button component
│   │   ├── Card.tsx            # Card container component
│   │   ├── Modal.tsx           # Modal dialog component
│   │   ├── Spinner.tsx         # Loading spinner
│   │   └── Alert.tsx           # Alert notification component
│   ├── calendar/
│   │   ├── CalendarView.tsx    # Calendar date picker
│   │   ├── CourtSelector.tsx   # Court selection between both courts
│   │   ├── TimeSlot.tsx        # Individual time slot display
│   │   └── BlockedSlot.tsx     # Blocked time slot with reason
│   ├── reservation/
│   │   ├── ReservationForm.tsx # Reservation creation form
│   │   ├── ReservationSummary.tsx  # Reservation review component
│   │   └── PaymentSection.tsx  # Payment instructions and upload
│   ├── admin/
│   │   ├── AdminDashboard.tsx  # Admin main dashboard
│   │   ├── PendingRequests.tsx # Pending reservation approvals
│   │   ├── AdminCalendar.tsx   # Consolidated calendar view
│   │   ├── PaymentManagement.tsx   # Payment status management
│   │   └── AuditLogViewer.tsx  # Audit log viewer component
│   └── settings/
│       ├── SettingsPanel.tsx   # General settings interface
│       ├── FareRangesManager.tsx   # Fare range configuration
│       └── ContactConfig.tsx   # Contact information setup
├── hooks/
│   ├── useAuth.ts              # Authentication hook
│   ├── useReservations.ts      # Reservation data management
│   ├── useCourts.ts            # Court data management
│   ├── useFareRanges.ts        # Fare range data management
│   └── useSettings.ts          # Settings data management
├── lib/
│   ├── supabase.ts             # Supabase client configuration
│   ├── dateUtils.ts            # Date manipulation utilities
│   ├── currencyUtils.ts        # Currency formatting utilities
│   └── whatsappUtils.ts        # WhatsApp link generation
├── pages/
│   ├── HomePage.tsx            # Landing page
│   ├── CalendarPage.tsx        # Main reservation calendar
│   ├── MyReservationsPage.tsx  # User's reservation history
│   ├── AdminPage.tsx           # Admin dashboard page
│   └── SettingsPage.tsx        # Settings page
├── App.tsx                     # Main app component
├── main.tsx                    # App entry point
└── serwist-config.ts           # Serwist PWA configuration
```

### Backend Interfaces

The system uses Supabase's auto-generated REST API and Row Level Security policies. No custom server-side code is required; all business logic resides in the frontend with database constraints enforcing data integrity.

## Data Models

### Database Schema

```sql
-- Enums
CREATE TYPE reservation_status AS ENUM ('pending_confirmation', 'confirmed', 'rejected', 'paid');
CREATE TYPE payment_status AS ENUM ('pending', 'voucher_received', 'paid', 'rejected', 'refunded');
CREATE TYPE user_role AS ENUM ('client', 'administrator');

-- Courts Table
CREATE TABLE courts (
  id SERIAL PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- User Profiles Table
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name VARCHAR(100) NOT NULL,
  role user_role DEFAULT 'client',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Fare Ranges Table (hourly pricing)
CREATE TABLE fare_ranges (
  id SERIAL PRIMARY KEY,
  start_hour INTEGER NOT NULL,
  end_hour INTEGER NOT NULL,
  price DECIMAL(10, 2) NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Settings Table
CREATE TABLE settings (
  id SERIAL PRIMARY KEY,
  key VARCHAR(50) NOT NULL UNIQUE,
  value TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Reservations Table
CREATE TABLE reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  court_id INTEGER NOT NULL REFERENCES courts(id),
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  date DATE NOT NULL,
  start_hour INTEGER NOT NULL CHECK (start_hour >= 7 AND start_hour <= 21),
  status reservation_status DEFAULT 'pending_confirmation',
  payment_status payment_status DEFAULT 'pending',
  price DECIMAL(10, 2) NOT NULL,
  customer_name VARCHAR(100),
  customer_phone VARCHAR(20),
  voucher_url TEXT,
  block_reason TEXT,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Audit Log Table
CREATE TABLE reservation_audit_log (
  id SERIAL PRIMARY KEY,
  reservation_id UUID REFERENCES reservations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id),
  action VARCHAR(50) NOT NULL,
  old_value JSONB,
  new_value JSONB,
  reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for Performance
CREATE INDEX idx_reservations_date_court ON reservations(date, court_id);
CREATE INDEX idx_reservations_user ON reservations(user_id);
CREATE INDEX idx_fare_ranges_active ON fare_ranges(is_active);
```

### TypeScript Interfaces

```typescript
// Enums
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
  REJECTED = 'rejected',
  REFUNDED = 'refunded'
}

export enum UserRole {
  CLIENT = 'client',
  ADMINISTRATOR = 'administrator'
}

// Data Interfaces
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
  created_at: string;
  updated_at: string;
}

export interface TimeSlot {
  hour: number;
  available: boolean;
  reservation?: Reservation;
}
```

## Error Handling

### Error Categories

1. **Validation Errors**: Invalid form inputs, missing required fields, out-of-range values
2. **Database Errors**: Constraint violations, foreign key errors, unique constraint violations
3. **Authentication Errors**: Invalid session, unauthorized access, expired tokens
4. **Network Errors**: Offline state, timeout, server unavailable
5. **Business Rule Violations**: Double booking, invalid state transitions, pricing errors

### Error Handling Strategy

```typescript
// Error classification
type AppError = 
  | { type: 'validation'; field: string; message: string }
  | { type: 'database'; code: string; message: string }
  | { type: 'auth'; message: string }
  | { type: 'network'; message: string }
  | { type: 'business'; message: string };

// Global error handler
function handleError(error: AppError): void {
  switch (error.type) {
    case 'validation':
      showFieldError(error.field, error.message);
      break;
    case 'database':
      showAlert('error', 'Error de base de datos: ' + error.message);
      break;
    case 'auth':
      redirectToLogin();
      break;
    case 'network':
      showOfflineWarning();
      break;
    case 'business':
      showAlert('error', error.message);
      break;
  }
}
```

### Database Constraint Handling

- **Unique constraint violations**: Display user-friendly message about duplicate entry
- **Foreign key violations**: Cascade delete handled by database, notify user of removed related data
- **Check constraint violations**: Validate inputs before submission to prevent errors
- **Not null violations**: Form validation ensures all required fields are filled

## Testing Strategy

### Testing Approach

This feature primarily involves UI rendering, CRUD operations, and configuration management. Property-based testing is not applicable because:

1. **UI Rendering**: The interface involves visual components and user interactions that are best tested with example-based tests and visual regression testing
2. **CRUD Operations**: Simple database create, read, update, delete operations with no complex transformation logic
3. **Configuration Management**: Setting and retrieving configuration values with validation
4. **External Service Integration**: WhatsApp integration and Supabase API calls

### Recommended Testing Types

1. **Unit Tests**: Component rendering, utility functions, form validation logic
2. **Integration Tests**: API calls to Supabase, authentication flow, full user workflows
3. **E2E Tests**: Critical user paths like reservation creation, admin approval flow
4. **Visual Regression Tests**: UI component snapshots using a library like Chromatic or Storybook

### Testing Tools

- **Unit/Integration**: Vitest with React Testing Library
- **E2E Testing**: Playwright or Cypress
- **Visual Regression**: Storybook with Chromatic or Percy
- **Component Documentation**: Storybook

### Key Test Scenarios

1. **Client Reservation Flow**:
   - Date selection and availability display
   - Time slot selection and validation
   - Form submission with required fields
   - Payment voucher upload and submission
   - Reservation status tracking

2. **Admin Management Flow**:
   - Pending request approval/rejection
   - Calendar view with all reservations
   - Direct reservation creation
   - Blocked slot management
   - Payment status updates

3. **Configuration Flow**:
   - Fare range CRUD operations
   - Contact information updates
   - Court activation/deactivation

4. **Error Handling Scenarios**:
   - Network disconnection during submission
   - Invalid form inputs
   - Payment upload failures
   - Concurrent reservation attempts

5. **Offline Behavior**:
   - Service worker caching
   - Offline data access patterns
   - Sync behavior when reconnecting