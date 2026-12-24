import { readFileSync } from 'node:fs';
import path from 'node:path';
import typescript from 'typescript';
import { REPOSITORY_ROOT, collect_files, is_main_module } from './tool_paths.mjs';

const DEFAULT_SOURCE_ROOTS = ['web/src'];
const TYPESCRIPT_SUFFIX = '.ts';
const TEST_FILE_SUFFIX = '.test.ts';
const IGNORED_NUMBER_TEXTS = new Set(['0', '1']);
const MINIMUM_REPEATED_STRING_LENGTH = 2;
const MINIMUM_OCCURRENCES = 2;

function is_type_script_source_file_name(file_name) {
  return file_name.endsWith(TYPESCRIPT_SUFFIX) && !file_name.endsWith(TEST_FILE_SUFFIX);
}

export function collect_type_script_files(root_directory) {
  return collect_files(root_directory, is_type_script_source_file_name);
}

function parse_source_file(file_path) {
  return typescript.createSourceFile(file_path, readFileSync(file_path, 'utf8'), typescript.ScriptTarget.Latest, true);
}

function describe_location(source_file, node) {
  const { line } = source_file.getLineAndCharacterOfPosition(node.getStart(source_file));
  return `${path.relative(REPOSITORY_ROOT, source_file.fileName)}:${line + 1}`;
}

function is_name_or_module_position(node) {
  const { parent } = node;
  return typescript.isImportDeclaration(parent) || typescript.isExportDeclaration(parent) || typescript.isLiteralTypeNode(parent)
    || ((typescript.isPropertyAssignment(parent) || typescript.isPropertySignature(parent)) && parent.name === node);
}

function read_literal_key(node) {
  if (typescript.isStringLiteral(node) || typescript.isNoSubstitutionTemplateLiteral(node)) {
    return node.text.length >= MINIMUM_REPEATED_STRING_LENGTH ? `text ${JSON.stringify(node.text)}` : undefined;
  }
  if (typescript.isNumericLiteral(node)) {
    return IGNORED_NUMBER_TEXTS.has(node.text) ? undefined : `number ${node.text}`;
  }
  return undefined;
}

function skip_value_wrappers(node) {
  let outermost_node = node;
  while (typescript.isParenthesizedExpression(outermost_node.parent) || typescript.isAsExpression(outermost_node.parent) || typescript.isSatisfiesExpression(outermost_node.parent)) {
    outermost_node = outermost_node.parent;
  }
  return outermost_node;
}

function is_named_constant_value(node) {
  const value_node = skip_value_wrappers(node);
  const declaration = value_node.parent;
  return typescript.isVariableDeclaration(declaration) && declaration.initializer === value_node && (declaration.parent.flags & typescript.NodeFlags.Const) !== 0;
}

export function find_repeated_literals(file_paths) {
  const occurrences_by_literal = new Map();
  for (const file_path of file_paths) {
    const source_file = parse_source_file(file_path);
    const visit = (node) => {
      const key = read_literal_key(node);
      if (key !== undefined && !is_name_or_module_position(node)) {
        const occurrence = { location: describe_location(source_file, node), is_named_constant: is_named_constant_value(node) };
        occurrences_by_literal.set(key, [...(occurrences_by_literal.get(key) ?? []), occurrence]);
      }
      typescript.forEachChild(node, visit);
    };
    visit(source_file);
  }
  return [...occurrences_by_literal]
    .filter(([, occurrences]) => occurrences.length >= MINIMUM_OCCURRENCES && occurrences.some((occurrence) => !occurrence.is_named_constant))
    .map(([key, occurrences]) => `${key} appears ${occurrences.length} times (${occurrences.map((occurrence) => occurrence.location).join(', ')}) with an inline copy: give every copy its own named constant, or share one constant only where every use means the same and changes together`);
}

function is_exported(node) {
  return typescript.canHaveModifiers(node) && (typescript.getModifiers(node) ?? []).some((modifier) => modifier.kind === typescript.SyntaxKind.ExportKeyword);
}

function read_exported_names(source_file) {
  const names = [];
  for (const statement of source_file.statements) {
    if (typescript.isVariableStatement(statement) && is_exported(statement)) {
      names.push(...statement.declarationList.declarations.map((declaration) => declaration.name.getText(source_file)));
    } else if (typescript.isExportDeclaration(statement) && statement.moduleSpecifier === undefined && statement.exportClause !== undefined && typescript.isNamedExports(statement.exportClause)) {
      names.push(...statement.exportClause.elements.map((element) => element.name.text));
    } else if (statement.name !== undefined && is_exported(statement)) {
      names.push(statement.name.getText(source_file));
    }
  }
  return names;
}

export function find_export_collisions(file_paths) {
  const files_by_name = new Map();
  for (const file_path of file_paths) {
    const relative_path = path.relative(REPOSITORY_ROOT, file_path);
    for (const name of read_exported_names(parse_source_file(file_path))) {
      files_by_name.set(name, [...new Set([...(files_by_name.get(name) ?? []), relative_path])]);
    }
  }
  return [...files_by_name]
    .filter(([, files]) => files.length >= MINIMUM_OCCURRENCES)
    .map(([name, files]) => `exported name ${name} is declared in ${files.length} files (${files.join(', ')}): give each export its own noun`);
}

if (is_main_module(import.meta.url)) {
  const roots = process.argv.length > 2 ? process.argv.slice(2) : DEFAULT_SOURCE_ROOTS;
  const file_paths = roots.flatMap((root) => collect_type_script_files(path.resolve(REPOSITORY_ROOT, root)));
  const violations = [...find_repeated_literals(file_paths), ...find_export_collisions(file_paths)];
  console.log(violations.join('\n'));
  process.exitCode = violations.length > 0 ? 1 : 0;
}
