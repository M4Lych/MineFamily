"""FBX -> Bedrock poly_mesh geometry + texture atlas.
usage: python convert.py <dir with mambo/ and matikantenhauser/> <RP dir> [--flip-v]"""
import sys,json,re,os,numpy as np,fbx
from PIL import Image
SRC,RP=sys.argv[1],sys.argv[2];FLIP='--flip-v' in sys.argv
CELL={'pup':0.42,'mama':0.55}
MODELS={'pup':('mambo','Mambo.fbx',0.65,{'Body':'Body_D','Tail':'Tail_D','Hair':'Hair_D','Eyes':'Eyes_D','Face':'Face_D','Mouth':'Mouth_D','Cheek':'Cheek_D','Brows_L':'Brows_D','Brows_R':'Brows_D'}),
 'mama':('matikantenhauser','matikantenhauser.fbx',1.1,{'bdy1062':'tex_bdy1062_00_diff','face':'tex_chr1062_00_face_diff','eye':'tex_chr1062_00_eye0','hair':'tex_chr1062_00_hair_diff','tail':'tex_tail0001_00_1062_diff'})}
def nm(o):return o.p[1].split('\0')[0]
def part_of(b,parent):
    while b:
        s=b.lower()
        if re.search('tail',s):return 'tail'
        for key,p in (('thigh','leg'),('shoulder','arm')):
            if key in s:return p+('_l' if re.search(r'(_l\b|_l_|\.l\b|left)',s) else '_r')
        if s in('head','neck'):return 'head'
        b=parent.get(b)
    return 'body'
os.makedirs(RP+'/models/entity',exist_ok=True);os.makedirs(RP+'/textures/entity',exist_ok=True)
for ent,(folder,file,scale,texmap) in MODELS.items():
    r=fbx.load(f'{SRC}/{folder}/source/{file}');O=r.f('Objects')
    ids={o.p[0]:o for o in O.c}
    links=[(c.p[1],c.p[2]) for c in r.f('Connections').c if c.p[0]=='OO']
    par={};cbone={}
    for a,b in links:
        x,y=ids.get(a),ids.get(b)
        if x is None or y is None:continue
        if x.n=='Model' and y.n=='Model':par[nm(x)]=nm(y)
        if x.n=='Model' and y.n=='Deformer':cbone[b]=nm(x)
    g=max((g for g in O.all('Geometry') if g.f('PolygonVertexIndex')),key=lambda g:len(g.f('Vertices').p[0]))
    V=g.f('Vertices').p[0].reshape(-1,3);idx=g.f('PolygonVertexIndex').p[0]
    best=np.zeros(len(V));vpart=['body']*len(V)
    for cid,bone in cbone.items():
        c=ids[cid]
        if not c.f('Indexes'):continue
        p=part_of(bone,par)
        for i,w in zip(c.f('Indexes').p[0],c.f('Weights').p[0]):
            if w>best[i]:best[i]=w;vpart[i]=p
    nl=g.f('LayerElementNormal');N=nl.f('Normals').p[0].reshape(-1,3)
    nmap=nl.f('MappingInformationType').p[0];nidx=nl.f('NormalsIndex').p[0] if nl.f('NormalsIndex') else None
    ul=g.f('LayerElementUV');UV=ul.f('UV').p[0].reshape(-1,2)
    uidx=ul.f('UVIndex').p[0] if ul.f('UVIndex') else None
    mats=g.f('LayerElementMaterial').f('Materials').p[0]
    gid=g.p[0];model=next(b for a,b in links if a==gid)
    mnames=[nm(ids[a]) for a,b in links if b==model and ids.get(a) and ids[a].n=='Material']
    tiles=sorted(set(texmap.values()));T=512;atlas=Image.new('RGBA',(T*4,T*4))
    for k,t in enumerate(tiles):
        atlas.paste(Image.open(f'{SRC}/{folder}/textures/{t}.png').convert('RGBA').resize((T,T),Image.LANCZOS),((k%4)*T,(k//4)*T))
    atlas.save(f'{RP}/textures/entity/{ent}.png',optimize=True)
    def conv(v):return [round(float(v[0]),5),round(float(v[2]),5),round(float(v[1]),5)]
    parts={};corner=0;poly=[];face=0
    for i in idx:
        end=i<0;vi=int(~i if end else i);poly.append((vi,corner));corner+=1
        if not end:continue
        mn=mnames[mats[face if len(mats)>1 else 0]];face+=1
        key=next((k for k in texmap if k.lower() in mn.lower()),None)
        cur,poly=poly,[]
        if key is None:continue
        k=tiles.index(texmap[key]);col,row=k%4,k//4
        P=parts.setdefault(vpart[cur[0][0]],{'pos':[],'nor':[],'uv':[],'polys':[],'pm':{}})
        refs=[]
        for v,c in cur:
            if v not in P['pm']:
                P['pm'][v]=len(P['pos']);P['pos'].append([round(a*16*scale,3) for a in conv(V[v])])
            j=c if nmap=='ByPolygonVertex' else v
            if nidx is not None:j=int(nidx[j])
            u=UV[int(uidx[c]) if uidx is not None else c]
            uu=float(np.clip(u[0],0,1));vv=float(np.clip(u[1],0,1))
            if FLIP:vv=1-vv
            P['nor'].append(conv(N[j]));P['uv'].append([round((col+uu)/4,5),round(1-(row+1-vv)/4,5)])
            refs.append([P['pm'][v],len(P['nor'])-1,len(P['uv'])-1])
        # fan-split anything above 4 corners, pad triangles
        for s in ([refs] if len(refs)<=4 else [[refs[0],refs[a],refs[a+1]] for a in range(1,len(refs)-1)]):
            P['polys'].append(s+[s[-1]]*(4-len(s)))
    # Level of detail: merge vertices on a grid (finer on the head), drop collapsed faces
    total=[0,0]
    for name,P in parts.items():
        a=np.array(P['pos']);cell=CELL[ent]*(0.3 if name=='head' else 1)
        _,inv=np.unique(np.floor(a/cell).astype(int),axis=0,return_inverse=True);inv=inv.ravel()
        new=np.zeros((inv.max()+1,3));np.add.at(new,inv,a);new/=np.bincount(inv)[:,None]
        polys=[];seen=set();nor=[];uv=[];nm_={};um={}
        for poly in P['polys']:
            c=[]
            for v,n,u in poly:
                if inv[v] not in [x[0] for x in c]:c.append((int(inv[v]),n,u))
            key=frozenset(x[0] for x in c)
            if len(c)<3 or key in seen:continue
            seen.add(key);out=[]
            for v,n,u in c:
                for src,store,table,i in ((P['nor'],nor,nm_,n),(P['uv'],uv,um,u)):
                    k=tuple(round(x,3) for x in src[i])
                    if k not in table:table[k]=len(store);store.append(list(k))
                out.append([v,nm_[tuple(round(x,3) for x in P['nor'][n])],um[tuple(round(x,3) for x in P['uv'][u])]])
            polys.append(out+[out[-1]]*(4-len(out)))
        total[0]+=len(P['polys']);total[1]+=len(polys)
        P.update(pos=[[round(float(x),3) for x in v] for v in new],polys=polys,nor=nor,uv=uv)
    print(ent,'faces',total[0],'->',total[1])
    bones=[{'name':'root','pivot':[0,0,0]}]
    for name in ['body','head','arm_l','arm_r','leg_l','leg_r','tail']:
        P=parts.get(name)
        if not P:bones.append({'name':name,'parent':'root','pivot':[0,10,0]});continue
        a=np.array(P['pos']);lo,hi=a.min(0),a.max(0);c=(lo+hi)/2
        piv={'head':[c[0],lo[1],c[2]],'tail':[c[0],hi[1],lo[2]],'body':[0,c[1],0]}.get(name,[c[0],hi[1],c[2]])
        bones.append({'name':name,'parent':'root','pivot':[round(float(x),3) for x in piv],
          'poly_mesh':{'normalized_uvs':True,'positions':P['pos'],'normals':P['nor'],'uvs':P['uv'],'polys':P['polys']}})
    json.dump({'format_version':'1.16.0','minecraft:geometry':[{'description':{'identifier':f'geometry.minefamily.{ent}','texture_width':2048,'texture_height':2048,'visible_bounds_width':4,'visible_bounds_height':4,'visible_bounds_offset':[0,1,0]},'bones':bones}]},
      open(f'{RP}/models/entity/{ent}.geo.json','w'),separators=(',',':'))
