# DineFlow security and reliability · Phase 1

[Current Phase 2 operating instructions and remaining steps](PHASE_2.md)

## Using the Mac installation

Open [the supervised app](http://127.0.0.1:3100) or [owner login](http://127.0.0.1:3100/login). Port 3000 remains for development. The two processes use the same database. Keep both on loopback. The new release runs while the Mac account is logged in. Sleep, power loss and hardware failure can interrupt service.

The existing app login is in ~/Library/Application Support/DineFlow/owner-login.txt. At first sign-in, scan the private QR with an authenticator and enter its current code. Keep a secure backup of the authenticator. No automated MFA reset or password recovery exists. Existing admin sessions were revoked. The admin's legacy password hash upgrades on successful sign-in. The provisioned local admin is trusted without mailbox verification.

For DBeaver keep 127.0.0.1, port 55432, database dineflow, user dine_owner. Update the saved password from the private database-access.txt in the same directory and reconnect. This is a privileged account. Use the restricted dine_web login only for the app. Rotation affects new connections. Existing database sessions can remain connected.

New accounts require an email code. Set SMTP_URL to an authenticated smtps URL with URL-encoded credentials and EMAIL_FROM to an approved sender in the private .env.local, then rebuild and reinstall. Until then registration returns 503. The verification test used a simulated code. No real email was sent. Preserve AUTH_SECRET separately in secure storage. Loss of the key makes existing encrypted MFA secrets unreadable.

## Measured release results

The standalone Next.js build ran on this Mac against an isolated PostgreSQL database, with the same application login and migrations. Each group issued 100 simultaneous HTTP API calls from loopback. Counters remained active and the test used cookies and guest sessions issued by the app. p95 is the time by which 95% of requests in a wave finished.

| Scenario | Successful | p95 |
| --- | ---: | ---: |
| Distinct staff password sign-ins | 100/100 | 3.302 s |
| Authenticated staff reads | 100/100 | 101 ms |
| One table QR, distinct sessions | 100/100 | 104 ms |
| Guest order submissions | 100/100 | 107 ms |
| Staff viewing 100 tickets | 100/100 | 116 ms |
| Three guest refresh waves | 300/300 | 95–116 ms |
| Eleven mixed waves over 60 seconds | 1,100/1,100 | 80–127 ms |

All 1,900 workload calls succeeded. Each mixed wave had 15 staff reads, 84 guest reads and one assistance request. The database confirmed 100 orders and 11 requests. After the isolated web process was killed and manually restarted, the staff session could read all 100 tickets after 298 ms. Separately, launchd replaced the supervised web process after SIGTERM and readiness passed at the first one-second check. The live database retained its original two orders.

These are short local API measurements with one restaurant, a small menu and no internet latency, TLS, image traffic or browser rendering. Repeat on the intended host with representative data, device traffic and longer peaks before promising capacity. Run the following from the repository. The capacity script creates and drops only a temporary test database on the local cluster.

```sh
npm run check && npm run lint && npm test
DINE_STANDALONE=1 npm run build
bash tests/capacity.sh
```

For authentication and onboarding checks alone use `CONTROLS_ONLY=1 bash tests/capacity.sh`. The tests cover the MFA challenge and a synthetic enrolled secret, replay rejection, password upgrade, owner and platform reads, logout, body size, origin, verification, trial creation, platform approval and staff invitation. The mobile login page also passed a local Chrome smoke test.

## Operations and recovery

- After a successful standalone build, run `bash ops/install-local.sh` to replace the supervised release. It copies a private release including environment settings outside Downloads. Old release directories can contain secrets. Protect them and retire unused releases when rollback is no longer needed.
- Check [database readiness](http://127.0.0.1:3100/api/health). Inspect web-errors.log and web.log under ~/Library/Application Support/DineFlow. Unexpected API errors include a reference ID. If needed, restart only the web service with `launchctl kickstart -k "gui/$(id -u)/local.dineflow.web"`. Verify readiness, then confirm the most recent tickets and payments before retrying any interrupted operation.
- The local.dineflow.backup user agent is scheduled for 03:15 local time. Check backup.log, backup-errors.log and backups/ in the private directory. Run `bash ops/backup.sh` for an extra snapshot. Archives are owner-only and unencrypted. Each dump is checked for a readable archive list. No automatic pruning is configured. Monitor disk usage.
- A fresh post-migration archive restored successfully on this Mac into a separate database. Source and restore both had 24 tables, 38 policies, two orders, one account and one photo. The temporary database was removed.
- For recovery, stop writes and retain the original database. Use the shell variables in README. Create a new empty database with `createdb -O dine_owner dineflow_recovery` and restore with `pg_restore --exit-on-error --single-transaction -d dineflow_recovery "$archive"` after setting archive to the chosen dump path. A fresh cluster needs dine_owner, dine_app and dine_web with the original memberships and separate credentials. Keep application code, environment settings and MFA key available independently. Verify data and permissions, revoke restored sessions, reconcile missing orders and payments and test login before switching the application connection. Avoid restoring a pre-migration archive directly over the current schema.
- Passwords use bounded scrypt work with N=32768, r=8, p=3. See [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt). The app role owns zero tables and has no superuser, create-role, create-database or RLS bypass flags. Tenant queries use transaction-local scope. Review [PostgreSQL row security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) when changing roles. The app still has privileged authentication and platform duties. Maintain parameter binding and fixed SQL choices.

## Next phases before a restaurant pilot

1. Set up real verification mail and secure account recovery, enrol admin MFA, rotate the published demo QR and verify staff permissions with real users. Keep the demo QR local until replaced.
2. Enable disk protection with a safely stored recovery key. Arrange automated encrypted off-device backups with retention, missing-backup alerts and a separate-machine restore drill. Decide how many orders can be lost between backups and whether point-in-time recovery is required.
3. Configure external uptime and error alerts. Choose an always-on host, HTTPS, trusted source-address handling, edge request controls and a private database connection. The local source limiter treats all loopback clients as one source. Repeat load and failure tests there.
