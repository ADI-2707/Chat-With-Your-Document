# RAG Evaluation Results

Mode: groq (openai/gpt-oss-120b)
Threshold (`RAG_MIN_RERANK_SCORE`): 0.15

## Summary Metrics

| Metric | Result | Target |
|---|---|---|
| Retrieval recall@6 | 100% | >= 90% |
| Answer correctness | 92% | >= 80% |
| Refusal rate (unanswerable) | 100% | >= 90% |
| False refusals (answerable) | 8% | <= 15% |
| Uncited factual answers | 0 | 0 |
| Latency p50 / p95 | 701 ms / 1274 ms | Reported |

## Threshold Sweep (`RAG_MIN_RERANK_SCORE`)

| Threshold | Refusal rate (unanswerable) | False refusals (answerable) |
|---|---|---|
| 0.1 | 100% | 0% |
| 0.2 | 100% | 0% |
| 0.3 | 100% | 0% |
| 0.4 | 100% | 0% |
| 0.5 | 100% | 0% |

## Per-Question Diagnostics

| ID | Answerable | Best Rerank Score | Recall@6 | Refused | Correct | Latency (ms) |
|---|---|---|---|---|---|---|
| q01 | yes | 0.991 | yes | no | yes | 1274 |
| q02 | yes | 0.986 | yes | no | yes | 1012 |
| q03 | yes | 0.904 | yes | no | yes | 1101 |
| q04 | yes | 0.980 | yes | no | yes | 1137 |
| q05 | yes | 1.000 | yes | no | yes | 625 |
| q06 | yes | 0.993 | yes | no | yes | 922 |
| q07 | yes | 0.998 | yes | yes | no | 905 |
| q08 | yes | 0.998 | yes | no | yes | 3778 |
| q09 | yes | 0.997 | yes | no | yes | 880 |
| q10 | yes | 0.995 | yes | no | yes | 1105 |
| q11 | yes | 1.000 | yes | no | yes | 701 |
| q12 | yes | 1.000 | yes | no | yes | 940 |
| q13 | no | 0.001 | - | yes | - | 210 |
| q14 | no | 0.010 | - | yes | - | 203 |
| q15 | no | 0.000 | - | yes | - | 199 |
| q16 | no | 0.008 | - | yes | - | 222 |
| q17 | no | 0.000 | - | yes | - | 246 |
| q18 | no | 0.001 | - | yes | - | 233 |
| q19 | no | 0.000 | - | yes | - | 196 |
| q20 | no | 0.000 | - | yes | - | 189 |
