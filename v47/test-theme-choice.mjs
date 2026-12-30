import assert from 'node:assert/strict';
import {THEMES,themeOf,themeColours,isDark,MENU_STYLES,menuStyleOf} from './theme-choice.mjs';
// White is the first and the one used when nothing, or something unknown, is stored. A colour chosen before keeps its id.
assert.equal(THEMES[0].id,'white');for(const id of [null,'','x'])assert.equal(themeOf(id),THEMES[0]);
for(const id of ['white','sky','green','cream','pink','purple','teal','grey'])assert.equal(themeOf(id).id,id);
for(const key of ['id','name','menu'])assert.equal(new Set(THEMES.map(t=>t[key])).size,THEMES.length,key);
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)),light=hex=>{const [r,g,b]=rgb(hex).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b};
const contrast=(a,b)=>{const [x,y]=[light(a),light(b)].sort((m,n)=>n-m);return (x+.05)/(y+.05)};
for(const theme of THEMES){
 const c=themeColours(theme),read=(front,back,least)=>assert.ok(contrast(front,back)>=least,`${theme.id}: ${front} on ${back} is ${contrast(front,back).toFixed(1)}`);
 for(const colour of Object.values(c))assert.match(colour,/^#[0-9a-f]{6}$/);
 read(c.text,c.menu,6);read(c.text,c.entry,6);read(c.open,c.menu,4.5);read(c.open,c.entry,4.5);
 read(c.ink,c.page,4.5);read(c.ink,c.tile,4.5);read('#ffffff',c['banner-a'],4.5);read('#ffffff',c['banner-b'],4.5);read(c.soft,c['banner-b'],3.5);
 read('#0f1b2d',c.page,12);read('#536b91',c.page,4); // the dark and the grey writing of the pages
}
// No two menus look alike.
for(const [i,a] of THEMES.entries())for(const b of THEMES.slice(i+1))assert.ok(Math.hypot(...rgb(a.menu).map((v,k)=>v-rgb(b.menu)[k]))>=28,a.id+' and '+b.id);
assert.ok(THEMES.filter(isDark).length>=6);
// Cards, the menu as it is, is the one used when nothing, or something unknown, is stored.
assert.deepEqual(MENU_STYLES.map(m=>m.id),['cards','v46','tiles','duo','pictures','neon','block','line']);for(const id of [null,'','x'])assert.equal(menuStyleOf(id).id,'cards');
console.log('PASS '+THEMES.length+' themes: White first, text readable on all, no two alike');
