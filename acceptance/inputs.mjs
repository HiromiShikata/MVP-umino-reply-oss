import { join } from 'node:path';

export const resolveInputs = (options, acceptanceRoot) => ({
  trialQuestions: options.get('trial-questions') ?? join(acceptanceRoot, '..', 'trial/questions.json'),
  canaryFile: options.get('canary') ?? join(acceptanceRoot, 'inputs/canary.json'),
  phoneSimulator: options.get('phone-simulator') ?? join(acceptanceRoot, 'phone-simulator/acceptance-simulator.mjs'),
});
