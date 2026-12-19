# Anmol Ratan — Society Maintenance System

Next.js + Supabase application with a Super Admin dashboard for flats, assignments, maintenance charges, monthly bills, manual payment verification and audit logs.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Configure environment variables in `.env.local` using `.env.example` as a guide.

3. In the Supabase SQL Editor, run the single file `supabase/schema.sql` on a fresh project. It creates the tables, triggers, RLS policies and transactional billing/payment functions. No maintenance charges are preconfigured; add your charges in the Super Admin portal.

4. Provision the first Super Admin:

   ```bash
   npm run provision:super-admin -- --email superadmin@example.com --name "Super Admin"
   ```

5. Start the app and open `/super-admin/login` to activate the Super Admin with the one-time email code, set a password and enroll MFA.

## Main routes

- `/super-admin/dashboard` — overview
- `/super-admin/account-management` — invite admins/residents, edit profiles, activate/deactivate accounts
- `/super-admin/rooms` — flats and wings
- `/super-admin/flat-management` — approve/reject resident flat requests
- `/super-admin/maintenance-rules` — maintenance charges and historical rate revisions
- `/super-admin/financial-controls` — generate and view monthly bills
- `/super-admin/payments` — verify or reject manual resident payments
- `/super-admin/audit-logs` — readable action log with actor and affected record names
- `/resident` — resident portal

## Database notes

- Browser clients are read-only through RLS. All writes go through server API routes using the service-role client.
- Approved flat assignments are required for billing.
- For existing databases, run the maintenance-charge upgrade block in `supabase/schema.sql` as the database owner; do not rerun the full fresh-install schema.
- Charge rate changes create new effective records; historical bills remain unchanged.
- Payments are manual submissions; approved payments update bill status only when the bill is fully covered.
