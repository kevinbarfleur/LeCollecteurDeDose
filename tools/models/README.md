# Modèles 3D

## `public/models/vaal-orb.glb` · la Vaal Orb du site en volume

1. **La forme.** Elle a été générée gratuitement à partir de `public/images/vaal-risitas.png` par le modèle open source Hunyuan3D-2, sur son espace Hugging Face (`tencent/Hunyuan3D-2`, point d'entrée `/shape_generation`, via `gradio_client`). L'IA rend un bas-relief des trois visages, au dos plat.
2. **La mise en forme dans Blender.** Le script `vaal-orb-make.py`, lancé en ligne de commande, fait le reste :
   - il approfondit le relief, l'accole à son reflet dos à dos autour d'un noyau arrondi, et remaille le tout en un volume étanche, avec les visages des deux côtés ;
   - il allège le modèle à environ 5 000 triangles, puisqu'il est affiché des centaines de fois ;
   - il projette l'image comme couleur, transfère le relief fin dans une carte de normales, puis exporte en GLB.

   ```
   blender -b --factory-startup -P tools/models/vaal-orb-make.py -- <forme.glb> public/images/vaal-risitas.png <dossier de sortie> 2600
   ```

3. **Le contrôle.** `look.py` rend un modèle de face, de trois quarts, de profil et de dos pour vérifier le résultat :

   ```
   blender -b --factory-startup -P tools/models/look.py -- <modèle.glb> <dossier>
   ```
