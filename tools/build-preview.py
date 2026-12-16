from pathlib import Path
import json
import sys

root = Path(__file__).resolve().parents[1]
web = root / 'web'
app=(web/'app.js').read_text()
mock="""
const stores={'/':{'data':null,'data/rclone':null,'data/rclone/Captures':null,'data/rclone/Screenshots':null,'data/rclone/Exports':null,'data/rclone/文档':null,'data/rclone/文档/备份说明.txt':'在文件管理器中选择文件或目录，再点击复制到对侧。','data/rclone/示例.txt':'这是 ps5-rclone 文件预览示例。'},'WebDAV:':{'Archive':null,'Archive/00000001':null,'Archive/00000001/PPSA12345':null,'Archive/00000001/PPSA12345/PPSA12345_20261209-120000Z_0123456789ab.zip':'demo','Media':null,'Screenshots':null,'备份':null,'README.txt':'WebDAV demo storage'}};
let demoConfig='[WebDAV]\\ntype = webdav\\nurl = https://example.invalid/\\n', demoRevision=0;
function demoSections(text){
 const sections={};let section;
 for(const l of text.split('\\n')){
  const m=l.trim().match(/^\\[([^\\]]+)\\]$/);
  if(m){section=sections[m[1]]=Object.create(null);continue;}
  const eq=l.indexOf('=');if(section && eq>0)section[l.slice(0,eq).trim()]=l.slice(eq+1).trim();
 }
 return sections;
}
const demoProviders=DEMO_PROVIDERS;
const demoDrafts=new Map();
let demoID=3;const demoTasks=[{ID:'1',Source:'/',Item:{Path:'data/rclone/示例.txt',Dir:false},Destination:'WebDAV:',TargetDir:'',Status:'interrupted',Bytes:0,Total:0,Speed:0}];
demoTasks.push(
 {ID:'2',Kind:'download',Source:'WebDAV:',Item:{Path:'README.txt'},Destination:'/',TargetDir:'mnt/usb0',Status:'rest-paused',SourceWait:'remote-unavailable',TargetWait:'usb-missing',Bytes:0,Total:0},
 {ID:'3',Kind:'copy',Source:'/',Item:{Path:'data/rclone/示例.txt'},Destination:'WebDAV:',TargetDir:'Archive',Status:'rest-paused',TargetWait:'changed',TargetCandidate:'demo',Bytes:0,Total:0}
);
async function rc(method,b={}) {
 const files=stores[b.fs], now=new Date().toISOString();
 switch(method){
 case 'ps5/icon/status':return {status:'unsupported'};
 case 'ps5/settings/get':return {version:'preview',localDirectory:'/data',address:sessionStorage.getItem('demo-address')||'0.0.0.0:7466'};
 case 'ps5/settings/save':sessionStorage.setItem('demo-address',b.address);return {};
 case 'ps5/backup/games':return {games:[{User:'00000001',UserName:'Player（示例）',ID:'PPSA12345',Name:'星海漫游（示例）',Platform:'PS5',Path:'00000001/savedata_prospero/PPSA12345'}]};
 case 'ps5/restore/versions':return {versions:b.fs==='WebDAV:'?['PPSA12345_20261209-120000Z_0123456789ab.zip']:[]};
 case 'ps5/restore/start':return {id:'demo'};
 case 'ps5/backup/start':demoTasks.push(...b.games.map(p=>({ID:String(++demoID),Kind:'backup',Status:'queued',Source:'/',Item:{Path:p,Dir:true},Destination:b.dstFs,TargetDir:b.targetDir,Bytes:0,Total:0})));return {targetKey:'demo'};
 case 'operations/about':return {free:384*1024**3,total:825*1024**3};
 case 'operations/stat':return {item:Object.hasOwn(files,b.remote)?{IsDir:files[b.remote]===null}:null};
 case 'operations/mkdir':files[b.remote]=null;return {};
 case 'operations/deletefile':
 case 'operations/rmdir':
 case 'operations/purge':for(const k of Object.keys(files))if(k===b.remote||k.startsWith(b.remote+'/'))delete files[k];return {};
 case 'operations/movefile':stores[b.dstFs][b.dstRemote]=stores[b.srcFs][b.srcRemote];delete stores[b.srcFs][b.srcRemote];return {};
 case 'sync/move':{
   const split=s=>{const key=s.startsWith('/')?'/':s.slice(0,s.indexOf(':')+1);return [stores[key],s.slice(key.length)]};
   const [src,a]=split(b.srcFs),[dst,z]=split(b.dstFs);
   for(const [k,v] of Object.entries(src))if(k===a||k.startsWith(a+'/')){dst[z+k.slice(a.length)]=v;delete src[k];}
   return {};
 }
 case 'config/paths':return {config:'/data/rclone/rclone.conf'};
 case 'config/providers':return {providers:demoProviders};
 case 'config/listremotes':return {remotes:Object.keys(stores).filter(x=>x.endsWith(':')).map(x=>x.slice(0,-1))};
 case 'config/delete':{
 const sections=demoSections(demoConfig);delete sections[b.name];delete stores[b.name+':'];
 demoConfig=Object.entries(sections).map(([n,v])=>'['+n+']\\n'+Object.entries(v).map(([k,x])=>k+' = '+x).join('\\n')).join('\\n\\n');demoRevision++;return {};}
 case 'config/get':return demoSections(demoConfig)[b.name]||{};
 case 'ps5/config/text':{
 if(b.revision===undefined)return {text:demoConfig,revision:String(demoRevision)};
 if(b.revision!==String(demoRevision))throw Error('Configuration changed');
 let next=b.text;
 if(next===undefined){const sections=demoSections(demoConfig);Object.assign(sections[b.name],b.changes);next=Object.entries(sections).map(([n,v])=>'['+n+']\\n'+Object.entries(v).map(([k,x])=>k+' = '+x).join('\\n')).join('\\n\\n');}
 const sections=demoSections(next);
 if(Object.values(sections).some(v=>!v.type))throw Error('Missing type');
 for(const key of Object.keys(stores))if(key!=='/' && !Object.hasOwn(sections,key.slice(0,-1)))delete stores[key];
 for(const n of Object.keys(sections))stores[n+':']??={};
 demoConfig=next;demoRevision++;return {};}
 case 'core/obscure':return {obscured:'example-password'};
 case 'config/create':{
 const options=demoProviders.find(p=>p.Name===b.type)?.Options||[];
 let draft=demoDrafts.get(b.name);
 if(!b.opt?.continue){draft={index:0,values:{...b.parameters}};demoDrafts.set(b.name,draft);}
 else {
  if(!draft || b.opt.state!==String(draft.index+1))throw Error('Preview session expired');
  const prev=options[draft.index++];
  draft.values[prev.Name]=b.opt.result||prev.DefaultStr||'';
 }
 if((b.opt?.all||b.opt?.continue)&&draft.index<options.length){
  const option=options[draft.index];
  return {State:String(draft.index+1),Option:{...option,Help:'Preview · Use sample values only. OAuth and cloud access require a running instance.\\n\\n'+option.Help}};
 }
 stores[b.name+':']={};demoConfig+='\\n['+b.name+']\\ntype = '+b.type+'\\n';
 for(const [key,value] of Object.entries(draft.values))if(value!==''&&!key.startsWith('config_'))demoConfig+=key+' = '+String(value).replace(/[\\r\\n]/g,' ')+'\\n';
 demoDrafts.delete(b.name);demoRevision++;return {};}
 case 'operations/list':{const prefix=b.remote?b.remote+'/':'';return {list:Object.entries(files).filter(([k])=>k.startsWith(prefix)&&k!==prefix&&!k.slice(prefix.length).includes('/')).map(([k,v])=>({Name:k.slice(prefix.length),Path:k,IsDir:v===null,Size:v===null?0:new Blob([v]).size,ModTime:now}))};}
 case 'ps5/preview':return {text:files[b.remote]};
 case 'operations/copyfile':stores[b.dstFs][b.dstRemote]=stores[b.srcFs][b.srcRemote];return {jobid:1};
 case 'sync/copy':{const split=s=>{const key=s.startsWith('/')?'/':s.slice(0,s.indexOf(':')+1);return [stores[key],s.slice(key.length)]};const [src,a]=split(b.srcFs),[dst,z]=split(b.dstFs);for(const [k,v] of Object.entries(src)){if(k===a||k.startsWith(a+'/'))dst[z+k.slice(a.length)]=v}return {jobid:1};}
 case 'ps5/tasks/confirm-storage':{
   const t=demoTasks.find(t=>t.ID===b.id && t.Status==='rest-paused');
   if(!t || b.side!=='target' || t.TargetCandidate!==b.candidate)throw Error('Storage changed');
   t.Status='queued';t.TargetWait='';return {};
 }
 case 'ps5/tasks/cancel':{const t=demoTasks.find(t=>t.ID===b.id);if(t)t.Status='cancelled';return {}}
 case 'ps5/tasks/clear-completed':{for(let i=demoTasks.length-1;i>=0;i--)if(demoTasks[i].Status==='done')demoTasks.splice(i,1);return {}}
 case 'ps5/tasks/retry':{
   const old=demoTasks.find(t=>t.ID===b.id);
   if(!old.RetryID){old.RetryID=String(++demoID);demoTasks.push({...old,ID:old.RetryID,RetryID:'',Status:'queued',Bytes:0,Total:0,Speed:0});}
   return {id:old.RetryID};
 }
 case 'ps5/tasks/add':{
   for(const item of b.items) demoTasks.push({ID:String(++demoID),Overwrite:b.overwrite===true,Kind:b.kind==='move'?'move':b.srcFs!=='/'&&b.dstFs==='/'?'download':'copy',Item:item,Source:b.srcFs,Destination:b.dstFs,TargetDir:b.targetDir,Status:'queued',Bytes:0,Total:0,Speed:0});
   return {count:b.items.length};
 }
 case 'ps5/tasks/list':{
   const task=demoTasks.find(t=>t.Status==='running'||t.Status==='queued');
   if(task){
     if(task.Status==='queued'){task.Status='running';task.start=Date.now();task.Total=3*1024*1024;}
     task.Speed=1024*1024;task.Bytes=Math.min(task.Total,(Date.now()-task.start)*task.Speed/1000);
     if(task.Bytes>=task.Total){
       const dest=[task.TargetDir,task.Item.Path.split('/').pop()].filter(Boolean).join('/');
       const src=stores[task.Source],dst=stores[task.Destination],start=task.Item.Path;
       task.Skipped=[];
       for(const key of Object.keys(src).filter(k=>k===start || task.Item.Dir && k.startsWith(start+'/'))){
        const end=dest+key.slice(start.length),value=src[key];
        if(Object.hasOwn(dst,end) && (value!==null || dst[end]!==null) && !task.Overwrite){task.Skipped.push(key);continue}
        dst[end]=value;if(task.Kind==='move' && value!==null)delete src[key];
       }
       if(task.Kind==='move')for(const key of Object.keys(src).sort().reverse())if((key===start||key.startsWith(start+'/'))&&src[key]===null&&!Object.keys(src).some(k=>k.startsWith(key+'/')))delete src[key];
       task.Status=task.Skipped.length?'skipped':'done';task.Speed=0;
     }
   }
   return {tasks:[...demoTasks].reverse().slice(0,b.limit||Infinity),total:demoTasks.length};
 }
 case 'job/status':return {finished:true,success:true};
 default:throw Error(method);
 }}
"""
# Read config/providers from the same binary that supplies the production UI.
providers = []
for provider in json.load(sys.stdin)["providers"]:
    if provider.get("Hide"):
        continue
    keys = ("Name", "Help", "Type", "Required", "DefaultStr", "IsPassword",
            "Sensitive", "Examples", "Exclusive")
    options = [{key: option[key] for key in keys if key in option}
               for option in provider["Options"]
               if not option["Advanced"] and not (option["Hide"] & 1)]
    providers.append(dict(Name=provider["Name"], Description=provider["Description"], Options=options))
snapshot = json.dumps(providers, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")
mock = mock.replace("DEMO_PROVIDERS", snapshot)
app=app[:app.index('async function rc(')]+'const reconnecting = false;\n'+mock+app[app.index('function size('):]
app=app[:app.index('async function uploadTo(')]+'''async function uploadTo(fs,remote,file,overwrite){const key=join(remote,file.name),skip=!overwrite && Object.hasOwn(stores[fs],key);if(!skip)stores[fs][key]=await file.text();demoTasks.push({ID:String(++demoID),Kind:'upload',Item:{Path:file.name},Source:'',Destination:fs,TargetDir:remote,Status:skip?'skipped':'done',Skipped:skip?[file.name]:[],Bytes:file.size,Total:file.size});}
'''+app[app.index('async function uploadSelection'): ]
import re
# Static media fixtures stay in the browser; the live app streams from rclone.
import base64
demo_media = {
    "data/rclone/Preview.png": ("image/png", root / "assets/branding/icon0.png"),
    "data/rclone/Preview.mp4": ("video/mp4", root / "docs/demo/fixtures/preview.mp4"),
}
media_urls = {name: "data:" + mime + ";base64," + base64.b64encode(file.read_bytes()).decode()
              for name, (mime, file) in demo_media.items()}
start = app.index("function mediaURL(")
end = app.index("const viewer", start)
app = app[:start] + ("const demoMedia=" + json.dumps(media_urls) +
    "; for(const path of Object.keys(demoMedia))stores['/'][path]='';" +
    "function mediaURL(p,item){return demoMedia[item.Path]||'';}\n") + app[end:]
modules=[(web/name).read_text() for name in ['i18n.js','navigation.js','settings.js','storage-manager.js','backup.js']]+[app]
app='\n'.join(re.sub(r'^export \{[^}]*\};|^import [^;]*;','',module,flags=re.M).replace('export function ','function ') for module in modules)
html=(web/'index.html').read_text()
html=re.sub(r'<link\s+rel="stylesheet"\s+href="style.css"\s*/?>',lambda _: '<style>'+(web/'style.css').read_text()+'</style>',html)
html=re.sub(r'<script defer src="app-compat.js"></script\s*>',lambda _: '<script>'+app+'</script>',html)
html=html.replace('离线演示 · 使用示例文件，可预览和双向复制。新增存储仅在当前页面有效，请勿填写真实凭据。','演示使用示例文件。可双向复制或试建存储，刷新后还原。请勿输入真实凭据。')
html=html.replace('name="clientID" required','name="clientID" value="demo-client" readonly required').replace('name="secret" type="password"','name="secret" value="demo-secret" readonly type="password"').replace('name="token" type="password"',"""name="token" value='{&quot;access_token&quot;:&quot;demo&quot;,&quot;refresh_token&quot;:&quot;demo&quot;}' readonly type="password" """)
html=html.replace('在有浏览器的电脑上使用 rclone v1.76.0 和自己的 Google 桌面应用 OAuth 凭据。将下方占位符替换为实际值，运行命令后在浏览器登录。','演示已填入模拟授权结果。实际部署时，在电脑上运行下列命令完成 Google 登录，再回填结果。')
import base64
html=html.replace('"icon.png"','"data:image/png;base64,'+base64.b64encode((web/'icon.png').read_bytes()).decode()+'"')
(root / 'docs/demo/index.html').write_text(html)
