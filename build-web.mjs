// Buildless static website output; keep server/test/source files out of hosting.
import {cp,mkdir,rm,readFile,access} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.dirname(fileURLToPath(import.meta.url)),out=path.join(root,'dist');
await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
for(const item of ['index.html','studio.html','studio.css','styles.css','manifest.webmanifest','service-worker.js','src','assets','data-cache.json'])await cp(path.join(root,item),path.join(out,item),{recursive:true});
const sw=await readFile(path.join(out,'service-worker.js'),'utf8');
const cacheAssets=sw.match(/const ASSETS=\[(.*?)\];/s)?.[1].match(/'[^']+'/g)?.map(x=>x.slice(1,-1))||[];
if(!cacheAssets.length)throw new Error('Offline manifest is missing cached assets');
for(const file of cacheAssets)await access(path.join(out,file));
console.log('Static web app ready: dist/; validated '+cacheAssets.length+' cached assets.');
