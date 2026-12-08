from playwright.sync_api import sync_playwright
from pathlib import Path
import json,os
catalog=json.loads((Path(__file__).resolve().parents[1]/'data/catalog.json').read_text())['apps']
base=os.getenv('APP_CENTER_URL','http://127.0.0.1:8765/')
num_versions=sum(len(a['releases']) for a in catalog)
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,channel="chrome")
 for w,h,scheme in [(1440,900,'light'),(768,1024,'light'),(390,844,'dark'),(320,720,'light')]:
  page=b.new_page(viewport={'width':w,'height':h},color_scheme=scheme,device_scale_factor=1)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(base);page.wait_for_selector('.card')
  assert page.locator('.card').count()==len(catalog)
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
  assert page.locator('.card img').count()==sum(bool(a['icon']) for a in catalog)
  page.wait_for_function("Array.from(document.querySelectorAll('.card img')).every(i=>i.complete&&i.naturalWidth>0)")
  assert not page.locator('footer').count()
  assert not page.locator('#featured').count()
  page.screenshot(path=f'/tmp/cxc-directory-{w}-{scheme}.png')
  page.get_by_role('button',name='影音创作',exact=True).click()
  assert page.locator('.card').count()==sum(a['category']=='影音创作' for a in catalog)
  page.locator('#searchInput').fill('搬运蚁');assert page.locator('.card').count()==1
  page.locator('#searchInput').fill('doesnotexist');assert page.locator('#empty').is_visible()
  page.locator('#searchInput').fill('');page.get_by_role('button',name='全部',exact=True).click()
  page.get_by_role('button',name='剪辑蚁 获取').click()
  assert page.locator('#detail').is_visible()
  assert page.locator('#detailTitle').inner_text()=='剪辑蚁'
  assert page.locator('.history details').count()==len(next(a['releases'] for a in catalog if a['repo']=='antcut'))
  d=page.locator('.history details').nth(1);d.locator('summary').click();d.locator('.history-content').wait_for()
  assert 'https://github.com/cxcboss/antcut/releases/download/' in d.locator('a.primary').first.get_attribute('href')
  page.get_by_role('button',name='关闭详情').click();assert not page.locator('#detail').is_visible()
  page.get_by_role('tab',name='更新',exact=True).click()
  assert page.locator('#updatesPage').is_visible() and not page.locator('#appsPage').is_visible()
  assert page.locator('.release-event').count()==num_versions
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
  first=page.locator('.release-event').first
  first.locator('summary').click();first.locator('.event-content').wait_for();assert first.locator('.notes').is_visible() and first.locator('a.primary').count()>=1
  page.screenshot(path=f'/tmp/cxc-timeline-{w}-{scheme}.png')
  page.locator('#appFilter').select_option('antcut');assert page.locator('.release-event').count()==len(next(a['releases'] for a in catalog if a['repo']=='antcut'))
  page.locator('#updatesSearch').fill('v0.7.3');assert page.locator('.release-event').count()>=1
  page.get_by_role('tab',name='应用',exact=True).click();assert page.locator('#appsPage').is_visible()
  page.get_by_role('button',name='外观设置').click();page.get_by_role('button',name='深色',exact=True).click();assert page.locator('html').get_attribute('data-theme')=='dark'
  page.get_by_role('button',name='外观设置').click();page.get_by_role('button',name='跟随系统').click();assert page.locator('html').get_attribute('data-theme') is None
  page.goto(base+'#app=MacroRecorder');page.wait_for_selector('#detail[open]');assert page.locator('.shot-gallery img').count()==1
  assert not errors,errors
  print('PASS',w,h,scheme)
  page.close()
 b.close()
