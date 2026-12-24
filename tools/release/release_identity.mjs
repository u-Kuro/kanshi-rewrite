const IDENTITY_MODULE_URL = new URL('../../web/src/app/app_identity.ts', import.meta.url).href;

export function load_identity_module() {
  return import(IDENTITY_MODULE_URL);
}

export function assert_final_identity_is_active({ active_stage, final_stage, identities }) {
  if (active_stage === final_stage) {
    return;
  }
  const { application_name, application_id } = identities[active_stage];
  throw new Error(`the ${active_stage} identity (${application_name}, ${application_id}) must not ship: set ACTIVE_IDENTITY_STAGE to ${final_stage}`);
}

export async function assert_release_identity() {
  const { ACTIVE_IDENTITY_STAGE, FINAL_IDENTITY_STAGE, APPLICATION_IDENTITIES } = await load_identity_module();
  assert_final_identity_is_active({
    active_stage: ACTIVE_IDENTITY_STAGE,
    final_stage: FINAL_IDENTITY_STAGE,
    identities: APPLICATION_IDENTITIES,
  });
}
