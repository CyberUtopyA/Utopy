import luaLogo from '../assets/lua-logo-display.png';
import bassiLogo from '../assets/bassi-logo-display.png';
// Public navigation configuration; no identity, availability or management rights implied.
export const publicSpaceShortcuts = [
 {id:'bassi',name:'Bassi',path:'/bassi',image:bassiLogo},
 {id:'lua',name:'LUA',path:'/lua',image:luaLogo},
];
export function orderedSpaces<T extends {path:string}>(spaces:T[],lastPath:string):T[]{
 return [...spaces].sort((a,b)=>Number(b.path===lastPath)-Number(a.path===lastPath));
}
