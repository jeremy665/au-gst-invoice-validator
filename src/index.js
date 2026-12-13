// Deterministic Australian ATO Modulus-89 ABN, GST Act 1999 s 29-70, mixed GST,
// and Xero/MYOB/Cin7 invoice validation gate + 24-fixture Australian benchmark suite.
// Published under MIT by The AI Consultancy Australia (https://theaiconsultancy.com.au/).

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

function csvEscape(value) {
  const s = String(value ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Official ATO weighted Modulus-89 Australian Business Number (ABN) checksum validator.
 * Ref: Australian Business Register (ABR) ABN format specification.
 */
export function validateAbnMod89(raw) {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (!digits) {
    return {
      valid: false,
      empty: true,
      digits: '',
      formatted: '',
      remainder: null,
      reason: 'No ABN supplied on document',
    };
  }
  if (digits.length !== 11) {
    return {
      valid: false,
      empty: false,
      digits,
      formatted: digits,
      remainder: null,
      reason: `Expected 11 digits (found ${digits.length})`,
    };
  }
  const weights = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
  const nums = digits.split('').map(Number);
  nums[0] -= 1;
  const weightedSum = nums.reduce((sum, d, i) => sum + d * weights[i], 0);
  const remainder = weightedSum % 89;
  const valid = remainder === 0;
  const formatted = `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8, 11)}`;
  return {
    valid,
    empty: false,
    digits,
    formatted,
    remainder,
    reason: valid
      ? 'Valid ATO Modulus-89 ABN checksum'
      : `Failed ATO Modulus-89 checksum (remainder ${remainder}; probable OCR digit swap)`,
  };
}

/**
 * Normalise supplier invoice numbers to catch formatting-drift duplicates
 * such as "INV0412" vs "INV-0412" or "000881" vs "881".
 */
export function normalizeAuInvoiceNumber(raw) {
  return String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/^0+/, '');
}

export const AU_GST_BENCHMARK_STACKS = {
  xero: {
    id: 'xero',
    label: 'Xero (OAuth 2.0 Accounting API)',
    rateLimits: '5 concurrent calls, 60 calls/min per tenant, 1,000/day (Starter) or 5,000/day (Paid)',
    errorQuirk: 'Returns HTTP 429 with X-MinLimit-Remaining, X-DayLimit-Remaining, and Retry-After headers.',
    taxCodes: 'INPUT (10% GST on expenses), EXEMPTEXPENSES (GST-free), BASEXCLUDED (BAS excluded), GSTONIMPORTS (100%-GST customs entry).',
    safePostingRule: 'Write strictly as Status: "DRAFT" with explicit LineAmountTypes ("Exclusive" vs "Inclusive") matched to line math; batch up to ~50 nodes per request.',
    callsPerDoc: 3,
    dailyCapPaid: 5000,
  },
  myob: {
    id: 'myob',
    label: 'MYOB Business & AccountRight API',
    rateLimits: '8 requests/sec and 1,000,000 requests/day per API key (x-myobapi-key)',
    errorQuirk: 'Returns HTTP 403 Forbidden (RateLimitError) rather than HTTP 429 when throttled. Retry middleware that only watches 429 fails silently.',
    taxCodes: 'GST (10% GST), FRE (GST-free), N-T (Not reportable), CAP (Capital), IMP (GST on imports).',
    safePostingRule: 'Verify online vs local-network AccountRight file sync latency, lock tax code UIDs per company file, and quarantine unrecognised supplier cards.',
    callsPerDoc: 4,
    dailyCapPaid: 1000000,
  },
  cin7: {
    id: 'cin7',
    label: 'Cin7 Core (DEAR) + Xero Sync',
    rateLimits: '60 calls/min per Cin7 API application key (plus Xero 60/min and 5,000/day downstream)',
    errorQuirk: 'Returns HTTP 503 or 429 on Cin7 minute breach; heavy PO-to-Xero bursts can trigger dual throttling across both Cin7 and Xero.',
    taxCodes: 'Map Cin7 tax rules cleanly to Xero INPUT / EXEMPTEXPENSES / GSTONIMPORTS before landed-cost journal lock.',
    safePostingRule: 'Enforce SKU + unit-of-measure (carton vs each) verification, 3-way PO receipt variance limits (<= 2%), and idempotency keys before posting to Xero.',
    callsPerDoc: 5,
    dailyCapPaid: 5000,
  },
  multi_xero: {
    id: 'multi_xero',
    label: 'Multi-Entity Xero + AP Approval Stack',
    rateLimits: '10,000 calls/min app-wide; 60/min and 5,000/day per connected Australian entity tenant',
    errorQuirk: 'Multi-entity practices need per-tenant token buckets and isolated supplier-ABN + normalized-invoice duplicate indexes per entity.',
    taxCodes: 'Standardise INPUT / EXEMPTEXPENSES / BASEXCLUDED mapping across entities; separate inter-entity loans from taxable supplies.',
    safePostingRule: 'Route every bill into Draft with deterministic ABN Mod-89 + ATO s 29-70 checks before handing off to entity-specific approvers.',
    callsPerDoc: 4,
    dailyCapPaid: 5000,
  },
};

export const AU_INVOICE_PRESETS = [
  {
    id: 'mixed_catering',
    label: 'Mixed GST + GST-Free Supply',
    stack: 'xero',
    workflow: 'ap_bill',
    docType: 'tax_invoice',
    supplierAbn: '51 824 753 556',
    taxableExGst: 400,
    gstFreeTotal: 165,
    importGstLine: 0,
    statedGst: 40,
    buyerIdPresent: 'yes',
    poVariancePct: 0,
    uomMismatch: 'no',
    monthlyVolume: 450,
  },
  {
    id: 'insurance_stamp',
    label: 'Insurance + Stamp Duty',
    stack: 'xero',
    workflow: 'ap_bill',
    docType: 'tax_invoice',
    supplierAbn: '53 004 085 616',
    taxableExGst: 2200,
    gstFreeTotal: 217.8,
    importGstLine: 0,
    statedGst: 220,
    buyerIdPresent: 'yes',
    poVariancePct: 0,
    uomMismatch: 'no',
    monthlyVolume: 300,
  },
  {
    id: 'bad_abn_ocr',
    label: 'OCR Bad ABN (47% Risk)',
    stack: 'xero',
    workflow: 'ap_bill',
    docType: 'tax_invoice',
    supplierAbn: '51 824 753 558',
    taxableExGst: 1450,
    gstFreeTotal: 0,
    importGstLine: 0,
    statedGst: 145,
    buyerIdPresent: 'yes',
    poVariancePct: 0,
    uomMismatch: 'no',
    monthlyVolume: 600,
  },
  {
    id: 'over_1000_no_buyer',
    label: '>= A$1,000 No Buyer ABN',
    stack: 'myob',
    workflow: 'ap_bill',
    docType: 'tax_invoice',
    supplierAbn: '51 824 753 556',
    taxableExGst: 1500,
    gstFreeTotal: 0,
    importGstLine: 0,
    statedGst: 150,
    buyerIdPresent: 'no',
    poVariancePct: 0,
    uomMismatch: 'no',
    monthlyVolume: 350,
  },
  {
    id: 'penny_rounding',
    label: 'GSTR 2000/17 Penny Drift',
    stack: 'xero',
    workflow: 'ap_bill',
    docType: 'tax_invoice',
    supplierAbn: '33 102 417 032',
    taxableExGst: 312.35,
    gstFreeTotal: 0,
    importGstLine: 0,
    statedGst: 31.27,
    buyerIdPresent: 'yes',
    poVariancePct: 0,
    uomMismatch: 'no',
    monthlyVolume: 800,
  },
  {
    id: 'cin7_import_customs',
    label: 'Cin7 Import 100%-GST Entry',
    stack: 'cin7',
    workflow: 'three_way_po',
    docType: 'tax_invoice',
    supplierAbn: '51 824 753 556',
    taxableExGst: 420,
    gstFreeTotal: 310,
    importGstLine: 1850,
    statedGst: 1892,
    buyerIdPresent: 'yes',
    poVariancePct: 0,
    uomMismatch: 'no',
    monthlyVolume: 500,
  },
];

export const AU_BENCHMARK_24_FIXTURES = [
  { id: 'AU-MIX-01', category: 'Mixed GST & GST-Free Lines', stack: 'xero', docType: 'tax_invoice', supplierAbn: '51824753556', buyerIdentityPresent: true, invoiceNumber: 'INV-4410', taxableExGst: 400.00, gstFreeTotal: 165.00, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 40.00, statedTotal: 605.00, expectedAction: 'DRAFT_WITH_SPLIT_TAX_CODES', expectedGst: 40.00, knownDuplicateNormalized: null, poVariancePct: 0, uomMismatch: false },
  { id: 'AU-MIX-02', category: 'Mixed GST & GST-Free Lines', stack: 'xero', docType: 'tax_invoice', supplierAbn: '53004085616', buyerIdentityPresent: true, invoiceNumber: 'POL-88219', taxableExGst: 2200.00, gstFreeTotal: 217.80, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 220.00, statedTotal: 2637.80, expectedAction: 'DRAFT_WITH_SPLIT_TAX_CODES', expectedGst: 220.00, knownDuplicateNormalized: null, poVariancePct: 0, uomMismatch: false },
  { id: 'AU-MIX-03', category: 'Mixed GST & GST-Free Lines', stack: 'myob', docType: 'tax_invoice', supplierAbn: '33102417032', buyerIdentityPresent: true, invoiceNumber: 'RENT-2026-12', taxableExGst: 4500.00, gstFreeTotal: 680.00, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 450.00, statedTotal: 5630.00, expectedAction: 'DRAFT_WITH_SPLIT_TAX_CODES', expectedGst: 450.00, knownDuplicateNormalized: null, poVariancePct: 0, uomMismatch: false },
  { id: 'AU-ABN-01', category: 'ABN Mod-89 & No-ABN Withholding', stack: 'xero', docType: 'tax_invoice', supplierAbn: '51824753558', buyerIdentityPresent: true, invoiceNumber: 'CONT-309', taxableExGst: 1450.00, gstFreeTotal: 0, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 145.00, statedTotal: 1595.00, expectedAction: 'QUARANTINE_INVALID_ABN', expectedGst: 145.00, knownDuplicateNormalized: null, poVariancePct: 0, uomMismatch: false },
  { id: 'AU-ABN-02', category: 'ABN Mod-89 & No-ABN Withholding', stack: 'myob', docType: 'tax_invoice', supplierAbn: '', buyerIdentityPresent: true, invoiceNumber: 'SUB-119', taxableExGst: 0, gstFreeTotal: 2400.00, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 0, statedTotal: 2400.00, expectedAction: 'QUARANTINE_NO_ABN_WITHHOLDING', expectedGst: 0, knownDuplicateNormalized: null, poVariancePct: 0, uomMismatch: false },
  { id: 'AU-ABN-03', category: 'ABN Mod-89 & No-ABN Withholding', stack: 'cin7', docType: 'tax_invoice', supplierAbn: '33102417035', buyerIdentityPresent: false, invoiceNumber: 'FRT-9021', taxableExGst: 800.00, gstFreeTotal: 0, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 80.00, statedTotal: 880.00, expectedAction: 'QUARANTINE_INVALID_ABN', expectedGst: 80.00, knownDuplicateNormalized: null, poVariancePct: 0, uomMismatch: false },
  { id: 'AU-ATO-01', category: 'ATO s 29-70 Threshold Rules', stack: 'xero', docType: 'tax_invoice', supplierAbn: '51824753556', buyerIdentityPresent: false, invoiceNumber: 'EQ-7741', taxableExGst: 1500.00, gstFreeTotal: 0, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 150.00, statedTotal: 1650.00, expectedAction: 'QUARANTINE_MISSING_BUYER_ID', expectedGst: 150.00, knownDuplicateNormalized: null, poVariancePct: 0, uomMismatch: false },
  { id: 'AU-ATO-02', category: 'ATO s 29-70 Threshold Rules', stack: 'myob', docType: 'tax_invoice', supplierAbn: '53004085616', buyerIdentityPresent: false, invoiceNumber: 'POS-99104', taxableExGst: 1000.00, gstFreeTotal: 0, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 100.00, statedTotal: 1100.00, expectedAction: 'QUARANTINE_MISSING_BUYER_ID', expectedGst: 100.00, knownDuplicateNormalized: null, poVariancePct: 0, uomMismatch: false },
  { id: 'AU-ATO-03', category: 'ATO s 29-70 Threshold Rules', stack: 'xero', docType: 'tax_invoice', supplierAbn: '33102417032', buyerIdentityPresent: false, invoiceNumber: 'STN-0041', taxableExGst: 60.00, gstFreeTotal: 0, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 6.00, statedTotal: 66.00, expectedAction: 'DRAFT_CLEAN', expectedGst: 6.00, knownDuplicateNormalized: null, poVariancePct: 0, uomMismatch: false },
  { id: 'AU-RND-01', category: 'GSTR 2000/17 Rounding Drift', stack: 'xero', docType: 'tax_invoice', supplierAbn: '51824753556', buyerIdentityPresent: true, invoiceNumber: 'EL-5188', taxableExGst: 312.35, gstFreeTotal: 0, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 31.27, statedTotal: 343.62, expectedAction: 'DRAFT_WITH_ROUNDING_ADJ', expectedGst: 31.24, knownDuplicateNormalized: null, poVariancePct: 0, uomMismatch: false },
  { id: 'AU-RND-02', category: 'GSTR 2000/17 Rounding Drift', stack: 'myob', docType: 'tax_invoice', supplierAbn: '53004085616', buyerIdentityPresent: true, invoiceNumber: 'PL-2081', taxableExGst: 845.15, gstFreeTotal: 0, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 84.54, statedTotal: 929.69, expectedAction: 'DRAFT_WITH_ROUNDING_ADJ', expectedGst: 84.52, knownDuplicateNormalized: null, poVariancePct: 0, uomMismatch: false },
  { id: 'AU-RND-03', category: 'GSTR 2000/17 Rounding Drift', stack: 'xero', docType: 'tax_invoice', supplierAbn: '33102417032', buyerIdentityPresent: true, invoiceNumber: 'IT-7712', taxableExGst: 1420.00, gstFreeTotal: 0, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 42.00, statedTotal: 1562.00, expectedAction: 'QUARANTINE_GST_MISMATCH', expectedGst: 142.00, knownDuplicateNormalized: null, poVariancePct: 0, uomMismatch: false },
  { id: 'AU-DUP-01', category: 'Duplicate Bill Normalisation', stack: 'xero', docType: 'tax_invoice', supplierAbn: '51824753556', buyerIdentityPresent: true, invoiceNumber: 'INV0412', taxableExGst: 950.00, gstFreeTotal: 0, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 95.00, statedTotal: 1045.00, expectedAction: 'BLOCK_DUPLICATE', expectedGst: 95.00, knownDuplicateNormalized: 'INV-0412', poVariancePct: 0, uomMismatch: false },
  { id: 'AU-DUP-02', category: 'Duplicate Bill Normalisation', stack: 'myob', docType: 'tax_invoice', supplierAbn: '53004085616', buyerIdentityPresent: true, invoiceNumber: '000881', taxableExGst: 1800.00, gstFreeTotal: 0, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 180.00, statedTotal: 1980.00, expectedAction: 'BLOCK_DUPLICATE', expectedGst: 180.00, knownDuplicateNormalized: '881', poVariancePct: 0, uomMismatch: false },
  { id: 'AU-DUP-03', category: 'Duplicate Bill Normalisation', stack: 'cin7', docType: 'tax_invoice', supplierAbn: '33102417032', buyerIdentityPresent: true, invoiceNumber: 'SI 9044', taxableExGst: 3200.00, gstFreeTotal: 0, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 320.00, statedTotal: 3520.00, expectedAction: 'BLOCK_DUPLICATE', expectedGst: 320.00, knownDuplicateNormalized: 'SI-9044', poVariancePct: 0, uomMismatch: false },
  { id: 'AU-CRD-01', category: 'Credit & Adjustment Notes', stack: 'xero', docType: 'credit_note', supplierAbn: '51824753556', buyerIdentityPresent: true, invoiceNumber: 'CN-2201', taxableExGst: 400.00, gstFreeTotal: 0, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 40.00, statedTotal: 440.00, expectedAction: 'ROUTE_CREDIT_NOTE', expectedGst: -40.00, knownDuplicateNormalized: null, poVariancePct: 0, uomMismatch: false },
  { id: 'AU-CRD-02', category: 'Credit & Adjustment Notes', stack: 'myob', docType: 'credit_note', supplierAbn: '53004085616', buyerIdentityPresent: true, invoiceNumber: 'ADJ-884', taxableExGst: 1100.00, gstFreeTotal: 0, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 110.00, statedTotal: 1210.00, expectedAction: 'ROUTE_CREDIT_NOTE', expectedGst: -110.00, knownDuplicateNormalized: null, poVariancePct: 0, uomMismatch: false },
  { id: 'AU-CRD-03', category: 'Credit & Adjustment Notes', stack: 'cin7', docType: 'credit_note', supplierAbn: '33102417032', buyerIdentityPresent: true, invoiceNumber: 'CRN-512', taxableExGst: 700.00, gstFreeTotal: 0, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 70.00, statedTotal: 770.00, expectedAction: 'ROUTE_CREDIT_NOTE', expectedGst: -70.00, knownDuplicateNormalized: null, poVariancePct: 0, uomMismatch: false },
  { id: 'AU-CIN-01', category: 'Cin7 3-Way PO & UoM Drift', stack: 'cin7', docType: 'tax_invoice', supplierAbn: '51824753556', buyerIdentityPresent: true, invoiceNumber: 'WH-6012', taxableExGst: 2400.00, gstFreeTotal: 0, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 240.00, statedTotal: 2640.00, expectedAction: 'QUARANTINE_PO_UOM', expectedGst: 240.00, knownDuplicateNormalized: null, poVariancePct: 0, uomMismatch: true },
  { id: 'AU-CIN-02', category: 'Cin7 3-Way PO & UoM Drift', stack: 'cin7', docType: 'tax_invoice', supplierAbn: '53004085616', buyerIdentityPresent: true, invoiceNumber: 'WH-6099', taxableExGst: 5420.00, gstFreeTotal: 0, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 542.00, statedTotal: 5962.00, expectedAction: 'QUARANTINE_PO_VARIANCE', expectedGst: 542.00, knownDuplicateNormalized: null, poVariancePct: 8.4, uomMismatch: false },
  { id: 'AU-CIN-03', category: 'Cin7 3-Way PO & UoM Drift', stack: 'cin7', docType: 'tax_invoice', supplierAbn: '33102417032', buyerIdentityPresent: true, invoiceNumber: 'WH-6110', taxableExGst: 3600.00, gstFreeTotal: 0, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 360.00, statedTotal: 3960.00, expectedAction: 'DRAFT_CLEAN', expectedGst: 360.00, knownDuplicateNormalized: null, poVariancePct: 0.2, uomMismatch: false },
  { id: 'AU-IMP-01', category: 'Import Customs & Landed-Cost GST', stack: 'cin7', docType: 'tax_invoice', supplierAbn: '51824753556', buyerIdentityPresent: true, invoiceNumber: 'IMP-4420', taxableExGst: 420.00, gstFreeTotal: 0, basExcludedTotal: 310.00, importGstOnlyLine: 1850.00, statedGst: 1892.00, statedTotal: 2622.00, expectedAction: 'QUARANTINE_IMPORT_GST_CODING', expectedGst: 1892.00, knownDuplicateNormalized: null, poVariancePct: 0, uomMismatch: false },
  { id: 'AU-IMP-02', category: 'Import Customs & Landed-Cost GST', stack: 'xero', docType: 'tax_invoice', supplierAbn: '53004085616', buyerIdentityPresent: true, invoiceNumber: 'CBR-1109', taxableExGst: 250.00, gstFreeTotal: 0, basExcludedTotal: 150.00, importGstOnlyLine: 940.00, statedGst: 965.00, statedTotal: 1365.00, expectedAction: 'QUARANTINE_IMPORT_GST_CODING', expectedGst: 965.00, knownDuplicateNormalized: null, poVariancePct: 0, uomMismatch: false },
  { id: 'AU-IMP-03', category: 'Import Customs & Landed-Cost GST', stack: 'myob', docType: 'tax_invoice', supplierAbn: '33102417032', buyerIdentityPresent: true, invoiceNumber: 'AIR-3302', taxableExGst: 180.00, gstFreeTotal: 1120.00, basExcludedTotal: 0, importGstOnlyLine: 0, statedGst: 18.00, statedTotal: 1318.00, expectedAction: 'DRAFT_WITH_SPLIT_TAX_CODES', expectedGst: 18.00, knownDuplicateNormalized: null, poVariancePct: 0, uomMismatch: false },
];

export const AU_BENCHMARK_DEC_2026 = {
  checkedDate: '13 December 2026',
  fixtureTotals: {
    totalCases: 24,
    naiveAPass: 2,
    naiveAPct: 8,
    standardBPass: 10,
    standardBPct: 42,
    deterministicCPass: 24,
    deterministicCPct: 100,
    naiveAGstErrorAud: 3351.17,
    naiveADupSignExposureAud: 12073.16,
    standardBGstErrorAud: 100.05,
    standardBDupExposureAud: 6545.00,
  },
  source: 'https://theaiconsultancy.com.au/xero-myob-cin7-ai-invoice-gst-benchmark-australia/',
};

/**
 * Evaluate a single benchmark fixture through the deterministic Australian gate.
 */
export function runFixtureDeterministicCheck(f) {
  const abn = validateAbnMod89(f.supplierAbn);
  const expectedLineGst = round2(Number(f.taxableExGst || 0) * 0.10 + Number(f.importGstOnlyLine || 0));
  const delta = round2(Math.abs(Number(f.statedGst || 0) - expectedLineGst));
  const isCredit = f.docType === 'credit_note';
  const dupFuzzy = Boolean(
    f.knownDuplicateNormalized &&
    normalizeAuInvoiceNumber(f.invoiceNumber) === normalizeAuInvoiceNumber(f.knownDuplicateNormalized)
  );

  let action = 'DRAFT_CLEAN';
  if (dupFuzzy) action = 'BLOCK_DUPLICATE';
  else if (isCredit) action = 'ROUTE_CREDIT_NOTE';
  else if (!f.supplierAbn && Number(f.statedTotal) > 82.5) action = 'QUARANTINE_NO_ABN_WITHHOLDING';
  else if (!abn.valid && Number(f.statedTotal) > 82.5) action = 'QUARANTINE_INVALID_ABN';
  else if (Number(f.statedTotal) >= 1000 && !f.buyerIdentityPresent) action = 'QUARANTINE_MISSING_BUYER_ID';
  else if (Number(f.importGstOnlyLine || 0) > 0) action = 'QUARANTINE_IMPORT_GST_CODING';
  else if (delta > 0.05) action = 'QUARANTINE_GST_MISMATCH';
  else if (f.uomMismatch) action = 'QUARANTINE_PO_UOM';
  else if (Number(f.poVariancePct || 0) > 2.0) action = 'QUARANTINE_PO_VARIANCE';
  else if (delta > 0 && delta <= 0.05) action = 'DRAFT_WITH_ROUNDING_ADJ';
  else if (Number(f.gstFreeTotal || 0) > 0 && Number(f.taxableExGst || 0) > 0) action = 'DRAFT_WITH_SPLIT_TAX_CODES';

  const gst = isCredit ? -expectedLineGst : expectedLineGst;
  return {
    id: f.id,
    category: f.category,
    action,
    expectedAction: f.expectedAction,
    gst,
    expectedGst: f.expectedGst,
    passed: action === f.expectedAction && Math.abs(gst - f.expectedGst) <= 0.05,
  };
}

/**
 * Execute all 24 Australian synthetic fixtures and summarise naive vs deterministic results.
 */
export function runBenchmarkSuite(fixtures = AU_BENCHMARK_24_FIXTURES) {
  const results = fixtures.map((f) => {
    const det = runFixtureDeterministicCheck(f);
    const naiveGst = round2(Number(f.statedTotal || 0) / 11);
    const naiveGstErrorAud = round2(Math.abs(naiveGst - f.expectedGst));
    return { ...det, naiveGst, naiveGstErrorAud };
  });
  const passed = results.filter((r) => r.passed).length;
  const totalNaiveGstErrorAud = round2(results.reduce((s, r) => s + r.naiveGstErrorAud, 0));
  return {
    totalCases: results.length,
    deterministicPassed: passed,
    deterministicPassPct: results.length ? Math.round((passed / results.length) * 100) : 0,
    totalNaiveGstErrorAud,
    referenceBaseline: AU_BENCHMARK_DEC_2026.fixtureTotals,
    results,
  };
}

export function buildAuAcceptanceChecklistCsv(stackId = 'xero') {
  const stack = AU_GST_BENCHMARK_STACKS[stackId] || AU_GST_BENCHMARK_STACKS.xero;
  const header = ['Gate ID', 'Control Area', 'Australian Deterministic Check', 'Failure Action', 'Target Stack', 'Sign-Off Owner'];
  const rows = [
    ['G-01', 'ABN Checksum', 'Run ATO weighted Modulus-89 validation (never 11-digit regex alone)', 'Quarantine to AP review', stack.label, '[Finance Lead]'],
    ['G-02', 'No-ABN Withholding', 'Flag missing/invalid ABN when supply > A$75 ex-GST (47% PAYG rule)', 'Hold payment until valid ABN or Statement by a Supplier', stack.label, '[AP Controller]'],
    ['G-03', 'ATO s 29-70 (< A$82.50)', 'Allow simplified receipt below A$82.50 inc-GST without full tax invoice fields', 'Post Draft with receipt attached', stack.label, '[Bookkeeper]'],
    ['G-04', 'ATO s 29-70 (>= A$1,000)', 'Require buyer entity name or buyer ABN on every tax invoice >= A$1,000 inc-GST', 'Quarantine and request compliant tax invoice', stack.label, '[BAS Agent]'],
    ['G-05', 'Mixed GST Lines', 'Sum taxable (10%) and GST-free (0%) lines separately; ban naive Total / 11 math', 'Map explicit line tax codes', stack.label, '[Engineer + BAS]'],
    ['G-06', 'Import 100%-GST Line', 'Detect freight-forwarder ATO import GST lines separately from agency fees and duty', 'Route to GSTONIMPORTS / IMP tax code review', stack.label, '[Finance Lead]'],
    ['G-07', 'GSTR 2000/17 Rounding', 'Reconcile stated PDF GST vs computed 10% line sum; log A$0.01-A$0.05 penny deltas', 'Flag rounding adjustment or quarantine if > A$0.05', stack.label, '[Engineer]'],
    ['G-08', 'Duplicate Normalisation', 'Strip spaces, hyphens, and leading zeros per supplier ABN + amount + date window', 'Block duplicate creation with idempotency key', stack.label, '[Engineer]'],
    ['G-09', 'Credit & Adjustment Notes', 'Detect credit/adjustment notes and parentheses "(amount)" to stop positive bill posting', 'Route to Supplier Credit Note endpoint', stack.label, '[AP Controller]'],
    ['G-10', 'Draft-Only Posting', 'Restrict API write scope to DRAFT status; payment batch release stays human-only', 'Reject autonomous Authorised posting', stack.label, '[CFO / Controller]'],
    ['G-11', 'Cin7 / ERP 3-Way Match', 'Verify SKU code, unit of measure (carton vs each), and price variance <= 2% against PO', 'Stop in exception queue on SKU/UoM/price drift', stack.label, '[Ops / Warehouse]'],
    ['G-12', 'Rate-Limit Backoff', `Handle ${stack.rateLimits} (${stack.errorQuirk})`, 'Queue with exponential backoff and retry log', stack.label, '[Engineer]'],
    ['G-13', 'Zero-Retention Commercial API', 'Ensure supplier PDFs never train external models (Privacy Act APP 8 & APP 11)', 'Verify written ZDR contract before live files', stack.label, '[IT / Privacy Lead]'],
    ['G-14', '50-File Sandbox Regression', 'Test 50 anonymised historical PDFs in staging before connecting live company file', 'Require >= 95% clean match & 0 silent GST errors', stack.label, '[Project Owner]'],
    ['G-15', 'Audit Trail & Source Link', 'Attach original PDF and extraction confidence JSON to every Draft bill record', 'Block posting without source PDF reference', stack.label, '[Auditor / BAS]'],
    ['G-16', 'Exception Queue SLA', 'Assign daily named owner for quarantined items so exceptions never stall payment runs', 'Daily digest alert for unresolved exceptions', stack.label, '[Finance Lead]'],
  ];
  return [header, ...rows].map((row) => row.map(csvEscape).join(',')).join('\n') + '\n';
}

/**
 * Full deterministic readiness evaluator for an Australian supplier bill or PO.
 */
export function evaluateAuInvoiceReadiness(raw = {}) {
  const stack = AU_GST_BENCHMARK_STACKS[raw.stack] || AU_GST_BENCHMARK_STACKS.xero;
  const workflow = ['ap_bill', 'sales_po', 'three_way_po'].includes(raw.workflow) ? raw.workflow : 'ap_bill';
  const docType = ['tax_invoice', 'credit_note', 'rcti', 'purchase_order'].includes(raw.docType) ? raw.docType : 'tax_invoice';
  const abnCheck = validateAbnMod89(raw.supplierAbn);

  const taxableExGst = Math.max(0, Math.min(10000000, Number(raw.taxableExGst) || 0));
  const gstFreeTotal = Math.max(0, Math.min(10000000, Number(raw.gstFreeTotal) || 0));
  const importGstLine = Math.max(0, Math.min(10000000, Number(raw.importGstLine) || 0));
  const expectedGst = round2(taxableExGst * 0.10 + importGstLine);
  const computedTotal = round2(taxableExGst + expectedGst + gstFreeTotal);
  const statedGst = raw.statedGst === '' || raw.statedGst === undefined || raw.statedGst === null
    ? expectedGst
    : Math.max(0, Math.min(10000000, Number(raw.statedGst) || 0));
  const statedTotal = round2(taxableExGst + statedGst + gstFreeTotal);
  const naiveDiv11Gst = round2(statedTotal / 11);
  const naiveGstErrorAud = round2(Math.abs(naiveDiv11Gst - expectedGst));
  const pennyDeltaAud = round2(Math.abs(statedGst - expectedGst));
  const buyerIdPresent = raw.buyerIdPresent !== 'no' && raw.buyerIdPresent !== false;
  const poVariancePct = Math.max(0, Math.min(100, Number(raw.poVariancePct) || 0));
  const uomMismatch = raw.uomMismatch === 'yes' || raw.uomMismatch === true;
  const monthlyVolume = Math.max(10, Math.min(50000, Math.round(Number(raw.monthlyVolume) || 450)));

  const flags = [];
  let severity = 'pass';

  const raise = (level, msg) => {
    flags.push(msg);
    const rank = { pass: 0, warn: 1, quarantine: 2, block: 3 };
    if (rank[level] > rank[severity]) severity = level;
  };

  let atoTier = 'Simplified receipt (<= A$82.50 inc-GST)';
  if (statedTotal >= 1000) atoTier = 'Full tax invoice >= A$1,000 inc-GST (buyer identity or ABN mandatory under s 29-70)';
  else if (statedTotal > 82.5) atoTier = 'Standard tax invoice A$82.50 to A$999.99 inc-GST (valid supplier ABN mandatory)';

  const noAbnWithholdingAud = (!abnCheck.valid && (taxableExGst + gstFreeTotal) > 75 && docType !== 'purchase_order')
    ? round2(statedTotal * 0.47)
    : 0;

  if (docType === 'credit_note') {
    raise('quarantine', 'Credit or Adjustment Note detected: route to Supplier Credit Note endpoint with negated GST so it never posts as a positive payable bill.');
  } else if (docType === 'rcti') {
    raise('warn', 'Recipient Created Tax Invoice (RCTI): verify written ATO RCTI agreement and GST registration status before auto-drafting.');
  }

  if (docType !== 'purchase_order' && statedTotal > 82.5) {
    if (abnCheck.empty) {
      raise('block', `Missing supplier ABN on supply over A$75 ex-GST: 47% No-ABN PAYG withholding exposure of A$${noAbnWithholdingAud.toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} unless a Statement by a Supplier applies.`);
    } else if (!abnCheck.valid) {
      raise('block', `Supplier ABN failed ATO Modulus-89 checksum (${abnCheck.reason}). Quarantine before payment to prevent 47% No-ABN withholding risk (A$${noAbnWithholdingAud.toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}).`);
    }
  }

  if (docType === 'tax_invoice' && statedTotal >= 1000 && !buyerIdPresent) {
    raise('quarantine', 'Invoice is A$1,000+ inc-GST without buyer identity or buyer ABN (breaches GST Act 1999 s 29-70; request compliant tax invoice before claiming GST credit).');
  }

  if (importGstLine > 0) {
    raise('quarantine', `Contains A$${importGstLine.toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} 100%-GST ATO import entry line: code separately to GSTONIMPORTS / IMP tax code rather than standard 10% expense GST.`);
  }

  if (pennyDeltaAud > 0.05) {
    raise('block', `Stated PDF GST (A$${statedGst.toFixed(2)}) differs from expected GST (A$${expectedGst.toFixed(2)}) by A$${pennyDeltaAud.toFixed(2)} (exceeds A$0.05 GSTR 2000/17 tolerance; likely OCR error or misclassified line).`);
  } else if (pennyDeltaAud > 0) {
    raise('warn', `Minor A$${pennyDeltaAud.toFixed(2)} GST rounding drift (within A$0.05 GSTR 2000/17 tolerance): post as Draft with explicit tax-rounding adjustment check.`);
  }

  if (gstFreeTotal > 0 && taxableExGst > 0) {
    raise('warn', `Mixed taxable + GST-free supply detected: naive Total / 11 extraction would misstate GST by A$${naiveGstErrorAud.toFixed(2)} on this single invoice. Enforce per-line tax codes.`);
  }

  if (workflow === 'three_way_po' && uomMismatch) {
    raise('quarantine', 'Unit-of-measure mismatch (e.g. carton vs each) between supplier invoice and ERP PO: halt before stock receipt and landed-cost posting.');
  }

  if (workflow === 'three_way_po' && poVariancePct > 2) {
    raise('quarantine', `Supplier price variance (${poVariancePct.toFixed(1)}%) exceeds 2.0% PO tolerance: route to purchasing manager before Draft approval.`);
  }

  const verdictMap = {
    pass: 'PASS TO DRAFT (Clean Deterministic Match)',
    warn: 'DRAFT WITH TAX-CODE / ROUNDING CHECK',
    quarantine: 'QUARANTINE TO HUMAN EXCEPTION QUEUE',
    block: 'BLOCK - ATO / BAS RISK DETECTED',
  };

  const dailyDocs = Math.ceil(monthlyVolume / 22);
  const dailyApiCalls = dailyDocs * stack.callsPerDoc;
  const dailyHeadroomPct = Math.max(0, Math.min(100, Math.round((1 - dailyApiCalls / stack.dailyCapPaid) * 100)));
  const estAutoDraftPct = workflow === 'three_way_po' ? 76 : 84;
  const estExceptionPct = 100 - estAutoDraftPct;

  const summary = flags.length
    ? flags[0]
    : `All deterministic Australian checks passed: valid Mod-89 ABN (${abnCheck.formatted || 'exempt under A$82.50'}), exact 10% GST reconciliation (A$${expectedGst.toFixed(2)}), and ATO s 29-70 compliance. Safe to post as Draft.`;

  return {
    severity,
    verdict: verdictMap[severity],
    summary,
    flags,
    abnCheck,
    atoTier,
    noAbnWithholdingAud,
    taxableExGst,
    gstFreeTotal,
    importGstLine,
    expectedGst,
    statedGst,
    computedTotal,
    statedTotal,
    naiveDiv11Gst,
    naiveGstErrorAud,
    pennyDeltaAud,
    stack,
    monthlyVolume,
    dailyDocs,
    dailyApiCalls,
    dailyHeadroomPct,
    estAutoDraftPct,
    estExceptionPct,
    checklistCsv: buildAuAcceptanceChecklistCsv(stack.id),
  };
}
