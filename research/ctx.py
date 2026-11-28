import sys,re
s=open(sys.argv[1],encoding='utf-8',errors='replace').read()
w=int(sys.argv[3]); n=int(sys.argv[4])
for i,m in enumerate(re.finditer(sys.argv[2],s)):
    if i>=n: break
    print(f"@{m.start()}:", s[max(0,m.start()-w):m.end()+w].replace('\n',' ')); print('---')
