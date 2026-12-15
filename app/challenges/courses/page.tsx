const courses=[
 ['Basic','Điều khiển robot','straight','Đi thẳng, quay góc và dừng đúng vị trí.'],
 ['Advanced','Cảm biến và vận chuyển','mx-disc-sort','Nhận diện màu, điều khiển nam châm và phân loại đĩa.'],
 ['Intensive','Luyện thi đấu','mx-vr-cargo','Lập chiến thuật, thử đường đi và tối ưu thời gian.']
];
export default function Courses(){
 return <section><small>ROBOCODE / LỘ TRÌNH</small><h1>Khóa học</h1>
 <p>Chương trình đang được xây dựng. Bạn có thể thử trước một sa bàn ở mỗi cấp độ.</p>
 <div className="course-list">{courses.map(([level,title,id,text])=><article key={id}>
 <img src={'/blocky/previews/'+id+'.webp'} alt={title}/>
 <div><small>{level} · Sắp ra mắt</small><h2>{title}</h2><p>{text}</p>
 <a href={'/blocky?challenge='+id}>Thử sa bàn →</a></div></article>)}</div></section>
}
