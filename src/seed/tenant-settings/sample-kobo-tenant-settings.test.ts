import { describe, expect, it } from 'vitest';
import { createFixtureDatabase, TENANT_SAMPLE_KOBO } from '../../adapter/endpoint/rest/testing/AppFixture';
import { tenantSettingsSeedStatements } from './sample-kobo-tenant-settings';

describe('tenant settings seed statements', () => {
  it('insert the bot, web widget and phone line that the settings screens read, with no phone number', async () => {
    const { db } = await createFixtureDatabase();
    db.exec('DELETE FROM bot_profiles; DELETE FROM web_widgets; DELETE FROM phone_lines;');
    for (const statement of tenantSettingsSeedStatements(TENANT_SAMPLE_KOBO)) {
      db.exec(statement);
    }

    const bot = db
      .prepare('SELECT bot_name, accent_color, first_greeting FROM bot_profiles WHERE tenant_id = ?')
      .get(TENANT_SAMPLE_KOBO);
    const phone = db
      .prepare('SELECT phone_number, business_hours_json FROM phone_lines WHERE tenant_id = ?')
      .get(TENANT_SAMPLE_KOBO);
    const web = db
      .prepare('SELECT site_code, accepting_state FROM web_widgets WHERE tenant_id = ?')
      .get(TENANT_SAMPLE_KOBO);

    expect(bot).toEqual({
      bot_name: 'Stellar Dune Reply',
      accent_color: '#2F5E9E',
      first_greeting: 'ご用件をお聞かせください。',
    });
    expect(phone).toEqual({ phone_number: null, business_hours_json: '{"start":"10:00","end":"18:00"}' });
    expect(web).toEqual({ site_code: 'sample-kobo', accepting_state: 'accepting' });
  });
});
