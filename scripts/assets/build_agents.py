"""Generate six original procedural Artificial Office agent prototypes.
Python 3, numpy, scipy, trimesh. Run from any directory; output is repository-relative.
Rigid articulated nodes, not skeletal rigs. Y-up, +Z forward.
"""
import json, struct, math, argparse, subprocess, sys
from pathlib import Path
import numpy as np
import trimesh
from scipy.spatial.transform import Rotation

ROLES = {
 'project-manager': ('#DDE5ED','#253C56','#218EEC','#292B36','#48536A','#202E42'),
 'security-engineer': ('#252637','#111526','#A65BF4','#242037','#4D326D','#242334'),
 'software-engineer': ('#294F80','#1B2F49','#14C9EC','#242735','#48576B','#26354B'),
 'ui-ux-designer': ('#F2D8C1','#A65075','#F270A7','#9C4B66','#CB7A8B','#3B3049'),
 'tester': ('#567F34','#253727','#A9D949','#3A302A','#65503B','#28392F'),
 'ai-engineer': ('#E9EDF7','#8196B0','#16C9F2','#DCE4F3','#9DAFCB','#2E405B'),
}
parser=argparse.ArgumentParser()
parser.add_argument('--role',choices=ROLES)
parser.add_argument('--output-dir',type=Path,default=Path(__file__).resolve().parents[2]/'public/models/agents')
args=parser.parse_args()
if args.role is None:
    for role in ROLES:
        subprocess.run([sys.executable,__file__,'--role',role,'--output-dir',str(args.output_dir)],check=True)
    sys.exit(0)
role=args.role
OUT=args.output_dir.resolve(); OUT.mkdir(parents=True,exist_ok=True)
palette = {
 'skin': '#EAB894', 'skinShade':'#D99A79', 'hair':'#292B36', 'hairLight':'#414452',
 'eye':'#202B38', 'white':'#FFF7EB', 'iris':'#714D36', 'blush':'#D38D7D',
 'jacket':'#345B67', 'jacketDark':'#284650', 'shirt':'#F4EAD8', 'pants':'#333C4B',
 'sole':'#EDE8DC','shoe':'#273743','accent':'#D6AE6A','badge':'#E3D5BC', 'zip':'#A8B7B6'
}
jacket,dark,accent,hair,hairlight,pants=ROLES[role]
palette.update(jacket=jacket,jacketDark=dark,accent=accent,hair=hair,hairLight=hairlight,pants=pants,shoe=dark,iris='#427F87' if role in ('tester','ai-engineer') else '#714D36')
palette.update(lens='#54D5EF',frame='#273548',metal='#9BACBD')
# glTF factors are linear; palette specified in sRGB.
def rgb(hex):
    v=np.array([int(hex[i:i+2],16)/255 for i in (1,3,5)])
    return np.where(v<=.04045,v/12.92,((v+.055)/1.055)**2.4).tolist()
materials=[{'name':k,'pbrMetallicRoughness':{'baseColorFactor':rgb(v)+[1.0], 'metallicFactor':0,'roughnessFactor':.86}} for k,v in palette.items()]
matids={k:i for i,k in enumerate(palette)}
nodes=[]; parts={}; parents={}
def node(name, pos=(0,0,0), parent=None):
    i=len(nodes); nodes.append({'name':name,'translation':list(pos)}); parts[i]={}
    if parent is not None:
        nodes[parent].setdefault('children',[]).append(i); parents[i]=parent
    return i

def add(n, mat, mesh, pos=(0,0,0), scale=(1,1,1), rot=(0,0,0)):
    m=mesh.copy(); m.vertices=m.vertices*np.array(scale)
    m.vertices=Rotation.from_euler('xyz',rot,degrees=True).apply(m.vertices)+pos
    parts[n].setdefault(mat,[]).append(m)

sphere=trimesh.creation.icosphere(subdivisions=2,radius=1)
sphere_low=trimesh.creation.icosphere(subdivisions=1,radius=1)
def ell(n,mat,pos,rad,rot=(0,0,0),low=False): add(n,mat,sphere_low if low else sphere,pos,rad,rot)
# Rounded box with convex beveled corners, low triangle count.
def rounded(ext,r):
    ext=np.array(ext); r=min(r,min(ext)/2*.99); off=ext/2-r
    s=trimesh.creation.icosphere(subdivisions=1,radius=r).vertices
    pts=np.concatenate([s+off*np.array([a,b,c]) for a in [-1,1] for b in [-1,1] for c in [-1,1]])
    return trimesh.convex.convex_hull(pts)
def box(n,mat,pos,ext,r=.025,rot=(0,0,0)): add(n,mat,rounded(ext,r),pos,rot=rot)
def tube(n,mat,pts,r=.01):
    # rounded segmented line, for small face and clothing details
    for a,b in zip(pts,pts[1:]):
        a=np.array(a); b=np.array(b); m=trimesh.creation.cylinder(radius=r,segment=[a,b],sections=6); add(n,mat,m)
    for p in pts[1:-1]: ell(n,mat,p,(r,r,r),low=True)

def tapered(n,mat,points,rx,rz,sections=12):
    # rings in horizontal planes; useful for hair locks and tapered clothing
    vertices=[]; faces=[]
    for (x,y,z),a,b in zip(points,rx,rz):
        for j in range(sections):
            t=2*math.pi*j/sections; vertices.append([x+a*math.cos(t),y,z+b*math.sin(t)])
    for i in range(len(points)-1):
        for j in range(sections):
            a=i*sections+j; b=i*sections+(j+1)%sections; c=b+sections; d=a+sections
            faces.extend([[a,b,c],[a,c,d]])
    faces.extend([[0,j+1,j] for j in range(1,sections-1)])
    o=(len(points)-1)*sections; faces.extend([[o,o+j,o+j+1] for j in range(1,sections-1)])
    m=trimesh.Trimesh(vertices=vertices,faces=faces,process=True); m.fix_normals(); add(n,mat,m)

root=node(role)
hips=node('BodyPivot',(0,.77,0),root)
# Tailored, rounded navy trousers and open teal overshirt.
box(hips,'pants',(0,.015,0),(.385,.20,.255),.058)
box(hips,'shirt',(0,.275,.015),(.40,.49,.26),.070)
# outer jacket with open cream front, back, and lapels
box(hips,'jacket',(0,.275,-.085),(.435,.52,.16),.055)
for side in [-1,1]:
    box(hips,'jacket',(side*.151,.263,.018),(.19,.50,.30),.053,rot=(0,0,-side*2))
    box(hips,'jacketDark',(side*.064,.28,.163),(.026,.40,.025),.009,rot=(0,0,side*3))
    box(hips,'jacketDark',(side*.103,.493,.113),(.115,.12,.09),.014,rot=(12,0,side*24))
    box(hips,'jacketDark',(side*.16,.12,.166),(.095,.075,.023),.012)
# seam, pocket, badge
box(hips,'jacketDark',(0,.04,-.09),(.425,.055,.18),.015)
box(hips,'accent',(-.163,.37,.173),(.065,.023,.013),.007)
box(hips,'skin',(0,.557,0),(.135,.13,.13),.038)
head=node('Head',(0,.585,0),hips)
# head center y = 1.66, exaggerated chibi proportions
ell(head,'skin',(0,.262,.01),(.318,.332,.286))
# ears, slightly behind cheek plane
for side in [-1,1]:
    ell(head,'skin',(side*.303,.235,.008),(.063,.085,.051),rot=(0,0,side*-12),low=True)
    ell(head,'skinShade',(side*.327,.235,.044),(.024,.044,.014),low=True)
# hair cap with asymmetric fringe and lower back
verts=[]; faces=[]; N=32; R=10
for i in range(R+1):
    frac=max(.001,i/R)
    for j in range(N):
        a=2*math.pi*j/N # z front at a=0
        front=(math.cos(a)+1)/2
        edge=2.06-.91*front + .10*math.sin(a)*front
        t=frac*edge
        verts.append([.339*math.sin(t)*math.sin(a), .284+.352*math.cos(t), .01+.305*math.sin(t)*math.cos(a)])
for i in range(R):
    for j in range(N):
        a=i*N+j;b=i*N+(j+1)%N;c=b+N;d=a+N;faces.extend([[a,b,c],[a,c,d]])
cap=trimesh.Trimesh(vertices=verts,faces=faces,process=True); cap.fix_normals();
# ensure outward-facing cap (at top y should be positive)
if cap.face_normals[0,1]<0: cap.invert()
add(head,'hair',cap)
# swept sculpted fringe, layered locks above brows. Small overlap hides seams.
for mat,pts,rx,rz in [
 ('hair', [(-.255,.342,.196),(-.237,.423,.235),(-.173,.505,.225),(-.066,.567,.175),(.025,.578,.108)], [.012,.070,.102,.110,.031],[.012,.042,.061,.067,.026]),
 ('hair', [(-.134,.386,.278),(-.090,.463,.287),(.005,.530,.239),(.094,.565,.167),(.124,.561,.105)], [.008,.073,.105,.091,.022],[.008,.035,.057,.063,.020]),
 ('hairLight',[(.035,.415,.286),(.065,.475,.283),(.155,.531,.212),(.210,.534,.134),(.213,.515,.089)], [.008,.063,.085,.067,.016],[.008,.030,.050,.054,.014]),
 ('hair',[(.218,.325,.195),(.243,.397,.204),(.243,.472,.162),(.205,.527,.105)], [.012,.052,.065,.030],[.009,.041,.051,.025])]:
    tapered(head,mat,pts,rx,rz,10)
# sideburns
for side in [-1,1]:
    ell(head,'hair',(side*.281,.285,.092),(.055,.095,.063),rot=(0,0,-side*10),low=True)
# expressive face. Eyes are oval, on curved face surface.
for side in [-1,1]:
    x=side*.108
    ell(head,'white',(x,.272,.274),(.061,.072,.022),rot=(0,side*15,0))
    ell(head,'iris',(x+side*.004,.267,.292),(.039,.053,.016),rot=(0,side*12,0))
    ell(head,'eye',(x+side*.004,.270,.303),(.026,.040,.010),low=True)
    ell(head,'white',(x-.012,.290,.312),(.012,.014,.005),low=True)
    tube(head,'hair',[(x-.048,.363,.272),(x,.374,.281),(x+.045,.361,.271)],.012)
    ell(head,'blush',(side*.183,.195,.244),(.038,.017,.009),rot=(0,side*30,0),low=True)
ell(head,'skinShade',(0,.212,.294),(.033,.033,.025),low=True)
ell(head,'skin',(0,.219,.305),(.026,.024,.018),low=True)
tube(head,'skinShade',[(-.044,.151,.275),(-.025,.139,.283),(0,.135,.287),(.025,.139,.283),(.044,.151,.275)],.008)
# Role-specific silhouette and accessories. All attachments follow the relevant pivot.
if role in ('project-manager','tester'):
    for side in [-1,1]:
        x=side*.108
        tube(head,'frame',[(x-.073,.205,.310),(x+.073,.205,.310),(x+.073,.334,.310),(x-.073,.334,.310),(x-.073,.205,.310)],.009)
        tube(head,'frame',[(x+side*.073,.30,.310),(side*.31,.30,.08)],.008)
    tube(head,'frame',[(-.035,.295,.315),(.035,.295,.315)],.009)
if role=='project-manager':
    box(hips,'accent',(0,.43,.169),(.055,.15,.02),.008)
    box(hips,'frame',(0,.31,.165),(.036,.10,.018),.008)
    box(hips,'badge',(-.17,.25,.177),(.073,.09,.015),.008)
if role in ('security-engineer','ui-ux-designer'):
    # Long locks / ponytail behind the head, no additional animated bones.
    if role=='security-engineer':
        ell(head,'accent',(0,.52,-.25),(.11,.08,.075),low=True)
        tapered(head,'hair',[(0,.53,-.27),(.035,.37,-.35),(.085,.14,-.38),(.12,-.12,-.34),(.16,-.22,-.26)],[.07,.12,.12,.08,.01],[.07,.09,.11,.06,.01],10)
    else:
        for side in [-1,1]:
            tapered(head,'hair',[(side*.18,.47,-.14),(side*.26,.26,-.12),(side*.28,.04,-.13),(side*.22,-.19,-.12)],[.09,.12,.10,.015],[.10,.115,.085,.015],10)
            tapered(head,'hairLight',[(side*.245,.34,-.04),(side*.30,.12,-.04),(side*.25,-.08,-.04)],[.035,.047,.008],[.025,.032,.008],8)
        for side in [-1,1]:
            box(head,'frame',(side*.108,.552,.207),(.17,.10,.06),.025,rot=(-28,0,side*8))
            box(head,'accent',(side*.108,.552,.239),(.13,.066,.012),.012,rot=(-28,0,side*8))
        tube(head,'frame',[(-.035,.554,.23),(.035,.554,.23)],.009)
if role in ('software-engineer','security-engineer','ai-engineer'):
    tube(head,'frame',[(-.34,.30,0),(-.31,.51,0),(-.19,.65,0),(0,.69,0),(.19,.65,0),(.31,.51,0),(.34,.30,0)],.025)
    for side in [-1,1]:
        ell(head,'frame',(side*.334,.27,.01),(.065,.105,.09),low=True)
        ell(head,'accent',(side*.383,.27,.01),(.024,.075,.065),low=True)
if role=='software-engineer':
    ell(hips,'shirt',(0,.46,-.16),(.19,.14,.10),low=True)
    for side in [-1,1]: tube(hips,'shirt',[(side*.06,.48,.17),(side*.07,.35,.18)],.009)
if role=='tester':
    ell(head,'frame',(0,.49,.0),(.345,.18,.32),low=True)
    box(head,'frame',(0,.42,.30),(.37,.045,.25),.021,rot=(7,0,0))
    box(head,'accent',(0,.51,.29),(.09,.05,.016),.009)
if role=='ai-engineer':
    # Open cyan visor frame leaves eyes visible.
    for side in [-1,1]:
        x=side*.108
        tube(head,'lens',[(x-.071,.21,.322),(x+.071,.21,.322),(x+.071,.34,.322),(x-.071,.34,.322),(x-.071,.21,.322)],.013)
        tube(head,'lens',[(x+side*.07,.29,.322),(side*.32,.29,.11)],.014)
    tube(head,'lens',[(-.036,.29,.324),(.036,.29,.324)],.012)
    box(hips,'jacket',(0,-.04,-.12),(.43,.26,.13),.04)
    for side in [-1,1]: box(hips,'jacket',(side*.16,-.015,.005),(.14,.23,.19),.035)
# Small team badge on the back.
box(hips,'accent',(0,.28,-.177),(.12,.045,.016),.007)
# Articulated arms and legs, with rounded joints that hide seam gaps.
arm_nodes=[]; elbow_nodes=[]; leg_nodes=[]; knee_nodes=[]; foot_nodes=[]
for side, label in [(-1,'R'),(1,'L')]:
    arm=node('Arm_'+label,(side*.237,.455,0),hips); arm_nodes.append(arm)
    ell(arm,'jacket',(side*.025,-.044,0),(.092,.117,.105))
    box(arm,'jacket',(side*.027,-.142,0),(.16,.245,.18),.055,rot=(0,0,side*6))
    elbow=node('Elbow_'+label,(side*.036,-.244,0),arm); elbow_nodes.append(elbow)
    box(elbow,'jacket',(0,-.085,0),(.136,.205,.15),.049)
    box(elbow,'jacketDark',(0,-.175,0),(.14,.055,.155),.018)
    ell(elbow,'skin',(0,-.225,.005),(.067,.082,.064))
    ell(elbow,'skin',(side*-.052,-.203,.027),(.029,.046,.038),low=True)
    leg=node('Leg_'+label,(side*.105,-.035,0),hips); leg_nodes.append(leg)
    box(leg,'pants',(0,-.134,0),(.175,.35,.205),.064)
    knee=node('Knee_'+label,(0,-.286,0),leg); knee_nodes.append(knee)
    box(knee,'pants',(0,-.131,0),(.145,.34,.17),.048)
    foot=node('Foot_'+label,(0,-.320,0),knee); foot_nodes.append(foot)
    box(foot,'shoe',(0,-.045,.055),(.174,.145,.275),.052)
    box(foot,'sole',(0,-.101,.057),(.183,.045,.286),.018)
    box(foot,'sole',(0,-.028,.155),(.145,.045,.055),.019)
    for j in range(2): box(foot,'accent',(0,.022,.040+j*.029),(.073,.011,.014),.004)

# glTF buffer and accessors
blob=bytearray(); views=[]; accessors=[]; meshes=[]
def accessor(arr,typ,component,target=None,minmax=False):
    arr=np.ascontiguousarray(arr); pad=(-len(blob))%4; blob.extend(b'\0'*pad); off=len(blob); data=arr.tobytes(); blob.extend(data)
    vi=len(views); v={'buffer':0,'byteOffset':off,'byteLength':len(data)}
    if target: v['target']=target
    views.append(v); a={'bufferView':vi,'componentType':component,'count':len(arr),'type':typ}
    if minmax: a.update(min=np.min(arr,axis=0).reshape(-1).astype(float).tolist(),max=np.max(arr,axis=0).reshape(-1).astype(float).tolist())
    idx=len(accessors); accessors.append(a); return idx
triangles=0; primitives=0
for i,groups in parts.items():
    if not groups: continue
    prim=[]
    for mat,ms in groups.items():
        m=trimesh.util.concatenate(ms); v=np.asarray(m.vertices,dtype='<f4'); normals=np.asarray(m.vertex_normals,dtype='<f4'); f=np.asarray(m.faces,dtype='<u2').reshape(-1)
        assert len(v)<65536
        p=accessor(v,'VEC3',5126,34962,True); n=accessor(normals,'VEC3',5126,34962); ix=accessor(f,'SCALAR',5123,34963)
        prim.append({'attributes':{'POSITION':p,'NORMAL':n},'indices':ix,'material':matids[mat],'mode':4}); triangles+=len(m.faces);primitives+=1
    nodes[i]['mesh']=len(meshes);meshes.append({'name':nodes[i]['name']+'Mesh','primitives':prim})

animations=[]
def animate(name,duration,tracks):
    t=np.linspace(0,duration,17,dtype='<f4'); ti=accessor(t,'SCALAR',5126,minmax=True); samplers=[]; channels=[]
    phase=np.linspace(0,2*np.pi,len(t))
    for ni,path,fn in tracks:
        vals=np.array([fn(x) for x in phase]);
        if path=='rotation': vals=Rotation.from_euler('xyz',vals).as_quat()
        vals[-1]=vals[0]; vi=accessor(vals.astype('<f4'),'VEC4' if path=='rotation' else 'VEC3',5126)
        si=len(samplers);samplers.append({'input':ti,'output':vi,'interpolation':'LINEAR'});channels.append({'sampler':si,'target':{'node':ni,'path':path}})
    animations.append({'name':name,'samplers':samplers,'channels':channels})
idle=[(hips,'translation',lambda p:[0,.77+.006*math.sin(p),0]),(head,'rotation',lambda p:[.012*math.sin(p),.035*math.sin(p),.012*math.cos(p)])]
for j,a in enumerate(arm_nodes):
    idle.append((a,'rotation',lambda p,j=j:[.024*math.sin(p+j*math.pi),0,(-1 if j==0 else 1)*.045]))
walk=[(hips,'translation',lambda p:[.013*math.sin(p),.77+.019*(1-math.cos(2*p)),0]),(head,'rotation',lambda p:[.025*math.sin(2*p),0,.02*math.sin(p)])]
for j,(a,l,k,f) in enumerate(zip(arm_nodes,leg_nodes,knee_nodes,foot_nodes)):
    off=j*math.pi
    walk.extend([(a,'rotation',lambda p,off=off,j=j:[.48*math.sin(p+off),0,(-1 if j==0 else 1)*.05]),(l,'rotation',lambda p,off=off:[-.45*math.sin(p+off),0,0]),(k,'rotation',lambda p,off=off:[.48*max(0,-math.cos(p+off)),0,0]),(f,'rotation',lambda p,off=off:[-.15*math.sin(p+off),0,0])])
# Each clip keys all animated pivots to allow predictable crossfades.
all_rot=[head]+arm_nodes+elbow_nodes+leg_nodes+knee_nodes+foot_nodes
def complete(tracks):
    present={(n,p) for n,p,_ in tracks}
    return tracks+[(n,'rotation',lambda p:[0,0,0]) for n in all_rot if (n,'rotation') not in present]
run=[(hips,'translation',lambda p:[.014*math.sin(p),.77+.036*(1-math.cos(2*p)),0]),(head,'rotation',lambda p:[.08+.02*math.sin(p),0,0])]
sit=[(hips,'translation',lambda p:[0,.49+.002*math.sin(p),0]),(head,'rotation',lambda p:[.03,.025*math.sin(p),0])]
work=[(hips,'translation',lambda p:[0,.49+.002*math.sin(p),0]),(head,'rotation',lambda p:[.055+.012*math.sin(p),.035*math.sin(p),0])]
for j,(a,e,l,k,f) in enumerate(zip(arm_nodes,elbow_nodes,leg_nodes,knee_nodes,foot_nodes)):
    off=j*math.pi; side=-1 if j==0 else 1
    run.extend([(a,'rotation',lambda p,off=off,side=side:[.75*math.sin(p+off),0,side*.07]),(e,'rotation',lambda p:[-1.05,0,0]),(l,'rotation',lambda p,off=off:[-.73*math.sin(p+off),0,0]),(k,'rotation',lambda p,off=off:[.80*max(0,-math.cos(p+off)),0,0]),(f,'rotation',lambda p,off=off:[-.22*math.sin(p+off),0,0])])
    for tracks,typing in [(sit,False),(work,True)]:
        tracks.extend([(a,'rotation',lambda p,side=side,typing=typing:[-.55 if typing else -.21,0,side*.045]),(e,'rotation',lambda p,off=off,typing=typing:[-1.02+.065*math.sin(p*3+off) if typing else -.65,0,0]),(l,'rotation',lambda p:[-math.pi/2,0,0]),(k,'rotation',lambda p:[math.pi/2,0,0]),(f,'rotation',lambda p:[0,0,0])])
for name,duration,tracks in [('Idle',2.4,idle),('Walk',.85,walk),('Run',.62,run),('Sit',2.4,sit),('Work',1.6,work)]:
    animate(name,duration,complete(tracks))
# Align the neutral soles exactly with y=0; leave root origin at feet.
min_y=1e9; max_y=-1e9
for i,groups in parts.items():
    p=np.zeros(3); n=i
    while True:
        p+=nodes[n]['translation']
        if n not in parents:break
        n=parents[n]
    for ms in groups.values():
        for m in ms:
            min_y=min(min_y,float(m.bounds[0,1]+p[1]));max_y=max(max_y,float(m.bounds[1,1]+p[1]))
# root remains at origin, body pivot and animation translate equally
shift=-min_y
nodes[hips]['translation'][1]+=shift
# Modify hip translation output accessor for both clips in-place.
for an in animations:
    for ch in an['channels']:
        if ch['target']=={'node':hips,'path':'translation'}:
            ac=accessors[an['samplers'][ch['sampler']]['output']];vw=views[ac['bufferView']]; a=np.frombuffer(blob,dtype='<f4',count=ac['count']*3,offset=vw['byteOffset']).reshape(-1,3);a[:,1]+=shift;del a
blob.extend(b'\0'*((-len(blob))%4))
gltf={'asset':{'version':'2.0','generator':'Artificial Office procedural agent v1','copyright':'Original procedural geometry for Artificial Office'},'scene':0,'scenes':[{'name':role,'nodes':[root]}],'nodes':nodes,'meshes':meshes,'materials':materials,'animations':animations,'buffers':[{'byteLength':len(blob)}],'bufferViews':views,'accessors':accessors,'extras':{'heightMeters':round(max_y-min_y,3),'forward':'+Z','up':'+Y','triangleCount':triangles,'primitiveCount':primitives,'animationType':'rigid articulated nodes, in-place'}}
j=json.dumps(gltf,separators=(',',':')).encode();j+=b' '*((-len(j))%4)
file=OUT/(role+'.glb'); file.write_bytes(struct.pack('<4sII',b'glTF',2,12+8+len(j)+8+len(blob))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(blob),b'BIN\0')+blob)
print(f'{file.name}: {file.stat().st_size:,} bytes, {triangles:,} triangles, {primitives} primitives, height {max_y-min_y:.3f}m, clips Idle/Walk/Run/Sit/Work')
