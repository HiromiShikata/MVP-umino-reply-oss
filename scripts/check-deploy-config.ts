import { unstable_readConfig } from 'wrangler';
import { productionDeployErrors } from './check-deploy-config-rules.ts';

const configPath = process.argv[2] ?? 'wrangler.jsonc';
const config = unstable_readConfig({ config: configPath, env: 'production' });
const errors = productionDeployErrors(config, process.env.OPERATOR_ERROR_MAIL_TO);

if (errors.length > 0) {
  for (const error of errors) console.error(error);
  process.exitCode = 1;
}
