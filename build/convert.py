"""Generate browser geometry from IFC using IfcOpenShell, not Web-IFC.
Preserve IFC identity and per-face material. Require every represented reinforcing
object to produce triangles; a conversion failure is never replaced with a sketch.
"""
import json, struct, sys, math
from pathlib import Path
from collections import defaultdict
import numpy as np
import ifcopenshell
import ifcopenshell.geom
import ifcopenshell.util.element

src, out, meta, report = map(Path, sys.argv[1:5])
f = ifcopenshell.open(str(src))
def mesh_settings(linear, angular):
    settings = ifcopenshell.geom.settings()
    settings.set('use-world-coords', True)
    settings.set('apply-default-materials', True)
    settings.set('mesher-linear-deflection', linear)
    settings.set('mesher-angular-deflection', angular)
    settings.set('weld-vertices', True)
    return settings
# Solids and surfaces only: drawing annotations, openings and spaces aren't solids to display.
products = [p for p in f.by_type('IfcElement') if getattr(p, 'Representation', None) and not p.is_a('IfcOpeningElement') and not p.is_a('IfcVirtualElement')]
rebar_types = ('IfcReinforcingBar','IfcReinforcingMesh','IfcTendon','IfcTendonAnchor')
def is_rebar(p): return p.is_a() in rebar_types
required = {p.id() for p in products if is_rebar(p)}
by_id = {p.id(): p for p in products}
if not products: raise RuntimeError('No represented IFC elements: '+str(src))

def material_color(m, p):
    default = (.42,.48,.54,1.) if is_rebar(p) else (.72,.73,.72,1.)
    if m is None: return default
    try:
        c=m.diffuse
        try: rgb=(float(c.r()),float(c.g()),float(c.b()))
        except (AttributeError, TypeError): rgb=tuple(float(c[i]) for i in range(3))
        tr=float(m.transparency)
        if not math.isfinite(tr): tr=0.
        if not all(math.isfinite(x) for x in rgb): return default
        return tuple(round(max(0.,min(1.,v)),5) for v in (*rgb,1.-tr))
    except Exception: return default

def extract(shape,p):
    g=shape.geometry
    verts=np.asarray(g.verts,dtype=np.float64).reshape((-1,3))
    faces=np.asarray(g.faces,dtype=np.uint32).reshape((-1,3))
    if not len(verts) or not len(faces): return None
    if not np.isfinite(verts).all() or int(faces.max())>=len(verts): raise ValueError('Invalid mesh')
    ids=np.asarray(g.material_ids,dtype=int)
    if len(ids)!=len(faces): ids=np.full(len(faces),-1,dtype=int)
    colors=[]
    for i in np.unique(ids):
        m=g.materials[int(i)] if 0<=i<len(g.materials) else None
        colors.append((material_color(m,p),faces[ids==i].copy()))
    return (p,verts,colors)

def tessellate(linear, angular):
    settings=mesh_settings(linear,angular)
    shapes={}
    it=ifcopenshell.geom.iterator(settings,f,min(4,max(1,__import__('os').cpu_count() or 1)),include=products,geometry_library='opencascade')
    if it.initialize():
        while True:
            shape=it.get()
            if shape.id in by_id:
                r=extract(shape,by_id[shape.id])
                if r is not None: shapes[shape.id]=r
            if not it.next(): break
    for i in sorted(required-shapes.keys()):
        try:
            shape=ifcopenshell.geom.create_shape(settings,by_id[i],geometry_library='opencascade')
            r=extract(shape,by_id[i])
            if r is not None: shapes[i]=r
        except Exception as e: print(f'Reinforcement #{i}: {e}',file=sys.stderr)
    return shapes

def tri_count(rec): return sum(len(faces) for _,faces in rec[2])
# Use OCC's documented default tolerances first; remesh only when necessary.
# Never discard objects to meet a triangle budget. All parts share the same origin.
profiles=[(0.001,0.5),(0.001,0.65),(0.0015,0.75)]
shapes=None; selected_profile=None; baseline_ids=None
for linear,angular in profiles:
    candidate=tessellate(linear,angular)
    missing=sorted(required-candidate.keys())
    if missing or not candidate:
        if shapes is None: raise RuntimeError(f'{src.name}: missing reinforcement geometry: {missing}')
        print(f'{src.stem}: rejected coarser mesh (missing objects)',flush=True)
        continue
    if baseline_ids is None: baseline_ids=set(candidate)
    if not baseline_ids.issubset(candidate):
        print(f'{src.stem}: rejected coarser mesh (lost elements)',flush=True)
        continue
    nt=sum(tri_count(rec) for rec in candidate.values()); biggest=max(map(tri_count,candidate.values()))
    print(f'{src.stem}: mesh tolerance {linear} m / {angular} rad -> {nt} triangles, largest object {biggest}',flush=True)
    shapes=candidate; selected_profile=(linear,angular)
    if nt<=1200000 and biggest<=250000: break
if not shapes: raise RuntimeError(f'{src.name}: no geometry produced')
# Keep whole IFC objects together for selection, identity and isolation. Use an
# estimated byte budget as well as a triangle budget; XKT size is checked after conversion.
chunks=[]; batch=[]; ntri=0; nbytes=0
for i,rec in sorted(shapes.items()):
    tr=tri_count(rec); estimate=12*len(rec[1])+12*tr
    if batch and (ntri+tr>250000 or nbytes+estimate>10*1024*1024):
        chunks.append(batch); batch=[]; ntri=0; nbytes=0
    batch.append(i); ntri+=tr; nbytes+=estimate
if batch: chunks.append(batch)
# Move models near the origin for browser precision without changing dimensions.
lo=np.min([v.min(axis=0) for _,v,_ in shapes.values()],axis=0)
hi=np.max([v.max(axis=0) for _,v,_ in shapes.values()],axis=0)
center=(lo+hi)/2
# Z-up IFC to Y-up glTF, right-handed rotation.
blob=bytearray(); views=[]; accessors=[]; nodes=[]; meshes=[]; mats=[]; mat_index={}
def accessor(a,kind,target,component):
    a=np.ascontiguousarray(a)
    while len(blob)%4: blob.append(0)
    off=len(blob); raw=a.tobytes(); blob.extend(raw)
    view=len(views); views.append(dict(buffer=0,byteOffset=off,byteLength=len(raw),target=target))
    item=dict(bufferView=view,componentType=component,count=len(a),type=kind)
    if kind=='VEC3': item.update(min=a.min(axis=0).astype(float).tolist(),max=a.max(axis=0).astype(float).tolist())
    idx=len(accessors); accessors.append(item); return idx

def matid(c):
    if c not in mat_index:
        mat_index[c]=len(mats)
        m=dict(pbrMetallicRoughness=dict(baseColorFactor=list(c),metallicFactor=0,roughnessFactor=.85),doubleSided=True)
        if c[3]<.999: m['alphaMode']='BLEND'
        mats.append(m)
    return mat_index[c]

root='project-'+src.stem; objects={root:dict(id=root,type='IfcProject',name=src.stem)}; prop_sets=[]
def guid(p): return str(p.GlobalId)
def register(p, trail=()):
    g=guid(p)
    if g in objects: return g
    if g in trail: return root
    try: parent=ifcopenshell.util.element.get_parent(p)
    except Exception: parent=None
    # Metadata is intentionally limited to engineering identity and numeric attributes.
    pid=register(parent,trail+(g,)) if parent is not None and getattr(parent,'GlobalId',None) and not parent.is_a('IfcProject') else root
    name=p.is_a()+' #'+str(p.id())
    rec=dict(id=g,type=p.is_a(),name=name,parent=pid)
    props=[dict(name='IFC type',type='IfcLabel',value=p.is_a()),dict(name='GlobalId',type='IfcIdentifier',value=g),dict(name='STEP ID',type='IfcInteger',value=p.id())]
    for key in ('NominalDiameter','CrossSectionArea','BarLength','PredefinedType','BarSurface'):
        val=getattr(p,key,None)
        if isinstance(val,(str,int,float)) and (not isinstance(val,float) or math.isfinite(val)):
            props.append(dict(name=key,type='IFC source attribute',value=val))
    prop_id='props-'+g; rec['propertySetIds']=[prop_id]
    prop_sets.append(dict(id=prop_id,type='IfcPropertySet',name='IFC identity / source attributes',properties=props))
    objects[g]=rec; return g
triangles=0; bars=[]; geometry_guids=[]; parts=[]
for i,(p,v,groups) in sorted(shapes.items()):
    g=register(p); geometry_guids.append(g)
    if is_rebar(p): bars.append(g)
    if not g or len(g)!=22: raise RuntimeError(f'Invalid GlobalId on #{i}')
if len(set(geometry_guids))!=len(geometry_guids): raise RuntimeError('Duplicate IFC GlobalIds in model')
for part_no,chunk in enumerate(chunks,1):
    blob=bytearray(); views=[]; accessors=[]; nodes=[]; meshes=[]; mats=[]; mat_index={}
    chunk_guids=set(); part_triangles=0
    for i in chunk:
        p,v,groups=shapes[i]; g=guid(p); chunk_guids.add(g)
        v=v-center; v=v[:,[0,2,1]]; v[:,2]*=-1
        pos=accessor(v.astype('<f4'),'VEC3',34962,5126)
        primitives=[]
        for c,faces in groups:
            idx=accessor(faces.astype('<u4').reshape(-1),'SCALAR',34963,5125)
            primitives.append(dict(attributes=dict(POSITION=pos),indices=idx,material=matid(c),mode=4)); part_triangles+=len(faces)
        meshes.append(dict(name=g,primitives=primitives));nodes.append(dict(name=g,mesh=len(meshes)-1))
    triangles+=part_triangles
    while len(blob)%4: blob.append(0)
    gltf=dict(asset=dict(version='2.0',generator='AniBIM / IfcOpenShell geometry export'),scene=0,scenes=[dict(nodes=list(range(len(nodes))))],nodes=nodes,meshes=meshes,materials=mats,buffers=[dict(byteLength=len(blob))],bufferViews=views,accessors=accessors)
    j=json.dumps(gltf,separators=(',',':')).encode();j+=b' '*((-len(j))%4)
    # Names are derived from the fixed model ID and part number, not IFC content.
    name=src.stem if len(chunks)==1 else f'{src.stem}-part-{part_no:03d}'
    glb_path=out.with_name(name+'.glb'); meta_path=meta.with_name(name+'.json')
    with glb_path.open('wb') as fp:
        fp.write(struct.pack('<4sII',b'glTF',2,12+8+len(j)+8+len(blob)));fp.write(struct.pack('<I4s',len(j),b'JSON'));fp.write(j);fp.write(struct.pack('<I4s',len(blob),b'BIN\x00'));fp.write(blob)
    # Include only the objects in this part and their ancestor hierarchy.
    keep=set(chunk_guids)
    for g in list(chunk_guids):
        while g in objects and objects[g].get('parent') and objects[g]['parent'] not in keep:
            g=objects[g]['parent']; keep.add(g)
    keep.add(root)
    part_objects=[o for g,o in objects.items() if g in keep]
    prop_ids={pid for o in part_objects for pid in o.get('propertySetIds',[])}
    meta_path.write_text(json.dumps(dict(projectId=root,modelId=src.stem,schema=f.schema,metaObjects=part_objects,propertySets=[ps for ps in prop_sets if ps['id'] in prop_ids]),separators=(',',':')),encoding='utf-8')
    parts.append(dict(name=name,triangles=part_triangles,objects=len(chunk),glbBytes=glb_path.stat().st_size))
    print(f'{name}: {len(chunk)} objects / {part_triangles} triangles / {glb_path.stat().st_size} GLB bytes',flush=True)
skipped=sorted(set(by_id)-shapes.keys())
summary=dict(model=src.stem,ifcSchema=f.schema,objectCount=len(shapes),triangles=triangles,reinforcementCount=len(bars),reinforcementGuids=bars,geometryGuids=geometry_guids,unrenderedStepIds=skipped,sourceOriginMeters=center.tolist(),mesherLinearDeflection=selected_profile[0],mesherAngularDeflection=selected_profile[1],parts=parts)
report.write_text(json.dumps(summary,indent=2),encoding='utf-8');print(f'{src.stem}: {len(shapes)} objects, {len(bars)} reinforcing objects, {triangles} triangles, {len(parts)} part(s), {len(skipped)} other elements without triangles',flush=True)
