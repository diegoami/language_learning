"""Build the public demo or a standalone private copy using only Python 3."""
import argparse, json, re, shutil, hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ['index.html','app.js','style.css','coast.svg','sync.js','sources.js']

def archive(path):
    blocks = re.split(r"(?m)^- ", path.read_text(encoding="utf-8-sig"))
    cards = []
    for i, block in enumerate(blocks[1:], 1):
        m = re.fullmatch(r"(.+?) — (.+?)\n  > UK: (.+?)\n  > EN: (.+?)\n  > Source: (.+)", block.strip())
        if not m:
            raise ValueError(f"Unrecognized entry {i}. No export written.")
        word, meaning, example, gloss, source = m.groups()
        target = re.search(r"\*\*(.+?)\*\*",example)
        cards.append(dict(id=hashlib.sha256(word.encode()).hexdigest()[:20], word=word,
                          meaning=meaning, example=example.replace('**',''),gloss=gloss,
                          target=target[1] if target else '',source=source))
    return dict(version=1,instance='archive-uk',decks=[dict(language='uk',name='Ukrainian',translation='en',cards=cards)])

def validate(data):
    def require(obj, keys):
        if not all(isinstance(obj.get(k),str) and obj[k].strip() for k in keys.split()):
            raise ValueError('Missing text field in '+keys)
    require(data,'instance')
    if data['version']!=1 or not data['decks']:
        raise ValueError('Expected v1 with at least one deck')
    pairs=set()
    for deck in data['decks']:
        require(deck,'name language translation')
        pair=deck['language'],deck['translation']
        if pair in pairs or not deck['cards']:
            raise ValueError('Duplicate language pair or empty deck')
        pairs.add(pair)
        ids=set()
        for c in deck['cards']:
            require(c,'id word meaning source example')
            if c['id'] in ids or not all(isinstance(c.get(k,''),str) for k in ('target','gloss','reading')):
                raise ValueError('Duplicate ID or invalid optional field')
            ids.add(c['id'])

def build():
    p=argparse.ArgumentParser(description=__doc__)
    source=p.add_mutually_exclusive_group(required=True)
    source.add_argument('--demo',action='store_true')
    source.add_argument('--summary',type=Path)
    source.add_argument('--json',type=Path)
    p.add_argument('--out',type=Path)
    args=p.parse_args()
    if args.demo:
        data=json.loads((ROOT/'data/demo.json').read_text(encoding='utf8'))
        out=ROOT/'docs'
    else:
        if not args.out or args.out.resolve().is_relative_to(ROOT):
            p.error('Choose a new --out folder outside the framework for personal data')
        data=archive(args.summary) if args.summary else json.loads(args.json.read_text(encoding='utf8'))
        if data['instance']=='demo':
            p.error('Choose a unique instance name for your personal library')
        out=args.out
    validate(data)
    if not args.demo:
        out.mkdir(parents=True,exist_ok=False)
        for f in ASSETS:
            shutil.copyfile(ROOT/'docs'/f,out/f)
    (out/'deck.js').write_text('const DATA = '+json.dumps(data,ensure_ascii=False,indent=2)+';\n',encoding='utf8')
    print(sum(len(d['cards']) for d in data['decks']), 'cards built')

if __name__=='__main__':
    build()
