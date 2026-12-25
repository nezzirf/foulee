# Vignettes 2400x1400 -> 1200x700 en JPEG. args : dossier_source prefixe dossier_sortie qualite
import sys, glob, os, OpenImageIO as o
src, pre, dst, q = sys.argv[1:5]
for f in sorted(glob.glob(f'{src}/{pre}*.png')):
    a = o.ImageBuf(f); r = o.ImageBufAlgo.resize(o.ImageBufAlgo.channels(a, (0, 1, 2)), filtername='lanczos3', roi=o.ROI(0, 1200, 0, 700, 0, 1, 0, 3)); r.specmod().attribute('compression', f'jpeg:{q}'); r.set_write_format(o.UINT8); out = f'{dst}/{os.path.basename(f)[len(pre):-4]}.jpg'; r.write(out); print(os.path.basename(out), os.path.getsize(out) // 1024, 'Ko', r.geterror())
