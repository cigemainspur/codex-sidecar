import AppKit
import SwiftUI
import UniformTypeIdentifiers

struct DesktopProject:Decodable,Identifiable {
 let name,path:String
 var id:String{path}
}
struct TypeRef:Codable,Equatable {let id:String;let version:Int}
struct Job:Codable,Identifiable {
 var id="r-"+UUID().uuidString
 var name="",icon="",color="blue",desc="",prompt="",limits="",tools="",experience=""
 func copy()->Job{var r=self;r.id="r-"+UUID().uuidString;return r}
}
struct TeamType:Codable,Identifiable {
 var format=1,id="",version=0,name="",guide="",roles=[Job()]
 var ref:TypeRef{TypeRef(id:id,version:version)}
 func copy()->TeamType{
  var t=self;t.id="";t.version=0;t.roles=roles.map{$0.copy()};return t
 }
 func portable()throws->Data{
  let encoder=JSONEncoder();encoder.outputFormatting=[.prettyPrinted,.sortedKeys,.withoutEscapingSlashes]
  let data=try encoder.encode(copy())
  let text=String(decoding:data,as:UTF8.self)
  guard text.range(of:#"(?i)(/Users/|/home/|[A-Z]:\\\\Users\\\\|sk-[a-z0-9_-]{16,}|Bearer\s+\S{10,}|(?:password|token|api[_-]?key|密码|密钥)\s*[:=]\s*\S+)"#,options:.regularExpression)==nil else{throw Failure(message:"检测到私人路径或疑似凭据，请先清理模板。")}
  return data
 }
}
let swatches:[String:Color]=["blue":.blue,"green":.green,"purple":.purple,"pink":.pink,"orange":.orange,"red":.red,"gray":.gray]
struct TypeEditor:View {
 @State var draft:TeamType
 @State var selected=0
 let done:(TeamType?)->Void
 var body:some View{
  VStack(alignment:.leading,spacing:14){
   Text(draft.id.isEmpty ? L("新建任务类型"):L("编辑任务类型 · 保存为新版本")).font(.title2.bold())
   TextField(L("任务类型名称，例如小红书运营"),text:$draft.name).textFieldStyle(.roundedBorder)
   TextField(L("所有角色共用的协作规范"),text:$draft.guide,axis:.vertical).lineLimit(2...4).textFieldStyle(.roundedBorder)
   HStack(spacing:14){
    VStack{
     List(selection:Binding<Int?>(get:{selected},set:{if let i=$0,draft.roles.indices.contains(i){selected=i}})){
      ForEach(Array(draft.roles.enumerated()),id:\.element.id){i,r in
       HStack{Image(systemName:"line.3.horizontal").foregroundStyle(.secondary)
        Text(r.icon);Text(r.name.isEmpty ? L("新角色"):r.name).lineLimit(1)
       }.tag(i)
      }.onMove{source,dest in
       let id=draft.roles[selected].id;draft.roles.move(fromOffsets:source,toOffset:dest)
       selected=draft.roles.firstIndex{$0.id==id} ?? 0
      }
     }
     HStack{
      Button(L("添加")){draft.roles.append(Job());selected=draft.roles.count-1}
      Button(L("复制")){var r=draft.roles[selected].copy();r.name+=L(" 副本");draft.roles.append(r);selected=draft.roles.count-1}
      Button(L("删除")){let i=selected;selected=max(0,i-1);draft.roles.remove(at:i)}.disabled(draft.roles.count==1)
     }
    }.frame(width:222)
    Divider()
    ScrollView{
     VStack(alignment:.leading,spacing:11){
      HStack{
       TextField(L("图标"),text:$draft.roles[selected].icon).frame(width:48)
       TextField(L("角色名称"),text:$draft.roles[selected].name)
      }
      HStack{ForEach(swatches.keys.sorted(),id:\.self){key in
       Button{draft.roles[selected].color=key}label:{
        Circle().fill(swatches[key]!).frame(width:21,height:21).overlay{if draft.roles[selected].color==key{Image(systemName:"checkmark").foregroundStyle(.white)}}
       }.buttonStyle(.plain)
      }}
      field(L("职责"),\.desc)
      field(L("角色提示词（必填）"),\.prompt,5)
      field(L("行为约束"),\.limits)
      field(L("工具与权限约定（仅提示，不授予系统权限）"),\.tools)
      field(L("经验沉淀规则"),\.experience)
     }.padding(4).textFieldStyle(.roundedBorder)
    }.id(draft.roles[selected].id)
   }
   HStack{
    if Set(draft.roles.map{$0.name}).count != draft.roles.count{
     Text(L("角色名称不能重复")).foregroundStyle(.orange)
    }else{Text(L("每个角色都需要名称和提示词。")).foregroundStyle(.secondary)}
    Spacer()
    Button(L("取消")){done(nil)}.keyboardShortcut(.cancelAction)
    Button(L("保存模板")){done(draft)}.keyboardShortcut(.defaultAction)
     .disabled(draft.name.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty || draft.roles.contains{$0.name.isEmpty || $0.prompt.isEmpty} || Set(draft.roles.map{$0.name}).count != draft.roles.count)
   }
  }.padding(20).frame(width:724,height:620)
 }
 func field(_ label:String,_ key:WritableKeyPath<Job,String>,_ count:Int=2)->some View{
  VStack(alignment:.leading,spacing:4){
   Text(label).font(.callout.weight(.medium))
   TextField("",text:Binding(get:{draft.roles[selected][keyPath:key]},set:{draft.roles[selected][keyPath:key]=$0}),axis:.vertical).lineLimit(count...12)
  }
 }
}
@MainActor extension Desk {
 var types:[TeamType]{data?.types ?? []}
 var active:TeamType?{types.first{$0.ref==project?.taskType}}
 var latest:[TeamType]{types.filter{t in !types.contains{$0.id==t.id && $0.version>t.version}}}
 func choose(_ d:DesktopProject){
  if let p=data?.projects.first(where:{$0.dirs.contains(d.path)}){load(p.id)}
  else{openDirectory(d.path)}
 }
 func applyType(_ t:TeamType){
  guard let p=project,t.ref != p.taskType else{return}
  let count=p.bindings.filter{b in b.owner=="native" && (p.taskType.id != t.id || !t.roles.contains{$0.id==b.role})}.count
  guard ask(applyTitle(projectName,t.displayName),L("角色：")+t.roles.map{t.id=="builtin" ? L($0.name):$0.name}.joined(separator:L("、"))+"\n"+String(count)+L(" 条会话将回到未分配，原对话保留。新规则从下次发送开始使用。")) else{return}
  work{[self] in
   _=try await request("applyType",["id":t.id,"version":t.version,"confirm":true] as [String:Any])
   undo=nil;zones.removeAll()
  }
 }
 var detached:[Project]{(data?.projects ?? []).filter{p in !desktop.contains{$0.path==p.dir}}}
 var projectName:String{desktop.first{$0.path==project?.dir}?.name ?? project?.name ?? L("选择项目")}
 func editor(_ type:TeamType){
  let window=NSWindow(contentRect:NSRect(x:0,y:0,width:724,height:620),styleMask:[.titled],backing:.buffered,defer:false)
  var result:TeamType?
  window.title=L("Codex Sidecar · 任务类型")
  window.level = .modalPanel
  window.contentView=NSHostingView(rootView:TypeEditor(draft:type){value in result=value;NSApp.stopModal()})
  window.center();NSApp.activate(ignoringOtherApps:true);NSApp.runModal(for:window);window.orderOut(nil)
  guard let t=result else{return}
  work{[self] in
   let body=try JSONSerialization.jsonObject(with:JSONEncoder().encode(t))
   let ref=try JSONDecoder().decode(TypeRef.self,from:try await request("saveType",body))
   if let saved=types.first(where:{$0.ref==ref}),project != nil{
    DispatchQueue.main.async{if !self.busy{self.applyType(saved)}}
   }
  }
 }
 func importType(){
  let picker=NSOpenPanel();picker.allowedContentTypes=[.json];picker.level = .modalPanel
  guard picker.runModal() == .OK,let url=picker.url else{return}
  do{
   guard let size=try url.resourceValues(forKeys:[.fileSizeKey]).fileSize,size<500000 else{throw Failure(message:L("模板文件过大"))}
   var t=try JSONDecoder().decode(TeamType.self,from:Data(contentsOf:url)).copy()
   guard t.format==1,(1...40).contains(t.roles.count) else{throw Failure(message:L("模板版本或角色数量不支持"))}
   if types.contains(where:{$0.name==t.name}){t.name+=L(" 副本")}
   editor(t)
  }catch{self.error=L("无法导入模板 · ")+error.localizedDescription}
 }
 func exportType(_ t:TeamType){
  do{
   let bytes=try t.portable()
   guard ask(L("导出「")+t.displayName+L("」？"),L("只分享模板和角色提示词，不含项目补充、绑定和聊天记录。分享前请检查自填文字中的隐私信息。")) else{return}
   let picker=NSSavePanel();picker.allowedContentTypes=[.json];picker.level = .modalPanel
   picker.nameFieldStringValue=t.displayName+"-v"+String(t.version)+".json"
   if picker.runModal() == .OK,let url=picker.url{try bytes.write(to:url,options:.atomic)}
  }catch{self.error=error.localizedDescription}
 }
}
struct Sidebar:View {
 @ObservedObject var m:Desk
 func row(_ name:String,_ path:String,_ action:@escaping ()->Void)->some View{
  let selected=m.project?.dir==path
  return Button(action:action){
   HStack(spacing:6){
    Image(systemName:selected ? "folder.fill":"folder").foregroundStyle(selected ? Color.accentColor:Color.secondary)
    Text(name).lineLimit(1).truncationMode(.middle)
    Spacer(minLength:0)
   }.padding(7).background(selected ? Color.accentColor.opacity(0.14):.clear,in:RoundedRectangle(cornerRadius:7)).contentShape(Rectangle())
  }.help(path)
 }
 var body:some View{
  VStack(alignment:.leading){
   Text(L("Codex 项目")).font(.headline).padding(6)
   if m.syncError{Text(L("未能读取 Codex 项目，请刷新")).font(.caption).foregroundStyle(.orange)}
   ScrollView{
    VStack(alignment:.leading,spacing:3){
     ForEach(m.desktop){d in row(d.name,d.path){m.choose(d)}}
    }
   }
   Button{m.openProject()}label:{Label(L("添加到 Codex"),systemImage:"plus")}.padding(6)
  }.frame(width:155).disabled(m.busy)
 }
}
struct TypeMenu:View{
 @ObservedObject var m:Desk
 var body:some View{
  Menu{
   ForEach(m.latest){t in
    Button((t.ref==m.active?.ref ? "✓ ":"")+t.displayName){m.applyType(t)}.disabled(m.project==nil)
   }
   Divider()
   Button(L("新建任务类型…")){m.editor(TeamType())}
   Button(L("导入模板…")){m.importType()}
   ForEach(m.latest){t in
    Menu(L("管理 · ")+t.displayName){
     if t.id != "builtin"{Button(L("编辑角色与规则…")){m.editor(t)}}
     Button(L("复制并自定义…")){var c=t.copy();c.name=t.displayName+L(" 副本");m.editor(c)}
     Button(L("导出模板…")){m.exportType(t)}
     ForEach(m.types.filter{$0.id==t.id}.reversed(),id:\.version){version in
      Menu(version.displayName+" v"+String(version.version)){
       Button(L("应用此版本")){m.applyType(version)}.disabled(m.project==nil)
       Button(L("导出此版本…")){m.exportType(version)}
      }
     }
    }
   }
  }label:{Text(m.active?.displayName ?? L("任务类型")).lineLimit(1)}.fixedSize(horizontal:false,vertical:true).disabled(m.busy).help(L("选择任务类型、管理角色或分享模板"))
 }
}
