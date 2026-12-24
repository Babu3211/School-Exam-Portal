// Read only: the public DKIM record the hosting expects in DNS (public by nature). Nothing else is printed.
import {uapi} from './cpanel.mjs'; const D = 'babukrishnakhanal.com.np';
const [r] = await uapi('EmailAuth/validate_current_dkims', {domain: D});
console.log('DKIM state', r.state); console.log('DKIM name', r.domain); console.log('DKIM expected', r.expected);
console.log('DKIM found', JSON.stringify((r.records ?? []).map(x => ({state: x.state, current: x.current}))));
