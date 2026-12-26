import Link from 'next/link';
import MindxLogo from './mindx-logo';
import './landing.css';

const nav=[['Điện tử','/electronics'],['Lắp ráp','/assembly/projects'],['Lập trình','/blocky'],['Thử thách','/challenges'],['Thi đấu','/robolab'],['Lớp học','/classroom']] as const;

const stats=[['889','chi tiết CAD VEX GO, IQ, LEGO'],['113','thử thách có sa bàn'],['38','sa bàn FLL / WRO'],['496','câu hỏi ôn tập']] as const;

const news=[
 {id:'robocode',tag:'MỚI · LẬP TRÌNH',title:'RoboCode',text:'Kéo thả khối lệnh, chạy robot trên sân 3D với nhiều sân: mê cung, RoboCity, lấy vật bằng nam châm. Có lộ trình, phần thưởng và Xưởng robot; dùng được khi mất mạng.',href:'/blocky',cta:'Mở RoboCode',img:'/landing/robocode.webp',w:1280,h:720,points:['VR Playground','Phần thưởng & lộ trình','Tự thiết kế robot']},
 {id:'robots',tag:'MỚI · THI ĐẤU',title:'Robot riêng cho từng sa bàn',text:'Mỗi sa bàn FLL và WRO tự nạp robot mindX đúng luật, kèm bảng cổng cảm biến và động cơ. Thêm 21 bài luyện từ dò line đến sumo.',href:'/robolab?view=competitions',cta:'Xem sa bàn FLL / WRO',img:'/landing/wro-junior.webp',w:800,h:387,points:['6 mẫu robot thi đấu','21 bài luyện tập','Đấu trường 4 robot']},
 {id:'build',tag:'MỚI · LẮP RÁP',title:'Dự án và thư viện chung một nơi',text:'Khu Lắp ráp gộp dự án của bạn với thư viện mẫu đã duyệt, giao diện sáng và gọn hơn.',href:'/assembly/projects',cta:'Vào Lắp ráp',img:'/landing/part-go-brain.webp',w:320,h:320,points:['Dự án của tôi','Thư viện mẫu','VEX GO · IQ · LEGO']},
] as const;

const zones=[
 {id:'build',no:'01',name:'Lắp ráp',title:'Ý tưởng có hình hài.',text:'Lắp robot từ chi tiết CAD thật, căn chốt và lỗ, giới hạn theo bộ kit, rồi xuất hướng dẫn lắp từng bước.',href:'/assembly/projects',cta:'Bắt đầu lắp ráp',links:[['Dự án của tôi','/assembly/projects'],['Thư viện mẫu','/library'],['In 3D VEX IQ','/iq-print/index.html']]},
 {id:'code',no:'02',name:'Lập trình',title:'Cho bản lắp chuyển động.',text:'Khối lệnh VEXcode GO trên sân 3D, hoặc nạp thẳng vào VEX GO Brain qua Bluetooth.',href:'/blocky',cta:'Mở RoboCode',links:[['Thử thách','/challenges'],['Robot thật','/studio']]},
 {id:'mission',no:'03',name:'Thử thách',title:'Tìm một cách đi khác.',text:'Chọn bài theo độ khó, xem trước sa bàn rồi mở đúng nhiệm vụ trong RoboCode.',href:'/challenges',cta:'Chọn thử thách',links:[['Luyện tập 2D','/training'],['Tạo sa bàn','/training/custom']]},
 {id:'compete',no:'04',name:'Thi đấu',title:'Sẵn sàng cho sân thi.',text:'Sa bàn FLL và WRO, mỗi sa bàn có robot mindX riêng; lập trình bằng khối hoặc Python.',href:'/robolab?view=competitions',cta:'Vào RoboLab',links:[['Sa bàn FLL / WRO','/robolab?view=competitions'],['Đấu trường','/robolab?tool=arena']]},
 {id:'class',no:'05',name:'Lớp học',title:'Mỗi buổi học thêm động lực.',text:'Quản lý lớp, cộng điểm, giao quiz ôn tập và trình chiếu bảng thành tích trên màn hình lớn.',href:'/classroom',cta:'Mở lớp học',links:[['Lớp của tôi','/classroom'],['Quiz & bài tập','/quiz']]},
 {id:'brain',no:'06',name:'Trạm Brain',title:'Điều phối nhiều nhóm VEX GO.',text:'Quản lý tới 12 nhóm trên một màn hình: xem tổng quan khối lệnh kiểu Windows+Tab, đổi tên & xóa nhóm, ghép QR và cấp quyền chạy robot.',href:'/brain-hub/index.html',cta:'Mở Trạm Brain',links:[['Trạm giáo viên','/brain-hub/index.html'],['Studio robot thật','/studio']]},
] as const;

const steps=[
 ['15 phút','Lắp mô hình','Chọn mẫu trong thư viện hoặc lắp mới, theo hướng dẫn từng bước.'],
 ['20 phút','Viết chương trình','Kéo khối lệnh, chạy thử trên robot ảo trước khi nạp vào robot thật.'],
 ['15 phút','Giải thử thách','Hoàn thành nhiệm vụ trên sa bàn, so với lời giải mẫu.'],
 ['Câu lạc bộ','Luyện thi đấu','Vào sa bàn FLL/WRO với robot đúng luật và đấu trường nhiều robot.'],
] as const;

const allTools=[
 {group:'Thiết kế & lắp ráp',items:[['Lắp ráp · Dự án của tôi','/assembly/projects','Lắp VEX GO / IQ / LEGO, xuất hướng dẫn PDF'],['Lắp ráp · Thư viện mẫu','/library','Mẫu đã duyệt, xem 3D và mở bản sao'],['In 3D VEX IQ','/iq-print/index.html','Xoay xem linh kiện, tải STL và 3MF màu'],['Cài đặt bộ kit','/assembly/projects','Trong dự án: File → Cài đặt bộ kit'],['API Assembly cho AI','/assembly/api-demo.html','Điều khiển mô hình bằng lệnh'],['Demo xe thi đấu','/assembly/competition-demo.html','Xe 2 motor dựng qua API']]},
 {group:'Lập trình & mô phỏng',items:[['Trạm giáo viên VEX GO','/brain-hub/index.html','Quản lý nhiều nhóm, tổng quan khối lệnh và ghép QR'],['Studio robot thật','/studio','Khối lệnh và kết nối VEX GO'],['RoboCode','/blocky','Khối lệnh, sân 3D, mê cung và bóng đá robot'],['Lắp & lập trình RoboLab','/robolab','Lắp robot, lập trình, mô phỏng']]},
 {group:'Thi đấu FLL / WRO',items:[['Sa bàn FLL / WRO','/robolab?view=competitions','38 sa bàn, robot riêng từng sa bàn'],['Bài luyện tập','/robolab?view=practice','21 bài từ dễ đến khó'],['Thiết kế robot','/robolab?tool=configurator','Tự chọn cảm biến, động cơ, tay gắp'],['Tạo sa bàn thi đấu','/robolab?tool=builder','Dựng thảm, tường và vật thể'],['Đấu trường','/robolab?tool=arena','Tối đa 4 robot thi cùng lúc']]},
 {group:'Học tập & lớp học',items:[['Thử thách nhiệm vụ','/challenges','Nhiệm vụ điều hướng và cảm biến'],['Tự thiết kế thử thách','/training/custom','Đặt vật cản, vùng đích riêng'],['Quiz & bài tập','/quiz','Ôn tập khối lệnh ở lớp và ở nhà'],['Lớp học','/classroom','Điểm, nhóm và hoạt động lớp'],['8 kịch bản STEM','/simulation/teacher.html','Giáo án, gợi ý và bản in'],['Tài khoản','/account','Đăng nhập và lưu bản lắp']]},
] as const;

function Arrow(){return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg>;}

function ZoneArt({id}:{id:string}){
 if(id==='build')return <div className="lp-art lp-art-build" aria-hidden="true"><img src="/landing/part-iq-beam.webp" width={320} height={320} alt="" loading="lazy" decoding="async"/><img src="/landing/part-go-brain.webp" width={320} height={320} alt="" loading="lazy" decoding="async"/><img src="/landing/part-iq-brain.webp" width={300} height={225} alt="" loading="lazy" decoding="async"/></div>;
 if(id==='code')return <div className="lp-art lp-art-code" aria-hidden="true"><img src="/landing/robocode.webp" width={1280} height={720} alt="" loading="lazy" decoding="async"/></div>;
 if(id==='mission')return <div className="lp-art lp-art-mission" aria-hidden="true"><svg viewBox="0 0 300 160"><defs><pattern id="lp-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#d4dcc9"/></pattern></defs><rect width="300" height="160" rx="14" fill="#f4f7ec"/><rect width="300" height="160" rx="14" fill="url(#lp-grid)"/><path d="M40 126H112V46H252" fill="none" stroke="#1f6b5e" strokeWidth="4" strokeDasharray="7 6" strokeLinecap="round"/><rect x="146" y="76" width="26" height="70" rx="5" fill="#3e5c57"/><circle cx="252" cy="46" r="18" fill="#c5f56a" stroke="#6f9a2c" strokeWidth="2"/><image href="/landing/training-robot.webp" x="20" y="104" width="42" height="42"/></svg></div>;
 if(id==='compete')return <div className="lp-art lp-art-compete" aria-hidden="true"><img src="/landing/wro-junior.webp" width={800} height={387} alt="" loading="lazy" decoding="async"/></div>;
 if(id==='brain')return <div className="lp-art lp-art-brain" aria-hidden="true"><img src="/landing/part-go-brain.webp" width={320} height={320} alt="" loading="lazy" decoding="async"/><div className="lp-brain-cards"><span><b>Nhóm 1</b><i>when started</i></span><span><b>Nhóm 2</b><i>drive forward</i></span><span><b>Nhóm 3</b><i>turn right</i></span><span><b>Nhóm 4</b><i>12 nhóm · QR</i></span></div></div>;
 return <div className="lp-art lp-art-class" aria-hidden="true"><img src="/landing/classroom-team.webp" width={520} height={347} alt="" loading="lazy" decoding="async"/><span>★ +3 <small>Sáng tạo</small></span></div>;
}

export default function Home(){
 return <main className="lp">
  <a className="lp-skip" href="#khu-vuc">Đến các khu chức năng</a>
  <header className="lp-nav">
   <div className="lp-container lp-nav-row">
    <Link href="/" className="lp-brand" aria-label="mindX Robotics Lab, trang chủ"><MindxLogo/><span className="lp-brand-text">ROBOTICS LAB</span></Link>
    <nav aria-label="Điều hướng chính" className="lp-nav-links">{nav.map(([label,href])=><Link key={href} href={href}>{label}</Link>)}</nav>
    <div className="lp-nav-end"><a className="lp-nav-all" href="#all-tools">Tất cả chức năng</a><a className="lp-btn lp-btn-sm lp-btn-lime lp-print" href="/iq-print/index.html">In 3D VEX IQ</a><Link className="lp-btn lp-btn-dark lp-btn-sm" href="/account">Đăng nhập</Link></div>
   </div>
  </header>

  <section className="lp-hero lp-container">
   <div className="lp-hero-copy">
    <a className="lp-badge" href="#moi"><b>Mới</b> RoboCode, robot riêng cho từng sa bàn FLL / WRO <Arrow/></a>
    <p className="lp-eyebrow">VEX GO · VEX IQ · LEGO · FLL · WRO</p>
    <h1>Lắp robot, lập trình, rồi mang đi <em>thi đấu.</em></h1>
    <p className="lp-lead">Một nơi cho cả buổi học robotics: lắp mô hình 3D từ chi tiết CAD thật, chạy code trên robot ảo hoặc robot thật, luyện thử thách và vào sa bàn thi đấu.</p>
    <div className="lp-actions">
     <Link className="lp-btn lp-btn-lime" href="/assembly/projects">Bắt đầu lắp ráp <Arrow/></Link>
     <a className="lp-btn lp-btn-dark" href="/brain-hub/index.html">Trạm giáo viên VEX GO <Arrow/></a>
     <Link className="lp-btn lp-btn-line" href="/challenges">Mở thử thách</Link>
     <a className="lp-btn lp-btn-line" href="/iq-print/index.html">In 3D VEX IQ <Arrow/></a>
    </div>
   </div>
   <div className="lp-hero-visual">
    <figure className="lp-window">
     <div className="lp-window-bar" aria-hidden="true"><i/><i/><i/><span>RoboCode · Robot mẫu</span></div>
     <img src="/landing/robocode.webp" width={1280} height={720} fetchPriority="high" decoding="async" alt="Khối lệnh VEXcode GO bên cạnh robot trên sân 3D trong RoboCode"/>
    </figure>
    <div className="lp-float lp-float-part" aria-hidden="true"><img src="/landing/part-go-brain.webp" width={56} height={56} decoding="async" alt=""/><div><b>Lắp từ CAD thật</b><small>75 chi tiết VEX GO</small></div></div>
    <div className="lp-float lp-float-field" aria-hidden="true"><img src="/landing/wro-junior.webp" width={56} height={56} decoding="async" alt=""/><div><b>WRO 2026 Junior</b><small>Robot mindX riêng</small></div></div>
   </div>
  </section>

  <section className="lp-container" aria-label="Con số">
   <dl className="lp-stats">{stats.map(([n,label])=><div key={label}><dt>{label}</dt><dd>{n}</dd></div>)}</dl>
  </section>

  <section id="moi" className="lp-container lp-section" aria-labelledby="news-title">
   <div className="lp-head"><div><p className="lp-eyebrow">VỪA CẬP NHẬT</p><h2 id="news-title">Có gì mới.</h2></div><p>Những tính năng vừa thêm vào mindX Robotics Lab.</p></div>
   <div className="lp-news">{news.map(n=><article key={n.id} className={`lp-new lp-new-${n.id}`}>
    <div className="lp-new-art" aria-hidden="true"><img src={n.img} width={n.w} height={n.h} alt="" decoding="async"/></div>
    <div className="lp-new-body">
     <span className="lp-new-tag">{n.tag}</span>
     <h3><Link href={n.href} className="lp-zone-link">{n.title}</Link></h3>
     <p>{n.text}</p>
     <ul>{n.points.map(pt=><li key={pt}>{pt}</li>)}</ul>
     <span className="lp-zone-cta" aria-hidden="true">{n.cta} <Arrow/></span>
    </div>
   </article>)}</div>
  </section>

  <section id="khu-vuc" className="lp-container lp-section" aria-labelledby="zones-title">
   <div className="lp-head"><div><p className="lp-eyebrow">SÁU KHU, MỘT HÀNH TRÌNH</p><h2 id="zones-title">Chọn nơi bắt đầu.</h2></div><p>Mỗi khu gom các công cụ cùng mục đích, từ lần lắp đầu tiên đến ngày thi.</p></div>
   <div className="lp-zones">{zones.map(z=><article key={z.id} className={`lp-zone lp-zone-${z.id}`}>
    <div className="lp-zone-top"><span>{z.no} / {z.name.toUpperCase()}</span></div>
    <ZoneArt id={z.id}/>
    <h3>{z.href.endsWith('.html')?<a href={z.href} className="lp-zone-link">{z.title}</a>:<Link href={z.href} className="lp-zone-link">{z.title}</Link>}</h3>
    <p>{z.text}</p>
    <ul className="lp-zone-sub" aria-label={`Trong ${z.name}`}>{z.links.map(([label,href])=><li key={label}>{href.endsWith('.html')?<a href={href}>{label}</a>:<Link href={href}>{label}</Link>}</li>)}</ul>
    <span className="lp-zone-cta" aria-hidden="true">{z.cta} <Arrow/></span>
   </article>)}</div>
  </section>

  <section className="lp-band">
   <div className="lp-container lp-section">
    <div className="lp-head"><div><p className="lp-eyebrow">TỪ LẮP ĐẾN THI</p><h2>Một buổi học điển hình.</h2></div></div>
    <ol className="lp-steps">{steps.map(([time,title,text],i)=><li key={title}><span>Bước {i+1} · {time}</span><b>{title}</b><p>{text}</p></li>)}</ol>
   </div>
  </section>

  <section className="lp-container lp-section">
   <div className="lp-teach">
    <div className="lp-teach-copy"><p className="lp-eyebrow lp-eyebrow-lime">DÀNH CHO GIÁO VIÊN</p><h2>Từ một mô hình đến cả một buổi học.</h2><p>72 bài học gốc và 496 câu hỏi luyện tập theo khóa ARM và PRE, 8 kịch bản STEM có bản in, lớp học với điểm thưởng và trình chiếu.</p></div>
    <ul className="lp-teach-links">
     <li><a href="/brain-hub/index.html"><b>Trạm giáo viên VEX GO</b><small>Ghép nhóm bằng QR, cùng sửa bài trên mạng lớp</small><Arrow/></a></li>
     <li><a href="/simulation/teacher.html"><b>8 kịch bản STEM</b><small>Mục tiêu, hoạt động, gợi ý và bản in</small><Arrow/></a></li>
     <li><Link href="/classroom"><b>Điều hành lớp học</b><small>Điểm, nhóm, trình chiếu thành tích</small><Arrow/></Link></li>
     <li><Link href="/quiz"><b>Quiz & bài tập</b><small>Ôn tập theo từng buổi của khóa học</small><Arrow/></Link></li>
    </ul>
   </div>
  </section>

  <section id="all-tools" className="lp-container lp-section" aria-labelledby="all-tools-title">
   <div className="lp-head"><div><p className="lp-eyebrow">MỌI CÔNG CỤ TRONG MỘT NƠI</p><h2 id="all-tools-title">Tất cả chức năng.</h2></div><p>Đi thẳng tới công cụ bạn cần.</p></div>
   <div className="lp-tools">{allTools.map(col=><div key={col.group}><h3>{col.group}</h3><ul>{col.items.map(([name,href,text])=><li key={name}><Link href={href}><b>{name}</b><small>{text}</small></Link></li>)}</ul></div>)}</div>
  </section>

  <footer className="lp-footer">
   <div className="lp-container lp-footer-row">
    <Link href="/" aria-label="mindX, trang chủ"><MindxLogo inverse/></Link>
    <p>Lắp ráp · Lập trình · Thử thách · Thi đấu · Lớp học</p>
    <p className="lp-footer-note">RoboLab dùng Gears (GPL-3.0). <a href="/robolab">Xem nguồn mở trong RoboLab</a></p>
   </div>
  </footer>
 </main>;
}
