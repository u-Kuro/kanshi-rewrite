import * as valibot from 'valibot';
import { describe, expect, it } from 'vitest';
import { bind_rpc_handler, define_rpc_method } from '../index';
import { connect_caller } from './worker_rpc_test_support';

const INPUT_VALUE = 21;
const EXPECTED_DOUBLE = 42;
const FAILURE_MESSAGE = 'handler failed on purpose';
const double_method = define_rpc_method('test.double', valibot.number(), valibot.number());
const fail_method = define_rpc_method('test.fail', valibot.number(), valibot.number());

describe('worker rpc over a message channel', () => {
  it('round-trips a typed request and response', async () => {
    const caller = connect_caller([bind_rpc_handler(double_method, (value: number): number => value + value)]);
    await expect(caller.call(double_method, INPUT_VALUE)).resolves.toBe(EXPECTED_DOUBLE);
  });

  it('rejects the call with the handler failure message', async () => {
    const caller = connect_caller([
      bind_rpc_handler(fail_method, (): number => {
        throw new Error(FAILURE_MESSAGE);
      }),
    ]);
    await expect(caller.call(fail_method, INPUT_VALUE)).rejects.toThrow(FAILURE_MESSAGE);
  });
});
