#!/usr/bin/env node
/**
 * w9-pdf-audit
 * Zero-dependency MIT CLI to audit IRS Form W-9 PDFs for form revision markers,
 * unflattened AcroForm widgets, editable SSN/EIN field values, residual /Info & XMP metadata,
 * active JavaScript, and incremental %%EOF revision chains.
 *
 * Web companion (fill, flatten & scrub Form W-9 locally in browser RAM):
 * https://www.pdffields.com/fill-w9-pdf
 */

import fs from 'node:fs';
import path from 'node:path';

export const MAX_FILE_BYTES = 50 * 1024 * 1024;

export function auditW9Pdf(buffer) {
	if (!Buffer.isBuffer(buffer) && !(buffer instanceof Uint8Array)) {
		throw new Error('Input must be a Buffer or Uint8Array.');
	}
	if (buffer.byteLength === 0) throw new Error('Input PDF is empty.');
	if (buffer.byteLength > MAX_FILE_BYTES) {
		throw new Error('Input exceeds 50 MB limit.');
	}
	const head = Buffer.from(buffer.subarray(0, 1024)).toString('latin1');
	if (!head.includes('%PDF-')) {
		throw new Error('Invalid PDF: %PDF- header not found.');
	}

	const raw = Buffer.from(buffer).toString('latin1');
	const eofCount = (raw.match(/%%EOF/g) || []).length;
	const hasAcroForm = /\/AcroForm\b/.test(raw);
	const widgetCount = (raw.match(/\/Subtype\s*\/Widget\b/g) || []).length;
	const hasEditableFieldValues = /\/FT\s*\/Tx\b[\s\S]{0,400}?\/V\s*\([^)]+\)/.test(raw);
	const hasJavaScript = /\/(?:JavaScript|JS)\b/.test(raw);
	const hasInfoRef = /\/Info\s+\d+\s+\d+\s+R\b/.test(raw);
	const hasXmpMetadata = /\/Type\s*\/Metadata\b|<x:xmpmeta\b/.test(raw);
	const isEncrypted = /\/Encrypt\b/.test(raw);

	// Detect Rev. March 2024 vs older Oct 2018 markers when uncompressed text is visible
	let detectedRevision = 'unknown';
	if (/Rev\.\s*March\s*2024|Line\s*3b/i.test(raw)) {
		detectedRevision = 'Rev. March 2024';
	} else if (/Rev\.\s*October\s*2018/i.test(raw)) {
		detectedRevision = 'Rev. October 2018 (superseded)';
	}

	// Count SSN (XXX-XX-XXXX) or EIN (XX-XXXXXXX) shaped literals in uncompressed field/content streams
	// Never print the raw SSN/EIN values in output!
	const ssnPatternCount = (raw.match(/\b\d{3}-\d{2}-\d{4}\b/g) || []).length;
	const einPatternCount = (raw.match(/\b\d{2}-\d{7}\b/g) || []).length;

	const findings = [];
	if (detectedRevision.includes('superseded')) {
		findings.push('Older Form W-9 (Rev. October 2018) marker detected; IRS updated W-9 to Rev. March 2024 with Line 3b.');
	}
	if (hasAcroForm || widgetCount > 0) {
		findings.push(`Unflattened AcroForm widgets present (${widgetCount} widget(s)); flatten before emailing completed W-9s.`);
	}
	if (hasEditableFieldValues) {
		findings.push('Populated editable text field values (/V) remain in AcroForm dictionary.');
	}
	if (eofCount > 1) {
		findings.push(`Multiple incremental %%EOF revisions (${eofCount}) may retain prior edits or deleted TINs.`);
	}
	if (hasInfoRef || hasXmpMetadata) {
		findings.push('Residual PDF metadata (/Info or XMP /Metadata) present.');
	}
	if (hasJavaScript) {
		findings.push('Embedded PDF JavaScript (/JS or /JavaScript) detected.');
	}
	if (!isEncrypted && (ssnPatternCount > 0 || einPatternCount > 0)) {
		findings.push(`Unencrypted TIN-shaped numeric literal(s) detected in raw PDF stream (SSN-like: ${ssnPatternCount}, EIN-like: ${einPatternCount}).`);
	}

	return {
		fileBytes: buffer.byteLength,
		detectedRevision,
		isFlattened: !hasAcroForm && widgetCount === 0,
		widgetCount,
		hasEditableFieldValues,
		eofCount,
		hasInfoRef,
		hasXmpMetadata,
		hasJavaScript,
		isEncrypted,
		ssnPatternCount,
		einPatternCount,
		findings
	};
}

function runCli(argv) {
	const args = argv.slice(2);
	if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
		console.log(`w9-pdf-audit v1.0.0
Audit IRS Form W-9 PDFs for form revision, unflattened AcroForm fields, metadata leaks, and %%EOF revisions.

Usage:
  node cli.mjs <w9.pdf> [--json]

Web companion (fill, flatten & scrub Form W-9 locally in browser RAM):
  https://www.pdffields.com/fill-w9-pdf`);
		process.exit(0);
	}
	const jsonOut = args.includes('--json');
	const filePath = args.find((a) => !a.startsWith('-'));
	if (!filePath) {
		console.error('Error: missing input PDF path.');
		process.exit(1);
	}
	const report = auditW9Pdf(fs.readFileSync(path.resolve(filePath)));
	if (jsonOut) {
		console.log(JSON.stringify(report, null, 2));
		process.exit(report.findings.length > 0 ? 2 : 0);
	}
	console.log(`File:      ${path.basename(filePath)} (${report.fileBytes} bytes)`);
	console.log(`Revision:  ${report.detectedRevision}`);
	console.log(`Flattened: ${report.isFlattened ? 'YES' : `NO (${report.widgetCount} widgets)`}`);
	console.log(`Hygiene:   %%EOF=${report.eofCount} | /Info=${report.hasInfoRef} | XMP=${report.hasXmpMetadata} | Encrypted=${report.isEncrypted}`);
	if (report.findings.length > 0) {
		console.log('Findings:');
		for (const f of report.findings) console.log(`  - ${f}`);
	} else {
		console.log('Status:    CLEAN (flattened, single revision, zero metadata leaks)');
	}
}

if (import.meta.url === `file://${process.argv[1]}`) {
	runCli(process.argv);
}
