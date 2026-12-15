import fs from 'node:fs';
const dir='public/library/reference/';
const index=JSON.parse(fs.readFileSync(dir+'index.json'));
const models=[];
for(const version of ['','-2-0']){
  for(const suffix of ['base'+version,'base'+version+'-claw','advanced'+version]){
    const slug='go-competition-'+suffix;
    const doc=JSON.parse(fs.readFileSync(dir+slug+'.json'));
    const entry=index.models.find(m=>m.slug===slug);
    if(!suffix.includes('advanced')&&!suffix.includes('claw')){
      models.push(entry);
      continue;
    }
    const advanced=suffix.startsWith('advanced');
    const note=(advanced?'Tay nâng và càng xúc':'Khung xe có tay gắp')+' · Bản tham khảo từ hướng dẫn 3D. Một số khớp chưa được xác nhận. Kiểm tra trước khi lắp thật.';
    models.push({slug,title:doc.title,platform:'vexgo',kind:'robot',course:'go-competition',courseName:'VEX GO thi đấu',note,parts:doc.parts.length,electronics:doc.parts.filter(p=>p.sku.startsWith('269')).length,source:'VEX GO Hero Robot',picture:'/library/reference/'+slug+'.jpg',children:[],parents:[],subassemblyCount:0,listed:true});
  }
}
for(const m of models)for(const path of ['public'+m.picture,'public/robot-models/'+m.slug+'.glb'])fs.accessSync(path);
index.models=[...models,...index.models.filter(m=>!models.some(h=>h.slug===m.slug))];
fs.writeFileSync(dir+'index.json',JSON.stringify(index,null,1)+'\n');
fs.writeFileSync('public/robot-models/hero.json',JSON.stringify(models,null,1)+'\n');
