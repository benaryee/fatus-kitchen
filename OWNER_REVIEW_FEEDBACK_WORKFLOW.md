# Fatu’s Kitchen Owner Preview & Feedback Workflow

## Shareable preview links

Use the protected preview site, never the production domain, while changes are still being collected:

- Storefront review: `https://preview.fatukitchens.com/?release=v1.7.1`
- Owner feedback form: `https://preview.fatukitchens.com/owner-review?release=v1.7.1`
- Kitchen dashboard review: `https://preview.fatukitchens.com/kitchen?release=v1.7.1`

The preview remains protected by the Caddy/Nginx owner-preview password. Send the password separately from the link and rotate it after the review. The yellow banner confirms that test orders create no real charge and remain in the isolated preview database.

## Shareable message to Chef Fatu

> Chef Fatu, your private Fatu’s Kitchen website preview is ready for review. Please open `https://preview.fatukitchens.com/?release=v1.7.1` using the preview password provided separately. You can review all 16 dishes, build a cart, place a no-charge test order, check the kitchen workflow, and test “Reorder Last Order” after completing the sample order. When finished, please submit your comments at `https://preview.fatukitchens.com/owner-review?release=v1.7.1`. Tell us what should stay, what should change, what should be added, and whether any issue must block launch.

## Review sequence

1. Browse all 16 dishes and all four tray options.
2. Test the half-tray rule, $160 progress calculation, Potato Greens notice, shipping address, allergy field, and kitchen comments.
3. Place a no-charge preview order and confirm its ticket in the kitchen dashboard.
4. Move the test order to `COMPLETED`.
5. Open **My order**, retrieve it as a guest or use a customer session, and click **Reorder Last Order**.
6. Confirm the rebuilt cart displays current catalog pricing and reruns Potato Greens, half-tray, address, tax, $50 shipping, tip, and $160 minimum checks.
7. Open **Owner feedback** and submit the structured review.

## Feedback handling

- Submissions are stored only in `owner_preview_feedback` in the preview database.
- Preview staff can view feedback cards from the kitchen dashboard using the preview staff key.
- `LAUNCH_BLOCKER` entries appear with a red warning border.
- Each submission receives a reference UUID for discussion and tracking.
- Development staff should classify each item as reviewed, planned, completed, or declined before final launch authorization. Migration `009` intentionally does not auto-publish changes.

## Security and privacy

- Do not share the preview password in the same message as the URL.
- Do not enter live card information; the preview uses synthetic no-charge promotion.
- Do not include private personal phone numbers or payment credentials in feedback.
- Keep preview PostgreSQL and Redis isolated from production.
