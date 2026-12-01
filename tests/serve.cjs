const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..');
const T={'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'};
http.createServer((q,r)=>{
  let p=path.join(root,decodeURIComponent(q.url.split('?')[0]));
  if(p!==root&&!p.startsWith(root+path.sep)){r.writeHead(403);return r.end();}
  if(fs.existsSync(p)&&fs.statSync(p).isDirectory())p=path.join(p,'index.html');
  fs.readFile(p,(e,d)=>{if(e){r.writeHead(404);return r.end();}
    r.writeHead(200,{'Content-Type':(T[path.extname(p)]||'application/octet-stream')+'; charset=utf-8','Cache-Control':'no-store'});r.end(d);});
}).listen(process.env.PORT||5520,'127.0.0.1');
