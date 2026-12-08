import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { summarize } from '../src/provider.mjs';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const workflow = read('../workflows/business-reporting.json');
const fixture = read('../samples/orders.json');
const execute = new Function('$json', workflow.nodes.find(node => node.name === 'Calculate KPIs').parameters.jsCode);
const calculate = body => execute({ body })[0].json;

test('inclusive date range, paise arithmetic, and basis points', () => {
  assert.deepEqual(calculate(fixture).metrics, {
    currency: 'INR', orderCount: 3, refundedOrderCount: 2, grossMinor: 289900,
    refundedMinor: 70000, netMinor: 219900, averageNetOrderMinor: 73300, refundedOrderRateBasisPoints: 6667,
  });
});

test('zero denominator returns null', () => {
  const { metrics } = calculate({ ...fixture, orders: [] });
  assert.equal(metrics.orderCount, 0);
  assert.equal(metrics.averageNetOrderMinor, null);
  assert.equal(metrics.refundedOrderRateBasisPoints, null);
});

test('duplicate IDs, invalid dates, fractional values and excess refunds are errors', () => {
  for (const order of [fixture.orders[1], { ...fixture.orders[0], grossMinor: 2.5 },
    { ...fixture.orders[0], grossMinor: 1, refundedMinor: 2 }, { ...fixture.orders[0], date: '2026-02-30' }]) {
    assert.equal(calculate({ ...fixture, orders: [order, fixture.orders[1]] }).status, 400);
  }
});

test('offline mode never calls the provider', async () => {
  assert.deepEqual(await summarize({}, {}, () => assert.fail('Unexpected API call')), { mode: 'offline' });
});

test('mocked provider receives numeric aggregate fields only', async () => {
  const metrics = { ...calculate(fixture).metrics, privateValue: 'omit this' };
  const result = await summarize(metrics, { LLM_ENABLED: 'true', LLM_API_KEY: 'fixture' }, async (url, options) => {
    assert.equal(url, 'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(JSON.parse(JSON.parse(options.body).messages[1].content).privateValue, undefined);
    return Response.json({ choices: [{ message: { content: 'Some orders had refunds.' } }] });
  });
  assert.deepEqual(result, { mode: 'llm', summary: 'Some orders had refunds.' });
});
