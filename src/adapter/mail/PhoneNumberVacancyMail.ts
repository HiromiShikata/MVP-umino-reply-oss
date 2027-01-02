import type { PhoneNumberVacancyNotifier } from '../../domain/usecase/adapter-interface/PhoneNumberVacancyNotifier';
import type { RuntimePort } from '../../domain/usecase/adapter-interface/RuntimePort';
import type { SqlClient } from '../repository/SqlClient';

export const PHONE_NUMBER_VACANCY_MAIL_KIND = 'phoneNumberVacancy';

const PHONE_NUMBER_VACANCY_MAIL_SUBJECT = 'Stellar Dune Reply で電話番号の空き状況をお知らせします';

const enqueuePhoneNumberVacancyMail = async (input: {
  readonly to: string | undefined;
  readonly sql: SqlClient;
  readonly runtime: RuntimePort;
  readonly body: string;
}): Promise<void> => {
  if (!input.to) throw new Error('OPERATOR_ERROR_MAIL_TO is required');
  const createdAt = input.runtime.nowIso();
  await input.sql.run(
    'INSERT INTO mail_outbox (id, to_address, subject, body, kind, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [
      input.runtime.newId(),
      input.to,
      PHONE_NUMBER_VACANCY_MAIL_SUBJECT,
      input.body,
      PHONE_NUMBER_VACANCY_MAIL_KIND,
      createdAt,
    ],
  );
};

export const phoneNumberVacancyMail = (deps: {
  readonly to: string | undefined;
  readonly sql: SqlClient;
  readonly runtime: RuntimePort;
}): PhoneNumberVacancyNotifier => ({
  notifyNoVacancy: async () => {
    await enqueuePhoneNumberVacancyMail({
      ...deps,
      body: 'Stellar Dune Reply で電話番号の空きがありません。 No phone number is vacant.\n',
    });
  },
  notifyLowVacancy: async (remaining) => {
    await enqueuePhoneNumberVacancyMail({
      ...deps,
      body: `Stellar Dune Reply で空き電話番号が少なくなっています。 Number of vacant numbers is low. 残り: ${remaining}\n`,
    });
  },
});
