export const nodePanelPath=slug=>'/mi-espacio/n/'+encodeURIComponent(slug);
export function legacyNodePanelPath(path){
 const match=path.match(/^\/(?:n\/)?([^/]+)\/(?:panel|gestionar)\/?$/);
 try{return match?nodePanelPath(decodeURIComponent(match[1])):null;}catch{return null;}
}
