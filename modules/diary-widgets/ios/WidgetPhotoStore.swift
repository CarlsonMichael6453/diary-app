import Foundation

/// Serializes permission changes with final App Group writes. Image decoding
/// happens outside this lock; a revoked render can never commit afterward.
/// Foundation-only so the real persistence rules can also run in macOS tests.
final class WidgetPhotoStore {
  private struct Access: Decodable {
    struct Day: Decodable {
      struct Memory: Decodable { let hasPhoto: Bool }
      let onThisDay: Memory?
    }
    let showWords: Bool
    let days: [String: Day]
  }

  private let defaults: UserDefaults
  private let folder: URL
  private let files: FileManager
  private let lock = NSLock()
  private var revision: String?

  init(defaults: UserDefaults, folder: URL, files: FileManager = .default) {
    self.defaults = defaults
    self.folder = folder
    self.files = files
  }

  static func photoName(on date: String) -> String? {
    guard date.range(of: #"\A[0-9]{4}-[0-9]{2}-[0-9]{2}\z"#, options: .regularExpression) != nil else { return nil }
    return "otd-\(date).jpg"
  }

  private func access(_ json: String?) -> Access? {
    guard let json = json else { return nil }
    // JSONDecoder requires real Booleans; "false", 1 and missing flags fail closed.
    return try? JSONDecoder().decode(Access.self, from: Data(json.utf8))
  }

  /// Fresh native token, including across React remounts and clock changes.
  func publish(_ json: String) throws -> String {
    lock.lock()
    defer { lock.unlock() }
    let next = UUID().uuidString
    revision = next

    guard let permission = access(json) else {
      defaults.removeObject(forKey: "snapshot")
      try purge()
      return next
    }
    if !permission.showWords {
      // Persist denial before attempting deletion. Failed cleanup cannot
      // authorize an older request, and the widget reader stops showing words.
      defaults.set(try redacted(json), forKey: "snapshot")
      try purge()
    } else {
      // Do not expose an old entry's thumbnail under a newly published day.
      defaults.removeObject(forKey: "snapshot")
      try purge()
      defaults.set(json, forKey: "snapshot")
    }
    return next
  }

  func canRender(revision requested: String) -> Bool {
    lock.lock()
    defer { lock.unlock() }
    return revision == requested && access(defaults.string(forKey: "snapshot"))?.showWords == true
  }

  /// Data is keyed by day, not arbitrary filenames. Stale empty requests are
  /// rejected too, so they cannot delete newer authorized thumbnails.
  func commit(_ thumbnails: [String: Data], revision requested: String) throws -> Bool {
    lock.lock()
    defer { lock.unlock() }
    guard revision == requested else { return false }
    guard let permission = access(defaults.string(forKey: "snapshot")), permission.showWords else {
      try purge()
      return thumbnails.isEmpty
    }
    let allowedDays = Set(permission.days.compactMap { date, day in
      day.onThisDay?.hasPhoto == true && Self.photoName(on: date) != nil ? date : nil
    })
    guard Set(thumbnails.keys).isSubset(of: allowedDays) else { return false }

    var keep = Set<String>()
    for (date, data) in thumbnails {
      guard let name = Self.photoName(on: date) else { return false }
      try data.write(to: folder.appendingPathComponent(name), options: .atomic)
      keep.insert(name)
    }
    try purge(keeping: keep)
    return true
  }

  /// Old bundles may still call setPhotos([]). Nonempty legacy requests never
  /// receive a revision and are rejected by the module.
  func clearLegacyPhotos() throws {
    lock.lock()
    defer { lock.unlock() }
    revision = nil
    try purge()
  }

  private func purge(keeping: Set<String> = []) throws {
    for name in try files.contentsOfDirectory(atPath: folder.path)
      where name.hasPrefix("otd-") && name.hasSuffix(".jpg") && !keeping.contains(name) {
      try files.removeItem(at: folder.appendingPathComponent(name))
    }
  }

  private func redacted(_ json: String) throws -> String {
    guard var object = try JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any] else {
      throw NSError(domain: "DiaryWidgets", code: 2)
    }
    var days = object["days"] as? [String: [String: Any]] ?? [:]
    for (date, var day) in days {
      if var memory = day["onThisDay"] as? [String: Any] {
        memory["words"] = NSNull()
        memory["hasPhoto"] = false
        day["onThisDay"] = memory
        days[date] = day
      }
    }
    object["showWords"] = false
    object["days"] = days
    let data = try JSONSerialization.data(withJSONObject: object)
    return String(decoding: data, as: UTF8.self)
  }
}
