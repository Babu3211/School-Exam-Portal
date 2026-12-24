// Lives in the owner's Google account (script.google.com). Sends the portal's letters from the owner's Gmail, nothing else.
var SITE = 'https://smss.babukrishnakhanal.com.np';
var NAME = 'SMSS Exam Portal - Smart Management System for School';
function answer(ok, why) {
  return ContentService.createTextOutput(JSON.stringify({ok: ok, why: why})).setMimeType(ContentService.MimeType.JSON);
}
function ours(part) {
  var next = part.charAt(SITE.length - 4);
  return ('http' + part).indexOf(SITE) === 0 && (next <= ' ' || next === '/' || next === '<' || next === '"');
}
function good(d) {
  var links = (d.text + ' ' + d.html).toLowerCase().split('http').slice(1);
  return d.to.split('@').length === 2 && d.to.indexOf(',') < 0 && d.to.indexOf(';') < 0 && d.to.indexOf(' ') < 0 && d.subject.indexOf('SMSS Exam Portal: ') === 0 && d.text.length + d.html.length < 25000 && links.length > 0 && links.every(ours);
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
