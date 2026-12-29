#!/usr/bin/env node
/**
 * One-shot verification script for all 4 Google chat models + gemini-embedding-2 (Section 6).
 * Run once after adding GEMINI_API_KEY to verify live model IDs, JSON schema support, and thinkingConfig.
 * Usage: GEMINI_API_KEY=... node scripts/chatbot/verify-models.mjs
 */

const apiKey = process.env.GEMINI_API_KEY?.trim();
if (!apiKey) {
  console.error('Thiếu GEMINI_API_KEY. Hãy đặt GEMINI_API_KEY trong môi trường rồi chạy lại.');
  process.exit(1);
}

const MODELS = [
  { id: 'gemini-3.5-flash-lite', jsonSchema: true, thinking: true },
  { id: 'gemini-3.1-flash-lite', jsonSchema: true, thinking: true },
  { id: 'gemma-4-31b-it', jsonSchema: false, thinking: false },
  { id: 'gemma-4-26b-a4b-it', jsonSchema: false, thinking: false },
];

for (const m of MODELS) {
  const genCfg = { temperature: 0, maxOutputTokens: 128 };
  if (m.jsonSchema) {
    genCfg.responseMimeType = 'application/json';
    genCfg.responseSchema = {
      type: 'OBJECT',
      properties: { ok: { type: 'BOOLEAN' }, note: { type: 'STRING' } },
      required: ['ok', 'note'],
    };
  }
  if (m.thinking) {
    genCfg.thinkingConfig = { thinkingLevel: 'LOW', includeThoughts: false };
  }
  const t0 = Date.now();
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m.id)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: 'Trả lời ngắn: ok=true, note="ready"' }] }],
        generationConfig: genCfg,
      }),
      signal: AbortSignal.timeout(15000),
    }
  );
  const json = await res.json().catch(() => ({}));
  const text = (json?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
  console.log(
    `[${res.ok ? 'PASS' : 'FAIL'}] ${m.id} | HTTP ${res.status} | ${Date.now() - t0}ms |`,
    res.ok ? text.slice(0, 120) : json?.error?.message || 'error'
  );
}

// Verify gemini-embedding-2 (768 dims)
const t0 = Date.now();
const eRes = await fetch(
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2:embedContent',
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      model: 'models/gemini-embedding-2',
      content: { parts: [{ text: 'task: question answering | query: hạn đóng học phí' }] },
      outputDimensionality: 768,
    }),
    signal: AbortSignal.timeout(15000),
  }
);
const eJson = await eRes.json().catch(() => ({}));
console.log(
  `[${eRes.ok ? 'PASS' : 'FAIL'}] gemini-embedding-2 | HTTP ${eRes.status} | ${Date.now() - t0}ms | dims=${eJson?.embedding?.values?.length ?? 0}`
);
