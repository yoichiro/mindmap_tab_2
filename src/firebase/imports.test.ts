// Guards Manifest V3's "no remotely hosted code" rule: the `firebase/auth` entry point bundles
// script loaders, so auth values must come from `firebase/auth/web-extension`.
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../scripts/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

const FORBIDDEN = ['firebase/auth', '@firebase/auth'];

const isForbidden = (node: ts.Node | undefined) =>
  node !== undefined && ts.isStringLiteralLike(node) && FORBIDDEN.includes(node.text);

// `import { type A, type B }` is erased just like `import type { A, B }`.
const allTypeOnly = (bindings: ts.NamedImports | ts.NamedExports) =>
  bindings.elements.length > 0 && bindings.elements.every(element => element.isTypeOnly);

function isValueImport(node: ts.Node): boolean {
  if (ts.isImportDeclaration(node)) {
    if (!isForbidden(node.moduleSpecifier)) return false;
    const clause = node.importClause;
    if (!clause) return true; // side-effect import
    if (clause.isTypeOnly) return false;
    const named = clause.namedBindings;
    return !(!clause.name && named && ts.isNamedImports(named) && allTypeOnly(named));
  }
  if (ts.isExportDeclaration(node)) {
    if (!isForbidden(node.moduleSpecifier) || node.isTypeOnly) return false;
    const named = node.exportClause;
    return !(named && ts.isNamedExports(named) && allTypeOnly(named));
  }
  return (
    ts.isCallExpression(node) &&
    node.expression.kind === ts.SyntaxKind.ImportKeyword &&
    isForbidden(node.arguments[0])
  );
}

function importsAuthValue(code: string): boolean {
  const file = ts.createSourceFile(
    'file.tsx',
    code,
    ts.ScriptTarget.Latest,
    false,
    ts.ScriptKind.TSX
  );
  const visit = (node: ts.Node): boolean =>
    isValueImport(node) || (ts.forEachChild(node, visit) ?? false);
  return visit(file);
}

describe('firebase/auth imports', () => {
  it.each([
    "import { getAuth } from 'firebase/auth';",
    "import { type User, signOut } from 'firebase/auth';",
    "import * as fb from '@firebase/auth';",
    "import 'firebase/auth';",
    "export { getAuth } from 'firebase/auth';",
    "const load = () => import('firebase/auth');",
  ])('detects a value import: %s', code => {
    expect(importsAuthValue(code)).toBe(true);
  });

  it.each([
    "import type { User } from 'firebase/auth';",
    "import { type User } from 'firebase/auth';",
    "export type { User } from 'firebase/auth';",
    "import { getAuth } from 'firebase/auth/web-extension';",
  ])('allows: %s', code => {
    expect(importsAuthValue(code)).toBe(false);
  });

  it('takes no value from firebase/auth anywhere in the extension', () => {
    expect(Object.keys(sources)).toContain('./config.ts');
    const offenders = Object.keys(sources).filter(path => importsAuthValue(sources[path]));
    expect(offenders).toEqual([]);
  });
});
