# Reproducing the customer menu test

Run these commands from the project root on the configured Mac. The tests require the local PostgreSQL service and a free port 31287. Run one test at a time.

```sh
DINE_STANDALONE=1 npm run build
DF_GUESTS=500 bash tests/capacity.sh
DF_GUESTS=1000 bash tests/capacity.sh
DF_SHARED_WIFI=1 DF_STOCK=1 DF_GUESTS=1000 bash tests/capacity.sh
```

Each run creates a temporary database, starts the production build on loopback, and removes the test database on exit. The fixture uses 12 table QR codes and 60 items in 16 categories. All guests must get distinct sessions from the API. Ten synchronized refreshes at six-second intervals exercise one fixed rate-limit window. Each guest then orders Butter Chicken and Kingfisher Premium together. The test checks the HTTP responses, session ownership, order counts and both station statuses. Any failed wave fails the run.

The default refresh sends the menu version received by the client. To exercise older clients that request the complete menu at every refresh, add `DF_FULL_MENU=1` to the test command.

## Local capacity

The 500-guest comparison completed 6,000 requests with zero failures. The 95th percentile was 977 ms for opening, 566–1,028 ms across refresh waves and 896 ms for ordering. All 500 orders had both stations assigned.

The 1,000-guest run completed 12,000 requests with zero failures. The 95th percentile was 1,829 ms for opening, 1,058–1,338 ms across refresh waves and 1,726 ms for ordering. PostgreSQL contained 1,000 distinct ordering sessions and 1,000 orders with both stations assigned.

The shared Wi-Fi test runs on loopback and simulates Vercel forwarding one public IP for all guests. It also verifies both inventory balances and deduction counts. Each source gets 1,500 opens, 15,000 reads and 1,200 writes per minute. Per-table limits remain 150 opens, 3,000 reads and 450 writes. One QR code cannot admit 1,000 people in a minute. Each guest session gets 60 reads and 20 writes per minute.

Only public menu data is cached, keyed by restaurant for up to two seconds per server process. Menu edits invalidate the local entry after commit. Orders and session checks always use PostgreSQL.

These results cover HTTP API bursts on one Mac. They exclude image delivery, browser rendering, staff dashboard traffic, public network latency and sustained full-service operation. Repeat on the target deployment before promising capacity.

## Five-minute mixed workload

Run after the standalone build, with Google Chrome installed and the local Juniper photos available. The runner copies the static assets into the build before starting the test server.

```sh
DF_SUSTAINED=1 DF_GUESTS=1000 bash tests/capacity.sh
```

The test opens 1,000 unique customer sessions across 12 tables. Each customer polls every six seconds for 50 cycles, downloads ten menu images and places one mixed order. Ten customers also request waiter assistance. The timer allows the final responses and dashboard updates to finish after the five-minute window.

In parallel, eight isolated headless Chrome pages run on the same Mac. Four mobile-sized menus cycle through Food, Drinks and All. The other four pages sign in as the restaurant owner, kitchen, bar and waiter. The owner switches views, the waiter responds to calls, and the preparation stations accept, start and mark sample tickets ready. This deliberately builds a large queue. Most orders stay open, so this measures dashboard behavior under backlog, not a complete service or payment cycle.

The runner writes aggregate timings and 30-second samples to `.local-db/sustained.json` before checking final counts. Chrome API timings cover the HTTP request. Interaction timings include the steps in each browser task and can include time waiting for a button. The schedule delay measures load generator timing. Browser networking, simulated traffic, the server and PostgreSQL compete for the same Mac's resources.

### Completed local run

The uninterrupted run passed in 310 seconds including final checks. All 62,010 simulated HTTP operations and 1,093 measured Chrome requests completed without recorded errors. Chrome counts include initial page loads and staff logins. The maximum polling schedule delay was 29 ms. PostgreSQL recorded 1,000 orders from 1,000 sessions, each assigned to both stations. Both screens rendered 1,000 tickets. Staff advanced ten sample tickets per station to Ready and resolved all ten calls.

| Operation | Count | p95 ms | Max ms |
|---|---:|---:|---:|
| Simultaneous QR opens | 1,000 | 1,464 | 1,502 |
| Staggered customer refreshes | 50,000 | 24 | 125 |
| Image downloads | 10,000 | 15 | 55 |
| Orders spread over five minutes | 1,000 | 14 | 88 |
| Chrome images | 463 | 81 | 98 |
| Chrome menu filter tasks | 100 | 71 | 95 |
| Kitchen reads | 52 | 83 | 91 |
| Bar reads | 51 | 78 | 85 |
| Waiter reads | 52 | 83 | 91 |
| Owner reads | 52 | 84 | 91 |
| Kitchen three-step task | 10 | 1,527 | 1,527 |
| Bar three-step task | 10 | 1,518 | 1,518 |

Twenty samples of the test web server process showed up to 556 MiB resident memory and 34.7% CPU in macOS ps. These are sampled values for one process, excluding Chrome, PostgreSQL and the traffic generator. The simulated image transfers totaled 596,587,429 bytes.

Two prior attempts were interrupted by Mac sleep. One reported 56 order timeouts even though all orders committed. The other recorded nine image timeouts. The successful run used caffeinate -is for the test command. Keep the laptop awake and plugged in during local testing. A sleeping host cannot guarantee continuous service.
