export interface OrderNotificationItem {
  name: string;
  sku: string;
  tier: string;
  traySize: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
  proteins: string[];
}

export interface OrderNotificationSource {
  orderId: string;
  orderNumber: string;
  placedAt: string;
  orderType: "STANDARD" | "CATERING";
  paymentMethod: "ZELLE" | "CASH_APP" | string;
  paymentPlan: "FULL_UPFRONT" | "CATERING_50_50";
  paymentStatus: string;
  installmentStatus: string;
  amountDueCents: number;
  balanceRemainingCents: number;
  customer: { fullName: string; email: string; phone: string };
  address: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  items: OrderNotificationItem[];
  merchandiseSubtotalCents: number;
  discountCents: number;
  taxCents: number;
  shippingCents: number;
  tipCents: number;
  qualifyingTotalCents: number;
  grandTotalCents: number;
  allergyInformation: string;
  specialInstructions?: string;
  staffUrl: string;
  fulfillmentActions?: {
    received: string;
    ready: string;
    shipped: string;
  };
}

export interface RenderedOrderNotification {
  subject: string;
  text: string;
  html: string;
  messageId: string;
}
const money = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    cents / 100,
  );
const escape = (value: unknown) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ]!,
  );

export function renderOrderNotification(
  source: OrderNotificationSource,
): RenderedOrderNotification {
  const plan =
    source.paymentPlan === "CATERING_50_50"
      ? `50% catering deposit due ${money(source.amountDueCents)}; remaining balance ${money(source.balanceRemainingCents)}`
      : `Full payment due ${money(source.amountDueCents)}`;
  const address = [
    source.address.line1,
    source.address.line2,
    `${source.address.city}, ${source.address.state} ${source.address.postalCode}`,
    source.address.country,
  ]
    .filter(Boolean)
    .join("\n");
  const itemText = source.items
    .map(
      (item) =>
        `- ${item.name} | ${item.tier.replaceAll("_", " ")} ${item.traySize} | Qty ${item.quantity} | ${money(item.unitPriceCents)} each | ${money(item.lineTotalCents)}${item.proteins.length ? ` | Proteins: ${item.proteins.join(", ")}` : ""}`,
    )
    .join("\n");
  const totals = [
    `Merchandise subtotal: ${money(source.merchandiseSubtotalCents)}`,
    source.discountCents ? `Discount: -${money(source.discountCents)}` : null,
    `Destination tax: ${money(source.taxCents)}`,
    `UPS frozen shipping: ${money(source.shippingCents)}`,
    `Tip: ${money(source.tipCents)}`,
    `Qualifying total: ${money(source.qualifyingTotalCents)}`,
    `Grand total: ${money(source.grandTotalCents)}`,
  ]
    .filter(Boolean)
    .join("\n");
  const text = [
    `NEW ORDER — ${source.orderNumber}`,
    `Order ID: ${source.orderId}`,
    `Placed: ${source.placedAt}`,
    `Order type: ${source.orderType}`,
    `Payment: ${source.paymentMethod} — ${source.paymentStatus}`,
    `Installment: ${source.installmentStatus} — ${plan}`,
    "",
    `Customer: ${source.customer.fullName}`,
    `Email: ${source.customer.email}`,
    `Phone: ${source.customer.phone}`,
    "Shipping address:",
    address,
    "",
    "ITEMS",
    itemText,
    "",
    "TOTALS",
    totals,
    "",
    "*** ALLERGY INFORMATION — REVIEW FIRST ***",
    source.allergyInformation,
    "",
    "Made to Your Satisfaction — Kitchen Comments",
    source.specialInstructions?.trim() || "None provided.",
    "",
    `Staff reconciliation & kitchen: ${source.staffUrl}`,
    "",
    "OWNER FULFILLMENT UPDATES",
    `Reply with: FATU ${source.orderNumber} RECEIVED`,
    `Reply with: FATU ${source.orderNumber} READY`,
    `Reply with: FATU ${source.orderNumber} SHIPPED <tracking-number>`,
    ...(source.fulfillmentActions
      ? [
          `Confirm received: ${source.fulfillmentActions.received}`,
          `Confirm ready: ${source.fulfillmentActions.ready}`,
          `Confirm shipped: ${source.fulfillmentActions.shipped}`,
        ]
      : []),
  ].join("\n");
  const rows = source.items
    .map(
      (item) =>
        `<tr><td>${escape(item.name)}<br><small>${escape(item.proteins.join(", "))}</small></td><td>${escape(item.tier.replaceAll("_", " "))} ${escape(item.traySize)}</td><td>${item.quantity}</td><td>${money(item.unitPriceCents)}</td><td>${money(item.lineTotalCents)}</td></tr>`,
    )
    .join("");
  const actionButtons = source.fulfillmentActions
    ? `<section style="margin:24px 0;padding:18px;background:#eef7f2;border:1px solid #bfd8c9"><h2 style="margin-top:0">Owner fulfillment updates</h2><p>Use a secure action below, or reply with one command shown under the buttons.</p><p><a style="display:inline-block;margin:4px;padding:10px 14px;background:#1f6b4f;color:white;text-decoration:none" href="${escape(source.fulfillmentActions.received)}">1. Order Received / Confirmed</a><a style="display:inline-block;margin:4px;padding:10px 14px;background:#b56a19;color:white;text-decoration:none" href="${escape(source.fulfillmentActions.ready)}">2. Order Completed / Ready</a><a style="display:inline-block;margin:4px;padding:10px 14px;background:#173d67;color:white;text-decoration:none" href="${escape(source.fulfillmentActions.shipped)}">3. Order Shipped</a></p><p><code>FATU ${escape(source.orderNumber)} RECEIVED</code><br><code>FATU ${escape(source.orderNumber)} READY</code><br><code>FATU ${escape(source.orderNumber)} SHIPPED &lt;tracking-number&gt;</code></p></section>`
    : "";
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#17251f;line-height:1.45"><h1 style="color:#123f32">New order — ${escape(source.orderNumber)}</h1><p><strong>Order ID:</strong> ${escape(source.orderId)}<br><strong>Placed:</strong> ${escape(source.placedAt)}<br><strong>Order type:</strong> ${escape(source.orderType)}<br><strong>Payment:</strong> ${escape(source.paymentMethod)} — ${escape(source.paymentStatus)}<br><strong>Installment:</strong> ${escape(source.installmentStatus)} — ${escape(plan)}</p><h2>Customer & shipping</h2><p><strong>${escape(source.customer.fullName)}</strong><br>${escape(source.customer.email)}<br>${escape(source.customer.phone)}</p><p>${escape(source.address.line1)}${source.address.line2 ? `<br>${escape(source.address.line2)}` : ""}<br>${escape(source.address.city)}, ${escape(source.address.state)} ${escape(source.address.postalCode)}<br>${escape(source.address.country)}</p><h2>Items</h2><table style="width:100%;border-collapse:collapse" border="1" cellpadding="8"><thead><tr><th>Dish</th><th>Tray</th><th>Qty</th><th>Unit</th><th>Line total</th></tr></thead><tbody>${rows}</tbody></table><h2>Totals</h2><table cellpadding="5"><tr><td>Merchandise subtotal</td><td>${money(source.merchandiseSubtotalCents)}</td></tr>${source.discountCents ? `<tr><td>Discount</td><td>-${money(source.discountCents)}</td></tr>` : ""}<tr><td>Destination tax</td><td>${money(source.taxCents)}</td></tr><tr><td>UPS frozen shipping</td><td>${money(source.shippingCents)}</td></tr><tr><td>Tip</td><td>${money(source.tipCents)}</td></tr><tr><td><strong>Qualifying total</strong></td><td><strong>${money(source.qualifyingTotalCents)}</strong></td></tr><tr><td><strong>Grand total</strong></td><td><strong>${money(source.grandTotalCents)}</strong></td></tr></table><section style="margin:20px 0;padding:16px;border:4px solid #a61b1b;background:#fff0f0;color:#661111"><h2 style="margin-top:0">ALLERGY INFORMATION — REVIEW FIRST</h2><p>${escape(source.allergyInformation)}</p></section><section style="padding:16px;border-left:5px solid #e8b65b;background:#fff6dd"><h2>Made to Your Satisfaction — Kitchen Comments</h2><p>${escape(source.specialInstructions?.trim() || "None provided.")}</p></section>${actionButtons}<p><a href="${escape(source.staffUrl)}">Open staff reconciliation & kitchen view</a></p></body></html>`;
  return {
    subject: `New Fatu's Kitchen order ${source.orderNumber} — ${source.paymentMethod} verification pending`,
    text,
    html,
    messageId: `<order-${source.orderId}@fatukitchens.com>`,
  };
}
