import AppIntents
import WidgetKit

/// Runs when a face on the Mood check-in widget is tapped. It never opens the app:
/// the mood is shown on the widget right away and the app picks it up the next time it opens.
struct LogMoodIntent: AppIntent {
  static let title: LocalizedStringResource = "Log today's mood"
  static let isDiscoverable = false

  @Parameter(title: "Mood")
  var mood: String

  @Parameter(title: "Day")
  var date: String

  init() {}

  init(mood: String, date: String) {
    self.mood = mood
    self.date = date
  }

  func perform() async throws -> some IntentResult {
    WidgetStore.logMood(mood, on: date)
    WidgetCenter.shared.reloadAllTimelines()
    return .result()
  }
}
