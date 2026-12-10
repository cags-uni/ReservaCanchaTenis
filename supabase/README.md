# Tennis Court Reservation PWA - Database Setup

## Overview

This directory contains all Supabase database migrations and configurations for the Tennis Court Reservation PWA.

## Files

| File | Description | Task |
|------|-------------|------|
| `migrations/20240101000000_initial_schema.sql` | Core schema: tables, enums, indexes, RLS policies | 2.1, 2.2, 2.3 |
| `migrations/20240101000001_demo_data.sql` | Initial demo data: courts, fare ranges, settings | 2.4 |
| `migrations/20240101000002_storage_buckets.sql` | Storage bucket configuration for vouchers | 2.1 |
| `migrations/20240101000007_comprobantes_and_avatars.sql` | Payment comprobantes (several per client, each linked to one or more reservations), private `comprobantes` bucket, public `avatars` bucket, `profiles.avatar_url` | - |
| `migrations/20240101000008_profile_phone_on_signup.sql` | `handle_new_user` copies the phone given at registration into `profiles.phone` | - |
| `migrations/20240101000009_client_notified_flags.sql` | `reservations.confirmation_notified_at` and `payment_notified_at`: the WhatsApp messages the administrator still has to send | - |
| `migrations/20240101000010_admin_user_management.sql` | `admin_list_users` and `admin_set_user_role`: list users and turn them into administrators (or back) from the panel | - |
| `migrations/20240101000011_public_assets_bucket.sql` | Public `public` storage bucket (administrators upload): the Yape QR code of the Contacto tab | - |
| `migrations/20240101000012_payment_info_for_clients.sql` | Signed-in users can read the payment keys of `settings` (Yape, Plin, QR, bank), so a client sees where to pay | - |
| `verify_schema.sql` | Verification script to check schema integrity | - |

## Setup Instructions

### 1. Create Supabase Project

1. Go to [supabase.com](https://supabase.com) and create a new project
2. Note your project URL and anon key for environment variables

### 2. Run Migrations

Execute the SQL files in order:

```bash
# Using Supabase CLI (recommended)
supabase db push

# Or run via Supabase SQL Editor in the dashboard
# 1. Open migrations/20240101000000_initial_schema.sql
# 2. Copy and execute all SQL
# 3. Open migrations/20240101000001_demo_data.sql
# 4. Copy and execute all SQL
# 5. Open migrations/20240101000002_storage_buckets.sql
# 6. Copy and execute all SQL
```

### 3. Create Storage Bucket

1. Go to **Storage** in Supabase dashboard
2. Create a new bucket named `vouchers`
3. Set it as **Private** (not public)
4. Add storage policies manually or use the migrations

### 4. Verify Setup

Run `verify_schema.sql` in the SQL Editor to confirm:

- All enums exist
- All tables exist with correct structure
- All indexes are created
- All RLS policies are in place
- Demo data is inserted

## Schema Overview

### Tables

| Table | Purpose | Key Fields |
|-------|---------|------------|
| `courts` | Tennis court definitions | name, is_active |
| `profiles` | User profiles linked to auth.users | full_name, role |
| `fare_ranges` | Hourly pricing by time slot | start_hour, end_hour, price |
| `settings` | System configuration | key, value |
| `reservations` | Court reservations | court_id, date, start_hour, status |
| `reservation_audit_log` | Audit trail | reservation_id, action, old_value, new_value |

### Enums

- `reservation_status`: pending_confirmation, confirmed, rejected, paid
- `payment_status`: pending, voucher_received, paid, rejected, refunded
- `user_role`: client, administrator

### RLS Policies

| Table | Policy | Access |
|-------|--------|--------|
| reservations | Clients can view own reservations | SELECT (own only) |
| reservations | Clients can create reservations | INSERT |
| reservations | Admins can view all reservations | SELECT |
| reservations | Admins can update all reservations | UPDATE |
| settings | Admins only | All operations |
| profiles | User can view/edit own; admins view all | Mixed |
| reservation_audit_log | Owner or admin can view | SELECT |

### Helper Functions

| Function | Purpose |
|----------|---------|
| `get_fare_price_for_hour(hour)` | Returns price for given hour based on active fare ranges |
| `is_slot_available(court_id, date, hour)` | Checks if a slot is available for booking |
| `create_audit_log(...)` | Creates audit log entry |
| `generate_voucher_path(...)` | Generates storage path for voucher upload |
| `update_reservation_voucher(...)` | Updates reservation with voucher URL |

## Environment Variables

Add these to your `.env` file:

```env
SUPABASE_URL=your-project-url
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key  # For admin operations only
```

## Demo Data

After running migrations, the database will contain:

- **Courts**: Cancha 1, Cancha 2 (both active)
- **Fare Ranges**:
  - Morning (7am-12pm): S/ 50
  - Afternoon (12pm-5pm): S/ 60
  - Evening (5pm-10pm): S/ 80
- **Settings**:
  - Club name: Club de Tenis Leoncio Prado
  - Yape: 999888777
  - Plin: 999888777
  - WhatsApp: 51999888777

## Troubleshooting

### RLS Policy Errors

If you get permission errors:
1. Ensure the user has a profile record (created automatically on signup)
2. Check that the profile role is correct
3. Verify the user is authenticated

### Storage Upload Issues

1. Ensure the `vouchers` bucket exists and is private
2. Check storage policies allow admin access
3. Verify the service role key is not exposed to clients

### Missing Triggers

If the auto-profile creation doesn't work:
1. Check the trigger exists: `SELECT * FROM information_schema.triggers WHERE trigger_name = 'on_auth_user_created';`
2. Re-run the migration if needed
3. Verify the function was created: `SELECT * FROM pg_proc WHERE proname = 'handle_new_user';`