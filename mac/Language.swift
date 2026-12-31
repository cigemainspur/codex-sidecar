import Foundation

enum Language: String, CaseIterable {
 case system, zh, en
 static let key="sidecar.interfaceLanguage"
 static var current:Language { Language(rawValue:UserDefaults.standard.string(forKey:key) ?? "") ?? .system }
 func english(_ preferred:String=Locale.preferredLanguages.first ?? "en")->Bool {
  self == .system ? !preferred.lowercased().hasPrefix("zh") : self == .en
 }
 var title:String{
  switch self{case .system:return L("跟随系统");case .zh:return "简体中文";case .en:return "English"}
 }
 static let dictionary:[String:String]={
  guard let url=Bundle.main.url(forResource:"en",withExtension:"json"),
        let data=try? Data(contentsOf:url),
        let strings=try? JSONDecoder().decode([String:String].self,from:data) else{return [:]}
  return strings
 }()
}
func L(_ text:String)->String{
 Language.current.english() ? (Language.dictionary[text] ?? text):text
}
func applyTitle(_ project:String,_ template:String)->String{
 Language.current.english() ? "Apply “\(template)” to “\(project)”?" : "为「\(project)」应用「\(template)」？"
}
extension TeamType {
 var displayName:String{id=="builtin" ? L(name):name}
}
extension Role {
 var displayName:String{id.hasPrefix("r-") ? name:L(name)}
}
