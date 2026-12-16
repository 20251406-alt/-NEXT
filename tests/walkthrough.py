from playwright.sync_api import sync_playwright
# After a Next production build: python tests/walkthrough.py 375 667
# Requires Python Playwright and chromium; also run 768 1024 and 1280 800.
import sys,os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True)
 p=b.new_page(viewport={'width':int(sys.argv[1]),'height':int(sys.argv[2])})
 p.set_default_timeout(5000)
 from pathlib import Path
 def serve(r):
  name=r.request.url.split('3445/')[-1].split('?')[0]
  f=Path('.next/server/app/index.html' if not name else '.next/'+name[6:] if name.startswith('_next/') else 'public/'+name)
  r.fulfill(path=f) if f.is_file() else r.abort()
 p.route('**/*',serve)
 p.route('**/api/hanil*',lambda r:r.fulfill(json={'date':r.request.url.split('=')[-1],'menus':{}}))
 writes=[]
 p.on('request',lambda r:writes.append(r.url) if r.method!='GET' else None)
 p.on('pageerror',lambda e:print(e))
 p.goto('http://127.0.0.1:3445')
 d=p.locator('dialog')
 def btn(t):return d.get_by_role('button',name=t,exact=True)
 assert not p.get_by_text("로그인",exact=True).count()
 p.locator('[data-first]').click()
 btn('주요 기능 전체 배우기').click()
 def run(seq):
  for s in seq.split():
   c=p.locator('.gd-coach')
   c.wait_for()
   a=s.split('=')
   t=p.locator('.gd-surface [data-tour="'+a[0]+'"]')
   p.wait_for_function('id=>{const el=document.querySelector(".gd-surface [data-tour="+id+"]"); if(!el)return false;const r=el.getBoundingClientRect(),s=document.querySelector(".gd-spot").getBoundingClientRect(),b=document.querySelector(".gd-coach").getBoundingClientRect();return Math.abs(r.y-s.y-5)<2&&Math.abs(r.x-s.x-5)<4&&r.y>=0&&r.bottom<=innerHeight&&(b.bottom<=r.y||b.top>=r.bottom)&&b.bottom<=innerHeight+1&&b.top>=0}',arg=a[0])
   print(s,flush=True)
   n=c.locator('small').inner_text()
   if a[0]=='plan점심':
    t.fill('1')
    p.wait_for_timeout(400)
    assert c.locator('small').inner_text()==n and not c.locator('footer button.go').count()
   if len(a)>1:t.fill(a[1])
   elif c.locator('footer button.go').count():c.locator('footer button.go').click()
   else:t.click()
   p.wait_for_function('n=>document.querySelector(".gd-coach small")?.innerText!==n',arg=n)
 try:
  run('내일 plan점심=320 점심결과 점심근거 plan저녁=0 저녁결과 history quick prepared=370 actual=350 waste=15 storeMeal saved back')
  btn('시작하기').click()
  assert not p.evaluate('Object.keys(localStorage).some(k=>k.includes("forecast")||k.includes("hanil-pilot"))')
  p.reload()
  p.locator('[data-first]').click()
  btn('주요 기능 전체 배우기').click()
  run('내일 plan점심=320 점심결과')
  btn('이전').click()
  run('점심결과')
  btn('건너뛰기').click()
  run('plan저녁=0')
  btn('종료').click()
  p.locator('[data-tour="오늘"]').click()
  assert p.locator('[data-tour="오늘"]').get_attribute("aria-pressed")=="true"
  p.locator('[data-tour="history"]').click()
  p.locator('[name=prepared]').fill("375")
  p.locator('[name=actual]').fill("340")
  p.locator('[data-tour=storeMeal]').click()
  p.reload()
  p.locator('[data-tour=history]').click()
  assert "340명 · 잔반 미측정" in p.locator('[data-tour=saved]').inner_text()
  assert not writes,writes
  print('PASS')
 except:
  print(d.locator('.gd-coach').inner_text(timeout=500))
  print(p.evaluate('''()=>[...document.querySelectorAll(".gd-coach,.gd-spot,.gd-surface [data-tour]")].map(x=>[x.dataset.tour||x.className,...["x","y","width","height"].map(k=>Math.round(x.getBoundingClientRect()[k]))])'''))
  raise
