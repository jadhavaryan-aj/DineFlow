# DineFlow local PostgreSQL migration

[Current Phase 2 operating instructions and remaining steps](PHASE_2.md)

[Phase 1 baseline](PHASE_1.md) · [Open the supervised local app](http://127.0.0.1:3100)

The following is the historical baseline before Phase 1. For current credentials, controls, backup and recovery procedures use the Phase 2 report.

The native PostgreSQL 19 database on this Mac now holds the original menu, two restaurant tables, two orders, history and related records. A per-user login service starts the database. A private owner login replaces automatic demo administrator access. Local accounts, hashed sessions, photo storage and foreground polling require no hosted provider. The lightweight PostgreSQL-compatible test database is limited to automated tests.

Verified native PostgreSQL after restart, private owner login and logout, authenticated dashboard reads, WebP upload and retrieval, and order insertion in a rolled-back transaction. Initial database snapshots are local only.

## MVP boundaries

Use only on loopback. Before any network deployment, implement verified email ownership and account recovery, per-user abuse prevention, HTTPS, stronger session administration, hosted backups and monitoring. Registration currently accepts unverified email addresses. Never grant roles to unverified staff. Public menu photos are accessible by their URLs. Live refresh uses polling. The restaurant app still uses manual subscription and merchant payment verification. No automatic payment gateway, automated backup schedule or internet hosting is configured.

## Readiness assessment

See [readiness review](READINESS_REVIEW.md) for the local restore drill, capacity results, security findings and outage runbook. The 100-user burst failed the login, guest session, order and repeated polling targets. Hold public rollout until those limits and operational gaps are addressed.
