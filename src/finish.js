const report = $('Calculate KPIs').first().json;
const selected = typeof $json.summary === 'string' && $json.mode === 'llm' && $json.summary.trim().length <= 800;
const { orderCount, netMinor, refundedOrderCount } = report.metrics;
const fallback = `The selected period includes ${orderCount} orders, ${refundedOrderCount} with refunds, and INR ${(netMinor / 100).toFixed(2)} in net sales.`;
return [{ json: {
  ...report,
  summary: selected ? $json.summary.trim() : fallback,
  summaryMode: selected ? 'llm' : $json.mode === 'offline' ? 'offline' : 'fallback',
} }];
