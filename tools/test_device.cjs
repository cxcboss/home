'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../script.js'),'utf8');
const start=source.indexOf('function deviceArchitecture('),end=source.indexOf('function icon(');
assert(start>=0&&end>start,'device-fit functions must be present');
function setup(platform='macOS',arch=null,ua='Mozilla/5.0 Macintosh Intel Mac OS X Safari/605.1.15'){
 const state={device:{platform,arch}},sandbox={state,navigator:{userAgent:ua},tr:k=>k};
 vm.createContext(sandbox);vm.runInContext(source.slice(start,end),sandbox);
 return sandbox;
}
for(const [architecture,bitness,expected] of [
 ['arm','64','arm64'],['arm','32','arm32'],['x86','64','x64'],
 ['x86','32','x86'],['arm64','', 'arm64'],['x86_64','', 'x64'],
 ['arm','',null],['x86','',null],['mips','64',null],['','',null],
]){
 test('device hints '+architecture+'/'+bitness,()=>assert.equal(setup().deviceArchitecture({architecture,bitness}),expected));
}
const cases=[
 ['macOS',null,'AntCut_0.8.2_macOS-arm64.zip','macOS','unknown',false],
 ['macOS',null,'antbot-macos-arm64.zip','macOS','unknown',false],
 ['macOS',null,'Zipic-arm64.zip','macOS','unknown',false],
 ['macOS','x64','AntCut_0.8.2_macOS-arm64.zip','macOS','conflict',false],
 ['macOS','arm64','AntCut_0.8.2_macOS-arm64.zip','macOS','exact',true],
 ['macOS','arm32','AntCut_0.8.2_macOS-arm64.zip','macOS','conflict',false],
 ['macOS',null,'App-macOS-x86_64.zip','macOS','unknown',false],
 ['macOS','x64','App-macOS-x86_64.zip','macOS','exact',true],
 ['macOS','arm64','App-macOS-x86_64.zip','macOS','conflict',false],
 ['macOS',null,'OPPO.app.zip','macOS','platform',false],
 ['macOS','arm64','OPPO.app.zip','macOS','platform',false],
 ['macOS',null,'app-mac-universal2.dmg','macOS','exact',true],
 ['macOS','x64','app-mac-arm64-x64.dmg','macOS','exact',true],
 ['macOS','arm64','product-arm64tools.dmg','macOS','platform',false],
 ['Windows','x64','app-win32-x64.zip','Windows','exact',true],
 ['Windows',null,'app-win64-x64.zip','Windows','unknown',false],
 ['Windows','arm64','app-win32-x64.zip','Windows','conflict',false],
 ['Windows','x86','app-win32-ia32.zip','Windows','exact',true],
 ['Windows','x64','app-win32-ia32.zip','Windows','conflict',false],
 ['Windows',null,'app-win32.zip','Windows','platform',false],
 ['macOS','arm64','app-windows-arm64.zip','Windows','none',false],
 ['Android',null,'app.apk','Android','platform',true],
 ['Android','arm64','app-arm64.apk','Android','exact',true],
 ['Android',null,'app-arm64.apk','Android','unknown',false],
 ['iOS',null,'app.ipa','iOS','platform',true],
 ['Linux','x64','app-linux-amd64.deb','Linux','exact',true],
];
for(const [platform,arch,name,assetPlatform,fit,recommended] of cases){
 test(platform+'/'+arch+' '+name,()=>{
  const api=setup(platform,arch),asset={name,platform:assetPlatform};
  assert.equal(api.downloadFit(asset),fit);
  assert.equal(api.recommended(asset),recommended);
 });
}
test('Chrome extension matches only desktop Chrome',()=>{
 const asset={name:'chrome-extension.zip',platform:'Chrome'};
 assert.equal(setup('macOS',null,'Chrome/142.0').recommended(asset),true);
 assert.equal(setup('macOS',null,'Safari/605.1').recommended(asset),false);
 assert.equal(setup('Android',null,'Chrome/142.0').recommended(asset),false);
});
test('all 6 locales define the new compact labels',()=>{
 const locales=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/i18n.json'),'utf8'));
 assert.equal(Object.keys(locales).length,6);
 for(const lang of Object.keys(locales)){
  for(const key of ['archMatch','archUnknown','appleSilicon','intelChip','universalBuild'])assert.ok(locales[lang][key],lang+'/'+key);
 }
});
