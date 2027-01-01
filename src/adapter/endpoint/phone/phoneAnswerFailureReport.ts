import type { RuntimePort } from '../../../domain/usecase/adapter-interface/RuntimePort';
import { recordRepeatedOperatorError } from '../../mail/OperatorErrorMail';
import type { SqlClient } from '../../repository/SqlClient';

const AI_ANSWER_FAILED_KIND = 'AI answer failed';

export const phoneAnswerFailureReporter =
  (input: { sql: SqlClient; runtime: RuntimePort }): ((error: unknown) => Promise<void>) =>
  async (error) => {
    try {
      await recordRepeatedOperatorError({ ...input, kind: AI_ANSWER_FAILED_KIND, error });
    } catch (reportError) {
      console.error(
        'phone answer failure was not counted',
        reportError instanceof Error ? reportError.name : typeof reportError,
      );
    }
  };
