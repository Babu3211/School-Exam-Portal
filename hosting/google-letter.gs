// Lives in the owner's Google account (script.google.com). Sends the portal's letters from the owner's Gmail, nothing else.
var SITE = 'https://smss.babukrishnakhanal.com.np/';
function answer(v) { return ContentService.createTextOutput(JSON.stringify(v)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return answer({ok: true}); }
function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents), good = /^[^\s@<>,;:"\\]+@[^\s@<>,;:"\\]+$/.test(d.to) && /^SMSS Exam Portal: /.test(d.subject) && d.text.length < 5000 && d.html.length < 20000 && d.text.indexOf(SITE) >= 0;
    var links = (d.text + ' ' + d.html).match(/https?:\/\/[^\s"<]*/g) || []; for (var i = 0; i < links.length; i++) if ((links[i] + '/').indexOf(SITE) !== 0) good = false;
    if (!good) return answer({ok: false, why: 'REFUSED'});
    MailApp.sendEmail({to: d.to, subject: d.subject, body: d.text, htmlBody: d.html, name: 'SMSS Exam Portal – Smart Management System for School'}); return answer({ok: true});
  } catch (x) { return answer({ok: false, why: 'FAILED'}); }
}
