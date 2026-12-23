# Bakes assets/tex from scanned photos, grown-plant renders and tileable noise. usage: bake.py plants|ground|fac
import sys, json, os, numpy as np
from PIL import Image
SC='test/tmp/tx/'; R=''; OUT=R+'assets/tex/'; PX=R+'test/tmp/px/'; IMP=R+'test/tmp/imp/'
def save(a,name,q=82):
    a=np.clip(a,0,255).astype(np.uint8); Image.fromarray(a).save(OUT+name+'.webp',quality=q,method=5); print(name,a.shape,os.path.getsize(OUT+name+'.webp')//1024,'KB',flush=True)
def noise(n,beta,seed,lo=1,hi=1e9,ax=1,ay=1):
    r=np.random.default_rng(seed); f=np.fft.fftfreq(n)*n; k=np.hypot(f[None,:]*ax,f[:,None]*ay); k[0,0]=1; s=np.fft.fft2(r.standard_normal((n,n)))*(k**(-beta/2))*((k>=lo)&(k<=hi)); s[0,0]=0; v=np.fft.ifft2(s).real; return v/v.std()
def blur(a,s):
    n,m=a.shape[:2]; fy=np.fft.fftfreq(n)[:,None]; fx=np.fft.fftfreq(m)[None,:]; g=np.exp(-2*np.pi**2*s*s*(fx*fx+fy*fy)); return np.fft.ifft2(np.fft.fft2(a)*g).real
def normal(h,k):
    dx=(np.roll(h,1,1)-np.roll(h,-1,1))*k; dy=(np.roll(h,1,0)-np.roll(h,-1,0))*k; l=1/np.sqrt(dx*dx+dy*dy+1); return np.stack([dx*l*.5+.5,-dy*l*.5+.5,l*.5+.5],-1)*255
def lum(c): return c[...,0]*.3+c[...,1]*.59+c[...,2]*.11
def small(a,n): return np.asarray(Image.fromarray(np.clip(a,0,255).astype(np.uint8)).resize((n,n),Image.LANCZOS)).astype(np.float32)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def warp(a,dx,dy):
    n,m=a.shape; y,x=np.mgrid[0:n,0:m]; X=x+dx; Y=y+dy; x0=np.floor(X).astype(int); y0=np.floor(Y).astype(int); fx=X-x0; fy=Y-y0; g=lambda j,i:a[j%n,i%m]; return (g(y0,x0)*(1-fx)+g(y0,x0+1)*fx)*(1-fy)+(g(y0+1,x0)*(1-fx)+g(y0+1,x0+1)*fx)*fy
def flat(c):  # evens out broad light and dark so the tile does not read as a repeat
    b=np.stack([blur(c[...,i],90) for i in range(3)],-1); return c/b*c.mean((0,1))
def plants():
    for f in sorted(os.listdir(IMP)) if not os.environ.get('ONE') else [os.environ['ONE']+'.json']:
        if not f.endswith('.json') or f.startswith('v_'): continue
        nm=f[:-5]; J=json.load(open(IMP+f)); tall=J['H']>400; H=640 if tall else 192; W=max(8,round(J['W']/J['H']*H/8)*8); C=np.zeros((H,W*8,4),np.float32); N=np.zeros((H,W*8,3),np.float32)
        for i in range(8):
            c=np.asarray(Image.open(IMP+f'{nm}_{i}c.png').convert('RGBA')).astype(np.float32)/255; n=np.asarray(Image.open(IMP+f'{nm}_{i}n.png').convert('RGBA')).astype(np.float32)/255
            a=(c[...,3:]>.5).astype(np.float32); P=np.concatenate([c[...,:3]*a,n[...,:3]*a,a],-1)
            P=np.stack([np.asarray(Image.fromarray(P[...,k]).resize((W,H),Image.BOX)) for k in range(7)],-1); A=P[...,6:].copy(); rgb=P[...,:6].copy(); w=A.copy()
            # bleed colour outward so mip levels do not pick up black fringes
            for _ in range(7):
                m=w<.02; s=sum(np.roll(rgb,(dy,dx),(0,1)) for dy,dx in [(4,0),(-4,0),(0,4),(0,-4),(3,3),(-3,-3),(3,-3),(-3,3)]); sw=sum(np.roll(w,(dy,dx),(0,1)) for dy,dx in [(4,0),(-4,0),(0,4),(0,-4),(3,3),(-3,-3),(3,-3),(-3,3)]); rgb=np.where(m,s,rgb); w=np.where(m,sw,w)
            av=rgb.sum((0,1))/w.sum(); rgb=np.where(w>.001,rgb/np.maximum(w,.001),av); A[:,:2]=0; A[:,-2:]=0; A[:2]=0
            C[:,i*W:(i+1)*W,:3]=rgb[...,:3]*255; C[:,i*W:(i+1)*W,3:]=A*255; N[:,i*W:(i+1)*W]=rgb[...,3:]*255
        a=np.clip(C,0,255).astype(np.uint8); Image.fromarray(a,'RGBA').save(OUT+nm+'.webp',quality=80,method=5,exact=True); save(N,nm+'_n',72); print(nm,a.shape,os.path.getsize(OUT+nm+'.webp')//1024,'KB', 'w,h',J['w'],J['h'],flush=True)
def raw(i): return np.frombuffer(open(PX+f'{i}.raw','rb').read(),np.uint8).reshape(1024,1024,4).astype(np.float32)
def img(f): return np.asarray(Image.open(SC+f).convert('RGB').resize((1024,1024),Image.LANCZOS)).astype(np.float32)
def ground():
    n=1024
    for nm,i in [('leaves',65),('duff',67),('trail',69)]: save(flat(raw(i)[...,:3]),nm); save(small(raw(i+1)[...,:3],512),nm+'_n',80)
    for nm,f,k,sat in [('turf','grass.png',.045,.72),('sand','sand.jpg',.03,.8),('dirt','dirt.jpg',.03,.8),('rocky','rockyGround_basecolor.png',.05,1),('asphalt','asphalt_02_diff_1k.jpg',.05,.6)]:
        c=img(f); 
        if nm in('sand','dirt'):  # not tileable at source: cross-fade the edges
            y,x=np.mgrid[0:n,0:n]; w=np.maximum(ss(.40,.5,abs(x/n-.5)),ss(.40,.5,abs(y/n-.5)))[...,None]; c=c*(1-w)+np.roll(c,(n//2,n//2),(0,1))*w
        c=flat(c); g=lum(c)[...,None]; c=g+(c-g)*sat; h=lum(c); h=h-blur(h,24); save(c,nm); save(small(normal(h,k),512),nm+'_n',80)
    # Rock face: ledges and cracks from warped, ridged noise.
    a,b=noise(n,3.2,1),noise(n,3.2,2); st=warp(noise(n,2.4,3,2,90,.35,1.6),a*34,b*20); rd=1-abs(warp(noise(n,2.6,4,3),b*26,a*26)); rd2=1-abs(warp(noise(n,2.2,5,9),a*14,b*14)); fine=noise(n,1.3,6,30)
    h=st*.55+ss(-1.6,1,rd)*1.5+rd2*.42+fine*.07; h=(h-h.mean())/h.std(); cav=np.clip((h-blur(h,9))*.55,-1,1); tone=noise(n,2.8,7); lich=ss(.7,1.9,noise(n,2.2,8,4)+h*.3)
    c=np.array([124,117,108])[None,None]*(1+.10*h+.34*cav+.06*fine+.07*tone)[...,None]; c=c*(1+tone[...,None]*np.array([.05,.01,-.04])); c=c*(1-lich[...,None]*.45)+np.array([142,140,116])*lich[...,None]*.45*(1+.2*cav[...,None]); B=np.stack([blur(c[...,i],38) for i in range(3)],-1); c=c/B*(B*.25+.75*c.mean((0,1))); save(c,'rock'); save(small(normal(h,1.5),512),'rock_n',82)
    # Cast concrete: pour lines, stains, pinholes.
    s,f=noise(n,2.7,11,1,200,1.6,.6),noise(n,1.0,12,40); pin=ss(3.0,3.5,noise(n,.6,13,20,200)); c=np.array([150,148,141])[None,None]*(1+.055*s+.035*f-.30*pin)[...,None]; save(c,'concrete',80); save(small(normal(s*.25+f*.22-pin*2.4,.55),512),'concrete_n',80)
    # Water: directional swell plus chop.
    w=noise(n,3.4,21,3,60,.7,1.4)*1.0+noise(n,2.6,22,10,200)*.55; w=w+.22*w*abs(w); save(small(normal(w,1.5),512),'water_n',86)
FAC=dict(glass=(6,8,18,28),office=(6,8,21,28),brick=(5,6,17,20),deco=(5,8,16,27),slate=(7,9,22,30),stucco=(4,3,14,10),shed=(1,1,8,8))
def fac():
    n=1024; Y,X=np.mgrid[0:n,0:n]+.5
    for kind,(cols,rows,tw,th) in FAC.items():
        q=np.random.default_rng(abs(hash(kind))%9999 if 0 else sum(map(ord,kind))); H=np.zeros((n,n)); C=np.zeros((n,n,3)); Ro=np.full((n,n),.88); G=np.zeros((n,n)); cw=n/cols; ch=n/rows; px=n/tw; py=n/th; f=noise(n,1.1,3,30); s=noise(n,2.6,5,1,120,1.5,.5)
        U=(X/cw)%1; V=1-(Y/ch)%1; ux=(U-.5)*tw/cols; vy=V*th/rows; FW=tw/cols; FH=th/rows  # metres inside a bay, vy up from the floor
        def rect(x0,x1,y0,y1): return (ux>x0)&(ux<x1)&(vy>y0)&(vy<y1)
        def put(m,h=None,c=None,r=None,g=None):
            if h is not None: H[m]=h
            if c is not None: C[m]=c
            if r is not None: Ro[m]=r
            if g is not None: G[m]=g
        GL=np.array([26,32,37])
        def window(x0,x1,y0,y1,frame,fc,deep,mx=(),my=()):
            put(rect(x0,x1,y0,y1),-deep+.05,fc,.5,0); put(rect(x0+frame,x1-frame,y0+frame,y1-frame),-deep,GL,.05,1)
            for a in mx: put(rect(a-frame*.4,a+frame*.4,y0,y1),-deep+.04,fc,.5,0)
            for a in my: put(rect(x0,x1,a-frame*.4,a+frame*.4),-deep+.04,fc,.5,0)
        if kind=='glass':
            C[:]=[52,60,66]; Ro[:]=.25; put(rect(-9,9,.75,FH),-.05,GL,.04,1); put(rect(-9,9,0,.75),-.04,[40,50,57],.12,0); H0=.10
            for a in(-FW/2,0,FW/2): put(abs(ux-a)<.035,H0,[96,103,108],.35,0)
            for a in(.0,.75,FH-.02): put(abs(vy-a)<.035,H0*.7,[96,103,108],.35,0)
        elif kind=='slate':
            C[:]=[74,80,85]; Ro[:]=.42; window(-FW/2-1,FW/2+1,1.0,FH-.35,.06,[34,37,40],.22,(-FW/2,0,FW/2)); put(abs(vy-.5)<.012,-.03); put((abs(abs(ux)-FW/2)<.012)&(vy<1.0),-.03); put(rect(-9,9,.93,1.0),.10,[92,98,102],.4)
        elif kind=='office':
            C[:]=[172,165,150]; window(-FW*.34,FW*.34,.95,FH-.55,.07,[58,60,62],.34,(0,),(FH-1.15,)); put(rect(-FW*.38,FW*.38,.80,.95),.10,[188,182,168]); put(abs(vy-.03)<.02,-.05); put(abs(abs(ux)-FW/2)<.02,-.04)
        elif kind=='brick':
            bh=.1;bw=.3; row=np.floor(Y/py/bh); xo=(X/px+(row%2)*bw/2); col=np.floor(xo/bw)%round(tw/bw); mort=((Y/py)%bh<.018)|(xo%bw<.018); rnd=np.random.default_rng(4).random((400,400)); v=rnd[row.astype(int)%400,col.astype(int)]; v2=rnd[(row.astype(int)+37)%400,col.astype(int)]
            C[:]=np.stack([128+34*(v-.5)+18*s*.4,70+26*(v-.5)+8*s*.4,54+22*(v-.5)+6*s*.4],-1); dk=v2>.93; C[dk]*=.62; C[mort]=[148,138,124]; H[mort]=-.03
            put(rect(-.86,.86,.72,FH-.42),-.02,[196,186,166]); put(rect(-.92,.92,.62,.76),.13,[202,193,174]); put(rect(-.95,.95,FH-.62,FH-.36),.05,[202,193,174]); window(-.68,.68,.76,FH-.62,.075,[226,222,212],.26,(0,),(1.62,))
        elif kind=='deco':
            C[:]=[206,192,164]; pier=abs(ux)>FW*.36; H[pier]=.22; put(rect(-FW*.36,FW*.36,0,.95),-.10,[176,160,132]); fl=(abs(((ux*3.2)%1)-.5)<.16)&(vy<.8)&(vy>.12)&~pier; H[fl]=.0; window(-FW*.31,FW*.31,.95,FH-.12,.06,[60,56,50],.34,(0,),(FH-.9,)); put(pier&(abs((abs(ux)-FW*.43))<.025),.14)
        elif kind=='stucco':
            C[:]=[236,233,226]; window(-.62,.62,.85,2.55,.08,[238,236,230],.22,(0,),(1.75,)); put(rect(-.78,.78,.74,.86),.10,[232,228,220]); put(rect(-.78,.78,2.55,2.72),.05,[232,228,220])
            for a in(-1,1): m=(ux*a>.66)&(ux*a<1.18)&(vy>.85)&(vy<2.55); put(m,.05+.02*np.sin(vy*62)[m],[86,116,120],.7)
        else:
            C[:]=[226,226,222]; Ro[:]=.45; w=np.sin(X/n*2*np.pi*32); H+=.05*np.sign(w)*abs(w)**.35; put(abs(Y/n-.5)<.004,.05,[190,190,186])
        g=G>.5; wall=~g; tex=.35 if kind in('glass','slate','shed') else 1; C[wall]*=(1+.035*tex*f+.045*tex*s)[wall][:,None]
        px2=.5*(px+py); hh=H*px2; soft=blur(hh,1.0); ao=np.clip(1-np.maximum(blur(hh,px*.10)-hh,0)*.09-np.maximum(blur(hh,px*.35)-hh,0)*.05,.28,1)
        # rain streaks under sills and ledges
        ledge=ss(.02,.09,H); drip=np.zeros((n,n)); acc=ledge.copy()
        for k in range(1,90,3): drip+=np.roll(ledge,k,0)*(1-k/90)/30
        st=np.clip(drip*(.5+.5*noise(n,1.2,9,20,300,1,.04)),0,1); C[wall]*=(1-.24*tex*st)[wall][:,None]; C*=(.45+.55*ao)[...,None]
        fine=(f*.10*tex if kind not in('glass','slate') else 0); N=normal(soft+fine*(wall),.55); save(C,'f_'+kind,80); save(N,'f_'+kind+'_n',82); save(np.stack([ao*255,np.where(wall,np.clip(Ro+.04*s*tex,.05,1),.05)*255,G*255],-1),'f_'+kind+'_m',78)
for a in sys.argv[1:]: globals()[a]()
