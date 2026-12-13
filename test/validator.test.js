import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  validateAbnMod89,
  normalizeAuInvoiceNumber,
  AU_BENCHMARK_24_FIXTURES,
  runFixtureDeterministicCheck,
  runBenchmarkSuite,
  evaluateAuInvoiceReadiness,
  buildAuAcceptanceChecklistCsv,
} from '../src/index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'bin', 'cli.js');

test('validateAbnMod89 accepts official ATO valid ABNs and rejects OCR swaps', () => {
  const valid = validateAbnMod89('51 824 753 556');
  assert.equal(valid.valid, true);
  assert.equal(valid.formatted, '51 824 753 556');
  assert.equal(valid.remainder, 0);

  const ocrSwap = validateAbnMod89('51 824 753 558');
  assert.equal(ocrSwap.valid, false);
  assert.notEqual(ocrSwap.remainder, 0);

  const short = validateAbnMod89('51824753');
  assert.equal(short.valid, false);
  assert.equal(short.remainder, null);

  const empty = validateAbnMod89('');
  assert.equal(empty.valid, false);
  assert.equal(empty.empty, true);
});

test('normalizeAuInvoiceNumber strips separators and leading zeros for duplicate matching', () => {
  assert.equal(normalizeAuInvoiceNumber('INV0412'), normalizeAuInvoiceNumber('INV-0412'));
  assert.equal(normalizeAuInvoiceNumber('000881'), normalizeAuInvoiceNumber('881'));
  assert.equal(normalizeAuInvoiceNumber('SI 9044'), normalizeAuInvoiceNumber('SI-9044'));
});

test('all 24 Australian synthetic fixtures pass deterministic validation (24/24)', () => {
  assert.equal(AU_BENCHMARK_24_FIXTURES.length, 24);
  for (const fixture of AU_BENCHMARK_24_FIXTURES) {
    const res = runFixtureDeterministicCheck(fixture);
    assert.equal(res.passed, true, `Fixture ${fixture.id} failed: got ${res.action} (${res.gst}), expected ${fixture.expectedAction} (${fixture.expectedGst})`);
  }
  const suite = runBenchmarkSuite();
  assert.equal(suite.deterministicPassed, 24);
  assert.equal(suite.deterministicPassPct, 100);
  assert.equal(suite.totalNaiveGstErrorAud, 3351.17);
});

test('evaluateAuInvoiceReadiness flags mixed GST, bad ABN 47% withholding, s 29-70, import GST, and Cin7 PO rules', () => {
  const mixed = evaluateAuInvoiceReadiness({
    stack: 'xero',
    supplierAbn: '51 824 753 556',
    taxableExGst: 400,
    gstFreeTotal: 165,
    statedGst: 40,
  });
  assert.equal(mixed.severity, 'warn');
  assert.equal(mixed.expectedGst, 40);
  assert.equal(mixed.naiveGstErrorAud, 15);

  const badAbn = evaluateAuInvoiceReadiness({
    stack: 'xero',
    supplierAbn: '51 824 753 558',
    taxableExGst: 1450,
    statedGst: 145,
  });
  assert.equal(badAbn.severity, 'block');
  assert.equal(badAbn.noAbnWithholdingAud, 749.65);

  const missingBuyer = evaluateAuInvoiceReadiness({
    stack: 'myob',
    supplierAbn: '51 824 753 556',
    taxableExGst: 1500,
    statedGst: 150,
    buyerIdPresent: 'no',
  });
  assert.equal(missingBuyer.severity, 'quarantine');

  const importBill = evaluateAuInvoiceReadiness({
    stack: 'cin7',
    workflow: 'three_way_po',
    supplierAbn: '51 824 753 556',
    taxableExGst: 420,
    gstFreeTotal: 310,
    importGstLine: 1850,
    statedGst: 1892,
  });
  assert.equal(importBill.severity, 'quarantine');
  assert.equal(importBill.expectedGst, 1892);

  const uom = evaluateAuInvoiceReadiness({
    stack: 'cin7',
    workflow: 'three_way_po',
    supplierAbn: '51 824 753 556',
    taxableExGst: 1000,
    statedGst: 100,
    uomMismatch: 'yes',
  });
  assert.equal(uom.severity, 'quarantine');
});

test('buildAuAcceptanceChecklistCsv produces 16 Australian control gates', () => {
  const csv = buildAuAcceptanceChecklistCsv('myob');
  const lines = csv.trim().split('\n');
  assert.equal(lines.length, 17);
  assert.ok(csv.includes('G-01'));
  assert.ok(csv.includes('G-16'));
  assert.ok(csv.includes('HTTP 403 Forbidden'));
});

test('CLI executes --benchmark --json and --abn cleanly', () => {
  const benchRaw = execFileSync(process.execPath, [CLI, '--benchmark', '--json'], { encoding: 'utf8' });
  const bench = JSON.parse(benchRaw);
  assert.equal(bench.deterministicPassed, 24);
  assert.equal(bench.totalNaiveGstErrorAud, 3351.17);

  const abnRaw = execFileSync(process.execPath, [CLI, '--abn', '51 824 753 556', '--json'], { encoding: 'utf8' });
  const abn = JSON.parse(abnRaw);
  assert.equal(abn.valid, true);
});
