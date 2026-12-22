# w9-pdf-audit

Zero-dependency Node.js (`>=18`) MIT CLI to audit IRS Form W-9 PDFs before vendor onboarding or 1099-NEC filing. Detects superseded Rev. October 2018 vs Rev. March 2024 markers, unflattened AcroForm widgets, editable `/V` field values, incremental `%%EOF` revision trails, residual `/Info` & XMP metadata, and unencrypted TIN-shaped literals (counting without echoing sensitive numbers).

Need to fill, flatten, and scrub a Form W-9 (Rev. March 2024) locally in your browser with zero file uploads? Use the web companion at **[pdffields.com/fill-w9-pdf](https://www.pdffields.com/fill-w9-pdf)**.

## Quick Start

```bash
node cli.mjs w9.pdf
node cli.mjs w9.pdf --json
```

## Run Tests

```bash
npm test
```

## License

MIT License - Copyright (c) 2026 [PDFFields](https://www.pdffields.com)
