import { readFileSync } from 'fs';
import { join } from 'path';
import * as ts from 'typescript';

const FILES = [
  'visit/visit-intake.service.ts',
  'visit/visit-lifecycle.service.ts',
  'visit/visit-public.service.ts',
  'visit-step/visit-step.service.ts',
  'appointment/appointment.service.ts',
  'public-checkin/public-checkin.service.ts',
];

/** Helpers that touch the DB (or open their own transaction) and so must not run on the root client inside a tx body. */
const ROOT_CLIENT_HELPERS = new Set([
  'checkLimit',
  'getAvailableSlots',
  'assertWalkInBeforeClose',
  'activateFirstPendingStep',
  'activateStep',
  'advanceStep',
]);

function violationsIn(file: string): string[] {
  const text = readFileSync(join(__dirname, '..', '..', file), 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const out: string[] = [];
  const lineOf = (n: ts.Node) =>
    sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;

  const isTxCall = (n: ts.Node): n is ts.CallExpression =>
    ts.isCallExpression(n) &&
    ts.isPropertyAccessExpression(n.expression) &&
    n.expression.name.text === '$transaction' &&
    n.arguments.length > 0 &&
    (ts.isArrowFunction(n.arguments[0]) ||
      ts.isFunctionExpression(n.arguments[0]));

  const scanBody = (body: ts.Node) => {
    const visit = (n: ts.Node) => {
      if (
        ts.isPropertyAccessExpression(n) &&
        ts.isPropertyAccessExpression(n.expression) &&
        n.expression.name.text === 'prisma' &&
        n.expression.expression.kind === ts.SyntaxKind.ThisKeyword
      ) {
        out.push(`${file}:${lineOf(n)} this.prisma used inside $transaction`);
      }
      if (
        ts.isCallExpression(n) &&
        ts.isPropertyAccessExpression(n.expression)
      ) {
        const name = n.expression.name.text;
        if (ROOT_CLIENT_HELPERS.has(name)) {
          out.push(`${file}:${lineOf(n)} ${name}() called inside $transaction`);
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(body);
  };

  const walk = (n: ts.Node) => {
    if (isTxCall(n)) scanBody((n.arguments[0] as ts.ArrowFunction).body);
    ts.forEachChild(n, walk);
  };
  walk(sf);
  return out;
}

describe('transaction discipline', () => {
  it('transaction bodies never use the root Prisma client', () => {
    const all = FILES.flatMap(violationsIn);
    expect(all).toEqual([]);
  });
});
