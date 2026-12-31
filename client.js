
const $=id=>document.getElementById(id)
let i=0,j=0,d,mode,drafts={},key=()=>i+'-'+j
async function api(op,value,extra={}){let a=await(await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,value,i,j,write:$('write').checked,mode:$('mode').value,production:$('prod').checked,...extra})})).json();if(a.error)throw Error(a.error);return a}
window.onunhandledrejection=e=>alert(e.reason.message)
function choose(n,m){drafts[key()]=$('task').value;i=n;j=m;$('mode').value='';$('prod').checked=false;$('write').checked=false;$('task').value=drafts[key()]||'';draw()}
let following=true,lastKey=''
const status=r=>r.releasing?'释放中':r.stopping?'停止中':r.busy?r.phase||'执行中':r.desktop?'桌面接管':r.phase||(r.id?'已关联':'待分配')
function tick(){
 if(!d?.projects[i])return
 let r=d.projects[i].roles[j],el=$('clock')
 el.textContent=status(r)+(r.started?' · '+Math.max(0,Math.floor(((r.busy?Date.now():r.ended||r.started)-r.started)/1000))+' 秒':'')
}
function draw(){document.querySelector('main').hidden=false;
let p=d.projects[i],r=p.roles[j],name=x=>x.dir===d.selfProject?'Codex Sidecar':x.dir.split('/').pop()||'/'
$('projects').replaceChildren(...d.projects.map((x,n)=>new Option(name(x),n)));$('projects').value=i
$('title').textContent=name(p)+(d.readOnly?' · '+d.readOnly:'');$('path').textContent=p.dir;$('cards').replaceChildren()
p.roles.forEach((s,n)=>{let b=document.createElement('button');b.innerHTML='<em></em><i></i><b></b><p></p>';b.children[0].textContent=status(s);b.children[1].textContent=['PM','</>','QA','OPS','LEAD'][n];b.style.setProperty('--bg',['#ffe2c7','#d4e5ff','#c7f2e2','#e8dafa','#ffe7af'][n]);b.children[2].textContent=s.name;b.lastChild.textContent=s.desc;b.className=n===j?'on':'';let brief=document.createElement('span'),last=s.events?.filter(x=>x.type!=='状态').at(-1);brief.textContent=s.busy&&last?last.type+' · '+last.text.trim():s.busy?'正在等待事件':s.desktop?'工作台暂停派发':s.released?'工作台已断开':s.id?'工作台空闲':'首次发送后建立会话';b.append(brief);b.onclick=()=>choose(i,n);$('cards').append(b)})
$('role').textContent=r.name;$('roleText').textContent=d.team.roles[j]+'\n'+r.prompt;$('info').textContent=r.id?'Codex 会话 · '+r.id+'　仅显示本页派发记录':'首次发送时新建 Codex 会话，也可先选择已有会话'
let feed=$('feed'),old=feed.scrollTop
 if(lastKey!==key()){following=true;lastKey=key()}
 $('follow').textContent=following?'自动跟随 ✓':'跳到最新'
 feed.replaceChildren(...(r.events||[]).map(e=>{let line=document.createElement('div');line.dataset.type=e.type;for(let [t,v] of [['time',new Date(e.time).toTimeString().slice(0,8)],['b',e.type],['span',e.text]]){let el=document.createElement(t);el.textContent=v;line.append(el)}return line}))
 if(!feed.childElementCount)feed.textContent='下次派发后，这里将实时显示进度消息、命令输出、文件变更和工具调用。'
 feed.scrollTop=following?feed.scrollHeight:old;tick()
 $('halt').hidden=!r.busy;$('halt').disabled=!!(r.stopping||r.releasing)
 $('handoff').hidden=!r.id;$('handoff').disabled=!!(r.releasing||r.stopping)
 $('handoff').textContent=r.desktop?'交回工作台':r.busy?'停止并交给桌面':'交给桌面'
 $('bind').disabled=!!(r.desktop||r.busy);$('edit').disabled=!!r.busy
 if(r.desktop&&!r.busy)$('info').textContent+=' · 请在 Codex 打开原会话或点重试。'
 let historyTop=$('history').scrollTop
 $('history').replaceChildren(...r.log.map((v,n)=>{let a=document.createElement('article');a.textContent=v;if(n%2){let b=document.createElement('button');b.textContent='复制结果';b.onclick=()=>navigator.clipboard.writeText(v);let h=document.createElement('button');h.textContent='交接给…';h.onclick=()=>handover(v);a.append(document.createElement('br'),b,h)}return a}));$('history').scrollTop=r.busy&&historyTop?historyTop:1e8
syncUI();$('send').textContent=r.busy?'执行中…':'发送给'+r.name;$('send').disabled=r.desktop||p.deploying||p.roles.some(s=>s.busy);$('task').placeholder=['例如，走查首次登录流程，列出体验问题和验收条件','描述需求或粘贴问题，要求定位根因并修复','粘贴修复结果，执行集成测试并报告证据','检查发布前置条件，列出回滚步骤','汇总需求、缺陷与验收进度，指出下一责任人'][j]
}
$('projects').onchange=e=>choose(+e.target.value,0)
async function dialog(op,h,n){
 mode=op;$('heading').textContent=h;$('note').textContent=n;$('form').replaceChildren();let a=document.createElement(op==='prompt'?'textarea':op==='bind'?'select':'input');$('form').append(a);$('modal').showModal()
 if(op==='prompt'){a.rows=9;a.value=d.projects[i].roles[j].prompt;let b=document.createElement('button');b.textContent='恢复默认';b.onclick=()=>a.value=d.defaults[j][2];$('form').append(b)}
 else if(op==='bind'){a.add(new Option('下次发送时新建会话',''));a.disabled=true;let data=await api('list');for(let t of data.result)a.add(new Option(t.name+' · '+t.id.slice(-6),t.id));a.value=d.projects[i].roles[j].id||'';a.disabled=false;$('note').textContent+='　找到 '+data.result.length+' 个会话。'}
 else a.placeholder='输入本机绝对路径，例如 /Users/example/Documents/demo'
}
$('openBtn').onclick=()=>dialog('open','打开已有项目','填写已有文件夹路径，保留项目文件。')
$('newBtn').onclick=()=>dialog('new','新建项目','在已有父目录下创建空文件夹，自动配好五个角色。')
$('edit').onclick=()=>dialog('prompt','角色提示词 · '+d.projects[i].roles[j].name,'只影响当前项目的这个角色。下一次派发时作为开发者指令传给 Codex。')
$('bind').onclick=()=>dialog('bind','选择本目录的 Codex 会话','切换后原日志归档到原生角色管理。请确认桌面已释放该会话，再交给 Web 执行。')
$('cancel').onclick=()=>$('modal').close()
$('ok').onclick=async()=>{let a=$('form').firstChild;if(a.disabled)return;if(mode==='bind'&&a.value&&!confirm('确认已在桌面释放此会话，允许后续由 Web 执行？'))return;d=await api(mode,a.value.trim());$('modal').close();if(Number.isInteger(d.result))choose(d.result,0);else draw()}
$('send').onclick=async()=>{let v=$('task').value.trim();if(!v)return;if(d.projects[i].roles[j].id&&!confirm('将向关联会话追加任务，请确认桌面端没有同时运行该会话。'))return;let before=key();$('send').disabled=true
 try{d=await api('run',v);if(before===key()){$('task').value='';$('write').checked=false;$('prod').checked=false}else drafts[before]=''}finally{draw()}}

$('follow').onclick=()=>{following=!following;draw()}
$('copy').onclick=()=>navigator.clipboard.writeText($('feed').innerText)
$('halt').onclick=async()=>{let r=d.projects[i].roles[j];if(confirm('停止当前任务？已经执行的操作不会撤销。')){d=await api('stop',r.started);draw()}}
$('handoff').onclick=async()=>{let r=d.projects[i].roles[j]
 if(!confirm(r.desktop?'请确认已在桌面端关闭此会话，再交回工作台。':(r.busy?'将停止当前任务，已做的修改保留。':'')+'工作台将暂停派发。请在桌面端打开原会话或点重试。'))return
 d=await api(r.desktop?'take':'handoff',r.id);draw()}
let init=true
async function refresh(){
 let before=d,a=await api('state')
 if(before!==d)return
 if(!a.projects.length){d=a;document.querySelector('main').hidden=true;return}
 if(init){init=false;let latest=0;a.projects.forEach((p,m)=>p.roles.forEach((r,n)=>{let t=r.busy?Infinity:r.started||r.log.length;if(t>latest){i=m;j=n;latest=t}}))}
 if(JSON.stringify(d)!==JSON.stringify(a)){d=a;draw()}
}
const stream=new EventSource('/events')
stream.onmessage=()=>{$('conn').textContent='● 实时连接';refresh()}
stream.onerror=()=>{$('conn').textContent='重连中 · 定时刷新'}
setInterval(tick,1000)
setInterval(()=>refresh().catch(()=>{$('conn').textContent='服务暂不可用'}),4000)
refresh()
const project=()=>d.projects[i],role=()=>project().roles[j]
function syncUI(){
 const p=project(),el=$('mode')
 if(!el.value){el.replaceChildren(...d.modes.map(x=>new Option(x,x)));el.value=['讨论','讨论','测试','排查','讨论'][j]}
 const m=el.value
 $('perm').hidden=!(j===1&&(m==='开发'||m==='讨论'&&!p.flags.discussion)||j===2&&m==='测试')
 if($('perm').hidden)$('write').checked=false
 $('prodBox').hidden=!p.flags.prod
 $('hint').textContent=m==='发布'?'只读审核，实际部署需单独批准':$('write').checked?'工作区可写':'只读'
 $('lessons').textContent='经验库 · '+p.lessons.filter(l=>l.status==='待确认').length+' 待确认'
 $('bugs').textContent='缺陷池 · '+p.issues.filter(x=>x.state!=='已关闭').length+' 待办'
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
function select(values,val,parent=body){let e=el('select','',parent);e.replaceChildren(...values.map(x=>new Option(x,x)));e.value=val;return e}
async function commit(op,v,reopen){d=await api(op,v);draw();if(reopen)await reopen();else $('desk').close()}
function handover(text){
 panel('交接结果 · 选择下一位')
 el('p','交接内容进入对方的任务草稿，确认后再发送。')
 project().roles.forEach((r,n)=>{if(n!==j)btn(r.name,()=>{let from=role().name;choose(i,n);$('task').value+='\n来自'+from+'的记录（仅供参考）\n'+text+'\n请完成：';$('desk').close();$('task').focus()})})
}
const names=['01  团队通用规则','02  角色职责与通用经验','03  项目规则与权限','04  当前任务与单次经验']
async function preview(){
 let k=key(),a=await api('preview',$('task').value.trim());if(key()!==k)return;panel('本次指令 · '+role().name)
 el('p',a.result.writing?'本次可写入项目':'本次只读')
 btn('编辑团队与角色',teamForm);btn('编辑项目层',projectForm);btn('编辑本次任务',()=>{$('desk').close();$('task').focus()})
 a.result.layers.forEach((v,n)=>{el('h3',names[n]);el('pre',v)})
}
$('edit').onclick=$('preview').onclick=preview
function teamForm(){
 panel('团队与角色 · '+role().name)
 el('p','所有项目共享，包括以后新建的项目。切勿填入具体项目的路径、凭据或私有约定。',body,'notice')
 let common=field('01　团队通用规则',d.team.common,7),roleText=field('02　'+role().name+' · 角色模板',d.team.roles[j],7)
 btn('保存到团队',()=>{if(confirm('对所有项目的后续任务生效，确认保存？'))return commit('settings',{scope:'team',common:common.value,role:roleText.value})},body,true)
}
$('rules').onclick=teamForm
function projectForm(){
 const p=project();panel('03　项目规则 · '+(p.dir===d.selfProject?'Codex Sidecar':p.dir.split('/').pop()))
 el('p',p.dir+'　仅影响当前项目。更改后需重新收集发布证据。')
 const rules=field('所有角色共享',p.rules,5),prompt=field(role().name+' · 仅此项目的补充职责',role().prompt,3)
 const grid=el('div','',body,'grid'),config={},flags={}
 let captions={branch:'开发分支',main:'生产分支',exclude:'默认排除分支',environment:'测试环境',test:'测试命令',reviewer:'发布审批人'}
 for(const [k,v] of Object.entries(p.config))config[k]=field(captions[k],v,0,grid)
 el('h3','执行与验收规则')
 el('p','讨论与排查默认只读。直推仅影响方案建议，生产资料仅限已授权的只读分析。网络不会自动开放，部署需额外配置脚本并逐次确认。')
 let g=el('div','',body,'grid')
 for(let [k,v] of Object.entries(d.labels)){let l=el('label','',g),c=el('input','',l);c.type='checkbox';c.checked=p.flags[k];l.append(v);flags[k]=c}
 btn('保存项目设置',()=>commit('settings',{scope:'project',rules:rules.value,prompt:prompt.value,config:Object.fromEntries(Object.entries(config).map(([k,e])=>[k,e.value])),flags:Object.fromEntries(Object.entries(flags).map(([k,e])=>[k,e.checked]))}),body,true)
}
$('project').onclick=projectForm
function lessons(){
 panel('经验库 · '+role().name)
 el('p','发任务时识别“以后、下次、记住”等纠正用语，生成待确认草稿。单次经验只在下一次成功派发时附加。所有经验按角色应用。')
 const e=field('新增候选经验', '',2)
 btn('添加到待确认',()=>commit('learn',e.value,lessons),body,true)
 const all=[...project().lessons,...d.team.lessons].sort((a,b)=>b.date-a.date)
 for(const l of all){
 let card=el('article'),who=project().roles[l.j].name
 el('b',[who,l.scope||'未指定',l.status].join(' · '),card)
 if(l.status==='待确认'){
 const text=field('核对并修改规则',l.rule,3,card)
 for(const scope of ['单次','项目','通用'])btn({单次:'仅下次',项目:'当前项目',通用:'所有项目的'+who}[scope],()=>{
 if(scope==='通用'&&!confirm('确认已去除项目特有信息，应用到所有项目的该角色？'))return
 return commit('lesson',{id:l.id,scope,rule:text.value},lessons)},card)
 }else el('p',l.rule,card)
 if(['生效','待确认'].includes(l.status))btn(l.status==='生效'?'撤销':'忽略',()=>commit('lesson',{id:l.id,scope:'撤销'},lessons),card)
 }
}
$('lessons').onclick=$('remember').onclick=lessons
function issues(){
 panel('缺陷池 · '+role().name);el('p','自动收集按约定格式返回的缺陷，也可手动补录。独立验收开启时，切换 QA 角色后填写复测证据才能关闭。')
 let title=field('缺陷标题'),detail=field('环境、复现步骤、预期与实际、证据','',2),priority=select(['P0','P1','P2','P3'],'P2')
 btn('登记',()=>commit('issue',{title:title.value,detail:detail.value,priority:priority.value},issues),body,true)
 for(const x of [...project().issues].reverse()){
 const c=el('article');el('b',[x.id,x.priority,x.title].join(' · '),c);el('p',x.source+' 发现 · '+x.detail,c)
 const owner=select(project().roles.map(r=>r.name),x.owner,c),state=select(['待处理','修复中','待复测','已关闭'],x.state,c),evidence=field('处理记录与复测证据',x.evidence,2,c)
 btn('更新',()=>commit('update',{id:x.id,state:state.value,owner:owner.value,evidence:evidence.value},issues),c)
 btn('带入负责人草稿',()=>{choose(i,project().roles.findIndex(r=>r.name===owner.value));$('task').value+='\n'+[x.id,x.title,x.detail,x.evidence].join('\n');$('desk').close()},c)
 }
}
$('bugs').onclick=issues
async function release(){
 panel('发布检查');let g
 try{g=(await api('inspect')).result}catch{el('p','此目录尚无可读取的 Git 提交，不能发布。');return}
 let p=project(),r=p.release.sha===g.sha&&p.release.branch===g.branch?p.release:{}
 el('p','当前分支 '+g.branch+' · '+g.sha)
 el('pre',g.trees.map(t=>t.dir+'\n'+t.head+' · '+t.changes+' 项变化').join('\n'))
 if(g.dirty)el('p','当前目录有未提交变更，不能放行。',body,'notice')
 el('p','请填写可核验的报告或记录。证据由人确认，系统核对提交与必填项；切换至 QA 填写独立验收。')
 const fields={}
 for(let [k,name] of Object.entries({scope:'发布范围与审批记录',artifact:'制品标识或摘要',integration:'集成测试',build:'镜像构建',smoke:'启动冒烟',qa:'独立 QA 验收',trees:'工区审查与排除项',rollback:'回滚方案'})){
 if((k==='qa'&&!p.flags.qa)||(k==='trees'&&!p.flags.trees)||(['build','smoke'].includes(k)&&!p.flags.build))continue
 let f=field(name,r[k]);fields[k]=f;if(k==='qa'&&j!==2)f.disabled=true
 }
 btn('保存证据',()=>commit('evidence',{sha:g.sha,branch:g.branch,...Object.fromEntries(Object.entries(fields).map(([k,e])=>[k,e.value]))},release),body,true)
 btn('检查已保存的证据',async()=>{await api('gate');alert('版本、必填证据和高优先级缺陷检查通过。未执行部署。')})
 if(j===3&&p.flags.auto)btn('确认部署已保存版本',async()=>{await api('gate');if(prompt('核实已保存的制品 '+r.artifact+'。输入当前提交前 8 位批准发布')===g.sha.slice(0,8))await commit('deploy',JSON.stringify(r))})
}
$('release').onclick=release
$('audit').onclick=()=>{panel('活动记录');for(let a of [...project().audit].reverse())el('article',new Date(a.time).toLocaleString()+'　'+a.action);if(!project().audit.length)el('p','还没有项目配置和交接记录。')}


$('native').onclick=()=>nativePanel()
async function nativePanel(cwd=project().rootRealpath,archived=false,cursor=null){
 const p=project(),target={projectId:p.projectId,expectedRevision:d.revision}
 const request=(op,value)=>api(op,value,target)
 panel('原生角色管理 · '+p.dir)
 el('p','在 Codex 发送消息。此处只管理后续提交，历史指令可能仍有影响。高冲突岗位建议新建会话。原生单次经验未开放。')
 el('p',d.readOnly||d.nativeStatus,body,'notice')
 async function change(op,value,question){
  if(!confirm(question))return
  d=await request(op,{...value,confirm:true})
  draw()
  await nativePanel(cwd,archived,cursor)
 }
 for(const [scope,label,on] of [['global','全局',d.nativeEnabled],['project','此项目',p.nativeEnabled]]){
  btn((on?'停用':'开启')+label+'注入',()=>change('nativeSwitch',{scope,enabled:!on},
   label+'注入将'+(on?'暂停。':'开启。全局和项目同时开启时，已确认的原生绑定将发布规则。请先核对规则及范围。')))
 }
 function controls(id,parent,params){
  const b=p.bindings.find(x=>!x.endAt&&x.sessionKey==='local:'+id)
  const role=p.roles.find(x=>x.roleId===b?.roleId)
  el('p',!id?'仅预览':!b?'未分配':role.name+(b.owner==='web'?' · Web 执行，请先交给桌面':b.enabled&&p.nativeEnabled&&d.nativeEnabled?' · '+d.nativeStatus:' · 注入已停用'),parent)
  const choice=select(p.roles.map(r=>r.name),role?.name||p.roles[j].name,parent)
  const roleId=()=>p.roles[choice.selectedIndex].roleId
  const preview=el('div','',parent)
  choice.onchange=()=>preview.replaceChildren()
  btn('预览与复制',async()=>{
   const {result}=await request('effectivePolicy',{id,roleId:roleId()})
   preview.replaceChildren()
   const receipt=result.receipt
   el('p','预览 v'+result.revision+' · '+(result.reason||'仅行为约定，权限由宿主控制。')+(receipt?' 此会话最后 Hook 回执 v'+receipt.revision+' · '+new Date(receipt.time).toLocaleString():' 暂无 Hook 回执'),preview)
   btn('复制规则',()=>navigator.clipboard.writeText(result.text),preview)
   result.layers.forEach((text,n)=>{el('b',['团队','角色','项目'][n],preview);el('pre',text,preview)})
  },parent)
  if(!id||b?.owner==='web')return
  if(params)btn(b?'确认改派或启用':'绑定',()=>change('assign',{...params,id,roleId:roleId()},
   '确认将 '+id+' 分配给 '+choice.value+'？原 Web 槽如已交接将归档并腾空。'),parent)
  if(b)btn('解绑',()=>change('unassign',{id},'解除 '+id+' 的原生绑定？历史上下文仍可能存在。'),parent)
 }
 const manual=el('details')
 el('summary','手动复制角色规则（无需插件或会话目录）',manual)
 controls('',manual)
 el('h3','已绑定的原生会话')
 for(const b of p.bindings.filter(x=>!x.endAt&&x.owner==='native')){
  const row=el('article')
  el('b',b.sessionKey.slice(6)+' · '+b.cwd,row)
  controls(b.sessionKey.slice(6),row)
 }
 btn('查看归档日志',()=>{
  panel('Web 历史记录')
  for(const h of p.history)el('pre',[h.sessionKey||'未绑定',h.roleId,...h.log,...h.events.map(x=>x.text)].join('\n'))
 })
 el('h3','只读会话目录')
 const dirs=select([p.rootRealpath,...p.approvedWorktrees],cwd)
 dirs.onchange=()=>nativePanel(dirs.value)
 btn('核准工区',()=>{
  const path=prompt('输入工区规范绝对路径')
  if(path)return change('approveWorktree',{cwd:path},'允许此目录绑定并共享本项目规则？\n'+path)
 })
 btn(archived?'返回常规':'查看归档',()=>nativePanel(cwd,!archived))
 const list=el('div'),params={cwd,archived,cursor}
 try{
  const {result}=await request('catalog',params)
  for(const t of result.data){
   const row=el('article','',list)
   el('b',t.name+' · '+t.state+' · '+t.id,row)
   controls(t.id,row,params)
  }
  if(!result.data.length)el('p','本页无匹配会话',list)
  if(cursor)btn('第一页',()=>nativePanel(cwd,archived),list)
  if(result.nextCursor)btn('下一页',()=>nativePanel(cwd,archived,result.nextCursor),list)
 }catch(e){el('p','目录不可用 · '+e.message,list)}
}
