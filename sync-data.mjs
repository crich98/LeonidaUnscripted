import { writeFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { connectFullDataset } from './src/core.js';

const source=process.argv[2]||'gg';
if(!['open','gg'].includes(source)){console.error('Usage: npm run sync -- open|gg');process.exitCode=1;}
else {
  try {
    console.log(`Downloading and normalizing ${source} community data…`);
    const data=await connectFullDataset(source);
    const target=fileURLToPath(new URL('data-cache.json',import.meta.url));
    await writeFile(target+'.tmp',JSON.stringify(data));
    await rename(target+'.tmp',target);
    console.log(`Saved ${data.points.length} location records to data-cache.json. Start the app to open the native dataset.`);
  }catch(error){console.error('Import failed:',error.message);console.error('The existing dataset was not modified. Try again when internet access is available, or use the offline JSON importer.');process.exitCode=1;}
}
