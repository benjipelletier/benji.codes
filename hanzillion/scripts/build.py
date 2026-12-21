import json,re,math,sys
from pypinyin import pinyin,lazy_pinyin,Style
R='/home/user/dl/raw/'
jf={}
for line in open(R+'jieba.txt',encoding='utf-8'):
    p=line.split()
    if len(p)>=2: jf[p[0]]=max(jf.get(p[0],0),int(p[1]))
ci={d['ci'] for d in json.load(open(R+'ci.json'))}
idl=json.load(open(R+'idiom.json'));idi={d['word'] for d in idl}
han=re.compile(r'^[\u4e00-\u9fff]+$')
words={w for w in ci|idi if han.match(w)}|{w for w,f in jf.items() if f>=100 and han.match(w)}
chars={d['word'] for d in json.load(open(R+'word.json')) if len(d['word'])==1}
# char freq
cf={}
for w,f in jf.items():
    for c in set(w): cf[c]=cf.get(c,0)+f
# IDS
ids={}
for line in open(R+'ids.txt',encoding='utf-8'):
    if line.startswith('#') or line.startswith(';'): continue
    p=line.rstrip('\n').split('\t')
    if len(p)>=3: ids[p[1]]=re.sub(r'\[[^\]]*\]','',p[2])
def comps(c,seen=None):
    seen=seen or set()
    if c in seen: return set()
    seen.add(c);s=ids.get(c,c);out=set()
    for x in s:
        if x==c or x in '⿰⿱⿲⿳⿴⿵⿶⿷⿸⿹⿺⿻': continue
        out.add(x);out|=comps(x,seen)
    return out
def tiers_by_mass(pool,freq):
    s=sorted(pool,key=lambda w:-freq.get(w,0))
    m=[math.sqrt(freq.get(w,0)) for w in s];tot=sum(m) or 1
    cut=[.45,.70,.85,.94,1.01];out={};acc=0
    for w,x in zip(s,m):
        t=next(i for i,c in enumerate(cut) if acc/tot<c) if x>0 else 4
        out[w]=t;acc+=x
    caps=[.04,.12,.30,.55];n=len(s)
    for i,w in enumerate(s):
        r=i/n
        for t,c in enumerate(caps):
            if out[w]<=t and r>=c: out[w]=t+1
    return out
def py(w):return ' '.join(x[0] for x in pinyin(w,style=Style.TONE))
rounds=[]
def add(key,zh,pyh,en,kind,tiers,bone,note):
    assert bone in tiers,(key,bone)
    tiers=dict(tiers);tiers[bone]=5
    groups=[[w for w,t in tiers.items() if t==i] for i in range(6)]
    for g in groups: g.sort(key=lambda w:-(cf if kind=='char' else jf).get(w,0))
    rounds.append(dict(key=key,zh=zh,py=pyh,en=en,kind=kind,bone=bone,note=note,
        tiers=[','.join(g) for g in groups],pinyin={w:py(w) for g in groups for w in g}))
    print(key,[len(g) for g in groups],'| 纸:',groups[0][:12],'| 帛:',groups[1][:8],'| 竹简:',groups[2][:6],'| 石:',groups[3][:6],'| 青铜:',groups[4][:5],file=sys.stderr)
# 1 words with 心
p=[w for w in words if '心' in w and 2<=len(w)<=4]
add('心','带「心」的词','dài xīn de cí','Any word with 心 (heart) in it','word',tiers_by_mass(p,jf),'心猿意马','dictionary')
# 2 chars containing 木
def direct(c): return {x for x in ids.get(c,'') if x!=c}
p=[c for c in chars if c!='木' and ('木' in direct(c) or any(x in '林森朩' or ('木' in direct(x) and x in '林森杰呆床闲困') for x in direct(c)))]
add('木','含「木」的字','hán mù de zì','One character with 木 (tree) hidden inside it','char',tiers_by_mass(p,cf),'杳','components')
# 3 shi shi
p=[w for w in words if len(w)==2 and lazy_pinyin(w)==['shi','shi']]
add('shi','读作 shi shi 的词','dú zuò shi shi de cí','A two-character word read shi shi, in any tones','word',tiers_by_mass(p,jf),'誓师','pinyin')
# 4 measure word 条 (curated, tiers hand-set)
tiao=[['鱼','路','河','裤子','狗','新闻','消息','腿','命'],
['蛇','船','街','线','裙子','毛巾','短信','江','尾巴','绳子','龙','微博','建议','意见','规定','被子'],
['领带','围巾','项链','皮带','腰带','黄瓜','香烟','烟','胳膊','眉毛','理由','信息','评论','视频','牛仔裤','河流','道路','公路','铁路','胡同','虫','辫子','毛毯','床单','内裤','长江','黄河'],
['隧道','沟','小溪','裂缝','缝','管子','水管','电线','鞭子','链子','板凳','横幅','标语','航线','线路','曲线','直线','人命','经验','法律','口子','彩虹','缝隙','出路','门路','好消息'],
['弧线','鲸鱼','皱纹','伤疤','疤','舌头','枪','褥子','秋裤','光带','银河','狐狸尾巴','街道','小巷','巷子','河道','运河','溪流','瀑布','山脉','山脊','长城'],
['好汉']]
add('条','能用「条」来数的东西','néng yòng tiáo lái shǔ de dōngxi','Something you count with the measure word 条','word',{w:i for i,g in enumerate(tiao) for w in g},'好汉','curated sample')
# 5 hot pot (curated)
hp=[['肥牛','羊肉','毛肚','虾滑','土豆','豆腐','金针菇','牛肉','鸭肠','午餐肉'],
['黄喉','白菜','生菜','菠菜','香菇','蘑菇','鱼丸','牛肉丸','宽粉','粉丝','年糕','藕片','莲藕','娃娃菜','腐竹','冻豆腐','鸭血','虾','茼蒿','海带'],
['豆皮','千层肚','牛百叶','鹅肠','鱼片','鱿鱼','木耳','冬瓜','山药','玉米','方便面','面条','蟹棒','鹌鹑蛋','猪肉','火腿肠','鸡蛋','魔芋','豆芽','油条','酥肉','肥肠','血豆腐','笋','竹笋','豌豆尖','红薯','南瓜','鸡肉','羊肉卷','肥羊'],
['牛舌','腰片','鸡爪','凤爪','鸭掌','鸭舌','牛蛙','鳝鱼','黄鳝','鸭肠','猪脑','香菜','花菜','西兰花','莴笋','苕粉','贡菜','虾饺','蛋饺','鱼豆腐','撒尿牛丸','鱼皮','百叶','耗儿鱼','鲜毛肚','嫩牛肉'],
['猪蹄','鱼头','兔肉','兔腰','脆骨','鸡胗','黄辣丁','鹅肝','海参','鲍鱼','扇贝','生蚝','蛏子','茴香','折耳根','鱼泡','血旺','天梯','猪黄喉'],
['脑花']]
d={}
for i,g in enumerate(hp):
    for w in g: d.setdefault(w,i)
add('锅','涮火锅，你会下什么？','shuàn huǒguō, nǐ huì xià shénme?','Something you would cook in hot pot','word',d,'脑花','curated sample')
# 6 animal idioms
animals=set('马牛羊虎龙蛇鸡狗犬猪豕鼠兔猴猿鱼鸟鹤鹰燕雀鸦鸭鹅鹿狼狐熊豹狮蛙蝉蚁蜂蝶虫蚕鳖龟凤麟驴骡鹊鸿雁鹏鹦鹉蚌鹬蛟螳螂蜻蝗鸳鸯貂獐麋豺貉骥驹蛛蚓蝇鸠鸥鲸')
p=[w for w in idi if len(w)==4 and han.match(w) and any(c in animals for c in w)]
add('马','带动物的成语','dài dòngwù de chéngyǔ','A four-character idiom with an animal in it','word',tiers_by_mass(p,jf),'鹬蚌相争','idioms')
# 7 wildcard AABB
p=[w for w in words if len(w)==4 and w[0]==w[1] and w[2]==w[3] and w[0]!=w[2]]
add('叠','今日百变：AABB 叠词','jīnrì bǎibiàn: AABB diécí','Wildcard: an AABB word like 高高兴兴','word',tiers_by_mass(p,jf),'婆婆妈妈','dictionary')
# trad->simp
ts={}
for line in open(R+'TSCharacters.txt',encoding='utf-8'):
    if line.startswith('#'): continue
    p=line.rstrip('\n').split('\t')
    if len(p)>=2 and len(p[0])==1:
        s=p[1].split()[0]
        if s!=p[0]: ts[p[0]]=s
need=set(''.join(w for r in rounds for t in r['tiers'] for w in t.split(',')))
tsn={k:v for k,v in ts.items() if v in need}
out=dict(rounds=rounds,ts=''.join(k+v for k,v in tsn.items()))
s=json.dumps(out,ensure_ascii=False,separators=(',',':'))
open('/home/user/build/data.json','w').write(s);print(len(s.encode()),'bytes',file=sys.stderr)
