#!/usr/bin/env node
/* Revisa el código de la app con ESLint antes de publicar.
 * Uso: npm ci --prefix tools/checks   (una vez)
 *      node tools/checks/check_code.mjs
 *
 * Los scripts de app/ son clásicos (sin módulos) y comparten las variables globales entre archivos, en el
 * orden de index.html. Para detectar nombres sin definir, cada archivo se revisa sabiendo qué declaran los
 * demás. El service worker (sw.js) es otro contexto: se revisa solo, con las variables de un service worker.
 * Solo se activan reglas que señalan fallos reales; sale con código 1 si hay algún error.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import * as espree from 'espree';
import globals from 'globals';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const APP = join(ROOT, 'app');
const ECMA = 2024;

// Archivos de la app (sin librerías de vendor/ ni el service worker)
const pageFiles = readdirSync(APP).filter((f) => f.endsWith('.js') && f !== 'sw.js').map((f) => join(APP, f));

// Nombres que declara cada archivo en su nivel superior (funciones, const, let, var, clases)
function topLevelNames(file) {
  const ast = espree.parse(readFileSync(file, 'utf8'), { ecmaVersion: ECMA, sourceType: 'script' });
  const names = new Set();
  const addPattern = (p) => {
    if (!p) return;
    if (p.type === 'Identifier') names.add(p.name);
    else if (p.type === 'ObjectPattern') p.properties.forEach((q) => addPattern(q.value || q.argument));
    else if (p.type === 'ArrayPattern') p.elements.forEach(addPattern);
    else if (p.type === 'RestElement') addPattern(p.argument);
    else if (p.type === 'AssignmentPattern') addPattern(p.left);
  };
  for (const n of ast.body) {
    if ((n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') && n.id) names.add(n.id.name);
    if (n.type === 'VariableDeclaration') n.declarations.forEach((d) => addPattern(d.id));
  }
  return names;
}

const declared = new Map();
for (const f of pageFiles) {
  try { declared.set(f, topLevelNames(f)); } catch { declared.set(f, new Set()); } // el error sale abajo
}

// Reglas: fallos seguros, sin cuestiones de estilo
const rules = {
  'no-undef': 'error',
  'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', vars: 'local' }],
  'no-redeclare': 'error',
  'no-dupe-keys': 'error',
  'no-dupe-args': 'error',
  'no-dupe-else-if': 'error',
  'no-duplicate-case': 'error',
  'no-const-assign': 'error',
  'no-func-assign': 'error',
  'no-import-assign': 'error',
  'no-self-assign': 'error',
  'no-self-compare': 'error',
  'no-unreachable': 'error',
  'no-unsafe-finally': 'error',
  'no-unsafe-negation': 'error',
  'no-unsafe-optional-chaining': 'error',
  'no-compare-neg-zero': 'error',
  'no-cond-assign': ['error', 'except-parens'],
  'no-constant-binary-expression': 'error',
  'no-constant-condition': ['error', { checkLoops: false }],
  'no-sparse-arrays': 'error',
  'no-loss-of-precision': 'error',
  'no-unexpected-multiline': 'error',
  'no-useless-backreference': 'error',
  'no-invalid-regexp': 'error',
  'no-obj-calls': 'error',
  'use-isnan': 'error',
  'valid-typeof': 'error',
  'for-direction': 'error',
  'getter-return': 'error',
  'no-setter-return': 'error',
  'no-async-promise-executor': 'error',
  'no-misleading-character-class': 'error',
  'no-shadow-restricted-names': 'error',
  'no-with': 'error',
  'no-eval': 'error',
  'no-implied-eval': 'error',
};

let errors = 0, warnings = 0;
const report = [];

async function lint(file, fileGlobals) {
  const eslint = new ESLint({
    cwd: ROOT,
    overrideConfigFile: true,
    overrideConfig: [{
      files: ['**/*.js'],
      languageOptions: { ecmaVersion: ECMA, sourceType: 'script', globals: fileGlobals },
      linterOptions: { reportUnusedDisableDirectives: 'warn' },
      rules,
    }],
  });
  const [res] = await eslint.lintFiles([file]);
  for (const m of res.messages) {
    const grave = m.severity === 2 || m.fatal;
    grave ? errors++ : warnings++;
    report.push(`${relative(ROOT, file)}:${m.line}:${m.column}  ${grave ? 'error' : 'aviso'}  ${m.message}  (${m.ruleId || 'sintaxis'})`);
  }
}

const vendor = { L: 'readonly', maplibregl: 'readonly' };
for (const f of pageFiles) {
  const others = {};
  for (const [g, names] of declared) if (g !== f) names.forEach((n) => { others[n] = 'readonly'; });
  // 'writable': los archivos asignan variables globales de otros (p. ej. state.x = …, o reasignar un let)
  for (const n in others) others[n] = 'writable';
  await lint(f, { ...globals.browser, ...vendor, ...others });
}
await lint(join(APP, 'sw.js'), { ...globals.serviceworker });

const gh = !!process.env.GITHUB_ACTIONS;
for (const line of report) {
  if (gh) {
    const [, file, l, c, kind, msg] = line.match(/^(\S+):(\d+):(\d+)\s+(\S+)\s+(.*)$/);
    console.log(`::${kind === 'error' ? 'error' : 'warning'} file=${file},line=${l},col=${c}::${msg}`);
  } else console.log(line);
}
console.log(`Código: ${pageFiles.length + 1} archivos, ${errors} errores, ${warnings} avisos.`);
process.exit(errors ? 1 : 0);
