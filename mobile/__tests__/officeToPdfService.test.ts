import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import {
  parseDocxBytesToHtml,
  parseXlsxBytesToHtml,
} from '../src/services/office/officeToPdfService';

describe('officeToPdfService offline DOCX & XLSX parsing', () => {
  it('parses .docx XML headings, formatting, and tables while escaping HTML', async () => {
    const zip = new JSZip();
    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p>
            <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
            <w:r><w:t>Quarterly Offline Report</w:t></w:r>
          </w:p>
          <w:p>
            <w:r><w:b/><w:t>Summary:</w:t></w:r>
            <w:r><w:t> Value &lt;script&gt;safe&lt;/script&gt;</w:t></w:r>
          </w:p>
          <w:tbl>
            <w:tr>
              <w:tc><w:p><w:r><w:t>Item</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>Total</w:t></w:r></w:p></w:tc>
            </w:tr>
            <w:tr>
              <w:tc><w:p><w:r><w:t>Licenses</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>42</w:t></w:r></w:p></w:tc>
            </w:tr>
          </w:tbl>
        </w:body>
      </w:document>`;

    zip.file('word/document.xml', documentXml);
    const docxBytes = await zip.generateAsync({ type: 'uint8array' });

    const html = await parseDocxBytesToHtml(docxBytes, 'Report');
    expect(html).toContain('<h1>Quarterly Offline Report</h1>');
    expect(html).toContain('<strong>Summary:</strong>');
    expect(html).toContain('&lt;script&gt;safe&lt;/script&gt;');
    expect(html).not.toContain('<script>safe</script>');
    expect(html).toContain('<table><tr><th>Item</th><th>Total</th></tr><tr><td>Licenses</td><td>42</td></tr></table>');
  });

  it('parses .xlsx worksheets into paginated HTML tables', () => {
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      ['Region', 'Units'],
      ['North', 120],
      ['South', 95],
    ]);
    XLSX.utils.book_append_sheet(workbook, sheet, 'Sales');

    const xlsxArray = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const html = parseXlsxBytesToHtml(new Uint8Array(xlsxArray), 'Sales');

    expect(html).toContain('<h2>Sales</h2>');
    expect(html).toContain('<th>Region</th><th>Units</th>');
    expect(html).toContain('<td>North</td><td>120</td>');
    expect(html).toContain('<td>South</td><td>95</td>');
  });
});
