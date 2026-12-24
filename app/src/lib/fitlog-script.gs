// Fitlog: receives steps from the Apple Health Shortcut, food renames from the app, and the app's backup.
// The backup goes to its own sheet, "Fitlog backup", which only you can open.
function num(v) {
  var n = Math.round(parseFloat(String(v || '').replace(/[^0-9.]/g, '')));
  return isFinite(n) ? n : null;
}
function same(a, b) {
  return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
}
function renameIn(sh, nameCol, from, to) {
  if (!sh || sh.getLastRow() < 2) return 0;
  var r = sh.getRange(2, nameCol, sh.getLastRow() - 1, 2);
  var v = r.getValues();
  var n = 0;
  for (var i = 0; i < v.length; i++) {
    if (same(v[i][0], from.name) && same(v[i][1], from.brand)) {
      v[i][0] = to.name;
      v[i][1] = to.brand;
      n++;
    }
  }
  if (n) r.setValues(v);
  return n;
}
function rename(p) {
  var ss = SpreadsheetApp.getActive();
  var from = { name: p.name || '', brand: p.brand || '' };
  var to = { name: p.newName || '', brand: p.newBrand || '' };
  if (!from.name || !to.name) return ContentService.createTextOutput('Missing name');
  var n = renameIn(ss.getSheetByName('Foods'), 1, from, to);
  if (!n) return ContentService.createTextOutput('Not found');
  renameIn(ss.getSheetByName('Meals'), 2, from, to);
  renameIn(ss.getSheetByName('Log'), 4, from, to);
  return ContentService.createTextOutput('Renamed ' + n);
}
function doGet(e) {
  var p = e.parameter;
  if (p.action === 'rename') return rename(p);
  if (p.action === 'backup') return readBackup(Number(p.from) || 0, Number(p.count) || 0);
  var steps = num(p.steps);
  var active = num(p.active);
  if (steps === null) return ContentService.createTextOutput('No steps');
  var day = p.date || Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
  var sh = SpreadsheetApp.getActive().getSheetByName('Steps');
  if (sh.getRange(1, 3).getValue() === '') sh.getRange(1, 3).setValue('Active');
  var rows = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).getDisplayValues();
  var msg = day + ': ' + steps + ' steps' + (active === null ? '' : ', ' + active + ' active cal');
  for (var i = 1; i < rows.length; i++) {
    if (rows[i][0] === day) {
      sh.getRange(i + 1, 2).setValue(steps);
      if (active !== null) sh.getRange(i + 1, 3).setValue(active);
      return ContentService.createTextOutput('Updated ' + msg);
    }
  }
  sh.appendRow(active === null ? [day, steps] : [day, steps, active]);
  return ContentService.createTextOutput('Added ' + msg);
}
function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function backupId() {
  return PropertiesService.getScriptProperties().getProperty('backup');
}
function backupSheet() {
  var id = backupId();
  // A file that can't be opened is an error, never a reason to quietly start an empty one.
  if (id) return SpreadsheetApp.openById(id).getSheets()[0];
  var ss = SpreadsheetApp.create('Fitlog backup');
  var sh = ss.getSheets()[0];
  sh.getRange('A:A').setNumberFormat('@');
  sh.getRange('C:C').setNumberFormat('@');
  sh.getRange(1, 1, 1, 3).setValues([['Item', 'Saved', 'Data']]);
  sh.setFrozenRows(1);
  PropertiesService.getScriptProperties().setProperty('backup', ss.getId());
  return sh;
}
function readBackup(from, count) {
  try {
    if (!backupId()) return json({ file: '', total: 0, rows: [] });
    var sh = backupSheet();
    var total = sh.getLastRow() - 1;
    var n = Math.min(count, total - from);
    var rows = n > 0 ? sh.getRange(from + 2, 3, n, 1).getValues() : [];
    return json({ file: backupId(), total: total, rows: rows.map(function (r) { return r[0]; }) });
  } catch (err) {
    return json({ error: String(err) });
  }
}
// Each item has one row: a changed item replaces its row, a new one goes at the end.
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(25000);
    var body = JSON.parse(e.postData.contents);
    if (body.startOver) PropertiesService.getScriptProperties().deleteProperty('backup');
    var sh = backupSheet();
    var last = sh.getLastRow();
    var at = {};
    sh.getRange(1, 1, last, 1).getValues().forEach(function (r, i) { at[r[0]] = i + 1; });
    var fresh = [];
    body.rows.forEach(function (r) {
      if (at[r[0]]) sh.getRange(at[r[0]], 1, 1, 3).setValues([r]);
      else fresh.push(r);
    });
    if (fresh.length) {
      var short = last + fresh.length - sh.getMaxRows();
      if (short > 0) sh.insertRowsAfter(sh.getMaxRows(), short);
      sh.getRange(last + 1, 1, fresh.length, 3).setValues(fresh);
    }
    SpreadsheetApp.flush();
    return json({ file: backupId(), total: last + fresh.length - 1 });
  } catch (err) {
    return json({ error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
