# Chef Fatu Production Go-Live Authorization

Release: **Fatu Kitchen Launch Cutover v1.8.0**  
Production URL: **https://fatukitchens.com**  
Cutover date/time: ____________________ Central Time

## Blocking confirmation

- [ ] Real VPS public IP is recorded and is not a GoDaddy parking address.
- [ ] `fatukitchens.com` resolves to the real VPS; `www` redirects to the apex.
- [ ] SSL certificate is valid for both names and `/health` succeeds.
- [ ] Production PostgreSQL, Redis, secrets, volumes, and queues are separated from preview.
- [ ] Preview synthetic payment paths are disabled; live Stripe/PayPal signature tests passed.
- [ ] One controlled live payment passed idempotency, reservation, kitchen queue, and audit checks.
- [ ] Zelle and Cash App reconciliation passed with no pre-verification reservation.
- [ ] Letter/A4 production ticket, 4×6 label, and packing slip passed physical inspection.
- [ ] Allergy alert prints before “Made to Your Satisfaction” comments.
- [ ] Locked catalog contains 16 dishes and 64 active variants with unchanged prices.
- [ ] $160 inclusive minimum, $50 shipping, half-tray two-item rule, Potato Greens availability control, and contiguous-US restrictions passed.
- [ ] Tuesday UPS shipment and Sunday 12:00 PM `America/Chicago` cutoff passed.
- [ ] Current backup completed and restore procedure owner is assigned.
- [ ] Staff roles, kitchen dashboard access, cancellation handling, and incident contacts were tested.

## Authorization

I authorize Fatu Kitchen to accept production orders under the locked rules recorded in release v1.8.0.

Chef/Owner: **Fatu Rimbert**  
Signature: __________________________  Date/time: __________________

Technical cutover lead: __________________________  
Signature: __________________________  Date/time: __________________

Decision: **GO / NO-GO**  Notes: ____________________________________________
