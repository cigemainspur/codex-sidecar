import AppKit
import SwiftUI
import Carbon
import Combine

struct Receipt:Decodable {let revision:Int,time:Double}
struct BindingRow:Decodable {let id,role,cwd,owner:String;let enabled:Bool;let receipt:Receipt?}
struct Role:Decodable,Identifiable {let id,name,prompt,reason:String;let color,icon,desc:String?}
struct Project:Decodable,Identifiable {
 let taskType:TypeRef;let id,dir:String;let enabled:Bool;let dirs:[String];let roles:[Role];let bindings:[BindingRow]
 var name:String{URL(fileURLWithPath:dir).lastPathComponent}
}
struct StateData:Decodable {let revision:Int;let readOnly,status:String;let global:Bool;let projects:[Project];let types:[TeamType]}
struct Row:Decodable,Identifiable {let id,cwd,name:String;var cursor:String?;var archived:Bool?}
struct Page:Decodable {let data:[Row];let nextCursor:String?}
struct Failure:LocalizedError {let message:String;var errorDescription:String?{message}}
@MainActor final class Desk:ObservableObject {
 @Published private(set) var language=Language.current
 func setLanguage(_ next:Language){
  UserDefaults.standard.set(next.rawValue,forKey:Language.key)
  refreshStatus=""
  language=next
 }
 @Published var desktop=[DesktopProject]()
 @Published var syncError=false
 func syncProjects(background:Bool=false)async{
  let selected=pid
  do{
   let list=try JSONDecoder().decode([DesktopProject].self,from:try await request("desktopProjects"))
   guard !background || (!busy && selected==pid) else{return}
   var seen=Set<String>()
   desktop=list.filter{seen.insert($0.path).inserted};syncError=false
   if !desktop.contains(where:{$0.path==project?.dir}){
    pid=desktop.compactMap{d in data?.projects.first{$0.dir==d.path}?.id}.first ?? ""
    rows=[];trees=[];undo=nil;zones.removeAll();search="";archive=false;lastOpened=nil
    UserDefaults.standard.removeObject(forKey:"project")
   }
  }catch{syncError=true}
 }
 @Published var data:StateData?
 @Published var pid=UserDefaults.standard.string(forKey:"project") ?? ""
 @Published var rows=[Row](); @Published var trees=[String]()
 @Published var search=""; @Published var error=""; @Published var busy=false; @Published var archive=false; @Published var mini=false
 @Published var undo:(Row,String?)?
 @Published var lastOpened:String?
 var syncing=false
 var lastSync=Date.distantPast
 static func newChatURL(_ path:String)->URL?{
  var link=URLComponents(string:"codex://new")
  link?.queryItems=[URLQueryItem(name:"path",value:path)]
  return link?.url
 }
 func newChat(){
  guard let p=project,desktop.contains(where:{$0.path==p.dir}),let url=Self.newChatURL(p.dir) else{return}
  search="";lastSync = .distantPast
  if archive{archive=false;load()}
  launch(url,nil)
 }
 func navigate(_ row:Row){
  guard let uuid=UUID(uuidString:row.id),
        let url=URL(string:"codex://threads/"+uuid.uuidString.lowercased()) else{error=L("会话 ID 无效");return}
  launch(url,row.id)
 }
 func launch(_ url:URL,_ thread:String?){
  guard let app=NSWorkspace.shared.urlForApplication(withBundleIdentifier:"com.openai.codex")
  else{error=L("未找到 Codex 客户端或会话 ID 无效");return}
  let config=NSWorkspace.OpenConfiguration()
  config.activates=true
  NSWorkspace.shared.open([url],withApplicationAt:app,configuration:config){[weak self] _,failure in
   Task{@MainActor in
    if let failure=failure{self?.error=L("打开失败：")+failure.localizedDescription}
    else{self?.lastOpened=thread}
   }
  }
 }
 var panel:NSPanel!
 var zones=[String:CGRect]()
 @Published var target:String?
 func drag(_ point:CGPoint,row:Row,finish:Bool){
  let id=zones.first{$0.value.contains(point)}?.key
  target=finish ? nil:id
  if finish,let id=id{DispatchQueue.main.async{self.assign(row,id=="none" ? nil:id)}}
 }
 var project:Project?{data?.projects.first{$0.id==pid}}
 var enabled:Bool{data?.global==true && project?.enabled==true}
 let origin="http://127.0.0.1:4328"
 func request(_ op:String,_ value:Any=[: ] as [String:String]) async throws -> Data {
  var q=URLRequest(url:URL(string:origin+"/panel")!)
  q.httpMethod="POST";q.timeoutInterval=12
  q.setValue(origin,forHTTPHeaderField:"Origin");q.setValue("application/json",forHTTPHeaderField:"Content-Type")
  q.httpBody=try JSONSerialization.data(withJSONObject:["op":op,"projectId":pid,"value":value,"expectedRevision":data?.revision ?? 0])
  let (bytes,_)=try await URLSession.shared.data(for:q)
  let obj=try JSONSerialization.jsonObject(with:bytes) as? [String:Any]
  if let e=obj?["error"] as? String{throw Failure(message:e)}
  guard let state=obj?["panel"] else{throw Failure(message:L("请更新 Codex Sidecar 本地服务"))}
  let updated=try JSONDecoder().decode(StateData.self,from:JSONSerialization.data(withJSONObject:state))
  if updated.revision < (data?.revision ?? 0){return Data("[]".utf8)}
  data=updated
  return try JSONSerialization.data(withJSONObject:obj?["result"] ?? [],options:.fragmentsAllowed)
 }
 func work(_ action:@escaping () async throws->Void){
  guard !busy else{return};busy=true;error=""
  Task{defer{busy=false};do{try await action()}catch{self.error=error.localizedDescription}}
 }
 @Published var refreshStatus=""
 func load(_ id:String?=nil,manual:Bool=false){
  work{[self] in
   refreshStatus=""
   defer {
    if manual {
     refreshStatus=error.isEmpty ? L("已刷新"):L("刷新失败")
     Task{try? await Task.sleep(for:.seconds(3));self.refreshStatus=""}
    }
   }
   if let id=id {zones.removeAll();archive=false;pid=id;search="";undo=nil;rows=[];trees=[]}
   do{_=try await request("panel");await syncProjects();try await list()}
   catch{self.error=error.localizedDescription;throw error}
  }
 }
 func list(background:Bool=false)async throws{
  guard let p=project else{lastSync=Date();return}
  if syncError{throw Failure(message:L("无法连接 Codex，打开客户端后刷新"))}
  let selected=pid,showArchive=archive
  if !background || trees.isEmpty && UserDefaults.standard.string(forKey:"project") != pid {
  UserDefaults.standard.set(pid,forKey:"project")
  trees=try JSONDecoder().decode([String].self,from:try await request("trees"))
  }
  var all=[Row](),errors=[String]()
  for dir in p.dirs {
   do{
    var cursor:String?,seen=Set<String>()
    repeat{
     guard selected==pid,showArchive==archive,!background || !busy else{return}
     var v:[String:Any]=["cwd":dir,"archived":showArchive]
     if let c=cursor{guard seen.insert(c).inserted else{break};v["cursor"]=c}
     let page=try JSONDecoder().decode(Page.self,from:try await request("catalog",v))
     for var row in page.data{row.cursor=cursor;row.archived=archive;all.append(row)}
     cursor=page.nextCursor
    }while cursor != nil
   }catch{errors.append(error.localizedDescription)}
  }
  guard selected==pid,showArchive==archive,!background || (!busy && target==nil) else{return}
  rows=all
  if let undo=undo,!rows.contains(where:{$0.id==undo.0.id}){self.undo=nil}
  if let id=lastOpened,!rows.contains(where:{$0.id==id}){lastOpened=nil}
  if !background || !errors.isEmpty || error.hasPrefix(L("无法连接 Codex")){error=errors.joined(separator:" · ")}
  lastSync=Date()
 }
 func syncIfNeeded(_ seconds:Double){
  guard !syncing,!busy,!mini,target==nil,Date().timeIntervalSince(lastSync)>seconds else{return}
  syncing=true
  Task{defer{syncing=false};await syncProjects(background:true);if !syncError && !busy{try? await list(background:true)}}
 }
 func ask(_ title:String,_ text:String)->Bool{
  let a=NSAlert();a.window.level = .modalPanel;a.messageText=title;a.informativeText=text;a.addButton(withTitle:L("确认"));a.addButton(withTitle:L("取消"))
  return a.runModal() == .alertFirstButtonReturn
 }
 func openProject(){
  let picker=NSOpenPanel();picker.title=L("选择或新建项目文件夹");picker.prompt=L("添加到 Codex");picker.canChooseDirectories=true;picker.canChooseFiles=false;picker.canCreateDirectories=true
  guard picker.runModal() == .OK,let dir=picker.url?.resolvingSymlinksInPath().path else{return}
  openDirectory(dir,create:true)
 }
 func openDirectory(_ dir:String,create:Bool=false){
  work{[self] in
   let result:Data
   if create{result=try await request("addDesktopProject",["dir":dir,"confirm":true] as [String:Any])}
   else{result=try await request("open",dir)}
   let index=try JSONDecoder().decode(Int.self,from:result)
   guard let projects=data?.projects,projects.indices.contains(index) else{throw Failure(message:L("请刷新项目列表"))}
   zones.removeAll();pid=projects[index].id;rows=[];undo=nil;archive=false;search="";await syncProjects();try await list()
  }
 }
 func approve(_ dir:String){
  if ask(L("关联到当前项目？"),dir+L("\n该工区的会话将可使用本项目的规则。")){
   work{[self] in _=try await request("approveWorktree",["cwd":dir,"confirm":true]);try await list()}
  }
 }
 func binding(_ id:String)->BindingRow?{project?.bindings.first{$0.id==id}}
 func assign(_ row:Row,_ role:String?,back:Bool=false){
  let old=binding(row.id)?.role
  if old==role && binding(row.id)?.enabled != false{return}
  let title=project?.roles.first{$0.id==role}?.displayName ?? L("未分配")
  guard ask(L("移至「")+title+L("」？"),row.name+"\n"+row.cwd+L("\n仅影响之后的提交，历史上下文会保留。")) else{return}
  work{[self] in
   var v:[String:Any]=["cwd":row.cwd,"id":row.id,"confirm":true,"archived":row.archived ?? false]
   if let c=row.cursor{v["cursor"]=c}
   if let role=role{v["roleId"]=role}
   _=try await request(role==nil ? "unassign":"assign",v);undo=back ? nil:(row,old)
  }
 }
 func edit(_ r:Role){
  work{[self] in
   let bytes=try await request("effectivePolicy",["roleId":r.id])
   let layers=(try JSONSerialization.jsonObject(with:bytes) as? [String:Any])?["layers"] as? [String] ?? []
   let a=NSAlert();a.window.level = .modalPanel;a.messageText=r.displayName+L(" · 当前项目");a.informativeText=L("上方为当前有效规则，下方编辑该角色在本项目的补充要求。")
   let stack=NSView(frame:NSRect(x:0,y:0,width:410,height:320))
   @MainActor func box(_ y:Int,_ h:Int,_ text:String,_ edit:Bool)->NSTextView{
    let sc=NSScrollView(frame:NSRect(x:0,y:y,width:410,height:h));sc.hasVerticalScroller=true;sc.borderType = .bezelBorder
    let t=NSTextView(frame:sc.bounds);t.isRichText=false;t.font = .systemFont(ofSize:13);t.string=text;t.isEditable=edit;t.isVerticallyResizable=true;t.autoresizingMask=[.width];t.textContainer?.widthTracksTextView=true
    sc.documentView=t;stack.addSubview(sc);return t
   }
   _=box(120,200,layers.joined(separator:"\n\n"),false);let t=box(0,110,r.prompt,true)
   a.accessoryView=stack;a.addButton(withTitle:L("保存"));a.addButton(withTitle:L("取消"))
   if a.runModal() == .alertFirstButtonReturn{_=try await request("panelPrompt",["roleId":r.id,"text":t.string])}
  }
 }
 func toggle(){
  guard ask(enabled ? L("暂停此项目注入？"):L("开启此项目注入？"),L("只对已确认的原生绑定生效。请在 Codex 中审查并信任 Codex Sidecar Hook。")) else{return}
  work{[self] in _=try await request("panelEnable",["enabled":!enabled,"confirm":true])}
 }
 func collapse(){
  let rect=panel.frame
  if !mini{UserDefaults.standard.set(rect.height,forKey:"height")}
  mini.toggle()
  let screen=panel.screen?.visibleFrame ?? rect
  let h:CGFloat=mini ? 50:min(screen.height,max(450,UserDefaults.standard.double(forKey:"height")))
  panel.minSize=NSSize(width:530,height:mini ? 50:450)
  panel.maxSize=NSSize(width:CGFloat.greatestFiniteMagnitude,height:mini ? 50:CGFloat.greatestFiniteMagnitude)
  let y=max(screen.minY,min(screen.maxY,rect.maxY)-h)
  panel.setFrame(NSRect(x:rect.minX,y:y,width:rect.width,height:h),display:true)
  if !mini{syncIfNeeded(5)}
 }
}
struct GroupList:View {
 @ObservedObject var m:Desk
 let role:Role?
 @State private var folded=false
 var over:Bool{m.target == (role?.id ?? "none")}
 func badge(_ b:BindingRow?)->some View{
  var label="",hint=""
  var color=Color.secondary
  if let b=b{
   if !m.enabled || !b.enabled{label=L("已停用")}
   else if let receipt=b.receipt{
    let fresh=receipt.revision==m.data?.revision
    label=fresh ? L("已注入"):L("规则待更新")
    color=fresh ? .green:.orange
    let stamp=Date(timeIntervalSince1970:receipt.time/1000).formatted()
    hint=L("已返回角色规则 v")+"\(receipt.revision) · \(stamp)"+L("，实际执行请核对会话")
   }else{label=L("等待首次使用");hint=L("请在 Codex 中发送消息。若仍未更新，请检查角色插件。")}
  }
  return Text(label).font(.caption2).foregroundStyle(color).help(hint)
 }
 func item(_ row:Row)->some View {
  let b=m.binding(row.id)
  return
     HStack{
      Image(systemName:"line.3.horizontal").font(.caption2).foregroundStyle(.secondary)
      Text(row.name).lineLimit(1).truncationMode(.middle)
      Spacer(minLength:0)
      badge(b)
      if m.lastOpened==row.id{Image(systemName:"arrow.up.forward.app").foregroundStyle(.blue).help(L("最近从面板打开"))}
      Menu{
       Button(L("在 Codex 中打开")){m.navigate(row)}
       Divider()
       ForEach(m.project?.roles ?? []){r in Button(L("移至 ")+r.displayName){m.assign(row,r.id)}}
       if b != nil{Button(L("解除绑定")){m.assign(row,nil)}}
       Button(L("复制会话 ID")){NSPasteboard.general.clearContents();NSPasteboard.general.setString(row.id,forType:.string)}
      }label:{Image(systemName:"ellipsis")}.menuStyle(.borderlessButton).fixedSize()
     }.padding(.horizontal,7).padding(.vertical,5).background(Color.primary.opacity(0.04),in:RoundedRectangle(cornerRadius:6))
      .help(L("双击在 Codex 中打开 · 拖动改派岗位\n")+row.cwd+"\n"+row.name+"\n"+row.id).contentShape(Rectangle())
      .simultaneousGesture(TapGesture(count:2).onEnded{m.navigate(row)})
      .gesture(DragGesture(minimumDistance:5,coordinateSpace:.named("board"))
       .onChanged{m.drag($0.location,row:row,finish:false)}
       .onEnded{m.drag($0.location,row:row,finish:true)})
 }
 var color:Color{if let c=role?.color,let value=swatches[c]{return value};switch role?.id{case "dev":return .blue;case "qa":return .teal;case "ops":return .purple;case "product":return .orange;case "lead":return .pink;default:return .secondary}}
 var body:some View {
  let items=m.rows.filter{ row in
   let assigned=m.binding(row.id)?.role
   guard m.project?.roles.first(where:{$0.id==assigned})?.id==role?.id else{return false}
   return m.search.isEmpty || [row.name,row.id,row.cwd].joined().localizedCaseInsensitiveContains(m.search)
  }
  VStack(spacing:5){
   HStack{
    Button{folded.toggle()} label:{
     HStack{Image(systemName:folded ? "chevron.right":"chevron.down").font(.caption2)
      Circle().fill(color).frame(width:8,height:8)
      if let icon=role?.icon,!icon.isEmpty{Text(icon)}
      Text(role?.displayName ?? L("未分配")).fontWeight(.semibold)
      Text(String(items.count)).foregroundStyle(.secondary).monospacedDigit()
     }
    }
    Spacer()
    if let r=role{Button{m.edit(r)}label:{Image(systemName:"slider.horizontal.3")}.help(L("查看规则与编辑项目补充"))}
   }.padding(6)
   if let r=role,!r.reason.isEmpty{Text(L(r.reason)).foregroundStyle(.red)}
   if !folded{
    if items.isEmpty{Text(L("拖入会话")).font(.caption).foregroundStyle(.secondary).padding(.bottom,4)}
    ForEach(items){row in
     item(row)
    }
   }
  }.padding(6).background(color.opacity(over ? 0.2:0.055),in:RoundedRectangle(cornerRadius:10))
  .background(GeometryReader{geo in
    Color.clear.onAppear{m.zones[role?.id ?? "none"]=geo.frame(in:.named("board"))}
     .onChange(of:geo.frame(in:.named("board"))){_,rect in m.zones[role?.id ?? "none"]=rect}
  })
 }
}
// Keep window controls outside SwiftUI's session drag and scroll gestures.
final class HeaderButton:NSButton {
 override func acceptsFirstMouse(for event:NSEvent?)->Bool{true}
 override var mouseDownCanMoveWindow:Bool{false}
}
final class Header:NSView {
 let desk:Desk
 let title=NSTextField(labelWithString:"⠿  Codex Sidecar")
 let status=NSTextField(labelWithString:"")
 let refresh=HeaderButton(),fold=HeaderButton(),hide=HeaderButton()
 var subscriptions=Set<AnyCancellable>()
 init(_ desk:Desk){
  self.desk=desk
  super.init(frame:.zero)
  title.font = .boldSystemFont(ofSize:13)
  status.font = .systemFont(ofSize:11)
  status.textColor = .secondaryLabelColor
  addSubview(title);addSubview(status)
  for (button,symbol,label,action) in [
   (refresh,"arrow.clockwise",L("刷新会话"),#selector(reload)),
   (fold,"minus",L("收起"),#selector(collapse)),
   (hide,"xmark",L("隐藏 · ⌥⌘T"),#selector(dismissPanel))] {
   button.title="";button.isBordered=false;button.imagePosition = .imageOnly
   button.image=NSImage(systemSymbolName:symbol,accessibilityDescription:label)
   button.toolTip=label;button.setAccessibilityLabel(label)
   button.target=self;button.action=action;addSubview(button)
  }
  desk.$language.sink{[weak self] _ in
   guard let self else{return}
   for (button,label) in [(refresh,L("刷新会话")),(hide,L("隐藏 · ⌥⌘T"))]{
    button.toolTip=label;button.setAccessibilityLabel(label)
   }
  }.store(in:&subscriptions)
  desk.$busy.combineLatest(desk.$refreshStatus,desk.$language).sink{[weak self] busy,message,_ in
   self?.refresh.isEnabled = !busy
   self?.status.stringValue=busy ? L("加载中…"):message
  }.store(in:&subscriptions)
  desk.$mini.combineLatest(desk.$language).sink{[weak self] mini,_ in
   let label=mini ? L("展开"):L("收起")
   self?.fold.image=NSImage(systemSymbolName:mini ? "plus":"minus",accessibilityDescription:label)
   self?.fold.toolTip=label;self?.fold.setAccessibilityLabel(label)
  }.store(in:&subscriptions)
 }
 required init?(coder:NSCoder){fatalError()}
 override func layout(){
  super.layout()
  title.frame=NSRect(x:14,y:15,width:137,height:20)
  status.frame=NSRect(x:156,y:15,width:85,height:18)
  for (i,b) in [hide,fold,refresh].enumerated(){
   b.frame=NSRect(x:bounds.width-42-CGFloat(i)*36,y:8,width:34,height:34)
  }
 }
 override func hitTest(_ point:NSPoint)->NSView?{
  guard let hit=super.hitTest(point) else{return nil}
  return hit===title || hit===status ? self:hit
 }
 override func acceptsFirstMouse(for event:NSEvent?)->Bool{true}
 override var mouseDownCanMoveWindow:Bool{false}
 override func mouseDown(with event:NSEvent){
  guard let window=window else{return}
  let start=window.frame.origin
  window.performDrag(with:event)
  if window.frame.origin != start{(window.delegate as? App)?.snap()}
 }
 @objc func reload(){desk.load(manual:true)}
 @objc func collapse(){desk.collapse()}
 @objc func dismissPanel(){window?.orderOut(nil)}
}
final class PanelContent:NSVisualEffectView {
 private static let radius:CGFloat=16
 // The window server draws the behind-window blur separately from the content layer.
 // Mask both surfaces, stretching only the center pixel of the effect mask.
 private static let roundedMask:NSImage={
  let r=radius,side=2*r+1
  let image=NSImage(size:NSSize(width:side,height:side),flipped:false){rect in
   NSColor.black.setFill()
   NSBezierPath(roundedRect:rect,xRadius:r,yRadius:r).fill()
   return true
  }
  image.capInsets=NSEdgeInsets(top:r,left:r,bottom:r,right:r)
  image.resizingMode = .stretch
  return image
 }()
 private var shadowSize=NSSize.zero
 let header:Header
 let board:NSHostingView<Board>
 init(_ desk:Desk,frame:NSRect){
  header=Header(desk);board=NSHostingView(rootView:Board(m:desk))
  super.init(frame:frame)
  material = .popover;state = .active
  blendingMode = .behindWindow
  wantsLayer=true
  layer?.cornerRadius=Self.radius
  layer?.masksToBounds=true
  maskImage=Self.roundedMask
  board.sizingOptions=[]
  addSubview(board);addSubview(header)
  layoutSubtreeIfNeeded()
 }
 required init?(coder:NSCoder){fatalError()}
 override func layout(){
  super.layout()
  if shadowSize != bounds.size{
   shadowSize=bounds.size
   window?.invalidateShadow()
  }
  header.frame=NSRect(x:0,y:bounds.height-50,width:bounds.width,height:50)
  board.isHidden=bounds.height<=50
  if !board.isHidden{board.frame=NSRect(x:0,y:0,width:bounds.width,height:bounds.height-50)}
 }
}
struct Board:View {
 @ObservedObject var m:Desk
 @AppStorage("sidebarHidden") var sidebarHidden=false
 var body:some View{
 HStack(spacing:10){
  if !sidebarHidden{Sidebar(m:m);Divider()}
  VStack(spacing:10){
   HStack{
    Button{sidebarHidden.toggle()}label:{Image(systemName:"sidebar.left")}.help(L("显示或收起项目栏"))
    Text(m.projectName).font(.headline).lineLimit(1).help(m.project?.dir ?? "")
    Spacer(minLength:0)
    TypeMenu(m:m).frame(maxWidth:128)
    Button(m.archive ? L("常规"):L("归档")){m.archive.toggle();m.load()}.disabled(m.busy)
    Menu{
     Menu(Language.current.english() ? "Language":"语言 / Language"){
      ForEach(Language.allCases,id:\.self){lang in
       Button((lang==m.language ? "✓ ":"")+lang.title){m.setLanguage(lang)}
      }
     }
     Divider()
     Button(L("添加到 Codex…")){m.openProject()}
     if !m.syncError && !m.detached.isEmpty{
      Menu(L("从本地配置重新添加")){
       ForEach(m.detached){p in
        Button(p.name){if m.ask(L("添加到 Codex？"),p.dir){m.openDirectory(p.dir,create:true)}}
       }
      }
     }
     if let p=m.project{
      Text(p.dir)
      ForEach(m.trees,id:\.self){dir in Button(L("关联工区 ")+dir){m.approve(dir)}}
     }
    }label:{Image(systemName:"gearshape")}.menuStyle(.borderlessButton).fixedSize().help(L("项目设置")).disabled(m.busy)
   }
   if m.syncError && sidebarHidden{Text(L("未能读取 Codex 项目，请刷新")).foregroundStyle(.orange)}
   if !m.error.isEmpty{Text(L(m.error)).foregroundStyle(.red).font(.caption).textSelection(.enabled)}
   if let p=m.project{
    HStack{
     Image(systemName:"magnifyingglass")
     TextField(L("搜索会话或工区 · 双击会话跳转"),text:$m.search).textFieldStyle(.plain).frame(minWidth:40)
     if !m.search.isEmpty{Button(L("清除")){m.search=""}}
     Button{m.newChat()}label:{Label(L("新建会话"),systemImage:"square.and.pencil").foregroundStyle(Color.accentColor)}.fixedSize().disabled(m.busy || m.syncError).help(L("在 Codex 打开项目新对话，发送第一条消息后同步"))
    }.padding(8).background(.quaternary,in:RoundedRectangle(cornerRadius:8))
    ScrollView{
     VStack(spacing:7){
      ForEach(p.roles){r in GroupList(m:m,role:r)}
      GroupList(m:m,role:nil)
     }.id(p.id+p.taskType.id+String(p.taskType.version))
    }.disabled(m.busy)
    Divider()
    HStack{
     Toggle(L("角色注入"),isOn:Binding(get:{m.enabled},set:{_ in m.toggle()})).toggleStyle(.switch).controlSize(.small).disabled(m.busy)
     Spacer()
     if let u=m.undo{Button(L("撤销")){m.assign(u.0,u.1,back:true)}}
     if let t=m.active,t.id != "builtin"{Text(L("模板 v")+String(t.version)).foregroundStyle(.secondary)}
    }
    if let reason=m.data?.readOnly,!reason.isEmpty{Text(L(reason)).foregroundStyle(.red)}
    else if m.data?.status.contains("失败")==true{Text(L("规则发布失败，请刷新")).foregroundStyle(.red)}
    else if !m.enabled{Text(L("拖动会话分配角色，开启后下次发送时使用。")).font(.caption).foregroundStyle(.secondary)}
   }else{
    Spacer()
    Text(L("从左侧选择 Codex 项目")).foregroundStyle(.secondary)
    Button(L("添加到 Codex…")){m.openProject()}.foregroundStyle(Color.accentColor)
    Spacer()
   }
  }
 }.id(m.language).onHover{inside in if inside{m.syncIfNeeded(1)}}.coordinateSpace(name:"board").padding([.horizontal,.bottom],13).buttonStyle(.plain)
 }
}
final class Floating:NSPanel{override var canBecomeKey:Bool{true}}
@MainActor final class App:NSObject,NSApplicationDelegate,NSWindowDelegate {
 let m=Desk()
 var backend:Process?
 func launchService(){
  let script=Bundle.main.bundleURL.deletingLastPathComponent().appendingPathComponent("mac/service.sh")
  let task=Process();task.executableURL=URL(fileURLWithPath:"/bin/zsh");task.arguments=[script.path]
  do{try task.run();backend=task}catch{m.error=error.localizedDescription}
 }
 func applicationWillTerminate(_ notification:Notification){if backend?.isRunning==true{backend?.terminate()}}
 var item:NSStatusItem!,key:EventHotKeyRef?,timer:Timer?
 let statusMenu=NSMenu()
 var languageSubscription:AnyCancellable?
 var shortcutAvailable=true
 @objc func selectLanguage(_ sender:NSMenuItem){
  if let value=sender.representedObject as? String,let lang=Language(rawValue:value){m.setLanguage(lang)}
 }
 func updateMenu(_ current:Language){
  item.button?.toolTip=L("Codex Sidecar · 左键显示或隐藏，右键打开退出菜单")
  statusMenu.removeAllItems()
  statusMenu.addItem(withTitle:shortcutAvailable ? L("显示 / 隐藏   ⌥⌘T"):L("显示 / 隐藏"),action:#selector(toggle),keyEquivalent:"").target=self
  let choices=NSMenu()
  for lang in Language.allCases{
   let option=choices.addItem(withTitle:lang.title,action:#selector(selectLanguage(_:)),keyEquivalent:"")
   option.target=self;option.representedObject=lang.rawValue;option.state=lang==current ? .on:.off
  }
  statusMenu.addItem(withTitle:Language.current.english() ? "Language":"语言 / Language",action:nil,keyEquivalent:"").submenu=choices
  statusMenu.addItem(.separator())
  statusMenu.addItem(withTitle:L("退出 Codex Sidecar"),action:#selector(quit),keyEquivalent:"").target=self
 }
 func installStatusItem(){
  item=NSStatusBar.system.statusItem(withLength:NSStatusItem.variableLength)
  guard let button=item.button else{return}
  button.title="Sidecar"
  button.toolTip=L("Codex Sidecar · 左键显示或隐藏，右键打开退出菜单")
  button.setAccessibilityLabel("Codex Sidecar")
  button.target=self
  button.action=#selector(statusClick(_:))
  button.sendAction(on:[.leftMouseUp,.rightMouseUp])
  languageSubscription=m.$language.sink{[weak self] lang in self?.updateMenu(lang)}
 }
 @objc func statusClick(_ button:NSStatusBarButton){
  let event=NSApp.currentEvent
  if event?.type == .rightMouseUp || event?.modifierFlags.contains(.control)==true {
   button.highlight(true)
   defer{button.highlight(false)}
   statusMenu.popUp(positioning:nil,at:NSPoint(x:0,y:button.isFlipped ? button.bounds.maxY:0),in:button)
  }else{toggle()}
 }
 func windowShouldClose(_ sender:NSWindow)->Bool{
  sender.orderOut(nil)
  return false
 }
 func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool{false}
 func applicationDidFinishLaunching(_ n:Notification){
  let p=Floating(contentRect:NSRect(x:0,y:0,width:592,height:680),styleMask:[.borderless,.resizable,.nonactivatingPanel],backing:.buffered,defer:false)
  p.title="Codex Sidecar";p.level = .floating;p.hidesOnDeactivate=false;p.isMovableByWindowBackground=false;p.isReleasedWhenClosed=false
  p.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary];p.minSize=NSSize(width:530,height:450)
  p.isOpaque=false;p.backgroundColor = .clear;p.hasShadow=true
  m.panel=p;p.isMovable=true;p.contentView=PanelContent(m,frame:NSRect(origin:.zero,size:p.frame.size))
  if let f=NSScreen.main?.visibleFrame{p.setFrame(NSRect(x:f.maxX-600,y:f.maxY-min(f.height-12,692),width:592,height:min(680,f.height-24)),display:true)}
  p.delegate=self;p.orderFrontRegardless()
  installStatusItem()
  NSEvent.addLocalMonitorForEvents(matching:.keyDown){[weak self] event in
   guard let self, event.window === self.m.panel,
         event.modifierFlags.intersection([.command,.control,.option,.shift]) == .command,
         ["w","q"].contains(event.charactersIgnoringModifiers ?? "") else{return event}
   self.m.panel.orderOut(nil)
   return nil
  }
  InstallEventHandler(GetApplicationEventTarget(),{_,_,_ in DispatchQueue.main.async{(NSApp.delegate as? App)?.toggle()};return noErr},1,[EventTypeSpec(eventClass:OSType(kEventClassKeyboard),eventKind:UInt32(kEventHotKeyPressed))],nil,nil)
  let code=RegisterEventHotKey(UInt32(kVK_ANSI_T),UInt32(cmdKey|optionKey),EventHotKeyID(signature:0x5444534b,id:1),GetApplicationEventTarget(),0,&key)
  if code != noErr{shortcutAvailable=false;statusMenu.items.first?.title=L("显示 / 隐藏")}
  launchService()
  DispatchQueue.main.asyncAfter(deadline:.now()+0.8){self.m.load()}
  timer=Timer.scheduledTimer(withTimeInterval:5,repeats:true){_ in Task{@MainActor [weak self] in
   guard let m=self?.m,m.panel.isVisible,!m.busy,!m.mini else{return}
   if m.data==nil {m.load();return}
   m.syncIfNeeded(4)
   do{_=try await m.request("panel")}catch{m.error=L("无法连接本地服务，请重新启动 Codex Sidecar。")}
  }}
 }
 func snap(){
  guard let p=m.panel,let f=p.screen?.visibleFrame else{return}
  var o=p.frame.origin
  if abs(o.x-f.minX)<14{o.x=f.minX}
  if abs(p.frame.maxX-f.maxX)<14{o.x=f.maxX-p.frame.width}
  if o != p.frame.origin{p.setFrameOrigin(o)}
 }
 @objc func toggle(){if m.panel.isVisible{m.panel.orderOut(nil)}else{m.panel.orderFrontRegardless();m.load()}}
 @objc func quit(){NSApp.terminate(nil)}
 func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows flag:Bool)->Bool{m.panel.orderFrontRegardless();return true}
}
@main struct Main { @MainActor static func main(){
let app=NSApplication.shared
let delegate=App()
app.setActivationPolicy(.accessory)
app.delegate=delegate
app.run()

}}
