set -e
mkdir -p ../3-best/fonts
"/c/Program Files/Blender Foundation/Blender 3.6/blender.exe" --factory-startup -b -P blender/build.py -- build > build.log 2>&1
grep -E "ok$|ok [0-9]|baked|exported|Error: P|line " build.log | tail -6
node assets.mjs
python -c "
from PIL import Image
im=Image.open('build/planet.png').convert('RGB')
im.save('../3-best/planet.webp',quality=82,method=6); im.resize((4096,1024),Image.LANCZOS).save('../3-best/planet-small.webp',quality=82,method=6)"
ls -la ../3-best
