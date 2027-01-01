@main struct HeaderTest {
 @MainActor static func main(){
  let app=NSApplication.shared
  app.setActivationPolicy(.accessory)
  let delegate=App()
  let m=delegate.m
  let original=UserDefaults.standard.string(forKey:Language.key)
  defer{UserDefaults.standard.set(original,forKey:Language.key)}
  m.setLanguage(.zh)
  let dir="/tmp/测试 & 项目 #1"
  let url=Desk.newChatURL(dir)!
  precondition(url.host=="new" && URLComponents(url:url,resolvingAgainstBaseURL:false)?.queryItems==[URLQueryItem(name:"path",value:dir)])
  let p=Floating(contentRect:NSRect(x:100,y:100,width:380,height:680),styleMask:[.borderless,.resizable,.nonactivatingPanel],backing:.buffered,defer:false)
  m.panel=p
  let root=PanelContent(m,frame:NSRect(origin:.zero,size:p.frame.size))
  p.contentView=root
  root.layoutSubtreeIfNeeded()
  func checkCorners(){
   guard let mask=root.maskImage,let layer=root.layer else{fatalError("Missing corner mask")}
   precondition(layer.masksToBounds && layer.cornerRadius==16)
   let w=Int(root.bounds.width),h=Int(root.bounds.height)
   let bitmap=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:w,pixelsHigh:h,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
   NSGraphicsContext.saveGraphicsState()
   NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:bitmap)
   mask.draw(in:root.bounds,from:.zero,operation:.copy,fraction:1)
   NSGraphicsContext.restoreGraphicsState()
   for x in [1,w-2]{
    for y in [1,h-2]{precondition(bitmap.colorAt(x:x,y:y)!.alphaComponent<0.01)}
    precondition(bitmap.colorAt(x:x,y:h/2)!.alphaComponent>0.99)
   }
   for y in [1,h-2]{precondition(bitmap.colorAt(x:w/2,y:y)!.alphaComponent>0.99)}
   precondition(bitmap.colorAt(x:9,y:9)!.alphaComponent>0.99)
  }
  checkCorners()
  let h=root.header
  precondition(h.title.stringValue.contains("Codex Sidecar") && h.title.intrinsicContentSize.width <= h.title.frame.width)
  for x in [25,160,230]{
   precondition(root.hitTest(NSPoint(x:x,y:655))===h,"drag area")
  }
  for (i,b) in [h.hide,h.fold,h.refresh].enumerated(){
   precondition(root.hitTest(NSPoint(x:355-i*36,y:655))===b,"button")
   precondition(b.acceptsFirstMouse(for:nil))
  }
  let top=p.frame.maxY
  h.fold.performClick(nil)
  root.layoutSubtreeIfNeeded()
  checkCorners()
  precondition(p.frame.height==50 && p.frame.maxY==top && root.board.isHidden)
  precondition(root.hitTest(NSPoint(x:319,y:25))===h.fold)
  h.fold.performClick(nil)
  root.layoutSubtreeIfNeeded()
  precondition(p.frame.height==680 && p.frame.maxY==top && !root.board.isHidden)
  checkCorners()
  print("PASS transparent corners and solid edges in expanded, collapsed and restored masks")
  h.refresh.performClick(nil)
  precondition(m.busy && !h.refresh.isEnabled)
  let limit=Date().addingTimeInterval(30)
  while m.busy && Date()<limit{RunLoop.main.run(until:Date().addingTimeInterval(0.05))}
  print(h.status.stringValue,m.rows.count,m.error)
  precondition(h.status.stringValue=="已刷新" && h.refresh.isEnabled)
  print("PASS header hit testing, collapse, expand, refresh")
  precondition(!m.syncError && m.active != nil)
  let t=m.active!
  let bytes=try! t.portable()
  let shared=try! JSONDecoder().decode(TeamType.self,from:bytes)
  precondition(shared.id.isEmpty && shared.roles.count==t.roles.count && shared.roles[0].id != t.roles[0].id)
  var invalid=shared
  invalid.guide="/Users/example/private"
  precondition((try? invalid.portable()) == nil)
  let editor=NSHostingView(rootView:TypeEditor(draft:shared){_ in})
  precondition(editor.fittingSize.width>600)
  print("PASS native template roundtrip, privacy guard, editor layout, project sync",m.desktop.count)
  delegate.installStatusItem()
  defer{NSStatusBar.system.removeStatusItem(delegate.item)}
  let button=delegate.item.button!
  precondition(button.title=="Sidecar" && delegate.statusMenu.items.last?.title=="退出 Codex Sidecar")
  precondition(delegate.statusMenu.items.last?.action == #selector(App.quit))
  precondition(!Language.system.english("zh-Hans") && Language.system.english("en-US"))
  m.setLanguage(.en)
  precondition(Desk().language == .en && L("未分配")=="Unassigned")
  precondition(h.refresh.toolTip=="Refresh sessions" && h.fold.toolTip=="Collapse")
  precondition(delegate.statusMenu.items.last?.title=="Quit Codex Sidecar")
  precondition(m.types[0].displayName=="Development" && TeamType(name:"开发").displayName=="开发")
  m.setLanguage(.zh)
  precondition(h.refresh.toolTip=="刷新会话" && delegate.statusMenu.items.last?.title=="退出 Codex Sidecar")
  print("PASS system language, persistence, live English/Chinese controls and custom names")
  precondition(!delegate.applicationShouldTerminateAfterLastWindowClosed(app))
  p.orderFrontRegardless()
  h.hide.performClick(nil)
  precondition(!p.isVisible && delegate.item.isVisible)
  button.performClick(nil)
  precondition(p.isVisible)
  button.performClick(nil)
  precondition(!p.isVisible && delegate.item.isVisible)
  print("PASS menu bar toggle, hide and quit action wiring")
 }
}
