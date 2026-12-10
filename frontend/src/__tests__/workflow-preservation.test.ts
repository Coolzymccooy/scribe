import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import baseline from './fixtures/preserved-workflows.json';
import durability from './fixtures/durability-workflows.json';
// Four baseline workflows intentionally changed to fix confirmed data loss.
// Preserve their reviewed Phase 3 forms and the new internal upload pipeline;
// retain the immutable historical baseline fixture for every other workflow.
const fixture = { hashes: { ...baseline.hashes, ...durability.hashes } };

// Deliberate source-preservation guard, NOT provider/media/persistence E2E proof.
// Update only after a separately reviewed behavioral change. The immutable
// baseline was captured before premium presentation changes, with comments ignored.
const text = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');
const source = ts.createSourceFile('App.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const printer = ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed });
const actual: Record<string, string> = {};
function visit(node: ts.Node) {
  if (ts.isVariableDeclaration(node) && node.initializer && node.name.getText(source) in fixture.hashes) {
    actual[node.name.getText(source)] = createHash('sha256').update(printer.printNode(ts.EmitHint.Expression, node.initializer, source)).digest('hex');
  }
  ts.forEachChild(node, visit);
}
visit(source);
describe('capture, persistence and provider workflow preservation', () => {
  for (const [name, hash] of Object.entries(fixture.hashes)) {
    it(`preserves ${name in durability.hashes ? "durability-corrected" : "baseline"} ${name} orchestration`, () => expect(actual[name]).toBe(hash));
  }
});
