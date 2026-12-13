import Foundation

/// Runs the same Foundation persistence code used by the Expo bridge, without
/// requiring an app host. The iPhone workflow runs this before the native build.
@main
struct WidgetPhotoStoreTests {
  static let date = "2026-12-08"
  static let image = Data("recognizable test thumbnail".utf8)
  static var checks = 0

  static func expect(_ condition: Bool, _ message: String) {
    precondition(condition, message)
    checks += 1
  }

  static func snapshot(_ allowed: Bool, hasPhoto: Bool = true) -> String {
    return #"{"showWords":\#(allowed),"days":{"2026-12-08":{"onThisDay":{"hasPhoto":\#(hasPhoto),"words":"private test words"}}}}"#
  }

  static func main() throws {
    let suite = "diary-widget-tests-\(UUID().uuidString)"
    let defaults = UserDefaults(suiteName: suite)!
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent(suite)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    defer {
      defaults.removePersistentDomain(forName: suite)
      try? FileManager.default.removeItem(at: folder)
    }
    let store = WidgetPhotoStore(defaults: defaults, folder: folder)
    let photo = folder.appendingPathComponent("otd-\(date).jpg")
    let original = folder.appendingPathComponent("original-diary-photo.jpg")
    try image.write(to: original)

    expect(!store.canRender(revision: "missing"), "No snapshot defaults to private")
    expect(try !store.commit([date: image], revision: "missing"), "Unpublished requests cannot write")

    let first = try store.publish(snapshot(true))
    expect(store.canRender(revision: first), "Explicit permission allows rendering")
    expect(try store.commit([date: image], revision: first), "Current revision commits")
    expect(try Data(contentsOf: photo) == image, "The thumbnail is actually on disk")

    let denied = try store.publish(snapshot(false))
    expect(!FileManager.default.fileExists(atPath: photo.path), "Revocation removes existing thumbnails")
    expect(try Data(contentsOf: original) == image, "Revocation leaves original photos alone")
    expect(!store.canRender(revision: first), "Old render is invalidated")
    expect(try !store.commit([date: image], revision: first), "Pending render cannot restore a revoked thumbnail")
    expect(try !store.commit([date: image], revision: denied), "Current denied revision cannot write photos")
    expect(try store.commit([:], revision: denied), "Cleanup succeeds with permission off")
    expect(!defaults.string(forKey: "snapshot")!.contains("private test words"), "Native denial also redacts words")

    let enabled = try store.publish(snapshot(true))
    expect(enabled != first && enabled != denied, "Native revision is never reused")
    expect(try store.commit([date: image], revision: enabled), "Re-enabling permits a fresh copy")
    expect(try !store.commit([date: image], revision: first), "OFF then ON never revives an old request")
    expect(try !store.commit([:], revision: denied), "Stale cleanup cannot remove a newer photo")
    expect(FileManager.default.fileExists(atPath: photo.path), "New photo survives stale cleanup")

    let removed = try store.publish(snapshot(true, hasPhoto: false))
    expect(!FileManager.default.fileExists(atPath: photo.path), "Deleting a photo clears the old copy")
    expect(try !store.commit([date: image], revision: removed), "Dates without photos cannot receive a copy")
    expect(try !store.commit(["../escape": image], revision: removed), "Arbitrary paths are rejected")
    expect(WidgetPhotoStore.photoName(on: "../escape") == nil, "Filename construction rejects traversal")
    expect(WidgetPhotoStore.photoName(on: date + "\n") == nil, "Dates are exactly the filename format")

    // Both possible lock orders must finish private: either a write lands first
    // and is purged, or revocation wins and the obsolete write is rejected.
    for _ in 0..<20 {
      let token = try store.publish(snapshot(true))
      let operations = DispatchGroup()
      operations.enter()
      DispatchQueue.global().async {
        defer { operations.leave() }
        do { _ = try store.commit([date: image], revision: token) }
        catch { preconditionFailure("Unexpected test write failure: \(error)") }
      }
      operations.enter()
      DispatchQueue.global().async {
        defer { operations.leave() }
        do { _ = try store.publish(snapshot(false)) }
        catch { preconditionFailure("Unexpected test revoke failure: \(error)") }
      }
      expect(operations.wait(timeout: .now() + 5) == .success, "Concurrent operations do not deadlock")
      expect(!FileManager.default.fileExists(atPath: photo.path), "Concurrent revocation always leaves no thumbnail")
    }

    for invalid in ["broken JSON", "{}", #"{"showWords":"false","days":{}}"#, #"{"showWords":1,"days":{}}"#, #"{"showWords":true}"#] {
      let token = try store.publish(invalid)
      expect(!store.canRender(revision: token), "Missing or malformed permissions fail closed")
      expect(defaults.string(forKey: "snapshot") == nil, "Malformed snapshots are removed")
    }

    let beforeLegacy = try store.publish(snapshot(true))
    _ = try store.commit([date: image], revision: beforeLegacy)
    try store.clearLegacyPhotos()
    expect(!FileManager.default.fileExists(atPath: photo.path), "Legacy empty cleanup still works")
    expect(try !store.commit([date: image], revision: beforeLegacy), "Legacy cleanup invalidates pending writes")

    // A real I/O failure must propagate while permission remains denied. Using a
    // regular file as the directory deterministically fails even in privileged CI.
    let badFolder = folder.appendingPathComponent("not-a-directory")
    try image.write(to: badFolder)
    let failing = WidgetPhotoStore(defaults: defaults, folder: badFolder)
    do {
      _ = try failing.publish(snapshot(false))
      preconditionFailure("Expected cleanup failure")
    } catch {
      expect(defaults.string(forKey: "snapshot")?.contains("private test words") == false, "Denial persists after I/O failure")
      expect(!store.canRender(revision: beforeLegacy), "Permission stays revoked after I/O failure")
    }
    do {
      _ = try failing.publish(snapshot(true))
      preconditionFailure("Expected publication failure")
    } catch {
      expect(defaults.string(forKey: "snapshot") == nil, "Failed publication never re-enables old private data")
    }
    let retry = try store.publish(snapshot(false))
    expect(try store.commit([:], revision: retry), "A later cleanup can recover after I/O failure")
    print("WidgetPhotoStore: \(checks) assertions passed")
  }
}
