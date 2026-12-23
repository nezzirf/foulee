import fs from 'node:fs';import {l93} from './geo.mjs';
export const B=JSON.parse(fs.readFileSync('box.json'));const rd=(f,n)=>{const b=fs.readFileSync(f);return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+n*4))};
export const mnh=rd('mnh.bil',B.W*B.H),mnt=rd('mnt.bil',B.W*B.H/4);
export const px=(p)=>{const [x,y]=l93(p.lat,p.lon);return [x-B.x0,B.y1-y]};// 1 px = 1 m, y vers le bas
export const inside=JSON.parse(fs.readFileSync('inside.json')),all=JSON.parse(fs.readFileSync('osm.json')).elements;
export const park=all.find(e=>e.id===4077207).geometry.map(px);
export const ins=(R,x,y)=>{let c=false;for(let i=0,j=R.length-1;i<R.length;j=i++){const a=R[i],b=R[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c}return c};
