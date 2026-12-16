import type {Page} from "./deck";

export function visiblePresentationPages(pages:Pick<Page,"lab">[],hideSolutions:boolean){
 return pages.flatMap((page,index)=>hideSolutions&&page.lab?.solution?[]:[index]);
}

export function nextPresentationPage(visible:number[],current:number,direction:1|-1){
 if(direction===1)return visible.find(n=>n>current)??current;
 for(let i=visible.length-1;i>=0;i--)if(visible[i]<current)return visible[i];
 return current;
}

export function safePresentationStart(visible:number[],current:number){
 if(visible.includes(current))return current;
 return visible.find(n=>n>current)??visible.at(-1)??current;
}
