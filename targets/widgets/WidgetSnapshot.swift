import Foundation
import SwiftUI
import UIKit
import WidgetKit

// The app writes this snapshot to the shared App Group whenever the diary changes
// (src/logic/widgetSnapshot.ts). Widgets only read it. Page words are in it only
// when "Show page words and photos" is on in Settings.

struct WidgetPalette: Codable {
  let paper: String
  let ink: String
  let soft: String
  let accent: String
  let accentInk: String
  let line: String
  let chip: String
  let chipInk: String
}

struct WidgetPal: Codable {
  let id: String
  let name: String
}

struct WidgetMoodInfo: Codable {
  let id: String
  let label: String
  let color: String
}

struct WidgetMemory: Codable {
  let id: String
  let date: String
  let yearsAgo: Int
  let mood: String
  let words: String?
  let hasPhoto: Bool
}

struct WidgetDayInfo: Codable {
  let prompt: String
  let saying: String
  let onThisDay: WidgetMemory?
}

struct DiarySnapshot: Codable {
  let v: Int
  let pal: WidgetPal?
  let theme: WidgetPalette
  let showWords: Bool
  let written: [String]
  let moods: [String: String]
  let pageIds: [String: String]
  let favoriteMoods: [String]
  let moodList: [WidgetMoodInfo]
  let days: [String: WidgetDayInfo]

  func moodInfo(_ id: String) -> WidgetMoodInfo? {
    moodList.first { $0.id == id }
  }

  func moodColor(_ id: String) -> Color {
    Color(hex: moodInfo(id)?.color ?? "#F6C445")
  }

  func moodLabel(_ id: String) -> String {
    moodInfo(id)?.label ?? id.capitalized
  }
}

enum WidgetStore {
  static let snapshotKey = "snapshot"
  static let pendingKey = "pendingMoods"
  static let loggedKey = "loggedMoods"

  static var groupId: String? {
    Bundle.main.object(forInfoDictionaryKey: "DiaryAppGroup") as? String
  }

  static var defaults: UserDefaults? {
    guard let groupId = groupId else { return nil }
    return UserDefaults(suiteName: groupId)
  }

  static func load() -> DiarySnapshot {
    guard
      let text = defaults?.string(forKey: snapshotKey),
      let data = text.data(using: .utf8),
      let snapshot = try? JSONDecoder().decode(DiarySnapshot.self, from: data)
    else { return DiarySnapshot.sample }
    return snapshot
  }

  /// A mood tapped on a widget, shown right away and handed to the app the next time it opens.
  static func loggedMood(on key: String) -> String? {
    let logged = defaults?.dictionary(forKey: loggedKey) as? [String: String]
    return logged?[key]
  }

  static func logMood(_ mood: String, on key: String) {
    guard let defaults = defaults else { return }
    var pending: [[String: String]] = []
    if let text = defaults.string(forKey: pendingKey),
       let data = text.data(using: .utf8),
       let list = (try? JSONSerialization.jsonObject(with: data)) as? [[String: String]] {
      pending = list
    }
    pending.append(["date": key, "mood": mood])
    if let data = try? JSONSerialization.data(withJSONObject: pending),
       let text = String(data: data, encoding: .utf8) {
      defaults.set(text, forKey: pendingKey)
    }
    let oldest = DayKey.key(for: DayKey.add(-7, to: Date()))
    var logged = (defaults.dictionary(forKey: loggedKey) as? [String: String]) ?? [:]
    logged = logged.filter { $0.key >= oldest }
    logged[key] = mood
    defaults.set(logged, forKey: loggedKey)
  }

  /// The photo the app copied for an On this day page. It exists only when words and photos are allowed.
  static func memoryPhoto(on key: String) -> UIImage? {
    guard
      let groupId = groupId,
      let folder = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: groupId)
    else { return nil }
    return UIImage(contentsOfFile: folder.appendingPathComponent("otd-\(key).jpg").path)
  }
}

enum DayKey {
  static let formatter: DateFormatter = {
    let formatter = DateFormatter()
    formatter.calendar = Calendar(identifier: .gregorian)
    formatter.locale = Locale(identifier: "en_US_POSIX")
    formatter.timeZone = TimeZone.current
    formatter.dateFormat = "yyyy-MM-dd"
    return formatter
  }()

  static func key(for date: Date) -> String {
    formatter.string(from: date)
  }

  static func date(from key: String) -> Date? {
    formatter.date(from: key)
  }

  static func add(_ days: Int, to date: Date) -> Date {
    Calendar.current.date(byAdding: .day, value: days, to: date) ?? date.addingTimeInterval(Double(days) * 86_400)
  }

  static func label(_ date: Date, _ format: String) -> String {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "en_US")
    formatter.dateFormat = format
    return formatter.string(from: date)
  }
}

enum DiaryLink {
  static let home = URL(string: "diaryapp://")!
  static let calendar = URL(string: "diaryapp://calendar")!
  static let pals = URL(string: "diaryapp://buddies")!

  static func page(_ id: String) -> URL {
    URL(string: "diaryapp://entry/\(id)") ?? home
  }

  static func newPage(_ key: String) -> URL {
    URL(string: "diaryapp://entry/new?date=\(key)") ?? home
  }
}

enum PalArt {
  /// The app draws pals in more moods than the widgets carry, so similar moods share a picture.
  static func mood(for mood: String?) -> String {
    switch mood {
    case "calm": return "calm"
    case "sad", "anxious", "angry": return "sad"
    case "excited", "fired": return "excited"
    case "loved", "grateful": return "loved"
    case "tired": return "tired"
    default: return "happy"
    }
  }
}

struct Palette {
  let paper: Color
  let ink: Color
  let soft: Color
  let accent: Color
  let accentInk: Color
  let line: Color
  let chip: Color
  let chipInk: Color

  init(_ theme: WidgetPalette) {
    paper = Color(hex: theme.paper)
    ink = Color(hex: theme.ink)
    soft = Color(hex: theme.soft)
    accent = Color(hex: theme.accent)
    accentInk = Color(hex: theme.accentInk)
    line = Color(hex: theme.line)
    chip = Color(hex: theme.chip)
    chipInk = Color(hex: theme.chipInk)
  }
}

extension Color {
  init(hex: String) {
    var text = hex.trimmingCharacters(in: .whitespacesAndNewlines)
    if text.hasPrefix("#") { text.removeFirst() }
    let value = UInt64(text.prefix(6), radix: 16) ?? 0
    self.init(
      .sRGB,
      red: Double((value >> 16) & 0xFF) / 255,
      green: Double((value >> 8) & 0xFF) / 255,
      blue: Double(value & 0xFF) / 255,
      opacity: 1
    )
  }

  /// Faces and speech bubbles keep one dark ink in every book, so they read on any mood color.
  static let faceInk = Color(hex: "#4A2E37")
}

enum DiaryFont {
  static func display(_ size: CGFloat) -> Font {
    .system(size: size, weight: .bold, design: .serif)
  }

  static func body(_ size: CGFloat, weight: Font.Weight = .semibold) -> Font {
    .system(size: size, weight: weight, design: .rounded)
  }

  static func script(_ size: CGFloat) -> Font {
    .custom("Noteworthy-Bold", size: size)
  }
}

struct WeekDay: Identifiable {
  let key: String
  let letter: String
  let written: Bool
  let mood: String?
  let isToday: Bool

  var id: String { key }
}

/// Everything a widget needs for the day it is showing.
struct DiaryDay {
  let date: Date
  let snapshot: DiarySnapshot
  let key: String
  let palette: Palette

  init(date: Date, snapshot: DiarySnapshot) {
    self.date = date
    self.snapshot = snapshot
    self.key = DayKey.key(for: date)
    self.palette = Palette(snapshot.theme)
  }

  var info: WidgetDayInfo? { snapshot.days[key] }
  var prompt: String { info?.prompt ?? "What made you smile today?" }
  var saying: String { info?.saying ?? "I saved you a page" }
  var memory: WidgetMemory? { info?.onThisDay }
  var mood: String? { WidgetStore.loggedMood(on: key) ?? snapshot.moods[key] }
  var wroteToday: Bool { snapshot.written.contains(key) }
  var palImage: String? { snapshot.pal.map { "pal-\($0.id)-\(PalArt.mood(for: mood))" } }
  var palName: String { snapshot.pal?.name ?? "Your pal" }
  var shortLabel: String { DayKey.label(date, "EEE · MMM d").uppercased() }
  var longLabel: String { DayKey.label(date, "EEEE · MMM d").uppercased() }

  var moodTitle: String {
    guard let mood = mood else { return "How's today?" }
    return "Feeling \(snapshot.moodLabel(mood).lowercased())"
  }

  var pageURL: URL {
    if let id = snapshot.pageIds[key] { return DiaryLink.page(id) }
    return DiaryLink.newPage(key)
  }

  /// The same rule as the app: today counts once it has a page, otherwise the run up to yesterday.
  var streak: Int {
    let days = Set(snapshot.written)
    var cursor = days.contains(key) ? date : DayKey.add(-1, to: date)
    var count = 0
    while days.contains(DayKey.key(for: cursor)) {
      count += 1
      cursor = DayKey.add(-1, to: cursor)
    }
    return count
  }

  var streakText: String {
    streak == 0 ? "Start a streak today" : "\(streak)-day streak"
  }

  var week: [WeekDay] {
    let letters = Calendar.current.veryShortWeekdaySymbols
    let written = Set(snapshot.written)
    return (0..<7).reversed().map { back in
      let day = DayKey.add(-back, to: date)
      let dayKey = DayKey.key(for: day)
      let weekday = Calendar.current.component(.weekday, from: day)
      return WeekDay(
        key: dayKey,
        letter: letters[(weekday - 1) % letters.count],
        written: written.contains(dayKey),
        mood: WidgetStore.loggedMood(on: dayKey) ?? snapshot.moods[dayKey],
        isToday: back == 0
      )
    }
  }

  var writtenThisWeek: Int { week.filter { $0.written }.count }

  var favoriteMoods: [String] {
    var list = snapshot.favoriteMoods
    for fallback in ["happy", "calm", "tired", "sad", "excited", "loved"] where !list.contains(fallback) {
      list.append(fallback)
    }
    return list
  }

  var memoryLabel: String {
    guard let memory = memory else { return "ON THIS DAY" }
    return memory.yearsAgo == 1 ? "A YEAR AGO TODAY" : "\(memory.yearsAgo) YEARS AGO TODAY"
  }

  var memoryDate: String {
    guard let memory = memory, let date = DayKey.date(from: memory.date) else { return "" }
    return DayKey.label(date, "MMM d, yyyy")
  }

  /// Words from the past page, only when the person allowed them in Settings.
  var memoryWords: String? {
    guard snapshot.showWords, WidgetStore.load().showWords, let words = memory?.words, !words.isEmpty else { return nil }
    return words
  }

  var memoryPhoto: UIImage? {
    guard snapshot.showWords, WidgetStore.load().showWords, memory?.hasPhoto == true else { return nil }
    return WidgetStore.memoryPhoto(on: key)
  }

  var memoryURL: URL {
    guard let memory = memory else { return DiaryLink.calendar }
    return DiaryLink.page(memory.id)
  }
}

extension WidgetFamily {
  var isAccessory: Bool {
    self == .accessoryInline || self == .accessoryCircular || self == .accessoryRectangular
  }
}

extension DiarySnapshot {
  /// Shown in the widget gallery and before the app has written anything.
  static var sample: DiarySnapshot {
    let today = Date()
    let past = (1...5).map { DayKey.key(for: DayKey.add(-$0, to: today)) }
    let moods = ["happy", "tired", "happy", "excited", "calm"]
    var moodByDay: [String: String] = [:]
    for (index, key) in past.enumerated() { moodByDay[key] = moods[index] }
    return DiarySnapshot(
      v: 1,
      pal: WidgetPal(id: "mochi", name: "Mochi"),
      theme: WidgetPalette(
        paper: "#FFFDF8", ink: "#5C3A45", soft: "#8A6570", accent: "#F2A2B8",
        accentInk: "#5C3A45", line: "#F6D5DE", chip: "#FFE4EC", chipInk: "#7A4456"
      ),
      showWords: false,
      written: past,
      moods: moodByDay,
      pageIds: [:],
      favoriteMoods: ["happy", "calm", "tired", "sad", "excited", "loved"],
      moodList: [
        WidgetMoodInfo(id: "happy", label: "Happy", color: "#F6C445"),
        WidgetMoodInfo(id: "calm", label: "Calm", color: "#8ECAE6"),
        WidgetMoodInfo(id: "sad", label: "Sad", color: "#7A8CFF"),
        WidgetMoodInfo(id: "anxious", label: "Anxious", color: "#C9A0DC"),
        WidgetMoodInfo(id: "excited", label: "Excited", color: "#FF8A5B"),
        WidgetMoodInfo(id: "grateful", label: "Grateful", color: "#F4A4B8"),
        WidgetMoodInfo(id: "angry", label: "Angry", color: "#E85D4C"),
        WidgetMoodInfo(id: "tired", label: "Tired", color: "#9AA0B4"),
        WidgetMoodInfo(id: "loved", label: "Loved", color: "#FF6B9A"),
        WidgetMoodInfo(id: "hopeful", label: "Hopeful", color: "#7DCE82"),
        WidgetMoodInfo(id: "fired", label: "Fired up", color: "#FF5A36"),
      ],
      days: [
        DayKey.key(for: today): WidgetDayInfo(
          prompt: "What made you laugh, even briefly?",
          saying: "I saved you a page",
          onThisDay: nil
        ),
      ]
    )
  }
}
