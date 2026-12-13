# au-gst-invoice-validator

Zero-dependency MIT CLI and Node.js ES module for deterministic Australian accounts payable and purchase order validation before posting drafts into **Xero**, **MYOB Business / AccountRight**, or **Cin7 Core**.

Built to accompany the interactive browser validator and December 2026 Australian accounting benchmark at [theaiconsultancy.com.au/xero-myob-cin7-ai-invoice-gst-benchmark-australia/](https://theaiconsultancy.com.au/xero-myob-cin7-ai-invoice-gst-benchmark-australia/).

## Why this exists

Off-the-shelf OCR and LLM invoice parsers routinely divide invoice totals by 11 for GST and check ABNs with an 11-digit regex. Against real Australian supplier bills, those shortcuts fail silently on mixed GST + GST-free lines, insurance stamp duty, 100%-GST customs import entries, OCR digit swaps in ABNs, ATO s 29-70 tax-invoice thresholds, and formatting-drift duplicates (`INV0412` vs `INV-0412`).

Running the included **24-fixture Australian synthetic benchmark**:
- Naive `Total / 11` + 11-digit ABN regex: **2 / 24 (8%)** pass rate, **A$3,351.17** in silent BAS/GST errors.
- Standard line-item OCR without Australian rules: **10 / 24 (42%)** pass rate, **A$6,545.00** in missed formatting-drift duplicates.
- Deterministic Australian validation gate (`au-gst-invoice-validator`): **24 / 24 (100%)** pass rate.

## Quick start (npx / CLI)

```bash
# 1. Validate a single ABN with the ATO weighted Modulus-89 checksum
npx au-gst-invoice-validator --abn "51 824 753 556"

# 2. Evaluate a mixed GST + GST-free supplier bill for Xero
npx au-gst-invoice-validator \
  --abn "51 824 753 556" \
  --taxable 400 \
  --gst-free 165 \
  --stated-gst 40 \
  --stack xero

# 3. Run the 24-fixture Australian benchmark suite (supports --json)
npx au-gst-invoice-validator --benchmark

# 4. Export the 16-gate Australian acceptance checklist CSV for MYOB or Cin7
npx au-gst-invoice-validator --checklist --stack myob
```

## ES Module API

```js
import {
  validateAbnMod89,
  normalizeAuInvoiceNumber,
  evaluateAuInvoiceReadiness,
  runBenchmarkSuite,
} from 'au-gst-invoice-validator';

const abn = validateAbnMod89('51 824 753 556');
// { valid: true, formatted: '51 824 753 556', remainder: 0, ... }

const dupMatch = normalizeAuInvoiceNumber('INV0412') === normalizeAuInvoiceNumber('INV-0412');
// true

const gate = evaluateAuInvoiceReadiness({
  stack: 'xero',
  supplierAbn: '51 824 753 556',
  taxableExGst: 400,
  gstFreeTotal: 165,
  statedGst: 40,
});
// gate.expectedGst === 40, gate.naiveGstErrorAud === 15

const suite = runBenchmarkSuite();
// { totalCases: 24, deterministicPassed: 24, deterministicPassPct: 100, totalNaiveGstErrorAud: 3351.17 }
```

## Verified Australian stack limits (December 2026)

| Stack | Published API Limits | Throttling Quirk | Safe Posting Rule |
| --- | --- | --- | --- |
| **Xero Accounting API** | 5 concurrent; 60/min per tenant; 1,000/day (Starter) or 5,000/day (Paid) | HTTP 429 with `X-MinLimit-Remaining`, `X-DayLimit-Remaining`, `Retry-After` | Post `Status: "DRAFT"`, explicit `LineAmountTypes`, `GSTONIMPORTS` for 100%-GST customs entries |
| **MYOB Business & AccountRight** | 8 req/sec; 1,000,000/day per API key | Returns **HTTP 403 Forbidden** (`RateLimitError`), not HTTP 429 | Lock company-file tax code UIDs (`GST`, `FRE`, `N-T`, `IMP`) |
| **Cin7 Core (DEAR) + Xero Sync** | 60 calls/min per Cin7 key (+ Xero 60/min & 5,000/day downstream) | HTTP 503 or 429 on Cin7 minute breach | Enforce SKU + unit-of-measure (carton vs each) and `<= 2%` PO price tolerance |

## Statutory references

- *A New Tax System (Goods and Services Tax) Act 1999 (Cth)* s 29-70 (A$82.50 and A$1,000 tax invoice thresholds)
- ATO Ruling GSTR 2000/17 (GST rounding tolerances)
- Australian Business Register (ABR) Modulus-89 ABN format specification
- ATO PAYG No-ABN Withholding rules (47% above A$75 ex-GST)

*Engineering validator only, not tax or BAS agent advice.*

## Links and resources

- Interactive Browser Validator & 13 Dec 2026 AU Study: [theaiconsultancy.com.au/xero-myob-cin7-ai-invoice-gst-benchmark-australia/](https://theaiconsultancy.com.au/xero-myob-cin7-ai-invoice-gst-benchmark-australia/)
- Xero, MYOB, Cin7 & ERP Integration Guide: [theaiconsultancy.com.au/xero-erp-ai-integration-australia/](https://theaiconsultancy.com.au/xero-erp-ai-integration-australia/)
- Documentation & Live Browser Demo (GitHub Pages): [jeremy665.github.io/au-gst-invoice-validator/](https://jeremy665.github.io/au-gst-invoice-validator/)
- Companion Australian SMB AI Benchmark Dataset (CC-BY-4.0): [jeremy665.github.io/au-smb-ai-automation-benchmark-2026/](https://jeremy665.github.io/au-smb-ai-automation-benchmark-2026/)
- Published by: [The AI Consultancy Australia](https://theaiconsultancy.com.au/)

## License

MIT
