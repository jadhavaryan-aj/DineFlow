# Phase 2 · Security and recovery on this Mac

[Open DineFlow](http://127.0.0.1:3100) · [Readiness](http://127.0.0.1:3100/api/health)

The production build runs locally on loopback. Nothing was published, sent to a real mailbox or uploaded to cloud storage. PostgreSQL and the web app still depend on this Mac, its power, network and logged-in user.

## Backups and restoration

The 03:15 Mac login service now streams PostgreSQL custom dumps through age encryption before writing them. It decrypts and processes the archive with pg_restore before marking it successful. The first encrypted snapshot restored in a separate temporary database. Both databases contained 24 tables, 38 policies, one account, 49,170 photo bytes and two orders totalling ₹387. That drill did not test a lost Mac or a different PostgreSQL installation.

Under ~/Library/Application Support/DineFlow the backups directory holds the new *.dump.age files. The private backup-recovery-key.txt is required to decrypt them. Secure a separate copy in a password manager away from this computer. Keep the app's AUTH_SECRET separately as well, since it protects authenticator secrets. Never send either key in chat or place them in the archive destination. The scheduled verification uses the local recovery key. The database, older plaintext backups and configuration remain readable to this Mac user. FileVault is off. Follow [Apple’s FileVault instructions](https://support.apple.com/guide/mac-help/protect-data-on-your-mac-with-filevault-mh11785/mac) and secure its separate recovery key.

To test a restore from the repository on the same Mac, use an unused database name. The following creates a separate database and leaves it available for inspection.

```bash
set -eo pipefail
export PGHOST="$HOME/Library/Application Support/DineFlow" PGPORT=55432
export PATH="$HOME/Applications/Postgres.app/Contents/Versions/19/bin:$PATH"
archive=$(ls -t "$PGHOST"/backups/*.dump.age | head -1)
recovery="df_verify_$(date +%Y%m%d%H%M%S)"
createdb -O dine_owner "$recovery"
node "$PGHOST/archive.mjs" decrypt < "$archive" | pg_restore --exit-on-error --single-transaction -d "$recovery"
psql -X -d "$recovery" -c 'select count(*),sum(total) from dine.orders'
```

For a replacement machine, restore roles and memberships, application code and private configuration separately. Preserve the original keys. Verify tenant access and reconcile payments and orders before cutover. Revoke restored sessions and invalidate outstanding verification codes. A daily backup can lose changes since its last successful run. There is no point-in-time recovery or automatic pruning. Older plaintext archives were preserved to avoid accidental loss.

Off-device copies remain disabled until a destination is approved. The optional backup-destination.txt in the private directory accepts one absolute path to an existing directory. The scheduled job copies only ciphertext and compares bytes. A local sync directory alone cannot confirm remote upload. Verify completion and test recovery independently before relying on it.

## Sign-in and recovery

The login page includes **Forgot password?**. A recovery request gives the same response for known and unknown addresses when mail is configured. An eight-digit password reset code expires after ten minutes, permits five attempts and is independent of signup verification. Reset requires a new password of at least 12 characters, discards existing login sessions and requires a fresh sign-in. Admin MFA stays enabled. See [OWASP recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

The supervised Mac app reads private sender settings from ~/Library/Application Support/DineFlow/mail.env. Open **Set up DineFlow Email.command** in the project to configure a Gmail sender. Use a dedicated account with [2-Step Verification and an app password](https://support.google.com/accounts/answer/185833?hl=en). Enter the secret only in the hidden Terminal prompt. Type YES to send a setup code to that same inbox. Confirm the code within ten minutes. The tool saves SMTP_URL and EMAIL_FROM in the owner-only file and restarts the supervised service. It restores prior settings if the service fails its health check. This file is readable by the Mac user. Keep it private and revoke the app password in Google if exposed. The development server on port 3000 has separate environment settings. The current demo owner has a reserved .test address. It cannot receive real recovery mail. A verified owner mailbox and a separate procedure for lost MFA devices are still needed.

The mail tests used a temporary TLS server bound to loopback. Signup, code consumption, reset, replay rejection, session revocation and new login passed. The mobile recovery UI passed in Chrome with simulated API responses. Real mailbox delivery remains untested.

## Alerts and maintenance

The local.dineflow.monitor login service runs every minute. It checks web and database readiness, increases in web-errors.log and backup-errors.log, and missing or overdue backup markers after 26 hours. The monitor writes monitor.json and monitor.log in the private directory. Check monitor-errors.log for failures. Repeated identical alerts are limited to once per hour. macOS notification visibility depends on system settings. A healthy run and simulated failure conditions were tested. An external monitor is still needed for outages that prevent this Mac from running.

Use npm ci, DINE_STANDALONE=1 npm run build and bash ops/install-local.sh for a new web release. The installer waits for launchd, retries service startup and attempts to restore the previous service definition if health checks fail. Use bash ops/install-backup.sh or bash ops/install-monitor.sh after changing their source. The installed services run independently of the Downloads directory.

## Capacity check

On this Mac, all 1,900 workload requests succeeded against the standalone release using synthetic data. The 100 simultaneous password sign-ins had a p95 of 3.199 seconds. The 100 QR opens had a p95 of 88 ms. All 100 orders committed with a p95 of 113 ms. Eleven mixed waves over one minute produced 1,100 successes. The existing session and tickets were readable 282 ms after manually restarting the isolated server. The test database was removed.

Before a public pilot, select a production host, private database network and domain. Configure trusted HTTPS, verified mail, external alerts and independent encrypted backup storage. Repeat a longer peak-load test and a recovery drill there. Local measurements cannot predict production capacity.
