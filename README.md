# Delta Assessments

Delta is an independent practice app for Optiver-style assessments. It includes five quantitative sections, Classic 80-in-8 and nine individual Zap-N exercises. The questions, graphics and scoring implementation are original. Your invitation determines which sections you actually take.

## Run locally

Requires Node.js 26 and npm.

    npm ci
    npm run dev

Open the local URL with the /delta-assessments/ prefix. A production build uses the same prefix and hash-based routes.

## Play and share

Choose a game to see its rules, clock and worked example. **Start tutorial** gives you a short attempt with feedback. **Start timed** goes straight into the assessment. The clock keeps running when you leave a timed attempt. Solutions appear after the section ends.

Choose **Try again** for fresh questions or **Copy challenge link** to share the same set. Runs and preferences stay in this browser. Generator version 2 leaves version 1 records in local storage but cannot reopen those attempts or challenge links.

## Research and calibration

A [candidate's posted invitation](https://www.reddit.com/r/quantfinance/comments/1vfc77q/optiver_oa/) describes the five quantitative sections. For item counts, per-question limits and examples of task types, this implementation follows [a reported December 2026 sitting](https://simplytk.com/oa-prep/optiver). For instance, the invitation estimates about 15 minutes for Orderbooks while the report describes an eight-minute board timer. Delta uses eight minutes of active play. Reports differ on the length of Beat The Odds, so Delta uses the 15-item version.

[Trader Maths](https://www.tradermaths.com/trading-firms-prep/optiver) and [Aptitude Test Prep](https://aptitude-test-prep.com/employers/trading-assessments/optiver-assessment/) describe cognitive tasks and other assessment variants. The table gives the **practice settings** in [presets.json](config/presets.json). In particular, the Zap-N round counts, difficulty curves, item mix and several scoring rules are estimates. These sources cannot establish a universal test, official pass mark or candidate score distribution.

| Section | Timed run | What to expect |
| --- | --- | --- |
| Beat The Odds | 15 in 25 min, 90 s each | Estimate probabilities and expected values using dice, cards, coins, payouts and random walks. Choose the closest of five values. An unsubmitted selection times out as a skip. |
| NumberLogic | 26 in 25 min | Complete short sequences including differences, ratios and interleaved patterns. Five choices, with Back and Skip. |
| Likelihood-list | 15 in 25 min, 90 s each | Rank three outcomes from a chart, table or scenario. Only an exact ordering scores. |
| Intervals | 18 in 15 min, 45 s each | Estimate totals, distances, probabilities and other quantities. A hit earns lower ÷ upper, including the endpoints. An exact zero earns full credit. |
| Orderbooks | 20 in 8 min | Begin with simple price differences and work up to bundles in unequal quantities. Any profit with zero inventory earns one point. No extra time penalty for mistakes. |
| Classic 80-in-8 | 80 in 8 min | One operation at a time, including signed numbers, fractions, decimals and percentages. Four choices. |

Beat The Odds and NumberLogic award one point for a correct answer, subtract one for a wrong answer and score skips as zero. Classic also subtracts one for a skip. Early questions favor simpler calculations. The generators check exact answers even when the task calls for an estimate.

| Zap-N exercise | Timed run | What to expect |
| --- | --- | --- |
| Skyscrapers | 10 in 5 min | Move top blocks to match a target. Compare moves with a shortest solution. |
| Balloon | 50 in 5 min | Pump or collect as rewards and burst penalties change. |
| Grill Master | 2 min | Watch staggered cooking windows and remove each steak in time. |
| Figure It Out | 5 in 5 min | Infer a hidden figure from the number of matching attributes after each guess. |
| Number Box | 10 in 5 min | Combine four numbers to reach a target. The opening two puzzles can be solved with addition and subtraction. |
| Code Compare | 30 in 2 min | Match a seven-character reference to one of four codes under shrinking deadlines. |
| Digit | 18 in 4 min | Recall digits shown one at a time in forward, reverse or ascending order. Span adapts to performance. |
| The Switch | 35 in 2 min | Alternate between checking an odd sum and comparing arrow rows. |
| Shapeshift | 60 in 2 min | Respond left for a square and right for a circle regardless of position. |

## Verify

    npm run typecheck
    npm run lint
    npm test
    npm run qa:generators
    npm run qa:deep
    npm run build
    npx playwright install chromium webkit
    npm run test:e2e

Generator QA writes a local qa-report.json with family coverage, solver checks, ambiguity margins, and fingerprint counts. Browser tests use the production build and cover both rendering and real inputs. The engine in src/engine owns generation, scoring, clocks, and persistence. The screens in src/games render the same question data the solvers verify.

## Deploy

Set the repository’s Pages source to **GitHub Actions**. A successful CI run for a push to main triggers the Pages build and deployment for the same commit. The Pages workflow can also be run manually from main, with the same verification gate.
