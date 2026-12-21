"""Optional asset preparation. Run with the extracted BodyParts3D directory as argv[1].
Requires numpy, scipy, trimesh, fast-simplification. See HANDOFF.md for inputs.
"""
from collections import defaultdict
from pathlib import Path
import gzip, json, re, struct, sys
import numpy as np
import trimesh as tm
import scipy.sparse as sparse
import fast_simplification

base = Path(sys.argv[1])
folder = base / "isa_BP3D_4.0_obj_99"
parts = defaultdict(set)
for tree in ["isa", "partof"]:
    for line in (base / (tree + "_element_parts.txt")).read_text().splitlines()[1:]:
        _, name, key = line.split("\t")
        parts[name].add(key)

def ids(*names):
    return set().union(*(parts[n] for n in names))

def fj(*nums):
    return {"FJ" + str(n) for n in nums}

def load(key):
    if key.startswith("FMA"):
        return tm.load(base / (key + ".stl"))
    data = (folder / (key + ".obj")).read_bytes()
    points = np.fromstring(b" ".join(re.findall(rb"^v (.+)", data, re.M)), sep=" ").reshape(-1, 3)
    faces = np.fromstring(re.sub(rb"//\d+", b"", b" ".join(re.findall(rb"^f (.+)", data, re.M))), dtype=np.int32, sep=" ").reshape(-1, 3)
    return tm.Trimesh(points, faces - 1)

def adjacency(m):
    a,b = m.edges.T
    w = sparse.csr_matrix((np.ones(len(a)),(a,b)),shape=(len(m.vertices),)*2)
    w = w + w.T
    return sparse.diags(1/np.maximum(1,w.sum(1).A1)) @ w

def soften(m, cycles):
    w = adjacency(m)
    v = m.vertices.view(np.ndarray)
    for i in range(cycles):
        v = v + .46*(w@v - v)
        v = v - .475*(w@v - v)
    m.vertices = v

# Bake hemispherical visibility from 48 orthographic depth maps per organ.
def shade(m):
    v = np.asarray(m.vertices)
    n = np.asarray(m.vertex_normals)
    cloud = np.vstack((v, m.triangles_center))
    step = np.linalg.norm(np.ptp(v, axis=0))/180
    loss = np.zeros(len(v))
    for i,z in enumerate(np.linspace(-.98,.98,48)):
        t = i*2.39996323
        d = np.array([np.cos(t)*np.sqrt(1-z*z),np.sin(t)*np.sqrt(1-z*z),z])
        u = np.array([-np.sin(t),np.cos(t),0])
        uv = np.einsum("ij,kj->ik",cloud,np.array([u,np.cross(d,u)]))
        a,b = ((uv-uv.min(0))/step).astype(int).T
        k = a*192+b
        depth = np.einsum("ij,j->i",cloud,d)
        top = np.full(k.max()+1,-np.inf)
        np.maximum.at(top,k,depth)
        nd = (np.einsum("ij,j->i",n,d)).clip(0,1)
        gap = (top[k[:len(v)]]-depth[:len(v)])/step
        loss += nd * (gap*nd-0.7).clip(0,1)
    w = adjacency(m)
    for i in range(3):
        loss = .35*loss+.65*(w@loss)
    return np.rint(255*(1-loss/12).clip(.06,1)).astype("u1")

# Fuse the atlas cuts into one continuous aortic arch. Sample each solid
# separately to avoid filling empty space between touching branches.
def arch_surface(keys):
    from scipy.ndimage import gaussian_filter, binary_fill_holes
    pitch = .7
    origin = np.array([-36,-160,1218])
    filled = np.zeros((210,205,204),dtype=bool)
    for key in sorted(keys):
        part = load(key)
        soften(part, 2)
        pts = part.voxelized(pitch).points
        if key == "FJ1931":
            pts = pts[pts[:,2]>1258]
        elif key in ("FJ3479","FJ3483"):
            # The subclavian bends below the cut plane again near the arm.
            pts = pts[(pts[:,2]<1340) & (pts[:,0]<45)]
        voxels = np.rint((pts-origin)/pitch).astype(int)
        solid = np.zeros_like(filled)
        solid[tuple(voxels.T)] = True
        # Fill each cross section even where the specimen was clipped.
        for z in np.unique(voxels[:,2]):
            solid[:,:,z] = binary_fill_holes(solid[:,:,z])
        filled |= binary_fill_holes(solid)
    field = gaussian_filter(filled.astype('f'),1.36)
    # Surface nets. Each boundary voxel contributes a quad connecting the
    # four adjacent cubes. Smooth their centers before decimation.
    inside = field>.46
    faces = []
    unit = np.eye(3,dtype=int)
    for axis in range(3):
        u,v = unit[(axis+1)%3],unit[(axis+2)%3]
        a = np.argwhere(np.diff(inside,axis=axis))
        quad = np.stack([a,a-u,a-u-v,a-v],axis=1)
        reverse = ~inside[tuple(a.T)]
        quad[reverse] = quad[reverse,::-1]
        faces.extend([quad[:,[0,1,2]],quad[:,[0,2,3]]])
    points, index = np.unique(np.vstack(faces).reshape(-1,3),axis=0,return_inverse=True)
    mesh = tm.Trimesh(origin+(points+.5)*pitch,index.reshape(-1,3))
    smooth = adjacency(mesh)
    for _ in range(6):
        mesh.vertices = .35*mesh.vertices+.65*(smooth@mesh.vertices)
    assert len(mesh.split(only_watertight=False)) == 1
    return mesh

def context_surface(key,material):
    m=load(key)
    # The remaining lengths belong to the body context outside isolation.
    if material=="artery" and key in ("FJ3479","FJ3483","FJ1931"):
        z=m.triangles_center[:,2]
        m.update_faces(z<1259 if key=="FJ1931" else (z>1339)|(m.triangles_center[:,0]>45))
        m.remove_unreferenced_vertices()
    return m

chunks = []
meta = []
def pack(organ, material, keys, budget, subdiv=0, smooth=2):
    if not keys:
        raise ValueError(material)
    m = arch_surface(keys) if material=="aorta" else tm.util.concatenate([context_surface(k,material) for k in sorted(keys)])
    m.merge_vertices()
    m.remove_unreferenced_vertices()
    if len(m.faces) > budget:
        v,f = fast_simplification.simplify(np.array(m.vertices),np.array(m.faces,dtype=np.int32),target_count=budget)
        m = tm.Trimesh(v,f)
    if smooth:
        soften(m,smooth)
    for i in range(subdiv):
        m = m.subdivide()
        soften(m,3)
    n = len(m.vertices)
    print(organ, material, n, len(m.faces), flush=True)
    ao = shade(m) if organ != 'Shell' else np.full(n,255,'u1')
    # Re-index in face traversal order, delta encode and store by channel.
    faces = np.asarray(m.faces).ravel()
    order = np.argsort(np.unique(faces,return_index=True)[1])
    idx = np.argsort(order)[faces]
    pos = np.round((m.vertices[order]-[0,-100,800])*32)
    assert n < 65536 and abs(pos).max()<32768
    # Store a soft perivascular mask on myocardium for contact shadows
    # and the warmer connective tissue immediately around the coronaries.
    if material in ('muscle','atria'):
        from scipy.spatial import cKDTree
        surface = np.vstack([load(k).vertices for k in sorted(coronaries)])
        dist = cKDTree(surface).query(m.vertices)[0]
        chunks.append(np.rint(255*np.exp(-dist/4.6)).astype("u1")[order].tobytes()+bytes(n%2))
    chunks.extend([np.diff(pos,axis=0,prepend=0).T.astype('<i2').tobytes(),
                   np.diff(idx,prepend=0).astype('<u2').tobytes(),ao[order].tobytes(),bytes(n%2)])
    meta.append([organ,material,n,len(idx)])

# Supplemental structures use the same coordinate frame and codec as atlas.gz.
systems = "--systems" in sys.argv
if systems:
    skull = ids('skull')
    ribs = ids('rib cage') - skull
    spine = ids('vertebra') - ribs - skull
    femurs = ids('femur')
    other = ids('bone organ') - skull - ribs - spine - femurs
    for label, keys, budget in [
        ('Skull',skull,32000),('Rib cage',ribs,23000),('Spine',spine,25000),
        ('Femurs',femurs,8500),('Other bones',other,49000)]:
        pack(label,'osseous',keys,budget,0,1)
    chest = ids('left pectoralis major','right pectoralis major')
    arms = ids('long head of biceps brachii','short head of biceps brachii')
    legs = ids('zone of quadriceps femoris')
    remaining = ids('muscle organ') - chest - arms - legs
    pack('Biceps','skeletal',arms,8000)
    pack('Pectorals','skeletal',chest,9000)
    pack('Quadriceps','skeletal',legs,14000)
    pack('Other muscles','skeletal',remaining,105000,0,1)
    for label, material, keys, budget in [
        ('Optic nerves','neural',fj(1772,1819),3600),
        ('Diaphragm','skeletal',fj(3131),8500),
        ('Esophagus','esophagus',fj(2563,2808),5800),
        ('Pancreas','gland',fj(1895),9500),
        ('Adrenal glands','gland',ids('adrenal gland'),6500),
        ('Pituitary','gland',ids('pituitary gland'),3200),
        ('Spleen','lymph',ids('spleen'),8500),
        ('Thymus','gland',ids('thymus'),5200),
        ('Ureters','duct',ids('ureter'),5800),
        ('Bladder','gastric',ids('urinary bladder'),5600),
        ('Testes','gland',ids('testis'),5700),
        ('Sperm ducts','duct',ids('deferent duct','epididymis'),9000),
        ('Prostate','gastric',ids('prostate'),4800)]:
        pack(label,material,keys,budget)
else:
    coronaries = fj(*range(2631,2738)) & {f.stem for f in folder.glob("*.obj")}
    pack('Heart','muscle',fj(2428),38000,0,4)
    pack('Heart','atria',fj(2438,2439),19000,0,4)
    pack('Heart','aorta',fj(3411,3413,3417,3479,3483,1931),6800,1)
    pack('Heart','pulmonary',fj(2924,2966,3019,3645),6600,1)
    pack('Heart','return',fj(2925,2933,2944,2950,2955,3020,3040),3600,1)
    veins = {k for k in coronaries if re.search(rb'English name : .*?(vein|sinus)', (folder/(k+'.obj')).read_bytes()[:500],re.I)}
    pack('Heart','coronary',coronaries-veins,20000)
    pack('Heart','cardiacVein',veins,13000)
    pack('Lungs','lung',{'FMA7333','FMA7337','FMA7370','FMA7371','FMA7383'},83000,0,5)
    pack('Lungs','airway',fj(2541,2450,2539,2440),7800,1)
    pack('Brain','cortex',ids('brain')|fj(1793,1794,1837,1838,1839,1840),104000,0,3)
    pack('Kidneys','renal',ids('kidney'),6800,1)
    pack('Kidneys','artery',fj(2038,2046,*range(3458,3464),*range(3473,3477),*range(3558,3564),*range(3573,3577)),10000)
    pack('Kidneys','vein',fj(3477,3478,3577,3578),3600)
    pack('Liver','hepatic',{'FMA7197'},21000,1,4)
    pack('Stomach','gastric',{'FMA7148'},10000,1)
    pack('Intestines','bowel',{'FMA7207','FMA7208'}|fj(2573,2599),67000,0,4)
    pack('Intestines','colon',(ids('large intestine')|fj(2565))-fj(2599),26000,1,3)
    pack('Shell','skin',fj(2810),68000,0,4)
    pack('Shell','bone',ids('bone organ','rib cage','vertebra','skull'),102000,0,1)
    pack('Shell','esophagus',fj(2563,2808),4200)
    major = re.compile(r'English name : (?:Left |Right )?(?:.*carotid|.*jugular|.*iliac|.*femoral|.*tibial|.*brachial|.*axillary|.*subclavian|.*brachiocephalic|.*radial|.*ulnar|.*popliteal|.*saphenous|.*cephalic|.*basilic|.*vertebral|.*fibular|.*temporal|.*facial) (artery|vein)$',re.I|re.M)
    trees = defaultdict(set)
    for f in folder.glob("*.obj"):
        with f.open("rb") as src:
            match = major.search(src.read(500).decode())
        if match:
            trees[match[1].lower()].add(f.stem)
    pack('Shell','artery',(trees['artery']|fj(1931,1932,3479,3483,3564,3579))-fj(3417),52000,0,1)
    pack('Shell','vein',trees['vein']|fj(3441,3659,3482,3583),40000,0,1)
header = json.dumps(meta).encode()
header += b' '*(len(header)%2)
Path('systems.gz' if systems else 'atlas.gz').write_bytes(gzip.compress(struct.pack('<I',len(header))+header+b''.join(chunks),mtime=0))
