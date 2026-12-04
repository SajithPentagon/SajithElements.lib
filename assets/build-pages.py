"""Rebuild assets/pages.js (read by index.html) from assets/pages.json.

pages.json is the list you edit: one entry per page, in display order.
  slug      folder-style id; the card image is assets/thumbs/<slug>.webp (960x600 screenshot)
  href      path to the page, relative to index.html, e.g. my_works/<folder>/<page>.html
  title     card title
  desc      one line under the title
  category  small label on the right
  tags      filter groups: any of "3d", "scroll", "cursor", "landing"
  isNew     true shows a "New" badge
  preview   false = screenshot only, no live preview on hover (use for very heavy pages)
  autoscroll  how the live preview moves by itself: leave out = scrolls the page down slowly,
            false = don't (pages that already move on their own), "wheel" = sends mouse-wheel
            input instead (pages that drive a 3D scene from the wheel and don't really scroll)
  prompt    text the "Copy prompt" button copies (rebuilds the page's signature element)

The index can't read .json files when opened straight from disk, so run this after editing:
    python assets/build-pages.py

It also adds a small auto-scroll script just before </body> of every listed page (once; it is
marked "saj-preview-autoscroll"). Browsers don't let the index scroll a page opened from disk
inside its preview box, so the page scrolls itself when the index asks. Opened on its own,
the page ignores the script.
"""
import json, pathlib

MARK = b"saj-preview-autoscroll"
AUTOSCROLL = b"""<!-- saj-preview-autoscroll: only active inside the library's hover preview (added by assets/build-pages.py) -->
<script>(function(){if(window.parent===window)return;var on=0,raf=0,pos=0,last=0,hold=0,se=function(){return document.scrollingElement||document.documentElement};
function stop(){on=0;cancelAnimationFrame(raf)}
function go(y){scrollTo({top:y,behavior:'instant'})}
function tick(t){if(!on)return;var s=se(),max=s.scrollHeight-innerHeight,dt=last?Math.min(50,t-last):16;last=t;
if(max<8){raf=requestAnimationFrame(tick);return}
if(Math.abs(s.scrollTop-pos)>40&&!hold){pos=s.scrollTop}
if(hold>0){hold-=dt;if(hold<=0&&pos>=max){pos=0;go(0);hold=900}}
else{pos=Math.min(max,pos+Math.max(140,Math.min(650,max/14))*dt/1000);go(pos);if(pos>=max)hold=1600}
raf=requestAnimationFrame(tick)}
function wtick(t){if(!on)return;var dt=last?Math.min(50,t-last):16;last=t;
if(hold>0)hold-=dt;else dispatchEvent(new WheelEvent('wheel',{deltaY:260*dt/1000,bubbles:true}));raf=requestAnimationFrame(wtick)}
addEventListener('message',function(e){var d=e.data;if(!d||d.saj!=='autoscroll')return;stop();if(!d.on)return;
on=1;last=0;hold=d.delay||0;pos=se().scrollTop;raf=requestAnimationFrame(d.mode==='wheel'?wtick:tick)});
['wheel','pointerdown','touchstart','keydown'].forEach(function(n){addEventListener(n,function(e){if(e.isTrusted)stop()},{passive:true,capture:true})})})();</script>
"""


def add_autoscroll(page):
    """Add the script before </body>, or swap an older copy for the current one."""
    data = page.read_bytes()
    nl = b"\r\n" if b"\r\n" in data else b"\n"
    snippet = AUTOSCROLL.replace(b"\n", nl)
    if MARK in data:
        start = data.rfind(b"<!-- " + MARK)
        end = data.find(b"</script>", start) + len(b"</script>")
        end += len(nl) if data[end:end + len(nl)] == nl else 0
        if start < 0 or data[start:end] == snippet:
            return False
        page.write_bytes(data[:start] + snippet + data[end:])
        return True
    at = data.lower().rfind(b"</body>")
    page.write_bytes(data[:at] + snippet + data[at:] if at >= 0 else data + nl + snippet)
    return True

here = pathlib.Path(__file__).parent
pages = json.loads((here / "pages.json").read_text(encoding="utf8"))
need = {"slug", "href", "title", "desc", "category", "tags", "prompt"}
for p in pages:
    missing = need - p.keys()
    if missing:
        raise SystemExit(f"{p.get('slug', '?')}: missing {sorted(missing)}")
    page = here.parent / p["href"]
    if not page.exists():
        print(f"warning: {p['slug']}: page not found at {p['href']}")
    elif add_autoscroll(page):
        print(f"{p['slug']}: preview auto-scroll added")
    if not (here / "thumbs" / f"{p['slug']}.webp").exists():
        print(f"warning: {p['slug']}: no thumbnail at assets/thumbs/{p['slug']}.webp")
(here / "pages.js").write_text(
    "/* Generated from pages.json by build-pages.py, edit pages.json instead. */\n"
    "window.SAJ_PAGES = " + json.dumps(pages, ensure_ascii=False, separators=(",", ":")) + ";\n",
    encoding="utf8")
print(f"pages.js written: {len(pages)} pages")
