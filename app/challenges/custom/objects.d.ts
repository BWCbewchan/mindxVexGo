export type Options={color?:string,size?:number,depth?:number,height?:number,round?:boolean};
export const palette:Record<string,string>;
export function spec(kind:string,index:number,options?:Options):{width:number,depth:number,height:number,color:string,shape?:string};
