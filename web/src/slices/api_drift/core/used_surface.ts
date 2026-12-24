import { getNamedType, isEnumType, Kind, parse, TypeInfo, visit, visitWithTypeInfo, type GraphQLArgument, type GraphQLSchema } from 'graphql';
import { INTROSPECTION_NAME_PREFIX, NO_VERSION_NUMBER, VERSION_ARGUMENT_NAME, VERSION_NUMBER_PATTERN } from './drift_constants';

export type names_by_type = Readonly<Record<string, readonly string[]>>;

export interface used_field {
  readonly is_deprecated: boolean;
  /** Each argument the queries pass, with the highest version number its description names. */
  readonly argument_versions: Readonly<Record<string, number>>;
}

/** The part of a schema our query texts touch (contracts/anilist/used-surface.json, generated and never hand-edited). */
export interface used_surface {
  /** By "Type.field". */
  readonly used_fields: Readonly<Record<string, used_field>>;
  /** Every field of each type the queries select from, so that a new one is noticed. */
  readonly type_fields: names_by_type;
  /** Every value of each enum the queries read. */
  readonly enum_values: names_by_type;
}

interface collected_field {
  readonly is_deprecated: boolean;
  readonly argument_versions: Map<string, number>;
}

const create_name_lists = () => new Map<string, readonly string[]>();

function read_highest_version(argument: GraphQLArgument): number {
  if (argument.name !== VERSION_ARGUMENT_NAME) {
    return NO_VERSION_NUMBER;
  }
  return Math.max(NO_VERSION_NUMBER, ...(argument.description?.match(VERSION_NUMBER_PATTERN) ?? []).map(Number));
}

function to_sorted_record<value_type>(entries: Iterable<readonly [string, value_type]>): Record<string, value_type> {
  return Object.fromEntries([...entries].sort(([first_name], [second_name]) => first_name.localeCompare(second_name)));
}

/** Fields the schema does not have are left out: comparing with an earlier surface then reports them. */
export function collect_used_surface(schema: GraphQLSchema, query_texts: readonly string[]): used_surface {
  const type_info = new TypeInfo(schema);
  const used_fields = new Map<string, collected_field>();
  const type_fields = create_name_lists();
  const enum_values = create_name_lists();
  const current_field = () => {
    const parent_type = type_info.getParentType();
    const field = type_info.getFieldDef();
    if (!parent_type || !field || field.name.startsWith(INTROSPECTION_NAME_PREFIX)) {
      return undefined;
    }
    return { parent_type, field, field_path: `${parent_type.name}.${field.name}` };
  };
  const visitor = visitWithTypeInfo(type_info, {
    [Kind.FIELD]() {
      const current = current_field();
      if (current === undefined) {
        return;
      }
      const { parent_type, field, field_path } = current;
      if (!used_fields.has(field_path)) {
        used_fields.set(field_path, { is_deprecated: Boolean(field.deprecationReason), argument_versions: new Map() });
      }
      if ('getFields' in parent_type) {
        type_fields.set(parent_type.name, Object.keys(parent_type.getFields()).sort());
      }
      const value_type = getNamedType(field.type);
      if (isEnumType(value_type)) {
        enum_values.set(value_type.name, value_type.getValues().map((enum_value) => enum_value.name).sort());
      }
    },
    [Kind.ARGUMENT]() {
      const current = current_field();
      const argument = type_info.getArgument();
      if (current !== undefined && argument && !type_info.getDirective()) {
        used_fields.get(current.field_path)?.argument_versions.set(argument.name, read_highest_version(argument));
      }
    },
  });
  for (const query_text of query_texts) {
    visit(parse(query_text), visitor);
  }
  return {
    used_fields: to_sorted_record(
      [...used_fields].map(([field_path, { is_deprecated, argument_versions }]) => [field_path, { is_deprecated, argument_versions: to_sorted_record(argument_versions) }] as const),
    ),
    type_fields: to_sorted_record(type_fields),
    enum_values: to_sorted_record(enum_values),
  };
}
