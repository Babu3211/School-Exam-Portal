// Small pieces shared by every printed card.
export const escapeHtml=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
export const safePicture=v=>typeof v==='string'&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(v)?v:'';
export const EMBLEM='<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="#fffdf7" stroke="currentColor" stroke-width="3"/><path d="M22 34 Q38 28 50 41 Q62 28 78 34 V68 Q62 62 50 74 Q38 62 22 68Z M50 41V74" fill="none" stroke="currentColor" stroke-width="3.5"/></svg>';
