import struct,zlib,numpy as np
class N:
    def __init__(s,n,p,c):s.n,s.p,s.c=n,p,c
    def f(s,n):return next((x for x in s.c if x.n==n),None)
    def all(s,n):return [x for x in s.c if x.n==n]
def load(path):
    d=open(path,'rb').read();v=struct.unpack_from('<I',d,23)[0]
    fmt,sz=('<QQQ',24) if v>=7500 else ('<III',12)
    def node(o):
        end,num,_=struct.unpack_from(fmt,d,o);o+=sz;l=d[o];o+=1
        name=d[o:o+l].decode();o+=l
        if end==0:return None,o
        props=[]
        for _ in range(num):
            t=chr(d[o]);o+=1
            if t in 'YCIFDL':
                k={'Y':'h','C':'?','I':'i','F':'f','D':'d','L':'q'}[t]
                props.append(struct.unpack_from('<'+k,d,o)[0]);o+=struct.calcsize(k)
            elif t in 'SR':
                n=struct.unpack_from('<I',d,o)[0];o+=4;b=d[o:o+n];o+=n
                props.append(b.decode('utf8','replace') if t=='S' else b)
            else:
                n,enc,cl=struct.unpack_from('<III',d,o);o+=12;b=d[o:o+cl];o+=cl
                if enc:b=zlib.decompress(b)
                props.append(np.frombuffer(b,{'f':'<f4','d':'<f8','l':'<i8','i':'<i4','b':'u1'}[t]))
        ch=[]
        while o<end:
            c,o=node(o)
            if c:ch.append(c)
        return N(name,props,ch),end
    o=27;out=[]
    while True:
        n,o=node(o)
        if not n:break
        out.append(n)
    return N('root',[],out)
