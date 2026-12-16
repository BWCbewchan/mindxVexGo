const headers = {
  "User-Agent": "MindXSlideStudio/1.0 (https://robotics.tpsmindx.com/)",
};
const cached = { "Cache-Control": "public, max-age=600, s-maxage=3600" };
type Wiki = { key: string; title: string; thumbnail?: { url: string } };
type Nasa = {
  data: { title: string; nasa_id: string; center: string }[];
  links?: { href: string; render: string; width: number }[];
};
export async function GET(request: Request) {
  const args = new URL(request.url).searchParams;
  const q = args.get("q")?.trim(),
    type = args.get("type"),
    poster = args.get("poster");
  try {
    if (poster) {
      const u = new URL(poster);
      if (!(
        /^https:\/\/images-assets\.nasa\.gov\/(image|video)\/[^/]+\/[^/]+~(medium|large|small|thumb)\.jpg$/i.test(
          u.href,
        ) ||
        /^https:\/\/i\.ytimg\.com\/vi\/[\w-]{11}\/hqdefault\.jpg$/.test(u.href)
      ))
        return new Response(null, { status: 400 });
      const r = await fetch(u, {
        headers,
        signal: AbortSignal.timeout(9000),
        redirect: "error",
      });
      if (!r.ok || !r.headers.get("content-type")?.startsWith("image/jpeg"))
        throw Error();
      return new Response(r.body, {
        headers: {
          ...cached,
          "Content-Type": "image/jpeg",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    if (!q || q.length > 100) return new Response(null, { status: 400 });
    if(type==='vi'){
      const term=q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d')
      const results=[]
      if(/\b(quat|fan|dong co|canh quay|lam mat|dien gio)\b/.test(term)){
        results.push({title:'Quạt điện tạo gió thế nào?',source:'/slides/fan-vi.mp4',credit:'mindX · Thuyết minh tiếng Việt · 31 giây',image:'/slides/fan.png',thumb:'/slides/fan.png',video:'/slides/fan-vi.mp4'})
        const youtube='OQNaJR0wHPU',image='https://i.ytimg.com/vi/'+youtube+'/hqdefault.jpg'
        results.push({title:'Quạt điện hoạt động như thế nào?',youtube,image,thumb:image,source:'https://www.youtube.com/watch?v='+youtube,credit:'Tri Thức Nhân Loại · YouTube'})
      }
      if(process.env.YOUTUBE_API_KEY){
        const params=new URLSearchParams({part:'snippet',type:'video',videoEmbeddable:'true',safeSearch:'strict',regionCode:'VN',relevanceLanguage:'vi',maxResults:'10',q:q+' tiếng Việt',key:process.env.YOUTUBE_API_KEY})
        const response=await fetch('https://www.googleapis.com/youtube/v3/search?'+params,{signal:AbortSignal.timeout(6500),next:{revalidate:3600}}).catch(()=>null)
        if(response?.ok)for(const r of (await response.json()).items||[]){
          const youtube=r.id.videoId,image='https://i.ytimg.com/vi/'+youtube+'/hqdefault.jpg'
          if(/^[a-zA-Z0-9_-]{11}$/.test(youtube)&&youtube!=='OQNaJR0wHPU')results.push({title:r.snippet.title,youtube,image,thumb:image,source:'https://www.youtube.com/watch?v='+youtube,credit:r.snippet.channelTitle+' · YouTube'})
        }
      }
      return Response.json(results,{headers:cached})
    }
    if(type==='wikivideo'){
      const params=new URLSearchParams({action:'query',format:'json',generator:'search',gsrnamespace:'6',gsrsearch:q+' filetype:video',gsrlimit:'16',prop:'imageinfo',iiprop:'url|extmetadata|size',iiurlwidth:'480',iiextmetadatafilter:'LicenseShortName'})
      const result=await fetch('https://commons.wikimedia.org/w/api.php?'+params,{headers,signal:AbortSignal.timeout(15000)})
      if(!result.ok)throw Error()
      type Clip={title:string;imageinfo?:{url:string;descriptionurl:string;thumburl:string;extmetadata?:{LicenseShortName?:{value:string}}}[]}
      let data=await result.json()
      if(!data.query?.pages&&/wind turbine|wind farm/i.test(q)){
        for(const k of ['generator','gsrnamespace','gsrsearch','gsrlimit'])params.delete(k)
        params.set('titles','File:Brooklyn Wind Turbine.webm')
        data=await (await fetch('https://commons.wikimedia.org/w/api.php?'+params,{headers,signal:AbortSignal.timeout(10000)})).json()
      }
      if(data.error)throw Error()
      const clips:Clip[]=Object.values(data.query?.pages||{})
      return Response.json(clips.flatMap(c=>{
        const i=c.imageinfo?.[0]
        if(!i?.url.startsWith('https://upload.wikimedia.org/wikipedia/commons/')||!new URL(i.url).pathname.endsWith('.webm')||!i.thumburl)return []
        return [{title:c.title.slice(5,-5),image:i.thumburl,thumb:i.thumburl,video:i.url.split("?")[0],source:i.descriptionurl,credit:'Wikimedia Commons · '+(i.extmetadata?.LicenseShortName?.value||'Xem giấy phép')}]
      }),{headers:cached})
    }
    const wiki = type === "wiki",
      video = type === "video";
    const url = wiki
      ? "https://commons.wikimedia.org/w/rest.php/v1/search/page?limit=36&q=" +
        encodeURIComponent("File:" + q)
      : "https://images-api.nasa.gov/search?page_size=24&media_type=" +
        (video ? "video" : "image") +
        "&q=" +
        encodeURIComponent(q);
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(9500) });
    if (wiki && !r.ok) {
      const prefix = encodeURIComponent(q[0].toUpperCase() + q.slice(1));
      const backup = await fetch(
        "https://commons.wikimedia.org/w/api.php?action=query&format=json&list=allimages&aiprefix=" +
          prefix +
          "&ailimit=48&aiprop=url",
        { headers, signal: AbortSignal.timeout(7000) },
      );
      const files: { url: string; descriptionurl: string; title: string }[] = (
        await backup.json()
      ).query.allimages;
      return Response.json(
        files
          .flatMap((f) => {
            const path = new URL(f.url).pathname;
            if (!/\.(jpe?g|png)$/i.test(path)) return [];
            const base =
              "https://upload.wikimedia.org" +
              path.replace("/commons/", "/commons/thumb/") +
              "/";
            const file = path.split("/").pop();
            return [
              {
                title: decodeURIComponent(file!).replaceAll("_", " "),
                source: f.descriptionurl,
                credit: "Wikimedia Commons",
                image: base + "960px-" + file,
                thumb: base + "250px-" + file,
              },
            ];
          })
          .slice(0, 24),
        { headers: cached },
      );
    }
    if (!r.ok) throw Error();
    const data = await r.json();
    if (wiki) {
      const results = (data.pages as Wiki[]).flatMap((p) => {
        if (!p.thumbnail || !/^File:.*\.(jpg|jpeg|png)$/i.test(p.key))
          return [];
        const path = new URL(p.thumbnail.url).pathname;
        if (!path.startsWith("/wikipedia/commons/thumb/")) return [];
        const image =
          "https://upload.wikimedia.org" + path.replace(/\/\d+px-/, "/960px-");
        return [
          {
            title: p.title.slice(5),
            source:
              "https://commons.wikimedia.org/wiki/" + encodeURIComponent(p.key),
            credit: "Wikimedia Commons",
            image,
            thumb: image.replace("/960px-", "/250px-"),
          },
        ];
      });
      return Response.json(results, { headers: cached });
    }
    return Response.json(
      (data.collection.items as Nasa[]).flatMap((i) => {
        const d = i.data[0],
          links =
            i.links?.filter(
              (l) => l.render === "image" && l.href.endsWith(".jpg"),
            ) || [];
        if (!d || !links.length) return [];
        const photo = (link: (typeof links)[number]) =>
          link.href.replace(/^http:/, "https:");
        const image = photo(links.find((l) => l.width >= 800) || links[0]);
        if (!image.startsWith("https://images-assets.nasa.gov/")) return [];
        return [
          {
            title: d.title,
            credit: "NASA · " + d.center,
            source:
              "https://images.nasa.gov/details/" +
              encodeURIComponent(d.nasa_id),
            image,
            thumb: photo(
              links.find((l) => l.width >= 200 && l.width <= 640) || links[0],
            ),
            video: video
              ? image.replace(/~[^/]+\.jpg$/, "~medium.mp4")
              : undefined,
          },
        ];
      }),
      { headers: cached },
    );
  } catch {
    return Response.json(
      { error: "Nguồn tư liệu tạm thời không phản hồi" },
      { status: 502 },
    );
  }
}
