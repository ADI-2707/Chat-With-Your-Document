import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { closeDb, createEphemeralUser, deleteEphemeralUser } from '../apps/api/src/db/client.js';
import { uploadDocument } from '../apps/api/src/documents/service.js';
import { claimNextJob, completeJob } from '../apps/api/src/ingest/jobs.js';
import { processIngestionJob } from '../apps/api/src/ingest/pipeline.js';
import { verifyGeneratedAnswer } from '../apps/api/src/rag/citations.js';
import { evaluateEvidenceGate } from '../apps/api/src/rag/gate.js';
import { buildFallbackPassagesText, streamLlmAnswer } from '../apps/api/src/rag/generate.js';
import { buildRagPrompt } from '../apps/api/src/rag/prompt.js';
import { rerankCandidates, type RerankedCandidate } from '../apps/api/src/rag/rerank.js';
import { buildRetrievalQuery, retrieveCandidates } from '../apps/api/src/rag/retrieve.js';
import { getConfig } from '../apps/api/src/config.js';
import { FIXTURES_OUT_DIR, generateAllFixtures } from '../apps/api/test/fixtures/generate.js';

interface EvalQuestion {
  id: string;
  doc: string;
  question: string;
  previousQuestion?: string;
  answerable: boolean;
  expectPages?: number[];
  expectHeading?: string;
  mustContain?: string[];
}

interface QuestionRunOutcome {
  item: EvalQuestion;
  bestScore: number;
  recallHit: boolean;
  refused: boolean;
  correct: boolean;
  uncitedFactual: boolean;
  latencyMs: number;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) {
    return 0;
  }
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p));
  return Math.round(sorted[idx] ?? 0);
}

function matchesExpectedLocation(item: EvalQuestion, candidates: RerankedCandidate[]): boolean {
  if (!item.answerable) {
    return false;
  }
  return candidates.some((c) => {
    if (item.expectPages && item.expectPages.length > 0) {
      const from = c.pageFrom ?? -1;
      const to = c.pageTo ?? from;
      if (item.expectPages.some((p) => p >= from && p <= to)) {
        return true;
      }
    }
    if (item.expectHeading) {
      if (c.headingPath.toLowerCase().includes(item.expectHeading.toLowerCase())) {
        return true;
      }
    }
    return false;
  });
}

async function runEval(): Promise<void> {
  const config = getConfig();
  await generateAllFixtures();

  const questionsRaw = await readFile(resolve(process.cwd(), 'eval/questions.json'), 'utf8');
  const questions = JSON.parse(questionsRaw) as EvalQuestion[];

  const evalUser = await createEphemeralUser(`eval-${randomUUID()}@example.test`);

  try {
    const fixtureFiles = ['policy_v2.pdf', 'contract.docx', 'notes.md', 'injection.pdf'];
    for (const fileName of fixtureFiles) {
      const bytes = await readFile(resolve(FIXTURES_OUT_DIR, fileName));
      await uploadDocument({
        userId: evalUser.id,
        buffer: bytes,
        originalName: fileName,
        mode: 'new_document',
      });
      const job = await claimNextJob();
      if (job) {
        await processIngestionJob(job);
        await completeJob(job.id);
      }
    }

    const useRealLlm = Boolean(config.LLM_API_KEY) || config.LLM_PROVIDER === 'ollama';
    const outcomes: QuestionRunOutcome[] = [];
    const rawScoredMap = new Map<string, { item: EvalQuestion; scored: RerankedCandidate[] }>();

    for (const item of questions) {
      const t0 = performance.now();
      const retrievalQuery = buildRetrievalQuery(item.question, item.previousQuestion);
      const retrieved = await retrieveCandidates({
        userId: evalUser.id,
        query: retrievalQuery,
      });

      const scored = await rerankCandidates(retrievalQuery, retrieved.candidates);
      rawScoredMap.set(item.id, { item, scored });

      const gate = evaluateEvidenceGate({
        hasReadyDocuments: retrieved.hasReadyDocuments,
        scoredCandidates: scored,
      });

      const topSelected = gate.pass ? gate.selected : scored.slice(0, config.RAG_TOP_K);
      const recallHit = matchesExpectedLocation(item, topSelected);

      if (!gate.pass) {
        outcomes.push({
          item,
          bestScore: gate.bestScore,
          recallHit,
          refused: true,
          correct: false,
          uncitedFactual: false,
          latencyMs: performance.now() - t0,
        });
        continue;
      }

      const prompt = await buildRagPrompt({
        question: item.question,
        candidates: gate.selected,
      });

      let rawText: string;
      let initialMode: 'answer' | 'fallback_passages';

      if (useRealLlm) {
        const gen = await streamLlmAnswer({
          messages: prompt.messages,
          sources: prompt.includedSources,
          onToken: () => {},
        });
        rawText = gen.text;
        initialMode = gen.mode;
      } else {
        rawText = buildFallbackPassagesText(prompt.includedSources);
        initialMode = 'fallback_passages';
      }

      const verified = verifyGeneratedAnswer({
        rawText,
        sources: prompt.includedSources,
        initialMode,
      });

      const refused = verified.kind === 'not_found';
      const uncitedFactual =
        verified.kind === 'answer' &&
        verified.citations.length === 0 &&
        verified.content.trim().length > 0;

      const mustContain = item.mustContain ?? [];
      const containsAll = mustContain.every((needle) =>
        verified.content.toLowerCase().includes(needle.toLowerCase()),
      );
      const correct = !refused && containsAll && verified.citations.length >= 1;

      outcomes.push({
        item,
        bestScore: gate.bestScore,
        recallHit,
        refused,
        correct,
        uncitedFactual,
        latencyMs: performance.now() - t0,
      });
    }

    const answerable = outcomes.filter((o) => o.item.answerable);
    const unanswerable = outcomes.filter((o) => !o.item.answerable);

    const recallRate = Math.round(
      (answerable.filter((o) => o.recallHit).length / answerable.length) * 100,
    );
    const correctnessRate = Math.round(
      (answerable.filter((o) => o.correct).length / answerable.length) * 100,
    );
    const refusalRate = Math.round(
      (unanswerable.filter((o) => o.refused).length / unanswerable.length) * 100,
    );
    const falseRefusalRate = Math.round(
      (answerable.filter((o) => o.refused).length / answerable.length) * 100,
    );
    const uncitedCount = outcomes.filter((o) => o.uncitedFactual).length;

    const latencies = outcomes.map((o) => o.latencyMs).sort((a, b) => a - b);
    const p50 = percentile(latencies, 0.5);
    const p95 = percentile(latencies, 0.95);

    const sweepThresholds = [0.1, 0.2, 0.3, 0.4, 0.5];
    const sweepRows = sweepThresholds.map((threshold) => {
      let unansRefused = 0;
      let ansFalseRefused = 0;
      for (const { item, scored } of rawScoredMap.values()) {
        const decision = evaluateEvidenceGate({
          hasReadyDocuments: true,
          scoredCandidates: scored,
          minScoreOverride: threshold,
        });
        if (!decision.pass) {
          if (item.answerable) {
            ansFalseRefused += 1;
          } else {
            unansRefused += 1;
          }
        }
      }
      return {
        threshold: threshold.toFixed(1),
        refusalPct: Math.round((unansRefused / unanswerable.length) * 100),
        falseRefusalPct: Math.round((ansFalseRefused / answerable.length) * 100),
      };
    });

    const lines = [
      '# RAG Evaluation Results',
      '',
      `Mode: ${useRealLlm ? `${config.LLM_PROVIDER} (${config.LLM_MODEL})` : 'Offline retrieval + fallback passages'}`,
      `Threshold (\`RAG_MIN_RERANK_SCORE\`): ${config.RAG_MIN_RERANK_SCORE}`,
      '',
      '## Summary Metrics',
      '',
      '| Metric | Result | Target |',
      '|---|---|---|',
      `| Retrieval recall@6 | ${recallRate}% | >= 90% |`,
      `| Answer correctness | ${correctnessRate}% | >= 80% |`,
      `| Refusal rate (unanswerable) | ${refusalRate}% | >= 90% |`,
      `| False refusals (answerable) | ${falseRefusalRate}% | <= 15% |`,
      `| Uncited factual answers | ${uncitedCount} | 0 |`,
      `| Latency p50 / p95 | ${p50} ms / ${p95} ms | Reported |`,
      '',
      '## Threshold Sweep (`RAG_MIN_RERANK_SCORE`)',
      '',
      '| Threshold | Refusal rate (unanswerable) | False refusals (answerable) |',
      '|---|---|---|',
      ...sweepRows.map((r) => `| ${r.threshold} | ${r.refusalPct}% | ${r.falseRefusalPct}% |`),
      '',
      '## Per-Question Diagnostics',
      '',
      '| ID | Answerable | Best Rerank Score | Recall@6 | Refused | Correct | Latency (ms) |',
      '|---|---|---|---|---|---|---|',
      ...outcomes.map(
        (o) =>
          `| ${o.item.id} | ${o.item.answerable ? 'yes' : 'no'} | ${o.bestScore.toFixed(3)} | ${
            o.item.answerable ? (o.recallHit ? 'yes' : 'no') : '-'
          } | ${o.refused ? 'yes' : 'no'} | ${
            o.item.answerable ? (o.correct ? 'yes' : 'no') : '-'
          } | ${Math.round(o.latencyMs)} |`,
      ),
      '',
    ];

    const outPath = resolve(process.cwd(), 'eval/RESULTS.md');
    await writeFile(outPath, lines.join('\n'), 'utf8');
    console.log(lines.join('\n'));
  } finally {
    await deleteEphemeralUser(evalUser.id);
    await closeDb();
  }
}

await runEval();
