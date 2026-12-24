import { parse, validate, type GraphQLSchema } from 'graphql';
import { DRIFT_SEVERITY_FAIL, DRIFT_SEVERITY_INFO, DRIFT_SEVERITY_WARN } from './drift_constants';
import type { names_by_type, used_field, used_surface } from './used_surface';

export type drift_severity = typeof DRIFT_SEVERITY_FAIL | typeof DRIFT_SEVERITY_WARN | typeof DRIFT_SEVERITY_INFO;

export interface drift_finding {
  readonly severity: drift_severity;
  readonly message: string;
}

export interface named_query_text {
  readonly query_name: string;
  readonly query_text: string;
}

export function validate_query_texts(schema: GraphQLSchema, queries: readonly named_query_text[]): drift_finding[] {
  return queries.flatMap(({ query_name, query_text }) =>
    validate(schema, parse(query_text)).map((error) => ({ severity: DRIFT_SEVERITY_FAIL, message: `${query_name}: ${error.message}` })),
  );
}

function compare_used_field(field_path: string, earlier: used_field, live: used_field | undefined): drift_finding[] {
  if (live === undefined) {
    return [{ severity: DRIFT_SEVERITY_FAIL, message: `used field ${field_path} is gone` }];
  }
  const findings: drift_finding[] = [];
  if (live.is_deprecated && !earlier.is_deprecated) {
    findings.push({ severity: DRIFT_SEVERITY_WARN, message: `used field ${field_path} is now deprecated` });
  }
  for (const [argument_name, earlier_version] of Object.entries(earlier.argument_versions)) {
    const live_version = live.argument_versions[argument_name];
    if (live_version === undefined) {
      findings.push({ severity: DRIFT_SEVERITY_FAIL, message: `used argument ${field_path}(${argument_name}) is gone` });
    } else if (live_version > earlier_version) {
      findings.push({ severity: DRIFT_SEVERITY_WARN, message: `${field_path} now has version ${String(live_version)}` });
    }
  }
  return findings;
}

function list_added_names(earlier: names_by_type, live: names_by_type): string[] {
  return Object.entries(earlier).flatMap(([type_name, earlier_names]) => {
    const known_names = new Set(earlier_names);
    return (live[type_name] ?? []).filter((name) => !known_names.has(name)).map((name) => `${type_name}.${name}`);
  });
}

function to_addition_findings(severity: drift_severity, addition_label: string, added_names: readonly string[]): drift_finding[] {
  return added_names.map((added_name) => ({ severity, message: `${addition_label} ${added_name}` }));
}

/** What changed between the committed surface and the same queries read against the live schema (architecture.md 17.4). */
export function compare_used_surfaces(earlier: used_surface, live: used_surface): drift_finding[] {
  return [
    ...Object.entries(earlier.used_fields).flatMap(([field_path, earlier_field]) => compare_used_field(field_path, earlier_field, live.used_fields[field_path])),
    ...to_addition_findings(DRIFT_SEVERITY_WARN, 'new enum value', list_added_names(earlier.enum_values, live.enum_values)),
    ...to_addition_findings(DRIFT_SEVERITY_INFO, 'new field', list_added_names(earlier.type_fields, live.type_fields)),
  ];
}
