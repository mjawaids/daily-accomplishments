"""Draws every tile and icon size a Windows package needs from the app's SVG icon."""
import sys, io, pathlib
from PIL import Image
import subprocess
master, out = Image.open(sys.argv[1]).convert('RGBA'), pathlib.Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
def save(name, w, h, frac):
    s = max(1, round(min(w, h) * frac)); c = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    c.paste(master.resize((s, s), Image.LANCZOS), ((w - s)//2, (h - s)//2)); c.save(out / f'{name}.png')
for sc in (100, 125, 150, 200, 400):
    f = lambda v: int(v * sc / 100 + 0.5)
    for n, w, h, fr in (('LargeTile',310,310,.5),('SmallTile',71,71,.75),('SplashScreen',620,300,.5),
                        ('Square150x150Logo',150,150,.6),('Wide310x150Logo',310,150,.6),
                        ('Square44x44Logo',44,44,1),('StoreLogo',50,50,1)):
        save(f'{n}.scale-{sc}', f(w), f(h), fr)
for t in (16,20,24,30,32,36,40,44,48,60,64,72,80,96,256):
    for p in ('targetsize', 'altform-unplated_targetsize', 'altform-lightunplated_targetsize'):
        save(f'Square44x44Logo.{p}-{t}', t, t, 1)
