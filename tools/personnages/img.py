"""Images avec OpenImageIO : lecture, écriture WebP, redimensionnement. Tableaux (h,l,c) en 0..1, ligne 0 en haut."""
import OpenImageIO as o, numpy as np
def read(p):
    b = o.ImageBuf(p); a = b.get_pixels(o.FLOAT); return np.asarray(a).reshape(b.spec().height,b.spec().width,-1)
def write(p, a, q=82):
    a = np.clip(a,0,1).astype('f4'); h,w,c = a.shape; b = o.ImageBuf(o.ImageSpec(w,h,c,'uint8')); a = np.ascontiguousarray(a); b.set_pixels(o.ROI(0,w,0,h,0,1,0,c),a); s = b.specmod()
    if p.endswith('.webp'): s.attribute('Compression',f'webp:{q}')
    if p.endswith('.jpg'): s.attribute('Compression',f'jpeg:{q}')
    s.attribute('oiio:UnassociatedAlpha',1)
    if not b.write(p): raise RuntimeError(b.geterror())
def resize(a, w, h=None):
    h = h or w; b = o.ImageBuf(np.ascontiguousarray(a.astype('f4'))); r = o.ImageBufAlgo.resize(b, filtername='lanczos3', roi=o.ROI(0,w,0,h,0,1,0,a.shape[2])); return np.asarray(r.get_pixels(o.FLOAT)).reshape(h,w,-1)
def blur(a, r):
    if r >= 15:  # grand flou : calculé sur une image réduite, bien plus vite
        k = int(r//6); h,w = a.shape[:2]; return resize(blur(resize(a,max(8,w//k),max(8,h//k)),r/k),w,h)
    b = o.ImageBuf(np.ascontiguousarray(a.astype('f4'))); k = o.ImageBufAlgo.make_kernel('gaussian',r,r); return np.asarray(o.ImageBufAlgo.convolve(b,k).get_pixels(o.FLOAT)).reshape(a.shape)
lin = lambda c: np.where(c<=.04045,c/12.92,((np.clip(c,0,None)+.055)/1.055)**2.4); srgb = lambda c: np.where(c<=.0031308,c*12.92,1.055*np.clip(c,1e-9,None)**(1/2.4)-.055)
def raster(tris, n):
    """masque des triangles uv (k,3,2) dans une image n×n, v vers le haut"""
    m = np.zeros((n,n),bool); T = np.asarray(tris)*n; T[...,1] = n-T[...,1]
    for t in T:
        x0,y0 = np.floor(t.min(0)).astype(int)-1; x1,y1 = np.ceil(t.max(0)).astype(int)+1; x0,y0 = max(x0,0),max(y0,0); x1,y1 = min(x1,n),min(y1,n)
        if x1<=x0 or y1<=y0: continue
        X,Y = np.meshgrid(np.arange(x0,x1)+.5,np.arange(y0,y1)+.5); e = lambda a,b: (b[0]-a[0])*(Y-a[1])-(b[1]-a[1])*(X-a[0]); a,b,c = e(t[0],t[1]),e(t[1],t[2]),e(t[2],t[0]); m[y0:y1,x0:x1] |= ((a>=-1)&(b>=-1)&(c>=-1))|((a<=1)&(b<=1)&(c<=1))
    return m
