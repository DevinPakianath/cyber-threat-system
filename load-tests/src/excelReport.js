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
  warnBg: 'FFFEF3C7',
  warnFg: 'FF92400E',
  failBg: 'FFFEE2E2',
  failFg: 'FF991B1B',
};

function styleHeader(row, bg = COLORS.indigo) {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: COLORS.white }, size: 11 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: COLORS.border } },
      bottom: { style: 'thin', color: { argb: COLORS.border } },
      left: { style: 'thin', color: { argb: COLORS.border } },
      right: { style: 'thin', color: { argb: COLORS.border } },
    };
  });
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

function applySlaBadge(cell, status) {
  const s = String(status || '').toUpperCase();
  if (s === 'PASS') {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.passBg } };
    cell.font = { bold: true, color: { argb: COLORS.passFg } };
  } else if (s === 'WARN') {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.warnBg } };
    cell.font = { bold: true, color: { argb: COLORS.warnFg } };
  } else {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.failBg } };
    cell.font = { bold: true, color: { argb: COLORS.failFg } };
  }
  cell.alignment = { vertical: 'middle', horizontal: 'center' };
}

async function generateLoadExcelReport(reportData, outputDir) {
  fs.mkdirSync(outputDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outPath = path.join(outputDir, `CTI_Guard_Load_Test_Report_${stamp}.xlsx`);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'CTI Guard Load Test Suite';
  wb.created = new Date();

  const { config, summary, endpointRows, timelineRows } = reportData;

  // 1. Executive Summary
  const sumWs = wb.addWorksheet('Executive Summary');
  sumWs.columns = [{ width: 28 }, { width: 26 }, { width: 26 }, { width: 26 }];

  sumWs.mergeCells('A1:D1');
  const title = sumWs.getCell('A1');
  title.value = 'CTI GUARD — BASELINE / LOAD TEST ANALYSIS REPORT';
  title.font = { bold: true, size: 15, color: { argb: COLORS.white } };
  title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.navy } };
  title.alignment = { vertical: 'middle', horizontal: 'center' };
  sumWs.getRow(1).height = 34;

  const meta = [
    ['Target Base URL', config.baseUrl, 'Virtual Users (VUs)', config.vus],
    ['Configured Duration (s)', config.durationSeconds, 'Actual Duration (s)', config.actualDurationSec],
    ['Think Time (ms)', config.thinkTimeMs, 'Timeout (ms)', config.timeoutMs],
    ['Started At', config.startedAt, 'Finished At', config.finishedAt],
  ];
  meta.forEach((vals, idx) => {
    const r = sumWs.getRow(idx + 3);
    r.values = vals;
    r.height = 20;
    [1, 3].forEach((c) => {
      r.getCell(c).font = { bold: true, color: { argb: COLORS.navy } };
      r.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.lightBg } };
    });
    addBorders(r);
  });

  const kpiHeader = sumWs.getRow(8);
  kpiHeader.values = ['Total Requests', 'Requests / Sec (RPS)', 'Avg Response (ms)', 'Error Rate %'];
  styleHeader(kpiHeader, COLORS.accent);

  const kpiRow = sumWs.getRow(9);
  kpiRow.values = [summary.totalRequests, summary.rps, summary.avgMs, summary.errorRatePct / 100];
  kpiRow.getCell(4).numFmt = '0.00%';
  kpiRow.height = 28;
  kpiRow.eachCell((c) => {
    c.font = { bold: true, size: 13 };
    c.alignment = { vertical: 'middle', horizontal: 'center' };
  });
  addBorders(kpiRow);

  const latHeader = sumWs.getRow(11);
  latHeader.values = ['Min (ms)', 'Median P50 (ms)', 'P95 (ms)', 'Max (ms)'];
  styleHeader(latHeader, COLORS.indigo);

  const latRow = sumWs.getRow(12);
  latRow.values = [summary.minMs, summary.p50Ms, summary.p95Ms, summary.maxMs];
  latRow.height = 26;
  latRow.eachCell((c) => {
    c.font = { bold: true, size: 12 };
    c.alignment = { vertical: 'middle', horizontal: 'center' };
  });
  addBorders(latRow);

  // 2. Endpoint Metrics
  const epWs = wb.addWorksheet('Endpoint Metrics', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  epWs.columns = [
    { header: 'Endpoint', key: 'name', width: 28 },
    { header: 'Total Requests', key: 'totalRequests', width: 15 },
    { header: 'RPS', key: 'rps', width: 12 },
    { header: 'Min (ms)', key: 'minMs', width: 12 },
    { header: 'Avg (ms)', key: 'avgMs', width: 12 },
    { header: 'P95 (ms)', key: 'p95Ms', width: 12 },
    { header: 'Max (ms)', key: 'maxMs', width: 12 },
    { header: '2xx OK', key: 'ok2xx', width: 12 },
    { header: '4xx', key: 'err4xx', width: 10 },
    { header: '5xx', key: 'err5xx', width: 10 },
    { header: 'Network Err', key: 'netErr', width: 12 },
  ];
  styleHeader(epWs.getRow(1));

  endpointRows.forEach((row) => {
    const r = epWs.addRow(row);
    r.height = 22;
    addBorders(r);
  });

  // 3. Per-Second Timeline
  const timeWs = wb.addWorksheet('Per-Second Timeline', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  timeWs.columns = [
    { header: 'Second', key: 'second', width: 10 },
    { header: 'Requests', key: 'requests', width: 14 },
    { header: 'RPS', key: 'rps', width: 12 },
    { header: 'Avg (ms)', key: 'avgMs', width: 14 },
    { header: 'Min (ms)', key: 'minMs', width: 14 },
    { header: 'Max (ms)', key: 'maxMs', width: 14 },
    { header: 'Errors', key: 'errors', width: 12 },
  ];
  styleHeader(timeWs.getRow(1));

  timelineRows.forEach((row) => {
    const r = timeWs.addRow(row);
    r.height = 20;
    addBorders(r);
  });

  // 4. SLA & Thresholds
  const slaWs = wb.addWorksheet('SLA & Thresholds', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  slaWs.columns = [
    { header: 'Metric', width: 30 },
    { header: 'Target Threshold', width: 22 },
    { header: 'Observed Value', width: 22 },
    { header: 'Status', width: 14 },
  ];
  styleHeader(slaWs.getRow(1));

  const slaChecks = [
    [
      'Average Response Time',
      '<= 500 ms',
      `${summary.avgMs} ms`,
      summary.avgMs <= 500 ? 'PASS' : summary.avgMs <= 1000 ? 'WARN' : 'FAIL',
    ],
    [
      'P95 Response Time',
      '<= 1000 ms',
      `${summary.p95Ms} ms`,
      summary.p95Ms <= 1000 ? 'PASS' : summary.p95Ms <= 2000 ? 'WARN' : 'FAIL',
    ],
    [
      'Max Response Time',
      '<= 2000 ms',
      `${summary.maxMs} ms`,
      summary.maxMs <= 2000 ? 'PASS' : summary.maxMs <= 5000 ? 'WARN' : 'FAIL',
    ],
    [
      'Error Rate',
      '<= 1.00%',
      `${summary.errorRatePct}%`,
      summary.errorRatePct <= 1 ? 'PASS' : summary.errorRatePct <= 5 ? 'WARN' : 'FAIL',
    ],
  ];

  slaChecks.forEach((vals) => {
    const r = slaWs.addRow(vals);
    r.height = 22;
    applySlaBadge(r.getCell(4), vals[3]);
    addBorders(r);
  });

  await wb.xlsx.writeFile(outPath);
  return outPath;
}

module.exports = { generateLoadExcelReport };
