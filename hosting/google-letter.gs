// Lives in the owner's Google account (script.google.com). Sends the portal's letters from the owner's Gmail, nothing else.
// Written without the signs that some editors change on the way in (angle brackets, double quotes).
var SITE = 'https://smss.babukrishnakhanal.com.np';
var NAME = 'SMSS Exam Portal - Smart Management System for School';
function answer(ok, why) {
  return ContentService.createTextOutput(JSON.stringify({ok: ok, why: why})).setMimeType(ContentService.MimeType.JSON);
}
function ours(part) {
  var after = [10, 13, 32, 34, 47, 60];
  var full = 'http' + part;
  return full.indexOf(SITE) === 0 && after.indexOf(full.charCodeAt(SITE.length)) !== -1;
}
function good(d) {
  var links = (d.text + ' ' + d.html).toLowerCase().split('http').slice(1);
  if (d.to.split('@').length !== 2 || d.to.indexOf(',') !== -1 || d.to.indexOf(';') !== -1 || d.to.indexOf(' ') !== -1) return false;
  if (d.subject.indexOf('SMSS Exam Portal: ') !== 0 || links.length === 0) return false;
  return Math.max(d.text.length + d.html.length, 25000) === 25000 && links.every(ours);
}
function doGet() {
  return answer(true, 'READY');
}
function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    if (!good(d)) return answer(false, 'REFUSED');
    MailApp.sendEmail({to: d.to, subject: d.subject, body: d.text, htmlBody: d.html, name: NAME});
    return answer(true, 'SENT');
  } catch (x) {
    return answer(false, 'FAILED');
  }
}
