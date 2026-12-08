const payload = $json.body;
const invalid = (error) => [{ json: { status: 400, error } }];
const minorUnits = value => Number.isSafeInteger(value) && value >= 0 && value <= 1_000_000_000;
const validDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

if (!payload || typeof payload !== 'object' || !validDate(payload.from) ||
    !validDate(payload.to) || payload.from > payload.to || !Array.isArray(payload.orders) ||
    payload.orders.length > 1000) {
  return invalid('Supply an inclusive YYYY-MM-DD date range and up to 1,000 order records.');
}

const seen = new Set();
let grossMinor = 0, refundedMinor = 0, orderCount = 0, refundedOrderCount = 0;
for (const order of payload.orders) {
  if (!order || typeof order.id !== 'string' || !/^DEMO-\d{1,6}$/.test(order.id) ||
      seen.has(order.id) || !validDate(order.date) ||
      !minorUnits(order.grossMinor) || !minorUnits(order.refundedMinor) ||
      order.refundedMinor > order.grossMinor) {
    return invalid('Use unique DEMO order IDs, valid dates and integer INR paise amounts.');
  }
  seen.add(order.id);
  if (order.date < payload.from || order.date > payload.to) continue;
  orderCount++;
  grossMinor += order.grossMinor;
  refundedMinor += order.refundedMinor;
  if (order.refundedMinor > 0) refundedOrderCount++;
}
const netMinor = grossMinor - refundedMinor;
const metrics = {
  currency: 'INR', orderCount, refundedOrderCount, grossMinor, refundedMinor, netMinor,
  averageNetOrderMinor: orderCount ? Math.floor((netMinor + Math.floor(orderCount / 2)) / orderCount) : null,
  refundedOrderRateBasisPoints: orderCount
    ? Math.floor((refundedOrderCount * 10_000 + Math.floor(orderCount / 2)) / orderCount)
    : null,
};
return [{ json: { status: 200, period: { from: payload.from, to: payload.to }, metrics } }];
