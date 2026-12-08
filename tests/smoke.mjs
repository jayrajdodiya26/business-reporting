import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const endpoint = process.argv[2] || 'http://localhost:5683/webhook/business-report';
const fixture = JSON.parse(await readFile(new URL('../samples/orders.json', import.meta.url)));
async function report(body) {
  const response = await fetch(endpoint, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(10000),
  });
  return { status: response.status, payload: await response.json() };
}
const success = await report(fixture);
assert.equal(success.status, 200, JSON.stringify(success));
assert.equal(success.payload.metrics.netMinor, 219900);
assert.equal(success.payload.metrics.refundedOrderRateBasisPoints, 6667);
assert.equal(success.payload.summaryMode, 'offline');
assert.match(success.payload.summary, /2199\.00/);
assert.equal((await report({ ...fixture, from: '2026-02-30' })).status, 400);
console.log('Live n8n report, deterministic KPIs, offline summary and validation passed.');
