"""画面に出る字だけを抜き出して、Shippori Mincho (OFL) の小さな書体を作る。

    npm pack @fontsource/shippori-mincho && tar xzf fontsource-*.tgz
    pip install fonttools brotli
    python3 tools/fonts.py <展開した package の場所>

文言を増やしたら作り直す。足りない字は端末の明朝で補われる。
"""

import re
import sys
import tempfile
from pathlib import Path

from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

web = Path(__file__).resolve().parent.parent
src = Path(sys.argv[1])
text = "".join(p.read_text("utf8") for p in [web / "index.html", *(web / "src").rglob("*.js")])
want = {ord(c) for c in text if ord(c) > 32} | set(range(33, 127)) | {ord(c) for c in " 　、。「」…—・!?0123456789"}
for w in (500, 700):
    with tempfile.TemporaryDirectory() as d:
        parts, seen = [], set()
        files = sorted((src / "files").glob(f"shippori-mincho-*-{w}-normal*.woff2"), key=lambda p: p.stat().st_size)
        for f in files:
            t = TTFont(f)
            hit = (set(t.getBestCmap()) & want) - seen
            if not hit:
                continue
            seen |= hit
            o = subset.Options()
            o.layout_features = []
            o.drop_tables += ["GSUB", "GPOS", "GDEF", "BASE", "VORG", "STAT", "DSIG", "gasp", "meta"]
            s = subset.Subsetter(o)
            s.populate(unicodes=hit)
            s.subset(t)
            t.flavor = None
            q = f"{d}/{len(parts)}.ttf"
            t.save(q)
            parts.append(q)
        font = Merger().merge(parts)
        font.flavor = "woff2"
        out = web / "src/fonts" / f"mincho-{w}.woff2"
        font.save(out)
        miss = "".join(chr(c) for c in sorted(want - seen) if c > 0x3000)
        print(w, len(seen), "字", out.stat().st_size // 1024, "KB", "無い字:", miss)
