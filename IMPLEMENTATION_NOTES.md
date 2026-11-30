# Confirmed Rules, Remaining Conflicts & Operational Meaning

## Confirmed configuration

1. All 16 dishes support Mixed Meat and Seafood tray tiers.
2. Mixed Meat Full is $230; Mixed Meat Half is $120; Seafood Full is $280; Seafood Half is $150.
3. Any cart containing a half tray requires at least two half-tray units. Quantity two of the same dish is allowed; a full tray plus one half tray does not satisfy the rule.
4. Frozen UPS shipping is $50 once per order and counts toward the $160 qualifying minimum.
5. Potato Greens requires staff availability approval before cart or payment.
6. Fried Rice is a tray-catalog product and can later receive optional side/add-on SKUs.
7. Allergy information is required. Optional “Made to Your Satisfaction” comments, shipping notes, and holiday requests are open fields and print on kitchen tickets.
8. Manual payments do not reserve inventory or kitchen capacity until verified.
9. All 16 dishes have live public-reference culinary profiles and approximate nutrition ranges; the estimate disclaimer is mandatory and non-blocking.

## Tuesday cutoff interpretation

The project already requires 48 hours of standard preparation. The weekly cutoff is therefore locked at **Sunday at 12:00 PM America/Chicago** for Tuesday shipment. The holiday toggle may apply an earlier cutoff, blackout, or replacement date without changing the standard weekly rule.

Holiday blackout dates, earlier holiday cutoffs, and replacement ship dates are configurable. Customer holiday requests are recorded and printed, but never constitute a delivery guarantee.

## Manual-payment rules

- **Unclaimed pending order:** Expires four hours after creation. No inventory/capacity is held. Cart and audit history remain recoverable.
- **Payment claim submitted:** Customer submits the transaction reference before expiration. Staff receives up to 24 hours to verify the business account; capacity remains unreserved until verified.
- **Late payment:** Funds received after expiration create a staff reconciliation case. They do not automatically reactivate or queue the order.
- **Underpayment:** Status becomes `UNDERPAID_PENDING_RESOLUTION`. Customer is notified of the balance; no capacity or kitchen ticket is created.
- **Exact payment:** Status becomes `CONFIRMED`; the green badge, capacity reservation, queue publication, printing, and confirmation message follow.
- **Overpayment:** Required amount may confirm the order, while the excess becomes a tracked case for refund or owner-authorized documented credit.

## Public ingredient/allergen baseline

Public recipes show that Liberian dishes commonly vary by household and available proteins. The package therefore records likely ingredients and signals, never a final Fatu's Kitchen label. All nine U.S. major allergens are explicitly reviewable for every dish: milk, egg, fish, crustacean shellfish, tree nuts, peanuts, wheat, soy, and sesame.

Fish/smoked-fish selections automatically contribute a fish signal. Shrimp/crab selections contribute a crustacean-shellfish signal. Bouillon, seasonings, soy sauce, thickeners, oils, shared utensils, and cross-contact remain mandatory verification points.

## Public culinary and nutrition guidance

- Product descriptions, common protein pairings and flavor profiles are public-reference baselines, not disclosures of Fatu's proprietary recipes.
- Calories, protein, carbohydrate, fat, fiber and sodium are displayed as ranges for approximately one cup prepared.
- Separate rice, fufu, dumboy and other sides are excluded unless specifically stated.
- Estimates are not laboratory-tested, are not a Nutrition Facts label and are not intended for medical diet planning.
- Actual values may change materially with protein selection, palm oil, stock/bouillon, optional ingredients, serving density and kitchen preparation.

## “Made to Your Satisfaction” comments

- Customers may request heat level, seasoning, texture, sauce handling or other preparation preferences.
- The optional comment is stored in `order_customer_inputs.special_instructions`, published to BullMQ under `customerPreferences.specialInstructions`, and printed under a kitchen-review heading.
- Required allergy information remains in `allergy_input`, carries critical queue priority and prints before optional comments.
- The kitchen makes reasonable efforts, but requests are not guaranteed when they conflict with food safety, recipe integrity, ingredient availability, carrier timing or the selected price.

## Non-blocking operational refinements

- The supplied 120-fluid-ounce pan is locked to Full Tray. Half Tray is proportionally configured at 60 fluid ounces and 5.25 in × 8.13 in × 2.56 in until the kitchen enters measured half-pan dimensions.
- Serving counts and net filled weights remain pending.
- `Chicken Gravy`, `Goat Pepper Soup`, and `Hen Stew` support Seafood by owner override; labels remain admin-editable if customer feedback shows confusion.
- Mixed Meats composition, protein quantities, substitutions, and upgrade charges remain pending.
- Heat-level choices, included sides, and add-on prices remain pending.
- Multi-box thresholds are not yet supplied, so $50 remains the only automatic charge and potential oversized orders are merely flaggable.
- Shipping taxability remains destination-tax-engine controlled.
- Zelle/Cash App QR images and a verified Cash App payment URL remain optional, non-blocking additions.
- Public baselines are live, editable defaults. Operations must continuously improve them with exact kitchen recipes, packaged-ingredient labels, and cross-contact declarations, but this does not deactivate products.

## Potato Greens workflow

- Display `Check availability first` while unavailable.
- Customer requests the desired tier, tray size, quantity, and target ship date.
- Staff issues a cart-specific, expiring approval.
- Only then may Potato Greens enter the cart.
- All other minimum, half-tray, address, shipping, and payment rules still apply.
