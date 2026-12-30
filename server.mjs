import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { networkInterfaces } from 'node:os';
import { spawn } from 'node:child_process';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 4173);
const lan=process.argv.includes('--lan');
const mime = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.ttf':'font/ttf', '.webmanifest':'application/manifest+json', '.txt':'text/plain; charset=utf-8' };
createServer(async (req, res) => {
  try {
    const relative = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/^\/+/, '') || 'index.html';
    const target = path.resolve(root, relative);
    if (!target.startsWith(root + path.sep) || !Object.hasOwn(mime,path.extname(target)) || !(/^(index\.html|studio\.html|studio\.css|styles\.css|data-cache\.json|manifest\.webmanifest|service-worker\.js)$/.test(relative)||/^(src|assets)\//.test(relative)) || !(/^(index\.html|studio\.html|studio\.css|styles\.css|data-cache\.json|manifest\.webmanifest|service-worker\.js)$/.test(path.relative(root,target))||/^(src|assets)[\\/]/.test(path.relative(root,target)))) {
      res.writeHead(403); res.end('Forbidden'); return;
    }
    const info = await stat(target);
    if (!info.isFile()) throw Error('Not found');
    res.writeHead(200, { 'Content-Type': mime[path.extname(target)], 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    res.end(await readFile(target));
  } catch { res.writeHead(404); res.end('Not found'); }
}).listen(port, lan?'0.0.0.0':'127.0.0.1', () => {
  const url=`http://localhost:${port}`;
  console.log(`Leonida Unscripted: ${url}`);
  if(lan){
    console.log('Phone/tablet: connect to the same trusted Wi-Fi and open one of these addresses:');
    let shown=0;
    try{for(const list of Object.values(networkInterfaces()))for(const n of list||[])if((n.family==='IPv4'||n.family===4)&&!n.internal){console.log('  http://'+n.address+':'+port);shown++;}}catch{}
    if(!shown)console.log('  Find this computer’s private IPv4 address (Windows: ipconfig) and open http://<IPv4-address>:'+port+' on your phone.');
    console.log('LAN only. Do not forward this port to the public internet.');
  }
  if(process.argv.includes('--open') && process.platform==='win32') {
    const child=spawn('explorer.exe',[url],{detached:true,stdio:'ignore'});child.on('error',()=>{});child.unref();
  }
});
