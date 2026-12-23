export const HISTORY_KEY='portfolio.page-history.v1';
export const pagePath=path=>path.replace(/\/+$/,'')||'/';

export function createHistory(path,orientation=1){
 return {tail:{path:pagePath(path),previous:null,scroll:0},orientation};
}

// A singly linked stack: selecting an ancestor makes it the tail. The newer
// nodes become unreachable. Arc orientation belongs to arrivals, not nodes.
export function visit(state,path){
 path=pagePath(path);
 if(state.tail.path===path)return {state,direction:0};
 let found=state.tail.previous;
 while(found&&found.path!==path)found=found.previous;
 return {
  state:{tail:found??{path,previous:state.tail,scroll:0},orientation:-state.orientation},
  direction:found?-1:1,
 };
}

export function serializeHistory(state){
 const pages=[];
 for(let node=state.tail;node;node=node.previous)pages.push({path:node.path,scroll:node.scroll});
 return JSON.stringify({version:1,pages:pages.reverse(),orientation:state.orientation});
}

export function restoreHistory(value,path){
 try{
  const parsed=JSON.parse(value);
  if(parsed?.version!==1||!Array.isArray(parsed.pages)||!parsed.pages.length||![-1,1].includes(parsed.orientation))throw Error('Invalid history');
  let tail=null;const seen=new Set();
  for(const page of parsed.pages){
   if(typeof page.path!=='string'||!page.path.startsWith('/')||seen.has(page.path)||!Number.isFinite(page.scroll)||page.scroll<0)throw Error('Invalid page');
   seen.add(page.path);tail={path:page.path,scroll:page.scroll,previous:tail};
  }
  if(tail.path===pagePath(path))return {tail,orientation:parsed.orientation};
 }catch{ /* A direct link, old schema or unavailable storage starts a new stack. */ }
 return createHistory(path);
}
