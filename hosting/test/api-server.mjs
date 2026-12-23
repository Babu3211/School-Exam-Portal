import {createV47ApiServer as real} from '../../src/v47/node-api-server.mjs?real'; import {service} from './shared.mjs';
export function createV47ApiServer(o) { const s = real(o), old = s.listeners('request'); s.removeAllListeners('request'); s.on('request', async (q, r) => { if (!await service(q, r)) for (const f of old) f.call(s, q, r); }); return s; }
