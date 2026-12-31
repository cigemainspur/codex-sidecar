async function startSidecar(){
const strings=await fetch('/locales/en.json').then(r=>r.json())
let english=false
const tr=key=>english && Object.hasOwn(strings,key)?strings[key]:key

function rulesStatus(value){
 if(!english)return value
 return tr(value)?.replace(/^已发布 (\d+) 条 · 超限跳过 (\d+) 条 · 信任与模型行为待验证$/, 'Published $1 · Skipped $2 oversized rules · Verify hook trust and behavior')
}
const $=id=>document.getElementById(id)
let i=0,j=0,d,mode,drafts={},key=()=>i+'-'+j
async function api(op,value,extra={}){let a=await(await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,value,i,j,write:$('write').checked,mode:$('mode').value,production:$('prod').checked,...extra})})).json();if(a.error)throw Error(tr(a.error));return a}
window.onunhandledrejection=e=>alert(e.reason.message)
function choose(n,m){drafts[key()]=$('task').value;i=n;j=m;$('mode').value='';$('prod').checked=false;$('write').checked=false;$('task').value=drafts[key()]||'';draw()}
let following=true,lastKey=''
const status=r=>r.releasing?tr('释放中'):r.stopping?tr('停止中'):r.busy?tr(r.phase)||tr('执行中'):r.desktop?tr('桌面接管'):tr(r.phase)||(r.id?tr('已关联'):tr('待分配'))
function tick(){
 if(!d?.projects[i])return
 let r=d.projects[i].roles[j],el=$('clock')
 el.textContent=status(r)+(r.started?' · '+Math.max(0,Math.floor(((r.busy?Date.now():r.ended||r.started)-r.started)/1000))+tr(' 秒'):'')
}
function draw(){document.querySelector('main').hidden=false;
let p=d.projects[i],r=p.roles[j],name=x=>x.dir===d.selfProject?'Codex Sidecar':x.dir.split('/').pop()||'/'
$('projects').replaceChildren(...d.projects.map((x,n)=>new Option(name(x),n)));$('projects').value=i
$('title').textContent=name(p)+(d.readOnly?' · '+d.readOnly:'');$('path').textContent=p.dir;$('cards').replaceChildren()
p.roles.forEach((s,n)=>{let b=document.createElement('button');b.innerHTML='<em></em><i></i><b></b><p></p>';b.children[0].textContent=status(s);b.children[1].textContent=['PM','</>','QA','OPS','LEAD'][n];b.style.setProperty('--bg',['#ffe2c7','#d4e5ff','#c7f2e2','#e8dafa','#ffe7af'][n]);b.children[2].textContent=tr(s.name);b.lastChild.textContent=tr(s.desc);b.className=n===j?'on':'';let brief=document.createElement('span'),last=s.events?.filter(x=>x.type!=='状态').at(-1);brief.textContent=s.busy&&last?tr(last.type)+' · '+last.text.trim():s.busy?tr('正在等待事件'):s.desktop?tr('工作台暂停派发'):s.released?tr('工作台已断开'):s.id?tr('工作台空闲'):tr('首次发送后建立会话');b.append(brief);b.onclick=()=>choose(i,n);$('cards').append(b)})
$('role').textContent=tr(r.name);$('roleText').textContent=d.team.roles[j]+'\n'+r.prompt;$('info').textContent=r.id?tr('Codex 会话 · ')+r.id+tr('　仅显示本页派发记录'):tr('首次发送时新建 Codex 会话，也可先选择已有会话')
let feed=$('feed'),old=feed.scrollTop
 if(lastKey!==key()){following=true;lastKey=key()}
 $('follow').textContent=following?tr('自动跟随 ✓'):tr('跳到最新')
 feed.replaceChildren(...(r.events||[]).map(e=>{let line=document.createElement('div');line.dataset.type=e.type;for(let [t,v] of [['time',new Date(e.time).toTimeString().slice(0,8)],['b',tr(e.type)],['span',e.text]]){let el=document.createElement(t);el.textContent=v;line.append(el)}return line}))
 if(!feed.childElementCount)feed.textContent=tr('下次派发后，这里将实时显示进度消息、命令输出、文件变更和工具调用。')
 feed.scrollTop=following?feed.scrollHeight:old;tick()
 $('halt').hidden=!r.busy;$('halt').disabled=!!(r.stopping||r.releasing)
 $('handoff').hidden=!r.id;$('handoff').disabled=!!(r.releasing||r.stopping)
 $('handoff').textContent=r.desktop?tr('交回工作台'):r.busy?tr('停止并交给桌面'):tr('交给桌面')
 $('bind').disabled=!!(r.desktop||r.busy);$('edit').disabled=!!r.busy
 if(r.desktop&&!r.busy)$('info').textContent+=tr(' · 请在 Codex 打开原会话或点重试。')
 let historyTop=$('history').scrollTop
 $('history').replaceChildren(...r.log.map((v,n)=>{let a=document.createElement('article');a.textContent=v;if(n%2){let b=document.createElement('button');b.textContent=tr('复制结果');b.onclick=()=>navigator.clipboard.writeText(v);let h=document.createElement('button');h.textContent=tr('交接给…');h.onclick=()=>handover(v);a.append(document.createElement('br'),b,h)}return a}));$('history').scrollTop=r.busy&&historyTop?historyTop:1e8
syncUI();$('send').textContent=r.busy?tr('执行中…'):tr('发送给')+tr(r.name);$('send').disabled=r.desktop||p.deploying||p.roles.some(s=>s.busy);$('task').placeholder=[tr('例如，走查首次登录流程，列出体验问题和验收条件'),tr('描述需求或粘贴问题，要求定位根因并修复'),tr('粘贴修复结果，执行集成测试并报告证据'),tr('检查发布前置条件，列出回滚步骤'),tr('汇总需求、缺陷与验收进度，指出下一责任人')][j]
}
$('projects').onchange=e=>choose(+e.target.value,0)
async function dialog(op,h,n){
 mode=op;$('heading').textContent=h;$('note').textContent=n;$('form').replaceChildren();let a=document.createElement(op==='prompt'?'textarea':op==='bind'?'select':'input');$('form').append(a);$('modal').showModal()
 if(op==='prompt'){a.rows=9;a.value=d.projects[i].roles[j].prompt;let b=document.createElement('button');b.textContent=tr('恢复默认');b.onclick=()=>a.value=d.defaults[j][2];$('form').append(b)}
 else if(op==='bind'){a.add(new Option(tr('下次发送时新建会话'),''));a.disabled=true;let data=await api('list');for(let t of data.result)a.add(new Option(t.name+' · '+t.id.slice(-6),t.id));a.value=d.projects[i].roles[j].id||'';a.disabled=false;$('note').textContent+=tr('　找到 ')+data.result.length+tr(' 个会话。')}
 else a.placeholder=tr('输入本机绝对路径，例如 /Users/example/Documents/demo')
}
$('openBtn').onclick=()=>dialog('open',tr('打开已有项目'),tr('填写已有文件夹路径，保留项目文件。'))
$('newBtn').onclick=()=>dialog('new',tr('新建项目'),tr('在已有父目录下创建空文件夹，自动配好五个角色。'))
$('edit').onclick=()=>dialog('prompt',tr('角色提示词 · ')+tr(d.projects[i].roles[j].name),tr('只影响当前项目的这个角色。下一次派发时作为开发者指令传给 Codex。'))
$('bind').onclick=()=>dialog('bind',tr('选择本目录的 Codex 会话'),tr('切换后原日志归档到原生角色管理。请确认桌面已释放该会话，再交给 Web 执行。'))
$('cancel').onclick=()=>$('modal').close()
$('ok').onclick=async()=>{let a=$('form').firstChild;if(a.disabled)return;if(mode==='bind'&&a.value&&!confirm(tr('确认已在桌面释放此会话，允许后续由 Web 执行？')))return;d=await api(mode,a.value.trim());$('modal').close();if(Number.isInteger(d.result))choose(d.result,0);else draw()}
$('send').onclick=async()=>{let v=$('task').value.trim();if(!v)return;if(d.projects[i].roles[j].id&&!confirm(tr('将向关联会话追加任务，请确认桌面端没有同时运行该会话。')))return;let before=key();$('send').disabled=true
 try{d=await api('run',v);if(before===key()){$('task').value='';$('write').checked=false;$('prod').checked=false}else drafts[before]=''}finally{draw()}}

$('follow').onclick=()=>{following=!following;draw()}
$('copy').onclick=()=>navigator.clipboard.writeText($('feed').innerText)
$('halt').onclick=async()=>{let r=d.projects[i].roles[j];if(confirm(tr('停止当前任务？已经执行的操作不会撤销。'))){d=await api('stop',r.started);draw()}}
$('handoff').onclick=async()=>{let r=d.projects[i].roles[j]
 if(!confirm(r.desktop?tr('请确认已在桌面端关闭此会话，再交回工作台。'):(r.busy?tr('将停止当前任务，已做的修改保留。'):'')+tr('工作台将暂停派发。请在桌面端打开原会话或点重试。')))return
 d=await api(r.desktop?'take':'handoff',r.id);draw()}
let init=true
async function refresh(){
 let before=d,a=await api('state')
 if(before!==d)return
 if(!a.projects.length){d=a;document.querySelector('main').hidden=true;return}
 if(init){init=false;let latest=0;a.projects.forEach((p,m)=>p.roles.forEach((r,n)=>{let t=r.busy?Infinity:r.started||r.log.length;if(t>latest){i=m;j=n;latest=t}}))}
 if(JSON.stringify(d)!==JSON.stringify(a)){d=a;draw()}
}
// Only translate interface text. Keep option values, prompts, IDs and drafts unchanged.
const selector=$('language')
const labels=[]
const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
for(let n=walker.nextNode();n;n=walker.nextNode()){
 const key=n.data.trim()
 if(Object.hasOwn(strings,key))labels.push([n,n.data,key])
}
function localize(){
 const language=selector.value
 english=language==='en'||(language==='system'&&!navigator.language.toLowerCase().startsWith('zh'))
 document.documentElement.lang=english?'en':'zh-Hans'
 for(const [node,original,key] of labels)node.data=original.replace(key,tr(key))
 for(const option of $('mode').options)option.text=tr(option.value)
 if(d?.projects[i])draw()
 if(typeof stream!=='undefined')$('conn').textContent=stream.readyState===1?tr('● 实时连接'):tr('正在连接')
}
selector.value=localStorage.getItem('sidecar.language')||'system'
selector.onchange=()=>{localStorage.setItem('sidecar.language',selector.value);localize()}
const stream=new EventSource('/events')
localize()
stream.onmessage=()=>{$('conn').textContent=tr('● 实时连接');refresh()}
stream.onerror=()=>{$('conn').textContent=tr('重连中 · 定时刷新')}
setInterval(tick,1000)
setInterval(()=>refresh().catch(()=>{$('conn').textContent=tr('服务暂不可用')}),4000)
refresh()
const project=()=>d.projects[i],role=()=>project().roles[j]
function syncUI(){
 const p=project(),el=$('mode')
 if(!el.value){el.replaceChildren(...d.modes.map(x=>new Option(tr(x),x)));el.value=['讨论','讨论','测试','排查','讨论'][j]}
 const m=el.value
 $('perm').hidden=!(j===1&&(m==='开发'||m==='讨论'&&!p.flags.discussion)||j===2&&m==='测试')
 if($('perm').hidden)$('write').checked=false
 $('prodBox').hidden=!p.flags.prod
 $('hint').textContent=m==='发布'?tr('只读审核，实际部署需单独批准'):$('write').checked?tr('工作区可写'):tr('只读')
 $('lessons').textContent=tr('经验库 · ')+p.lessons.filter(l=>l.status==='待确认').length+tr(' 待确认')
 $('bugs').textContent=tr('缺陷池 · ')+p.issues.filter(x=>x.state!=='已关闭').length+tr(' 待办')
}
$('mode').onchange=()=>{$('write').checked=false;syncUI()};$('write').onchange=syncUI
const body=$('body')
function el(tag,text='',parent=body,cls=''){let e=document.createElement(tag);e.textContent=text;e.className=cls;parent.append(e);return e}
function panel(title){$('caption').textContent=title;body.replaceChildren();if(!$('desk').open)$('desk').showModal();$('desk').scrollTop=0}
$('close').onclick=()=>$('desk').close()
function btn(title,fn,parent=body,blue=false){const b=el('button',title,parent,blue?'blue':'');b.onclick=async()=>{b.disabled=true;try{await fn()}finally{b.disabled=false}};return b}
function field(name,value='',rows=0,parent=body){
 const a=el('label',name,parent),e=el(rows?'textarea':'input','',a);e.value=value||'';if(rows)e.rows=rows;return e
}
function select(values,val,parent=body){let e=el('select','',parent);e.replaceChildren(...values.map(x=>new Option(tr(x),x)));e.value=val;return e}
async function commit(op,v,reopen){d=await api(op,v);draw();if(reopen)await reopen();else $('desk').close()}
function handover(text){
 panel(tr('交接结果 · 选择下一位'))
 el('p',tr('交接内容进入对方的任务草稿，确认后再发送。'))
 project().roles.forEach((r,n)=>{if(n!==j)btn(tr(r.name),()=>{let from=tr(role().name);choose(i,n);$('task').value+=english?'\nNotes from '+from+' (reference only)\n'+text+'\nTask: ':'\n来自'+from+'的记录（仅供参考）\n'+text+'\n请完成：';$('desk').close();$('task').focus()})})
}
const names=()=>[tr('01  团队通用规则'),tr('02  角色职责与通用经验'),tr('03  项目规则与权限'),tr('04  当前任务与单次经验')]
async function preview(){
 let k=key(),a=await api('preview',$('task').value.trim());if(key()!==k)return;panel(tr('本次指令 · ')+tr(role().name))
 el('p',a.result.writing?tr('本次可写入项目'):tr('本次只读'))
 btn(tr('编辑团队与角色'),teamForm);btn(tr('编辑项目层'),projectForm);btn(tr('编辑本次任务'),()=>{$('desk').close();$('task').focus()})
 a.result.layers.forEach((v,n)=>{el('h3',names()[n]);el('pre',v)})
}
$('edit').onclick=$('preview').onclick=preview
function teamForm(){
 panel(tr('团队与角色 · ')+tr(role().name))
 el('p',tr('所有项目共享，包括以后新建的项目。切勿填入具体项目的路径、凭据或私有约定。'),body,'notice')
 let common=field(tr('01　团队通用规则'),d.team.common,7),roleText=field('02　'+tr(role().name)+tr(' · 角色模板'),d.team.roles[j],7)
 btn(tr('保存到团队'),()=>{if(confirm(tr('对所有项目的后续任务生效，确认保存？')))return commit('settings',{scope:'team',common:common.value,role:roleText.value})},body,true)
}
$('rules').onclick=teamForm
function projectForm(){
 const p=project();panel(tr('03　项目规则 · ')+(p.dir===d.selfProject?'Codex Sidecar':p.dir.split('/').pop()))
 el('p',p.dir+tr('　仅影响当前项目。更改后需重新收集发布证据。'))
 const rules=field(tr('所有角色共享'),p.rules,5),prompt=field(tr(role().name)+tr(' · 仅此项目的补充职责'),role().prompt,3)
 const grid=el('div','',body,'grid'),config={},flags={}
 let captions={branch:tr('开发分支'),main:tr('生产分支'),exclude:tr('默认排除分支'),environment:tr('测试环境'),test:tr('测试命令'),reviewer:tr('发布审批人')}
 for(const [k,v] of Object.entries(p.config))config[k]=field(captions[k],v,0,grid)
 el('h3',tr('执行与验收规则'))
 el('p',tr('讨论与排查默认只读。直推仅影响方案建议，生产资料仅限已授权的只读分析。网络不会自动开放，部署需额外配置脚本并逐次确认。'))
 let g=el('div','',body,'grid')
 for(let [k,v] of Object.entries(d.labels)){let l=el('label','',g),c=el('input','',l);c.type='checkbox';c.checked=p.flags[k];l.append(tr(v));flags[k]=c}
 btn(tr('保存项目设置'),()=>commit('settings',{scope:'project',rules:rules.value,prompt:prompt.value,config:Object.fromEntries(Object.entries(config).map(([k,e])=>[k,e.value])),flags:Object.fromEntries(Object.entries(flags).map(([k,e])=>[k,e.checked]))}),body,true)
}
$('project').onclick=projectForm
function lessons(){
 panel(tr('经验库 · ')+tr(role().name))
 el('p',tr('发任务时识别“以后、下次、记住”等纠正用语，生成待确认草稿。单次经验只在下一次成功派发时附加。所有经验按角色应用。'))
 const e=field(tr('新增候选经验'), '',2)
 btn(tr('添加到待确认'),()=>commit('learn',e.value,lessons),body,true)
 const all=[...project().lessons,...d.team.lessons].sort((a,b)=>b.date-a.date)
 for(const l of all){
 let card=el('article'),who=tr(project().roles[l.j].name)
 el('b',[who,tr(l.scope)||tr('未指定'),tr(l.status)].join(' · '),card)
 if(l.status==='待确认'){
 const text=field(tr('核对并修改规则'),l.rule,3,card)
 for(const scope of ['单次','项目','通用'])btn({单次:tr('仅下次'),项目:tr('当前项目'),通用:tr('所有项目的')+who}[scope],()=>{
 if(scope==='通用'&&!confirm(tr('确认已去除项目特有信息，应用到所有项目的该角色？')))return
 return commit('lesson',{id:l.id,scope,rule:text.value},lessons)},card)
 }else el('p',l.rule,card)
 if(['生效','待确认'].includes(l.status))btn(l.status==='生效'?tr('撤销'):tr('忽略'),()=>commit('lesson',{id:l.id,scope:'撤销'},lessons),card)
 }
}
$('lessons').onclick=$('remember').onclick=lessons
function issues(){
 panel(tr('缺陷池 · ')+tr(role().name));el('p',tr('自动收集按约定格式返回的缺陷，也可手动补录。独立验收开启时，切换 QA 角色后填写复测证据才能关闭。'))
 let title=field(tr('缺陷标题')),detail=field(tr('环境、复现步骤、预期与实际、证据'),'',2),priority=select(['P0','P1','P2','P3'],'P2')
 btn(tr('登记'),()=>commit('issue',{title:title.value,detail:detail.value,priority:priority.value},issues),body,true)
 for(const x of [...project().issues].reverse()){
 const c=el('article');el('b',[x.id,x.priority,x.title].join(' · '),c);el('p',tr(x.source)+tr(' 发现 · ')+x.detail,c)
 const owner=select(project().roles.map(r=>r.name),x.owner,c),state=select(['待处理','修复中','待复测','已关闭'],x.state,c),evidence=field(tr('处理记录与复测证据'),x.evidence,2,c)
 btn(tr('更新'),()=>commit('update',{id:x.id,state:state.value,owner:owner.value,evidence:evidence.value},issues),c)
 btn(tr('带入负责人草稿'),()=>{choose(i,project().roles.findIndex(r=>r.name===owner.value));$('task').value+='\n'+[x.id,x.title,x.detail,x.evidence].join('\n');$('desk').close()},c)
 }
}
$('bugs').onclick=issues
async function release(){
 panel(tr('发布检查'));let g
 try{g=(await api('inspect')).result}catch{el('p',tr('此目录尚无可读取的 Git 提交，不能发布。'));return}
 let p=project(),r=p.release.sha===g.sha&&p.release.branch===g.branch?p.release:{}
 el('p',tr('当前分支 ')+g.branch+' · '+g.sha)
 el('pre',g.trees.map(t=>t.dir+'\n'+t.head+' · '+t.changes+tr(' 项变化')).join('\n'))
 if(g.dirty)el('p',tr('当前目录有未提交变更，不能放行。'),body,'notice')
 el('p',tr('请填写可核验的报告或记录。证据由人确认，系统核对提交与必填项；切换至 QA 填写独立验收。'))
 const fields={}
 for(let [k,name] of Object.entries({scope:tr('发布范围与审批记录'),artifact:tr('制品标识或摘要'),integration:tr('集成测试'),build:tr('镜像构建'),smoke:tr('启动冒烟'),qa:tr('独立 QA 验收'),trees:tr('工区审查与排除项'),rollback:tr('回滚方案')})){
 if((k==='qa'&&!p.flags.qa)||(k==='trees'&&!p.flags.trees)||(['build','smoke'].includes(k)&&!p.flags.build))continue
 let f=field(name,r[k]);fields[k]=f;if(k==='qa'&&j!==2)f.disabled=true
 }
 btn(tr('保存证据'),()=>commit('evidence',{sha:g.sha,branch:g.branch,...Object.fromEntries(Object.entries(fields).map(([k,e])=>[k,e.value]))},release),body,true)
 btn(tr('检查已保存的证据'),async()=>{await api('gate');alert(tr('版本、必填证据和高优先级缺陷检查通过。未执行部署。'))})
 if(j===3&&p.flags.auto)btn(tr('确认部署已保存版本'),async()=>{await api('gate');if(prompt(tr('核实已保存的制品 ')+r.artifact+tr('。输入当前提交前 8 位批准发布'))===g.sha.slice(0,8))await commit('deploy',JSON.stringify(r))})
}
$('release').onclick=release
$('audit').onclick=()=>{panel(tr('活动记录'));for(let a of [...project().audit].reverse())el('article',new Date(a.time).toLocaleString()+'　'+a.action);if(!project().audit.length)el('p',tr('还没有项目配置和交接记录。'))}


$('native').onclick=()=>nativePanel()
async function nativePanel(cwd=project().rootRealpath,archived=false,cursor=null){
 const p=project(),target={projectId:p.projectId,expectedRevision:d.revision}
 const request=(op,value)=>api(op,value,target)
 panel(tr('原生角色管理 · ')+p.dir)
 el('p',tr('在 Codex 发送消息。此处只管理后续提交，历史指令可能仍有影响。高冲突岗位建议新建会话。原生单次经验未开放。'))
 el('p',tr(d.readOnly)||rulesStatus(d.nativeStatus),body,'notice')
 async function change(op,value,question){
  if(!confirm(question))return
  d=await request(op,{...value,confirm:true})
  draw()
  await nativePanel(cwd,archived,cursor)
 }
 for(const [scope,label,on] of [['global',tr('全局'),d.nativeEnabled],['project',tr('此项目'),p.nativeEnabled]]){
  btn((on?tr('停用'):tr('开启'))+label+tr('注入'),()=>change('nativeSwitch',{scope,enabled:!on},
   label+tr('注入将')+(on?tr('暂停。'):tr('开启。全局和项目同时开启时，已确认的原生绑定将发布规则。请先核对规则及范围。'))))
 }
 function controls(id,parent,params){
  const b=p.bindings.find(x=>!x.endAt&&x.sessionKey==='local:'+id)
  const role=p.roles.find(x=>x.roleId===b?.roleId)
  el('p',!id?tr('仅预览'):!b?tr('未分配'):tr(role.name)+(b.owner==='web'?tr(' · Web 执行，请先交给桌面'):b.enabled&&p.nativeEnabled&&d.nativeEnabled?' · '+rulesStatus(d.nativeStatus):tr(' · 注入已停用')),parent)
  const choice=select(p.roles.map(r=>r.name),role?.name||p.roles[j].name,parent)
  const roleId=()=>p.roles[choice.selectedIndex].roleId
  const preview=el('div','',parent)
  choice.onchange=()=>preview.replaceChildren()
  btn(tr('预览与复制'),async()=>{
   const {result}=await request('effectivePolicy',{id,roleId:roleId()})
   preview.replaceChildren()
   const receipt=result.receipt
   el('p',tr('预览 v')+result.revision+' · '+(tr(result.reason)||tr('仅行为约定，权限由宿主控制。'))+(receipt?tr(' 此会话最后 Hook 回执 v')+receipt.revision+' · '+new Date(receipt.time).toLocaleString():tr(' 暂无 Hook 回执')),preview)
   btn(tr('复制规则'),()=>navigator.clipboard.writeText(result.text),preview)
   result.layers.forEach((text,n)=>{el('b',[tr('团队'),tr('角色'),tr('项目')][n],preview);el('pre',text,preview)})
  },parent)
  if(!id||b?.owner==='web')return
  if(params)btn(b?tr('确认改派或启用'):tr('绑定'),()=>change('assign',{...params,id,roleId:roleId()},
   tr('确认将 ')+id+tr(' 分配给 ')+choice.value+tr('？原 Web 槽如已交接将归档并腾空。')),parent)
  if(b)btn(tr('解绑'),()=>change('unassign',{id},tr('解除 ')+id+tr(' 的原生绑定？历史上下文仍可能存在。')),parent)
 }
 const manual=el('details')
 el('summary',tr('手动复制角色规则（无需插件或会话目录）'),manual)
 controls('',manual)
 el('h3',tr('已绑定的原生会话'))
 for(const b of p.bindings.filter(x=>!x.endAt&&x.owner==='native')){
  const row=el('article')
  el('b',b.sessionKey.slice(6)+' · '+b.cwd,row)
  controls(b.sessionKey.slice(6),row)
 }
 btn(tr('查看归档日志'),()=>{
  panel(tr('Web 历史记录'))
  for(const h of p.history)el('pre',[h.sessionKey||tr('未绑定'),h.roleId,...h.log,...h.events.map(x=>x.text)].join('\n'))
 })
 el('h3',tr('只读会话目录'))
 const dirs=select([p.rootRealpath,...p.approvedWorktrees],cwd)
 dirs.onchange=()=>nativePanel(dirs.value)
 btn(tr('核准工区'),()=>{
  const path=prompt(tr('输入工区规范绝对路径'))
  if(path)return change('approveWorktree',{cwd:path},tr('允许此目录绑定并共享本项目规则？\n')+path)
 })
 btn(archived?tr('返回常规'):tr('查看归档'),()=>nativePanel(cwd,!archived))
 const list=el('div'),params={cwd,archived,cursor}
 try{
  const {result}=await request('catalog',params)
  for(const t of result.data){
   const row=el('article','',list)
   el('b',t.name+' · '+tr(t.state)+' · '+t.id,row)
   controls(t.id,row,params)
  }
  if(!result.data.length)el('p',tr('本页无匹配会话'),list)
  if(cursor)btn(tr('第一页'),()=>nativePanel(cwd,archived),list)
  if(result.nextCursor)btn(tr('下一页'),()=>nativePanel(cwd,archived,result.nextCursor),list)
 }catch(e){el('p',tr('目录不可用 · ')+e.message,list)}
}

}
startSidecar().catch(error=>{document.getElementById('conn').textContent=error.message})
