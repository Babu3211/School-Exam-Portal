// "Theme": the background colour of the menu and the page, chosen by each person and kept on that phone or computer.
// White is the look of the portal as it is; choosing it stores nothing. Only pale colours, so the dark text stays easy to read.
export const THEMES=[
 {id:'white',name:'White',menu:'#ffffff',page:'#ebecf9'},
 {id:'sky',name:'Sky Blue',menu:'#e3f0ff',page:'#d3e6fb'},
 {id:'green',name:'Green',menu:'#e4f6e9',page:'#d3eddb'},
 {id:'cream',name:'Cream',menu:'#fdf4dd',page:'#f8eac6'},
 {id:'pink',name:'Pink',menu:'#fdeaf1',page:'#f8d9e5'},
 {id:'purple',name:'Purple',menu:'#f0eafd',page:'#e2d8f8'},
 {id:'teal',name:'Teal',menu:'#def5f4',page:'#caebe9'},
 {id:'grey',name:'Grey',menu:'#eff1f4',page:'#e0e4ea'}
];
export const THEME_KEY='smssTheme';
export const themeOf=id=>THEMES.find(t=>t.id===id)??THEMES[0];
export function mountThemeChoice({doc=document,storage=()=>globalThis.localStorage}={}){
 const root=doc.documentElement;
 const saved=()=>{try{return themeOf(storage().getItem(THEME_KEY))}catch{return THEMES[0]}};
 const show=theme=>{
  const plain=theme===THEMES[0];root.classList.toggle('has-theme',!plain);
  for(const part of ['menu','page'])if(plain)root.style.removeProperty('--theme-'+part);else root.style.setProperty('--theme-'+part,theme[part]);
  for(const b of box.querySelectorAll('[data-theme]'))b.setAttribute('aria-pressed',String(b.dataset.theme===theme.id));
 };
 const make=(tag,props,...inside)=>{const e=Object.assign(doc.createElement(tag),props);e.append(...inside);return e};
 const box=make('dialog',{id:'themeBox'});box.setAttribute('aria-labelledby','themeTitle');
 const choices=make('div',{className:'theme-choices'},...THEMES.map(theme=>{
  const dot=make('span',{className:'theme-dot'});dot.style.background=`linear-gradient(135deg,${theme.menu} 50%,${theme.page} 50%)`;
  const b=make('button',{type:'button'},dot,theme.name);b.dataset.theme=theme.id;
  b.addEventListener('click',()=>{try{if(theme===THEMES[0])storage().removeItem(THEME_KEY);else storage().setItem(THEME_KEY,theme.id)}catch{}show(theme)});
  return b;
 }));
 const close=make('button',{type:'button',className:'theme-close',textContent:'Close'});close.addEventListener('click',()=>box.close());
 box.append(make('div',{className:'theme-head'},make('h2',{id:'themeTitle',textContent:'Theme'}),close),choices);
 box.addEventListener('click',event=>{if(event.target===box)box.close()});doc.body.append(box);
 // On a phone the button stands beside "MAIN MENU", on a computer at the foot of the menu.
 for(const place of ['.portal-menu-label','.portal-sidebar-foot']){
  const open=make('button',{type:'button',className:'theme-open',textContent:'🎨 Theme'});open.addEventListener('click',()=>box.showModal());doc.querySelector('#verifiedSidebar>'+place)?.append(open);
 }
 globalThis.addEventListener?.('storage',event=>{if(event.key===THEME_KEY)show(saved())});
 show(saved());
}
