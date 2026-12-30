"""Offline, approximate land-coverage review; requires Python and Pillow.
Run from the repository root. Rasterizes existing community vectors solely to
test coverage, not to create map assets. Street/ground POI evidence only;
bridges, shifted markers and real waterways can yield false positives.
"""
import json, math, collections, subprocess
from PIL import Image,ImageDraw
d=json.load(open('data-cache.json'));g=d['geometry']
S=4
vertices=[p for poly in g['land'] for r in poly['rings'] for p in r]
X=math.floor(min(p[0] for p in vertices))-10; Y=math.floor(min(p[1] for p in vertices))-10
W=(math.ceil(max(p[0] for p in vertices))-X+10)*S; H=(math.ceil(max(p[1] for p in vertices))-Y+10)*S
def px(p):return (round((p[0]-X)*S),round((p[1]-Y)*S))
def mask(polys):
 m=Image.new('1',(W,H));
 for poly in polys:
  rings=poly['rings'];pts=[px(p) for p in rings[0]]
  a,b,c,e= min(p[0] for p in pts),min(p[1] for p in pts),max(p[0] for p in pts),max(p[1] for p in pts)
  if c<a or e<b:continue
  tile=Image.new('1',(c-a+1,e-b+1));dr=ImageDraw.Draw(tile)
  for i,r in enumerate(rings):dr.polygon([(x-a,y-b) for x,y in map(px,r)],fill=i==0)
  m.paste(1,(a,b,c+1,e+1),tile)
 return m
land=mask(g['land']);surface=mask([p for p in g['surface'] if p['layer']!='shallow']);patches=mask(json.loads(subprocess.check_output(['node','--input-type=module','-e',"""
import {readFileSync} from 'node:fs';
import {reviewedMapRepairs} from './src/map-repairs.js';
console.log(JSON.stringify(reviewedMapRepairs(JSON.parse(readFileSync('data-cache.json')).geometry).patches));
"""],text=True)))
from PIL import ImageChops,ImageFilter
dry=ImageChops.logical_or(ImageChops.logical_or(land,surface),patches)
# require at least one half unit away from any dry surface
dry=dry.convert('L').filter(ImageFilter.MaxFilter(7))
def wet(p):
 x,y=px(p)
 return 0<=x<W and 0<=y<H and not dry.getpixel((x,y))
roads=collections.defaultdict(set);pts=collections.defaultdict(list)
for i,r in enumerate(g['roads']):
 if r['kind'] not in ('street','minor'):continue
 for p in r['coords']:
  if wet(p):roads[(math.floor(p[0]/4),math.floor(p[1]/4))].add(i)
for p in d['points']:
 if p['type'] not in ('shopping','food','robbery','service','hideout'):continue
 if p['source']!='gg' or p.get('coordinateSpace')!='native':continue
 q=((p['x']+16384)/32,(16384-p['y'])/32)
 if wet(q):pts[(math.floor(q[0]/4),math.floor(q[1]/4))].append(p)
candidates=[]
for cell,ids in roads.items():
 x,y=cell
 near=[(x+dx,y+dy) for dx in (-1,0,1) for dy in (-1,0,1)]
 rset=set().union(*(roads.get(n,set()) for n in near));p=[q for n in near for q in pts.get(n,[])]
 if len(rset)>=3 and len(p)>=2:candidates.append((len(rset),len(p),cell,collections.Counter(q.get('district') or q.get('region') for q in p).most_common(1),[q['name'] for q in p][:6]))
candidates.sort(reverse=True)
print('water-road cells',sum(bool(x) for x in roads.values()),'wet-ground poi cells',sum(bool(x) for x in pts.values()),'candidate cells',len(candidates))
for row in candidates[:40]:print(row)
