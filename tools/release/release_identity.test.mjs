import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assert_final_identity_is_active, load_identity_module } from './release_identity.mjs';

const SAMPLE_IDENTITIES = {
  test: { application_name: 'Sample Next', application_id: 'sample.next' },
  final: { application_name: 'Sample', application_id: 'sample' },
};

test('a release with the final identity active passes', () => {
  assert.doesNotThrow(() => assert_final_identity_is_active({ active_stage: 'final', final_stage: 'final', identities: SAMPLE_IDENTITIES }));
});

test('a release with the test identity active fails and names that identity', () => {
  assert.throws(
    () => assert_final_identity_is_active({ active_stage: 'test', final_stage: 'final', identities: SAMPLE_IDENTITIES }),
    /Sample Next.*sample\.next.*final/,
  );
});

test('the real identity module loads and both of its stages exist', async () => {
  const identity_module = await load_identity_module();
  assert.ok(identity_module.ACTIVE_IDENTITY_STAGE in identity_module.APPLICATION_IDENTITIES);
  assert.ok(identity_module.FINAL_IDENTITY_STAGE in identity_module.APPLICATION_IDENTITIES);
});
