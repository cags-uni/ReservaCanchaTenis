# Implementation Plan: Tennis Court Reservation PWA

## Overview

This implementation plan provides a comprehensive checklist for building the Tennis Court Reservation PWA. The tasks are organized into logical phases that build upon each other, starting with project setup and progressing through database configuration, authentication, UI components, and finally admin features and PWA configuration.

## Tasks

- [x] 1. Project Setup and Configuration
  - [x] 1.1 Initialize Vite + React + TypeScript project
    - Create new Vite project with React TypeScript template
    - Install dependencies: react, react-dom, react-router-dom
    - _Requirements: 22_
  
  - [x] 1.2 Configure Tailwind CSS
    - Install Tailwind CSS and configure content paths
    - Create tailwind.config.js with custom colors for tennis court theme
    - Add base styles in index.css for responsive design
    - _Requirements: 22_

  - [x] 1.3 Configure Serwist for PWA
    - Install @serwist/vite and @serwist/precaching
    - Create serwist-config.ts with offline caching strategy
    - Configure manifest.json with app name, icons, colors
    - _Requirements: 21_

  - [x] 1.4 Set up project structure
    - Create directories: components/, hooks/, lib/, pages/, types/
    - Configure TypeScript compiler options in tsconfig.json
    - Set up path aliases for cleaner imports
    - _Requirements: 22_

- [x] 2. Database Setup
  - [x] 2.1 Execute database schema SQL
    - Create enums: reservation_status, payment_status, user_role
    - Create courts table with name and is_active
    - Create profiles table linked to auth.users
    - Create fare_ranges table with hourly pricing
    - Create settings table for configuration
    - Create reservations table with all required fields
    - Create reservation_audit_log table for tracking changes
    - _Requirements: 2, 16, 19_

  - [x] 2.2 Create database indexes for performance
    - Index on reservations(date, court_id)
    - Index on reservations(user_id)
    - Index on fare_ranges(is_active)
    - _Requirements: 2_

  - [x] 2.3 Implement Row Level Security policies
    - Policy: Clients can only read their own reservations
    - Policy: Clients can create reservations with user_id set
    - Policy: Admins can read all reservations
    - Policy: Admins can update all reservations
    - Policy: Protect vouchers - only admins can view/download
    - _Requirements: 20_

  - [x] 2.4 Insert initial demo data
    - Insert admin user profile
    - Insert two courts (Cancha 1, Cancha 2)
    - Insert fare ranges (morning, afternoon, evening pricing)
    - Insert settings (Yape, Plin, WhatsApp numbers, club name)
    - _Requirements: 2, 17, 18_

- [x] 3. Supabase Client and Core Libraries
  - [x] 3.1 Implement lib/supabase.ts
    - Configure Supabase client with environment variables
    - Export typed client for use across the app
    - Handle session persistence and refresh
    - _Requirements: 19_

  - [x] 3.2 Implement lib/dateUtils.ts
    - Format date to DD/MM/AAAA
    - Format hour to 12-hour format with AM/PM
    - Convert between local time and UTC
    - Validate date is not in the past
    - Calculate time slots based on opening/closing hours
    - _Requirements: 23_

  - [x] 3.3 Implement lib/currencyUtils.ts
    - Format price to Peruvian soles (S/ XXXX.XX)
    - Parse currency input for form fields
    - Validate price is positive
    - _Requirements: 17_

  - [x] 3.4 Implement lib/whatsappUtils.ts
    - Generate WhatsApp link with pre-filled message
    - Format phone numbers for wa.me API
    - Create reservation confirmation message template
    - _Requirements: 6, 11_

  - [x] 3.5 Create TypeScript type definitions
    - Define enums: ReservationStatus, PaymentStatus, UserRole
    - Define interfaces: Court, FareRange, Reservation, TimeSlot
    - Define audit log types
    - Export all types from types/index.ts
    - _Requirements: All_

- [x] 4. Authentication System
  - [x] 4.1 Implement AuthProvider context
    - Create AuthContext with Supabase auth state
    - Provide user, session, and loading state
    - Implement signUp, signIn, signOut methods
    - Handle auth state changes globally
    - _Requirements: 19_

  - [x] 4.2 Create useAuth hook
    - Export typed hook for accessing auth context
    - Provide helper methods for role checking
    - Implement protected route logic
    - _Requirements: 19_

  - [x] 4.3 Create ProtectedRoute component
    - Redirect unauthenticated users to login
    - Redirect non-admins from admin routes
    - Show loading state while checking auth
    - _Requirements: 19_

  - [x] 4.4 Create login and registration pages
    - LoginPage with email/password form
    - RegisterPage with full name and contact info
    - Handle auth errors with user-friendly messages
    - _Requirements: 19_

- [x] 5. Common UI Components
  - [x] 5.1 Create Button component
    - Support variants: primary, secondary, danger, ghost
    - Support sizes: sm, md, lg
    - Handle loading state with spinner
    - Disable when processing
    - _Requirements: 24_

  - [x] 5.2 Create Card component
    - Container with padding and shadow
    - Support clickable variant
    - Responsive width constraints
    - _Requirements: 22_

  - [x] 5.3 Create Modal component
    - Overlay with centered content
    - Close on backdrop click
    - Support title, body, and footer sections
    - Handle escape key to close
    - _Requirements: 24_

  - [x] 5.4 Create Spinner component
    - Loading indicator with size options
    - Use accessible aria-label
    - Show in center or inline
    - _Requirements: 24_

  - [x] 5.5 Create Alert component
    - Support types: info, success, warning, error
    - Show icon based on type
    - Dismissible option
    - _Requirements: 24_

  - [x] 5.6 Create EmptyState component
    - Icon, title, description, and action button
    - Use when no data to display
    - Help guide user to next action
    - _Requirements: 24_

- [x] 6. Calendar Components
  - [x] 6.1 Create CalendarView component
    - Display current month with navigation
    - Allow month forward/backward navigation
    - Highlight selected date
    - Show today indicator
    - _Requirements: 4_

  - [x] 6.2 Create CourtSelector component
    - Tab or button selector for Cancha 1 / Cancha 2
    - Visual indicator of selected court
    - Show availability summary for each court
    - _Requirements: 2, 4_

  - [x] 6.3 Create TimeSlot component
    - Display hour block (07:00-08:00 format)
    - Show status with color coding (green=available, yellow=reserved, red=blocked)
    - Handle click for available slots
    - Show price for the slot
    - _Requirements: 3, 4_

  - [x] 6.4 Create BlockedSlot component
    - Display blocked slot with reason
    - Red color scheme
    - Non-clickable (for clients)
    - Show blocker info for admins
    - _Requirements: 3, 13_

- [x] 7. Client Reservation Flow
  - [x] 7.1 Create ReservationForm component
    - Fields: customer_name, customer_phone
    - Validate phone number format (9 digits for Peru)
    - Validate required fields
    - Show validation errors
    - _Requirements: 5_

  - [x] 7.2 Create ReservationSummary component
    - Display selected court, date, and time
    - Show calculated price based on fare range
    - Display reservation status
    - Show payment instructions
    - _Requirements: 5, 6_

  - [x] 7.3 Create PaymentSection component
    - Display Yape and Plin numbers from settings
    - Display WhatsApp number for inquiries
    - Format amounts clearly with currency
    - _Requirements: 6_

  - [x] 7.4 Create VoucherUpload component
    - File input for images (JPG, PNG, WEBP)
    - Validate file type and size (max 5MB)
    - Show preview of uploaded image
    - Progress indicator for upload
    - _Requirements: 7_

  - [x] 7.5 Integrate reservation creation API
    - Create reservation in pending_confirmation status
    - Upload voucher to Supabase Storage if provided
    - Handle success and error states
    - Show success message with next steps
    - _Requirements: 5, 7_

- [x] 8. Client Pages
  - [x] 8.1 Create HomePage
    - Welcome message with club name
    - Quick access to calendar
    - Show user's upcoming reservations count
    - Navigation to My Reservations
    - _Requirements: 4_

  - [x] 8.2 Create CalendarPage
    - Combine CalendarView, CourtSelector, and TimeSlotGrid
    - Load reservations for selected date
    - Handle court selection changes
    - Navigate to reservation form on slot click
    - _Requirements: 4, 5_

  - [x] 8.3 Create MyReservationsPage
    - Fetch user's reservations from Supabase
    - Separate future reservations from past
    - Show status badges for each reservation
    - Show payment status and voucher option
    - Empty state with call to action
    - _Requirements: 8_

- [x] 9. Admin Components
  - [x] 9.1 Create AdminDashboard component
    - Show pending requests count badge
    - Quick stats: today's reservations, pending payments
    - Navigation to different admin sections
    - Recent activity summary
    - _Requirements: 10, 15_

  - [x] 9.2 Create PendingRequests component
    - List reservations with pending_confirmation status
    - Show customer info, date, time, court, price
    - Approve/Reject action buttons
    - Require confirmation for rejection with reason
    - _Requirements: 10_

  - [x] 9.3 Create AdminCalendar component
    - Consolidated view of both courts
    - Show all reservation statuses with colors
    - Show payment statuses
    - Filter controls (by status, date range)
    - Click to view reservation details
    - _Requirements: 9_

  - [x] 9.4 Create ReservationDetailModal component
    - Show complete reservation information
    - Show audit log history
    - Allow status transitions
    - Show voucher image if received
    - _Requirements: 9, 10, 15, 16_

  - [x] 9.5 Create BlockSlotModal component
    - Form to block a time slot
    - Reason/motivo field (required)
    - Confirm and cancel actions
    - Update audit log on block/unblock
    - _Requirements: 13_

  - [x] 9.6 Create PaymentManagement component
    - List reservations by payment status
    - Actions to change payment status
    - View voucher images
    - Require reason for rejected/refunded
    - _Requirements: 15_

  - [x] 9.7 Create AuditLogViewer component
    - Show history for selected reservation
    - Display action, user, timestamp, old/new values
    - Filter and search audit logs
    - Export option for compliance
    - _Requirements: 16_

- [x] 10. Admin Pages
  - [x] 10.1 Create AdminPage layout
    - Sidebar or tabs for navigation
    - Header with admin user info
    - Protected route with role check
    - Responsive design for mobile admin
    - _Requirements: 9, 10, 13, 14, 15, 16_

  - [x] 10.2 Implement direct reservation creation
    - Form to create reservation for any client
    - Select existing client or create new
    - Select court, date, time, price (editable)
    - Create in confirmed status directly
    - Log creation in audit trail
    - _Requirements: 12_

  - [x] 10.3 Implement reservation cancellation
    - Action in reservation detail modal
    - Require cancellation reason
    - Update status to rejected
    - Free up the blocked slot
    - _Requirements: 14_

- [x] 11. Settings Management
  - [x] 11.1 Create SettingsPanel component
    - Container for all settings sections
    - Admin-only access protection
    - Save changes with validation
    - Show success/error notifications
    - _Requirements: 17, 18_

  - [x] 11.2 Create FareRangesManager component
    - List active fare ranges
    - Form to create new range (start_hour, end_hour, price)
    - Validate no overlapping ranges
    - Activate/deactivate ranges
    - Show fare ranges in readable format
    - _Requirements: 17_

  - [x] 11.3 Create ContactConfig component
    - Fields for Yape number, Plin number, WhatsApp number
    - Validate phone number format (9 digits)
    - Live preview of payment instructions
    - Save and apply changes immediately
    - _Requirements: 18_

  - [x] 11.4 Implement settings persistence
    - Save settings to Supabase settings table
    - Load settings on app initialization
    - Cache settings for offline access
    - _Requirements: 18_

- [x] 12. PWA Configuration and Optimization
  - [x] 12.1 Configure manifest.json
    - Set app name: Club Leoncio Prado Tenis
    - Define theme colors (tennis court green)
    - Configure display mode: standalone
    - Set orientation: portrait
    - Add icon references
    - _Requirements: 21_

  - [x] 12.2 Generate PWA icons
    - Create icon assets at multiple sizes
    - Generate favicon, icon-192, icon-512
    - Add maskable icon support
    - Configure in manifest
    - _Requirements: 21_

  - [x] 12.3 Configure Service Worker
    - Set up Serwist precaching for static assets
    - Configure network-first strategy for API calls
    - Cache Supabase responses when online
    - Handle offline fallback page
    - _Requirements: 21_

  - [x] 12.4 Implement offline detection
    - Show offline indicator in UI
    - Disable reservation creation when offline
    - Show cached data with limited functionality
    - Notify when back online
    - _Requirements: 21_

- [x] 13. Price Calculation Logic
  - [x] 13.1 Implement fare range lookup
    - Function to find applicable fare range for given hour
    - Support multiple active fare ranges
    - Fallback to default price if no range matches
    - _Requirements: 17_

  - [x] 13.2 Create price calculation utilities
    - Calculate total price for reservation
    - Handle different fare ranges by time
    - Validate price is positive
    - Format for display
    - _Requirements: 17_

- [x] 14. Audit Logging System
  - [x] 14.1 Implement audit log creation helper
    - Function to log any action with old/new values
    - Include user_id, timestamp, action type
    - Store JSONB for old_value and new_value
    - Optional reason field for state changes
    - _Requirements: 16_

  - [x] 14.2 Add audit logging to all operations
    - Log reservation creation
    - Log status changes (confirm, reject, cancel)
    - Log payment status changes
    - Log slot blocking/unblocking
    - Log settings changes
    - _Requirements: 16_

  - [x] 14.3 Create audit log display
    - Format audit entries for human readability
    - Show timestamp in local timezone
    - Display old and new values comparison
    - _Requirements: 16_

- [x] 15. Notifications and Indicators
  - [x] 15.1 Create pending requests indicator
    - Badge showing count of pending reservations
    - Update in real-time when requests change
    - Show on admin dashboard navigation
    - _Requirements: 10_

  - [x] 15.2 Implement success/error toasts
    - Global toast notification system
    - Auto-dismiss after timeout
    - Stack multiple notifications
    - Accessible with keyboard navigation
    - _Requirements: 24_

  - [x] 15.3 Create loading states
    - Skeleton loaders for data fetching
    - Button loading spinners
    - Full-page loading for initial load
    - Preserve state during loading
    - _Requirements: 24_

- [x] 16. Error Handling
  - [x] 16.1 Implement global error boundary
    - Catch React rendering errors
    - Show user-friendly error page
    - Log error details for debugging
    - Provide retry option
    - _Requirements: 24_

  - [x] 16.2 Handle validation errors
    - Form field validation
    - Date/time validation
    - Payment status transitions
    - Display errors inline
    - _Requirements: 24_

  - [x] 16.3 Handle database errors
    - Unique constraint violations (duplicate reservation)
    - Foreign key errors
    - Show appropriate error messages
    - Guide user to resolve
    - _Requirements: 24_

  - [x] 16.4 Handle network errors
    - Detect offline state
    - Handle Supabase connection errors
    - Show offline warning
    - Queue operations for later
    - _Requirements: 24_

- [x] 17. Integration and Wiring
  - [x] 17.1 Set up React Router
    - Define routes: /, /calendar, /reservations, /admin
    - Add protected route wrappers
    - Handle 404 for unknown routes
    - _Requirements: 19_

  - [x] 17.2 Wire up App.tsx
    - Configure AuthProvider at root
    - Set up Router with all routes
    - Add global styles and providers
    - Configure Serwist for PWA
    - _Requirements: 19, 21_

  - [x] 17.3 Connect all components to data
    - Connect pages to custom hooks
    - Connect forms to Supabase operations
    - Connect calendar to reservation queries
    - _Requirements: All_

- [x] 18. Final Integration Testing
  - [x] 18.1 Test client reservation flow
    - Select date and court
    - Choose time slot
    - Fill reservation form
    - Submit and verify creation
    - _Requirements: 4, 5_

  - [x] 18.2 Test payment voucher upload
    - Upload valid image file
    - Verify file size validation
    - Verify file type validation
    - Check storage upload
    - _Requirements: 7_

  - [x] 18.3 Test admin approval flow
    - View pending requests
    - Approve reservation
    - Verify status change
    - Check audit log entry
    - _Requirements: 10_

  - [x] 18.4 Test admin calendar
    - View all reservations
    - Filter by status
    - Create direct reservation
    - Block/unblock slots
    - _Requirements: 9, 12, 13_

  - [x] 18.5 Test settings management
    - Update fare ranges
    - Update contact info
    - Verify changes reflect in UI
    - _Requirements: 17, 18_

- [x] 19. Build and Deploy Preparation
  - [x] 19.1 Configure environment variables
    - Create .env.example file
    - Document required variables (SUPABASE_URL, SUPABASE_ANON_KEY)
    - Add build configuration for production
    - _Requirements: 18_

  - [x] 19.2 Build optimization
    - Run production build
    - Verify assets are bundled correctly
    - Check bundle size
    - Enable minification and tree shaking
    - _Requirements: 22_

  - [x] 19.3 Test PWA installation
    - Verify manifest is valid
    - Test install on mobile device
    - Verify offline functionality
    - Check service worker registration
    - _Requirements: 21_

- [x] 20. Documentation
  - [x] 20.1 Create README.md
    - Project overview and features
    - Installation instructions
    - Environment configuration
    - Development commands
    - Deployment instructions
    - _Requirements: All_

  - [x] 20.2 Document API usage
    - Supabase table structure
    - Row Level Security policies
    - Authentication flow
    - Storage bucket configuration
    - _Requirements: 19, 20_

- [x] 21. Checkpoint - Full Application Review
  - [x] 21.1 Ensure all tests pass
  - [x] 21.2 Verify all 25 requirements are implemented
  - [x] 21.3 Check responsive design on multiple devices
  - [x] 21.4 Test offline behavior
  - [x] 21.5 Verify audit logging completeness
  - [x] 21.6 Ask the user if questions arise

## Notes

- All database operations use Supabase client for type safety
- Authentication is handled by Supabase Auth with custom role management
- Timezone is fixed to America/Lima for all date operations
- Currency formatting uses Peruvian Soles (S/) notation
- WhatsApp integration uses wa.me API for messaging
- PWA features enabled via Serwist with network-first strategy
- Audit logging captures all critical operations for compliance

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4"] },
    { "id": 1, "tasks": ["2.1", "2.2", "2.3", "2.4"] },
    { "id": 2, "tasks": ["3.1", "3.2", "3.3", "3.4", "3.5"] },
    { "id": 3, "tasks": ["4.1", "4.2", "4.3", "4.4"] },
    { "id": 4, "tasks": ["5.1", "5.2", "5.3", "5.4", "5.5", "5.6"] },
    { "id": 5, "tasks": ["6.1", "6.2", "6.3", "6.4"] },
    { "id": 6, "tasks": ["7.1", "7.2", "7.3", "7.4", "7.5"] },
    { "id": 7, "tasks": ["8.1", "8.2", "8.3"] },
    { "id": 8, "tasks": ["9.1", "9.2", "9.3", "9.4", "9.5", "9.6", "9.7"] },
    { "id": 9, "tasks": ["10.1", "10.2", "10.3"] },
    { "id": 10, "tasks": ["11.1", "11.2", "11.3", "11.4"] },
    { "id": 11, "tasks": ["12.1", "12.2", "12.3", "12.4"] },
    { "id": 12, "tasks": ["13.1", "13.2"] },
    { "id": 13, "tasks": ["14.1", "14.2", "14.3"] },
    { "id": 14, "tasks": ["15.1", "15.2", "15.3"] },
    { "id": 15, "tasks": ["16.1", "16.2", "16.3", "16.4"] },
    { "id": 16, "tasks": ["17.1", "17.2", "17.3"] },
    { "id": 17, "tasks": ["18.1", "18.2", "18.3", "18.4", "18.5"] },
    { "id": 18, "tasks": ["19.1", "19.2", "19.3"] },
    { "id": 19, "tasks": ["20.1", "20.2"] },
    { "id": 20, "tasks": ["21.1", "21.2", "21.3", "21.4", "21.5", "21.6"] }
  ]
}
```