"""Offline, synthetic regression of public-release collection and atomic failure.
No network, credentials, repository writes or deployments; all writes under TemporaryDirectory.
"""
import io,json,tempfile,unittest,urllib.error
from pathlib import Path
from unittest.mock import patch
import sync_catalog as s

OWNER='cxcboss'
def repo(name='qa-app',description='Private local synthetic fixture',**kw):
 return dict(name=name, description=description,owner={'login':OWNER},private=False,fork=False)|kw
def asset(name='qa-app-macos-arm64.zip',state='uploaded',size=1024,owner=OWNER):
 return dict(name=name,state=state,size=size,browser_download_url=f'https://github.com/{owner}/qa-app/releases/download/v1/{name}')
def release(tag='v1',date='2026-10-01T00:00:00Z',assets=None,**kw):
 return dict(tag_name=tag,name=tag,published_at=date,body='local synthetic fixture',html_url=f'https://github.com/{OWNER}/qa-app/releases/tag/{tag}',assets=assets if assets is not None else [asset()],draft=False,prerelease=False)|kw
def stub_for(data):
 def f(path):
  if '/releases?' not in path:raise AssertionError(path)
  return iter(data)
 return f

class CatalogResilience(unittest.TestCase):
 def test_pagination_above_100(self):
  count=[0]
  first='/repos/cxcboss/qa-app/releases?per_page=100'
  next_url='/repos/cxcboss/qa-app/releases?per_page=100&page=2'
  def api(path):
   count[0]+=1
   if path==first:return list(range(100)),f'<https://api.github.com{next_url}>; rel="next", <https://api.github.com{next_url}>; rel="last"'
   self.assertEqual(path,next_url);return list(range(100,120)),''
  with patch.object(s,'api',api):self.assertEqual(list(s.pages(first)),list(range(120)))
  self.assertEqual(count[0],2)
 def test_api_wrong_response_shape(self):
  with patch.object(s,'api',return_value=({'message':'error'},'')):
   with self.assertRaises(RuntimeError):list(s.pages('/users/cxcboss/repos?per_page=100'))
 def test_new_public_app_discovery(self):
  with patch.object(s,'pages',stub_for([release()])):
   app=s.process(repo())
  self.assertEqual(app['repo'],'qa-app');self.assertIsNone(app['icon']);self.assertEqual(app['screenshots'],[])
  self.assertEqual(app['platforms'],['macOS']);self.assertEqual(len(app['releases']),1)
 def test_new_application_no_description_is_not_discovered(self):
  with patch.object(s,'pages',side_effect=AssertionError('must not fetch')):
   self.assertIsNone(s.process(repo(description='')))
 def test_exclusion_is_case_insensitive_before_fetching(self):
  with patch.object(s,'pages',side_effect=AssertionError('must not fetch')):
   for r in [repo('motion-sickness-detector'),repo('MOTION-SICKNESS-DETECTOR'),repo('antbot-voice-models'),repo(private=True),repo(fork=True),repo(owner={'login':'someone-else'})]:
    with self.subTest(r=r['name']):self.assertIsNone(s.process(r))
 def test_drafts_prereleases_unpublished_ignored(self):
  data=[release('v2','2026-11-02T00:00:00Z'),release('v3',draft=True),release('v4',prerelease=True),release('v5',date=None),release('v1')]
  with patch.object(s,'pages',stub_for(data)):a=s.process(repo())
  self.assertEqual([r['tag'] for r in a['releases']],['v2','v1'])
 def test_bad_assets_not_distributed(self):
  data=[asset('README.md'),asset('SHA256SUMS.txt'),asset('qa-app-macos-arm64.zip',state='new'),asset('qa-app-macos-arm64.zip',owner='another-owner'),asset()]
  with patch.object(s,'pages',stub_for([release(assets=data)])):a=s.process(repo())
  self.assertEqual(len(a['releases'][0]['assets']),1);self.assertEqual(a['releases'][0]['assets'][0]['name'],'qa-app-macos-arm64.zip')
 def test_new_app_without_installable_asset_ignored(self):
  with patch.object(s,'pages',stub_for([release(assets=[asset('notes.txt')])])):
   self.assertIsNone(s.process(repo()))
 def test_asset_order_is_independent_of_provider_response(self):
  files=[asset("tool-win-x64.zip"),asset("tool-macos-arm64.zip")]
  with patch.object(s,"pages",stub_for([release(assets=files)])):one=s.process(repo())
  with patch.object(s,"pages",stub_for([release(assets=list(reversed(files)))])):two=s.process(repo())
  self.assertEqual(one,two)
  self.assertEqual([x["platform"] for x in one["releases"][0]["assets"]],["Windows","macOS"])
 def test_more_than_100_releases_sorted(self):
  from datetime import datetime,timedelta,timezone
  data=[release(f'qa-{i}',date=(datetime(2025,1,1,tzinfo=timezone.utc)+timedelta(days=i)).isoformat().replace('+00:00','Z')) for i in range(120)]
  with patch.object(s,'pages',stub_for(data)):a=s.process(repo())
  self.assertEqual(len(a['releases']),120);self.assertEqual(a['releases'][0]['tag'],'qa-119');self.assertEqual(a['releases'][-1]['tag'],'qa-0')
 def temp_root(self):
  td=tempfile.TemporaryDirectory();self.addCleanup(td.cleanup);root=Path(td.name);(root/'data').mkdir();target=root/'data/catalog.json'
  original=b'{"schema":1,"apps":[{"repo":"previous-good-catalog"}]}\n';target.write_bytes(original)
  return root,target,original
 def test_api_timeout_keeps_old_catalog(self):
  root,target,original=self.temp_root()
  def fail(path):
   if '/users/' in path:return iter([repo('antcut'),repo('qa-app')])
   if '/qa-app/' in path:raise TimeoutError('synthetic timeout')
   return iter([release()])
  with patch.object(s,'ROOT',root),patch.object(s,'pages',fail):
   with self.assertRaises(TimeoutError):s.main()
  self.assertEqual(target.read_bytes(),original);self.assertFalse(target.with_suffix('.tmp').exists())
 def test_second_release_page_rate_limit_keeps_old_catalog(self):
  root,target,original=self.temp_root()
  calls=[]
  def api(path):
   calls.append(path)
   if '/users/' in path:return [repo('antcut')],''
   if 'page=2' in path:raise urllib.error.HTTPError('https://api.github.com/',429,'synthetic rate limit',{},io.BytesIO())
   return [release()],'<https://api.github.com/repos/cxcboss/antcut/releases?per_page=100&page=2>; rel="next"'
  with patch.object(s,'ROOT',root),patch.object(s,'api',api):
   with self.assertRaises(urllib.error.HTTPError):s.main()
  self.assertTrue(any('page=2' in path for path in calls));self.assertEqual(target.read_bytes(),original)
 def test_repository_list_partial_page_keeps_old_catalog(self):
  root,target,original=self.temp_root()
  def api(path):
   if '/users/' in path and 'page=2' not in path:return [repo('antcut')],'<https://api.github.com/users/cxcboss/repos?per_page=100&page=2>; rel="next"'
   raise TimeoutError('synthetic timeout during list pagination')
  with patch.object(s,'ROOT',root),patch.object(s,'api',api):
   with self.assertRaises(TimeoutError):s.main()
  self.assertEqual(target.read_bytes(),original)
 def test_unexpectedly_missing_antcut_keeps_old_catalog(self):
  root,target,original=self.temp_root()
  def pages(path):return iter([repo('qa-app')]) if '/users/' in path else iter([release()])
  with patch.object(s,'ROOT',root),patch.object(s,'pages',pages):
   with self.assertRaises(RuntimeError):s.main()
  self.assertEqual(target.read_bytes(),original)
 def test_new_release_changes_output_once_and_is_deterministic(self):
  root,target,original=self.temp_root()
  releases=[release('v1')]
  def pages(path):return iter([repo('antcut'),repo('qa-app'),repo('motion-sickness-detector')]) if '/users/' in path else iter(releases)
  with patch.object(s,'ROOT',root),patch.object(s,'pages',pages):
   s.main();first=target.read_bytes();s.main();self.assertEqual(first,target.read_bytes())
   releases.append(release('v2','2026-11-01T00:00:00Z'));s.main();second=target.read_bytes();s.main();self.assertEqual(second,target.read_bytes())
  self.assertNotEqual(first,second)
  d=json.loads(second);self.assertEqual({x['repo'] for x in d['apps']},{'antcut','qa-app'})
  self.assertEqual([r['tag'] for r in d['apps'][0]['releases']],['v2','v1'])
  self.assertFalse(target.with_suffix('.tmp').exists())
if __name__=='__main__':unittest.main(verbosity=2)
