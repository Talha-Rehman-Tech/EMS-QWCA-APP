# QWCA Employee Management System (EMS)

A clean, modular, **100% zero-cost Employee Management System** for a small office, backed by **Neon Serverless PostgreSQL** (free tier, no credit card required, auto-wakes on request — never pauses).

No paid APIs, no SaaS auth/email subscriptions, and no credit card are required:
- **Database:** Neon Serverless PostgreSQL via Prisma 6
- **Authentication:** Self-hosted `bcryptjs` password hashing + SHA-256-hashed DB session cookies
- **Email notifications:** Local `SimulatedEmail` table + server console output + Admin **Simulated Outbox**
- **Geolocation:** Native browser Geolocation API + server-side Haversine distance formula
- **Payslips:** Native CSS `@media print` A4 stylesheet (`Print / Save PDF`)
- **Mobile PWA:** Web App Manifest, service worker, offline fallback, maskable icons, and **Install App** button

---

## Tech Stack

- **Next.js 16 (App Router)** + **TypeScript** + **Tailwind CSS v4**
- **Prisma 6** + **PostgreSQL (Neon)**
- **Zod** for server-side validation
- **bcryptjs** for password hashing
- **lucide-react** for icons

---

## Real Database Setup (Neon Free Tier — No Credit Card)

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Create a free Neon Postgres project:**
   - Sign up at [https://neon.tech](https://neon.tech) (no credit card required).
   - Create a project and copy both connection strings from **Connect → Prisma**:
     - **Pooled URL** (contains `-pooler`) → `DATABASE_URL`
     - **Direct URL** (no `-pooler`) → `DIRECT_URL`

3. **Update `.env` (gitignored):**
   ```env
   DATABASE_URL="postgresql://USER:PASSWORD@ep-xxx-pooler.REGION.aws.neon.tech/neondb?sslmode=require"
   DIRECT_URL="postgresql://USER:PASSWORD@ep-xxx.REGION.aws.neon.tech/neondb?sslmode=require"
   COOKIE_SECURE="false"
   ```
   *(See [`.env.example`](.env.example).)*

4. **Generate Prisma Client & push schema to Neon:**
   ```bash
   npx prisma generate
   npx prisma db push
   ```
   *(Alternatively, use `npx prisma migrate dev --name init` to track PostgreSQL migrations.)*

5. **Start the app:**
   ```bash
   npm run dev
   ```

6. **Create your real Super Admin account:**
   - Open [http://localhost:3000](http://localhost:3000) — on an empty database it redirects to **`/setup`**.
   - Fill in your company profile, timezone, shift schedule, and Super Admin credentials.
   - Once created, **`/setup` automatically locks forever** (protected inside a PostgreSQL transaction with an advisory lock).
   - Add your remaining employees from **Settings → Users & Roles**, and assign salaries under **Payroll → Salaries**.

### Mobile PWA Testing Over Wi-Fi

Mobile browsers require HTTPS for PWA install prompts and GPS over LAN IPs:
```bash
npm run dev:https
```
Open `https://<your-pc-lan-ip>:3000` on your phone, accept the dev certificate once, and tap **Install App** (or iOS Safari **Share → Add to Home Screen**).

---

## Modules & Role-Based Access

Sidebar stays minimal (**5 items** for Employees, **6** for Admins, **7** for Super Admins) with clean role-aware tabs inside each module:

- **Dashboard (`/`):** Live clock, Check-In/Out punch card (with collapsible IP/GPS details), monthly KPIs, and Today's Team board (Admin+).
- **Attendance (`/attendance`):** Personal history & overtime; **Team Review** tab (Admin+) with incomplete punch filter and manual edit modal (mandatory reason → `AuditLog`).
- **Leaves (`/leave`):** Submit requests & track status; **Approvals** tab (Admin+) with simulated email alerts and automatic attendance board updates.
- **Payroll (`/payroll/my`):** Finalized/paid printable payslips; **Payroll Runs** & **Salaries** tabs (Admin+) with server-side math and frozen snapshots.
- **Reviews (`/reviews/my`):** Shared evaluations with attendance snapshots; **Manage Reviews** tab (Admin+) with Draft/Shared visibility.
- **Outbox (`/admin/outbox`, Admin+):** Preview simulated emails saved in Postgres.
- **Settings (`/admin/settings`, Super Admin):**
  - `General & Shift`, `Wi-Fi & GPS`, and `Test Mode` *(OFF by default)* tabs
  - **Users & Roles** tab (`/admin/users`)
  - **Audit Logs** tab (`/admin/audit-logs`)

---

## Useful Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start local development server |
| `npm run dev:https` | Start dev server over HTTPS for mobile PWA/GPS testing |
| `npm run build` | Generate Prisma Client & build production bundle |
| `npm run typecheck` | Run TypeScript check (`tsc --noEmit`) |
| `npx prisma db push` | Sync Prisma schema directly to Neon PostgreSQL |
| `npx prisma migrate dev --name <name>` | Create & apply a tracked PostgreSQL migration |
| `npm run db:seed` | Check DB connection & initialization status (adds NO dummy data) |
