export interface CustomerStatusEmailSource {
  orderId: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  milestone: 'RECEIVED' | 'READY' | 'SHIPPED';
  trackingNumber?: string;
  orderStatusUrl: string;
}

const escape = (value: unknown) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!,
  );

export function renderCustomerStatusEmail(source: CustomerStatusEmailSource) {
  const label =
    source.milestone === 'RECEIVED'
      ? 'Order received and confirmed'
      : source.milestone === 'READY'
        ? 'Order completed and ready for shipment'
        : 'Order shipped';
  const tracking = source.trackingNumber ? `\nTracking number: ${source.trackingNumber}` : '';
  return {
    subject: `${label}: ${source.orderNumber}`,
    text: `Hello ${source.customerName},\n\n${label}.\nOrder: ${source.orderNumber}${tracking}\n\nView order status: ${source.orderStatusUrl}\n\nFatu's Kitchen`,
    html: `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#17251f;line-height:1.5"><h1 style="color:#123f32">${escape(label)}</h1><p>Hello ${escape(source.customerName)},</p><p>Your Fatu's Kitchen order <strong>${escape(source.orderNumber)}</strong> has been updated.</p>${source.trackingNumber ? `<p><strong>Tracking number:</strong> ${escape(source.trackingNumber)}</p>` : ''}<p><a href="${escape(source.orderStatusUrl)}">View order status</a></p><p>Fatu's Kitchen</p></body></html>`,
    messageId: `<order-${source.orderId}-${source.milestone.toLowerCase()}@fatukitchens.com>`,
  };
}
