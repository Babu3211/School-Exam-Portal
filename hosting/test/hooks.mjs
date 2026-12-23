// Lets V47's existing Rules tests run unchanged against the new backend instead of Firebase's emulator.
import {registerHooks} from 'node:module';
const map = {'firebase/firestore': new URL('../firestore.mjs', import.meta.url).href, '@firebase/rules-unit-testing': new URL('./rules-unit-testing.mjs', import.meta.url).href};
registerHooks({resolve: (s, c, next) => map[s] ? {url: map[s], shortCircuit: true} : next(s, c)});
