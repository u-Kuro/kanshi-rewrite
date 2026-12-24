// The one place that names the application (D73). ACTIVE_IDENTITY_STAGE is the one switch:
// the test stage installs beside the current Kanshi, the final stage is what ships.
export type application_identity_stage = 'test' | 'final';

export type application_identity = {
  readonly application_name: string;
  readonly application_id: string;
};

export const APPLICATION_IDENTITIES: Readonly<Record<application_identity_stage, application_identity>> = {
  test: { application_name: 'Kanshi Next', application_id: 'com.example.kanshi.next' },
  final: { application_name: 'Kanshi', application_id: 'com.example.kanshi' },
};

export const FINAL_IDENTITY_STAGE: application_identity_stage = 'final';

export const ACTIVE_IDENTITY_STAGE: application_identity_stage = 'test';
