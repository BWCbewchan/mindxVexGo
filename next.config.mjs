import {existsSync,readFileSync} from 'node:fs';
const runtime=new URL('./public/editor/runtime.html',import.meta.url);
const editorBundle=existsSync(runtime)&&readFileSync(runtime,'utf8').match(/dist\/(main\.[a-f0-9]+\.bundle\.js)/)?.[1];
/** @type {import('next').NextConfig} */
const config={
 allowedDevOrigins: process.env.SLIDE_DEV_LAN_HOST ? [process.env.SLIDE_DEV_LAN_HOST] : [],
 async rewrites(){return {beforeFiles:existsSync(new URL('./public/editor/runtime.html',import.meta.url))?[{source:'/editor/index.html',destination:'/editor/runtime.html'}]:[]};},
 async headers(){return [
  // Start fetching the same version as the iframe while parsing the classroom shell.
  ...(editorBundle?['index','student'].map(page=>({source:'/brain-hub/'+page+'.html',headers:[
   {key:'Link',value:'</editor/dist/'+editorBundle+'>; rel=preload; as=script; fetchpriority=high'}
  ]})):[]),
  // Only content-addressed & vendored immutable editor files can safely survive subsequent deployments.
  {source:'/editor/dist/:file*.bundle.js',headers:[{key:'Cache-Control',value:'public, max-age=31536000, immutable'}]},
  {source:'/editor/dist/static/:path*',headers:[{key:'Cache-Control',value:'public, max-age=31536000, immutable'}]},
  {source:'/editor/lib/:path*',headers:[{key:'Cache-Control',value:'public, max-age=31536000, immutable'}]},
  {source:'/editor/fonts/:path*',headers:[{key:'Cache-Control',value:'public, max-age=31536000, immutable'}]},
  {source:'/editor/static/:path*',headers:[{key:'Cache-Control',value:'public, max-age=31536000, immutable'}]},
  // CAD and vendor URLs are stable names; revalidate after a short freshness
  // window instead of leaving an obsolete kit model cached indefinitely.
  {source:'/assembly/:path*/:file(model.glb|preview.png)',headers:[{key:'Cache-Control',value:'public, max-age=3600, must-revalidate'}]},
  {source:'/assembly/:path*/:file(parts.json|connectors.json)',headers:[{key:'Cache-Control',value:'public, max-age=300, must-revalidate'}]},
  {source:'/slides/cad/:file*.cadp',headers:[{key:'Cache-Control',value:'public, max-age=3600, must-revalidate'},{key:'Content-Type',value:'application/octet-stream'}]},
  {source:'/assembly/vendor/:path*',headers:[{key:'Cache-Control',value:'public, max-age=3600, must-revalidate'}]},
 ];},
};
export default config;
