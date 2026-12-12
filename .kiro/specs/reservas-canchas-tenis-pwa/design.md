# Design Document

## Overview

This document describes the technical design of the reservation PWA of Club de Tenis Leoncio Prado. Clients book one or several one-hour blocks of the two courts in a single request, the administrator confirms the request, and the client then pays by uploading one or more comprobantes (payment receipts). The administrator panel covers a consolidated calendar, the "Reservas por Confirmar" list, payments, audit log and settings. WhatsApp messages are prepared in the app and opened with WhatsApp links; nothing is sent automatically.

It reflects the system as built. Requirement numbers refer to `requirements.md`.

## Architecture

### Stack
- **Frontend**: Vite + React 18 + TypeScript 5, Tailwind CSS 3.4
- **PWA**: Serwist (service worker, manifest, icons generated from the club logo)
- **Backend**: Supabase (PostgreSQL 15, Auth, Storage). No server code of our own: business rules live in the frontend, integrity in constraints, RLS policies and `SECURITY DEFINER` SQL functions.
- **Hosting**: Vercel, deployed from GitHub `main`
- **Time zone / language**: America/Lima, Spanish UI

### System architecture

```mermaid
graph TD
    Client[PWA Client on Vercel] -->|HTTPS| Supabase[Supabase]
    Supabase --> DB[(PostgreSQL + RLS)]
    Supabase --> Auth[Auth]
    Supabase --> Storage[Storage: comprobantes, avatars]
    Client -->|WhatsApp links, opened by the admin| WhatsApp[WhatsApp app]
    Auth -->|recovery email with link| Mail[User mailbox]
    Mail -->|/restablecer-contrasena| Client
    subgraph PWA
        Client --> SW[Serwist service worker]
    end
```

## Main flows

### Reservation and payment (Req. 5-8, 10, 15)

```mermaid
flowchart TD
    A[Client picks blocks in the calendar] --> B[Summary: name and WhatsApp, default from profile]
    B --> C[One reservation per block: pending_confirmation]
    C --> D[Admin: Reservas por Confirmar]
    D -->|reject with reason| R[rejected: block is free again]
    D -->|confirm| E[confirmed, payment pending]
    E --> F[Admin sends WhatsApp: your reservation is confirmed]
    E --> G[Client uploads comprobante in Mis reservas: voucher_received]
    G --> H[Admin: Pagos]
    H -->|reject comprobante with reason| E
    H -->|confirm payment| I[payment paid]
    I --> J[Admin sends WhatsApp: thanks for your payment]
```

A reservation is `confirmed` with `payment_status = paid` when the payment is accepted; the `paid` value of `reservation_status` exists but the confirmation flow does not use it. A longer version of this diagram is in `docs/flujo-reserva.md`.

### Forgot password (Req. 27)

```mermaid
sequenceDiagram
    participant U as User
    participant F as /recuperar-contrasena
    participant S as Supabase Auth
    participant R as /restablecer-contrasena
    U->>F: email
    F->>S: resetPasswordForEmail(email, redirectTo)
    F-->>U: "If the email has an account, we sent a link"
    S-->>U: email with one-use link
    U->>R: opens the link
    R->>S: session from the link (event PASSWORD_RECOVERY)
    Note over R: isPasswordRecovery = true
    U->>R: new password twice
    R->>S: updateUser({ password })
    R-->>U: success, session kept, go to / or /admin
```

`AuthContext` sets `isPasswordRecovery` from the `PASSWORD_RECOVERY` event, or from `type=recovery` read from the URL when the module loads (the Supabase client strips the tokens right after). The reset page only shows the form when `isPasswordRecovery` and a session exist; otherwise it waits 8 seconds for the link session and then shows "Enlace no válido". A normal signed-in session therefore cannot use that page to skip the "current password" check of "Cambiar contraseña".

## Components and Interfaces

### Frontend structure

```
src/
├── components/
│   ├── common/        Button, Card, Modal, Alert, Spinner, Skeleton, Toast*,
│   │                  ErrorBoundary, ProtectedRoute, PhoneField, WhatsAppButton, ClubLogo,
│   │                  Avatar, AvatarModal, ChangePasswordModal, EditProfileModal,
│   │                  ComprobanteGallery, ...
│   ├── layout/        TopBar (logo, club name, user menu: photo, change password, sign out)
│   ├── calendar/      MonthCalendar
│   ├── reservation/   UploadComprobanteModal
│   ├── admin/         AdminDashboard, AdminCalendar, PendingRequests (Reservas por Confirmar),
│   │                  PaymentManagement, UserManagement, ClientMessageModal,
│   │                  DirectReservationModal, BlockSlotModal, AuditLogViewer
│   └── settings/      SettingsPanel, FareRangesManager, ContactConfig
├── context/           AuthContext, SettingsContext, OfflineContext, ToastContext
├── hooks/             useBookingSelection, useOccupiedSlots, useBlockedSlots, usePendingCount,
│                      useMediaQuery, usePaymentInfo, useUserReservations, useAdminReservations,
│                      useFareRanges, ...
├── lib/               supabase, dateUtils, phone, whatsappUtils, currencyUtils, club, payments, ...
├── api/               reservation, comprobantes, avatar, auditLog, settings
├── utils/             databaseErrors, errorLogging, validation
├── pages/             CalendarPage (home), ReservationPage (summary), MyReservationsPage,
│                      LoginPage, RegisterPage, ForgotPasswordPage, ResetPasswordPage,
│                      AdminPage, SettingsPage
├── routes.tsx         route table (lazy pages, ProtectedRoute)
└── sw.ts              service worker (Serwist)
```

### Routes

| Path | Page | Access |
|------|------|--------|
| `/` | CalendarPage | public |
| `/reservation` | ReservationPage (summary) | signed in |
| `/my-reservations` | MyReservationsPage | signed in |
| `/login`, `/register`, `/recuperar-contrasena` | auth pages | only when signed out |
| `/restablecer-contrasena` | ResetPasswordPage | link session (recovery mode) |
| `/admin`, `/admin/pending`, `/admin/calendar`, `/admin/payments`, `/admin/users`, `/admin/audit`, `/admin/settings` | AdminPage and children | administrator |

### Backend interfaces

Tables are read and written through the Supabase REST API under RLS. The operations that must not be done with plain table access are SQL functions:

| Function | Purpose | Called by |
|----------|---------|-----------|
| `is_admin()` | role check used by RLS policies (avoids recursion on `profiles`) | policies |
| `get_occupied_slots(p_from, p_to)` | occupied blocks without personal data | public calendar |
| `is_slot_available(court, date, hour)` | availability check that sees every reservation | booking |
| `admin_list_users(search, role, limit, offset)` | users with e-mail (from `auth.users`) and last sign-in, filtered and paged; answers administrators only | Usuarios |
| `admin_set_user_role(user_id, role)` | makes a user administrator or client; refuses self-demotion and removing the last administrator; writes `ROLE_CHANGED` to the audit log | Usuarios |
| `register_payment_voucher(path, reservation_ids, note)` | registers a comprobante for own, confirmed, unpaid reservations and sets `voucher_received` | Mis reservas |

Administrator operations in `src/api/reservation.ts` go through the table under RLS and write the audit log: `confirmReservation` and `rejectReservation` (only while pending), `cancelReservationAsAdmin` (pending, confirmed or paid, never a block; saves the reason and logs `CANCELLED`), `confirmPayment`, `rejectComprobante`, `rejectPayment`, and `markClientNotified(ids, 'confirmation' | 'payment')`, which stores the date the client was told.

Storage buckets: `comprobantes` (private, images, 5 MB, one folder per user; read by owner and admin), `avatars` (public read, 2 MB, write by owner) and `public` (public read, 2 MB, write by administrators only; holds the Yape QR code, migration 11).

## Data Models

### Database schema (cumulative result of migrations 0000-0013)

```sql
CREATE TYPE reservation_status AS ENUM ('pending_confirmation', 'confirmed', 'rejected', 'paid');
CREATE TYPE payment_status AS ENUM ('pending', 'voucher_received', 'paid', 'rejected', 'refunded'); -- 'refunded' is not used by the app
CREATE TYPE user_role AS ENUM ('client', 'administrator');

CREATE TABLE courts (id SERIAL PRIMARY KEY, name VARCHAR(50) UNIQUE NOT NULL,
                     is_active BOOLEAN DEFAULT true, created_at TIMESTAMPTZ DEFAULT NOW());

CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name VARCHAR(100) NOT NULL,
  role user_role DEFAULT 'client',
  phone VARCHAR(20),                    -- filled at sign-up by handle_new_user (migration 08)
  avatar_url TEXT,                      -- migration 07
  created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE fare_ranges (id SERIAL PRIMARY KEY, start_hour INT NOT NULL, end_hour INT NOT NULL,
                          price DECIMAL(10,2) NOT NULL, is_active BOOLEAN DEFAULT true,
                          created_at TIMESTAMPTZ DEFAULT NOW());

CREATE TABLE settings (id SERIAL PRIMARY KEY, key VARCHAR(50) UNIQUE NOT NULL, value TEXT,
                       created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW());

CREATE TABLE reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  court_id INT NOT NULL REFERENCES courts(id),
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  date DATE NOT NULL,
  start_hour INT NOT NULL CHECK (start_hour BETWEEN 7 AND 21),
  status reservation_status DEFAULT 'pending_confirmation',
  payment_status payment_status DEFAULT 'pending',
  price DECIMAL(10,2) NOT NULL,
  customer_name VARCHAR(100),
  customer_phone VARCHAR(20),           -- international format, e.g. +51987654321
  voucher_url TEXT,                     -- legacy; comprobantes now live in payment_vouchers
  block_reason TEXT,                    -- block reason, or the reason of a rejected payment
  rejection_reason TEXT,
  confirmation_notified_at TIMESTAMPTZ, -- admin told the client the reservation was confirmed (migration 09)
  payment_notified_at TIMESTAMPTZ,      -- admin thanked the client for the payment (migration 09)
  created_by UUID REFERENCES profiles(id),
  updated_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Only one active reservation per block (migration 04)
CREATE UNIQUE INDEX unique_active_reservation
  ON reservations (court_id, date, start_hour) WHERE status <> 'rejected';

-- Comprobantes: one file can cover several reservations (migration 07)
CREATE TABLE payment_vouchers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL UNIQUE,       -- path inside the "comprobantes" bucket
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE payment_voucher_reservations (
  voucher_id UUID NOT NULL REFERENCES payment_vouchers(id) ON DELETE CASCADE,
  reservation_id UUID NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
  PRIMARY KEY (voucher_id, reservation_id)
);

CREATE TABLE reservation_audit_log (
  id SERIAL PRIMARY KEY,
  reservation_id UUID REFERENCES reservations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id),
  action VARCHAR(50) NOT NULL,          -- CREATED, STATUS_CHANGED, PAYMENT_STATUS_CHANGED, BLOCKED, ...
  old_value JSONB, new_value JSONB, reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

Row Level Security is enabled on every table. Clients read their own reservations and comprobantes; administrators read and write everything; the public reads only the club contact settings, and signed-in users also read the payment keys (Yape, Plin, QR, bank; migration 12) and the anonymous `get_occupied_slots` result. The client UPDATE policy on `reservations` was removed (migration 07): clients change their reservations only through the functions above.

There is no `customer_email` column: the app never asks for an email in a reservation.

### TypeScript interfaces (excerpt)

```typescript
export enum ReservationStatus { PENDING_CONFIRMATION = 'pending_confirmation', CONFIRMED = 'confirmed', REJECTED = 'rejected', PAID = 'paid' }
export enum PaymentStatus { PENDING = 'pending', VOUCHER_RECEIVED = 'voucher_received', PAID = 'paid', REJECTED = 'rejected' }

export interface UserProfile { id: string; full_name: string; role: UserRole; phone?: string | null; avatar_url?: string | null; created_at: string; updated_at: string }

export interface Reservation {
  id: string; court_id: number; user_id: string | null; date: string; start_hour: number;
  status: ReservationStatus; payment_status: PaymentStatus; price: number;
  customer_name: string; customer_phone: string; voucher_url: string | null;
  block_reason: string | null; rejection_reason?: string | null;
  created_by: string | null; created_at: string; updated_at: string;
}
```

### Displayed status of a reservation (Req. 3, 9)

The administrator calendar, its filter and its colors use one derived value, computed by `getDisplayStatus` in `AdminCalendar.tsx`:

| Order | Condition | Displayed status | Color |
|-------|-----------|------------------|-------|
| 1 | `block_reason` set and `status <> rejected` | blocked | red |
| 2 | `status = rejected` | rejected | red |
| 3 | `status = pending_confirmation` | pending | yellow |
| 4 | confirmed or paid and the block already ended (Lima date and hour) | completed | gray |
| 5 | `status = paid` or `payment_status = paid` | paid | green |
| 6 | otherwise (confirmed) | confirmed | green |

The first matching row wins, so each reservation has exactly one displayed status and the filter never lists it twice.

## Screens

### Client
- **Calendar (`/`)**: month navigation with a month popover (`MonthCalendar`), court filter, one-hour blocks shown as ranges, multi-block selection kept in `sessionStorage` (`useBookingSelection`), link to "Mis reservas" when signed in.
- **Summary (`/reservation`)**: list of selected blocks with total. Name and WhatsApp come from the profile (`profiles.phone`, filled at sign-up by migration 08). The phone uses `PhoneField` (country code, Peru default) and is stored as `+<dial><number>`. One reservation per block; blocks taken meanwhile are reported.
- **Mis reservas**: upcoming and past reservations, a "Cómo pagar" block (`PaymentInstructions`, fed by `usePaymentInfo`) while something is left to pay: the total, then Yape with its QR, Plin and the bank data the club filled in, with copy buttons and a WhatsApp link to the club; it asks for the accounts only when there is something to pay, and not at all otherwise; comprobante upload (`UploadComprobanteModal`, one file for one or several reservations), cancel with reason.

### Administrator
- **Reservas por Confirmar (`PendingRequests`)**: pending reservations without block rows, grouped by client (key: `user_id`, or phone and name). Confirm or reject one block or all of a client. One query returns the pending requests and the confirmed ones whose `confirmation_notified_at` is empty. A confirmed request moves from the pending list to a green "confirmed" box inside the same client card. The WhatsApp button appears only when that box has items and builds the message with all of them. Opening WhatsApp changes nothing; "Mensaje Enviado" calls `markClientNotified` for that client's confirmed requests and reloads the list. The box therefore survives reloads and other devices.
- **Pagos (`PaymentManagement`)**: confirmed reservations (not pending, not blocks; rejected payments stay), default range -30/+60 days plus every comprobante waiting for review. Statistics, filters, actions (mark received, confirm, reject comprobante, reject reservation). Below 768 px (`useMediaQuery('(max-width: 767px)')`) it renders one card per payment instead of the table; both layouts share `renderActions`, `renderComprobante` and the "Escribir al cliente" button. A "Pagos confirmados" panel, fed by its own query (paid, not cancelled, `payment_notified_at` empty, not a block; no date range), shows one thank-you WhatsApp button per client until "Mensaje Enviado" is pressed. `ClientMessageModal` writes about a payment: template select (unpaid, rejected, partial, own text), editable text, checklist of the client's reservations, live preview, `WhatsAppButton`. CSV export writes the hour as a range.
- **Calendar (`AdminCalendar`)**: monthly grid, up to three events per day, day detail from 07:00 to 22:00; filters by court and displayed status apply to both; events and rows are sorted with `byHourThenCourt`; hours are shown as ranges (`formatHourRange12`).
- **Cancelling**: in the calendar detail, "Cancelar" appears for pending reservations and for confirmed or paid ones that have not finished (`canCancel`); it asks for a reason, warns when the payment was already confirmed (the app does not refund), and calls `cancelReservationAsAdmin`. The client sees the reason in "Mis reservas". Clients cannot cancel by themselves (migration 0013 drops `cancel_own_reservation`): in "Mis reservas", every reservation that has not started and is not cancelled, paid or not, shows a WhatsApp icon that writes to the club number with `createCancellationRequestMessage` (court, date, hour, amount, status); the administrator decides and cancels it from the calendar.
- **Configuración (`SettingsPanel`)**: five tabs. Canchas (activate, rename, add), Horarios, **Tarifas** (`FareRangesManager`: create, edit and delete fare ranges, no overlaps; one fare per hour range for both courts, as `fare_ranges` has no court column), **Contacto** (`ContactConfig`: club data, payment accounts with the Yape QR, social networks, club WhatsApp and opening hours; saves to `settings`; the club name is shown read-only) and General. The club WhatsApp, social links and opening hours reach the top bar through `SettingsContext`.
- **Usuarios (`UserManagement`)**: opens on the administrators (filter default `administrator`) and loads only them; the filter also offers clients and all, and a search box (300 ms pause) matches name, e-mail or phone. 20 users per page. Table on wide screens, cards under 768 px. Each row has "Hacer administrador" or "Quitar administrador" with a confirmation dialog; the button on the own row is disabled. The list comes from `admin_list_users` through `src/api/users.ts`, which turns the database's error codes (`not_authorized`, `cannot_demote_self`, `last_admin`, ...) into Spanish messages. After a change the list is reloaded, and goes back a page if the current one became empty. `admin_set_user_role` takes an advisory lock, so two role changes cannot run at once and leave no administrator. The audit entry has no reservation (`reservation_id` is null) and keeps the name and e-mail of the affected user in `reason`. RLS reads the role from the database on every query, so a demoted user loses access to data immediately; `AuthContext` only learns the new role on the next load of the profile.
- **Account**: `ChangePasswordModal` (checks the current password with `signInWithPassword`, then `updateUser`), `AvatarModal` and `EditProfileModal`, all in `TopBar` and in the admin header. `EditProfileModal` is mounted only while open, so it starts from the saved data each time. It edits the name (3 to 100 characters), the WhatsApp number (required, same validation and `PhoneField` as the registration) and the e-mail. Name and phone go through `AuthContext.updateProfile`, which updates the user's own row in `profiles` (the existing policy lets a user update their row while keeping their role; `select('id')` detects a row blocked by the policy) and updates the user held in memory. A new e-mail goes through `AuthContext.changeEmail`: it verifies the current password, then `updateUser({ email }, { emailRedirectTo })`; Supabase sends the confirmation link and keeps the old e-mail until it is confirmed. The pending address (`session.user.new_email`) is shown in the dialog, and `AuthContext` refreshes the session on the `USER_UPDATED` event. The profile has no e-mail column: the e-mail lives only in Supabase Auth.

### Counters
The number on the "Reservas por Confirmar" menu item, the dashboard cards and the "Pagos" menu item come from separate hooks that use the same rules as their lists, so the numbers match. Realtime channel names are unique per hook instance.

## WhatsApp messages (Req. 11)

All text lives in `src/lib/whatsappUtils.ts`. Links are `https://web.whatsapp.com/send?phone=<digits>&text=<encoded>` on desktop and `https://api.whatsapp.com/send?...` on phones (not `wa.me`, whose redirect garbles emojis in WhatsApp Web); `toWhatsAppNumber` accepts `+` international numbers, legacy 9-digit Peruvian numbers (prefix 51) and numbers that already include their country code.

| Function | Used in | Text |
|----------|---------|------|
| `createConfirmedReservationsMessage(name, reservations[])` | Reservas por Confirmar | "¡Hola {name}! 🎾 Te escribimos del Club de Tenis Leoncio Prado. Tu reserva está confirmada:" (plural for several) + court/date/hour blocks + "¡Disfruta del tenis!" |
| `createPaymentThanksMessage(name)` | Pagos, panel "Pagos confirmados" | "¡Hola {name}! 🎾 Te escribimos del Club de Tenis Leoncio Prado. ¡Gracias por tu pago!" |
| `createPaymentFollowUpMessage(name, body, reservations[])` + `FOLLOW_UP_TEMPLATES` | Pagos, `ClientMessageModal` | greeting + template or own text + blocks with court, date, hour range and amount |

`formatHourRange12` (in `dateUtils.ts`) produces "2:00 - 3:00 PM" and "11:00 AM - 12:00 PM" and is shared with the admin calendar.

Out of scope: automatic sending through the WhatsApp Business Cloud API. It needs a verified business, approved templates, a per-message cost and a server function (Supabase Edge Function). The manual links cover the need today.

## Error handling

### Categories
Validation, database, authentication, network and business-rule errors.

### Database and network errors
- `utils/databaseErrors.ts` maps Postgres/PostgREST codes to Spanish messages. Codes 42501, PGRST301, PGRST302 and PGRST303 become "your session expired or you lack permission"; messages for unrecognised errors include the code. `extractErrorCode` only accepts SQLSTATE or `PGRST` codes.
- `utils/networkErrors.ts` classifies connection failures ("Failed to fetch", "Load failed" on iOS) so they are not shown as database errors.
- Auth errors are translated in `getAuthErrorMessage` (wrong credentials, short password, password equal to the old one, e-mail rate limit, missing session).
- The production build keeps `console.error` and `console.warn` (`drop_console: false`; `log`, `info`, `debug`, `trace` are removed as pure functions), so a user's browser console explains failures.

### Loading
Skeletons appear on the first load; the administrator dashboard does not replace its content with a skeleton on refresh. The pages that process several items report how many failed and why instead of stopping at the first error.

## Build and deployment (Req. 29)

- `vercel.json`: every route rewrites to `/index.html`; `/sw.js` is served with `no-cache`; `/assets/*` with a one-year immutable cache.
- Environment variables per Vercel environment: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, optional `VITE_CLUB_NAME` and club contact values.
- Vite `manualChunks` splits vendor code; terser minifies.
- SQL migrations (`supabase/migrations/*.sql`) are run by hand in the Supabase SQL editor. Redirect URLs for password recovery are configured in Authentication > URL Configuration.
- **Name of the club.** One source: `VITE_CLUB_NAME`, read by `src/lib/club.ts` (`CLUB_NAME`) for the screens and the WhatsApp messages, and by the build for the page and the installed app. Its default lives in `src/lib/clubDefaults.ts`, a file with no imports so `vite.config.ts` can use it. `vite.club-branding.ts` is a Vite plugin that (1) replaces the tokens `%CLUB_NAME%` and `%CLUB_SHORT_NAME%` in `index.html` (title, description, iOS home-screen title), and (2) writes `manifest.webmanifest` to the build, serving it in development too, from `buildManifest` (`src/lib/manifest.ts`). There are no static manifests in `public/`, so the installed app is named after the club of each environment. `VITE_CLUB_SHORT_NAME` is optional and sets the label under the icon. A test fails if the club's name is written in a source file other than `clubDefaults.ts`. In Configuración the name is read-only and informative; the `club_name` row of `settings` is neither read nor written by the app.
- `scripts/generate-logo-icons.mjs` builds the PWA icons from `scripts/logo-source.png` (shadows, brightness and saturation adjusted); `src/assets/logo.png` is the in-app logo.

## Known limitations and decisions

1. **`block_reason` is overloaded.** Blocks use it for their reason and `rejectPayment` also writes the rejection reason there. Code treats a reservation as a block only when `block_reason` is set and `status <> rejected`. A cleaner model would store the payment rejection reason in `rejection_reason`.
2. **"Mensaje Enviado" is a declaration.** The app cannot know whether the message left WhatsApp; the administrator says so. Migration 09 marks every reservation that existed as already notified, and the reservations the administrator creates directly are marked at creation.
3. **Per-hook counters.** Each counter has its own query and must be kept in line with its list.
4. **No refunds.** The app does not handle refunds. The unused `refunded` value stays in the PostgreSQL enum because PostgreSQL cannot drop a value from an enum without recreating the type.
4b. **Cancelling a paid reservation.** It is allowed, with a warning, but the money is settled outside the app. The paid amount still counts in "Total Recaudado" of Pagos.
5. **Phone in the profile.** The profile is the only source of the user's phone. The trigger `handle_new_user` (migration 08) copies the phone given at registration into `profiles.phone` (international format only); profiles created before it were completed by hand. A user who registered without a phone has an empty field in the reservation form. No screen lets a user change the phone yet.
6. **Reservation page client.** The reservation summary requires a session; the selection survives only for the browser session.
7. **Payment account formats are not validated.** The Contacto tab stores numbers as typed. (Requirement 18.)
8. **Fare ranges cannot be switched off.** The list offers edit and delete; the active flag exists in the table but has no control (requirement 17.5).

## Correctness Properties

### Property 1: One displayed status

For any reservation, `getDisplayStatus` returns exactly one of pending, confirmed, paid, rejected, blocked or completed, following the precedence table; filtering by a status never returns a reservation whose displayed status is another one.

**Validates: Requirements 3, 9**

### Property 2: A rejected payment is not a block

A reservation with `status = rejected` is never displayed as blocked and is never removed from Pagos, even when `block_reason` is set. A reservation with `block_reason` set and `status <> rejected` never appears in Pagos or in Reservas por Confirmar.

**Validates: Requirements 3, 10, 15**

### Property 3: One active reservation per block

For any court, date and hour there is at most one reservation whose status is not `rejected`; a second insert fails and the client is told which block was taken.

**Validates: Requirements 3, 5**

### Property 4: Ordering

For any list of reservations, the admin calendar lists them by start hour ascending and, for equal hours, by court ascending.

**Validates: Requirements 9**

### Property 5: The confirmation message covers every confirmed request

For any set of a client's requests confirmed and not yet marked as sent (one by one or all at once, before or after reloading the page), the message built from the client's confirmed box contains exactly those requests, each once, and none that is still pending, failed or already marked as sent.

**Validates: Requirements 10, 11**

### Property 6: One thank-you per client

However many of a client's payments are confirmed and not yet marked as sent, "Pagos confirmados" shows one entry and one WhatsApp link for that client, until "Mensaje Enviado" is pressed.

**Validates: Requirements 11, 15**

### Property 7: Follow-up message reflects the selection

The preview and the WhatsApp link of `ClientMessageModal` carry the same text, and that text mentions exactly the ticked reservations.

**Validates: Requirements 11**

### Property 8: Hour ranges

For any hour `h` in 7..21, the displayed range starts at `h` and ends at `h + 1`, with the period (AM/PM) changing only when the range crosses noon.

**Validates: Requirements 9, 15, 23**

### Property 9: Recovery needs the link

The new-password form is shown only when recovery mode is active and a session exists; leaving the mode (success or sign-out) hides it again.

**Validates: Requirements 27**

### Property 10: Default phone

The phone loaded for the reservation form is the phone of the profile, or empty when the profile has none; the account metadata is never used.

**Validates: Requirements 5**

### Property 11: The phone is never emptied

For any attempt to edit the profile with an empty phone or one that fails the country rules, nothing is sent to the server and the error appears next to the phone field.

**Validates: Requirements 26**

### Property 12: There is always an administrator

For any sequence of role changes, at least one profile keeps the role administrator, nobody removes their own administrator role, and each change that succeeds adds one `ROLE_CHANGED` entry to the audit log.

**Validates: Requirements 30**

## Testing Strategy

### Tools
Vitest with React Testing Library and jest-dom (`vitest.config.ts`). Included globs: `src/components/**`, `src/utils/__tests__`, `src/api/__tests__`, `src/hooks/__tests__`, `src/context/__tests__`, `src/pages/__tests__` and `src/__tests__/whatsappUtils.test.ts`. Supabase is mocked per test file; browser APIs absent in jsdom (such as `matchMedia`) are stubbed in the tests that need them. There are no end-to-end or visual-regression tests yet.

### What is covered
- **Messages and formatting**: exact text of each WhatsApp message, hour ranges, phone normalisation.
- **Usuarios**: it opens on the administrators and asks only for them, filters and search, pages, confirmation before a change, own row disabled, refusals shown inside the dialog, cards on a phone; the API layer maps every database error code. The two SQL functions are checked by hand against the real project.
- **Admin cancel**: cancel offered for pending, confirmed and paid reservations that have not finished, never for blocks, rejected or finished ones; reason required; payment warning; errors shown.
- **Admin calendar**: every displayed status finds its reservations through the filter, rejected payments are not blocks, finished reservations are gray, ordering by hour then court, hour ranges.
- **Reservas por Confirmar**: grouping, confirming one by one and all at once, the WhatsApp message with every confirmed request (also those that were already confirmed when the page loaded), failed confirmations, "Mensaje Enviado" and that opening WhatsApp does not mark anything.
- **Pagos**: blocks excluded, rejected payments kept, hour range, thank-you panel from the database with "Mensaje Enviado", `ClientMessageModal`, CSV with hour range, card layout under 768 px and table on wide screens.
- **Auth**: forgot-password page (including the 60 second wait), reset page (valid link, invalid link, loading), `AuthContext` (reset request, recovery mode, phone fallback), change password modal.
- **Build**: a test checks that the production build keeps `console.error` and `console.warn`.

### Manual checks before a release
`npx tsc --noEmit`, `npm run build`, `npx vitest run`. The recovery email and the Supabase redirect URLs can only be checked against a real project.

### Key scenarios
1. Client: pick blocks, confirm, see the reservation as pending, upload a comprobante after confirmation.
2. Administrator: confirm several requests of a client one by one, send one WhatsApp; review comprobantes, confirm or reject, write about a missing payment.
3. Account: change password; request and use a recovery link; open the reset page without a link.
4. Errors: network loss while reserving, a block taken by someone else, expired session.
5. Offline: cached shell loads, writes need a connection.