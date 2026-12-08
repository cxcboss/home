from playwright.sync_api import sync_playwright,expect
from pathlib import Path
import json,os,subprocess
root=Path(__file__).resolve().parents[1]
base=os.getenv('APP_CENTER_URL','http://127.0.0.1:8765/')
catalog=json.loads(subprocess.check_output(['curl','-fsSL','--max-time','15',base.rstrip('/')+'/data/catalog.json']))['apps']
i18n=json.loads((root/'data/i18n.json').read_text())
num_versions=sum(len(a['releases']) for a in catalog)
def test_ui(browser,w,h,scheme,locale,platform,arch):
 page=browser.new_page(viewport={'width':w,'height':h},color_scheme=scheme,device_scale_factor=1,locale=locale)
 page.add_init_script(f"""
Object.defineProperty(navigator,'userAgentData',{{value:{{platform:{json.dumps(platform)},getHighEntropyValues:async()=>({{architecture:{json.dumps(arch)},bitness:'64'}})}}}})
Object.defineProperty(navigator,'languages',{{value:[{json.dumps(locale)}]}});Object.defineProperty(navigator,'maxTouchPoints',{{value:0}});
""")
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(base);page.wait_for_selector('.card')
 lang='zh-CN' if locale.startswith('zh') else locale.split('-')[0]
 localeData=i18n[lang]
 assert page.locator('html').get_attribute('lang')==lang
 assert page.locator('#appsTab span').inner_text()==localeData['apps']
 assert page.locator('#updatesTab span').inner_text()==localeData['updates']
 assert page.locator('.card').count()==len(catalog)
 assert page.locator('.card-description').count()==len(catalog)
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 assert page.locator('.card img').count()==sum(bool(a['icon']) for a in catalog)
 page.wait_for_function("Array.from(document.querySelectorAll('.card img')).every(i=>i.complete&&i.naturalWidth>0)")
 assert not page.locator('footer,#featured,.theme-btn,.card .pill').count()
 assert page.locator('.card').first.evaluate("e=>e.tagName==='BUTTON'")
 if w<=720:
  assert page.locator('.topbar').evaluate('e=>{const r=e.getBoundingClientRect();return innerHeight-r.bottom>=5&&innerHeight-r.bottom<45&&r.left>5&&r.right<innerWidth-5}')
  assert not page.locator('.topbar .mobile-search-button').count()
  assert page.locator('#appSearchToggle').bounding_box()['y']<90
  page.locator('#appSearchToggle').click();expect(page.locator('#appSearchInput')).to_be_visible()
 else:
  assert page.locator('.topbar').evaluate('e=>e.getBoundingClientRect().top===0')
  expect(page.locator('#searchInput')).to_be_visible()
 search=page.locator('#appSearchInput' if w<=720 else '#searchInput')
 search.fill('AntBot')
 expect(page.locator('.card')).to_have_count(1)
 search.fill('no-match-000');expect(page.locator('#empty')).to_be_visible()
 page.locator('#appSearchField .mobile-clear' if w<=720 else '#clearSearch').click();expect(page.locator('.card')).to_have_count(len(catalog))
 if w<=720:page.locator('#appSearchToggle').click()
 page.get_by_role('button',name='Windows',exact=True).click()
 expect(page.locator('.card')).to_have_count(sum('Windows' in a['platforms'] for a in catalog))
 page.get_by_role('button',name=localeData['all'],exact=True).click()
 name=localeData.get('appMeta',{}).get('antcut',{}).get('name','剪辑蚁')
 page.locator('.card').filter(has_text=name).first.click()
 expect(page.locator('#detail')).to_be_visible()
 assert page.locator('#detailTitle').inner_text()==name
 if platform=='macOS' and arch=='arm' or platform=='Windows' and arch=='x86':
  assert page.locator('.download-row.recommended').count()==1
  assert page.locator('.download-row.recommended .platform-label').inner_text().startswith(platform)
 elif platform=='macOS' and arch=='x86':
  assert page.locator('.download-row.recommended').count()==0
 d=page.locator('.history details').nth(1);d.locator('summary').click();d.locator('.history-content').wait_for()
 assert 'https://github.com/cxcboss/antcut/releases/download/' in d.locator('a.primary').first.get_attribute('href')
 page.screenshot(path=f'/tmp/cxc-final-detail-{w}-{lang}.png')
 page.locator('#closeDetail').click();expect(page.locator('#detail')).not_to_be_visible()
 page.screenshot(path=f'/tmp/cxc-final-directory-{w}-{lang}.png')
 page.locator('#updatesTab').click();expect(page.locator('#updatesPage')).to_be_visible()
 assert not page.locator('#appsPage').is_visible()
 expect(page.locator('.release-event')).to_have_count(num_versions)
 assert page.locator('.release-event .event-preview').count()==num_versions
 assert page.locator('#monthRail .month-chip').count()>1
 first=page.locator('.release-event').first
 first.locator('summary').click();expect(first.locator('.notes')).to_be_visible()
 assert first.locator('.notes').inner_text()
 first.locator('summary').click()
 page.locator('#appFilter').select_option('antcut');expect(page.locator('.release-event')).to_have_count(len(next(a['releases'] for a in catalog if a['repo']=='antcut')))
 opts=page.locator('#dateJump option').all()
 assert len(opts)>1
 target=opts[-1].get_attribute('value');page.locator('#dateJump').select_option(target);expect(page.locator('#'+target)).to_have_class('day-group date-focus')
 page.locator('#appFilter').select_option('');expect(page.locator('.release-event')).to_have_count(num_versions)
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 page.screenshot(path=f'/tmp/cxc-final-timeline-{w}-{lang}.png')
 if w<=720:page.locator('#updateSearchToggle').click();expect(page.locator('#updateSearchInput')).to_be_visible()
 page.locator('#updateSearchInput' if w<=720 else '#searchInput').fill('v0.7.3');expect(page.locator('.release-event').first).to_be_visible()
 page.wait_for_function(f"document.querySelectorAll('.release-event').length < {num_versions}")
 assert page.locator('.release-event').count()>0
 page.locator('#appsTab').click();expect(page.locator('#appsPage')).to_be_visible()
 page.emulate_media(color_scheme='dark' if scheme=='light' else 'light')
 assert page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()")==('#101013' if scheme=='light' else '#f5f5f7')
 page.goto(base+'#app=MacroRecorder');page.wait_for_selector('#detail[open]');assert page.locator('.shot-gallery img').count()==1
 assert not errors,errors
 print('PASS',w,h,scheme,lang,platform,arch,flush=True)
 page.close()
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,channel="chrome")
 for case in [(1440,900,'light','zh-CN','macOS','arm'),(768,1024,'light','en-US','Windows','x86'),(390,844,'dark','ja-JP','Android','arm'),(320,720,'light','ko-KR','Android','arm'),(390,844,'light','fr-FR','Android','arm'),(1024,768,'dark','de-DE','macOS','x86')]:
  test_ui(b,*case)
 b.close()
