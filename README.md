# QuickKanteen MERN

QuickKanteen is a campus food-ordering prototype migrated from static HTML, CSS, and JavaScript to a React/Vite frontend and an Express/Mongoose backend.

## Project layout

- `frontend/` — React application, Vite entry point, pages, and styles.
- `backend/` — Express API, Mongoose models, routes, controllers, and seed script.

## What is modeled

- **User:** name, unique email, password hash or verified Google sign-in, role (`customer`, `vendor`, `admin`), student/staff profile, and approval state.
- **Stall:** name, operator, building/room location, and accreditation/approval state.
- **Campus section:** administrator-managed building/room destinations offered at delivery checkout.
- **Menu item:** stall, name, description, price, icon, and availability.
- **Order:** customer, item/price/quantity snapshots, pickup or delivery details, payment choice, calculated totals, and current workflow status.

The order preserves item names and prices at purchase time so later menu edits do not rewrite old receipts. Totals are recalculated by the API; client-provided prices are never trusted.

## Local setup

Requirements: Node.js 20.19+ and a running MongoDB instance (local MongoDB or an Atlas connection string).

1. Copy `.env.example` to `.env` in the project root. Set `MONGODB_URI`, a random `JWT_SECRET` of at least 32 characters, and a one-time `ADMIN_BOOTSTRAP_KEY` of at least 32 random characters. For the frontend, copy `frontend/.env.example` to `frontend/.env`; its defaults point at local services. Google sign-in is optional; if enabled, set the same Google OAuth client ID in both env files and configure the authorized JavaScript origin.
2. From the project root, install the workspace packages:

   ```sh
   npm install
   ```

3. (Optional, development only) Load the sample stalls, menu items, users, and example orders:

   ```sh
   npm run seed
   ```

4. Start the API and React frontend in separate terminals:

   ```sh
   npm run dev:backend
   npm run dev:frontend
   ```

5. Open <http://localhost:5173>. The API health check is at <http://localhost:5000/api/health>.

### API integration tests

The API tests use an existing MongoDB test database and do not download or start a MongoDB server. Set `MONGODB_TEST_URI` to a disposable database whose name contains `test` (for example `mongodb://127.0.0.1:27017/quickkanteen_test`), then run `npm test`. The suite clears that database before and after the tests; never point it at development or production data. Without `MONGODB_TEST_URI`, the API tests are reported as skipped.

## Deploy to Render and Vercel

The repository includes a Render Blueprint (`render.yaml`) for the API and Vercel settings (`frontend/vercel.json`) for the frontend build and client-side routes.

1. Push the repository to GitHub.
2. In Render, create a Blueprint from the repository. Enter a production MongoDB Atlas connection string for `MONGODB_URI`, generate a 32-byte-or-long `ADMIN_BOOTSTRAP_KEY`, optionally provide the Google OAuth client ID for `GOOGLE_CLIENT_ID`, and let Render generate `JWT_SECRET`. The blueprint uses the repository root, installs with `npm install`, starts `backend`, and checks `/api/health`.
3. In Vercel, import the same repository and set the project **Root Directory** to `frontend`. Add `VITE_API_URL` with the Render service URL followed by `/api`. If Google sign-in is enabled, set `VITE_GOOGLE_CLIENT_ID` to the same OAuth client ID, then deploy.
4. Confirm the Render service's `CLIENT_ORIGIN` environment variable matches the Vercel deployment's HTTPS origin (for example, `https://quickkanteen.vercel.app`), then redeploy the Render service if it changed. Multiple comma-separated origins are supported if you also need a preview or local origin.
5. Confirm `https://<your-render-service>.onrender.com/api/health` returns `{"status":"ok"}`. Create the first admin account using the private bootstrap key, then remove or rotate `ADMIN_BOOTSTRAP_KEY` in Render. Never run the demo seed script against production; it refuses to run when `NODE_ENV=production`.

After changing `VITE_API_URL`, trigger a new Vercel deployment because Vite embeds it at build time. Keep `MONGODB_URI`, `JWT_SECRET`, and `ADMIN_BOOTSTRAP_KEY` private; never put backend secrets in Vercel or commit them to GitHub. Do not seed demo accounts in production.

The optional development seed creates demo accounts with the shared password `QuickKanteen123!`. These accounts are for local testing only:

| Role | Email |
| --- | --- |
| Customer | `knox.student@campus.edu.ph` |
| Vendor (Harbor Grill) | `harborgrill.vendor@campus.edu.ph` |
| Admin | `admin.canteen@campus.edu.ph` |

The seed command upserts the sample users, stalls, and menu items; it only creates the example orders when the database has no orders.

## API outline

All endpoints except health, registration status, sign-up, Google sign-in/up, and login require a bearer JWT.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/auth/registration-status` | Public | Check if initial administrator setup is needed |
| `POST` | `/api/auth/register` | Public | Register with email and password |
| `POST` | `/api/auth/google` | Public | Verify Google sign-in/up and receive a JWT |
| `POST` | `/api/auth/login` | Public | Sign in and receive a JWT |
| `GET` | `/api/auth/me` | Signed-in | Restore the current session |
| `GET` | `/api/auth/users` | Admin | Review and manage accounts |
| `PATCH` | `/api/auth/users/:id/approval` | Admin | Approve or decline an account |
| `PATCH` | `/api/auth/users/:id/role` | Admin | Change a user's access role |
| `GET` | `/api/dishes` | Signed-in | List menu items allowed for the current role |
| `POST` | `/api/dishes` | Vendor | Add an item to the vendor's stall |
| `PATCH` | `/api/dishes/:id/availability` | Vendor/Admin | Change menu availability |
| `GET` | `/api/stalls` | Signed-in | List stalls (customers see approved stalls only) |
| `GET` | `/api/stalls/sections` | Signed-in | List delivery locations |
| `POST` | `/api/stalls/sections` | Admin | Add a delivery building/room |
| `PATCH` | `/api/stalls/sections/:id` | Admin | Enable or disable a delivery location |
| `PATCH` | `/api/stalls/mine` | Vendor | Edit the vendor's stall name and location |
| `PATCH` | `/api/stalls/:id/approval` | Admin | Approve or revoke a stall |
| `GET` | `/api/stalls/metrics` | Admin | Completed sales and account/stall metrics |
| `GET` | `/api/orders` | Signed-in | List the caller's orders or vendor queue |
| `POST` | `/api/orders` | Customer | Place an order |
| `PATCH` | `/api/orders/:id/status` | Vendor/Admin | Advance or reject an order |

Invalid input returns `400`, unauthenticated requests `401`, missing records `404`, and unexpected errors `500`. Authorization failures return `403`.

## Assumptions and next deployment steps

- The first account registered in an empty database becomes administrator only when the private `ADMIN_BOOTSTRAP_KEY` is provided. New customer/vendor requests are held for administrator approval. Students provide an ID number and course; staff provide a role/title. Administrators can approve accounts and change their access role.
- Google sign-in uses a verified ID token and requires matching `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID` settings. Without those settings, email/password authentication remains available.
- Administrators manage delivery building/room choices. Customers can only choose currently enabled locations at delivery checkout; vendors manage their stall name and location in their dashboard.
- Orders are limited to one vendor per order so order status and vendor-visible items remain scoped to a single stall.
- Sales metrics now derive from completed persisted orders rather than the prototype's hard-coded values. Seeded sample orders are not marked completed.
- Payment is recorded as a choice only; no real payment provider is integrated. Order tracking refreshes when a page action reloads the data; real-time push updates are not included.
- Authentication endpoints are rate limited, Helmet security headers are enabled, production requires an explicit frontend origin and a strong JWT secret, and the demo seed is blocked in production. Payment-provider integration, operational monitoring/alerting, backups, and a documented incident-response process are still required before processing real payments or relying on this for critical operations.
