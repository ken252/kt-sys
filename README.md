# QuickKanteen MERN

QuickKanteen is a campus food-ordering prototype migrated from static HTML, CSS, and JavaScript to a React/Vite client and an Express/Mongoose REST API.

## What is modeled

- **User:** name, unique email, password hash, role (`customer`, `vendor`, `admin`), and the vendor's stall.
- **Stall:** name, operator, and accreditation/approval state.
- **Menu item:** stall, name, description, price, icon, and availability.
- **Order:** customer, item/price/quantity snapshots, pickup or delivery details, payment choice, calculated totals, and current workflow status.

The order preserves item names and prices at purchase time so later menu edits do not rewrite old receipts. Totals are recalculated by the API; client-provided prices are never trusted.

## Local setup

Requirements: Node.js 20.19+ and a running MongoDB instance (local MongoDB or an Atlas connection string).

1. Copy `.env.example` to `.env` in the project root and set `MONGODB_URI` and a long random `JWT_SECRET`.
2. From the project root, install the workspace packages:

   ```sh
   npm install
   ```

3. Load the sample stalls, menu items, users, and example orders:

   ```sh
   npm run seed
   ```

4. Start the API and React client in separate terminals:

   ```sh
   npm run dev:server
   npm run dev:client
   ```

5. Open <http://localhost:5173>. The API health check is at <http://localhost:5000/api/health>.

All three seeded demo accounts use `QuickKanteen123!`:

| Role | Email |
| --- | --- |
| Customer | `knox.student@campus.edu.ph` |
| Vendor (Harbor Grill) | `harborgrill.vendor@campus.edu.ph` |
| Admin | `admin.canteen@campus.edu.ph` |

The seed command upserts the sample users, stalls, and menu items; it only creates the example orders when the database has no orders.

## API outline

All endpoints except health and login require a bearer JWT.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | Public | Sign in and receive a JWT |
| `GET` | `/api/auth/me` | Signed-in | Restore the current session |
| `GET` | `/api/dishes` | Signed-in | List menu items allowed for the current role |
| `POST` | `/api/dishes` | Vendor | Add an item to the vendor's stall |
| `PATCH` | `/api/dishes/:id/availability` | Vendor/Admin | Change menu availability |
| `GET` | `/api/stalls` | Signed-in | List stalls (customers see approved stalls only) |
| `PATCH` | `/api/stalls/:id/approval` | Admin | Approve or revoke a stall |
| `GET` | `/api/stalls/metrics` | Admin | Completed sales and account/stall metrics |
| `GET` | `/api/orders` | Signed-in | List the caller's orders or vendor queue |
| `POST` | `/api/orders` | Customer | Place an order |
| `PATCH` | `/api/orders/:id/status` | Vendor/Admin | Advance or reject an order |

Invalid input returns `400`, unauthenticated requests `401`, missing records `404`, and unexpected errors `500`. Authorization failures return `403`.

## Assumptions and next deployment steps

- The supplied login screen only simulated selecting a role. There is no existing registration or password store, so the migration uses seeded demo accounts, bcrypt password hashes, and JWT sessions. There is no public registration flow.
- Existing screens support one overall status for an order, including multi-stall carts. The migration keeps that workflow: a vendor can act on an order containing one of that vendor's items, and the order status applies to the complete cart. A production marketplace should instead split multi-stall orders into vendor-specific suborders or define a coordinated fulfillment workflow.
- Sales metrics now derive from completed persisted orders rather than the prototype's hard-coded values. Seeded sample orders are not marked completed.
- Payment is recorded as a choice only; no real payment provider is integrated. Order tracking refreshes when a page action reloads the data; real-time push updates are not included.
- Before production, use HTTPS, a managed MongoDB deployment, a strong secret store, restrictive CORS origins, request rate limiting, and a production client/API URL. Set `VITE_API_URL` at client build time if the API is not hosted at `http://localhost:5000/api`; set `CLIENT_ORIGIN` and `MONGODB_URI`/`JWT_SECRET` on the API host. Build the client with `npm run build`.
