"use strict";
const $=s=>document.querySelector(s);
const E=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
const downloadAssets=new WeakMap();
const state={apps:[],category:"全部",query:"",page:"apps",open:null,previous:null,locale:"zh-CN",dictionary:{},device:{platform:null,arch:null},timelineRendered:false,timelineQuery:"",cardsQuery:"",appFilter:"",activeMonth:"",observer:null};
const PLATFORMS=["全部","macOS","Windows","Android","iOS","HarmonyOS","Linux","Chrome","Web"];
const ui={grid:$("#appGrid"),filters:$("#filters"),detail:$("#detail"),content:$("#detailContent"),timeline:$("#timeline")};
let dt,tm,monthFmt,dayFmt,searchFrame=0;
let timelineIndex=null,eventCache=new WeakMap(),dateJumpSerial=0,dateJumpTarget=null,dateJumpPending=false;
function tr(k,n){const v=state.dictionary[k]||k;return n==null?v:v.replace("{n}",String(n));}
function pickLocale(all){for(const l of navigator.languages?.length?navigator.languages:[navigator.language||"en"]){const base=l.toLowerCase().split("-")[0];if(base==="zh")return "zh-CN";if(all[base])return base;}return "en";}
function applyLocale(all){timelineIndex=null;eventCache=new WeakMap();state.locale=pickLocale(all);state.dictionary=all[state.locale];document.documentElement.lang=state.locale;document.querySelectorAll("[data-i18n]").forEach(e=>e.textContent=tr(e.dataset.i18n));$("#closeDetail").setAttribute("aria-label",tr("close"));$("#clearSearch").setAttribute("aria-label",tr("clearSearch"));document.querySelectorAll(".mobile-clear").forEach(b=>b.setAttribute("aria-label",tr("clearSearch")));document.querySelectorAll(".mobile-search-button").forEach(b=>b.setAttribute("aria-label",tr("search")));$("#filters").setAttribute("aria-label",tr("platforms"));$("#appFilter").setAttribute("aria-label",tr("appFilter"));$("#dateJump").setAttribute("aria-label",tr("jumpDate"));document.title="CXC · "+tr("apps");const locale=tr("dateLanguage");dt=new Intl.DateTimeFormat(locale,{year:"numeric",month:"2-digit",day:"2-digit"});tm=new Intl.DateTimeFormat(locale,{hour:"2-digit",minute:"2-digit"});monthFmt=new Intl.DateTimeFormat(locale,{year:"numeric",month:"long"});dayFmt=new Intl.DateTimeFormat(locale,{month:"long",day:"numeric"});}
function meta(a){return state.dictionary.appMeta?.[a.repo]||a;}
function safeHref(url){try{const u=new URL(url,location.href);return u.protocol==="https:"||u.origin===location.origin?u.href:null;}catch{return null;}}
function link(text,url,cls){const e=E("a",cls,text),safe=safeHref(url);if(safe){e.href=safe;if(new URL(safe).origin!==location.origin){e.target="_blank";e.rel="noopener noreferrer";}}return e;}
function btn(text,cls,fn){const e=E("button",cls,text);e.type="button";e.addEventListener("click",fn);return e;}
function date(v){return v?dt.format(new Date(v)):"";}
function time(v){return tm.format(new Date(v));}
function dayKey(v){const d=new Date(v);return [d.getFullYear(),d.getMonth()+1,d.getDate()].join("-");}
function size(v){return v>=1e9?(v/1e9).toFixed(2)+" GB":v>=1e6?(v/1e6).toFixed(v>=1e8?0:1)+" MB":Math.round(v/1024)+" KB";}
function recent(a){return a.releases[0]||null;}
const CABIN_REPO="https://github.com/cxcboss/CabinDeck-releases";
function cabinBuild(app,release){
 if(app.repoUrl!==CABIN_REPO||release.draft||release.prerelease||!Array.isArray(release.assets))return null;
 const tag=/^(remote-)?v((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))$/.exec(release.tag);
 if(!tag||release.url!==CABIN_REPO+"/releases/tag/"+release.tag)return null;
 const version=tag[2],key=tag[1]?"cabinPhone":"cabinHeadUnit";
 const name=(tag[1]?"CabinDeck-Remote-":"CabinDeck-")+version+".apk";
 const asset=release.assets.find(a=>a.platform==="Android"&&a.name===name&&a.url===CABIN_REPO+"/releases/download/"+release.tag+"/"+name);
 return asset?{asset,version,key}:null;
}
function cabinDownloads(app){
 const latest=new Map();
 for(const release of app.releases){
  const build=cabinBuild(app,release),date=Date.parse(release.date);
  if(build&&Number.isFinite(date)&&(!latest.has(build.key)||date>latest.get(build.key).date))latest.set(build.key,{...build,date});
 }
 const verified=["cabinHeadUnit","cabinPhone"].map(key=>latest.get(key)).filter(Boolean);
 return new Map(verified.map(build=>[build.asset,build]));
}
function platformName(){const ua=navigator.userAgent||"",plat=navigator.userAgentData?.platform||navigator.platform||"";if(/HarmonyOS|HMOS/i.test(ua))return "HarmonyOS";if(/Android/i.test(ua+" "+plat))return "Android";if(/iPhone|iPod|iPad/i.test(ua)||(/Mac/i.test(plat)&&navigator.maxTouchPoints>1))return "iOS";if(/Win/i.test(plat+" "+ua))return "Windows";if(/Mac/i.test(plat+" "+ua))return "macOS";if(/Linux/i.test(plat+" "+ua))return "Linux";return null;}
// Only explicit filename tokens indicate architecture; generic packages stay OS-only.
function deviceArchitecture(hints){
 const arch=String(hints?.architecture||"").toLowerCase(),bits=String(hints?.bitness||"");
 if(arch==="arm64"||arch==="aarch64")return "arm64";
 if(arch==="x64"||arch==="amd64"||arch==="x86_64")return "x64";
 if(arch==="arm"&&bits==="64")return "arm64";
 if(arch==="arm"&&bits==="32")return "arm32";
 if(arch==="x86"&&bits==="64")return "x64";
 if((arch==="x86"||arch==="ia32")&&bits==="32")return "x86";
 return null;
}
function assetArchitecture(a){
 const name=String(a.name||"").toLowerCase();
 const token=(value)=>new RegExp("(?:^|[_. -])(?:"+value+")(?=$|[_. -])").test(name);
 const arm64=token("arm64|aarch64"),x64=token("x64|amd64|x86_64|x86-64"),arm32=token("arm32|armv7|armhf"),x86=token("ia32|i386|i686")||(!x64&&token("x86"));
 // 'universal2' is the explicit macOS dual-architecture convention; do not
 // interpret unrelated uses of 'universal' as a verified desktop installer.
 if(a.platform==="macOS"&&(token("universal2")||token("universal")||arm64&&x64))return "universal";
 const found=[arm64&&"arm64",x64&&"x64",arm32&&"arm32",x86&&"x86"].filter(Boolean);
 return found.length===1?found[0]:null;
}
function downloadFit(a){
 const device=state.device;
 if(a.platform==="Chrome")return /Chrome\//.test(navigator.userAgent)&&["macOS","Windows","Linux"].includes(device.platform)?"platform":"none";
 if(!device.platform||a.platform!==device.platform)return "none";
 const arch=assetArchitecture(a);
 if(!arch)return "platform";
 if(arch==="universal")return "exact";
 if(!device.arch)return "unknown";
 return device.arch===arch?"exact":"conflict";
}
function recommended(a){return downloadFit(a)==="exact"||downloadFit(a)==="platform"&&!["macOS","Windows","Linux"].includes(a.platform);}
function packageArchLabel(a){
 const arch=assetArchitecture(a);
 if(!arch)return "";
 if(a.platform==="macOS"&&arch==="arm64")return tr("appleSilicon");
 if(a.platform==="macOS"&&arch==="x64")return tr("intelChip");
 if(arch==="universal")return tr("universalBuild");
 return {arm64:"ARM64",arm32:"ARM32",x64:"x64",x86:"x86"}[arch]||"";
}
function refreshDownloadRow(row,a){
 const fit=downloadFit(a);
 row.classList.toggle("recommended",recommended(a));
 const label=row.querySelector(".platform-label");
 label.querySelectorAll(".device-badge,.platform-badge,.arch-unknown").forEach(b=>b.remove());
 if(fit==="exact")label.append(E("span","device-badge",tr("archMatch")));
 else if(fit==="platform")label.append(E("span",recommended(a)?"device-badge":"platform-badge",tr("forDevice")));
 else if(fit==="unknown")label.append(E("span","arch-unknown",tr("archUnknown")));
}
function refreshDownloadRows(){ui.content.querySelectorAll(".download-row").forEach(row=>{const a=downloadAssets.get(row);if(a)refreshDownloadRow(row,a);});}
async function detectDevice(){
 state.device.platform=platformName();
 try{if(navigator.userAgentData?.getHighEntropyValues){
  const hints=await navigator.userAgentData.getHighEntropyValues(["architecture","bitness"]);
  state.device.arch=deviceArchitecture(hints);
 }}catch{state.device.arch=null;}
 refreshDownloadRows();
}
function icon(a){const el=E("span","app-icon");el.setAttribute("aria-hidden","true");if(a.icon){const im=E("img");im.src=a.icon;im.alt="";im.decoding="async";im.addEventListener("error",()=>{im.remove();fallback();},{once:true});el.append(im);}else fallback();function fallback(){el.classList.add("fallback");el.textContent=meta(a).name.slice(0,1).toUpperCase();}return el;}
const searchInputs=[$("#searchInput"),$("#appSearchInput"),$("#updateSearchInput")];
function updateSearch(){const p=tr(state.page==="apps"?"searchApps":"searchUpdates");searchInputs.forEach(input=>{input.placeholder=p;input.setAttribute("aria-label",p);if(input.value!==state.query)input.value=state.query;});document.querySelectorAll("#clearSearch,.mobile-clear").forEach(b=>b.hidden=!state.query);}
function closeSearch(){document.body.classList.remove("search-open");document.querySelectorAll(".mobile-search-field").forEach(e=>e.hidden=true);document.querySelectorAll(".mobile-search-button").forEach(b=>b.setAttribute("aria-expanded","false"));}
function selectPage(p,changeHash=true){const changed=state.page!==p;state.page=p;$("#appsPage").hidden=p!=="apps";$("#updatesPage").hidden=p!=="updates";document.querySelectorAll("[data-page]").forEach(b=>{if(b.dataset.page===p)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});if(changed){cancelDateJump();state.query="";closeSearch();}updateSearch();if(p==="updates"&&(!state.timelineRendered||state.timelineQuery!==state.query))renderTimeline();if(p==="apps"&&changed&&state.cardsQuery!==state.query)renderCards();if(changeHash){history.pushState(null,"","#"+p);window.scrollTo({top:0,behavior:"instant"});}if(changed&&p==="apps"){const panel=$("#appsPage");panel.classList.remove("page-enter");requestAnimationFrame(()=>panel.classList.add("page-enter"));}}
document.querySelectorAll("[data-page]").forEach(b=>b.addEventListener("click",()=>{if(state.page!==b.dataset.page)selectPage(b.dataset.page);}));
for(const page of ["app","update"]){const toggle=$("#"+page+"SearchToggle"),field=$("#"+page+"SearchField"),input=$("#"+page+"SearchInput");toggle.addEventListener("click",()=>{if(!field.hidden){closeSearch();queryChanged("");updateSearch();input.blur();return;}closeSearch();document.body.classList.add("search-open");field.hidden=false;toggle.setAttribute("aria-expanded","true");input.focus();});}
function queryChanged(value,source=null){
 const next=value.trim();state.query=next;searchInputs.forEach(input=>{if(input!==source)input.value=value;});document.querySelectorAll("#clearSearch,.mobile-clear").forEach(b=>b.hidden=!state.query);
 if(searchFrame){cancelAnimationFrame(searchFrame);searchFrame=0;}
 if(state.page==="apps"?state.cardsQuery===next:state.timelineRendered&&state.timelineQuery===next)return;
 searchFrame=requestAnimationFrame(()=>{searchFrame=0;if(state.page==="apps")renderCards();else renderTimeline();});
}
searchInputs.forEach(input=>{input.addEventListener("input",e=>queryChanged(e.target.value,input));input.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();closeSearch();queryChanged("");updateSearch();input.blur();}});});
document.querySelectorAll("#clearSearch,.mobile-clear").forEach(b=>b.addEventListener("click",()=>{const input=b.parentElement.querySelector("input");input.value="";queryChanged("",input);input.focus();}));
function renderFilters(){const available=new Set(state.apps.flatMap(a=>a.platforms));ui.filters.replaceChildren();for(const c of PLATFORMS.filter(c=>c==="全部"||available.has(c))){const b=btn(c==="全部"?tr("all"):c,"filter",()=>{state.category=c;renderFilters();renderCards();});b.setAttribute("aria-pressed",String(state.category===c));ui.filters.append(b);}}
function card(a){const c=btn("","card",()=>openDetail(a)),r=recent(a),m=meta(a),top=E("span","card-top"),title=E("span","card-heading"),tags=E("span","tags"),bottom=E("span","card-bottom");title.append(E("span","app-title",m.name),E("span","version",r?r.tag:tr("online")));top.append(icon(a),title);a.platforms.forEach(p=>tags.append(E("span","tag",p)));bottom.append(tags);if(r)bottom.append(E("span","card-date",date(r.date)));c.append(top,E("span","card-description",m.description),bottom);c.setAttribute("aria-label",m.name+" · "+tr("appDetails"));return c;}
function searchable(a){const m=meta(a);return [m.name,m.subtitle,m.description,a.name,a.subtitle,a.repo,a.description,a.category,...a.platforms].join(" ").toLocaleLowerCase();}
function renderCards(){const q=state.query.toLocaleLowerCase(),apps=state.apps.filter(a=>(state.category==="全部"||a.platforms.includes(state.category))&&(!q||searchable(a).includes(q)));ui.grid.replaceChildren(...apps.map(card));$("#appsCount").textContent=tr("appCount",apps.length);$("#empty").hidden=apps.length>0;state.cardsQuery=state.query;}
function assetsList(assets,cabinRoles=null,compact=false,tag=""){
 const download=tr("download");
 const box=E("div","download-list");
 const priority=a=>recommended(a)?2:["platform","unknown"].includes(downloadFit(a))?1:0;
 const list=Array.isArray(assets)?assets:[];
 const sorted=cabinRoles?list:[...list].sort((a,b)=>priority(b)-priority(a));
 const packages=sorted.map(a=>{
  const build=cabinRoles?.get(a),archLabel=packageArchLabel(a);
  const role=build?(state.dictionary[build.key]||(build.key==="cabinPhone"?"Android phone":"Car head unit"))+" · "+build.version:null;
  const filename=String(a.name||""),format=/\.(tar\.(?:gz|bz2|xz|zst)|[a-z][a-z0-9]{1,7})$/i.exec(filename)?.[1].toUpperCase();
  const name=[download,role||a.platform,archLabel,format||filename,role?null:tag].filter(Boolean).join(" · ");
  return {a,build,archLabel,role,filename,name};
 });
 const names=new Map();
 for(const {a,name} of packages){
  if(!names.has(name))names.set(name,new Set());
  names.get(name).add(a.url);
 }
 for(const {a,build,archLabel,role,filename,name} of packages){
  const row=E("div",build?"download-row cabin-build":"download-row"),info=E("div","download-main"),label=E("div","platform-label");
  label.append(E("strong","",role||a.platform+" · "+size(a.size)));
  if(archLabel)label.append(E("span","package-arch",archLabel));
  info.append(label);
  const buildSize=build&&Number.isFinite(a.size)&&a.size>0?size(a.size):"";
  if(!compact||buildSize)info.append(E("small","",compact?buildSize:a.name+(buildSize?" · "+buildSize:"")));
  const action=link(download,a.url,"primary");
  action.setAttribute("aria-label",names.get(name).size>1&&filename?name+" · "+filename:name);
  row.append(info,action);
  // A generic Android hint can't distinguish a car head unit from a phone.
  if(!cabinRoles){downloadAssets.set(row,a);refreshDownloadRow(row,a);}
  box.append(row);
 }
 return box;
}
function notes(text){const container=E("div","notes");if(!text){container.append(E("p","",tr("noNotes")));return container;}for(const line of text.split(/\r?\n/)){if(/^#{1,6}\s/.test(line)){container.append(E("h4","",line.replace(/^#{1,6}\s+/,"")));}else{const p=E("div","",line.replace(/^[-*]\s/,"• ").replace(/\*\*(.*?)\*\*/g,"$1"));container.append(p);}}return container;}
function summaryNotes(r){return (r.notes||tr("noNotes")).split(/\r?\n/).map(t=>t.trim()).filter(t=>t&&!/^#{1,6}\s/.test(t)).slice(0,2).map(t=>t.replace(/^[-*]\s/,"").replace(/\*\*/g,"")).join(" · ")||tr("noNotes");}
function event(a,r){const node=E("details","release-event"),header=E("summary","event-header"),main=E("div","event-main"),title=E("div","event-title");title.append(E("span","",meta(a).name),E("span","version-badge",r.tag));main.append(title,E("p","event-preview",summaryNotes(r)));const side=E("span","event-side"),clock=E("time","",time(r.date)),label=E("span","note-toggle",tr("expandLog"));side.append(clock,label);header.append(icon(a),main,side);node.append(header);node.addEventListener("toggle",()=>{label.textContent=tr(node.open?"collapseLog":"expandLog");if(node.open&&!node.querySelector(".event-content")){const content=E("div","event-content");if(state.locale!=="zh-CN"&&r.notes)content.append(E("span","note-language",tr("originalNote")));content.append(notes(r.notes),link(tr("releasePage")+" ↗",r.url,"release-link"),btn(tr("appDetails"),"secondary open-app",()=>openDetail(a)));node.append(content);}});return node;}
function updateAppOptions(){const el=$("#appFilter");el.replaceChildren();const all=E("option","",tr("allApps"));all.value="";el.append(all);for(const a of state.apps.filter(recent)){const op=E("option","",meta(a).name);op.value=a.repo;el.append(op);}el.value=state.appFilter;}
function setMonthActive(m){state.activeMonth=m;document.querySelectorAll("#monthRail [data-month]").forEach(b=>b.setAttribute("aria-current",b.dataset.month===m?"true":"false"));}
function cancelDateJump(){dateJumpSerial++;dateJumpTarget=null;dateJumpPending=false;}
function dateViewport(){
 const mobile=innerWidth<=720,nav=$(".topbar"),aside=$(".timeline-aside");
 const top=mobile?Math.max(0,parseFloat(getComputedStyle(aside).top)||0)+aside.getBoundingClientRect().height:nav.getBoundingClientRect().bottom;
 return {top:Math.max(0,top),bottom:mobile?nav.getBoundingClientRect().top:innerHeight};
}
function headingVisible(e){
 if(!e?.isConnected)return false;
 const h=e.querySelector(":scope > h2,:scope > h3")||e,r=h.getBoundingClientRect(),v=dateViewport();
 return r.top>=v.top-2&&r.bottom<=v.bottom+2;
}
function goToDate(id){
 const e=document.getElementById(id);if(!e)return;
 const serial=++dateJumpSerial,m=e.dataset.month;
 dateJumpTarget=e;dateJumpPending=true;
 document.querySelectorAll(".date-focus").forEach(n=>n.classList.remove("date-focus"));e.classList.add("date-focus");
 if(m)setMonthActive(m);
 // Smoothly traversing hundreds of content-visibility placeholders changes
 // their estimated heights; jump directly, then correct after local layout.
 const align=()=>{
  if(serial!==dateJumpSerial||!e.isConnected||state.page!=="updates")return;
  const h=e.querySelector(":scope > h2,:scope > h3")||e,r=h.getBoundingClientRect(),v=dateViewport();
  const max=Math.max(0,document.documentElement.scrollHeight-innerHeight);
  const next=Math.max(0,Math.min(max,window.scrollY+r.top-v.top-12));
  if(Math.abs(window.scrollY-next)>2)window.scrollTo({top:next,behavior:"instant"});
 };
 align();requestAnimationFrame(align);
 for(const ms of [50,120,250,500])setTimeout(align,ms);
 setTimeout(()=>{if(serial!==dateJumpSerial)return;dateJumpPending=false;if(m)setMonthActive(m);},550);
}
window.addEventListener("wheel",cancelDateJump,{passive:true});
window.addEventListener("touchstart",cancelDateJump,{passive:true});
window.addEventListener("keydown",e=>{if(["ArrowUp","ArrowDown","PageUp","PageDown","Home","End"," "].includes(e.key)&&!e.target.closest?.("input,select,textarea,button,dialog"))cancelDateJump();});
function indexedTimeline(){
 if(!timelineIndex)timelineIndex=state.apps.flatMap(a=>{const appText=searchable(a);return a.releases.map(r=>({a,r,searchText:[appText,r.tag,r.title,r.notes].join(" ").toLocaleLowerCase()}));}).sort((x,y)=>y.r.date.localeCompare(x.r.date));
 return timelineIndex;
}
function cachedEvent(a,r){let node=eventCache.get(r);if(!node){node=event(a,r);eventCache.set(r,node);}return node;}
function renderTimeline(){cancelDateJump();const q=state.query.toLocaleLowerCase(),events=indexedTimeline().filter(({a,searchText})=>(!state.appFilter||a.repo===state.appFilter)&&(!q||searchText.includes(q)));const frag=document.createDocumentFragment(),rail=$("#monthRail"),picker=$("#dateJump"),months=new Map();rail.replaceChildren();picker.replaceChildren();const firstOpt=E("option","",tr("jumpDate"));firstOpt.value="";picker.append(firstOpt);$("#updateCount").textContent=tr("updateCount",events.length);$("#updatesEmpty").hidden=events.length>0;if(state.observer)state.observer.disconnect();let month="",day="",group=null,list=null,optGroup=null;for(const {a,r} of events){const d=dayKey(r.date),m=d.split("-").slice(0,2).join("-");if(m!==month){month=m;day="";group=E("section","month-group");group.id="month-"+m;group.dataset.month=m;const title=monthFmt.format(new Date(r.date));const heading=E("h2","month-heading",title);group.append(heading);frag.append(group);months.set(m,{title,group,count:0});optGroup=E("optgroup");optGroup.label=title;picker.append(optGroup);}months.get(m).count++;if(d!==day){day=d;const block=E("section","day-group");block.id="day-"+d;block.dataset.month=m;const header=E("h3","timeline-day",dayFmt.format(new Date(r.date)));list=E("div","timeline-list");block.append(header,list);group.append(block);const opt=E("option","",date(r.date));opt.value=block.id;optGroup.append(opt);}list.append(cachedEvent(a,r));}ui.timeline.replaceChildren(frag);for(const [m,v] of months){const b=btn("","month-chip",()=>{goToDate(v.group.id);picker.value="";});b.dataset.month=m;b.append(E("span","",v.title),E("span","month-count",String(v.count)));rail.append(b);}setMonthActive(months.keys().next().value||"");if("IntersectionObserver" in window){state.observer=new IntersectionObserver(entries=>{if(dateJumpTarget){if(dateJumpPending||headingVisible(dateJumpTarget))return;cancelDateJump();}for(const x of entries)if(x.isIntersecting)setMonthActive(x.target.dataset.month);},{rootMargin:"-15% 0px -70% 0px"});months.forEach(v=>state.observer.observe(v.group));}state.timelineRendered=true;state.timelineQuery=state.query;}
$("#appFilter").addEventListener("change",e=>{state.appFilter=e.target.value;renderTimeline();window.scrollTo({top:0,behavior:"instant"});});
$("#dateJump").addEventListener("change",e=>{if(e.target.value)goToDate(e.target.value);});
function section(label,...children){const box=E("section","details-section");box.append(E("h3","",label),...children);return box;}
function notice(a){return a.repo==="glass-orb-android"?tr("noticeOrb"):a.repo==="CabinDeck-releases"?tr("noticeCabin"):a.notice;}
function openDetail(a,hash=true){state.open=a;state.previous=document.activeElement;const r=recent(a),cabin=a.repo==="CabinDeck-releases",roles=cabin?cabinDownloads(a):null,head=E("div",cabin?"detail-header cabin-header":"detail-header"),title=E("div"),m=meta(a);const h=E("h2","",m.name);h.id="detailTitle";title.append(h,E("div","muted",m.subtitle+(cabin?"":" · "+(r?r.tag:tr("online")))));head.append(icon(a),title);const children=[head,E("p","detail-desc",m.description)];if(r&&(!roles||roles.size)){const dl=section(tr("downloads"),assetsList(roles?[...roles.keys()]:r.assets,roles,!!roles,r.tag));if(notice(a))dl.prepend(E("p","notice",notice(a)));children.push(dl);}if(a.webUrl)children.push(section(tr("onlineUse"),link(tr("onlineUse")+" ↗",a.webUrl,"primary")));if(a.screenshots.length){const gallery=E("div","shot-gallery");a.screenshots.forEach((src,i)=>{const l=link("",src,"");l.target="_blank";l.rel="noopener";const im=E("img");im.src=src;im.alt=m.name+" "+tr("screenshots")+" "+(i+1);im.loading="lazy";l.append(im);gallery.append(l);});children.push(section(tr("screenshots"),gallery));}if(r){children.push(section(tr(state.locale==="zh-CN"?"changelog":"originalNote")+" · "+date(r.date),notes(r.notes),link(tr("releasePage")+" ↗",r.url,"release-link")));const list=E("div","history");for(const v of a.releases){const d=E("details"),summary=E("summary");summary.append(E("span","",v.tag),E("time","",date(v.date)));d.append(summary);d.addEventListener("toggle",()=>{if(d.open&&!d.querySelector(".history-content")){const content=E("div","history-content");const build=cabin?cabinBuild(a,v):null;const historyRoles=cabin?new Map(build?[[build.asset,build]]:[]):null;content.append(notes(v.notes),assetsList(v.assets,historyRoles,false,v.tag),link(tr("releasePage")+" ↗",v.url,"release-link"));d.append(content);}});list.append(d);}children.push(section(tr("historyCount",a.releases.length),list));}children.push(section(tr("project"),link("GitHub ↗",a.repoUrl,"secondary")));ui.content.replaceChildren(...children);if(!ui.detail.open)ui.detail.showModal();ui.detail.scrollTop=0;$("#closeDetail").focus();document.body.style.overflow="hidden";if(hash)history.replaceState(null,"","#app="+encodeURIComponent(a.repo));}
function closeDetail(){if(ui.detail.open)ui.detail.close();}
ui.detail.addEventListener("close",()=>{document.body.style.overflow="";if(location.hash.startsWith("#app="))history.replaceState(null,"","#"+state.page);state.open=null;if(state.previous?.isConnected)state.previous.focus();});$("#closeDetail").addEventListener("click",closeDetail);ui.detail.addEventListener("click",e=>{if(e.target===ui.detail){const r=ui.detail.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDetail();}});
function applyHash(){if(location.hash.startsWith("#app=")){let repo;try{repo=decodeURIComponent(location.hash.slice(5));}catch{return;}const a=state.apps.find(x=>x.repo===repo);if(a)openDetail(a,false);}else{if(ui.detail.open)ui.detail.close();selectPage(location.hash==="#updates"?"updates":"apps",false);}}
async function init(){try{const [r,l]=await Promise.all([fetch("data/catalog.json"),fetch("data/i18n.json")]);if(!r.ok||!l.ok)throw Error("data");const all=await l.json();applyLocale(all);state.apps=(await r.json()).apps;detectDevice();renderFilters();renderCards();updateAppOptions();updateSearch();applyHash();window.addEventListener("hashchange",applyHash);window.addEventListener("languagechange",()=>{if(pickLocale(all)===state.locale)return;const opened=state.open;applyLocale(all);renderFilters();renderCards();updateAppOptions();if(state.timelineRendered)renderTimeline();updateSearch();if(opened)openDetail(opened,false);});}catch(e){$("#empty").textContent=state.dictionary.loadError||"暂时无法加载，请刷新页面。 / Please refresh.";$("#empty").hidden=false;}}
init();
