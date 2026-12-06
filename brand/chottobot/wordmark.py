"""Traces "ChottoBot" from Geist SemiBold (SIL Open Font License) into one SVG path for the wordmark.
Usage: python brand/chottobot/wordmark.py <Geist-SemiBold.ttf>"""
import json, sys, pathlib
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

font = TTFont(sys.argv[1])
gs, cmap, hmtx = font.getGlyphSet(), font.getBestCmap(), font['hmtx']
track = -22  # a touch tighter than text setting, as display type wants
x, pen = 0, SVGPathPen(gs)
for ch in 'ChottoBot':
    name = cmap[ord(ch)]
    gs[name].draw(TransformPen(pen, (1, 0, 0, -1, x, 0)))
    x += hmtx[name][0] + track
out = pathlib.Path(__file__).parent / 'final' / 'chottobot-wordmark-path.json'
out.write_text(json.dumps({'d': pen.getCommands(), 'width': x - track, 'upm': font['head'].unitsPerEm}))
print('width', x - track)
