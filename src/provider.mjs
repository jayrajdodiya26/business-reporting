import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const numericFields = ['orderCount', 'refundedOrderCount', 'grossMinor', 'refundedMinor', 'netMinor',
  'averageNetOrderMinor', 'refundedOrderRateBasisPoints'];

export async function summarize(metrics, env = process.env, request = fetch) {
  if (env.LLM_ENABLED !== 'true') return { mode: 'offline' };
  try {
    const base = new URL(env.LLM_BASE_URL || 'https://api.groq.com/openai/v1');
    if (base.protocol !== 'https:' || base.username || base.password || !env.LLM_API_KEY) {
      return { mode: 'fallback' };
    }
    const facts = {};
    for (const field of numericFields) {
      const value = metrics?.[field];
      if (value !== null && (!Number.isSafeInteger(value) || value < 0)) return { mode: 'fallback' };
      facts[field] = value;
    }
    const response = await request(base.href.replace(/\/$/, '') + '/chat/completions', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
      headers: { authorization: `Bearer ${env.LLM_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: env.LLM_MODEL || 'openai/gpt-oss-20b',
        messages: [
          { role: 'system', content: 'Write one short narrative about this synthetic commerce report. Amounts are in INR paise. Describe what the facts show without restating exact amounts or counts, inventing trends, or giving advice. Return plain text.' },
          { role: 'user', content: JSON.stringify(facts) },
        ],
        max_completion_tokens: 400,
      }),
    });
    if (!response.ok) return { mode: 'fallback' };
    const summary = (await response.json()).choices?.[0]?.message?.content;
    return typeof summary === 'string' && summary.trim() && summary.length <= 800
      ? { mode: 'llm', summary: summary.trim() } : { mode: 'fallback' };
  } catch {
    return { mode: 'fallback' };
  }
}

export function createProvider() {
  return createServer(async (req, res) => {
    if (req.url !== '/summarize' || req.method !== 'POST') {
      res.writeHead(404).end();
      return;
    }
    let raw = '', result = { mode: 'fallback' };
    try {
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 4096) throw new Error('Payload too big');
      }
      result = await summarize(JSON.parse(raw));
    } catch {
      // Missing or malformed adapter input uses the workflow fallback.
    }
    if (!res.destroyed) res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(result));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createProvider().listen(8080, '0.0.0.0');
}
