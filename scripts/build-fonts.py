#!/usr/bin/env python3
"""
Build the two bundled fonts. Run again after adding or changing a page/panel title:

    npm i --no-save @fontsource/wdxl-lubrifont-sc @fontsource-variable/mona-sans
    pip install fonttools brotli
    python3 scripts/build-fonts.py

lean-display.woff2  WDXL Lubrifont SC, cut down to the characters used in titles.
                    A character that is missing simply falls back to the system font.
lean-figures.woff2  Mona Sans (weight 200-900, width 75-125), Latin and figures only.
Both are SIL Open Font License 1.1, see src/assets/fonts/OFL-*.txt.
"""
import glob, os, re, sys, tempfile
from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NM = os.environ.get('FONT_MODULES', os.path.join(ROOT, 'node_modules'))
OUT = os.path.join(ROOT, 'src/assets/fonts')

ALWAYS = '轻律今天昨明周一二三四五六日月年第站'

def rename(font, family):
    # The originals reserve their names, so a cut-down copy must not carry them
    for name_id, value in ((1, family), (2, 'Regular'), (4, family), (6, family.replace(' ', ''))):
        font['name'].setName(value, name_id, 3, 1, 0x409)

def title_chars():
    chars = set(ALWAYS)
    for path in glob.glob(os.path.join(ROOT, 'src/**/*.ts*'), recursive=True):
        src = open(path, encoding='utf-8').read()
        # <PanelTitle zh="...">, zh={`...`} or zh={cond ? '...' : '...'}, and the nav labels
        for m in re.finditer(r'(?:Title\b[^>]*?\bzh=|titleZh=)(?:"([^"]+)"|\{([^{}]+)\})', src, re.S):
            chars |= set(m.group(1) or m.group(2))
        for m in re.finditer(r"zh(?:Short)?: '([^']+)'", src) if path.endswith('i18n.ts') else []:
            chars |= set(m.group(1))
        # Modal titles and headings
        for m in re.finditer(r"\btitle=\{?(?:tr\([^,]+,\s*)?['\"`]([^'\"`]+)['\"`]", src):
            chars |= set(m.group(1))
        for m in re.finditer(r'<h[12]\b[^>]*font-display.*?</h[12]>', src, re.S):
            chars |= set(m.group(0))
        # Things to say when ordering
        for m in re.finditer(r"\bsay: \['([^']+)'", src):
            chars |= set(m.group(1))
        # { title: tr(locale, '...', '...') }, and the questions of the first minute
        for m in re.finditer(r"\btitle: [^\n]*", src):
            chars |= set(m.group(0))
        for m in re.finditer(r'const heads\b.*?\n  \};', src, re.S):
            chars |= set(m.group(0))
        # Headlines are assembled from these files
        if path.endswith(('lib/nextStep.ts', 'lib/roughDate.ts', 'lib/labels.ts', 'lib/posterExporter.ts', 'habits/DayWall.tsx', 'trends/WhatIf.tsx', 'trends/WeightTrend.tsx', 'trends/FoodTrend.tsx', 'habits/HabitsView.tsx', 'diary/FastingPanel.tsx', 'home/PhotoPanel.tsx', 'today/TodayView.tsx')):
            chars |= set(src)
    return {c for c in chars if '\u3000' <= c <= '\u9fff' or '\uff00' <= c <= '\uffef'}

def cut(font, text, features):
    o = subset.Options()
    o.layout_features = features
    o.name_IDs = [0, 13, 14]
    o.notdef_outline = True
    o.hinting = False
    s = subset.Subsetter(o)
    s.populate(text=text)
    s.subset(font)

def display():
    need = title_chars()
    tmp = tempfile.mkdtemp()
    parts, left = [], set(need)
    for f in sorted(glob.glob(os.path.join(NM, '@fontsource/wdxl-lubrifont-sc/files/*-normal.woff2'))):
        font = TTFont(f)
        have = left & {chr(c) for c in font.getBestCmap()}
        if not have:
            continue
        left -= have
        cut(font, ''.join(have), [])
        for t in ('GSUB', 'GPOS', 'GDEF', 'vhea', 'vmtx', 'VORG', 'BASE'):
            if t in font:
                del font[t]
        font.flavor = None
        p = os.path.join(tmp, f'{len(parts)}.ttf')
        font.save(p)
        parts.append(p)
    font = Merger().merge(parts) if len(parts) > 1 else TTFont(parts[0])
    rename(font, 'Lean Display')
    font.flavor = 'woff2'
    font.save(os.path.join(OUT, 'lean-display.woff2'))
    print(f'display: {len(need)} characters, {len(left)} not in the font: {"".join(sorted(left))}')

def figures():
    font = TTFont(os.path.join(NM, '@fontsource-variable/mona-sans/files/mona-sans-latin-wdth-normal.woff2'))
    text = ''.join(chr(c) for c in range(0x20, 0x7F)) + '·×÷±−–—‘’“”…°₂→←↑↓≈≥≤½'
    cut(font, text, ['kern', 'mark', 'ccmp'])
    rename(font, 'Lean Figures')
    font.flavor = 'woff2'
    font.save(os.path.join(OUT, 'lean-figures.woff2'))

os.makedirs(OUT, exist_ok=True)
display()
figures()
for f in sorted(os.listdir(OUT)):
    print(f, os.path.getsize(os.path.join(OUT, f)) // 1024, 'KB')
