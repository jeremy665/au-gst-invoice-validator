# au-gst-invoice-validator (MIT CLI & ES Module)

Zero-dependency Node.js 18+ validation library for Australian accounts payable and purchase order automation before posting drafts into **Xero**, **MYOB Business / AccountRight**, or **Cin7 Core**.

- Interactive Browser Validator & 24-Case Study: [theaiconsultancy.com.au/xero-myob-cin7-ai-invoice-gst-benchmark-australia/](https://theaiconsultancy.com.au/xero-myob-cin7-ai-invoice-gst-benchmark-australia/)
- Direct Static Open Datasets (16 Dec 2026): [Blind 24-Invoice Pack (.csv)](https://theaiconsultancy.com.au/datasets/au-blind-24-invoice-vendor-pack-2026.csv) | [Blind 24-Invoice Pack (.json)](https://theaiconsultancy.com.au/datasets/au-blind-24-invoice-vendor-pack-2026.json) | [All 6 AU Open Datasets (/datasets/)](https://theaiconsultancy.com.au/datasets/)
- Xero, MYOB & Cin7 ERP Integration Guide: [theaiconsultancy.com.au/xero-erp-ai-integration-australia/](https://theaiconsultancy.com.au/xero-erp-ai-integration-australia/)
- Australian Buyer Calculators: [Claude Pricing Australia](https://theaiconsultancy.com.au/claude-pricing-australia/) | [ChatGPT Pricing Australia](https://theaiconsultancy.com.au/chatgpt-pricing-australia/) | [AI Agents Australia](https://theaiconsultancy.com.au/ai-agents-australia/) | [AI Consulting Sydney & NSW](https://theaiconsultancy.com.au/ai-consulting-sydney/)
- Published by: [The AI Consultancy Australia](https://theaiconsultancy.com.au/)
- npm Package: [npmjs.com/package/au-gst-invoice-validator](https://www.npmjs.com/package/au-gst-invoice-validator)
- GitHub Source: [github.com/jeremy665/au-gst-invoice-validator](https://github.com/jeremy665/au-gst-invoice-validator)

## 24-Fixture Australian Synthetic Benchmark Results
- Naive `Total / 11` + 11-digit ABN regex: **2 / 24 (8%)** pass rate, **A$3,351.17** in silent BAS/GST errors.
- Standard OCR without AU rules: **10 / 24 (42%)** pass rate, **A$6,545.00** in missed formatting-drift duplicates.
- Deterministic Australian gate (`au-gst-invoice-validator`): **24 / 24 (100%)** pass rate.

## CLI Usage
```bash
npx au-gst-invoice-validator --abn "51 824 753 556" --taxable 400 --gst-free 165 --stated-gst 40 --stack xero
npx au-gst-invoice-validator --benchmark
npx au-gst-invoice-validator --checklist --stack myob
```
