/**
 * Trendama Backoffice — Apps Script bridge (v1)
 *
 * ONE-TIME DEPLOY STEPS:
 * 1. Open the Google Sheet that holds the Candidates tab (columns:
 *    title | description | source | trendEvidence | suggestedGroup |
 *    priceBand | asin | videoId | status) and a Decisions tab with the
 *    header row: date | asin | title | group | decision | reason.
 * 2. In the sheet: Extensions > Apps Script. Delete the default code and
 *    paste this whole file.
 * 3. Deploy > New deployment > Web app.
 *    - "Execute as": Me
 *    - "Who has access": Anyone
 * 4. Copy the deployed web-app URL (/exec) into config.js as APPS_SCRIPT_URL.
 *    The same sheet's CSV can be published (File > Share > Publish to web,
 *    CSV) and pasted into config.js as SHEET_CSV_URL.
 * 5. Leave APPS_SCRIPT_URL empty in config.js until this is deployed —
 *    the panel then runs in local mode (decisions on this device only).
 *
 * The script uses SpreadsheetApp.getActiveSpreadsheet(), so it must be
 * bound to the sheet (created from inside the sheet, step 2).
 */

function doGet(e) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Candidates');
  if (!sheet) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: 'Candidates tab not found' }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var values = sheet.getDataRange().getValues();
  var headers = values[0].map(function (h) { return String(h).trim(); });
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    if (row.every(function (v) { return v === '' || v === null; })) continue;
    var obj = {};
    headers.forEach(function (h, j) { obj[h] = row[j] === null ? '' : String(row[j]); });
    rows.push(obj);
  }
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, candidates: rows }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Decisions');
    if (!sheet) {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: false, error: 'Decisions tab not found' }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    sheet.appendRow([
      data.date || new Date().toISOString().slice(0, 10),
      data.asin || '',
      data.title || '',
      data.group || '',
      data.decision || '',
      data.reason || ''
    ]);
    return ContentService
      .createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
