# Stellar Dune Reply

Stellar Dune Reply answers inquiries on the web and by phone, using only the answers an operator registers.
The repository holds the product foundation: sign-in, roles and permission enforcement, tenant isolation,
an append-only audit log, the typed API v1 contract for the screens, and the application shell.

The code is MIT licensed (see `LICENSE`). Anyone can run it locally or deploy it to their own Cloudflare account, as
described below.

## Requirements

- Node.js 22.18 or later (`engines` in `package.json`) and npm.
- For deployment: a Cloudflare account with Workers, D1, R2, Durable Objects and (for mail) Email Service.
- For the web answers: an API key of an OpenAI-compatible Responses API service. It is optional for local development.

## Stack

- TypeScript on Cloudflare Workers, with D1 for the database. R2 and Durable Objects are used for phone recordings and call sessions.
- Hono for routing, zod for request validation, Web Crypto for password hashing and session tokens.
- React, Vite and Tailwind CSS for the web app, served by the same Worker. The shared components in
  `web/src/components/ui` are shadcn/ui components (added with its CLI, see `components.json`) mapped to
  the color tokens of `web/src/app.css`. Files are named in PascalCase.
- The top-level configuration in `wrangler.jsonc` has no `PUBLIC_BASE_URL`; the production values come from the deployment
  environment (see Deploy below). `npm run dev:local`
  passes the local URL with `--var`. A `wrangler dev` command started by hand needs the same setting in `.dev.vars` (see below).
  When the inquiry service is `released`, a `/api/` request on a host other than `localhost` fails unless the Worker has
  the `EMAIL` binding, which the rendered production configuration declares.
- `INQUIRY_SERVICE_STATE` controls the inquiry feature release. It is `released` for local development (set by
  `npm run dev:local`) and `unreleased` in the Wrangler defaults. The production value comes from the deployment environment.

## Start locally

```sh
npm install
npm run dev:local
```

`dev:local` builds the web app, applies the D1 migrations to the local database, seeds the local data
and starts `wrangler dev` on <http://localhost:8787>. Port 8787 must be free: `dev:local` does not choose another one. It supplies the required `PUBLIC_BASE_URL`
setting as `http://localhost:8787`. To run plain `wrangler dev`, set `PUBLIC_BASE_URL` in `.dev.vars`.
The seed data is a sample organization and its roles, not real customer data.

The seed creates three accounts: a SuperAdmin, an Owner of the tenant, and a staff member with the
inquiry-handling permission only. The email addresses are in `scripts/seed-local.ts`. Their generated
passwords are written to `.local/seed-accounts.json`, which is git-ignored and created with mode 600.
Pass `--local --persist-to <dir>` to `seed-local.ts` to persist the local D1 database in that directory; the script refuses to run without `--local`.

## Web answers (local)

The visitor widget answers questions with a Responses-API-compatible service. Put `OPENAI_API_KEY` and
`ANSWER_MODEL` in `.dev.vars` (git-ignored). `OPENAI_BASE_URL` is also read from `.dev.vars`; it must be
the service base URL without `/v1` (the default is `https://api.openai.com`). `PUBLIC_BASE_URL` is required and is the
public URL used in staff handoff mail. Without `OPENAI_API_KEY`, each AI call fails and the question is handed off to staff.

The widget data is kept in a separate local state directory, `.local/wrangler-state`, so apply the migrations there, seed
it, and start the Worker on that directory:

```sh
npx wrangler d1 migrations apply sample-kobo-reply --local --persist-to .local/wrangler-state
node scripts/seed-web-answers.mjs --local
npx wrangler dev --persist-to .local/wrangler-state --var PUBLIC_BASE_URL:http://localhost:8787 --var INQUIRY_SERVICE_STATE:released
```

Stop `npm run dev:local` first, because both use port 8787. Then open `/w/sample-kobo-web` (the widget) or `/w/sample-kobo-web/embed` (the script tag to paste). The widget accepts requests
from the origins listed in its seed row only.

## Directory map

| Path                                                | What it holds                                                                                                                         |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `src/domain/entity/{entity}`                        | Entity types. One directory per entity of the ER diagram.                                                                             |
| `src/domain/policy`                                 | Access decisions and viewable-organization rules. Shared; change with care.                                                           |
| `src/domain/usecase/{entity}`                       | Use cases, named entity first. One file per use case.                                                                                 |
| `src/domain/usecase/adapter-interface/repository`   | Repository ports.                                                                                                                     |
| `src/adapter/repository/d1/D1{Entity}Repository.ts` | D1 repository per entity.                                                                                                             |
| `src/adapter/endpoint/rest`                         | `{entity}Handlers.ts` exports `(dependencies) => HandlerMap` keyed by endpoint id; register it with one line in `handlerRegistry.ts`. |
| `src/contract/v1`                                   | The typed API contract: `endpoints.ts` (registry), `dto.ts`, `schemas.ts`.                                                            |
| `migrations`                                        | D1 migrations. Add a new numbered file for each schema change.                                                                        |
| `web/src/{screen}`                                  | One directory per screen: `index.tsx`, `domain/`, `adapter/presentation/`, `adapter/repository/`.                                     |
| `web/src/components/ui`                             | Shared presentational components.                                                                                                     |
| `web/src/shell`                                     | The application shell (header, navigation, user menu).                                                                                |

An endpoint marked `implemented: false` in `src/contract/v1/endpoints.ts` is guarded by its auth and
then answers 501. Implementing it means writing a handler and setting `implemented: true`.

## Mail

Every mail is recorded in the D1 table `mail_outbox` (`D1OutboxMailPort`). The Worker sends it through a `send_email`
binding named `EMAIL` (`CloudflareEmailMailPort`), with the sender address from the `MAIL_FROM` variable, when `INQUIRY_SERVICE_STATE`
is `released`. Sending from a public host then requires the `EMAIL` binding and `PUBLIC_BASE_URL`. Set up the sending domain
in Cloudflare Email Service first, as described in [Set up your domain](https://developers.cloudflare.com/email-service/get-started/send-emails/).
The domain's DNS must be on Cloudflare. Sending to any recipient other than the verified destination addresses of your account requires the Workers Paid plan. Queued notices and
replies are delivered by the every-minute cron trigger declared in `wrangler.jsonc`.

The inquiry features (the phone route, the web answers, and the mail delivery cron) run only when `INQUIRY_SERVICE_STATE`
is `released`. The Wrangler defaults and the production environment set `unreleased`, so a deployment with the file as
shipped does not run them until you change that setting.

## Deploy to your own Cloudflare account

The repository ships a sample service. The product name, the public origin, the sender, the Worker and database names,
the database ID, the bucket and the inquiry service state come from the deployment environment, never from the code.
The product name is required for a production deployment. The sample name `Stellar Dune Reply` is shown only by a local start, when no product name is set.

`.github/workflows/deploy-production.yml` deploys the production environment. It runs only when someone starts it by
hand (`workflow_dispatch`) on `main`, and it uses the GitHub environment `production`. It has two jobs, each limited to 7
minutes:

1. `prepare` changes nothing remote. It writes `wrangler.production.jsonc` from the values below (the file is created for
   that run only and is never committed; if a value is missing or `PUBLIC_BASE_URL` is not a URL, the run stops and names
   the missing or invalid variable or secret), checks it with `scripts/check-deploy-config.ts`, builds the web app, and
   dry runs the Worker upload. It passes the web build to the next job.
2. `apply` starts only after `prepare` succeeds. It writes and checks the configuration again, then applies the D1
   migrations, deploys the Worker on the host name of `PUBLIC_BASE_URL` as a Custom Domain, and sets the Worker secrets.
   Only these three steps change anything. If the job is interrupted after the migrations, rerun the workflow: the
   migrations already applied are skipped, and the Worker upload and the secrets are set again to the same values.

The host name of `PUBLIC_BASE_URL` is a Custom Domain of the Worker. Cloudflare creates the DNS record and the certificate
for that host name when the Worker is deployed with it. The host name must be in a zone that the account owns, must have no
existing CNAME record, and must not be a wildcard. The workers.dev URL of the Worker is turned off, so the service is reached
only through that host name.

Before the first run, create the D1 database and the R2 bucket, then put their names and the database ID in the
`production` environment. The workflow does not create them:

```sh
npx wrangler d1 create <D1_DATABASE_NAME>
npx wrangler r2 bucket create <R2_BUCKET_NAME>
```

### Variables of the `production` environment

| Name                         | Meaning                                                                                                                                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WORKER_NAME`                | Name of the Worker                                                                                                                                                                                            |
| `PRODUCT_NAME`               | Required. Name shown on screens, in the page title, in mail and in the widget. A local start shows the sample name when absent                                                                                |
| `PUBLIC_BASE_URL`            | HTTPS origin of the Worker, for example `https://reply.example.com`. Its host name becomes the Custom Domain of the Worker, and the workers.dev URL is turned off                                             |
| `MAIL_FROM`                  | Sender address on a domain onboarded to Cloudflare Email Service                                                                                                                                              |
| `INQUIRY_SERVICE_STATE`      | `released` to enable the inquiry features, `unreleased` otherwise                                                                                                                                             |
| `D1_DATABASE_NAME`           | Name of the D1 database                                                                                                                                                                                       |
| `D1_DATABASE_ID`             | ID of the D1 database printed by `wrangler d1 create`                                                                                                                                                         |
| `R2_BUCKET_NAME`             | Name of the R2 bucket that keeps call recordings                                                                                                                                                              |
| `GOOGLE_CLIENT_ID`           | Required. Google client ID for Google sign-in                                                                                                                                                                 |
| `COMPANY_NAME`               | Required. Company name shown on the login and invitation screens, and as their logo text. A local start shows the sample company name                                                                         |
| `COMPANY_LOGO_SVG`           | Required. Text of the company logo as an SVG file (at most 48 KB). It is shown only as an `<img>` source, never inlined. A local start shows the sample logo                                                  |
| `COMPANY_SYMBOL_SVG`         | Required. Text of the company symbol as an SVG file (at most 48 KB) for a white background, such as the header. It is shown only as an `<img>` source. A local start shows the sample symbol                  |
| `COMPANY_SYMBOL_REVERSE_SVG` | Required. Text of the company symbol as an SVG file (at most 48 KB) for a coloured background, such as the question-form header. It is shown only as an `<img>` source. A local start shows the sample symbol |

### Secrets of the `production` environment

| Name                     | Meaning                                                                                                                                                                                                                       |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`   | Cloudflare API token allowed to migrate D1, deploy the Worker with its Custom Domain and set its secrets. The Custom Domain needs one of the Workers permissions `Workers Scripts Write`, `Workers Editor` or `Workers Admin` |
| `CLOUDFLARE_ACCOUNT_ID`  | Cloudflare account ID                                                                                                                                                                                                         |
| `OPERATOR_ERROR_MAIL_TO` | Address that receives operator error mail                                                                                                                                                                                     |
| `OPENAI_API_KEY`         | API key for the answer features                                                                                                                                                                                               |
| `TWILIO_AUTH_TOKEN`      | Auth token for the phone route                                                                                                                                                                                                |

### Registering the tenant data

The workflow does not register a company. After the first deployment, register its company, answers and web widget
settings with `scripts/seed-production.ts`, which reads them from a JSON file that stays outside the repository:

```sh
PRODUCT_NAME=<name> npx tsx scripts/seed-production.ts --target production \
  --tenant-data <path to the JSON file> --superadmin-email <address> --owner-email <address>
```

`--target production` without `--tenant-data` does nothing and exits with an error. The repository ships
`scripts/data/sample-tenant-data.json` as the example of the format, with a sample company; `--target local` uses it by
default. The fields are:

- `tenant.slug` (lowercase letters, digits and hyphens; it forms the IDs of the tenant, roles, widget and phone line)
  and `tenant.name`
- `botProfile.companyName`, `botProfile.firstGreeting`, `botProfile.accentColor` (`#RRGGBB`)
- `webWidget.siteCode` and `webWidget.allowedOrigin` (the HTTPS origin allowed to embed the widget)
- `phoneLine.businessHours` (`start` and `end` as `HH:MM`), `phoneLine.outOfHoursGuidance`, `phoneLine.greetingText`,
  `phoneLine.recordingConsentText` and `phoneLine.transcriptConsentText`
- `knowledgeDocuments`, a list of `title`, `body` and `sourceUrl` entries

Before a production run, check the rendered configuration's remote database without uploading anything:

```sh
npx vite build
npx wrangler deploy --env production --config wrangler.production.jsonc --dry-run --outdir <an empty directory you create>
```

## Checks

Register the tenant, roles, answer documents, invitations, bot profile, web widget and phone line with one command.
The command does nothing unless `--target local` or `--target production` is named. `--target local` uses the sample
data file and the machine-local D1. Invitation addresses are supplied at runtime and are not stored in the repository.

```sh
npx tsx scripts/seed-production.ts --target local --superadmin-email <address> --owner-email <address> \
  [--tenant-data <path>] [--persist-to <directory>]
```

```sh
npm run typecheck   # type check for the server and the web app
npm run lint        # Biome
npm test            # Vitest, unit and in-process HTTP tests, plus acceptance tests on a local D1
npm run e2e         # Playwright end-to-end tests
npm run contract    # fails on a breaking change of the API contract against origin/main
npm run storybook   # shared components and screen parts, without the API
```

Run `npx vite build` once, then `npm run e2e`. The harness in `e2e/` starts the
product twice, once with the inquiry feature released and once unreleased, and each start must answer within 120 seconds.
It uses ports 8941 and 8942 (`E2E_RELEASED_PORT` and `E2E_UNRELEASED_PORT` change them). It needs a Chromium:
`npx playwright install chromium` downloads one on the platforms the pinned Playwright version supports. On other
platforms (for example Ubuntu 26.04) set `E2E_CHROMIUM_PATH` to the path of a Chrome or Chromium installed on your own machine.
In the example below, `/usr/bin/google-chrome` is only an example path; replace it with the path of your own browser:

```sh
E2E_CHROMIUM_PATH=/usr/bin/google-chrome npm run e2e
```

`npm test` has tests with a 5-second timeout, which can fail on a heavily loaded machine.

`npm run check:push` checks only what the diff of `HEAD` affects, before any connection to the remote is opened: an
incremental type check of the touched projects, lint of the changed files and the related test files, side by side, with
one test worker. Each pass is recorded under the git directory (`push-checks/`), keyed by the tree of `HEAD`, the diff
base and the check, so a second run does only what has not passed yet and any change of the tree starts over. It refuses
a dirty working tree.

The git pre-push hook (`.githooks/pre-push`, enabled by `npm install`) accepts a push only when every affected check has
a pass record for the pushed tree, runs the missing ones otherwise and blocks on a failure. Run `npm run check:push`
first so that the push does not wait. Both leave out `*.d1.test.ts` (acceptance tests on a local D1 under workerd); CI
runs them with the complete set.

## Sign-in protection

Five failed sign-ins for one email from one client address within 15 minutes, or 30 for one email from any
address, answer 429 until the window passes.
