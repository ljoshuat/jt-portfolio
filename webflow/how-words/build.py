"""Builds the Services "How I Work" word artwork (outlines come from the site's own Druk Wide Bold)
   usage: build.py druk.woff2 neue.woff2 -> design.svg build.svg launch.svg how-words.css preview.html"""
import sys,base64,json
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
druk,neue=sys.argv[1:3]
f=TTFont(druk);gs=f.getGlyphSet();cm=f.getBestCmap();CAP=744
# hand kerning in font units (1000/em), set by eye at display size: gap after each letter
KERN={'DESIGN':[3,10,4,0,-7],'BUILD':[2,-4,-12,-3],'LAUNCH':[62,-58,-4,0,2]}
def n(v): return ('%.0f'%v)
def word(w):
    out=[];x=0;L0=None
    for i,c in enumerate(w):
        g=gs[cm[ord(c)]];p=DecomposingRecordingPen(gs);g.draw(p)
        d='';pts=[];cur=None;segs=[]
        T=lambda q:(q[0]+x,CAP-q[1])
        for op,a in p.value:
            if op=='moveTo': cur=T(a[0]);d+='M%s %s'%tuple(map(n,cur));pts.append(cur)
            elif op=='lineTo': cur=T(a[0]);d+='L%s %s'%tuple(map(n,cur));pts.append(cur)
            elif op=='qCurveTo':
                q=[T(b) for b in a]
                for j in range(len(q)-1):
                    c0=q[j];e=q[j+1] if j==len(q)-2 else ((q[j][0]+q[j+1][0])/2,(q[j][1]+q[j+1][1])/2)
                    d+='Q%s %s %s %s'%tuple(map(n,(*c0,*e)))
                    cur=e
                pts.append(cur);segs.append(q)
            elif op=='closePath': d+='Z'
        out.append(dict(c=c,d=d,pts=list(dict.fromkeys((round(a),round(b)) for a,b in pts)),segs=segs));x+=g.width+(KERN[w][i] if i<len(w)-1 else 0)
    # trim side bearings so the word sits hard on both margins
    xs=[p[0] for l in out for p in l['pts']]
    return out,min(xs),max(xs)
def svg(cls,x0,x1,body,pad=0):
    return '<svg class="svc-w %s" viewBox="%d %d %d %d" aria-hidden="true" focusable="false">%s</svg>'%(cls,x0,-pad,x1-x0,CAP+2*pad,body)
# DESIGN: vector outline, every real anchor point, one live curve with its handles
L,x0,x1=word('DESIGN');b=''
for i,l in enumerate(L):
    a=''.join('M%d %dh.01'%p for p in l['pts'])
    b+='<g style="--i:%d"><path class="w-line" pathLength="1" d="%s"/><path class="w-pt" d="%s"/><path class="w-pt-in" d="%s"/></g>'%(i,l['d'],a,a)
b+='@@H@@'
design=(L,x0,x1,b)
# BUILD: the same outline, faint, filled in course by course
L,bx0,bx1=word('BUILD');C=5;S=10;h=(CAP-S*(C-1))/C
defs='<defs>'+''.join('<clipPath id="svcw-c%d"><rect x="%d" y="%.1f" width="%d" height="%.1f"/></clipPath>'%(k,bx0-5,CAP-(k+1)*h-k*S-(20 if k==C-1 else 0),bx1-bx0+10,h+(20 if k in(0,C-1) else 0)) for k in range(C))
defs+=''.join('<path id="svcw-b%d" d="%s"/>'%(i,l['d']) for i,l in enumerate(L))+'</defs>'
b2=defs+''.join('<use class="w-plan" href="#svcw-b%d"/>'%i for i in range(5))
for k in range(C):
    for i in range(5):
        b2+='<g class="w-brick" style="--k:%d"><g clip-path="url(#svcw-c%d)"><use href="#svcw-b%d"/></g></g>'%(k*5+(i if k%2==0 else 4-i),k,i)
build=svg('is-build',bx0,bx1,b2)
L,lx0,lx1=word('LAUNCH')
launch=svg('is-launch',lx0,lx1,'<path class="w-go" d="%s"/>'%''.join(l['d'] for l in L))
# live curve: the top of the G, with horizontal handles
G=design[0][4];ty=min(p[1] for p in G['pts']);e=[p for p in G['pts'] if abs(p[1]-ty)<2]
hx,hy,R=sum(p[0] for p in e)/len(e),ty,330
H='<g class="w-hand"><path class="w-hl" d="M%d %dH%d"/><path class="w-hd" d="M%d %dh.01M%d %dh.01"/><path class="w-pt" d="M%d %dh.01"/></g>'%(hx-R,hy,hx+R,hx-R,hy,hx+R,hy,hx,hy)
des=svg('is-design',design[1],design[2],design[3].replace('@@H@@',H))
css=open('how-words.css').read()
open('design.svg.html','w').write(des);open('build.svg.html','w').write(build);open('launch.svg.html','w').write(launch)
CDN='https://cdn.prod.website-files.com/6ac66533162bac8c8f01fb1b/'
ICONS=[CDN+'6ac66533162bac8c8f01fc35_design-icon-theme-test.json',CDN+'6ac66533162bac8c8f01fc3b_development-icon-theme.json','https://cdn.jsdelivr.net/gh/ljoshuat/jt-portfolio@2f149b2edf8758357a7ed623732b29a6aca9705e/assets/lottie/launch-icon-hit.json']
copy=[('Design',des,"We start with the idea. I dig into your goals, sketch a few directions and land on one we're both excited about before anything gets polished."),('Build',build,"Then I make it real, in code, in print files or on set. You see progress as it happens, not just a big reveal at the end."),('Launch',launch,"We ship it clean and on time. After launch I stick around to tune it, measure it and help it grow.")]
sec='<div class="svc-words">'+''.join('<div class="svc-word"><h3 class="svc-word-name">%s</h3><div class="svc-word-art">%s</div><div class="svc-word-row"><div class="svc-step-icon svc-word-icon" data-svc-lottie="%s"></div><p class="hero-p svc-word-copy">%s</p></div></div>'%(n,a,u,t) for (n,a,t),u in zip(copy,ICONS))+'</div>'
open('section.html','w').write(sec)
ff=''.join('@font-face{font-family:"%s";font-weight:%s;src:url(data:font/woff2;base64,%s)}'%(a,w,base64.b64encode(open(p,'rb').read()).decode()) for a,w,p in(('Druk Wide Web',700,druk),('Ppneuemontreal',400,neue)))
open('preview.html','w').write(open('preview.tpl.html').read().replace('/*FONTS*/',ff).replace('/*CSS*/',css).replace('<!--SEC-->',sec).replace('/*PLAYER*/',open('svcicon.js').read()).replace('/*ICONS*/','window.jtIconData='+json.dumps(dict(zip(ICONS,[json.load(open('icons/%s.json'%n)) for n in('design','build','launch')])))))
print(len(des),len(build),len(launch),len(css), hx,hy)
