const $ = (root, selector) => root.querySelector(selector);
const notice = document.querySelector('#notice');
const panes = [];
const join = (...parts) => parts.filter(Boolean).join('/');
const local = '/';
let localStart = 'data/rclone';
const message = error => error.message || String(error);

async function rc(method, body = {}) {
  const response = await fetch('/' + method, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw Error(detail.error || 'HTTP ' + response.status);
  }
  return response.json();
}

function size(bytes) {
  if (bytes < 0) return '—';
  if (bytes < 1024) return bytes + ' B';
  const unit = Math.min(4, Math.floor(Math.log(bytes) / Math.log(1024)));
  return (bytes / 1024 ** unit).toFixed(1) + ' ' + ['B','KiB','MiB','GiB','TiB'][unit];
}

async function preview(p, item) {
  const dialog = document.querySelector('#viewer');
  $(dialog,'h2').textContent = item.Name;
  $(dialog,'p').textContent = size(item.Size) + ' · ' + new Date(item.ModTime).toLocaleString();
  const content = $(dialog,'pre');
  content.textContent = '正在读取…';
  const request = ++preview.sequence;
  dialog.showModal();
  try {
    const result = await rc('ps5/preview', {fs:p.fs, remote:item.Path});
    if (request === preview.sequence) content.textContent = result.binary ? '二进制文件，无文本预览。' : result.text + (result.truncated ? '\n…仅显示前 64 KiB' : '');
  } catch (error) { if (request === preview.sequence) content.textContent = message(error); }
}
preview.sequence = 0;

function updateButtons() {
  for (const p of panes) {
    const other = panes.find(x => x !== p);
    $(p.el,'footer span').textContent = p.selected.size ? '已选 ' + p.selected.size + ' 项' : p.items.length + ' 项';
    const count = p.selected.size;
    const side = p === panes[0] ? '右侧' : '左侧';
    $(p.el,'.copy').textContent = '复制' + (count ? ' ' + count + ' 项' : '') + '到' + side;
    $(p.el,'.destination').textContent = other ? '目标  ' + other.fs + other.path : '';
    $(p.el,'.copy').disabled = !p.selected.size || !p.ready || !other?.ready || copying;
  }
}

async function list(p) {
  const seq = ++p.sequence;
  p.ready = false;
  p.selected.clear();
  p.items = [];
  const area = $(p.el,'.list');
  area.textContent = '正在读取…';
  $(p.el,'code').textContent = p.fs + p.path;
  $(p.el,'.up').disabled = !p.path;
  updateButtons();
  try {
    const {list:items} = await rc('operations/list', {fs:p.fs, remote:p.path});
    if (seq !== p.sequence) return;
    p.items = (items || []).sort((a,b) => Number(b.IsDir)-Number(a.IsDir) || a.Name.localeCompare(b.Name));
    area.replaceChildren();
    for (const item of p.items) {
      const row = document.createElement('div');
      row.className = 'row';
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.setAttribute('aria-label','选择 ' + item.Name);
      check.onchange = () => { if (check.checked) p.selected.add(item); else p.selected.delete(item); updateButtons(); };
      const open = document.createElement('button');
      const icon = document.createElement('span');
      icon.className = 'kind';
      icon.textContent = item.IsDir ? '▸' : '·';
      open.append(icon,item.Name);
      open.onclick = () => { if (item.IsDir) { p.path=item.Path; list(p); } else preview(p,item); };
      const detail = document.createElement('small');
      detail.textContent = item.IsDir ? '目录' : size(item.Size);
      row.append(check,open,detail);
      area.append(row);
    }
    if (!p.items.length) area.textContent = '此目录为空';
    p.ready = true;
  } catch (error) { if (seq === p.sequence) area.textContent = '读取失败：' + message(error); }
  updateButtons();
}

let copying = false;
const fsPath = (fs, path) => fs + path;
async function copy(p, dst) {
  const items = [...p.selected];
  const target = {fs:dst.fs, path:dst.path};
  const source = p.fs;
  if (source === target.fs && items.some(item => {
    const dest = join(target.path,item.Name);
    return dest === item.Path || (item.IsDir && dest.startsWith(item.Path + '/'));
  })) { notice.textContent='请选择其他目标目录。'; return; }
  if (!confirm('复制 ' + items.length + ' 项到 ' + fsPath(target.fs,target.path) + '？目标中同名文件可能被覆盖。')) return;
  copying=true;
  updateButtons();
  let done=0;
  try {
    for (const item of items) {
      notice.textContent='正在复制 ' + item.Name + '（' + (done+1) + '/' + items.length + '）';
      const dest = join(target.path,item.Name);
      const job = item.IsDir
        ? await rc('sync/copy',{srcFs:fsPath(source,item.Path),dstFs:fsPath(target.fs,dest),createEmptySrcDirs:true,_async:true})
        : await rc('operations/copyfile',{srcFs:source,srcRemote:item.Path,dstFs:target.fs,dstRemote:dest,_async:true});
      for (;;) {
        const status = await rc('job/status',{jobid:job.jobid});
        if (status.finished) { if (!status.success) throw Error(status.error); break; }
        await new Promise(resolve => setTimeout(resolve,700));
      }
      done++;
    }
    notice.textContent='已复制 ' + done + ' 项。';
  } catch (error) { notice.textContent='已完成 ' + done + ' 项。' + message(error); }
  finally { copying=false; await list(dst); updateButtons(); }
}

for (const [index, title] of ['左侧','右侧'].entries()) {
  const el = document.querySelector('#pane').content.firstElementChild.cloneNode(true);
  const p = {el, fs:local, path:localStart, items:[], selected:new Set(), sequence:0, ready:false};
  panes.push(p);
  document.querySelector('#panes').append(el);
  $(el,'h2').textContent=title;
  const activate = () => panes.forEach(panel => panel.el.classList.toggle('active',panel===p));
  el.addEventListener('focusin',activate);
  el.addEventListener('pointerdown',activate);
  if (!index) activate();
  $(el,'.copy').onclick=()=>copy(p,panes[1-index]);
  $(el,'.refresh').onclick=()=>list(p);
  $(el,'.up').onclick=()=>{ p.path=p.path.split('/').slice(0,-1).join('/'); list(p); };
  $(el,'.storage').onchange=event=>{ p.fs=event.target.value; p.path=p.fs===local?localStart:''; list(p); };
}

async function storage(initial=false) {
  if (initial) {
    const paths = await rc('config/paths');
    localStart = paths.config.split('/').slice(1,-1).join('/');
    panes.forEach(p => { p.path = localStart; });
  }
  const {remotes} = await rc('config/listremotes');
  for (const [i,p] of panes.entries()) {
    const select=$(p.el,'.storage');
    select.replaceChildren(new Option('本地文件系统',local), ...(remotes||[]).map(name=>new Option(name,name+':')));
    if (initial && i===1 && remotes?.length) {p.fs=remotes[0]+':';p.path='';}
    select.value=p.fs;
  }
}

const dialog=document.querySelector('#config');
const form=$(dialog,'form');
const fields=form.elements;
for (const btn of document.querySelectorAll('.close')) btn.onclick=()=>btn.closest('dialog').close();
document.querySelector('#add').onclick=()=>{ $(form,'output').textContent=''; dialog.showModal(); };
function switchType() {
  const ssh=fields.type.value==='sftp';
  $(form,'#ssh').hidden=!ssh;
  const drive = fields.type.value === 'drive';
  $(form,'#drive').hidden = !drive;
  $(form,'#drive').disabled = !drive;
  $(form,'#account').hidden = drive;
  $(form,'#endpoint').hidden=ssh || drive;
  fields.url.disabled=ssh || drive;
  fields.host.required=ssh;
}
fields.type.onchange=switchType;
switchType();
dialog.onclose=()=>{form.reset();switchType();};
form.onsubmit=async event=>{
  event.preventDefault();
  const submit=$(form,'.primary');
  submit.disabled=true;
  try {
    const name=fields.namedItem('name').value.trim();
    const {remotes}=await rc('config/listremotes');
    if ((remotes||[]).some(x=>x.toLowerCase()===name.toLowerCase())) throw Error('该配置名称已存在。');
    const type=fields.type.value;
    let parameters;
    if (type === 'drive') {
      let token;
      try { token=JSON.parse(fields.token.value.trim()); } catch { throw Error('请粘贴 authorize 输出的 JSON 对象。'); }
      if (!token?.access_token || !token.refresh_token) throw Error('授权结果需要 access_token 和 refresh_token。');
      parameters={client_id:fields.clientID.value.trim(),client_secret:fields.secret.value.trim(),token:JSON.stringify(token),
        config_refresh_token:false,config_change_team_drive:false};
    } else {
      parameters=type==='sftp'?{host:fields.host.value.trim(),port:fields.port.value||'22'}:{url:fields.url.value.trim(),vendor:'other'};
    parameters.user=fields.user.value;
    parameters.pass=fields.pass.value;
    }
    const result = await rc('config/create',{name,type,parameters,opt:{obscure:true,nonInteractive:true}});
    if (result.State || result.Error) throw Error('配置需要继续完成，请使用 rclone config 检查。');
    dialog.close();
    await storage();
    notice.textContent='已创建存储 '+name+'，可从任一侧的存储列表中选择。';
  } catch(error) { (dialog.open?$(form,'output'):notice).textContent=message(error); }
  finally {submit.disabled=false;}
};
storage(true).catch(error=>{notice.textContent=message(error);}).finally(()=>panes.forEach(list));
