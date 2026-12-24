import { buildSchema } from 'graphql';
import { describe, expect, it } from 'vitest';
import { list_query_variant_texts } from '../../../kernel';
import { compare_used_surfaces, validate_query_texts } from './drift_comparison';
import { DRIFT_SEVERITY_FAIL, DRIFT_SEVERITY_INFO, DRIFT_SEVERITY_WARN } from './drift_constants';
import { collect_used_surface } from './used_surface';

const BASE_SCHEMA_TEXT = `
  enum Status { FINISHED RELEASING }
  type Media { id: Int status(version: Int): Status score: Int }
  type Query { Media(id: Int): Media }
`;
const QUERY_DOCUMENT = `# query_revision: 1
# variant: current_names
query Sample($id: Int) { Media(id: $id) { id status(version: 2) score @include(if: true) } }
`;
const query_texts = [...list_query_variant_texts(QUERY_DOCUMENT).values()];

const surface_of = (schema_text: string) => collect_used_surface(buildSchema(schema_text), query_texts);
const findings_against = (schema_text: string) => compare_used_surfaces(surface_of(BASE_SCHEMA_TEXT), surface_of(schema_text));

describe('used surface', () => {
  it('lists the fields, arguments and enum values the queries touch', () => {
    const surface = surface_of(BASE_SCHEMA_TEXT);
    expect(Object.keys(surface.used_fields)).toEqual(['Media.id', 'Media.score', 'Media.status', 'Query.Media']);
    expect(Object.keys(surface.used_fields['Query.Media']?.argument_versions ?? {})).toEqual(['id']);
    expect(surface.enum_values['Status']).toEqual(['FINISHED', 'RELEASING']);
    expect(surface.type_fields['Media']).toContain('score');
  });
});

const queries = query_texts.map((query_text) => ({ query_name: 'sample', query_text }));

describe('T4 argument renamed', () => {
  it('passes against the matching schema and fails without the argument', () => {
    expect(validate_query_texts(buildSchema(BASE_SCHEMA_TEXT), queries)).toEqual([]);
    const renamed = validate_query_texts(buildSchema(BASE_SCHEMA_TEXT.replace('Media(id: Int)', 'Media(mediaId: Int)')), queries);
    expect(renamed.map((finding) => finding.severity)).toContain(DRIFT_SEVERITY_FAIL);
  });
});

describe('T9 drift check', () => {
  it('finds nothing between identical schemas', () => {
    const findings = findings_against(BASE_SCHEMA_TEXT);
    expect(findings).toStrictEqual([]);
  });

  it.each([
    { change: 'a removed field', old_text: ' score: Int }', new_text: ' }', severity: DRIFT_SEVERITY_FAIL, message: 'used field Media.score is gone' },
    { change: 'a removed argument', old_text: 'status(version: Int)', new_text: 'status', severity: DRIFT_SEVERITY_FAIL, message: 'used argument Media.status(version) is gone' },
    { change: 'a new enum value', old_text: 'RELEASING }', new_text: 'RELEASING HIATUS }', severity: DRIFT_SEVERITY_WARN, message: 'new enum value Status.HIATUS' },
    { change: 'a newly deprecated used field', old_text: 'score: Int', new_text: 'score: Int @deprecated', severity: DRIFT_SEVERITY_WARN, message: 'used field Media.score is now deprecated' },
    { change: 'a new version', old_text: 'status(version: Int)', new_text: 'status("1, 2 or 3" version: Int)', severity: DRIFT_SEVERITY_WARN, message: 'Media.status now has version 3' },
    { change: 'a new field', old_text: 'score: Int }', new_text: 'score: Int title: String }', severity: DRIFT_SEVERITY_INFO, message: 'new field Media.title' },
  ])('reports $change', ({ old_text, new_text, severity, message }) => {
    expect(findings_against(BASE_SCHEMA_TEXT.replace(old_text, new_text))).toEqual([{ severity, message }]);
  });
});
