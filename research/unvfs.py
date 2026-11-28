import json,sys,os,re
src,out=sys.argv[1],sys.argv[2]
s=open(src).read()
i=s.index('{',s.index('var scripts')); d,_=json.JSONDecoder().raw_decode(s[i:])
for k,v in d.items():
    if k.startswith('$'): continue
    p=os.path.join(out,k.replace('.','/')+('/__init__' if len(v)>2 and v[2] else '')+v[0])
    os.makedirs(os.path.dirname(p),exist_ok=True); open(p,'w').write(v[1])
    print(f"{len(v[1]):7d} {k}")
