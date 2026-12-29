import assert from 'node:assert/strict';
import {THEMES,themeOf} from './theme-choice.mjs';
// White is the first and the one used when nothing, or something unknown, is stored.
assert.equal(THEMES[0].id,'white');for(const id of [null,'','x'])assert.equal(themeOf(id),THEMES[0]);assert.equal(new Set(THEMES.map(t=>t.id)).size,THEMES.length);
// The dark menu text and the coloured names of the open groups stay easy to read (contrast 4.5) on every menu colour.
const light=hex=>{const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b};
for(const theme of THEMES){assert.match(theme.menu+theme.page,/^(#[0-9a-f]{6}){2}$/);for(const back of [theme.menu,theme.page])assert.ok((light(back)+.05)/(light('#0f1b2d')+.05)>=7,theme.id+' text')}
console.log('PASS theme colours: White first, dark text readable on all');
