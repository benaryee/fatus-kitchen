# Chef Fatu Owner Preview — 20-minute Walkthrough

## Before the call

1. Confirm `preview.fatukitchens.com` is behind Basic Auth and displays the yellow **OWNER PREVIEW — TEST MODE** banner.
2. Confirm preview uses `fatu_kitchen_preview`, Redis DB/instance `1`, preview-prefixed queue names, sandbox keys, `PREVIEW_DEMO_PAYMENT_ENABLED=true`, and `PRINT_DISPATCH_ENABLED=false`.
3. Apply the core schema to the empty preview database, then migrations `002` through `009`; run the catalog sync and preflight.
4. Start preview API, worker, storefront, and proxy. Confirm `/health`, API logs, worker logs, and kitchen dashboard access.
5. Reset only preview demo data if needed. Never point cleanup tools at the production database.

## Live walkthrough

1. **Enter the protected preview.** Open `https://preview.fatukitchens.com`, sign in with the temporary preview password, and point out the persistent no-charge banner.
2. **Browse the catalog.** Show all 16 dishes and the four active variants per dish: Mixed Meat Full $230, Mixed Meat Half $120, Seafood Full $280, and Seafood Half $150.
3. **Show safety and product detail.** Open ingredient, approximate nutrition, allergen, protein, and tray details. Show the special Potato Greens availability notice.
4. **Demonstrate cart validation.** Add one half tray and show the two-half-tray rule. Add a second half tray. Show the $160 progress calculation including the $50 shipping baseline, destination tax, and optional tip.
5. **Complete test checkout.** Enter a contiguous-U.S. street address, `NONE` or the demonstration allergy, and a comment such as “Medium heat, light seasoning, sauce separate if possible.” Explain the Sunday noon Central cutoff for Tuesday UPS dispatch.
6. **Place the order.** Click **Place test order — no charge**. Verify the green preview confirmation and record the `FKP-...` order number. Confirm aloud that no card was charged.
7. **Open the kitchen demo.** Navigate to **Kitchen demo**, enter the preview staff key, refresh after several seconds, and locate the order.
8. **Review operational detail.** Point out the prominent allergy warning, “Made to Your Satisfaction” comment, ship date, Letter/A4 ticket, 4×6 label, and packing-slip records.
9. **Advance workflow.** Move the demo order through Preparing → Ready → Dispatched → Completed. Demonstrate print retry only with dry-run printing enabled.
10. **Test fast reorder.** Open **My order**, retrieve the completed sample order, and click **Reorder Last Order**. Confirm current pricing and checkout rules are recalculated rather than copied from the old receipt.
11. **Submit owner feedback.** Open `https://preview.fatukitchens.com/owner-review?release=v1.7.1`, record what should remain/change/be added, set a priority and launch recommendation, and save the returned feedback reference.
12. **Capture owner authorization.** Resolve all launch blockers and record Chef Fatu’s written go/no-go decision. A preview approval does not activate live gateway keys by itself.

## After the call

- Rotate the temporary Basic Auth and staff keys if they were screen-shared.
- Save defects with owner, severity, and retest date.
- Keep preview data isolated or reset it after sign-off.
- Leave production payment and print dispatch disabled until the cutover checklist reaches its explicit activation steps.
