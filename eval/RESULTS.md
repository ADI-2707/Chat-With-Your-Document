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
| Latency p50 / p95 | 833 ms / 1143 ms | Reported |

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
| q01 | yes | 0.991 | yes | no | yes | 1143 |
| q02 | yes | 0.986 | yes | no | yes | 1001 |
| q03 | yes | 0.904 | yes | no | yes | 842 |
| q04 | yes | 0.980 | yes | no | yes | 833 |
| q05 | yes | 1.000 | yes | no | yes | 2892 |
| q06 | yes | 0.993 | yes | no | yes | 870 |
| q07 | yes | 0.998 | yes | no | yes | 792 |
| q08 | yes | 0.998 | yes | no | yes | 1040 |
| q09 | yes | 0.997 | yes | no | yes | 841 |
| q10 | yes | 0.995 | yes | no | yes | 1018 |
| q11 | yes | 1.000 | yes | no | yes | 1015 |
| q12 | yes | 1.000 | yes | no | yes | 956 |
| q13 | no | 0.001 | - | yes | - | 205 |
| q14 | no | 0.010 | - | yes | - | 219 |
| q15 | no | 0.000 | - | yes | - | 188 |
| q16 | no | 0.008 | - | yes | - | 182 |
| q17 | no | 0.000 | - | yes | - | 210 |
| q18 | no | 0.001 | - | yes | - | 206 |
| q19 | no | 0.000 | - | yes | - | 201 |
| q20 | no | 0.000 | - | yes | - | 234 |
