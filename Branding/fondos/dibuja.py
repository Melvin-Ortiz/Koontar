# dibuja.py <carpeta> <inicio|patrimonio|base>: fondos de las tarjetas. Cada capa es periódica en x: al correr no se le ve la costura.
import numpy as np, sys, os
from PIL import Image, ImageFilter
O=sys.argv[1]; os.makedirs(O,exist_ok=True)
W,H,S=1440,720,2; w,h=W*S,H*S
X,Y=np.meshgrid((np.arange(w)+.5)/w,(np.arange(h)+.5)/h); X=X.astype('f4');Y=Y.astype('f4'); P=2*np.pi
hx=lambda c:np.array([int(c[i:i+2],16)/255 for i in(1,3,5)],'f4')
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
mix=lambda a,b,t:a*(1-t[...,None])+b*t[...,None]
def sobre(c,a,c2,a2): # c2 encima, sin premultiplicar
    A=a2+a*(1-a2); C=(c2*a2[...,None]+c*(a*(1-a2))[...,None])/np.maximum(A,1e-5)[...,None]; return C,A
def guarda(n,c,a,q=82,aq=88):
    a=np.clip(a,0,1); pre=np.dstack([np.clip(c,0,1)*a[...,None],a]); pre=pre.reshape(H,S,W,S,4).mean((1,3)); A=pre[...,3:]; C=pre[...,:3]/np.maximum(A,1e-4)
    im=(np.dstack([C,A])*255).round().clip(0,255).astype('u1')
    Image.fromarray(im,'RGBA').save(f'{O}/{n}.webp',quality=q,alpha_quality=aq,method=6); print(n,os.path.getsize(f'{O}/{n}.webp')//1024,'KB')
nada=lambda:(np.zeros((h,w,3),'f4'),np.zeros((h,w),'f4'))

def cinta(C,A,c,an,fr,at,bk,op,hilo=90,fase=0.):
    """Una cinta de raso que se tuerce: por delante un color y por detrás otro."""
    an=np.where(np.abs(an)<.004,.004*np.sign(an+1e-9),an); s=(Y-c)/np.abs(an); px=1/(h*np.abs(an))
    a=ss(1+px,1-px,np.abs(s)); cara=ss(-.01,.01,an)
    base=at*(1-cara[...,None])+bk*cara[...,None]
    pliegue=.5+.5*np.sin(P*(X*2+fase)+s*1.5)
    brillo=np.exp(-((s-.55*np.sin(P*(X+fase)))/.34)**2)
    luz=.42+.32*pliegue+.75*brillo*(.35+.65*pliegue)
    luz=luz*(1+.05*np.sin(s*hilo))
    col=base*luz[...,None]+(fr*(brillo**3*.30)[...,None])
    canto=np.exp(-((1-np.abs(s))*np.abs(an)*h/2.2)**2)
    col=col+fr*(canto*.35)[...,None]
    # sombra que la cinta deja sobre la de atrás
    d=(Y-(c+np.abs(an))); som=np.where(d>0,np.exp(-(d/.05)**2),0)*.35
    C,A=sobre(C,A,np.zeros(3,'f4')+C*0,som*A)
    return sobre(C,A,col,a*op)

def inicio():
    az,cel,hi,no=hx('#0B4BE0'),hx('#1FB4F0'),hx('#A6F1FF'),hx('#0A2A9C')
    C,A=nada()
    c=.60+.13*np.sin(P*X+.4)+.05*np.sin(P*2*X+2.1); C,A=cinta(C,A,c,.20*np.cos(P*X+1.0),hi,no,az,np.float32(.9),fase=.15)
    C,A=cinta(C,A,.34+.10*np.sin(P*X+2.6)+.04*np.sin(P*3*X),.085*np.cos(P*X+2.9),hi,no,az,np.float32(.6),fase=.6)
    guarda('inicio-1',C,A)
    C,A=nada()
    c=.66+.17*np.sin(P*X+3.5)+.04*np.sin(P*2*X+.7); C,A=cinta(C,A,c,.13*np.cos(P*X+3.9),hi,az,cel,np.float32(.92),70,fase=.4)
    guarda('inicio-2',C,A)

def patrimonio():
    v,t,hi,az=hx('#1E9E83'),hx('#0F7C8A'),hx('#8DFFD9'),hx('#1C7FB0')
    def lomas(n,L):
        C,A=nada()
        for (b,am,f,am2,f2,cl,op,cae) in L:
            r=b-am*np.sin(P*X+f)-am2*np.sin(P*2*X+f2)-.012*np.sin(P*5*X+f*3)
            d=Y-r; pend=np.gradient(r[0])*w; luzx=np.clip(.70-.42*pend/1.4,0.42,1.12)[None,:]
            a=ss(-.6/h,.6/h,d)*op
            col=cl*(.34+.86*np.exp(-d/cae))[...,None]*luzx[...,None]
            curvas=np.zeros_like(d)
            for k in range(1,9): # curvas de nivel que se abren al bajar
                z=(d-(k*.022*(1+.12*k)*(1+.45*np.sin(P*X+f+1.2))))*h; curvas+=np.exp(-(z/1.1)**2)*(.17/k**.5)
            fil=np.exp(-(d*h/1.7)**2)*.75+np.exp(-(np.maximum(d,0)*h/22))*.16*(d>0)
            col=col+hi*((curvas+fil)*luzx)[...,None]
            C,A=sobre(C,A,col,np.clip(a,0,1))
        guarda(n,C,A)
    lomas('patrimonio-1',[(.40,.10,.3,.045,1.1,az,.62,.20),(.56,.11,2.4,.04,.2,t,.85,.18)])
    lomas('patrimonio-2',[(.68,.12,4.2,.045,2.2,v,.93,.15),(.90,.085,1.2,.04,3.6,t,.95,.14)])

def base():
    def malla(n,c,an,N,col,hi,op):
        s=(Y-c)/an; g=np.abs(((s*N/2)%1)-.5); px=N/2/(h*np.abs(an))
        lin=np.exp(-((.5-g)/(px*1.15))**2); den=np.minimum(1,1/(px*3.2))
        env=ss(1.0,.72,np.abs(s)); luz=.42+.58*np.sin(P*X*2+s*2.2+1)**2; br=np.exp(-((s-.5*np.sin(P*X+.8))/.3)**2)
        a=env*(lin*(.30+.55*br)*den+.10*luz+.17*br)*op
        C=mix(col*.6+hi*.4,hi,np.clip(br*.8,0,1)); guarda(n,C,a,45,72)
    a,l,hi=hx('#5B7BE8'),hx('#8C86E8'),hx('#D5E2FF')
    malla('base-1',.56+.15*np.sin(P*X+.6)+.05*np.sin(P*2*X+1.9),.10+.24*(.5+.5*np.sin(P*X+2.2)),44,a,hi,1.)
    malla('base-2',.52+.16*np.sin(P*X+3.4)+.05*np.sin(P*2*X+.3),.09+.20*(.5+.5*np.sin(P*X+5.0)),34,l,hi,.95)
{'inicio':inicio,'patrimonio':patrimonio,'base':base}[sys.argv[2]]()
