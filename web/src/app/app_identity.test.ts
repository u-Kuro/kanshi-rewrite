import { describe, expect, it } from 'vitest';
import page_template from '../../index.html?raw';
import { APPLICATION_NAME_TOKEN, replace_application_name_token } from './application_name_token';
import { ACTIVE_IDENTITY_STAGE, APPLICATION_IDENTITIES, type application_identity_stage } from './app_identity';
import { APPLICATION_ID, APPLICATION_NAME } from './constants';

const IDENTITY_STAGES: readonly application_identity_stage[] = ['test', 'final'];

describe('application identities', () => {
  it('names the final identity Kanshi with id com.example.kanshi', () => {
    expect(APPLICATION_IDENTITIES.final).toEqual({ application_name: 'Kanshi', application_id: 'com.example.kanshi' });
  });

  it('names the test identity so it installs beside the final one', () => {
    expect(APPLICATION_IDENTITIES.test).toEqual({ application_name: 'Kanshi Next', application_id: 'com.example.kanshi.next' });
  });

  it('keeps the two ids and the two names different', () => {
    expect(APPLICATION_IDENTITIES.test.application_id).not.toBe(APPLICATION_IDENTITIES.final.application_id);
    expect(APPLICATION_IDENTITIES.test.application_name).not.toBe(APPLICATION_IDENTITIES.final.application_name);
  });

  it('reads the name and id of the active stage into the constants', () => {
    expect(APPLICATION_NAME).toBe(APPLICATION_IDENTITIES[ACTIVE_IDENTITY_STAGE].application_name);
    expect(APPLICATION_ID).toBe(APPLICATION_IDENTITIES[ACTIVE_IDENTITY_STAGE].application_id);
  });
});

describe('page title', () => {
  it('holds only the token in index.html, never an identity name', () => {
    expect(page_template).toContain(`<title>${APPLICATION_NAME_TOKEN}</title>`);
    IDENTITY_STAGES.forEach((stage) => {
      expect(page_template).not.toContain(APPLICATION_IDENTITIES[stage].application_name);
    });
  });

  it.each(IDENTITY_STAGES)('shows the %s identity name once the token is replaced', (stage) => {
    const title_name = APPLICATION_IDENTITIES[stage].application_name;
    const built_page = replace_application_name_token(page_template, title_name);
    expect(built_page).toContain(`<title>${title_name}</title>`);
    expect(built_page).not.toContain(APPLICATION_NAME_TOKEN);
  });

  it('fails loudly when a template has no token', () => {
    expect(() => replace_application_name_token('<title>Hardcoded</title>', APPLICATION_NAME)).toThrow(APPLICATION_NAME_TOKEN);
  });
});
