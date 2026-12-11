# Testing strategy

## Foundation checks

Run these commands from the SportClubX root using the verified existing Python environment and the local Node.js setup from the [README](../README.md).

```powershell
& .\.venv\Scripts\python.exe -X utf8 .\backend\manage.py check
& .\.venv\Scripts\python.exe -X utf8 .\backend\manage.py test common
& node $npmCli --prefix .\frontend run build
& node $npmCli --prefix .\frontend test
```

The Django tests exercise the health response and rejection of writes without creating test tables. Angular tests cover the foundation routes, missing-route fallback and static route data. Phase 02 design review checks links, relationship cardinalities, endpoint-model mapping, permission aliases and coverage of the twenty core journeys.

## Implementation verification plan

| Layer | Important scenarios |
| --- | --- |
| Unit and domain | Email canonicalization and duplicate races; authorization predicates for member, staff and coach contexts; membership transitions, period and DST calculations; invoice amounts, sign rules, refunds, reconciliation and no fake payment state; idempotent input comparison. |
| DRF contract | Request/response fields, safe errors, CSRF including pending and anonymous writes, 401 vs 403 defaults, object scoping, confidential projections, unauthorized related IDs, stable filter/sort/cursor handling, audit creation and per-endpoint permission mapping. |
| Identity | Verification/reset expiry and single-use, generic recovery, signup privilege rejection, invite purpose, suspended accounts, protected roles, session rotation/revocation, same-origin cookies, provider claim failures, email-link collision and approved step-up. Use synthetic provider stubs before credentialed staging. |
| Real MySQL transaction suite | Use Django `TransactionTestCase` or a harness with independent connections and deterministic barriers on a disposable SportClubX MySQL service. Race two empty-slot writes, reservation vs blackout, coach conflict, membership renewal, final place, cutoff crossing, item issue and double refund. Assert one valid result, committed matching audit/outbox and no partial writes. Test deadlock retry, bulk cancellation participant-set recheck and integrity under rollback. SQLite does not validate InnoDB locking behavior. |
| Financial consistency | Prevent negative/open-balance anomalies, duplicate receipts with different idempotency keys, overpayment, concurrent approvals/reservations and posting without verified evidence. Verify correction, refund, aging and scheduled-term reversion without editing history. |
| Angular and browser | Typed adapter failures, role-aware but backend-enforced routing, keyboard and screen-reader journeys, loading/empty/failure states, stale requests, time and money rendering, direct route refresh, responsive themes, reduced motion and pause. |
| Performance and recovery | Compare query plans on representative synthetic sizes, check list query counts, measure contention, throttle expensive queries, inspect outbox retries and rehearse backup/restore. Establish measurable latency, capacity, retention and recovery targets before deployment. |

Use synthetic data generated for the isolated environment. All schema, integrations, and security controls in the Phase 02 models require tests when implemented. Dependency, infrastructure and migration verification occur after their respective approvals. [Django transaction testing background](https://docs.djangoproject.com/en/5.2/topics/db/transactions/)

## Chrome visual and media verification

From the workspace root, build the Angular app with the README setup. Run the repository browser test with the project-local Node.js and an installed Chrome. Set `SPORTCLUBX_CHROME` to the executable path when Chrome is installed elsewhere.

```powershell
$nodePath = (Resolve-Path -LiteralPath '.tools\node_modules\node-win-x64\bin').Path
& (Join-Path $nodePath 'node.exe') .\scripts\verify-visual.cjs
```

Add `--capture` to write new Phase 04A screenshots. Earlier captures remain in the [Phase 03 gallery](PHASE_03.md). The harness serves the production build on a random loopback port and uses a separate profile under `.cache/`. It checks eight routes across the seven requested widths and one landscape viewport, section filtering, keyboard and focus behavior, theme changes and contrast, motion controls, and browser errors. The Chrome harness also checks the packaged footage. Use `--media-only` to run that subset. It verifies decoded playback and looping, keyboard and touch pause, viewport and dialog cleanup, desktop and mobile request selection, reduced-motion opt-in, a forced autoplay rejection, MP4 failover and the poster when both encodings fail. The Angular component suite also checks reduced-data behavior and visibility changes. The Chrome fixture serves byte ranges like a static media host. Its request counts describe the local test, not production latency or CDN performance.
