import fs from 'node:fs';
const base='public/blocky/';
const file=base+'assets/'+fs.readdirSync(base+'assets').find(f=>/^App-.*\.js$/.test(f));
let app=fs.readFileSync(file,'utf8');
if(!app.includes('mxStudioDock')){
 const patches=[
 ['[he,ge]=(0,Z.useState)(55)','[he,ge]=(0,Z.useState)(62),[mxStudioDock,setMxDock]=(0,Z.useState)(true)'],
 ['N===`split`&&G&&(0,X.jsx)(`div`,{className:`split-divider`','(N===`split`||N==="desktop"&&mxStudioDock)&&G&&K!=="football-08"&&(0,X.jsx)(`div`,{className:`split-divider`'],
 ['docked:N===`single`||N===`split`','docked:N===`single`||N===`split`||N==="desktop"&&mxStudioDock'],
 ['className:`studio-header`,children:[','className:`studio-header`,children:[(0,X.jsx)("a",{className:"mx-home",href:"/",target:"_top",title:"Trang chủ mindX",children:(0,X.jsx)("img",{src:"/mindx-logo-color-mark.png",alt:"mindX"})}),'],
 ['className:`studio-history`,children:[','className:`studio-history`,children:[N==="desktop"&&G&&(0,X.jsx)("button",{className:"mx-dock",onClick:()=>setMxDock(!mxStudioDock),children:mxStudioDock?"Cửa sổ nổi":"Chia đôi"}),'],
 ['className:`studio-actions`,children:[','className:`studio-actions`,children:[(0,X.jsx)("button",{className:"mx-guide",title:"Hướng dẫn thiết bị VEX GO",onClick:()=>window.parent===window?window.open("/electronics?guide=1","_blank","noopener"):window.parent.postMessage("robocode:guide",location.origin),children:"Hướng dẫn"}),'],
 ['children:`Chương trình đầu tiên của bạn`','children:"Bắt đầu lập trình"'],
 ['Thêm khối bắt đầu, rồi nối các lệnh để robot di chuyển.','Nối các khối lệnh dưới when started để điều khiển robot.'],
 ['Kéo khối từ thư viện bên trái · Nhấn Run để chạy thử','Chọn sân rồi nhấn ▶ Run để chạy thử'],
 ['className:`code-empty-icon`,"aria-hidden":`true`,children:`⌘`','className:"code-empty-icon","aria-hidden":"true",children:(0,X.jsx)("img",{src:"/blocky/icons/robot-192.png",alt:""})']
 ];
 for(const [a,b] of patches){if(!app.includes(a))throw Error(a);app=app.replace(a,b)}
 fs.writeFileSync(file,app);
}
const index=base+'index.html';
let page=fs.readFileSync(index,'utf8');
for(const name of ['training-frame','vr-playgrounds','import-go','studio-start']){
 if(!page.includes('/robot-models/'+name+'.js'))page=page.replace('<script src="/robot-models/picker.js">','<script src="/robot-models/'+name+'.js"></script><script src="/robot-models/picker.js">');
}
if(!page.includes('mindx-studio.css'))page=page.replace('</head>','<link rel="stylesheet" href="/blocky/mindx-studio.css">\n  </head>');
fs.writeFileSync(index,page);
if(!app.includes('mxChallengeId')){
 const edits=[
 ['(0,Z.useEffect)(()=>{D&&Mt.selectMap', 'const mxChallengeId=(new URLSearchParams(location.search)).get("challenge"),mxOpened=(0,Z.useRef)(false);(0,Z.useEffect)(()=>{if(!D&&!t&&mxChallengeId&&!mxOpened.current&&oe.some(m=>m.id===mxChallengeId&&(m.rules.completion!=="manual"||m.practice))){queueMicrotask(()=>{if(!F.current||mxOpened.current)return;mxOpened.current=true;const result=Mt.selectMap(mxChallengeId);if(["applied","unchanged"].includes(result.status)){Qe(true);me("simulator");window.mxProgress(mxChallengeId,"started")}else He("Không mở được bài đã chọn. Hãy chọn lại sân.")})}},[D,t,Mt,K]);(0,Z.useEffect)(()=>{D&&Mt.selectMap'],
 ['className:`studio-history`,children:[','className:`studio-history`,children:[(0,X.jsx)("a",{href:"/challenges",target:"_top",className:"mx-problems",children:"Thử thách"}),'],
 ['new we({getItem:e=>localStorage.getItem(e),setItem:(e,t)=>localStorage.setItem(e,t)})','new we({getItem:e=>localStorage.getItem(window.mxDraftKey(e)),setItem:(e,t)=>localStorage.setItem(window.mxDraftKey(e),t)})'],
 ['localStorage.getItem(c(`robocode.workspace.draft`))===s()', 'localStorage.getItem(window.mxDraftKey(c(`robocode.workspace.draft`)))===s()']
 ];
 for(const key of ['o','r','t'])edits.push(['A('+key+'.completion),Tn()', 'window.mxProgress('+key+'.completion.challengeId,"done"),A('+key+'.completion),Tn()']);
 for(const [a,b] of edits){if(!app.includes(a))throw Error(a);app=app.replace(a,b)}
 fs.writeFileSync(file,app);
}

if(!app.includes('/blocky/previews/')){
 const before='src:Wi(e),width:"320",height:"160"'.replaceAll('"','`');
 if(!app.includes(before))throw Error('Review preview markup');
 app=app.replace(before,'src:"/blocky/previews/"+e+".webp",width:768,height:512,onError:t=>{if(!t.currentTarget.src.startsWith("data:"))t.currentTarget.src=Wi(e)}');
 fs.writeFileSync(file,app);
}
