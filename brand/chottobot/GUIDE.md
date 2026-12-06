# ChottoBot logo: usage guide

## The idea
The hiragana ち, the first sound of ちょっと ("a little", "just a moment"), drawn as one even line. The dot in its
bowl is an eye, so the letter becomes a small face looking at you: a tutor that is Japanese at first glance and
friendly at second.

## Files
| Need | File |
|---|---|
| Symbol, master | `final/chottobot-symbol.svg` |
| Symbol under 32 px | `final/chottobot-symbol-small.svg` (thicker line, bigger eye) |
| Horizontal lockup, dark background | `final/chottobot-horizontal.svg` |
| Horizontal lockup, light background | `final/chottobot-horizontal-onlight.svg` |
| Stacked lockup, dark / light | `final/chottobot-stacked.svg` / `final/chottobot-stacked-onlight.svg` |
| Wordmark alone | `final/chottobot-wordmark.svg` |
| One colour | `final/chottobot-symbol-black.svg`, `kit/*-mono-a08672.svg`, `kit/chottobot-horizontal-black-1200.png`, `kit/chottobot-horizontal-white-1200.png` |
| Favicon, app and web icons | `kit/favicon.ico`, `kit/favicon.svg`, `kit/icon-192.png`, `kit/icon-512.png`, `kit/apple-touch-icon.png`, `kit/maskable-512.png`, `kit/site.webmanifest`, `kit/head-snippet.html` |
| Concepts that were not chosen | `concepts/` |

## Colour
| Role | HEX | RGB |
|---|---|---|
| Bronze (the mark) | `#a08672` | 160 134 114 |
| Ground | `#111111` | 17 17 17 |
| Ink (wordmark on dark) | `#f2f2f2` | 242 242 242 |

The bronze mark goes on the dark ground or on white. On any other colour, use the black or white one-colour version.

## Type
The wordmark is Geist SemiBold (SIL Open Font License), traced to paths and tracked -22 units. Rebuild it with
`python brand/chottobot/wordmark.py <Geist-SemiBold.ttf>`; never retype it in a live font.

## Clear space and minimum size
- Clear space on every side: the height of the ち's top bar to its crossing point (40 of the symbol's 256 units).
- Symbol: 16 px minimum. Below 32 px use `chottobot-symbol-small.svg`.
- Horizontal lockup: 96 px wide minimum. Stacked lockup: 64 px wide minimum.

## Don't
- Move, enlarge or drop the eye, or add a second one.
- Change the line weight within the mark, or mix the master and small-size weights.
- Stretch, rotate, outline or add shadows or gradients.
- Set the ち in a font: it is drawn, not typed.
