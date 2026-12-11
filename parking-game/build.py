import pathlib
r=pathlib.Path(__file__).parent
css=(r/'src/style.css').read_text();body=(r/'src/body.html').read_text();js=(r/'src/game.js').read_text().replace('//@@R3',(r/'src/phys.js').read_text()+(r/'src/r3.js').read_text()+(r/'src/world.js').read_text()).replace('//@@FREE',(r/'src/free.js').read_text()+(r/'src/chal.js').read_text()+(r/'src/ui.js').read_text())
fonts='<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&family=Russo+One&display=swap">'
EX='https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/'
POST=['shaders/CopyShader.js','shaders/LuminosityHighPassShader.js','shaders/FXAAShader.js','postprocessing/EffectComposer.js','postprocessing/RenderPass.js','postprocessing/ShaderPass.js','postprocessing/UnrealBloomPass.js']
TH='<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>'+''.join('<script src="'+EX+f+'"></script>' for f in POST)
head='<title>Мастер парковки</title>\n'+fonts+'\n'+TH+'\n<style>\n'+css+'\n</style>\n'
art=head+body+'\n<script>\n'+js+'\n</script>\n'
(r/'artifact.html').write_text(art)
full='<!doctype html>\n<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">\n'+head+'</head><body>\n'+body+'\n<script>\n'+js+'\n</script>\n</body></html>\n'
(r/'index.html').write_text(full)
print(len(art))
import os
loc=os.environ.get('THREE_LOCAL')
if loc: (r/'test.html').write_text(full.replace('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',loc).replace(EX,os.path.dirname(os.path.dirname(loc))+'/examples/js/'))
