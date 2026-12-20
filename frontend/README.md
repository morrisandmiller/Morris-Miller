# MORRIS MILLER — Men, Women & Accessories

Full-stack editorial storefront and administration portal for **Morris Miller**.

- **Frontend:** Vite, React 18, TypeScript, Tailwind CSS v3.4 (`frontend/`)
- **Backend API:** Node.js, Express 5, TypeScript, Prisma ORM, PostgreSQL (`mc-backend/`)

## Features

- **Editorial Storefront & Category Routing** — `/` (Hero video + live site visit/review metrics, Featured Ledger, Comparison Slider, Our Story, Customer Reviews), `/men`, `/women`, `/accessories`, `/track` (guest order tracking), `/privacy`, `/terms`, `/shipping-returns`.
- **Member Accounts & Authentication** — Email or `+91` mobile signup/login, 6-digit OTP login, Google & Facebook OAuth, self-service Forgot/Reset password (`/forgot-password`, `/reset-password`), saved addresses (add/edit/default/delete), and order history with cancellation and 7-day return requests.
- **Checkout & Razorpay Integration** — Server-calculated pricing, coupon validation, per-product or store-wide shipping thresholds, Razorpay UPI/Card checkout + webhook verification + automated refunds on cancellations/returns (with mock fallback in local dev when Razorpay keys are unset).
- **Live Customer & Guest Support Chat** — Floating storefront chat widget usable by both guests (signed token) and logged-in members, backed by the Admin Support inbox (`/admin/support`) with open/resolved workflow.
- **Admin Console (`/admin`)** — Product CRUD + Cloudflare R2/AWS S3/local image uploads, per-size inventory, order fulfillment & tracking updates, customer management, review moderation, coupons, live traffic analytics (`/admin/traffic`), audit log, and database JSON export.

## Local Development

### 1. Backend (`mc-backend`)

```bash
cd mc-backend
cp .env.example .env
# Set DATABASE_URL and any optional provider keys (Razorpay, OAuth, MSG91, Resend/SES, R2/S3)
npm install
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed
npm run dev
```

### 2. Frontend (`frontend`)

```bash
cd frontend
npm install
npm run dev
```

Vite proxies `/api` and `/uploads` to `http://localhost:4000` by default. For production static builds, configure `VITE_API_BASE_URL`.

### Cloudflare R2 image and video setup

1. Create a Cloudflare account and open **R2 Object Storage**.
2. Create a bucket, then create an R2 API token with **Object Read & Write** permission.
3. In the bucket settings, enable a public access URL or connect a custom domain.
4. Copy the account ID, access key ID, secret access key, bucket name, and public base URL.
5. Add them to `mc-backend/.env`:

```env
R2_ACCOUNT_ID="your-account-id"
R2_ACCESS_KEY_ID="your-r2-access-key-id"
R2_SECRET_ACCESS_KEY="your-r2-secret-access-key"
R2_BUCKET_NAME="your-bucket-name"
R2_PUBLIC_BASE_URL="https://media.example.com"
```

6. Restart the backend. Product images and event posters uploaded from the admin console are stored in R2 automatically.
7. Upload the existing static files from `frontend/public/assets/` to R2:
   - `morris-miller-logo.svg`
   - `auth-editorial.jpg`
   - `compare-our-shirt.jpg`
   - `compare-other-shirt.jpg`
   - `hero-loop.mp4`
8. Copy each public R2 URL into `frontend/.env`:

```env
VITE_MORRIS_MILLER_LOGO_URL="https://media.example.com/morris-miller-logo.svg"
VITE_AUTH_EDITORIAL_URL="https://media.example.com/auth-editorial.jpg"
VITE_COMPARE_OUR_SHIRT_URL="https://media.example.com/compare-our-shirt.jpg"
VITE_COMPARE_OTHER_SHIRT_URL="https://media.example.com/compare-other-shirt.jpg"
VITE_HERO_VIDEO_URL="https://media.example.com/hero-loop.mp4"
```

The frontend falls back to the local files in `frontend/public/assets/` when these variables are unset. R2 stores only media files; PostgreSQL stores their public URLs. Video uploads use the same backend endpoint with `resourceType: "video"`.

Never expose `R2_SECRET_ACCESS_KEY` in a `VITE_*` variable. Configure the backend variables on Render or your production server, and configure only the public `VITE_*` URLs on the static frontend.

### Scripts

```bash
# Frontend
npm run build     # Type-check with tsc, Vite build, and static SPA entrypoints
npm run lint      # ESLint
npm run preview   # Preview production build

# Backend
npm run typecheck # TypeScript check
npm run build     # Compile dist/
npm test          # Vitest API integration suite (requires PostgreSQL)
```

## Deployment (Render / Vercel / Netlify)

- **Render Blueprint:** Root [render.yaml](../render.yaml) configures PostgreSQL (`martin-cortis-db`), the Node API (`martin-cortis-api`), and the static site (`martin-cortis`) with `/* -> /index.html` SPA rewrite.
- **Vercel / Netlify:** Included in `vercel.json` and `public/_redirects`.
