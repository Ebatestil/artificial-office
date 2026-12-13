# Character asset generation

`build_character.py` creates the original, procedural office developer GLB. It uses Python 3 and these packages:

- `numpy`
- `scipy`
- `trimesh`

From the repository root, install the requirements and build the asset:

```bash
python -m pip install numpy scipy trimesh
python scripts/assets/build_character.py
```

The script writes `public/models/characters/office-developer.glb`, creating the output directory if needed. It uses paths relative to its own location, so it does not depend on a particular machine or checkout directory. The character is Y-up, faces +Z, has its origin at the feet, and includes `Idle` and `Walk` clips.
