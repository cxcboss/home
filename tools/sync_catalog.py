#!/usr/bin/env python3
"""Fetch only public owner repositories and published non-prerelease assets; fail atomically."""
import json, os, re, sys, urllib.request, urllib.parse, concurrent.futures, datetime
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
OWNER="cxcboss"
META=json.loads((ROOT/"data/apps.json").read_text())
EXCLUDE={x.casefold() for x in json.loads((ROOT/"data/excluded.json").read_text())}
TOKEN=os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
def api(path):
    url="https://api.github.com"+path
    headers={"Accept":"application/vnd.github+json","User-Agent":"cxcboss-public-download-catalog","X-GitHub-Api-Version":"2022-11-28"}
    if TOKEN:headers["Authorization"]="Bearer "+TOKEN
    with urllib.request.urlopen(urllib.request.Request(url,headers=headers),timeout=30) as response:
        return json.load(response),response.headers.get("Link","")
def pages(path):
    while path:
        data,links=api(path)
        if not isinstance(data,list):raise RuntimeError("unexpected GitHub response")
        yield from data
        m=re.search(r'<https://api\.github\.com([^>]+)>; rel="next"',links)
        path=m.group(1) if m else None
def platform(filename, curated=()):
    n=filename.lower()
    if re.search(r'\.(?:apk|aab)$',n):return "Android"
    if n.endswith(".hap"):return "HarmonyOS"
    if n.endswith(".ipa"):return "iOS"
    if n.endswith((".exe",".msi",".msix",".msixbundle")) or re.search(r'(^|[-_.])(windows|win32|win64|win-x64|win-arm64)([-_.]|$)',n):return "Windows"
    if n.endswith((".dmg",".pkg")) or re.search(r'(^|[-_.])(macos|darwin|osx|mac)([-_.]|$)',n) or ".app.zip" in n:return "macOS"
    if n.endswith((".appimage",".deb",".rpm")) or "linux" in n:return "Linux"
    if n.endswith(".crx") or "chrome-extension" in n:return "Chrome"
    if n.endswith((".zip",".7z",".tar.gz")) and len(curated)==1 and re.search(r'(^app\.zip$|^zipic[-_]|^default\.)',n):return curated[0]
    return None
def installer(a,curated):
    n=a.get("name","")
    if re.search(r'(?i)\.(sha256|sig|asc|json|txt|yml|yaml|md|blockmap|png|jpg|webp)$',n):return None
    p=platform(n,curated)
    u=a.get("browser_download_url","")
    if not p or not u.startswith(f"https://github.com/{OWNER}/"):return None
    if a.get("state") not in (None,"uploaded"):return None
    return {"name":n,"platform":p,"url":u,"size":a.get("size",0)}
def process(repo):
    name=repo["name"]; meta=META.get(name,{})
    if name.casefold() in EXCLUDE or repo.get("fork") or repo.get("private") or repo.get("owner",{}).get("login","").casefold()!=OWNER:return None
    # Include a new repository only if it has a public description and recognizable installer.
    if not meta and not repo.get("description"):return None
    curated=meta.get("platforms",[])
    versions=[]
    for r in pages(f"/repos/{OWNER}/{urllib.parse.quote(name,safe='')}/releases?per_page=100"):
        if r.get("draft") or r.get("prerelease") or not r.get("published_at"):continue
        assets=[x for a in r.get("assets",[]) if (x:=installer(a,curated))]
        # GitHub may return assets in different orders for different credentials.
        # Canonicalize before comparing public catalogs to avoid needless deployments.
        assets.sort(key=lambda x: (x["platform"],x["name"].casefold(),x["name"],x["url"],x["size"]))
        if not assets:continue
        versions.append({"tag":r["tag_name"],"title":r.get("name") or r["tag_name"],"date":r["published_at"],"notes":r.get("body") or "", "url":r.get("html_url"),"assets":assets})
    versions.sort(key=lambda x:(x["date"],x["tag"]),reverse=True)
    if not versions and not meta.get("webUrl"):return None
    # No private repository metadata is ever used/publicized.
    default_icon = {"macOS":"#617a9e","Windows":"#4e7fd0","Android":"#52a878","Chrome":"#c7823f","Linux":"#697286"}
    platforms=sorted({a["platform"] for r in versions for a in r["assets"]}|({"Web"} if meta.get("webUrl") else set()))
    return {"repo":name,"repoUrl":f"https://github.com/{OWNER}/{name}","name":meta.get("name") or name,
            "subtitle":meta.get("subtitle") or "独立应用","category":meta.get("category") or "其他应用",
            "description":meta.get("description") or repo.get("description") or "",
            "color":meta.get("color") or default_icon.get(platforms[0] if platforms else "", "#697286"),
            "icon":meta.get("icon"),"screenshots":meta.get("screenshots",[]),"features":meta.get("features",[]),
            "notice":meta.get("notice"),"featured":meta.get("featured",False),"webUrl":meta.get("webUrl"),
            "platforms":platforms,"releases":versions}
def main():
    repos=list(pages(f"/users/{OWNER}/repos?per_page=100&type=owner"))
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        apps=[x for x in ex.map(process,repos) if x]
    if not apps or not any(x["repo"]=="antcut" for x in apps): raise RuntimeError("catalog unexpectedly incomplete")
    apps.sort(key=lambda x: (not x["featured"],-(datetime.datetime.fromisoformat(x["releases"][0]["date"].replace("Z","+00:00")).timestamp() if x["releases"] else 0),x["name"]))
    target=ROOT/"data/catalog.json";temp=target.with_suffix(".tmp")
    # deterministic data: no timestamp-only churn
    temp.write_text(json.dumps({"schema":1,"apps":apps},ensure_ascii=False,indent=2)+"\n")
    temp.replace(target)
    print(f"Synced {len(apps)} apps, {sum(len(x['releases']) for x in apps)} releases")
if __name__=="__main__":main()
