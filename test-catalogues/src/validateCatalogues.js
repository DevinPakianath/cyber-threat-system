const assert = require('assert');
const path = require('path');
const ExcelJS = require('exceljs');

const EXPECTED = [
  { file: 'Appium-300-Test-Cases.xlsx', prefix: 'APPIUM-' },
  { file: 'Selenium-300-Test-Cases.xlsx', prefix: 'SELENIUM-' },
  { file: 'Load-Testing-300-Test-Cases.xlsx', prefix: 'LOAD-' },
  { file: 'Security-300-Test-Cases.xlsx', prefix: 'SECURITY-' },
];

async function main() {
  const outDir = path.resolve(__dirname, '../output');
  let grandTotal = 0;

  for (const spec of EXPECTED) {
    const filePath = path.join(outDir, spec.file);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(filePath);

    const tcWs = wb.getWorksheet('Test Cases');
    const sumWs = wb.getWorksheet('Summary');
    assert(tcWs, `${spec.file}: missing 'Test Cases' sheet`);
    assert(sumWs, `${spec.file}: missing 'Summary' sheet`);

    const ids = new Set();
    const titles = new Set();
    let count = 0;

    tcWs.eachRow((row, rowNum) => {
      if (rowNum === 1) return;
      const id = String(row.getCell(1).value || '').trim();
      const title = String(row.getCell(3).value || '').trim();
      const execStatus = String(row.getCell(8).value || '').trim();
      const autoStatus = String(row.getCell(9).value || '').trim();

      assert(id.startsWith(spec.prefix), `${spec.file} row ${rowNum}: unexpected ID ${id}`);
      assert(!ids.has(id), `${spec.file}: duplicate ID ${id}`);
      assert(!titles.has(title), `${spec.file}: duplicate title ${title}`);
      assert.strictEqual(execStatus, 'NOT EXECUTED', `${spec.file} ${id}: expected NOT EXECUTED`);
      assert(['PLANNED', 'SAMPLE'].includes(autoStatus), `${spec.file} ${id}: invalid automationStatus ${autoStatus}`);

      ids.add(id);
      titles.add(title);
      count += 1;
    });

    assert.strictEqual(count, 300, `${spec.file}: expected 300 rows, got ${count}`);
    grandTotal += count;
    console.log(`VALIDATED ${spec.file}: ${count} unique cases (NOT EXECUTED)`);
  }

  assert.strictEqual(grandTotal, 1200, `Expected 1200 total cases, got ${grandTotal}`);
  console.log(`ALL_CATALOGUES_VALID: ${grandTotal} total unique entries`);
}

main().catch((err) => {
  console.error('Validation failed:', err);
  process.exit(1);
});
