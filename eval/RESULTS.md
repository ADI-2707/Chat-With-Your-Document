# RAG Evaluation Results

Mode: groq (openai/gpt-oss-120b)
Threshold (`RAG_MIN_RERANK_SCORE`): 0.15

## Summary Metrics

| Metric | Result | Target |
|---|---|---|
| Retrieval recall@6 | 100% | >= 90% |
| Answer correctness | 100% | >= 80% |
| Refusal rate (unanswerable) | 100% | >= 90% |
| False refusals (answerable) | 0% | <= 15% |
| Uncited factual answers | 0 | 0 |
| Latency p50 / p95 | 677 ms / 1057 ms | Reported |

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
| q01 | yes | 0.991 | yes | no | yes | 886 |
| q02 | yes | 0.986 | yes | no | yes | 742 |
| q03 | yes | 0.904 | yes | no | yes | 677 |
| q04 | yes | 0.980 | yes | no | yes | 1026 |
| q05 | yes | 1.000 | yes | no | yes | 1286 |
| q06 | yes | 0.993 | yes | no | yes | 991 |
| q07 | yes | 0.998 | yes | no | yes | 1057 |
| q08 | yes | 0.998 | yes | no | yes | 606 |
| q09 | yes | 0.997 | yes | no | yes | 829 |
| q10 | yes | 0.995 | yes | no | yes | 875 |
| q11 | yes | 1.000 | yes | no | yes | 838 |
| q12 | yes | 1.000 | yes | no | yes | 819 |
| q13 | no | 0.001 | - | yes | - | 215 |
| q14 | no | 0.010 | - | yes | - | 231 |
| q15 | no | 0.000 | - | yes | - | 247 |
| q16 | no | 0.008 | - | yes | - | 216 |
| q17 | no | 0.000 | - | yes | - | 196 |
| q18 | no | 0.001 | - | yes | - | 176 |
| q19 | no | 0.000 | - | yes | - | 183 |
| q20 | no | 0.000 | - | yes | - | 185 |
