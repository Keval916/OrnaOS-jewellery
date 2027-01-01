# Mission 1 — first safety batch (2027-01-01)

This branch is a review candidate, not a production-readiness certification. No existing data is rewritten by this patch. Deploy database migrations only as a separately reviewed release step; automatic migrations were removed from the Vercel build. Do not test mutation endpoints against real tenants.

## Acceptance gates before merge

- Seed endpoint: test production and staging denial, development with no opt-in denial, explicitly isolated development database opt-in; verify no existing customer data changes.
- Tenant/module isolation: two isolated companies, retail-only/factory-only/combined users and manager/owner/worker permissions; journal, memos, transfers, e-invoice and SmartWeigh endpoints must deny unauthorized reads and writes, including guessed IDs.
- Sales: sell the same SKU on two invoice lines, verify aggregate stock movement and separate ledger entries; concurrent sale of last unit must succeed once; simultaneous returns cannot exceed invoice refund total or sold unit quantity; failed transactions must roll back all writes.
- Ledger: retry exact payload without an extra ledger row; conflicting/cross-tenant key must fail without exposing stored data; concurrent karigar updates must retain both increments; roll back on invalid account reference. Reconcile historical ledger balances independently before migration.
- Section 7: invalid transitions rejected; competing approve/reject requests allow only one transition. Maker/checker identity and approval UI require further work.
- Movement: reversal requires matching independently approved request; generic reversal action rejected. End-to-end approval creation, consumption, and legacy journal integration are not delivered by this batch.
- Transfer: cross-tenant/inactive branch, invalid weight and duplicate receipt tests; cancellation is blocked until compensating stock movement is designed. Branch-level inventory postings and dispatch/receipt reconciliation are NOT yet implemented.
- E-invoice: manually supplied IRN/ack/e-way bill must remain unverified; existing historical signed records are locked pending reconciliation; verify official schema and real GSP sandbox before claiming statutory acceptance.
- SmartWeigh: reject invalid, unstable, overloaded and non-finite weights; enforce same-tenant station/device and module; capture and audit atomically; duplicate key mismatch rejected; tag requires matching captured showroom/operator measurement; test simultaneous tag requests. Browser readings are operator-confirmed, not attested. Historical hardware-labelled records and real device calibration, trusted bridge identity, XRF, thermal printing, linked workflows and printer acknowledgement require separate validation.
- Test migration from supported legacy formats and restore backed-up staging snapshots; reconcile opening stock, fine-metal weight, outstanding karigar balances and books; do not proceed if any mismatch.
- Run full build and functional browser regression with a throwaway PostgreSQL database, automated multi-user tests, and manual hardware acceptance. No production merge based only on unit tests.
- Remaining commercial scope: dedicated customer data migration, offline sync, backup and restore, deployment security, support/licensing, AI approval and privacy controls, advanced CAD manufacturing validation, end-to-end production/retail movement integration and competitor feature completion.

Local commands: `npm ci`, `npx prisma generate`, `npm run test:mission`, `npm run typecheck`. Use a disposable DB for integration tests only.
