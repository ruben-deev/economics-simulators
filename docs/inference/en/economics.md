# INFERENCE · API economics

Run an API for 36 months. You start with 32 owned GPUs, 32 leased through month six and $1.108M in cash. The initial $2.10M equity includes $992K of hardware. The score is closing equity in USD, regardless of language. Codes fix external conditions.

## Public evidence

Public sources reviewed on 21 December 2026. Region, commitment, model, input length and workload affect real prices. No live data are fetched during play.

| Evidence | Modelling choice |
|---|---|
| [NVIDIA H100 SXM](https://www.nvidia.com/en-us/data-center/h100/) has 80 GB, 3.35 TB/s and up to 700 W TDP. [DGX B200](https://www.nvidia.com/en-us/data-center/dgx-b200/) has 1,440 GB across eight GPUs. | Context occupies memory. Power at the facility includes more than board TDP. |
| [MLCommons Datacenter](https://mlcommons.org/benchmarks/inference-datacenter/) tests distinct workloads. [NVIDIA's MLPerf 4.1 analysis](https://developer.nvidia.com/blog/nvidia-blackwell-platform-sets-new-llm-inference-records-in-mlperf-inference-v4-1/) reports up to 4× per GPU on Llama 2 70B for Blackwell. | The three fictional generations have effective speeds of 1, 1.76 and 2.95. A specific record cannot be assumed across models. |
| [vLLM prefix caching](https://docs.vllm.ai/en/latest/features/automatic_prefix_caching/) and [scheduling](https://docs.vllm.ai/en/latest/configuration/optimization/) | Cache hits save prefill. Batching affects throughput and latency differently. |
| [Nebius](https://nebius.com/prices) lists HGX H100 at $4.50 per on-demand GPU-hour. [CoreWeave](https://www.coreweave.com/pricing) also quotes whole nodes. [Columbia slides, p. 41](https://www.cs.columbia.edu/~hgs/papers/2025/2025%20Edge%20AI.pdf#page=41) place H100 around $25–31K. | Opening prices before market adjustments are $4.50 on demand, $1.98 leased and $31K per installed GPU. |
| [Together AI](https://www.together.ai/pricing) separates input, output and cached input. [OpenAI Batch](https://developers.openai.com/api/docs/guides/batch) offers 50% off within 24 hours. [Anthropic Batch](https://platform.claude.com/docs/en/build-with-claude/batch-processing) also offers half price. | The game uses fictional Lite and Pro prices. Batch work runs after urgent jobs within its six-hour window. |

## Assumptions and units

All probabilities, customer counts, cycles, costs, tax and valuation parameters below are simulation assumptions. See `games/inference/src/model`. Lite and Pro are fictional model families.

One million tasks with 1,350 prompt tokens each consume 1,350 million input tokens before retries. Lite starts at $0.30 input and $1.10 output per million. Pro starts at $0.96 and $3.50. Segment routing assigns Pro to agents and enterprise, Lite elsewhere.

The first failure triggers one more call. Write p and q for standalone accuracy and ρ for shared failure causes.

```
requests per task = 1 + (1 − p)
success probability = p + (1 − p) × q × (1 − ρ)
```

Switching from Lite to Pro multiplies ρ by 0.55. With baseline context, agents get 34.97% success on Lite and 87.90% on Pro after retries. A thousand requests cost $1.83 vs $5.84. A thousand successes cost $8.94 vs $7.70. Ranking by request cost reverses the decision.

Token billing charges for retries and passes an 85% discount on matching input prefixes to customers. Outcome billing charges 132% of the initial attempt's list price for each verified success. The provider bears the cost of failure. Verification is assumed perfect. Shorter, better answers can lower revenue per task.

## Production

Each of four windows contains 180 hours per device. Work is measured in G1 hours. Assumed aggregate prefill and decode rates per G1 are 13,200 and 2,550 tokens/s on Lite, 3,500 and 710 on Pro. Compute time sums uncached prefill and decode across all attempts. KV occupancy slows decode past 4,800 tokens on Lite and 3,000 on Pro. This approximates memory pressure without simulating device placement.

Capacity serves commitments first, synchronous calls next, batch last. Work is admitted proportionally within a class. Service levels target 0%, 5.5% or 16% headroom. There is no banking idle time. Burst billing includes active buffer hours and standby fees of 4.7% of the full monthly price on the chosen limit.

Waiting time scales as `32 × u² / max(0.028, 1 − u)` ms adjusted for service, where u is urgent work relative to powered capacity. Time to first token also includes prompt processing and technology overhead. Delay creates credits and churn. Lost sales are rejected billings before avoided costs. Fleet utilisation excludes cloud capacity. Revenue and contribution per GPU-hour divide by busy physical hours across all sources.

## Time shifting

Natural overnight traffic, moved daytime tasks and newly induced demand are distinct. Existing traffic receiving a discount includes both organic and moved jobs. Batch buyers get the larger eligible discount. Contract rates stay fixed. Daytime refill estimates volume above the remaining daytime baseline, capped at prior rejections and the number moved. Dollar impact comes from a second full clearing of the same market without night pricing.

With ten daytime and four nighttime sales, profit is `14 × 80 − 1050 = 70`. A 30% night discount moves three and adds two. Profit becomes `7 × 80 + 9 × 50 − 1050 = −40`. Two daytime refills add 160, bringing profit to 120.

## Market and commitments

Five customer groups differ in elasticity, context, accuracy, growth and urgency. A new use case expands one segment and lengthens prompts. A shared ±18% order cycle multiplies independent segment variation of up to ±14%. Overnight preferences and reserved usage vary separately. Stress scenarios hold the common shock at −18% and +18%, pair it with low and high willingness to wait and use 52% and 120% of reserved volumes. These are sensitivities. Realised outcomes may lie outside them. The market splits between you, two rivals and outside options by successful-task cost, accuracy, sales and reputation. Some enterprise customers self-host. Demand blends 54% current choice with 46% retained usage.

Flux and Meridian pay for their own capacity and staff. High utilisation pushes up prices and capacity. Each can invest 26% of positive operating surplus into efficiency. Losses freeze investment. Different player actions change competitor responses on the same market.

S and XL sign for fixed Pro volume over six months. Unserved tasks lose the fee plus a 50% penalty. Priority displaces retail traffic. Enterprise invoices settle two months later, agents one month later, all others immediately.

Reserved S and XL offer 10% off the corresponding fixed volume. Actual usage ranges from 52 to 120% of nominal, modelled at 86% in the forecast. Hold and charge for unused hours up to a 90% minimum only if available. Overage above 100% costs 25% more. Enterprise customers compare an API success with self-hosting at 56% utilisation over 36 months, power and $3,400 overhead per million solved tasks.

Batch jobs fill spare fleet hours in the intake window and the next three windows before using remaining on-demand capacity. We model a repeating day. A daytime job executed at night keeps its intake price. An overnight intake gets the larger applicable discount.

Organic night share and the discount required to persuade users to wait vary by market and over time. The same offer can unlock fresh orders or mostly cut existing bills. Geographic mix and response curves are game assumptions.

Set aside the latent project pool before allocating the regular market. Its share is `min(42%, 0.19 × segment flexibility × pool size × shift propensity)`. Discount adoption unlocks these projects. The provider wins a share based on the final price per success versus alternatives, quality and reputation. Customers lost at high list prices do not join this pool. Only the extra discount beyond a batch rebate induces overnight usage.

New unattended workflows in developer, interactive and bulk markets require 90% first-pass accuracy. The incremental volume compares prices with Pro while ordinary orders retain their earlier benchmark. New enterprise bids vary over time. Once accepted the price stays fixed.

Start one engineering project per month. Expense the project now and pay ongoing support after two or three months of implementation. Quantisation trades accuracy for throughput. Batching adds 90 ms. Speculative decoding adds 45 ms and favours predictable output. Each model migration adds maintenance.

## Finance and scoring

Purchases are paid upfront, delivered after two months and depreciated straight-line over 36 months. Resale is capped by replacement cost at current throughput and declines with age. Leases lock a rate for 12 months. Owned power including infrastructure is 0.34 kW idle plus 0.78 kW at full utilisation. Rental rates include electricity.

```
CM = net revenue after credits − variable costs
EBITDA = CM − leases − staff and racks − sales − SLA − R&D and maintenance
EBIT = EBITDA − depreciation
Net income = EBIT − 1% monthly interest on debt − 21% tax on positive pretax income
FCF = net income + depreciation − change in receivables − CAPEX
Closing cash = opening cash + FCF + change in debt
```

The team and office cost $137,000 per month plus $136 per GPU for racks. Lease and on-demand rates are quoted per physical hour. Divide by the generation speed to compare a G1-equivalent hour. Before supply adjustments, a unit of work follows the index `0.992^(month − 1) × 0.80^(generation − 1)`. Convert work to physical hours once.

For months one through six the earnings valuation receives a weight of `month / 6` and active fleet book value the remaining weight. Apply the resale floor after this blend.

Credit limit is $2.4M. ROIC annualises current after-tax EBIT over fleet book value plus receivables. Capital cost is 16%. Capitalise positive trailing six-month mean after-tax EBIT with a multiple of `(1 + 0.88 × smoothed revenue growth) / 0.16`, clipping growth to ±35%. Take the higher of earnings value and hardware resale and deduct excess rent through lease expiry, including months after M36. Add the transfer value of paid orders in transit for EV.

For an undelivered order use the lower of invoice and current equivalent replacement cost, times `0.94 / (1 + 0.16 / 12)^months to delivery`. The 6% transfer charge and 16% capital cost are game assumptions. Count the order in invested capital immediately. On delivery it joins the active fleet and loses its separate transfer value. Value attributes changes in equity to EBIT at the old multiple, then changes in growth and earnings weight, resale, pending orders, excess rent and the balance sheet. Add cash and receivables and subtract debt. Negative cash triggers a distressed sale at 28% of positive EV. Equity is floored at zero.

The six-month projection assumes unchanged policy. The accounting bridge reconciles net income. Each change is also evaluated by removing it in isolation. In the final replay an undone policy stays reversed until its next change. Later decisions including credit remain fixed. Effects overlap and cannot be summed. The replay evaluates a specified alternative and makes no optimality claim.
