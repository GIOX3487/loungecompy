import numpy as np, wave, subprocess
SR=44100
def env(n,a=0.005,tau=0.3):
  t=np.arange(n)/SR; e=np.exp(-t/tau); att=np.minimum(1,t/a) if a>0 else 1; return e*att
def norm(x,db): x=x/np.max(np.abs(x)); return x*10**(db/20)
def save(name,x,db):
  x=norm(x,db); x=np.concatenate([x,np.zeros(int(0.03*SR))])
  w=wave.open(name+'.wav','w'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
  w.writeframes((x*32767).astype(np.int16).tobytes()); w.close()
  subprocess.run(['ffmpeg','-y','-loglevel','error','-i',name+'.wav','-ac','1','-b:a','96k',name+'.mp3'],check=True)
def bell(f,dur,tau):
  n=int(dur*SR); t=np.arange(n)/SR
  s=np.sin(2*np.pi*f*t)+0.35*np.sin(2*np.pi*2*f*t)*np.exp(-t/(tau*0.5))+0.12*np.sin(2*np.pi*2.76*f*t)*np.exp(-t/(tau*0.3))
  return s*env(n,0.004,tau)
def lowpass(x,a): 
  y=np.zeros_like(x); 
  for i in range(1,len(x)): y[i]=y[i-1]+a*(x[i]-y[i-1])
  return y
rng=np.random.default_rng(7)
# 1 chime: cabin "ding-dong"
n=int(1.6*SR); x=np.zeros(n); a=bell(932.3,1.1,0.42); b=bell(740.0,1.15,0.5)
x[:len(a)]+=a; o=int(0.42*SR); x[o:o+len(b)]+=b; save('chime',x,-9)
# 2 stamp: timbro
n=int(0.25*SR); t=np.arange(n)/SR; f=130*np.exp(-t*9)+55
thump=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/0.06)
noise=rng.standard_normal(n); paper=(noise-lowpass(noise,0.25))*np.exp(-t/0.018)
save('stamp',thump*1.0+paper*0.35,-7)
# 3 clink: brindisi
def glass(n):
  t=np.arange(n)/SR; s=0
  for f,amp,tau in [(2380,1,0.22),(3530,0.6,0.15),(5110,0.35,0.08),(6890,0.2,0.05)]: s=s+amp*np.sin(2*np.pi*f*t)*np.exp(-t/tau)
  return s*np.minimum(1,t/0.0008)
n=int(0.7*SR); x=np.zeros(n); g1=glass(int(0.6*SR)); x[:len(g1)]+=g1; o=int(0.075*SR); g2=glass(int(0.55*SR))*0.7; x[o:o+len(g2)]+=np.roll(g2,0); save('clink',x,-12)
# 4 whoosh: decollo leggero
n=int(0.75*SR); t=np.arange(n)/SR; noise=rng.standard_normal(n)
cut=0.02+0.18*np.sin(np.pi*t/0.75)**2
y=np.zeros(n)
for i in range(1,n): y[i]=y[i-1]+cut[i]*(noise[i]-y[i-1])
band=y-lowpass(y,0.01)
e=np.sin(np.pi*np.clip(t/0.75,0,1))**1.6
save('whoosh',band*e,-14)
# 5 tick: selezione
n=int(0.05*SR); t=np.arange(n)/SR
s=np.sin(2*np.pi*2100*t)*np.exp(-t/0.006)+0.4*(rng.standard_normal(n))*np.exp(-t/0.002)
save('tick',s,-16)
