import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { REPOSITORY_ROOT, is_main_module } from './tool_paths.mjs';

const EXACT_VERSION_PATTERN = /^\d+\.\d+\.\d+$/;
const PINNED_PACKAGE_MANAGER_PATTERN = /^pnpm@\d+\.\d+\.\d+$/;
const WORKSPACE_LINK_PREFIX = 'workspace:';
const DEPENDENCY_SECTIONS = ['dependencies', 'devDependencies', 'optionalDependencies'];
const WORKFLOW_DIRECTORY = '.github/workflows';
const WORKFLOW_FILE_PATTERN = /\.ya?ml$/;
const WORKFLOW_ACTION_PATTERN = /(?:^\s*(?:-\s+)?|[{,]\s*)uses:\s*['"]?([^\s'"#,}]+)/gm;
const PINNED_ACTION_PATTERN = /^[^@]+@[0-9a-f]{40}$/;
const LOCAL_ACTION_PREFIX = './';
const WORKSPACE_ENTRY_PATTERN = /^\s+-\s+(\S+)\s*$/gm;
const CARGO_MANIFEST_NAME = 'Cargo.toml';
const ANDROID_DIRECTORY = 'android';
const CARGO_MEMBERS_PATTERN = /^members\s*=\s*\[([^\]]*)\]/m;
const QUOTED_TEXT_PATTERN = /"([^"]+)"/g;
const TOML_SECTION_PATTERN = /^\s*\[+([^\]]+)\]+/;
const CARGO_DEPENDENCY_SECTION_PATTERN = /dependencies$/;
const CARGO_DEPENDENCY_TABLE_PATTERN = /dependencies\./;
const CARGO_DEPENDENCY_LINE_PATTERN = /^\s*([\w-]+)(\.workspace)?\s*=\s*(.+?)\s*$/;
const CARGO_EXACT_STRING_PATTERN = /^"=\d+\.\d+\.\d+"$/;
const CARGO_EXACT_MEMBER_PATTERN = /\bversion\s*=\s*"=\d+\.\d+\.\d+"/;
const CARGO_LOCAL_MEMBER_PATTERN = /\b(?:path\s*=|workspace\s*=\s*true)/;
const CARGO_VERSION_MEMBER_PATTERN = /\bversion\s*=/;
const GRADLE_CATALOG_FILE_NAME = 'libs.versions.toml';
const GRADLE_CATALOG_PATH_IN_ANDROID = `gradle/${GRADLE_CATALOG_FILE_NAME}`;
const GRADLE_VERSION_SECTION = 'versions';
const GRADLE_ARTIFACT_SECTION_PATTERN = /^(?:libraries|plugins)$/;
const GRADLE_ENTRY_TABLE_PATTERN = /^(?:versions|libraries|plugins)\./;
const GRADLE_ENTRY_PATTERN = /^\s*([\w-]+)\s*=\s*(.+?)\s*(?:#.*)?$/;
const GRADLE_EXACT_VERSION_SOURCE = '"\\d+\\.\\d+\\.\\d+(?:-(?:alpha|beta|rc)\\.?\\d+)?"';
const GRADLE_EXACT_STRING_PATTERN = new RegExp(`^${GRADLE_EXACT_VERSION_SOURCE}$`);
const GRADLE_PINNED_ARTIFACT_PATTERN = new RegExp(`\\bversion(?:\\.ref\\s*=\\s*"[\\w-]+"|\\s*=\\s*${GRADLE_EXACT_VERSION_SOURCE})`);

export function find_pin_violations(manifest_paths) {
  const violations = [];
  for (const manifest_path of manifest_paths) {
    const manifest = JSON.parse(readFileSync(manifest_path, 'utf8'));
    for (const section of DEPENDENCY_SECTIONS) {
      for (const [name, range] of Object.entries(manifest[section] ?? {})) {
        if (!EXACT_VERSION_PATTERN.test(range) && !range.startsWith(WORKSPACE_LINK_PREFIX)) {
          violations.push(`${manifest_path}: ${section}.${name} is "${range}", not an exact version`);
        }
      }
    }
    if (manifest.packageManager !== undefined && !PINNED_PACKAGE_MANAGER_PATTERN.test(manifest.packageManager)) {
      violations.push(`${manifest_path}: packageManager is "${manifest.packageManager}", not pnpm@<exact version>`);
    }
    const runtime_version = manifest.devEngines?.runtime?.version;
    if (runtime_version !== undefined && !EXACT_VERSION_PATTERN.test(runtime_version)) {
      violations.push(`${manifest_path}: devEngines.runtime.version is "${runtime_version}", not an exact version`);
    }
  }
  return violations;
}

function is_pinned_cargo_dependency(inherits_workspace, value) {
  if (inherits_workspace || CARGO_EXACT_STRING_PATTERN.test(value)) {
    return true;
  }
  if (CARGO_VERSION_MEMBER_PATTERN.test(value)) {
    return CARGO_EXACT_MEMBER_PATTERN.test(value);
  }
  return CARGO_LOCAL_MEMBER_PATTERN.test(value);
}

export function find_cargo_pin_violations(manifest_paths) {
  const violations = [];
  for (const manifest_path of manifest_paths) {
    let section = '';
    for (const line of readFileSync(manifest_path, 'utf8').split('\n')) {
      const header = TOML_SECTION_PATTERN.exec(line);
      if (header !== null) {
        section = header[1];
        if (CARGO_DEPENDENCY_TABLE_PATTERN.test(section)) {
          violations.push(`${manifest_path}: [${section}], write each dependency on one line`);
        }
        continue;
      }
      const dependency = CARGO_DEPENDENCY_SECTION_PATTERN.test(section) ? CARGO_DEPENDENCY_LINE_PATTERN.exec(line) : null;
      if (dependency !== null && !is_pinned_cargo_dependency(dependency[2] !== undefined, dependency[3])) {
        violations.push(`${manifest_path}: ${section}.${dependency[1]} is ${dependency[3]}, not an exact "=x.y.z" version`);
      }
    }
  }
  return violations;
}

function is_pinned_gradle_entry(section, value) {
  if (section === GRADLE_VERSION_SECTION) {
    return GRADLE_EXACT_STRING_PATTERN.test(value);
  }
  return !GRADLE_ARTIFACT_SECTION_PATTERN.test(section) || GRADLE_PINNED_ARTIFACT_PATTERN.test(value);
}

export function find_gradle_pin_violations(catalog_paths) {
  const violations = [];
  for (const catalog_path of catalog_paths) {
    let section = '';
    for (const line of readFileSync(catalog_path, 'utf8').split('\n')) {
      const header = TOML_SECTION_PATTERN.exec(line);
      if (header !== null) {
        section = header[1];
        if (GRADLE_ENTRY_TABLE_PATTERN.test(section)) {
          violations.push(`${catalog_path}: [${section}], write each entry on one line`);
        }
        continue;
      }
      const entry = GRADLE_ENTRY_PATTERN.exec(line);
      if (entry !== null && !is_pinned_gradle_entry(section, entry[2])) {
        violations.push(`${catalog_path}: ${section}.${entry[1]} is ${entry[2]}, not pinned to an exact version`);
      }
    }
  }
  return violations;
}

function list_gradle_catalog_paths() {
  const catalog_path = path.join(REPOSITORY_ROOT, ANDROID_DIRECTORY, GRADLE_CATALOG_PATH_IN_ANDROID);
  return existsSync(catalog_path) ? [catalog_path] : [];
}

function list_cargo_manifest_paths() {
  const workspace_path = path.join(REPOSITORY_ROOT, ANDROID_DIRECTORY, CARGO_MANIFEST_NAME);
  if (!existsSync(workspace_path)) {
    return [];
  }
  const members_text = CARGO_MEMBERS_PATTERN.exec(readFileSync(workspace_path, 'utf8'))?.[1] ?? '';
  const member_paths = [...members_text.matchAll(QUOTED_TEXT_PATTERN)].map((match) => path.join(REPOSITORY_ROOT, ANDROID_DIRECTORY, match[1], CARGO_MANIFEST_NAME));
  return [workspace_path, ...member_paths];
}

function list_workspace_manifest_paths() {
  const workspace_text = readFileSync(path.join(REPOSITORY_ROOT, 'pnpm-workspace.yaml'), 'utf8');
  const package_directories = [...workspace_text.matchAll(WORKSPACE_ENTRY_PATTERN)].map((match) => match[1]);
  return ['.', ...package_directories].map((directory) => path.join(REPOSITORY_ROOT, directory, 'package.json'));
}

export function find_action_pin_violations(workflow_paths) {
  const violations = [];
  for (const workflow_path of workflow_paths) {
    for (const [, action_reference] of readFileSync(workflow_path, 'utf8').matchAll(WORKFLOW_ACTION_PATTERN)) {
      if (!action_reference.startsWith(LOCAL_ACTION_PREFIX) && !PINNED_ACTION_PATTERN.test(action_reference)) {
        violations.push(`${workflow_path}: uses "${action_reference}", not an action pinned by a 40-character commit`);
      }
    }
  }
  return violations;
}

function list_workflow_paths() {
  const directory = path.join(REPOSITORY_ROOT, WORKFLOW_DIRECTORY);
  const file_names = existsSync(directory) ? readdirSync(directory) : [];
  return file_names.filter((file_name) => WORKFLOW_FILE_PATTERN.test(file_name)).map((file_name) => path.join(directory, file_name));
}

if (is_main_module(import.meta.url)) {
  const chosen_paths = process.argv.slice(2);
  const is_cargo_manifest = (chosen_path) => path.basename(chosen_path) === CARGO_MANIFEST_NAME;
  const is_gradle_catalog = (chosen_path) => path.basename(chosen_path) === GRADLE_CATALOG_FILE_NAME;
  const manifest_paths = chosen_paths.length > 0 ? chosen_paths.filter((chosen_path) => !WORKFLOW_FILE_PATTERN.test(chosen_path) && !is_cargo_manifest(chosen_path) && !is_gradle_catalog(chosen_path)) : list_workspace_manifest_paths();
  const cargo_manifest_paths = chosen_paths.length > 0 ? chosen_paths.filter(is_cargo_manifest) : list_cargo_manifest_paths();
  const gradle_catalog_paths = chosen_paths.length > 0 ? chosen_paths.filter(is_gradle_catalog) : list_gradle_catalog_paths();
  const workflow_paths = chosen_paths.length > 0 ? chosen_paths.filter((chosen_path) => WORKFLOW_FILE_PATTERN.test(chosen_path)) : list_workflow_paths();
  const violations = [...find_pin_violations(manifest_paths), ...find_action_pin_violations(workflow_paths), ...find_cargo_pin_violations(cargo_manifest_paths), ...find_gradle_pin_violations(gradle_catalog_paths)];
  console.log(violations.join('\n'));
  process.exitCode = violations.length > 0 ? 1 : 0;
}
