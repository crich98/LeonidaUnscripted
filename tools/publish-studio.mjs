import {readFile,writeFile} from 'node:fs/promises';
import {mapIndex,studioRoadCatalog} from '../src/map-view.js';
import {prepareStudioEdits} from '../src/studio-edits.js';
if(!process.argv[2])throw Error('Usage: npm run studio:publish -- path/to/edits.json');
const geometry=JSON.parse(await readFile(new URL('../data-cache.json',import.meta.url),'utf8')).geometry;
const raw=JSON.parse(await readFile(process.argv[2],'utf8'));
const draft=prepareStudioEdits(geometry,raw,studioRoadCatalog(mapIndex(geometry)));
await writeFile(new URL('../src/studio-published.js',import.meta.url),'// Reviewed display-only Map Studio edits.\nexport default '+JSON.stringify(draft.raw,null,2)+';\n');
console.log('Prepared '+draft.raw.edits.length+' display-only edits. Test, review and commit separately to publish.');
