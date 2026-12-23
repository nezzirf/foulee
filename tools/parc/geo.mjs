// WGS84 -> Lambert-93 (EPSG:2154), formules IGN
const e=0.0818191910428158,n=0.7256077650532670,C=11754255.4261,Xs=700000,Ys=12655612.0499,l0=3*Math.PI/180;
export function l93(lat,lon){const p=lat*Math.PI/180,l=lon*Math.PI/180,L=Math.log(Math.tan(Math.PI/4+p/2)*((1-e*Math.sin(p))/(1+e*Math.sin(p)))**(e/2));const r=C*Math.exp(-n*L),t=n*(l-l0);return [Xs+r*Math.sin(t),Ys-r*Math.cos(t)]}
