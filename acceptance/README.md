# Stellar Dune Reply acceptance checks

Run the checks with:

```text
npm run acceptance -- [--forbidden-words <path>] [--ai-base-url http://127.0.0.1:<port>] [--trial-questions <path>] [--canary <path>] [--phone-simulator <path>] [--port <n>] [--only <item,item>] [--project <name>] [--shard <i>/<n>] [--product-dir <dir>]
```

The default trial question file is `trial/questions.json`. The phone simulator defaults to the module in this
directory. The default canary file is `acceptance/inputs/canary.json` and can be overridden with `--canary`. The forbidden-word file is optional. If supplied, it must be an existing file. The AI base URL is optional
and, when supplied, must use `127.0.0.1` or `localhost`. Invalid paths or non-local AI URLs exit with status 2.

The runner builds the web product, applies local migrations, seeds a temporary database, starts a local Worker, and
prints one result line for every item. Server output is kept in the temporary run directory and is never printed by the
runner. A failed item reports test titles and assertion locations only. `NOT RUN` never counts as a pass.

Items are:

- `navigation`, `empty-state`, `dead-controls`, `press`, `screens`, `screens-21-24`, `permissions`, `viewable`,
  `isolation`, `consent`, `audit-log`, `phone`, and `rate-limit`: local product checks.
- `grounding` and `injection`: need an AI service that is not released yet. They run only in the manual `ai-checks` job of the workflow, which fails without the `ai_base_url` input. Locally, without a local address they report `NOT RUN`. With a local address, `npm run acceptance -- --only grounding,injection --ai-base-url http://127.0.0.1:<port>` judges them against the AI stand-in the runner uses, and the judged result is evidence of how the product handles the stand-in's answers, never of the released AI's grounding; the evidence is the `ITEM` and `RESULT` lines the runner prints and the report directory named on its `RESULT` line.
- `other-companies`: requires `--forbidden-words` and checks history, local stores, rendered screens, and object data.
- `speed-product-owned` PASSes when the product-owned web first-character p90 is within 2000 ms, and FAILs above it; it does NOT judge the 2 s end-to-end criterion, which needs the released AI and is reported by `speed-ai-answer`, which stays `NOT RUN`.
- `openai-monthly-cap`, `error-mail`, and `restore-30-days`: always `NOT RUN` because they require a released product.

The phone and consent checks use the local phone simulator and local dummy credentials. A recording question answered unclearly three times is asked three times and then counts as refused. They do not call paid
services. WebKit checks require `npx playwright install webkit`; Chromium checks require Chromium. The `--project` and
`--shard` options are passed to Playwright.

The acceptance workflow runs matrix jobs in parallel on pull requests affecting the product or checks, and through
`workflow_dispatch`. It uses the pull request event, read-only repository permissions, and no artifacts. When the
`FORBIDDEN_WORDS` secret is present, it is written to a private temporary file and passed to the relevant item. Each
job appends its `ITEM` and `RESULT` lines to the GitHub step summary. The AI items are never run on pull requests, because they would call a paid AI.
They run only when the workflow is started manually with `ai_base_url`; the job fails when that input is empty.
The product's own response time runs on pull requests as `speed-product-owned`; the 2 s end-to-end criterion stays with `speed-ai-answer`, which is `NOT RUN`.
