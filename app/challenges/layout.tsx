'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import './challenges.css';

const areas=[
 ['/challenges','Thử thách','M4 4h16v5H4zM4 14h6v6H4zM14 14h6v6h-6z'],
 ['/challenges/custom','Tạo sa bàn','M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15'],
 ['/challenges/courses','Khóa học','M2 8l10-5 10 5-10 5zM6 10v6q6 5 12 0v-6M22 8v8']
];
export default function Hub({children}:{children:React.ReactNode}){
 const path=usePathname();
 return <main className="problems">
 <header><a href="/"><img src="/mindx-logo-color-mark.png" alt="mindX"/></a><b>RoboCode</b><a href="/training">Luyện tập 2D</a><a href="/blocky">Mở trình lập trình →</a></header>
 <div className="hub"><div className="rail" role="navigation" aria-label="RoboCode">
 <Link className="rail-brand" href="/"><img width="89" src="/mindx-logo-color-mark.png" alt="mindX"/></Link>
 {areas.map(([href,name,icon])=><Link key={href} href={href} aria-current={path===href?'page':undefined}>
 <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden><path d={icon}/></svg>{name}</Link>)}
 </div>{children}</div></main>
}
