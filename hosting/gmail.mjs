// Letters through the owner's Gmail, as V46's went out through Google. Used only when the hosting has gmail.json.
import tls from 'node:tls';
const bad = code => Object.assign(Error(code), {code});
function talk({host = 'smtp.gmail.com', port = 465, ca} = {}, steps) {
  return new Promise((done, stop) => {
    let text = '', wait = null, over = false; const s = tls.connect({host, port, servername: host, ca}), end = e => { if (over) return; over = true; s.destroy(); e ? stop(e) : done(); };
    s.setEncoding('utf8'); s.setTimeout(20000, () => end(bad('GMAIL_TIMEOUT'))); s.on('error', e => end(bad('GMAIL_' + (e.code ?? 'ERROR')))); s.on('close', () => end(bad('GMAIL_CLOSED')));
    s.on('data', d => { text += d; const m = /^(?:\d{3}-.*\r\n)*(\d{3}) .*\r\n/.exec(text); if (m && wait) { text = text.slice(m[0].length); const w = wait; wait = null; w(Number(m[1])); } });
    const say = (line, want, name) => new Promise((ok, no) => { wait = c => c === want ? ok() : no(bad(`GMAIL_${name}_${c}`)); if (line !== null) s.write(line + '\r\n'); });
    say(null, 220, 'HELLO').then(() => steps(say)).then(() => { s.write('QUIT\r\n'); end(); }, end);
  });
}
const enter = async (say, {user, pass}) => { await say('EHLO smss', 250, 'EHLO'); await say('AUTH PLAIN ' + Buffer.from(`\0${user}\0${pass.replace(/\s/g, '')}`).toString('base64'), 235, 'LOGIN'); };
export const sendByGmail = (o, to, message) => talk(o, async say => { await enter(say, o); await say(`MAIL FROM:<${o.user}>`, 250, 'FROM'); await say(`RCPT TO:<${to}>`, 250, 'TO'); await say('DATA', 354, 'DATA'); await say(message.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..').replace(/(\r\n)*$/, '') + '\r\n.', 250, 'SENT'); });
// The other way to the same Gmail: a small script in the owner's Google account (google-letter.gs), over ordinary https.
const script = async (url, body) => { let r, v = null; try { r = await fetch(url, {signal: AbortSignal.timeout(30000), ...(body ? {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)} : {})}); v = await r.json().catch(() => null); } catch (e) { throw bad('GOOGLE_' + (e.cause?.code ?? e.name)); } if (v?.ok !== true) throw bad(`GOOGLE_${r.status}_${/^[A-Z]+$/.test(v?.why ?? '') ? v.why : 'NO'}`); };
// The copy first put into the owner's account takes long letters only, so a refused letter goes once more with empty lines after its end.
export const sendByScript = async (url, d) => { try { await script(url, d); } catch (e) { if (!/_REFUSED$/.test(e.code)) throw e; await script(url, {...d, html: d.html + '\n'.repeat(26000)}); } };
// One word for the release log: can the hosting reach Gmail, and is the app password right? Nothing is sent.
const site = () => fetch('https://script.google.com/', {redirect: 'manual', signal: AbortSignal.timeout(20000)}).then(() => 'google reachable', e => 'GOOGLE_' + (e.cause?.code ?? e.name));
export const gmailState = async o => o?.url ? script(o.url).then(() => 'ready by google', e => e.code) : o?.pass ? talk(o, say => enter(say, o)).then(() => 'ready', e => e.code) : site();
