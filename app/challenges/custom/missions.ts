// Grid coordinates from the upper left. Each orthogonal step is 1 m.
const cell=(x:number,y:number)=>15*y+x;
const row=(y:number,l:number,r:number)=>Array.from({length:r-l+1},(_,i)=>cell(l+i,y));
const col=(x:number,t:number,b:number)=>Array.from({length:b-t+1},(_,i)=>cell(x,t+i));
export const missions=[
 ['Qua cổng phía bắc',[67],22,[...row(3,0,5),...row(3,9,14)],{}],
 ['Bến xe phía đông',[115],58,col(9,0,5),{post:[117,73]}],
 ['Sân tập chữ L',[52],48,[],{line:[...col(7,4,6),49,50,51]}],
 ['Trạm tín hiệu',[82,78],33,[],{red:[97],green:[80],blue:[63]}],
 ['Kiện hàng đầu tiên',[],52,[],{disc:[82]}],
 ['Đi giữa hai hàng cọc',[67,37],22,[],{post:[95,99,65,69,35,39]}],
 ['Hành lang chữ U',[116,56,48],108,[...col(9,5,9),...col(5,5,9)],{}],
 ['Vòng quanh hải đăng',[67,71,131,127],82,[],{post:[83,84,85,98,99,100,113,114,115]}],
 ['Đường ray gấp khúc',[82,86,41],38,[],{line:[97,83,84,85,71,56,40,39]}],
 ['Hai kho đối diện',[],52,[],{disc:[108,116],post:[80,84]}],
 ['Vận chuyển qua cầu',[],22,[...row(4,0,5),...row(4,9,14)],{disc:[109,115]}],
 ['Bãi thùng di động',[67,63],123,[],{crate:[97,82,66,93],post:[65,68,107]}],
 ['Tuần tra quanh cảng',[117,42,32,182],192,[...col(4,4,10),...col(10,4,10)],{post:[52,172,186]}],
 ['Mê cung ba cửa',[114,84,54,48],18,[...row(6,0,7),...row(6,11,14),...row(4,0,1),...row(4,5,14)],{}],
 ['Giao hàng bốn góc',[],82,[],{disc:[32,42,182,192],post:[64,70,154,160]}],
 ['Kho lạnh chia ngăn',[],37,[...col(5,4,10),...col(9,4,10)],{disc:[108,116,187]}],
 ['Đổi làn theo màu',[52,56,161,157],153,[],{red:[67,54],blue:[86,146],green:[159,155],post:[84,99,114,129]}],
 ['Đường vòng công trường',[107,32,42,192,187],182,[...row(5,4,10),...row(9,4,10)],{crate:[109,77,36,102,189],post:[47,87,147]}]
] as const;
export const designs=missions.map(([name,cp,goal,wall,extra],i)=>({
 name,cp:[...cp] as number[],goal,wall:[...wall] as number[],...extra,
 id:'workshop-'+String(i+1).padStart(2,'0'),difficulty:['easy','medium','hard'][Math.floor(i/6)]
}));