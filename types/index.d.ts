export interface AbnValidationResult {
  valid: boolean;
  empty: boolean;
  digits: string;
  formatted: string;
  remainder: number | null;
  reason: string;
}

export interface StackProfile {
  id: 'xero' | 'myob' | 'cin7' | 'multi_xero';
  label: string;
  rateLimits: string;
  errorQuirk: string;
  taxCodes: string;
  safePostingRule: string;
  callsPerDoc: number;
  dailyCapPaid: number;
}

export interface InvoiceEvaluationInput {
  stack?: 'xero' | 'myob' | 'cin7' | 'multi_xero';
  workflow?: 'ap_bill' | 'sales_po' | 'three_way_po';
  docType?: 'tax_invoice' | 'credit_note' | 'rcti' | 'purchase_order';
  supplierAbn?: string;
  taxableExGst?: number;
  gstFreeTotal?: number;
  importGstLine?: number;
  statedGst?: number;
  buyerIdPresent?: 'yes' | 'no' | boolean;
  poVariancePct?: number;
  uomMismatch?: 'yes' | 'no' | boolean;
  monthlyVolume?: number;
}

export interface InvoiceEvaluationResult {
  severity: 'pass' | 'warn' | 'quarantine' | 'block';
  verdict: string;
  summary: string;
  flags: string[];
  abnCheck: AbnValidationResult;
  atoTier: string;
  noAbnWithholdingAud: number;
  taxableExGst: number;
  gstFreeTotal: number;
  importGstLine: number;
  expectedGst: number;
  statedGst: number;
  computedTotal: number;
  statedTotal: number;
  naiveDiv11Gst: number;
  naiveGstErrorAud: number;
  pennyDeltaAud: number;
  stack: StackProfile;
  monthlyVolume: number;
  dailyDocs: number;
  dailyApiCalls: number;
  dailyHeadroomPct: number;
  estAutoDraftPct: number;
  estExceptionPct: number;
  checklistCsv: string;
}

export interface BenchmarkFixture {
  id: string;
  category: string;
  stack: string;
  docType: string;
  supplierAbn: string;
  buyerIdentityPresent: boolean;
  invoiceNumber: string;
  taxableExGst: number;
  gstFreeTotal: number;
  basExcludedTotal: number;
  importGstOnlyLine: number;
  statedGst: number;
  statedTotal: number;
  expectedAction: string;
  expectedGst: number;
  knownDuplicateNormalized: string | null;
  poVariancePct: number;
  uomMismatch: boolean;
}

export interface FixtureCheckResult {
  id: string;
  category: string;
  action: string;
  expectedAction: string;
  gst: number;
  expectedGst: number;
  passed: boolean;
}

export interface BenchmarkSuiteResult {
  totalCases: number;
  deterministicPassed: number;
  deterministicPassPct: number;
  totalNaiveGstErrorAud: number;
  referenceBaseline: Record<string, number>;
  results: Array<FixtureCheckResult & { naiveGst: number; naiveGstErrorAud: number }>;
}

export const AU_GST_BENCHMARK_STACKS: Record<string, StackProfile>;
export const AU_INVOICE_PRESETS: Array<Record<string, unknown>>;
export const AU_BENCHMARK_24_FIXTURES: BenchmarkFixture[];
export const AU_BENCHMARK_DEC_2026: {
  checkedDate: string;
  fixtureTotals: Record<string, number>;
  source: string;
};

export function validateAbnMod89(raw: string | number | null | undefined): AbnValidationResult;
export function normalizeAuInvoiceNumber(raw: string | number | null | undefined): string;
export function runFixtureDeterministicCheck(fixture: BenchmarkFixture): FixtureCheckResult;
export function runBenchmarkSuite(fixtures?: BenchmarkFixture[]): BenchmarkSuiteResult;
export function buildAuAcceptanceChecklistCsv(stackId?: string): string;
export function evaluateAuInvoiceReadiness(input?: InvoiceEvaluationInput): InvoiceEvaluationResult;
