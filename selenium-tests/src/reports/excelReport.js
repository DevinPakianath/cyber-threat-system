const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');

const COLORS = {
  headerBg: 'FF0F172A',
  headerText: 'FF00FFD5',
  subHeaderBg: 'FF1E293B',
  subHeaderText: 'FFF8FAFC',
  passBg: 'FFD1FAE5',
  passText: 'FF065F46',
  failBg: 'FFFEE2E2',
  failText: 'FF991B1B',
  skipBg: 'FFFEF3C7',
  skipText: 'FF92400E',
  border: 'FFCBD5E1',
  zebraBg: 'FFF8FAFC',
};

function styleHeaderRow(row) {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: COLORS.headerText }, size: 11 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerBg } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: COLORS.border } },
      bottom: { style: 'medium', color: { argb: COLORS.headerText } },
      left: { style: 'thin', color: { argb: COLORS.border } },
      right: { style: 'thin', color: { argb: COLORS.border } },
    };
  });
}

function applyStatusStyle(cell, status) {
  const s = String(status || '').toUpperCase();
  if (s === 'PASS' || s.startsWith('PASS')) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.passBg } };
    cell.font = { bold: true, color: { argb: COLORS.passText } };
  } else if (s === 'FAIL' || s.startsWith('FAIL')) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.failBg } };
    cell.font = { bold: true, color: { argb: COLORS.failText } };
  } else if (s === 'SKIPPED' || s.startsWith('SKIPPED')) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.skipBg } };
    cell.font = { bold: true, color: { argb: COLORS.skipText } };
  }
}

async function generateExcelReport({
  reportsDir,
  summary,
  results,
  rbacMatrix,
  accountsInfo,
  meta,
}) {
  if (!fs.existsSync(reportsDir)) {
    fs.mkdirSync(reportsDir, { recursive: true });
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'CTI Guard Selenium QA Suite';
  workbook.created = new Date();

  // ===========================================================================
  // 1. EXECUTIVE SUMMARY
  // ===========================================================================
  const summarySheet = workbook.addWorksheet('Executive Summary', {
    views: [{ showGridLines: true }],
  });

  summarySheet.columns = [
    { width: 32 },
    { width: 42 },
    { width: 22 },
    { width: 24 },
  ];

  summarySheet.mergeCells('A1:D1');
  const titleCell = summarySheet.getCell('A1');
  titleCell.value = 'CTI Guard — Selenium End-to-End Test Analysis Report';
  titleCell.font = { bold: true, size: 16, color: { argb: COLORS.headerText } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerBg } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  summarySheet.getRow(1).height = 34;

  const metaRows = [
    ['Application', 'CTI Guard Web Application (React + Express + MongoDB Atlas)'],
    ['Target Frontend URL', meta.baseUrl],
    ['Target Backend API', meta.apiBaseUrl],
    ['Browser / Mode', `${meta.browser} (${meta.headless ? 'Headless' : 'Visible UI'})`],
    ['Execution Started', summary.startedAt],
    ['Execution Finished', summary.finishedAt],
    ['Total Duration', `${(summary.totalDurationMs / 1000).toFixed(2)} seconds`],
  ];

  let rIdx = 3;
  summarySheet.getCell(`A${rIdx}`).value = 'Run Metadata';
  summarySheet.getCell(`B${rIdx}`).value = 'Value';
  styleHeaderRow(summarySheet.getRow(rIdx));
  rIdx++;

  metaRows.forEach(([k, v]) => {
    const row = summarySheet.getRow(rIdx++);
    row.getCell(1).value = k;
    row.getCell(1).font = { bold: true };
    row.getCell(2).value = v;
    row.eachCell((c) => {
      c.border = {
        top: { style: 'thin', color: { argb: COLORS.border } },
        bottom: { style: 'thin', color: { argb: COLORS.border } },
        left: { style: 'thin', color: { argb: COLORS.border } },
        right: { style: 'thin', color: { argb: COLORS.border } },
      };
    });
  });

  rIdx += 1;
  summarySheet.getCell(`A${rIdx}`).value = 'KPI Metric';
  summarySheet.getCell(`B${rIdx}`).value = 'Count / Formula';
  styleHeaderRow(summarySheet.getRow(rIdx));
  rIdx++;

  const lastDetailRow = results.length + 1;
  const kpiRows = [
    ['Total Test Cases', { formula: `COUNTA('Detailed Test Cases'!A2:A${lastDetailRow})`, result: summary.total }, ''],
    ['Passed', { formula: `COUNTIF('Detailed Test Cases'!H2:H${lastDetailRow},"PASS")`, result: summary.passed }, 'PASS'],
    ['Failed', { formula: `COUNTIF('Detailed Test Cases'!H2:H${lastDetailRow},"FAIL")`, result: summary.failed }, 'FAIL'],
    ['Skipped', { formula: `COUNTIF('Detailed Test Cases'!H2:H${lastDetailRow},"SKIPPED")`, result: summary.skipped }, 'SKIPPED'],
    [
      'Executed Pass Rate (%)',
      {
        formula: `IFERROR(ROUND((B${rIdx + 1}/(B${rIdx + 1}+B${rIdx + 2}))*100,2),0)`,
        result: summary.passRate,
      },
      '',
    ],
  ];

  kpiRows.forEach(([label, val, badge]) => {
    const row = summarySheet.getRow(rIdx++);
    row.getCell(1).value = label;
    row.getCell(1).font = { bold: true };
    row.getCell(2).value = val;
    row.getCell(2).alignment = { horizontal: 'left' };
    if (badge) applyStatusStyle(row.getCell(2), badge);
    row.eachCell((c) => {
      c.border = {
        top: { style: 'thin', color: { argb: COLORS.border } },
        bottom: { style: 'thin', color: { argb: COLORS.border } },
        left: { style: 'thin', color: { argb: COLORS.border } },
        right: { style: 'thin', color: { argb: COLORS.border } },
      };
    });
  });

  // ===========================================================================
  // 2. DETAILED TEST CASES
  // ===========================================================================
  const detailSheet = workbook.addWorksheet('Detailed Test Cases', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  detailSheet.columns = [
    { header: 'Test ID', key: 'id', width: 12 },
    { header: 'Module', key: 'moduleName', width: 24 },
    { header: 'Role', key: 'role', width: 16 },
    { header: 'Test Scenario', key: 'scenario', width: 32 },
    { header: 'Steps Executed', key: 'steps', width: 42 },
    { header: 'Expected Result', key: 'expected', width: 34 },
    { header: 'Actual Result', key: 'actual', width: 40 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Duration (ms)', key: 'durationMs', width: 14 },
    { header: 'Timestamp', key: 'timestamp', width: 24 },
    { header: 'Screenshot', key: 'screenshotPath', width: 36 },
    { header: 'Error Details', key: 'errorDetails', width: 36 },
  ];

  styleHeaderRow(detailSheet.getRow(1));
  detailSheet.autoFilter = 'A1:L1';

  results.forEach((rec, idx) => {
    const row = detailSheet.addRow(rec);
    row.height = 36;
    row.eachCell((cell, colNumber) => {
      cell.alignment = { vertical: 'top', horizontal: colNumber === 8 || colNumber === 9 ? 'center' : 'left', wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: COLORS.border } },
        bottom: { style: 'thin', color: { argb: COLORS.border } },
        left: { style: 'thin', color: { argb: COLORS.border } },
        right: { style: 'thin', color: { argb: COLORS.border } },
      };
      if (idx % 2 === 1 && colNumber !== 8) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.zebraBg } };
      }
    });
    applyStatusStyle(row.getCell(8), rec.status);
  });

  // ===========================================================================
  // 3. MODULE ANALYSIS (FORMULA-DRIVEN)
  // ===========================================================================
  const moduleSheet = workbook.addWorksheet('Module Analysis', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  moduleSheet.columns = [
    { header: 'Module', key: 'module', width: 28 },
    { header: 'Total Cases', key: 'total', width: 14 },
    { header: 'Passed', key: 'passed', width: 14 },
    { header: 'Failed', key: 'failed', width: 14 },
    { header: 'Skipped', key: 'skipped', width: 14 },
    { header: 'Executed Pass Rate (%)', key: 'rate', width: 22 },
  ];
  styleHeaderRow(moduleSheet.getRow(1));

  const uniqueModules = [...new Set(results.map((r) => r.moduleName))];
  uniqueModules.forEach((mod, idx) => {
    const rowNum = idx + 2;
    const modRows = results.filter((r) => r.moduleName === mod);
    const pCount = modRows.filter((r) => r.status === 'PASS').length;
    const fCount = modRows.filter((r) => r.status === 'FAIL').length;
    const sCount = modRows.filter((r) => r.status === 'SKIPPED').length;
    const rate = pCount + fCount > 0 ? Number(((pCount / (pCount + fCount)) * 100).toFixed(2)) : 0;

    const row = moduleSheet.addRow({
      module: mod,
      total: { formula: `COUNTIF('Detailed Test Cases'!B2:B${lastDetailRow},A${rowNum})`, result: modRows.length },
      passed: { formula: `COUNTIFS('Detailed Test Cases'!B2:B${lastDetailRow},A${rowNum},'Detailed Test Cases'!H2:H${lastDetailRow},"PASS")`, result: pCount },
      failed: { formula: `COUNTIFS('Detailed Test Cases'!B2:B${lastDetailRow},A${rowNum},'Detailed Test Cases'!H2:H${lastDetailRow},"FAIL")`, result: fCount },
      skipped: { formula: `COUNTIFS('Detailed Test Cases'!B2:B${lastDetailRow},A${rowNum},'Detailed Test Cases'!H2:H${lastDetailRow},"SKIPPED")`, result: sCount },
      rate: { formula: `IFERROR(ROUND((C${rowNum}/(C${rowNum}+D${rowNum}))*100,2),0)`, result: rate },
    });

    row.eachCell((c) => {
      c.border = {
        top: { style: 'thin', color: { argb: COLORS.border } },
        bottom: { style: 'thin', color: { argb: COLORS.border } },
        left: { style: 'thin', color: { argb: COLORS.border } },
        right: { style: 'thin', color: { argb: COLORS.border } },
      };
    });
  });

  if (uniqueModules.length > 0) {
    const totalRowNum = uniqueModules.length + 2;
    const lastModRow = uniqueModules.length + 1;
    const totalRow = moduleSheet.addRow({
      module: 'TOTAL',
      total: { formula: `SUM(B2:B${lastModRow})`, result: summary.total },
      passed: { formula: `SUM(C2:C${lastModRow})`, result: summary.passed },
      failed: { formula: `SUM(D2:D${lastModRow})`, result: summary.failed },
      skipped: { formula: `SUM(E2:E${lastModRow})`, result: summary.skipped },
      rate: { formula: `IFERROR(ROUND((C${totalRowNum}/(C${totalRowNum}+D${totalRowNum}))*100,2),0)`, result: summary.passRate },
    });
    totalRow.eachCell((c) => {
      c.font = { bold: true };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.subHeaderBg } };
      c.font = { bold: true, color: { argb: COLORS.subHeaderText } };
    });
  }

  // ===========================================================================
  // 4. ROLE & RBAC MATRIX
  // ===========================================================================
  const rbacSheet = workbook.addWorksheet('Role & RBAC Matrix', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  rbacSheet.columns = [
    { header: 'Feature / Permission', key: 'feature', width: 34 },
    { header: 'Admin', key: 'admin', width: 20 },
    { header: 'Manager', key: 'manager', width: 20 },
    { header: 'Employee', key: 'employee', width: 20 },
    { header: 'Unauthenticated', key: 'unauthenticated', width: 20 },
    { header: 'Verification Notes', key: 'notes', width: 44 },
  ];
  styleHeaderRow(rbacSheet.getRow(1));

  rbacMatrix.forEach((item) => {
    const row = rbacSheet.addRow(item);
    row.height = 24;
    row.eachCell((c, colNum) => {
      c.alignment = { vertical: 'middle', horizontal: colNum >= 2 && colNum <= 5 ? 'center' : 'left', wrapText: true };
      c.border = {
        top: { style: 'thin', color: { argb: COLORS.border } },
        bottom: { style: 'thin', color: { argb: COLORS.border } },
        left: { style: 'thin', color: { argb: COLORS.border } },
        right: { style: 'thin', color: { argb: COLORS.border } },
      };
      if (colNum >= 2 && colNum <= 5) {
        applyStatusStyle(c, c.value);
      }
    });
  });

  // ===========================================================================
  // 5. TEST ACCOUNTS SUMMARY (NO ADMIN SECRETS EXPOSED)
  // ===========================================================================
  const acctSheet = workbook.addWorksheet('Test Accounts Summary', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  acctSheet.columns = [
    { header: 'Account Label', key: 'label', width: 28 },
    { header: 'Role', key: 'role', width: 14 },
    { header: 'Username', key: 'username', width: 24 },
    { header: 'Email', key: 'email', width: 34 },
    { header: 'Password Note', key: 'passwordNote', width: 32 },
  ];
  styleHeaderRow(acctSheet.getRow(1));

  accountsInfo.forEach((a) => {
    const row = acctSheet.addRow(a);
    row.eachCell((c) => {
      c.border = {
        top: { style: 'thin', color: { argb: COLORS.border } },
        bottom: { style: 'thin', color: { argb: COLORS.border } },
        left: { style: 'thin', color: { argb: COLORS.border } },
        right: { style: 'thin', color: { argb: COLORS.border } },
      };
    });
  });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filePath = path.join(reportsDir, `CTI_Guard_Selenium_E2E_Report_${stamp}.xlsx`);
  await workbook.xlsx.writeFile(filePath);
  return filePath;
}

module.exports = { generateExcelReport };
