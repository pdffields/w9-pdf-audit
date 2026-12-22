import assert from 'node:assert/strict';
import test from 'node:test';
import { auditW9Pdf } from './cli.mjs';

test('passes clean flattened Rev. March 2024 W-9 with single %%EOF and zero metadata', () => {
	const pdf = Buffer.from(
		'%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n2 0 obj\n(Form W-9 Rev. March 2024 Line 3b)\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n',
		'latin1'
	);
	const res = auditW9Pdf(pdf);
	assert.equal(res.detectedRevision, 'Rev. March 2024');
	assert.equal(res.isFlattened, true);
	assert.equal(res.eofCount, 1);
	assert.equal(res.findings.length, 0);
});

test('flags unflattened widgets, old Oct 2018 revision, metadata, multiple %%EOF, and raw TIN patterns without echoing values', () => {
	const pdf = Buffer.from(
		`%PDF-1.7
1 0 obj
<< /Type /Catalog /AcroForm << /Fields [2 0 R] >> >>
endobj
2 0 obj
<< /Type /Annot /Subtype /Widget /FT /Tx /T (ssn) /V (123-45-6789) >>
endobj
3 0 obj
(Form W-9 Rev. October 2018)
endobj
trailer
<< /Root 1 0 R /Info 9 0 R >>
%%EOF
%%EOF
`,
		'latin1'
	);
	const res = auditW9Pdf(pdf);
	assert.equal(res.isFlattened, false);
	assert.equal(res.widgetCount, 1);
	assert.equal(res.ssnPatternCount, 1);
	assert.equal(res.eofCount, 2);
	assert.ok(res.detectedRevision.includes('October 2018'));
	assert.ok(!JSON.stringify(res).includes('123-45-6789'));
});

test('rejects invalid non-PDF input', () => {
	assert.throws(() => auditW9Pdf(Buffer.from('not a pdf')), /%PDF-/);
});
