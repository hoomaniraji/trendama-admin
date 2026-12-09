/**
 * Trendama Backoffice — Apps Script bridge (v2)
 *
 * ONE-TIME DEPLOY STEPS:
 * 1. Open the Google Sheet that holds the Candidates tab (columns:
 *    asin | title | description | videoId | source | trendEvidence |
 *    suggestedGroup | categorySlug | subcategorySlug | priceBand | status)
 *    and a Decisions tab with header row:
 *    date | asin | title | group | categorySlug | subcategorySlug | decision | reason.
 * 2. In the sheet: Extensions > Apps Script. Delete the default code and
 *    paste this whole file.
 * 3. Deploy > New deployment > Web app.
 *    - "Execute as": Me
 *    - "Who has access": Anyone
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
      data.categorySlug || '',
      data.subcategorySlug || '',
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
