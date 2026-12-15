import {chromium} from '@playwright/test';
import fs from 'node:fs';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage();
 await page.goto(process.env.BLOCKY_URL||'http://localhost:3100/blocky/index.html',{waitUntil:'domcontentloaded'});
 const file=fs.readdirSync('public/blocky/assets').find(x=>x.startsWith('map-policy-')&&x.endsWith('.js'));
 const data=await page.evaluate(async file=>{
  const {r:maps}=await import('/blocky/assets/'+file);
  return maps.filter(m=>m.graded||m.practice).map(({id,difficulty,name,description,objects,goal,checkpoints,rules,practice})=>({id,name,description,goal,checkpoints,objects:objects.map(({x,z,width,depth,color,shape})=>({x,z,width,depth,color,shape})),mode:rules.completion,practice,difficulty}));
 },file);
 console.log(data.length);
 if(data.length>=100)fs.writeFileSync('app/challenges/maps.json',JSON.stringify(data));
}finally{await browser.close()}
