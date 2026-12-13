#!/usr/bin/env node
import {
  validateAbnMod89,
  evaluateAuInvoiceReadiness,
  runBenchmarkSuite,
  buildAuAcceptanceChecklistCsv,
} from '../src/index.js';

const args = process.argv.slice(2);

function getFlag(name, fallback = undefined) {
  const idx = args.indexOf(`--${name}`);
  if (idx === -1) return fallback;
  const next = args[idx + 1];
  if (!next || next.startsWith('--')) return true;
  return next;
}

const hasFlag = (name) => args.includes(`--${name}`);
const fmtAud = (n) => `A$${Number(n || 0).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

if (hasFlag('help') || hasFlag('h') || args.length === 0) {
  console.log(`au-gst-invoice-validator v1.0.0
Zero-dependency Australian ATO Mod-89 ABN, s 29-70, mixed GST, and Xero/MYOB/Cin7 invoice validator.
Interactive browser version: https://theaiconsultancy.com.au/xero-myob-cin7-ai-invoice-gst-benchmark-australia/

Usage:
  au-gst-invoice-validator --abn "51 824 753 556"
  au-gst-invoice-validator --abn "51 824 753 556" --taxable 400 --gst-free 165 --stated-gst 40 --stack xero
  au-gst-invoice-validator --benchmark [--json]
  au-gst-invoice-validator --checklist [--stack xero|myob|cin7|multi_xero]

Options:
  --abn <string>          Supplier ABN to validate with ATO Modulus-89 checksum
  --taxable <number>      Taxable ex-GST amount (10% GST applies)
  --gst-free <number>     GST-free / exempt line total (AUD)
  --import-gst <number>   100%-GST ATO customs import entry line (AUD)
  --stated-gst <number>   GST amount printed on the PDF (defaults to expected)
  --stack <id>            Target stack: xero | myob | cin7 | multi_xero (default: xero)
  --workflow <id>         ap_bill | sales_po | three_way_po (default: ap_bill)
  --doc-type <id>         tax_invoice | credit_note | rcti | purchase_order (default: tax_invoice)
  --buyer-id <yes|no>     Buyer entity name or ABN present on invoice (default: yes)
  --po-variance <number>  3-way PO price variance percentage (default: 0)
  --uom-mismatch          Flag carton-vs-each unit-of-measure mismatch
  --monthly-volume <n>    Monthly document volume for API headroom calculation (default: 450)
  --benchmark             Execute the 24-fixture Australian invoice benchmark suite
  --checklist             Emit the 16-gate Australian acceptance checklist CSV
  --json                  Output structured JSON for CI or pipeline integration
  --version               Print package version
  --help                  Show this help text
`);
  process.exit(0);
}

if (hasFlag('version') || hasFlag('v')) {
  console.log('1.0.0');
  process.exit(0);
}

const asJson = hasFlag('json');

if (hasFlag('benchmark')) {
  const suite = runBenchmarkSuite();
  if (asJson) {
    console.log(JSON.stringify(suite, null, 2));
  } else {
    console.log(`AU Xero/MYOB/Cin7 Invoice & GST Benchmark (${suite.totalCases} synthetic fixtures)`);
    console.log(`Deterministic AU Gate: ${suite.deterministicPassed}/${suite.totalCases} (${suite.deterministicPassPct}%)`);
    console.log(`Reference Baselines:   Naive Total/11 = 2/24 (8%) | Standard Line OCR = 10/24 (42%)`);
    console.log(`Naive Total/11 GST Error Across 24 Bills: ${fmtAud(suite.totalNaiveGstErrorAud)}`);
    console.log('');
    for (const r of suite.results) {
      console.log(`  [${r.passed ? 'PASS' : 'FAIL'}] ${r.id} (${r.category}) -> ${r.action} | GST ${fmtAud(r.gst)}`);
    }
  }
  process.exit(suite.deterministicPassed === suite.totalCases ? 0 : 1);
}

if (hasFlag('checklist')) {
  const stack = String(getFlag('stack', 'xero'));
  process.stdout.write(buildAuAcceptanceChecklistCsv(stack));
  process.exit(0);
}

const abnRaw = getFlag('abn');
const hasInvoiceFields = ['taxable', 'gst-free', 'import-gst', 'stated-gst', 'stack', 'workflow', 'doc-type'].some((k) => hasFlag(k));

if (abnRaw !== undefined && !hasInvoiceFields) {
  const res = validateAbnMod89(abnRaw);
  if (asJson) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    console.log(`ABN:    ${res.formatted || '(empty)'}`);
    console.log(`Valid:  ${res.valid ? 'YES' : 'NO'}`);
    console.log(`Reason: ${res.reason}`);
  }
  process.exit(res.valid ? 0 : 1);
}

const evaluation = evaluateAuInvoiceReadiness({
  stack: getFlag('stack', 'xero'),
  workflow: getFlag('workflow', 'ap_bill'),
  docType: getFlag('doc-type', 'tax_invoice'),
  supplierAbn: abnRaw ?? '',
  taxableExGst: Number(getFlag('taxable', 0)),
  gstFreeTotal: Number(getFlag('gst-free', 0)),
  importGstLine: Number(getFlag('import-gst', 0)),
  statedGst: hasFlag('stated-gst') ? Number(getFlag('stated-gst', 0)) : undefined,
  buyerIdPresent: getFlag('buyer-id', 'yes'),
  poVariancePct: Number(getFlag('po-variance', 0)),
  uomMismatch: hasFlag('uom-mismatch') ? 'yes' : 'no',
  monthlyVolume: Number(getFlag('monthly-volume', 450)),
});

if (asJson) {
  const { checklistCsv, ...rest } = evaluation;
  console.log(JSON.stringify(rest, null, 2));
} else {
  console.log(`Verdict:               ${evaluation.verdict}`);
  console.log(`Severity:              ${evaluation.severity}`);
  console.log(`Stack:                 ${evaluation.stack.label}`);
  console.log(`ABN Check:             ${evaluation.abnCheck.formatted || '(none)'} (${evaluation.abnCheck.reason})`);
  console.log(`ATO s 29-70 Tier:      ${evaluation.atoTier}`);
  console.log(`Expected vs PDF GST:   ${fmtAud(evaluation.expectedGst)} vs ${fmtAud(evaluation.statedGst)}`);
  console.log(`Naive Total/11 Error:  ${fmtAud(evaluation.naiveGstErrorAud)} (naive ${fmtAud(evaluation.naiveDiv11Gst)})`);
  console.log(`47% No-ABN Exposure:   ${fmtAud(evaluation.noAbnWithholdingAud)}`);
  console.log(`API Headroom:          ~${evaluation.dailyDocs} docs/day (${evaluation.dailyApiCalls} calls/day, ${evaluation.dailyHeadroomPct}% headroom)`);
  console.log(`Verified API Limits:   ${evaluation.stack.rateLimits}`);
  console.log(`API Throttling Quirk:  ${evaluation.stack.errorQuirk}`);
  if (evaluation.flags.length) {
    console.log('Findings:');
    evaluation.flags.forEach((flag, idx) => console.log(`  ${idx + 1}. ${flag}`));
  }
}

process.exit(evaluation.severity === 'block' ? 2 : 0);
