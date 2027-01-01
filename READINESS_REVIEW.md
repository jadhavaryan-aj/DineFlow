# DineFlow readiness review

[Current Phase 2 operating instructions and remaining steps](PHASE_2.md)

[Phase 1 baseline](PHASE_1.md) · [Open the supervised local app](http://127.0.0.1:3100)

The following is the historical baseline before Phase 1. For current credentials, controls, backup and recovery procedures use the Phase 2 report.

**31 December 2026, Mac local time · Local demonstration only. Do not open to public restaurant traffic yet.**

Scope included source review, local configuration, 4 automated integration tests, a fresh logical backup and restore, local synthetic production-build HTTP bursts and an isolated process crash. No public deployment, external penetration test, host failure simulation or independent certification. The two original restaurant orders remained in place. This review did not change production access controls or rate limits.

## Storage and confidentiality

- PostgreSQL 19.0 on this Mac. Database dineflow, schema dine. Cluster at ~/Library/Application Support/DineFlow/data, outside the source project. PostgreSQL listens on 127.0.0.1:55432 and a private Unix socket. Local socket uses peer authentication, TCP uses SCRAM-SHA-256. SSL is off. The local app is HTTP. Keep both local. Do not expose the dev server, forward the database port or print loopback QR links for guests.
- SQL rows include profiles, membership, orders, notes, payment confirmations, feedback, requests, audit history, login hashes and uploaded photo bytes. Bundled samples are in public/. Photo URLs are public by design. The cart and in-flight retry ID live in React state. Guest session IDs live in browser sessionStorage. Staff logins use cookies. Refreshing can lose unsent carts.
- No application-level encryption for business rows, photo bytes, QR tokens, guest session IDs or dumps. FileVault reported off and the guest-visible volume reported Encrypted No. Hardware-level or host protections cannot be confirmed here. Enable FileVault where supported, escrow the recovery key separately, and encrypt backup copies independently. [Apple FileVault guidance](https://support.apple.com/guide/mac-help/protect-data-on-your-mac-with-filevault-mh11785/mac)
- .env.local and ~/Library/Application Support/DineFlow/owner-login.txt were owner-only (0600), but hold readable secrets. The DB password was previously shared in chat. Rotate it, update the application and DBeaver together, and place owner credentials in a password manager. Rotate the published demo QR before real use. None of the 33 inspected production static JavaScript files contained a literal match for the database password. This limited check does not rule out all leaks. Scrub table tokens from logs, screenshots and analytics.

## Authentication, roles and API

- lib/auth.ts stores random salts and scrypt digests, uses timing-safe comparisons, and stores staff session token hashes. Cookies expire after 12 hours, are HttpOnly and SameSite Strict, and get Secure in production. Logout deletes the session. The app password parameters are N=32768, r=8, p=1. At this N, [OWASP recommends p=3](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt). Benchmark upgraded settings with bounded concurrency and migrate existing hashes with versioning.
- Self-registration does not verify email ownership. Staff assignment relies on email. Add verified invitations, recovery, session revocation and mandatory MFA for privileged accounts before onboarding. Staff roles are checked against current memberships. Guest requests require a valid table QR to start and a matching unexpired session for ordering. A copied QR can be reused while valid. Table closure/rotation expires existing sessions. QR bearer links alone do not establish on-site presence.
- lib/service.ts checks platform admin, restaurant membership, capabilities and account state. Scoped queries set a transaction-local tenant and assume dine_app. RLS is enabled on 20 of 23 tables, with 16 policies. Accounts, logins and photos use database grants and application controls. The runtime connects as dine_owner, the owner of all 23 tables. No FORCE RLS was set. [Table ownership normally bypasses RLS](https://www.postgresql.org/docs/current/ddl-rowsecurity.html). Use a separate least-privilege runtime identity and narrow privileged operations. Do not simply force all policies without testing authentication, onboarding and admin operations.
- The local API returned 401 for unsigned staff reads. Existing tests cover cross-tenant isolation, guest payment rejection, admin access, status transitions, server pricing, retries, receipt uniqueness and suspension. Success here is not proof that every endpoint is safe. app/api/route.ts relies on declared Content-Length for body size, before parsing. Add an actual byte limit and origin checks for cookie mutations, consistent schema validation and separate upload throttles. Check roles before image decoding. Use HTTPS for any public pilot.
- Reviewed SQL in lib/db.ts, lib/service.ts, lib/auth.ts, lib/orders.ts and photo routes. Request values are passed as bound parameters. Dynamic table names and conditions reviewed are chosen from fixed alternatives. No direct concatenation of untrusted SQL was observed. The raw driver wrapper tx.unsafe depends on keeping text and values separate. Retain strict allowlists and add integration tests against the native PostgreSQL driver. [OWASP SQL injection guidance](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html)

## Measured local bursts

Production Next.js build, one localhost process, 3 pooled app connections, PostgreSQL max_connections 100, 10 logical CPUs and 16 GiB reported memory. One temporary database, one synthetic restaurant, 100 valid distinct test accounts, 100 pre-created guest sessions and a small menu. No external network or real login credentials used for simulated customers. Each row is 100 concurrent requests. Latencies include rejected requests and are not accepted-only service times.

| Workload | Accepted | Rejected | p95 ms | Slowest ms |
| --- | ---: | ---: | ---: | ---: |
| Correct logins | 25 | 75 HTTP 429 | 331 | 361 |
| Staff reads using distinct pre-seeded sessions | 100 | 0 | 123 | 125 |
| New QR sessions | 45 | 55 HTTP 400 | 64 | 65 |
| Guest order submissions | 45 | 55 HTTP 400 | 77 | 79 |
| Staff reads with 45 tickets | 100 | 0 | 117 | 123 |
| Guest reads, first wave | 100 | 0 | 80 | 82 |
| Guest reads, second wave | 100 | 0 | 118 | 119 |
| Guest reads, third wave | 40 | 60 HTTP 400 | 80 | 86 |

Login and registration share one global 25/min counter. In this local configuration anonymous requests share a single local identity. QR openings and orders share 45 writes/min. For separate workload measurement only, the test resets scratch counters between opens, orders and polling. A real mixed workload can run out sooner. No reset between polling waves. Foreground clients poll every six seconds, around 1,000 reads/min for 100 active tabs, exceeding the shared 240/min quota. The guest limiter currently reports 400. Return 429 with Retry-After and implement backoff. Separate authenticated account, guest session, table, venue and trusted ingress budgets, retain global overload protection and rate-limit failed logins separately. Add expiry cleanup for limits. Do not just remove throttling.

Repeat locally after changes using npm run build then bash tests/capacity.sh. Requires the existing Mac setup, port 31287 free and local database creation rights. The script creates and removes only its own scratch database and terminates only its own test Next process. Rate windows and local scheduling affect results. Re-test for at least a full peak service period with mixed realistic traffic, larger menus, multiple venues, image uploads and an actual deployment environment. Record CPU, memory, DB waits, successful-request p95 and errors. These bursts do not establish sustained production capacity.

## Recovery and monitoring

The app was unreachable on port 3000 at inspection. PostgreSQL was running. After npm run dev, homepage and pricing returned 200, and unsigned staff access returned 401. The development process was started for this session. No persistent application supervisor was found. The Mac's local.dineflow.postgres LaunchAgent starts PostgreSQL at login and requests restart on unsuccessful exit. It does not keep Next.js running or cover power loss, sleep or loss of the Mac.

The isolated test terminated the app after 45 successful orders. A manual process restart and authenticated read returned all 45 in 221 ms on this warm Mac. That excludes human response time and was not a database crash, reboot or full disaster recovery. An interrupted request may have committed before a response arrives. Reconcile kitchen and payment records before retrying.

### If the site stops tomorrow

1. Pause digital ordering and switch to paper tickets. Preserve ticket IDs and payment evidence. Do not reinstall or reinitialise the database.
2. Check power, disk space, and the PostgreSQL log in ~/Library/Application Support/DineFlow. Run the following from Terminal in the project directory.

```sh
export PATH="$HOME/Applications/Postgres.app/Contents/Versions/19/bin:$PATH"
export ROOT="$HOME/Library/Application Support/DineFlow"
export PGHOST="$ROOT" PGPORT=55432
pg_isready -d dineflow
launchctl print "gui/$(id -u)/local.dineflow.postgres"
```

3. If the database is healthy and the web process is down, run npm run dev on this Mac for local demo use. Check http://127.0.0.1:3000, staff login, active tickets and payment totals. Keep the app bound to localhost. Investigate database startup errors before changing files.
4. If data is missing or damaged, preserve the existing cluster, stop writes and restore into a different database. Never run database/setup.mjs on an existing database. A new cluster needs the roles and grants, trusted app source, dependencies and privately stored secrets. Example local drill with the variables above and a unique unused database name:

```sh
set -e
recovery="dine_recovery_$(date +%Y%m%d%H%M%S)"
createdb -O dine_owner "$recovery"
pg_restore --exit-on-error --single-transaction -d "$recovery" "$ROOT/dineflow-review-20261231-122317.dump"
psql -d "$recovery" -c 'select count(*) from dine.orders'
```

5. Check ownership, RLS, staff access, menus, uploads, individual ticket totals, latest payments and outstanding requests. Revoke restored sessions, reconcile changes since backup and cut over only after verification. Retain the original database until recovery has been accepted.

### Backup evidence and gaps

A fresh owner-only dump at ~/Library/Application Support/DineFlow/dineflow-review-20261231-122317.dump restored into a separate database on the same PostgreSQL instance. All 23 table counts, 16 policies, 161 constraints and 49,170 photo bytes matched. Both order totals agreed with their lines. The payments table was empty, so no live payment history was validated. Temporary restore and capacity databases were removed. No role passwords, app configuration, bundled photos or application source are included in a database-only dump.

No Time Machine destination, scheduled off-device database backup or WAL archiving was observed. Local snapshots share the same disk and are not an off-device recovery plan. Before a pilot, arrange encrypted automated off-device copies for database and application assets, retention and failure alerts. Use WAL archives for point-in-time recovery if losing a day's orders is unacceptable. Test restores on a separate machine. Agree on acceptable downtime and data loss with the restaurant. [PostgreSQL backup methods](https://www.postgresql.org/docs/current/backup.html)

Audit records document selected business actions, not operational failures. No application exception monitoring, external uptime alert or on-call notification was found. The main handler converts unexpected exceptions to 400 without structured error logging. Distinguish invalid input, permissions, throttling and internal failures. Install redacted structured logs, request IDs, app and DB readiness probes, alerting for failed orders, elevated latency and missed backups, and a supervised production process. Never send credentials, QR tokens or customer notes to logs.
