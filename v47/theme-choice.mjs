// "Theme": the colours of the menu, the page and Home's banners, chosen by each person and kept on that phone or computer.
// White is the look of the portal as it is; choosing it stores nothing. The menu may be dark (its text is then light); the page behind
// the forms stays pale in every theme, because the pages write dark text on it.
// The same box holds the look of the menu (Menu Style, below).
// menu and text: the side menu and its writing. open: the writing of the open group and page. page: behind the pages.
// ink: headings on the page and the text of the Quick Menu. banner: Home's two top banners, always with white text.
export const THEMES=[
 {id:'white',name:'White',menu:'#ffffff',text:'#0f1b2d',open:'#4f43a8',page:'#ebecf9',ink:'#4f43a8',banner:['#4f43a8','#6259ca']},
 {id:'sky',name:'Sky Blue',menu:'#bfe0ff',text:'#0a3a6b',open:'#0b5cad',page:'#d9ecff',ink:'#0b5cad',banner:['#0a4f96','#1873c9']},
 {id:'green',name:'Green',menu:'#bdeac8',text:'#0d4a26',open:'#12693a',page:'#d8f3df',ink:'#12693a',banner:['#0e5a30','#1b7f48']},
 {id:'cream',name:'Yellow',menu:'#ffe28a',text:'#4d3500',open:'#7a4f00',page:'#fff3cc',ink:'#7a4f00',banner:['#7a4f00','#946300']},
 {id:'pink',name:'Pink',menu:'#ffc4dc',text:'#6b0f3a',open:'#a3195b',page:'#ffe0ec',ink:'#a3195b',banner:['#94134f','#c92a72']},
 {id:'purple',name:'Lavender',menu:'#d9c7ff',text:'#3b1a78',open:'#5b2bb0',page:'#ebe1ff',ink:'#5b2bb0',banner:['#4a2196','#7440cf']},
 {id:'teal',name:'Aqua',menu:'#a9ebe6',text:'#064a47',open:'#07605c',page:'#d3f6f3',ink:'#07605c',banner:['#07605c','#0c7d78']},
 {id:'grey',name:'Silver',menu:'#d3d9e2',text:'#1f2937',open:'#334155',page:'#e6e9ee',ink:'#334155',banner:['#334155','#566479']},
 {id:'orange',name:'Orange',menu:'#ffc58f',text:'#5c2500',open:'#8f3b00',page:'#ffe9d3',ink:'#8f3b00',banner:['#8f3b00','#b84e05']},
 {id:'navy',name:'Navy Blue',menu:'#0f2747',text:'#ffffff',open:'#ffd35c',page:'#dfe8f5',ink:'#17406f',banner:['#0f2747','#1f4f8a']},
 {id:'royal',name:'Royal Blue',menu:'#1d47c4',text:'#ffffff',open:'#ffe27a',page:'#dbe5ff',ink:'#1d47c4',banner:['#1737a0','#2f62ea']},
 {id:'forest',name:'Dark Green',menu:'#12472e',text:'#ffffff',open:'#c8f56a',page:'#dcefe2',ink:'#12593a',banner:['#0f3f28','#1f7049']},
 {id:'ocean',name:'Dark Teal',menu:'#08505a',text:'#ffffff',open:'#8ff3e3',page:'#d5eef0',ink:'#08606c',banner:['#064650','#0f7683']},
 {id:'maroon',name:'Maroon',menu:'#6d1425',text:'#ffffff',open:'#ffcf7d',page:'#fae0e3',ink:'#8c1a30',banner:['#5f1020','#a02840']},
 {id:'red',name:'Red',menu:'#a01818',text:'#ffffff',open:'#ffea8a',page:'#ffe3df',ink:'#a81c1b',banner:['#961716','#cf3230']},
 {id:'violet',name:'Dark Purple',menu:'#3c1a6e',text:'#ffffff',open:'#ffc6f3',page:'#e9ddfa',ink:'#54279a',banner:['#34165f','#6c38b8']},
 {id:'chocolate',name:'Chocolate',menu:'#4b2c1a',text:'#ffffff',open:'#ffc98a',page:'#f3e5d8',ink:'#6e3f22',banner:['#43260f','#85502d']},
 {id:'black',name:'Black',menu:'#16181d',text:'#ffffff',open:'#6fe3ff',page:'#e2e4e8',ink:'#22262e',banner:['#16181d','#414753']}
];
// amount of the second colour, 0 to 1
export const mixed=(a,b,amount)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-amount)+parseInt(b.slice(i,i+2),16)*amount).toString(16).padStart(2,'0')).join('');
export const isDark=theme=>theme.text==='#ffffff';
// Every colour the styles use. The entries of a dark menu are a little lighter than the menu; those of a pale one are nearly white.
export const themeColours=t=>({menu:t.menu,text:t.text,open:t.open,page:t.page,ink:t.ink,'banner-a':t.banner[0],'banner-b':t.banner[1],
 entry:mixed(t.menu,'#ffffff',isDark(t)?.1:.72),line:mixed(t.menu,isDark(t)?'#ffffff':t.text,.24),tile:mixed(t.page,'#ffffff',.35),'tile-line':mixed(t.page,t.ink,.28),soft:mixed(t.banner[1],'#ffffff',.86)});
// Look of the main menu and its sub-menus. Cards is the menu as it is; choosing it stores nothing. Every look takes the colours of the chosen theme.
export const MENU_STYLES=[{id:'cards',name:'Cards'},{id:'v46',name:'V46 Style'},{id:'tiles',name:'Colour Icons'},{id:'round',name:'Round Icons'},{id:'soft',name:'Soft Colours'},{id:'bold',name:'Bold Colours'},{id:'lines',name:'Simple Lines'},{id:'grid',name:'Grid'}];
export const MENU_KEY='smssMenu';
export const menuStyleOf=id=>MENU_STYLES.find(m=>m.id===id)??MENU_STYLES[0];
export const THEME_KEY='smssTheme';
export const themeOf=id=>THEMES.find(t=>t.id===id)??THEMES[0];
export function mountThemeChoice({doc=document,storage=()=>globalThis.localStorage}={}){
 const root=doc.documentElement;
 const saved=()=>{try{return themeOf(storage().getItem(THEME_KEY))}catch{return THEMES[0]}};
 const savedMenu=()=>{try{return menuStyleOf(storage().getItem(MENU_KEY))}catch{return MENU_STYLES[0]}};
 const showMenu=style=>{
  for(const m of MENU_STYLES)root.classList.toggle('menu-'+m.id,m===style&&m!==MENU_STYLES[0]);
  for(const b of box.querySelectorAll('[data-menu-style]'))b.setAttribute('aria-pressed',String(b.dataset.menuStyle===style.id));
 };
 const show=theme=>{
  const plain=theme===THEMES[0];root.classList.toggle('has-theme',!plain);root.classList.toggle('dark-menu',isDark(theme));
  for(const [part,colour] of Object.entries(themeColours(theme)))if(plain)root.style.removeProperty('--theme-'+part);else root.style.setProperty('--theme-'+part,colour);
  for(const b of box.querySelectorAll('[data-theme]'))b.setAttribute('aria-pressed',String(b.dataset.theme===theme.id));
 };
 const make=(tag,props,...inside)=>{const e=Object.assign(doc.createElement(tag),props);e.append(...inside);return e};
 const box=make('dialog',{id:'themeBox'});box.setAttribute('aria-labelledby','themeTitle');
 const choices=make('div',{className:'theme-choices'},...THEMES.map(theme=>{
  // A small picture of the theme: its menu with its writing, its banner and its page.
  const dot=make('span',{className:'theme-dot'},make('i',{textContent:'Aa'}),make('b',{}));const [side,top]=dot.children;
  dot.style.background=theme.page;side.style.background=theme.menu;side.style.color=theme.text;top.style.background=`linear-gradient(110deg,${theme.banner})`;
  const b=make('button',{type:'button'},dot,theme.name);b.dataset.theme=theme.id;
  b.addEventListener('click',()=>{try{if(theme===THEMES[0])storage().removeItem(THEME_KEY);else storage().setItem(THEME_KEY,theme.id)}catch{}show(theme)});
  return b;
 }));
 const styles=make('div',{className:'menu-styles'},...MENU_STYLES.map(style=>{
  const b=make('button',{type:'button',textContent:style.name});b.dataset.menuStyle=style.id;
  b.addEventListener('click',()=>{try{if(style===MENU_STYLES[0])storage().removeItem(MENU_KEY);else storage().setItem(MENU_KEY,style.id)}catch{}showMenu(style)});
  return b;
 }));styles.setAttribute('role','group');styles.setAttribute('aria-label','Menu Style');
 const close=make('button',{type:'button',className:'theme-close',textContent:'Close'});close.addEventListener('click',()=>box.close());
 box.append(make('div',{className:'theme-head'},make('h2',{id:'themeTitle',textContent:'Theme & Menu'}),styles,close),choices);
 box.addEventListener('click',event=>{if(event.target===box)box.close()});doc.body.append(box);
 // On a phone the box is a low strip at the bottom and the portal above it stays bright and can be scrolled, so each colour is seen at once.
 const openBox=()=>{if(box.open)return;if(globalThis.matchMedia?.('(max-width:700px)').matches)box.show();else box.showModal();for(const b of box.querySelectorAll('[aria-pressed=true]'))b.scrollIntoView({block:'nearest',inline:'center'})};
 // On a phone the button stands beside "MAIN MENU", on a computer at the foot of the menu.
 for(const place of ['.portal-menu-label','.portal-sidebar-foot']){
  const open=make('button',{type:'button',className:'theme-open',textContent:'🎨 Theme & Menu'});open.addEventListener('click',openBox);doc.querySelector('#verifiedSidebar>'+place)?.append(open);
 }
 globalThis.addEventListener?.('storage',event=>{if(event.key===THEME_KEY)show(saved());if(event.key===MENU_KEY)showMenu(savedMenu())});
 show(saved());showMenu(savedMenu());
}
