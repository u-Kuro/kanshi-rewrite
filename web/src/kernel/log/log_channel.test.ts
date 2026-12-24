import { afterEach, describe, expect, test, vi } from 'vitest';
import { create_log_channel } from './log_channel';
import type { log_channel, log_entry } from './log_channel';
import { LOG_LEVEL_ERROR, LOG_LEVEL_WARNING, LOG_LEVELS } from './log_constants';

const CODE_RATE_LIMIT_WAIT = 'rate_limit_wait';
const MESSAGE_RATE_LIMIT_WAIT = 'Waiting for the rate limit window';
const CODE_CATALOG_REFRESH_FAILED = 'catalog_refresh_failed';
const MESSAGE_CATALOG_REFRESH_FAILED = 'Catalog refresh failed';
const MESSAGE_SINK_FAILURE = 'sink failure';
const CONSOLE_METHOD_NAMES = ['debug', 'info', 'log', 'warn', 'error'] as const;

interface entry_collector {
  readonly entries: log_entry[];
  readonly collect: (entry: log_entry) => void;
}

interface collecting_channel {
  readonly channel: log_channel;
  readonly entries: log_entry[];
}

function build_entry_collector(): entry_collector {
  const entries: log_entry[] = [];
  return {
    entries,
    collect: (entry) => {
      entries.push(entry);
    },
  };
}

function build_collecting_channel(): collecting_channel {
  const collector = build_entry_collector();
  const channel = create_log_channel();
  channel.install_sink(collector.collect);
  return { channel, entries: collector.entries };
}

function fail_inside_sink(): never {
  throw new Error(MESSAGE_SINK_FAILURE);
}

function write_rate_limit_wait(channel: log_channel): void {
  channel.write_log(LOG_LEVEL_WARNING, CODE_RATE_LIMIT_WAIT, MESSAGE_RATE_LIMIT_WAIT);
}

function write_catalog_refresh_failure(channel: log_channel): void {
  channel.write_log(LOG_LEVEL_ERROR, CODE_CATALOG_REFRESH_FAILED, MESSAGE_CATALOG_REFRESH_FAILED);
}

function expect_logging_not_to_throw(channel: log_channel): void {
  expect(() => {
    write_rate_limit_wait(channel);
  }).not.toThrow();
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('log channel', () => {
  test.each(LOG_LEVELS)('the sink receives level, code and message for the %s level', (level) => {
    const { channel, entries } = build_collecting_channel();
    channel.write_log(level, CODE_RATE_LIMIT_WAIT, MESSAGE_RATE_LIMIT_WAIT);
    expect(entries).toEqual([{ level, code: CODE_RATE_LIMIT_WAIT, message: MESSAGE_RATE_LIMIT_WAIT }]);
  });

  test('with no sink nothing is written and nothing throws', () => {
    const console_spies = CONSOLE_METHOD_NAMES.map((method_name) =>
      vi.spyOn(console, method_name).mockImplementation(() => undefined),
    );
    expect_logging_not_to_throw(create_log_channel());
    for (const console_spy of console_spies) {
      expect(console_spy).not.toHaveBeenCalled();
    }
  });

  test('removing the sink stops delivery', () => {
    const collecting = build_collecting_channel();
    collecting.channel.install_sink(null);
    write_catalog_refresh_failure(collecting.channel);
    expect(collecting.entries).toEqual([]);
  });

  test('installing a second sink replaces the first', () => {
    const first = build_collecting_channel();
    const second = build_entry_collector();
    first.channel.install_sink(second.collect);
    write_catalog_refresh_failure(first.channel);
    expect(first.entries).toEqual([]);
    expect(second.entries).toHaveLength(1);
  });

  test('a sink that throws never breaks the caller and the next sink still works', () => {
    const channel = create_log_channel();
    channel.install_sink(fail_inside_sink);
    expect_logging_not_to_throw(channel);
    const replacement = build_entry_collector();
    channel.install_sink(replacement.collect);
    write_rate_limit_wait(channel);
    expect(replacement.entries).toHaveLength(1);
  });
});
