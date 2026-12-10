import {readFileSync, writeFileSync} from 'node:fs';
const local=name=>new URL(name,import.meta.url);
const images=Object.fromEntries(['paper','tags','studio'].map(key=>[
  key,'data:image/webp;base64,'+readFileSync(local('素材/'+key+'.webp')).toString('base64')
]));
let screen=readFileSync(local('screen.html'),'utf8');
const iconFile='素材/icon-48.png';
const iconBase64=readFileSync(local(iconFile)).toString('base64');
screen=screen.replace(iconFile,'data:image/png;base64,'+iconBase64);
screen=screen.replace('/*__SOURCES__*/',()=> 'const artSources='+JSON.stringify(images)+';');
for(const key of ['art','scene','app'])screen=screen.replace('/*__'+key.toUpperCase()+'__*/',()=>readFileSync(local(key+'.js'),'utf8'));
writeFileSync(local('../身份码-动效预览.html'),screen);
