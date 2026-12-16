import {chromium} from '@playwright/test'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({viewport:{width:1440,height:900}})
 p.setDefaultTimeout(30000)
 await p.goto('http://localhost:3100/challenges/slides#shared=semib-01')
 const button=name=>p.getByRole('button',{name,exact:true})
 await button('▷ Trình chiếu').click()
 for(let n=2;n<=17;n++){
   await button('›').last().click()
   if(![13,15,17].includes(n))continue
   await button('Chạy đáp án 3D').click()
   await button('▶ Chạy').click()
   await p.getByText('Đang chờ chạm Touch LED.',{exact:true}).waitFor()
   await button('Chạm Touch LED').click()
   if(n>13){
     await p.getByText('Đang chờ nhấn Bumper.',{exact:true}).waitFor()
     await button('Nhấn Bumper').click()
   }
   await p.getByText(/^Đạt nhiệm vụ!/).waitFor()
   console.log('PASS',n)
   await button('Trở về bài').click()
 }
}finally{await browser.close()}


