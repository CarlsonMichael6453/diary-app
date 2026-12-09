import ExpoModulesCore
import UIKit
import WidgetKit

/// Lets the app hand the widgets a fresh snapshot (src/services/widgetBridge.ts).
/// Everything goes through the App Group named in Info.plist under DiaryAppGroup.
public class DiaryWidgetsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DiaryWidgets")

    Function("isAvailable") { () -> Bool in
      return DiaryWidgetsModule.defaults() != nil
    }

    Function("setSnapshot") { (json: String) in
      guard let defaults = DiaryWidgetsModule.defaults() else { return }
      defaults.set(json, forKey: "snapshot")
      WidgetCenter.shared.reloadAllTimelines()
    }

    Function("takePendingMoods") { () -> String in
      guard let defaults = DiaryWidgetsModule.defaults() else { return "[]" }
      let pending = defaults.string(forKey: "pendingMoods") ?? "[]"
      defaults.removeObject(forKey: "pendingMoods")
      return pending
    }

    AsyncFunction("setPhotos") { (json: String) in
      DiaryWidgetsModule.savePhotos(json)
      WidgetCenter.shared.reloadAllTimelines()
    }
  }

  static func groupId() -> String? {
    return Bundle.main.object(forInfoDictionaryKey: "DiaryAppGroup") as? String
  }

  static func defaults() -> UserDefaults? {
    guard let group = groupId() else { return nil }
    return UserDefaults(suiteName: group)
  }

  /// Small copies of On this day photos, named by the day they show. Older copies are removed.
  static func savePhotos(_ json: String) {
    guard
      let group = groupId(),
      let folder = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)
    else { return }
    let wanted = ((try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [[String: String]]) ?? []
    var keep = Set<String>()
    for item in wanted {
      guard let date = item["date"], let uri = item["uri"] else { continue }
      let name = "otd-\(date).jpg"
      let path = URL(string: uri)?.path ?? uri
      guard let image = UIImage(contentsOfFile: path), image.size.width > 0, image.size.height > 0 else { continue }
      let scale = min(1, 480 / max(image.size.width, image.size.height))
      let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
      let thumbnail = UIGraphicsImageRenderer(size: size).image { _ in
        image.draw(in: CGRect(origin: .zero, size: size))
      }
      if let data = thumbnail.jpegData(compressionQuality: 0.8) {
        try? data.write(to: folder.appendingPathComponent(name), options: .atomic)
        keep.insert(name)
      }
    }
    let files = (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []
    for file in files where file.hasPrefix("otd-") && !keep.contains(file) {
      try? FileManager.default.removeItem(at: folder.appendingPathComponent(file))
    }
  }
}
