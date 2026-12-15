const tones:Record<string,string>={wall:'#548ded',post:'#f7b635',disc:'#e64159',crate:'#26ae83',green:'#23bb78',blue:'#3677ea',line:'#25364d',red:'#f4474c',erase:'#f5909a',goal:'#069673',cp:'#fbb536'};
export default function Piece({kind}:{kind:string}){
 const color=tones[kind],round=['post','disc','goal','cp'].includes(kind);
 const h=kind==='post'?21:kind==='wall'?15:kind==='crate'?20:kind==='erase'?9:4;
 const y=33-h;
 return <svg viewBox="0 0 52 46" width="44" height="40" aria-hidden="true">
 <ellipse cx="26" cy="36" rx="20" ry="7" fill="#163454" opacity=".09"/>
 {round?<g fill={color}>
 <path d={'M9 '+y+'v'+h+'a17 7 0 0 0 34 0v-'+h+'Z'}/>
 <path d={'M9 '+y+'v'+h+'a17 7 0 0 0 34 0v-'+h+'Z'} fill="#071a37" opacity=".23"/>
 <ellipse cx="26" cy={y} rx="17" ry="7"/>
 <ellipse cx="26" cy={y} rx="14" ry="5" fill="none" stroke="white" opacity=".45"/>
 {kind==='post'&&<path d="M15 19v17" stroke="white" strokeWidth="3" opacity=".38"/>}
 {kind==='goal'&&<><path d="M23 30V4" stroke="#17374b" strokeWidth="2.6"/><path d="M24 4l17 6-17 6z"/></>}
 {kind==='cp'&&<text x="26" y="33" textAnchor="middle" fontWeight="800" fill="#553504">1</text>}
 </g>:<g fill={color} transform={'translate(0 '+(y-8)+')'}>
 <path d={'M6 8L26 0 46 8v'+h+'l-20 9-20-9z'}/>
 <path d={'M6 8l20 9v'+h+'l-20-9z'} fill="#10243e" opacity=".16"/>
 <path d={'M46 8l-20 9v'+h+'l20-9z'} fill="#10243e" opacity=".38"/>
 <path d="M6 8l20 9 20-9" stroke="white" strokeOpacity=".48" fill="none"/>
 {kind==='crate'&&<path d="M9 13l14 19M23 19L9 26M29 19l14 7M43 13L29 32M16 4l20 9M36 4l-20 9" fill="none" stroke="#bcf8db" strokeWidth="2"/>}
 {kind==='erase'&&<path d="M6 8l10-4 20 9-10 4v9L6 17z" fill="#98b4d4"/>}
 </g>}
 </svg>
}