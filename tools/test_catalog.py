import json, re, unittest
from pathlib import Path
import sync_catalog as s
class CatalogTests(unittest.TestCase):
 def test_platforms(self):
  for n,p in [('app.exe','Windows'),('app-win-x64.zip','Windows'),('a-macos-arm64.zip','macOS'),('a.apk','Android'),('a-linux.tar.gz','Linux'),('a.hap','HarmonyOS'),('chrome-extension-1.zip','Chrome'),('a.ipa','iOS')]:
   self.assertEqual(s.platform(n),p)
 def test_aux_files(self):
  for n in ['SHA256SUMS.txt','update.json','foo.apk.sha256','screen.png','source.zip','model.zip']:
   self.assertIsNone(s.installer({'name':n,'browser_download_url':f'https://github.com/cxcboss/test/releases/download/1/{n}'},[]))
 def test_unknown_upload(self):
  self.assertIsNone(s.installer({'name':'app.apk','state':'new','browser_download_url':'https://github.com/cxcboss/a.apk'},[]))
  self.assertIsNone(s.installer({'name':'app.apk','browser_download_url':'https://evil.invalid/app.apk'},[]))
 def test_catalog(self):
  data=json.loads((s.ROOT/'data/catalog.json').read_text());apps=data['apps']
  self.assertEqual(data['schema'],1);self.assertEqual(len(apps),len({a['repo'] for a in apps}))
  self.assertIn('antcut',{a['repo'] for a in apps})
  self.assertNotIn('OPPOthemezip',{a['repo'] for a in apps})
  for a in apps:
   self.assertNotIn(a['repo'].casefold(),s.EXCLUDE)
   self.assertTrue(a['releases'] or a['webUrl'])
   self.assertTrue(a['platforms'])
   if a['icon']:self.assertTrue((s.ROOT/a['icon']).is_file(),a['icon'])
   for img in a['screenshots']:self.assertTrue((s.ROOT/img).is_file(),img)
   self.assertEqual([r['date'] for r in a['releases']],sorted([r['date'] for r in a['releases']],reverse=True))
   for r in a['releases']:
    self.assertTrue(r['assets'])
    self.assertTrue(r['url'].startswith('https://github.com/cxcboss/'))
    for asset in r['assets']:
     self.assertTrue(asset['url'].startswith('https://github.com/cxcboss/'))
     self.assertTrue(asset['size']>0)
 def test_private_reject(self):
  self.assertIsNone(s.process({'name':'antcut','private':True,'owner':{'login':'cxcboss'}}))
  self.assertIsNone(s.process({'name':'antcut','fork':True,'owner':{'login':'cxcboss'}}))
  self.assertIsNone(s.process({'name':'antcut','owner':{'login':'someother'}}))
if __name__=='__main__':unittest.main()
