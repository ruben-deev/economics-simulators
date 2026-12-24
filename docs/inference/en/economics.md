# INFERENCE · API economics

**INFERENCE 14.1.1.** Your API serves developers and batch jobs. You own eight GPUs and have $802K in cash and $1.05M in equity. Over 36 months, build a business that a buyer will value. Select a time slot to inspect capacity and a customer group to see how retries affect cost per success.

“Start game” opens the map. A forecast compares the full plan with the original settings. To isolate one edit, the game keeps every other edit in place. Serving a rejected job recovers sales, but compute can cost more than those sales. Open “Month in review” to compare actual net income with the forecast and the same market without edits.

The market view shows demand trends up to two months ahead. Use the current cost structure to work out how much business you need to break even. After closing a month, open History to compare your actual results with a replay that leaves one decision unchanged. Customer and competitor responses can differ. The effects of separate decisions overlap.

Each of the four time slots has two bars. The top bar shows demand by customer. The lower bar shows work handled by owned, leased and cloud GPUs. Hatching marks rejected demand. The dark line marks fleet capacity. The cloud bill also includes idle reserves. The lease preview shows how much of the added capacity would cover work above the original fleet limit.

Select Before edits to see the original workload. Return to Plan to close the month. Open Edits to undo one change or discard them all. After a rematch, see how operating earnings, cash and liabilities contributed to the difference in equity value.

One team integrates every upgrade. A new project takes priority and pushes the others back. Completed work carries over. Compatibility checks include orders in transit and services in your current plan. You can start preparing for a new model three months before release. Check the revised launch dates before committing, especially if you run several generations of GPUs or serve both streaming and long-context traffic.

Low latency, enterprise reliability and long contexts each require a different combination of measured performance and model capabilities. Dedicated teams cost $23K, $46K and $43K per month while active. New hardware arrives two months after purchase. Extra rack space is billed in blocks of 16 GPUs from delivery. A 12-month lease includes hosting.

The bench runs a fixed workload on 16 G1 GPUs at $2 per hour. Change the software and keep the test profile constant. A second test holds your own orders, discounts and billing mix constant. It excludes queues, lost work and idle time. Production cost per million tokens also includes hosting, idle capacity and cloud standby.

Short requests gain traction in M23. From M25, allocate up to 3,072 reasoning tokens before each attempt. Accuracy improves at a diminishing rate and users wait longer. In three- and six-step agent workflows, reasoning happens before the first action. Reading the growing context and checking each step cost money. A successful outcome requires the whole workflow to finish correctly.

Buyers have a limited number of actions to automate. Short workflows and end-to-end jobs draw on different shares of that workload. Your offer competes with two other providers and the option to keep the current process. Some agent orders replace your regular API calls. Compare the change in contribution from agent runs with the change across all other jobs, then check net income.

The lease floor covers financing, hosting, depreciation and power. Closing enterprise sales leaves existing contracts in force and retains 60% of the support bill until expiry. Numerical assumptions are specific to the game. See the [model notes and sources](https://github.com/ruben-deev/economics-simulators/blob/claude/delivery-simulator-prototype-qy5zst/games/inference/LAB.md).

**Earlier runs.** Choose Game → 13.0 or 12.0 for the corresponding save, or Game → 11.2 for versions 11.1 and 11.2. Versions 14.0 and 14.1 share saves and a leaderboard. All four practice rounds keep their original rules.

**Classic 9.4.1.** Choose Game → 9.4.1 to reproduce the examples below. Keep scores and saved games separate.

Run an API for 36 months. You start with 32 owned GPUs, 32 leased through month six and $1.108M in cash. The initial $2.10M equity includes $992K of hardware. The score is closing equity in USD, regardless of language. Codes fix external conditions.

## Public evidence

Public sources reviewed on 21 December 2026. Region, commitment, model, input length and workload affect real prices. No live data are fetched during play.

| Evidence | Modeling choice |
|---|---|
| [NVIDIA H100 SXM](https://www.nvidia.com/en-us/data-center/h100/) has 80 GB, 3.35 TB/s and up to 700 W TDP. [DGX B200](https://www.nvidia.com/en-us/data-center/dgx-b200/) has 1,440 GB across eight GPUs. | Context occupies memory. Power at the facility includes more than board TDP. |
| [MLCommons Datacenter](https://mlcommons.org/benchmarks/inference-datacenter/) tests distinct workloads. [NVIDIA's MLPerf 4.1 analysis](https://developer.nvidia.com/blog/nvidia-blackwell-platform-sets-new-llm-inference-records-in-mlperf-inference-v4-1/) reports up to 4× per GPU on Llama 2 70B for Blackwell. | The three fictional generations have effective speeds of 1, 1.76 and 2.95. A specific record cannot be assumed across models. |
| [vLLM prefix caching](https://docs.vllm.ai/en/latest/features/automatic_prefix_caching/) and [scheduling](https://docs.vllm.ai/en/latest/configuration/optimization/) | Cache hits save prefill. Batching affects throughput and latency differently. |
| [Nebius](https://nebius.com/prices) lists HGX H100 at $4.50 per on-demand GPU-hour. [CoreWeave](https://www.coreweave.com/pricing) also quotes whole nodes. [Columbia slides, p. 41](https://www.cs.columbia.edu/~hgs/papers/2025/2025%20Edge%20AI.pdf#page=41) place H100 around $25–31K. | Opening prices before market adjustments are $4.50 on demand, $1.98 leased and $31K per installed GPU. |
| [Together AI](https://www.together.ai/pricing) separates input, output and cached input. [OpenAI Batch](https://developers.openai.com/api/docs/guides/batch) offers 50% off within 24 hours. [Anthropic Batch](https://platform.claude.com/docs/en/build-with-claude/batch-processing) also offers half price. | The game uses fictional Lite and Pro prices. Batch work runs after urgent jobs within its six-hour window. |

[FrugalGPT](https://arxiv.org/abs/2305.05176) studies model cascades. [RouteLLM](https://arxiv.org/abs/2406.18665) investigates choosing models by quality and cost. [Kim et al.](https://proceedings.mlr.press/v267/kim25e.html) study correlated model errors. These studies motivate the mechanics. Routine shares, accuracy, outcome fees and retry coefficients below are game assumptions.

## Assumptions and units

All probabilities, customer counts, cycles, costs, tax and valuation parameters below are simulation assumptions. See `games/inference/src/model`. Lite and Pro are fictional model families.

One million tasks with 1,350 prompt tokens each consume 1,350 million input tokens before retries. Lite starts at $0.30 input and $1.10 output per million. Pro starts at $0.96 and $3.50. Segment routing assigns Pro to agents and enterprise, Lite elsewhere.

The first failure triggers one more call. Write p and q for standalone accuracy and ρ for shared failure causes.

```
requests per task = 1 + (1 − p)
success probability = p + (1 − p) × q × (1 − ρ)
```

Switching from Lite to Pro multiplies ρ by 0.55. With baseline context, agents get 34.97% success on Lite and 87.90% on Pro after retries. A thousand requests cost $1.83 vs $5.84. A thousand successes cost $8.94 vs $7.70. Ranking by request cost reverses the decision.

Token billing charges for retries and passes an 85% discount on matching input prefixes to customers. Outcome billing starts at 132% of the initial attempt’s list price per verified success. Lite → Pro adds the probability of a Lite error times the list price of one Pro call. The retry carries no separate charge. The provider bears the cost of failure. Jobs without an agreed acceptance test remain metered. Fixed enterprise contracts retain their own terms. Checks are treated as definitive and their costs include routine disputes.

The two groups choose providers separately. For developers, enterprise, interactive apps, agents and bulk, the share with tests starts at 24%, 50%, 13%, 48% and 51%, plus up to 65 percentage points for automation, capped at 99%. Let A be automation and K the context multiplier. Outcome bids carry weight `1 + r × (2A − 0.35)` with r equal to 6%, 14%, 3%, 17% and 8% respectively. Manual acceptance invites disputes while automated tests make bills predictable. N is the number of acceptance steps per job. External checks per million admitted jobs cost $48, $235, $32, $255 and $74 respectively times `(0.25 + 4.5 × (1 − A)²) × √K × N / 2`. The first six months use two steps. At each six-month renewal, work can require 1, 2, 4 or 8 checks across external systems. Market shows the next requirement six months ahead. This changes validation expense only. These are game assumptions. Failed work also incurs checks.

Once a project launches, its settings persist and maintenance continues even if disabled. You can compress both models or just Lite. Lite-only leaves Pro at full precision including fallbacks and contract traffic.

For game balance, compression speeds up Lite by 1.44 and Pro by 1.20. The long-context memory coefficient drops from 0.68 to 0.32 and 0.48 respectively. Per-attempt success drops by `0.007 + 0.0025 × q` for Lite and `0.003 + 0.0016 × q` for Pro, with q the segment’s quality sensitivity. The comparison holds market conditions and other decisions constant.

Caching reduces prefill on repeated input. Reserving memory and looking up matches add an assumed 8% to both stages. Bespoke prompts can make caching unprofitable. Outcome fees are unchanged by cache hits. Metered customers share in the savings. Shorter, better answers can lower revenue per task.

## Production

Each of four windows contains 180 hours per device. Work is measured in G1 hours. Assumed aggregate prefill and decode rates per G1 are 13,200 and 2,550 tokens/s on Lite, 3,500 and 710 on Pro. Compute time sums uncached prefill and decode across all attempts. KV occupancy slows decode past 4,800 tokens on Lite and 3,000 on Pro. This approximates memory pressure without simulating device placement.

Capacity serves commitments first, synchronous calls next, batch last. Work is admitted proportionally within a class. Service levels target 0%, 5.5% or 16% headroom. There is no banking idle time. Burst billing includes active buffer hours and standby fees of 4.7% of the full monthly price on the chosen limit.

The room view breaks the metered cloud bill into work, idle reserved hours beyond the fleet and queue headroom. These add up to the cost of paid hours. The separate limit fee applies even in months with no cloud usage.

Waiting time scales as `32 × u² / max(0.028, 1 − u)` ms adjusted for service, where u is urgent work relative to powered capacity. Time to first token also includes prompt processing and technology overhead. Delay creates credits and churn. Lost sales are rejected billings before avoided costs. Fleet utilization excludes cloud capacity. Revenue and contribution per GPU-hour divide by busy physical hours across all sources.

## Time shifting

Natural overnight traffic, moved daytime tasks and newly induced demand are distinct. Existing traffic receiving a discount includes both organic and moved jobs. Batch buyers get the larger eligible discount. Contract rates stay fixed. Daytime refill estimates volume above the remaining daytime baseline, capped at prior rejections and the number moved. Dollar impact comes from a second full clearing of the same market without night pricing.

With ten daytime and four nighttime sales, profit is `14 × 80 − 1050 = 70`. A 30% night discount moves three and adds two. Profit becomes `7 × 80 + 9 × 50 − 1050 = −40`. Two daytime refills add 160, bringing profit to 120.

## Market and commitments

Five customer groups differ in elasticity, context, accuracy, growth and urgency. A new use case expands one segment and lengthens prompts. A shared ±18% order cycle multiplies independent segment variation of up to ±14%. Overnight preferences and reserved usage vary separately. Stress scenarios hold the common shock at −18% and +18%, pair it with low and high willingness to wait and use 52% and 120% of reserved volumes. These are sensitivities. Realized outcomes may lie outside them. The market splits between you, two rivals and outside options by successful-task cost, accuracy, sales and reputation. Some enterprise customers self-host. Demand blends 54% current choice with 46% retained usage.

Two shifts start in M8–14 and M21–27. Each is announced five months ahead and phases in over three months. Market shows the new conditions. The trend multipliers range from 0.45 to 1.65 for enterprise and agents and 0.55 to 1.8 for others. A cloud price factor C between 0.68 and 1.8 affects new leases through `0.65 + 0.35 × C`. Prefix reuse receives a factor from 0.035 to 1.515. Automation ranges from 0 to 1. These are game assumptions determined by the market code.

Flux and Meridian pay for their own capacity and staff. Each invests in the workload that uses more of its own GPU hours. Retail and enterprise efficiency are tracked separately. High utilization pushes up prices and capacity. Each can invest 26% of positive operating surplus into efficiency. Losses freeze investment. Different player actions change competitor responses on the same market.

Each phase sets a latency-sensitive fraction U of enterprise, agent and chat buyers. The game squares an independent uniform draw between 0 and 1 and smooths transitions over three months. The offer weight for these segments is `1 − 0.24 × U` at zero headroom, `1` at 5.5% and `1 + 0.20 × U` at 16%. Actual waits still affect refunds and retention in every mode. These coefficients are gameplay assumptions.

S and XL sign for fixed Pro volume over six months. Unserved tasks lose the fee plus a 50% penalty. Priority displaces retail traffic. Enterprise invoices settle two months later, agents one month later, all others immediately.

Buyers bid 88–132% of the corresponding fixed rate for a reservation. The bid reflects the assumed value of a guarantee. Players know the rate before signing and it stays fixed for six months. Each month buyers prepay 90% of nominal volume. Unavailable slots are refunded. Cash collected immediately is capped at positive contract revenue net of credits. Remaining revenue settles two months later. Prepayment reduces receivables without increasing revenue twice. Actual usage ranges from 52 to 120% of nominal, modelled at 86% in the forecast. Hold and charge for unused hours up to a 90% minimum only if available. Overage above 100% costs 25% more. Enterprise customers compare an API success with self-hosting at 56% utilization over 36 months, power and $3,400 overhead per million solved tasks.

Batch jobs fill spare fleet hours in the intake window and the next three windows before using remaining on-demand capacity. We model a repeating day. A daytime job executed at night keeps its intake price. An overnight intake gets the larger applicable discount.

Organic night share and the discount required to persuade users to wait vary by market and over time. The same offer can unlock fresh orders or mostly cut existing bills. Geographic mix and response curves are game assumptions.

Set aside the latent project pool before allocating the regular market. Its share is `min(42%, 0.19 × segment flexibility × pool size × shift propensity)`. Discount adoption unlocks these projects. The provider wins a share based on the final price per success versus alternatives, quality and reputation. Customers lost at high list prices do not join this pool. Only the extra discount beyond a batch rebate induces overnight usage.

Customers adopting unattended workflows in developer, interactive and bulk markets have different first-pass requirements. The market code sets a floor L between 76% and 88%. The strictest requirement T is 90%, rising to 98% in half of interactive and bulk launches. Requirements are uniform between L and T. At first-pass accuracy p the accessible share of incremental work is `(p − L) / (T − L)` clipped to [0, 1]. Retries do not increase that share. These buyers compare prices with Pro. The filter leaves ordinary orders unaffected.

Market shows both bounds before launch. The latest Pro model reaches the 98.5% cap on interactive work before compression. At 97.72% after compression only the strictest buyers drop out. New enterprise bids vary over time. Once accepted the price stays fixed.

A market share r of business and agent jobs follows standard templates. This share moves to a new level over three months when the industry phase changes. Volume scales by `1 + 1.45 × r`. Initial accuracy interpolates towards 94% on Lite and 98% on Pro before generation and compression adjustments. Customers divide the mean bill by the mean success probability for a mix of Lite and Pro weighted by r and 1 − r. This price benchmark is common to all providers. Players charge their own rates. Separate enterprise contracts still use Pro.

Start one engineering project per month. Expense the project now and pay ongoing support after two or three months of implementation. Quantization trades accuracy for throughput. Batching adds 90 ms. Speculative decoding adds 45 ms and favors predictable output. Each model migration adds maintenance.

## Finance and scoring

Purchases are paid upfront, delivered after two months and depreciated straight-line over 36 months. Resale is capped by replacement cost at current throughput and declines with age. Leases lock a rate for 12 months. Owned power including infrastructure is 0.34 kW idle plus 0.78 kW at full utilization. Rental rates include electricity.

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

Credit limit is $2.4M. ROIC annualizes current after-tax EBIT over fleet book value plus receivables. Capital cost is 16%. Average monthly EBIT over the trailing six and twelve months using available history. Give each mean half weight. Earnings value equals `max(0, blended EBIT) × 12 × 0.79 / 0.16`. Sales growth remains a diagnostic and cannot raise the multiple. Take the higher of earnings value and hardware resale and deduct excess rent through lease expiry, including months after M36. Add the transfer value of paid orders in transit for EV.

For an undelivered order use the lower of invoice and current equivalent replacement cost, times `0.94 / (1 + 0.16 / 12)^months to delivery`. The 6% transfer charge and 16% capital cost are game assumptions. Count the order in invested capital immediately. On delivery it joins the active fleet and loses its separate transfer value. The going concern receives credit only for the fraction of a new asset absent from the earnings record. Multiply 94% of the lower of purchase and replacement cost by the mean fraction of missing months in the two windows. With full history this is 7/8 on delivery, falling to zero after twelve months. Resale excludes this credit. Value reports changes in earnings, new assets, earnings weight, resale, pending orders, excess rent and the balance sheet. Add cash and receivables and subtract debt. Negative cash triggers a distressed sale at 28% of positive EV. Equity is floored at zero.

The six-month projection assumes unchanged policy. The accounting bridge reconciles net income. Each change is also evaluated by removing it in isolation. In the final replay an undone policy stays reversed until its next change. Later decisions including credit remain fixed. Effects overlap and cannot be summed. The replay evaluates a specified alternative and makes no optimality claim.

## Evaluating investments

In the GPU purchase comparison, choose an order size. If cash runs out without borrowing, the game looks for the largest smaller order affordable in cash and the smallest available loan in the menu that keeps the original size. It checks the plan and ±18% demand scenarios over six months or through M36. Interest covers total debt. The cash low is the minimum across all three scenarios. Profit, FCF and equity use the central plan. An affordable order is compared with skipping it. Applying an option changes the draft and can be reversed before playing the month.

Choose a month in Payback. The cancellation replay shows the monthly and cumulative net income effects, cumulative free cash flow and equity impact. The first nonnegative cumulative FCF difference marks cash payback. Later differences can turn negative again. When a replay forces an early sale, the cash flow series ends at the last common month.

The second replay delays the order by one month, including any change in hardware price. It is unavailable when the next month already has an order of the same kind or has yet to be played. Before committing, the forecast compares profit over up to six months. After committing, Payback compares equity up to the selected month.

## Comparing two decisions

Choose A and B in Options. Base resets only those two decisions to their month-opening settings. Other edits stay in all four calculations. Every row shows cumulative profit, FCF and closing equity. Smaller figures show changes from Base. Equity before M36 is an interim estimate. Use the two selectors below the plans to reconcile any two equity values without editing the plan. Minimum cash is the lowest monthly balance across all three demand scenarios. Purchases, leases, project starts and loans do not repeat. The impact of A once B is in place is the profit from A + B less the profit from B. Each row is a separate simulation. A forced sale cuts the comparison short.

From M6, two controls address the same operating question. The question draws on closed months, the current plan’s forecast, delivery dates, lease expirations and market announcements. For instance, GPUs already on order can turn a fleet decision into a question of how to cover demand until delivery. You can try any other available control.

The comparison then looks up to six months ahead for the two topics. If the highest equity estimate beats the equity of the profit leader by at least $100,000, a separate value prompt appears. This calculation has no bearing on which topics appear first.

When the profit impact of a decision changes sign or differs materially from the forecast, the report uses four calculations. It compares the new plan with the previous plan at forecast demand, then repeats the comparison at actual demand. The report identifies the largest contributor in the direction of the surprise. Recovered orders, for instance, help explain the revenue change. Counting them again would overstate the benefit.

## Reading the final review

The game tries one different setting or order at a time for every month. It checks other sizes, skipping an order and postponing it one month where possible. It discards branches with conflicting moves or earlier sales. A full solvent run is compared only with other solvent runs. An early exit is evaluated through the recorded sale month.

Each setting shows its highest final equity in the replays. This ranking uses hindsight. The profit forecast and realized comparison cover the same period of up to six months. Forecasts hold settings constant. A replay replaces a policy through its next deliberate edit, keeping all other decisions as recorded. An intermediate replay uses actual demand but holds the opening settings fixed in both plans. Orders do not repeat and delayed orders use next month's quotes. Its difference from forecast captures external surprises and the response of the business. The next difference captures later decisions and their interactions with the original choice. These two shifts add to the total forecast error. The market transition panel uses the same three comparisons over three months and explores when to revert an unchanged policy.
