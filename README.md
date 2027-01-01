# DineFlow

[Current Phase 2 operating instructions and remaining steps](PHASE_2.md)

[Phase 1 baseline](PHASE_1.md) · [Open the supervised local app](http://127.0.0.1:3100)

A single Next.js App Router deployment serves marketing, guest and staff screens. Server-only TypeScript handlers validate Zod commands and run parameterised PostgreSQL transactions. Staff sign in with local scrypt password hashes and 12-hour HttpOnly sessions. Each transaction assumes an unprivileged RLS role with a transaction-local tenant selected after a membership or QR lookup. Guests use a revocable table token and short-lived browser session. Staff confirm receipts manually. Store amounts in whole INR and instants in UTC, reporting in Asia/Kolkata.

## Relationships
```mermaid
erDiagram
 profiles ||--o{ restaurant_members : joins
 restaurants ||--o{ restaurant_members : employs
 restaurants ||--o{ restaurant_tables : has
 restaurant_tables ||--o{ table_sessions : opens
 table_sessions ||--o{ orders : places
 table_sessions ||--o{ waiter_requests : raises
 table_sessions ||--o{ feedback : leaves
 restaurants ||--o{ menu_categories : defines
 menu_categories ||--o{ menu_items : contains
 menu_items ||--o{ menu_item_variants : offers
 menu_items ||--o{ add_ons : offers
 menu_items ||--o{ order_items : snapshots
 orders ||--|{ order_items : includes
 orders ||--|{ order_status_history : records
 orders ||--o{ payments : settles
 restaurants ||--o{ subscriptions : buys
 subscription_plans ||--o{ subscriptions : prices
 restaurants ||--o{ audit_logs : generates
```

## Delivery sequence and structure
1. app/ layouts, login and marketing, components/ui primitives, lib/ identity and persistence, database/migrations/ schema. Check compilation and local migration.
2. app/dashboard onboarding, staff, catalogue and QR controls. Check tenant access.
3. app/menu guest session and basket. Check pricing and retries.
4. Kitchen and floor queues. Check state transitions and guest visibility.
5. Receipt confirmation and IST sales. Check settlement once.
6. Platform controls, plans and trial lifecycle. Check admin boundaries.
7. tests/ integration, mobile and desktop smoke tests, lint, typecheck and production build. Public launch requires separate approval.

## Extension points
Treat each branch as a restaurant with shared memberships. Add translated menu rows keyed by item and locale, reservations keyed by table, loyalty via opt-in customer identities and inventory movements via item recipes. Publish transactional outbox events for WhatsApp, POS, recommendations and analytics workers. For Razorpay use restaurant-linked accounts, server-created payment intents, raw-body signature verification, unique provider event IDs and amount, currency and merchant reconciliation before settlement. Add allocations for split bills.

## Run on this Mac

PostgreSQL 19 starts at Mac login via ~/Library/LaunchAgents/local.dineflow.postgres.plist. It listens on 127.0.0.1 port 55432 and a private peer-authenticated Unix socket. The cluster lives at ~/Library/Application Support/DineFlow/data outside this repository. Keep ~/Applications/Postgres.app installed. Opening the graphical app is unnecessary and may start a different cluster.

Use Node 24. Run `npm ci` after a fresh checkout and `npm run dev` to open [the site](http://127.0.0.1:3000). The Mac's existing project already has dependencies and a private .env.local connection string. Keep that file private. Use [login](http://127.0.0.1:3000/login) with the generated owner-login.txt in the private DineFlow directory. The owner controls Masala House and platform approvals. Newly registered users have no admin permissions. Guest [table 04](http://127.0.0.1:3000/menu?table=33333333-3333-4333-8333-333333333333) needs no login. Loopback QR codes work only on this Mac.

### Database administration

Run in Terminal as the Mac account that owns the cluster. The following variables apply to the current shell only.

```sh
export PATH="$HOME/Applications/Postgres.app/Contents/Versions/19/bin:$PATH"
export ROOT="$HOME/Library/Application Support/DineFlow"
export PGHOST="$ROOT" PGPORT=55432
pg_isready -d dineflow
psql -d dineflow -c 'select label from dine.restaurant_tables'
umask 077
pg_dump -Fc dineflow -f "$ROOT/dineflow-$(date +%Y%m%d-%H%M%S).dump"
```

Local backups share the Mac's disk. Keep encrypted off-device copies, restrict access and regularly restore into a separate empty database using pg_restore. A new cluster needs dine_owner, dine_app and dine_web roles and their memberships before restoring. Preserve credentials separately. Never copy the live data directory as an ordinary folder backup. The initial setup script database/setup.mjs is for a brand-new empty local cluster only, with ROOT and PGHOST set as above. Do not rerun it on this Mac. Apply future migrations individually. No account, database or image cloud service is needed.

### Checks

Run npm run lint, npm run check, npm test and npm run build. Tests use isolated in-memory PGlite. Development uses native PostgreSQL and fails closed without DATABASE_URL. The optional Chrome smoke test npm run browser requires TEST_EMAIL and TEST_PASSWORD in the shell and creates a ticket. Run it against disposable data only. Photos are re-encoded with Sharp and stored as WebP in dine.photos. Dashboard and guest views poll every six seconds while visible.

## Landing page

The homepage phone is an isolated simulation. Restaurant and café owners can switch menus and try a ticket through pickup without writing to restaurant tables. The demo form goes to the platform inbox. Run `node tests/landing.mjs` while the local server is running to check phone and desktop layouts. This test intercepts contact submissions. The working local URL is only available on the Mac.

Additional self-hosted photos from Unsplash are [dining room](https://images.unsplash.com/photo-1552566626-52f8b828add9), [coffee bar](https://images.unsplash.com/photo-1442512595331-e89e73853f31) and [latte](https://images.unsplash.com/photo-1509042239860-f550ce710b93). Fraunces is bundled via Fontsource. The examples do not represent customer endorsements.

## Product testing on this Mac

Run `npm run test:product` from this project with Chrome, Node, the local PostgreSQL service and the restricted dine_web login configured. This builds the app and starts a separate loopback test server on port 31287. Stop any other capacity tests first. The runner creates disposable databases and drops them on exit. Run `npm test` separately for service, access and monitoring tests.

The five responsive screen suites use a mix of simulated responses and native database reads. The cross-role workflow in tests/product.mjs uses real browser sessions with the test server and synthetic PostgreSQL accounts. It drops a checkout response after commit, retries, reloads the submitted order and checks isolation for another guest at the same table. It verifies the waiter call, kitchen updates, customer status, manual receipt and feedback against the database. No money moves. The mail fixture stays on loopback.

The ordinary product build replaces .next. Build again with DINE_STANDALONE=1 before installing a supervised release. The already installed web service runs its own copy.
