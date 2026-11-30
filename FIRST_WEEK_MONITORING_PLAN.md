# First-Week Production Monitoring Plan

## Launch day: every 30 minutes for first 4 hours

- HTTPS availability, certificate, error rate, API latency, CPU, memory, disk, PostgreSQL connections, and Redis health.
- Stripe/PayPal webhook failures, signature failures, duplicates, and processing latency.
- Unpublished outbox rows, BullMQ failed/stalled jobs, kitchen queue age, and print failures.
- Pending/underpaid manual payments; confirm they hold no inventory or capacity.
- Tax-provider and address-rejection errors, checkout abandonment, and $160 minimum enforcement.
- Confirm every paid order produces one confirmation, one kitchen record, and the required print jobs.

Run:

```bash
./scripts/production-readiness-audit.sh
docker compose -p fatu-production --env-file .env.production -f docker-compose.production.yml logs --since=30m api-production worker-production caddy-production
```

## Days 2–7: morning and evening

- Review failed webhooks, unresolved outbox events, queue latency, print failures/retries, disk use, backup completion, and security alerts.
- Reconcile gateway totals and Zelle/Cash App business-account receipts against confirmed orders.
- Review refunds/cancellations: automatic within 30 minutes, staff-assisted through 24 hours, exception-only afterward.
- Review allergy alerts and customer comments for every production ticket.
- Review Potato Greens status and holiday blackout controls before accepting affected orders.
- Check shipment roster and UPS labels against Tuesday dispatch capacity.

## Sunday cutoff control

At **11:30 AM Central Time every Sunday**, review paid/verified orders, kitchen capacity, addresses, allergy flags, packaging materials, and Potato Greens availability. At **12:00 PM `America/Chicago`**, the Tuesday dispatch window closes. Orders after that point roll to the following eligible Tuesday unless a documented staff rush exception is accepted; customer comments do not override operational approval.

## Blocking alert thresholds

| Metric | Warning | Launch incident |
|---|---:|---:|
| Webhook processing failures | any in 15 minutes | 2+ or any paid order unconfirmed |
| Unpublished outbox oldest age | 2 minutes | 10 minutes |
| Failed/stalled kitchen jobs | 1 | 2+ or oldest >10 minutes |
| Print failure rate | >2% | any allergy ticket missing/unreadable |
| API 5xx rate | >1% for 5 minutes | >5% for 5 minutes |
| Disk usage | 70% | 85% |
| Backup | late | failed/missing |

For a payment/queue incident, stop public promotion, preserve logs and audit records, avoid manual database edits, and reconcile every affected order before resuming.
