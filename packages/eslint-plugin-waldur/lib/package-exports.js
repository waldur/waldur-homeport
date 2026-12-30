import fs from 'node:fs';
import path from 'node:path';

import ts from 'typescript';

const isFile = (file) => fs.existsSync(file) && fs.statSync(file).isFile();

/** The file a relative import names, or undefined for one that is not code. */
const resolveImport = (from, specifier) => {
  const base = path.resolve(path.dirname(from), specifier);
  return [
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx'),
  ].find(isFile);
};

const isExported = (statement) =>
  statement.modifiers?.some(
    (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
  );

const declaredNames = (statement) => {
  if (ts.isVariableStatement(statement)) {
    return statement.declarationList.declarations
      .filter((declaration) => ts.isIdentifier(declaration.name))
      .map((declaration) => declaration.name.text);
  }
  if (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) {
    return statement.name ? [statement.name.text] : [];
  }
  return [];
};

/**
 * The names a module exports as values (types are left out), following
 * `export * from './x'`. Read from the syntax alone: no type checker, so all
 * the packages take about a tenth of a second.
 */
const exportedNames = (file, seen) => {
  if (seen.has(file)) return seen.get(file);
  const names = new Set();
  seen.set(file, names);
  const source = ts.createSourceFile(
    file,
    fs.readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    false,
    file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  for (const statement of source.statements) {
    if (!ts.isExportDeclaration(statement)) {
      if (isExported(statement)) {
        declaredNames(statement).forEach((name) => names.add(name));
      }
      continue;
    }
    if (statement.isTypeOnly) continue;
    const { exportClause, moduleSpecifier } = statement;
    if (exportClause) {
      if (ts.isNamedExports(exportClause)) {
        exportClause.elements
          .filter((element) => !element.isTypeOnly)
          .forEach((element) => names.add(element.name.text));
      }
    } else if (moduleSpecifier.text.startsWith('.')) {
      const target = resolveImport(file, moduleSpecifier.text);
      if (target) {
        exportedNames(target, seen).forEach((name) => names.add(name));
      }
    }
  }
  return names;
};

const cache = new Map();

/**
 * What the packages under `packagesDir` export from their index: a name to
 * the packages that export it. Read once per run.
 */
export const packageExports = (packagesDir) => {
  if (!cache.has(packagesDir)) {
    const owners = new Map();
    const seen = new Map();
    for (const directory of fs.readdirSync(packagesDir).sort()) {
      const index = ['index.ts', 'index.tsx']
        .map((name) => path.join(packagesDir, directory, 'src', name))
        .find(isFile);
      if (!index) continue;
      const { name: packageName } = JSON.parse(
        fs.readFileSync(
          path.join(packagesDir, directory, 'package.json'),
          'utf8',
        ),
      );
      for (const name of exportedNames(index, seen)) {
        owners.set(name, [...(owners.get(name) ?? []), packageName]);
      }
    }
    cache.set(packagesDir, owners);
  }
  return cache.get(packagesDir);
};
