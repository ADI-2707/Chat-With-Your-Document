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
| Latency p50 / p95 | 632 ms / 937 ms | Reported |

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
| q01 | yes | 0.991 | yes | no | yes | 739 |
| q02 | yes | 0.986 | yes | no | yes | 3404 |
| q03 | yes | 0.904 | yes | no | yes | 811 |
| q04 | yes | 0.980 | yes | no | yes | 785 |
| q05 | yes | 1.000 | yes | no | yes | 570 |
| q06 | yes | 0.993 | yes | no | yes | 858 |
| q07 | yes | 0.998 | yes | yes | no | 704 |
| q08 | yes | 0.998 | yes | no | yes | 866 |
| q09 | yes | 0.997 | yes | no | yes | 794 |
| q10 | yes | 0.995 | yes | no | yes | 632 |
| q11 | yes | 1.000 | yes | no | yes | 694 |
| q12 | yes | 1.000 | yes | no | yes | 937 |
| q13 | no | 0.001 | - | yes | - | 187 |
| q14 | no | 0.010 | - | yes | - | 197 |
| q15 | no | 0.000 | - | yes | - | 184 |
| q16 | no | 0.008 | - | yes | - | 176 |
| q17 | no | 0.000 | - | yes | - | 193 |
| q18 | no | 0.001 | - | yes | - | 191 |
| q19 | no | 0.000 | - | yes | - | 204 |
| q20 | no | 0.000 | - | yes | - | 191 |
