import type {Board} from './board';
export type Controls={inspect:boolean,orbit:boolean,begin:(cell:number)=>void,paint:(cell:number)=>void,end:()=>void};
export function mount(host:HTMLElement,events:{current:Controls},fail:()=>void):{update:(board:Board,model:string,selected:number|null)=>void,reset:()=>void,dispose:()=>void};
