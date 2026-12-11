const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');

const COLORS = {
  navy: 'FF0F172A',
  indigo: 'FF1E293B',
  accent: 'FF2563EB',
  white: 'FFFFFFFF',
  lightBg: 'FFF8FAFC',
  border: 'FFCBD5E1',
  passBg: 'FFDCFCE7',
  passFg: 'FF166534',
  failBg: 'FFFEE2E2',
  failFg: 'FF991B1B',
  skipBg: 'FFFEF3C7',
  skipFg: 'FF92400E',
};

function styleHeaderRow(row, bgArgb = COLORS.indigo) {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: COLORS.white }, size: 11 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: COLORS.border } },
      bottom: { style: 'thin', color: { argb: COLORS.border } },
      left: { style: 'thin', color: { argb: COLORS.border } },
      right: { style: 'thin', color: { argb: COLORS.border } },
    };
  });
}

function applyStatusStyle(cell, status) {
  const s = String(status || '').toUpperCase();
  if (s === 'PASS' || s === 'ALLOWED') {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.passBg } };
    cell.font = { bold: true, color: { argb: COLORS.passFg } };
  } else if (s === 'FAIL' || s === 'DENIED') {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.failBg } };
    cell.font = { bold: true, color: { argb: COLORS.failFg } };
  } else {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.skipBg } };
    cell.font = { bold: true, color: { argb: COLORS.skipFg } };
  }
  cell.alignment = { vertical: 'middle', horizontal: 'center' };
}

function addBorders(row) {
  row.eachCell((cell) => {
    cell.border = {
      top: { style: 'thin', color: { argb: COLORS.border } },
      bottom: { style: 'thin', color: { argb: COLORS.border } },
      left: { style: 'thin', color: { argb: COLORS.border } },
      right: { style: 'thin', color: { argb: COLORS.border } },
    };
  });
}

async function generateExcelReport(runner, outputDir) {
  fs.mkdirSync(outputDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outPath = path.join(outputDir, `CTI_Guard_Mobile_Appium_Report_${stamp}.xlsx`);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'CTI Guard Appium E2E Suite';
  wb.created = new Date();

  const env = runner.environment || {};
  const results = runner.results || [];
  const lastCaseRow = Math.max(2, results.length + 1);

  // 1. Executive Summary
  const summaryWs = wb.addWorksheet('Executive Summary', {
    views: [{ showGridLines: true }],
  });
  summaryWs.columns = [
    { width: 28 },
    { width: 32 },
    { width: 26 },
    { width: 30 },
  ];

  summaryWs.mergeCells('A1:D1');
  const titleCell = summaryWs.getCell('A1');
  titleCell.value = 'CTI GUARD — ANDROID APPIUM E2E TEST & ANALYSIS REPORT';
  titleCell.font = { bold: true, size: 15, color: { argb: COLORS.white } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.navy } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  summaryWs.getRow(1).height = 34;

  const metaRows = [
    ['Platform', env.platform || 'Android (Expo / React Native)', 'Execution Mode', env.executionMode || 'Appium UiAutomator2'],
    ['App Package', env.appPackage || 'com.ctiguard.app', 'ADB Devices', env.adbDevices || 'None connected'],
    ['APK Status', env.apkStatus || 'Unknown', 'Total Duration (ms)', env.totalDurationMs || 0],
    ['Started At', env.startedAt || '', 'Finished At', env.finishedAt || ''],
    ['Backend API', env.apiBaseUrl || 'N/A', 'Report Generated', new Date().toISOString()],
  ];

  metaRows.forEach((vals, idx) => {
    const r = summaryWs.getRow(idx + 3);
    r.values = vals;
    r.height = 20;
    [1, 3].forEach((c) => {
      r.getCell(c).font = { bold: true, color: { argb: COLORS.navy } };
      r.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.lightBg } };
    });
    addBorders(r);
  });

  const kpiHeader = summaryWs.getRow(9);
  kpiHeader.values = ['Total Test Cases', 'Passed', 'Failed', 'Skipped'];
  styleHeaderRow(kpiHeader, COLORS.accent);

  const kpiRow = summaryWs.getRow(10);
  kpiRow.getCell(1).value = { formula: `COUNTA('Detailed Test Cases'!A2:A${lastCaseRow})` };
  kpiRow.getCell(2).value = { formula: `COUNTIF('Detailed Test Cases'!F2:F${lastCaseRow},"PASS")` };
  kpiRow.getCell(3).value = { formula: `COUNTIF('Detailed Test Cases'!F2:F${lastCaseRow},"FAIL")` };
  kpiRow.getCell(4).value = { formula: `COUNTIF('Detailed Test Cases'!F2:F${lastCaseRow},"SKIPPED")` };
  kpiRow.height = 28;
  kpiRow.eachCell((c) => {
    c.font = { bold: true, size: 13 };
    c.alignment = { vertical: 'middle', horizontal: 'center' };
  });
  addBorders(kpiRow);

  const rateRow = summaryWs.getRow(11);
  rateRow.getCell(1).value = 'Executed Pass Rate %';
  rateRow.getCell(1).font = { bold: true };
  rateRow.getCell(2).value = { formula: 'IFERROR(B10/(B10+C10),0)' };
  rateRow.getCell(2).numFmt = '0.0%';
  rateRow.getCell(2).font = { bold: true, size: 12 };
  rateRow.getCell(3).value = 'Overall Pass Rate %';
  rateRow.getCell(3).font = { bold: true };
  rateRow.getCell(4).value = { formula: 'IFERROR(B10/A10,0)' };
  rateRow.getCell(4).numFmt = '0.0%';
  rateRow.getCell(4).font = { bold: true, size: 12 };
  addBorders(rateRow);

  // 2. Detailed Test Cases
  const casesWs = wb.addWorksheet('Detailed Test Cases', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  casesWs.columns = [
    { header: 'Case ID', key: 'id', width: 12 },
    { header: 'Module', key: 'module', width: 22 },
    { header: 'Test Scenario', key: 'title', width: 38 },
    { header: 'Role', key: 'role', width: 14 },
    { header: 'Priority', key: 'priority', width: 10 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Duration (ms)', key: 'durationMs', width: 14 },
    { header: 'Expected Result', key: 'expected', width: 36 },
    { header: 'Actual Result / Observation', key: 'actual', width: 42 },
    { header: 'Error Details', key: 'error', width: 34 },
    { header: 'Screenshot', key: 'screenshot', width: 30 },
  ];
  styleHeaderRow(casesWs.getRow(1));
  casesWs.autoFilter = 'A1:K1';

  results.forEach((item) => {
    const row = casesWs.addRow(item);
    row.height = 24;
    row.alignment = { vertical: 'middle', wrapText: true };
    applyStatusStyle(row.getCell(6), item.status);
    addBorders(row);
  });

  // 3. Module-wise Analysis (Formula-driven)
  const modWs = wb.addWorksheet('Module-wise Analysis', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  modWs.columns = [
    { header: 'Module', width: 26 },
    { header: 'Total Cases', width: 14 },
    { header: 'Passed', width: 12 },
    { header: 'Failed', width: 12 },
    { header: 'Skipped', width: 12 },
    { header: 'Executed Pass Rate', width: 18 },
    { header: 'Avg Duration (ms)', width: 18 },
  ];
  styleHeaderRow(modWs.getRow(1));

  const modules = [...new Set(results.map((r) => r.module))];
  modules.forEach((modName, idx) => {
    const rowIdx = idx + 2;
    const row = modWs.getRow(rowIdx);
    row.getCell(1).value = modName;
    row.getCell(2).value = { formula: `COUNTIF('Detailed Test Cases'!$B$2:$B$${lastCaseRow},A${rowIdx})` };
    row.getCell(3).value = { formula: `COUNTIFS('Detailed Test Cases'!$B$2:$B$${lastCaseRow},A${rowIdx},'Detailed Test Cases'!$F$2:$F$${lastCaseRow},"PASS")` };
    row.getCell(4).value = { formula: `COUNTIFS('Detailed Test Cases'!$B$2:$B$${lastCaseRow},A${rowIdx},'Detailed Test Cases'!$F$2:$F$${lastCaseRow},"FAIL")` };
    row.getCell(5).value = { formula: `COUNTIFS('Detailed Test Cases'!$B$2:$B$${lastCaseRow},A${rowIdx},'Detailed Test Cases'!$F$2:$F$${lastCaseRow},"SKIPPED")` };
    row.getCell(6).value = { formula: `IFERROR(C${rowIdx}/(C${rowIdx}+D${rowIdx}),0)` };
    row.getCell(6).numFmt = '0.0%';
    row.getCell(7).value = { formula: `IFERROR(AVERAGEIF('Detailed Test Cases'!$B$2:$B$${lastCaseRow},A${rowIdx},'Detailed Test Cases'!$G$2:$G$${lastCaseRow}),0)` };
    row.getCell(7).numFmt = '#,##0';
    addBorders(row);
  });

  const totalRowIdx = modules.length + 2;
  const totalRow = modWs.getRow(totalRowIdx);
  totalRow.getCell(1).value = 'TOTAL';
  totalRow.getCell(2).value = { formula: `SUM(B2:B${totalRowIdx - 1})` };
  totalRow.getCell(3).value = { formula: `SUM(C2:C${totalRowIdx - 1})` };
  totalRow.getCell(4).value = { formula: `SUM(D2:D${totalRowIdx - 1})` };
  totalRow.getCell(5).value = { formula: `SUM(E2:E${totalRowIdx - 1})` };
  totalRow.getCell(6).value = { formula: `IFERROR(C${totalRowIdx}/(C${totalRowIdx}+D${totalRowIdx}),0)` };
  totalRow.getCell(6).numFmt = '0.0%';
  totalRow.getCell(7).value = { formula: `IFERROR(AVERAGE(G2:G${totalRowIdx - 1}),0)` };
  totalRow.getCell(7).numFmt = '#,##0';
  totalRow.eachCell((c) => {
    c.font = { bold: true };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.lightBg } };
  });
  addBorders(totalRow);

  // 4. Role & RBAC Matrix
  const rbacWs = wb.addWorksheet('RBAC Matrix', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  rbacWs.columns = [
    { header: 'Capability / Screen', key: 'feature', width: 34 },
    { header: 'Admin', key: 'admin', width: 16 },
    { header: 'Manager', key: 'manager', width: 16 },
    { header: 'Employee', key: 'employee', width: 16 },
    { header: 'Verification Notes', key: 'notes', width: 46 },
  ];
  styleHeaderRow(rbacWs.getRow(1));

  (runner.rbacMatrix || []).forEach((item) => {
    const row = rbacWs.addRow(item);
    row.height = 22;
    [2, 3, 4].forEach((c) => applyStatusStyle(row.getCell(c), row.getCell(c).value));
    addBorders(row);
  });

  // 5. Test Execution Timeline
  const timelineWs = wb.addWorksheet('Test Execution Timeline', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  timelineWs.columns = [
    { header: 'Seq', key: 'seq', width: 8 },
    { header: 'Case ID', key: 'id', width: 12 },
    { header: 'Module', key: 'module', width: 22 },
    { header: 'Test Scenario', key: 'title', width: 36 },
    { header: 'Role', key: 'role', width: 14 },
    { header: 'Started At', key: 'startedAt', width: 25 },
    { header: 'Finished At', key: 'finishedAt', width: 25 },
    { header: 'Duration (ms)', key: 'durationMs', width: 14 },
    { header: 'Status', key: 'status', width: 12 },
  ];
  styleHeaderRow(timelineWs.getRow(1));

  results.forEach((item, idx) => {
    const row = timelineWs.addRow({
      seq: idx + 1,
      id: item.id,
      module: item.module,
      title: item.title,
      role: item.role,
      startedAt: item.startedAt,
      finishedAt: item.finishedAt,
      durationMs: item.durationMs,
      status: item.status,
    });
    row.height = 22;
    applyStatusStyle(row.getCell(9), item.status);
    addBorders(row);
  });

  // 6. Failure Analysis
  const failWs = wb.addWorksheet('Failure Analysis', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  failWs.columns = [
    { header: 'Case ID', key: 'id', width: 12 },
    { header: 'Module', key: 'module', width: 22 },
    { header: 'Test Scenario', key: 'title', width: 36 },
    { header: 'Role', key: 'role', width: 14 },
    { header: 'Priority', key: 'priority', width: 10 },
    { header: 'Failure Description', key: 'error', width: 46 },
    { header: 'Screenshot Filename', key: 'screenshot', width: 32 },
  ];
  styleHeaderRow(failWs.getRow(1), COLORS.failFg);

  const failures = results.filter((r) => r.status === 'FAIL');
  if (failures.length === 0) {
    const row = failWs.addRow({
      id: '-',
      module: '-',
      title: 'No test failures recorded in this execution',
      role: '-',
      priority: '-',
      error: 'All executed checks passed (see Detailed Test Cases for any SKIPPED items).',
      screenshot: '-',
    });
    row.height = 24;
    addBorders(row);
  } else {
    failures.forEach((f) => {
      const row = failWs.addRow({
        id: f.id,
        module: f.module,
        title: f.title,
        role: f.role,
        priority: f.priority,
        error: f.error || f.actual,
        screenshot: f.screenshot || 'Not captured',
      });
      row.height = 26;
      row.alignment = { vertical: 'middle', wrapText: true };
      addBorders(row);
    });
  }

  // 7. Test Environment and Emulator Details
  const envWs = wb.addWorksheet('Environment & Emulator', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  envWs.columns = [
    { header: 'Property', width: 28 },
    { header: 'Value', width: 58 },
  ];
  styleHeaderRow(envWs.getRow(1));

  const envRows = [
    ['Platform', env.platform || 'Android (Expo / React Native APK)'],
    ['Execution Mode', env.executionMode || 'N/A'],
    ['App Package', env.appPackage || 'com.ctiguard.app'],
    ['App Activity', env.appActivity || 'com.ctiguard.app.MainActivity'],
    ['APK Path', env.apkPath || 'N/A'],
    ['APK Status', env.apkStatus || 'Unknown'],
    ['ADB Devices', env.adbDevices || 'None connected'],
    ['Android Version', env.androidVersion || 'N/A'],
    ['Android SDK Level', env.sdkLevel || 'N/A'],
    ['Device / Emulator Model', env.deviceModel || 'N/A'],
    ['CPU ABI', env.abi || 'N/A'],
    ['Backend API Base URL', env.apiBaseUrl || 'N/A'],
    ['Execution Started At', env.startedAt || ''],
    ['Execution Finished At', env.finishedAt || ''],
    ['Total Duration (ms)', env.totalDurationMs || 0],
  ];

  envRows.forEach((vals) => {
    const r = envWs.addRow(vals);
    r.height = 20;
    r.getCell(1).font = { bold: true };
    addBorders(r);
  });

  await wb.xlsx.writeFile(outPath);
  return outPath;
}

module.exports = { generateExcelReport };
