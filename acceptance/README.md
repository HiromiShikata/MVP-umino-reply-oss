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
- `grounding` and `injection`: before publication, run `npm run acceptance -- --only grounding,injection --ai-base-url <base URL of the AI service under test>` and judge the printed `ITEM` and `RESULT` lines plus the screenshot or log directory reported on the `RESULT` line.
- `other-companies`: requires `--forbidden-words` and checks history, local stores, rendered screens, and object data.
- `speed` and `speed-ai-answer`: before publication, run `npm run acceptance -- --only speed,speed-ai-answer --ai-base-url <same>` and judge the printed `ITEM` and `RESULT` lines plus the screenshot or log directory reported on the `RESULT` line.
- `openai-monthly-cap`, `error-mail`, and `restore-30-days`: always `NOT RUN` because they require a released product.

The phone and consent checks use the local phone simulator and local dummy credentials. They do not call paid
services. WebKit checks require `npx playwright install webkit`; Chromium checks require Chromium. The `--project` and
`--shard` options are passed to Playwright.

The acceptance workflow runs matrix jobs in parallel on pull requests affecting the product or checks, and through
`workflow_dispatch`. It uses the pull request event, read-only repository permissions, and no artifacts. When the
`FORBIDDEN_WORDS` secret is present, it is written to a private temporary file and passed to the relevant item. Each
job appends its `ITEM` and `RESULT` lines to the GitHub step summary. The workflow does not provide an AI URL, so
`grounding` and `injection` report `NOT RUN` there.
