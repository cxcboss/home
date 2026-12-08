from playwright.sync_api import sync_playwright
from pathlib import Path
import os
import json
catalog=json.loads((Path(__file__).resolve().parents[1]/'data/catalog.json').read_text())['apps']
base=os.getenv('APP_CENTER_URL','http://127.0.0.1:8765/')
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,channel="chrome")
 for w,h,scheme in [(1440,900,'light'),(768,1024,'light'),(390,844,'dark'),(320,720,'light')]:
  page=b.new_page(viewport={'width':w,'height':h},color_scheme=scheme,device_scale_factor=1)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(base);page.wait_for_selector('.card')
  assert page.locator('.card').count()==len(catalog)
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),(w,page.evaluate('document.documentElement.scrollWidth'))
  assert page.locator('#featured h2').inner_text()=='剪辑蚁'
  page.screenshot(path=f'/tmp/cxc-home-{w}-{scheme}.png',full_page=True)
  page.get_by_role('button',name='Windows',exact=True).click()
  assert page.locator('.card').count()==sum('Windows' in a['platforms'] for a in catalog)
  page.locator('#searchInput').fill('搬运蚁');assert page.locator('.card').count()==1
  page.locator('#searchInput').fill('doesnotexist');assert page.locator('#empty').is_visible()
  page.locator('#searchInput').fill('');page.get_by_role('button',name='全部',exact=True).click()
  page.get_by_role('button',name='查看应用与下载').click();assert page.locator('#detail').is_visible()
  assert page.locator('#detailTitle').inner_text()=='剪辑蚁'
  assert page.locator('.history details').count()==len(next(a['releases'] for a in catalog if a['repo']=='antcut'))
  d=page.locator('.history details').nth(1);d.locator('summary').click();assert d.locator('a.primary').count()>=1
  assert 'https://github.com/cxcboss/antcut/releases/download/' in d.locator('a.primary').first.get_attribute('href')
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
  page.screenshot(path=f'/tmp/cxc-detail-{w}-{scheme}.png')
  page.get_by_role('button',name='关闭详情').click();assert not page.locator('#detail').is_visible()
  page.get_by_role('button',name='外观设置').click();page.get_by_role('button',name='深色',exact=True).click();assert page.locator('html').get_attribute('data-theme')=='dark'
  page.get_by_role('button',name='外观设置').click();page.get_by_role('button',name='跟随系统').click();assert page.locator('html').get_attribute('data-theme') is None
  page.goto(base+'#app=MacroRecorder');page.wait_for_selector('#detail[open]');assert page.locator('.shot-gallery img').count()==1
  assert not errors,errors
  print('PASS',w,h,scheme)
  page.close()
 b.close()
