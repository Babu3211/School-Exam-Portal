// Says only whether the saved values have the right shape. Never prints them.
const [host, user, token] = ['CPANEL_HOST', 'CPANEL_USER', 'CPANEL_TOKEN'].map(k => process.env[k] ?? '');
const yes = b => b ? 'yes' : 'no';
console.log('host is arnacloud.securegriid.de:', yes(host.trim() === 'arnacloud.securegriid.de'));
console.log('user looks like a cPanel username (short, small letters/digits):', yes(/^[a-z][a-z0-9]{1,15}$/.test(user.trim())), '| has @:', yes(user.includes('@')), '| has capital letters:', yes(/[A-Z]/.test(user)), '| has a dot or space:', yes(/[.\s]/.test(user.trim())), '| starts with b:', yes(/^b/i.test(user.trim())));
console.log('token looks like a cPanel token (32 capital letters/digits):', yes(/^[A-Z0-9]{32}$/.test(token.trim())), '| is the token name instead:', yes(token.trim() === 'github-test'), '| same as user:', yes(token.trim() === user.trim()));
const r = await fetch(`https://${host.trim()}:2083/execute/DomainInfo/list_domains`, {headers: {Authorization: `cpanel ${user.trim()}:${token.trim()}`}, redirect: 'manual', signal: AbortSignal.timeout(20000)}), t = (await r.text()).replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
let s = t; for (const x of [host, user, token].map(x => x.trim())) if (x) s = s.replaceAll(x, '***'); console.log(`answer: HTTP ${r.status} ${s.replace(/\b\d{1,3}(\.\d{1,3}){3}\b/g, '***').slice(0, 160)}`);
