import ExpoModulesCore
import UIKit
import WidgetKit

/// Lets the app hand the widgets a fresh snapshot (src/services/widgetBridge.ts).
/// Everything goes through the App Group named in Info.plist under DiaryAppGroup.
public class DiaryWidgetsModule: Module {
  private static let photos: WidgetPhotoStore? = {
    guard let group = groupId(), let defaults = defaults(),
      let folder = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)
    else { return nil }
    return WidgetPhotoStore(defaults: defaults, folder: folder)
  }()

  public func definition() -> ModuleDefinition {
    Name("DiaryWidgets")

    Function("isAvailable") { () -> Bool in
      return DiaryWidgetsModule.photos != nil
    }

    // Keep old signatures so an older JS bundle does not crash after an upgrade.
    Function("setSnapshot") { (json: String) in
      _ = try DiaryWidgetsModule.publish(json)
    }
    AsyncFunction("setPhotos") { (json: String) in
      guard let list = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [Any], list.isEmpty else { return }
      defer { WidgetCenter.shared.reloadAllTimelines() }
      try DiaryWidgetsModule.photos?.clearLegacyPhotos()
    }

    Function("setSnapshotWithRevision") { (json: String) -> String in
      return try DiaryWidgetsModule.publish(json)
    }
    AsyncFunction("setPhotosWithRevision") { (json: String, revision: String) -> Bool in
      return try DiaryWidgetsModule.savePhotos(json, revision: revision)
    }

    Function("takePendingMoods") { () -> String in
      guard let defaults = DiaryWidgetsModule.defaults() else { return "[]" }
      let pending = defaults.string(forKey: "pendingMoods") ?? "[]"
      defaults.removeObject(forKey: "pendingMoods")
      return pending
    }
  }

  static func groupId() -> String? {
    return Bundle.main.object(forInfoDictionaryKey: "DiaryAppGroup") as? String
  }

  static func defaults() -> UserDefaults? {
    guard let group = groupId() else { return nil }
    return UserDefaults(suiteName: group)
  }

  private static func publish(_ json: String) throws -> String {
    guard let photos = photos else { throw NSError(domain: "DiaryWidgets", code: 1) }
    // Reload after failed deletion too: the denied snapshot was already saved.
    defer { WidgetCenter.shared.reloadAllTimelines() }
    return try photos.publish(json)
  }

  /// Render in private memory, then check permission and commit under the store's
  /// lock. Revocation never waits for image decoding or resizing.
  static func savePhotos(_ json: String, revision: String) throws -> Bool {
    guard let photos = photos,
      let wanted = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [[String: String]]
    else { return false }
    if wanted.isEmpty {
      let committed = try photos.commit([:], revision: revision)
      if committed { WidgetCenter.shared.reloadAllTimelines() }
      return committed
    }
    guard photos.canRender(revision: revision) else { return false }
    var thumbnails: [String: Data] = [:]
    var complete = true
    for item in wanted {
      guard photos.canRender(revision: revision) else { return false }
      guard let date = item["date"], WidgetPhotoStore.photoName(on: date) != nil, let uri = item["uri"] else {
        complete = false
        continue
      }
      let path = URL(string: uri)?.path ?? uri
      guard let image = UIImage(contentsOfFile: path), image.size.width > 0, image.size.height > 0 else {
        complete = false
        continue
      }
      let scale = min(1, 480 / max(image.size.width, image.size.height))
      let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
      let thumbnail = UIGraphicsImageRenderer(size: size).image { _ in
        image.draw(in: CGRect(origin: .zero, size: size))
      }
      if let data = thumbnail.jpegData(compressionQuality: 0.8) { thumbnails[date] = data }
      else { complete = false }
    }
    let committed = try photos.commit(thumbnails, revision: revision)
    if committed { WidgetCenter.shared.reloadAllTimelines() }
    return committed && complete
  }
}
