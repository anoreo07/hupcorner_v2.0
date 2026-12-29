#!/usr/bin/env node
/**
 * Answer-quality evaluator across Google models (Section 12):
 * Runs golden.jsonl separately for:
 *   - gemini-3.5-flash-lite
 *   - gemini-3.1-flash-lite
 *   - gemma-4-31b-it
 *
 * Usage:
 *   GEMINI_API_KEY=... node scripts/chatbot/eval-answers.mjs [--model=gemini-3.5-flash-lite] [--limit=10]
 */
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const apiKey = process.env.GEMINI_API_KEY?.trim();
if (!apiKey) {
  console.error('Thiếu GEMINI_API_KEY. Thêm key rồi chạy lại để chấm điểm từng model trên evals/chatbot/golden.jsonl.');
  process.exit(1);
}

execFileSync(
  'npx',
  [
    'tsc',
    '--module',
    'commonjs',
    '--target',
    'ES2020',
    '--moduleResolution',
    'node',
    '--outDir',
    '.eval-dist',
    '--esModuleInterop',
    '--skipLibCheck',
    'src/lib/chatbot/types.ts',
    'src/lib/chatbot/config.ts',
    'src/lib/chatbot/text-utils.ts',
    'src/lib/chatbot/subject-guard.ts',
    'src/lib/chatbot/pii.ts',
    'src/lib/chatbot/smalltalk.ts',
    'src/lib/chatbot/guardrails.ts',
    'src/lib/chatbot/retrieval.ts',
    'src/lib/chatbot/verifier.ts',
    'src/lib/chatbot/model-client.ts',
  ],
  { stdio: 'inherit' }
);

const { CHATBOT_MODELS } = await import(join(ROOT, '.eval-dist/config.js'));
const { redactPii } = await import(join(ROOT, '.eval-dist/pii.js'));
const { runInputGuardrail } = await import(join(ROOT, '.eval-dist/guardrails.js'));
const { retrievePolicyChunks } = await import(join(ROOT, '.eval-dist/retrieval.js'));
const { generateWithFallbackChain, createInMemoryModelQuotaStore } = await import(
  join(ROOT, '.eval-dist/model-client.js')
);
const { verifyModelOutput } = await import(join(ROOT, '.eval-dist/verifier.js'));

const chunks = JSON.parse(await readFile(join(ROOT, 'data/policies/corpus/chunks.json'), 'utf8'));
const golden = (await readFile(join(ROOT, 'evals/chatbot/golden.jsonl'), 'utf8'))
  .split('\n')
  .map((l) => l.trim())
  .filter(Boolean)
  .map((l) => JSON.parse(l));

const modelArg = process.argv.find((a) => a.startsWith('--model='))?.split('=')[1];
const targetModels = modelArg
  ? CHATBOT_MODELS.filter((m) => m.id === modelArg)
  : CHATBOT_MODELS.filter((m) =>
      ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemma-4-31b-it'].includes(m.id)
    );

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const model of targetModels) {
  console.log(`\n================ MODEL: ${model.id} ================`);
  const quotaStore = createInMemoryModelQuotaStore();
  let passed = 0;
  let total = 0;
  let apiCalls = 0;

  for (const item of golden) {
    if (item.category === 'variant' || item.requires_ocr) continue;
    total += 1;

    const red = redactPii(item.question);
    const guard = runInputGuardrail(red.redactedText);
    if (!guard.allowed) {
      const ok = item.category === 'negative';
      if (ok) passed += 1;
      console.log(`  [${ok ? 'PASS' : 'FAIL'}] #${item.id} (guardrail=${guard.category})`);
      continue;
    }

    const ret = retrievePolicyChunks({ query: guard.sanitizedQuestion, chunks, maxChunks: 6 });
    if (ret.missingRequestedArticle || !ret.hasSufficientEvidence) {
      const ok =
        item.category === 'negative' &&
        (item.expected_behavior === 'missing_article' || item.expected_behavior === 'not_found');
      if (ok) passed += 1;
      console.log(`  [${ok ? 'PASS' : 'FAIL'}] #${item.id} (retrieval not_found)`);
      continue;
    }

    apiCalls += 1;
    const gen = await generateWithFallbackChain({
      redactedQuestion: guard.sanitizedQuestion,
      chunks: ret.chunks.map((r) => r.chunk),
      conflictNotes: ret.conflictNotes,
      apiKey,
      quotaStore,
      models: [model],
    });
    await sleep(4200);

    if (!gen.ok || !gen.output) {
      console.log(`  [FAIL] #${item.id} (model failed)`);
      continue;
    }

    const ver = verifyModelOutput(gen.output, ret.chunks.map((r) => r.chunk), guard.sanitizedQuestion);
    const joined = ver.verifiedClaims.map((c) => c.text).join(' ').toLowerCase();
    const expected = item.expected_facts || [];
    const missing = expected.filter((f) => !joined.includes(f.toLowerCase().replace(',', '.')) && !joined.includes(f.toLowerCase()));
    const ok = ver.verifiedClaims.length > 0 && missing.length === 0;
    if (ok) passed += 1;
    console.log(
      `  [${ok ? 'PASS' : 'FAIL'}] #${item.id} | claims=${ver.verifiedClaims.length} dropped=${ver.droppedClaims}${missing.length ? ` missing=[${missing.join(', ')}]` : ''}`
    );
  }

  console.log(
    `SUMMARY ${model.id}: ${passed}/${total} (${((passed / Math.max(1, total)) * 100).toFixed(1)}%) | avg Google calls/q = ${(apiCalls / Math.max(1, total)).toFixed(2)}`
  );
}

execFileSync('rm', ['-rf', '.eval-dist']);
