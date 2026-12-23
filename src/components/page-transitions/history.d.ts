export type Orientation=1|-1;
export interface PageNode {path:string;previous:PageNode|null;scroll:number}
export interface PageHistory {tail:PageNode;orientation:Orientation}
export const HISTORY_KEY:string;
export function pagePath(path:string):string;
export function createHistory(path:string,orientation?:Orientation):PageHistory;
export function visit(state:PageHistory,path:string):{state:PageHistory;direction:-1|0|1};
export function serializeHistory(state:PageHistory):string;
export function restoreHistory(value:string|null,path:string):PageHistory;
