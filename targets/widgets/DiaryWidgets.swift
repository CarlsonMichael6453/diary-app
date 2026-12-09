import SwiftUI
import UIKit
import WidgetKit

@main
struct DiaryWidgetsBundle: WidgetBundle {
  var body: some Widget {
    WriteTodayWidget()
    MoodCheckInWidget()
    StreakWidget()
    PalPeekWidget()
    OnThisDayWidget()
    TodayWidget()
  }
}

struct DiaryTimelineEntry: TimelineEntry {
  let date: Date
  let snapshot: DiarySnapshot
}

/// One entry now and one at each of the next two midnights, so the date, prompt and streak
/// roll over even if the app isn't opened.
struct DiaryProvider: TimelineProvider {
  func placeholder(in context: Context) -> DiaryTimelineEntry {
    DiaryTimelineEntry(date: Date(), snapshot: DiarySnapshot.sample)
  }

  func getSnapshot(in context: Context, completion: @escaping (DiaryTimelineEntry) -> Void) {
    completion(DiaryTimelineEntry(date: Date(), snapshot: context.isPreview ? DiarySnapshot.sample : WidgetStore.load()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<DiaryTimelineEntry>) -> Void) {
    let snapshot = WidgetStore.load()
    let now = Date()
    var entries = [DiaryTimelineEntry(date: now, snapshot: snapshot)]
    var midnight = Calendar.current.startOfDay(for: now)
    for _ in 0..<2 {
      midnight = DayKey.add(1, to: midnight)
      entries.append(DiaryTimelineEntry(date: midnight, snapshot: snapshot))
    }
    completion(Timeline(entries: entries, policy: .atEnd))
  }
}

extension View {
  func diaryBackground(_ color: Color, family: WidgetFamily) -> some View {
    containerBackground(for: .widget) {
      if family.isAccessory {
        Color.clear
      } else {
        color
      }
    }
  }
}

// MARK: - Write today

struct WriteTodayWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "write-today", provider: DiaryProvider()) { entry in
      WriteTodayView(entry: entry)
    }
    .configurationDisplayName("Write today")
    .description("Today's prompt and your pal. Tap to start the page.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    .contentMarginsDisabled()
  }
}

struct WriteTodayView: View {
  @Environment(\.widgetFamily) private var family
  let entry: DiaryTimelineEntry

  var body: some View {
    let day = DiaryDay(date: entry.date, snapshot: entry.snapshot)
    Group {
      switch family {
      case .systemMedium:
        WriteTodayMedium(day: day)
      case .accessoryRectangular:
        WriteTodayRectangular(day: day)
      default:
        WriteTodaySmall(day: day)
      }
    }
    .widgetURL(day.pageURL)
    .diaryBackground(day.palette.paper, family: family)
  }
}

struct WriteTodaySmall: View {
  let day: DiaryDay

  var body: some View {
    ZStack(alignment: .bottomTrailing) {
      RuledPaper(line: day.palette.line, spacing: 26)
      VStack(alignment: .leading, spacing: 6) {
        Eyebrow(text: day.shortLabel, color: day.palette.soft)
        Text(day.wroteToday ? "Today's page is written" : day.saying)
          .font(DiaryFont.script(19))
          .foregroundStyle(day.palette.ink)
          .lineLimit(3)
          .minimumScaleFactor(0.8)
          .frame(width: 88, alignment: .leading)
        Spacer(minLength: 0)
        WritePill(title: day.wroteToday ? "Open" : "Write", palette: day.palette)
      }
      .padding(14)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      PalImage(name: day.palImage)
        .frame(width: 60, height: 64)
        .padding(.trailing, 6)
        .offset(y: 6)
    }
  }
}

struct WriteTodayMedium: View {
  let day: DiaryDay

  var body: some View {
    ZStack(alignment: .topLeading) {
      RuledPaper(line: day.palette.line, spacing: 28)
      VStack(alignment: .leading, spacing: 6) {
        Eyebrow(text: day.longLabel, color: day.palette.soft)
        Text(day.wroteToday ? "Today's page is written. Anything to add?" : day.prompt)
          .font(DiaryFont.display(18))
          .foregroundStyle(day.palette.ink)
          .lineLimit(3)
          .minimumScaleFactor(0.85)
          .frame(width: 186, alignment: .leading)
        Spacer(minLength: 0)
        WritePill(title: day.wroteToday ? "Open today's page" : "Write today's page", palette: day.palette)
      }
      .padding(EdgeInsets(top: 16, leading: 18, bottom: 16, trailing: 0))
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      SpeechBubble(text: day.saying, border: day.palette.line, size: 18)
        .frame(width: 112)
        .padding(.top, 14)
        .padding(.trailing, 14)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topTrailing)
      PalImage(name: day.palImage)
        .frame(width: 92, height: 98)
        .padding(.trailing, 18)
        .offset(y: 8)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
    }
  }
}

struct WriteTodayRectangular: View {
  let day: DiaryDay

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Label(day.wroteToday ? "Page written" : "Write today", systemImage: "pencil")
        .font(.headline)
        .lineLimit(1)
      Text(day.wroteToday ? "Tap to add more." : day.prompt)
        .font(.caption)
        .lineLimit(2)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

// MARK: - Mood check-in

struct MoodCheckInWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "mood-check-in", provider: DiaryProvider()) { entry in
      MoodCheckInView(entry: entry)
    }
    .configurationDisplayName("Mood check-in")
    .description("Tap a face to log today's mood without opening the app.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular])
    .contentMarginsDisabled()
  }
}

struct MoodCheckInView: View {
  @Environment(\.widgetFamily) private var family
  let entry: DiaryTimelineEntry

  var body: some View {
    let day = DiaryDay(date: entry.date, snapshot: entry.snapshot)
    Group {
      switch family {
      case .systemMedium:
        MoodMedium(day: day)
      case .accessoryCircular:
        MoodCircular(day: day)
      default:
        MoodSmall(day: day)
      }
    }
    .widgetURL(day.pageURL)
    .diaryBackground(day.palette.paper, family: family)
  }
}

struct MoodSmall: View {
  let day: DiaryDay

  var body: some View {
    let moods = Array(day.favoriteMoods.prefix(4))
    VStack(alignment: .leading, spacing: 0) {
      Text(day.moodTitle)
        .font(DiaryFont.display(15))
        .foregroundStyle(day.palette.ink)
        .lineLimit(1)
        .minimumScaleFactor(0.8)
      Spacer(minLength: 6)
      VStack(spacing: 10) {
        HStack(spacing: 10) {
          ForEach(Array(moods.prefix(2)), id: \.self) { mood in
            MoodButton(mood: mood, day: day, size: 46)
          }
        }
        HStack(spacing: 10) {
          ForEach(Array(moods.dropFirst(2)), id: \.self) { mood in
            MoodButton(mood: mood, day: day, size: 46)
          }
        }
      }
      .frame(maxWidth: .infinity)
    }
    .padding(EdgeInsets(top: 12, leading: 14, bottom: 12, trailing: 14))
  }
}

struct MoodMedium: View {
  let day: DiaryDay

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(alignment: .top) {
        VStack(alignment: .leading, spacing: 3) {
          Eyebrow(text: day.longLabel, color: day.palette.soft)
          Text(day.moodTitle)
            .font(DiaryFont.display(17))
            .foregroundStyle(day.palette.ink)
            .lineLimit(1)
            .minimumScaleFactor(0.8)
        }
        Spacer(minLength: 8)
        PalImage(name: day.palImage)
          .frame(width: 46, height: 49)
          .offset(y: -4)
      }
      Spacer(minLength: 4)
      HStack(spacing: 0) {
        ForEach(Array(day.favoriteMoods.prefix(6)), id: \.self) { mood in
          VStack(spacing: 4) {
            MoodButton(mood: mood, day: day, size: 42)
            Text(day.snapshot.moodLabel(mood))
              .font(DiaryFont.body(11, weight: .heavy))
              .foregroundStyle(day.palette.soft)
              .lineLimit(1)
              .minimumScaleFactor(0.7)
          }
          .frame(maxWidth: .infinity)
        }
      }
    }
    .padding(EdgeInsets(top: 14, leading: 14, bottom: 12, trailing: 14))
  }
}

struct MoodCircular: View {
  let day: DiaryDay

  var body: some View {
    ZStack {
      AccessoryWidgetBackground()
      VStack(spacing: 1) {
        Image(systemName: day.mood == nil ? "face.smiling" : "face.smiling.inverse")
          .font(.system(size: 22, weight: .semibold))
        Text(day.mood.map { day.snapshot.moodLabel($0) } ?? "Mood")
          .font(.system(size: 10, weight: .semibold))
          .lineLimit(1)
          .minimumScaleFactor(0.6)
      }
      .padding(6)
    }
  }
}

// MARK: - Streak and your week

struct StreakWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "streak", provider: DiaryProvider()) { entry in
      StreakView(entry: entry)
    }
    .configurationDisplayName("Streak")
    .description("Days in a row with a page, and the mood you logged each day.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryInline, .accessoryCircular, .accessoryRectangular])
    .contentMarginsDisabled()
  }
}

struct StreakView: View {
  @Environment(\.widgetFamily) private var family
  let entry: DiaryTimelineEntry

  var body: some View {
    let day = DiaryDay(date: entry.date, snapshot: entry.snapshot)
    Group {
      switch family {
      case .systemMedium:
        YourWeekMedium(day: day)
      case .accessoryInline:
        Label(day.streakText, systemImage: "pencil")
      case .accessoryCircular:
        StreakCircular(day: day)
      case .accessoryRectangular:
        StreakRectangular(day: day)
      default:
        StreakSmall(day: day)
      }
    }
    .widgetURL(DiaryLink.calendar)
    .diaryBackground(day.palette.paper, family: family)
  }
}

struct StreakSmall: View {
  let day: DiaryDay

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(alignment: .top, spacing: 4) {
        VStack(alignment: .leading, spacing: 4) {
          Text("\(day.streak)")
            .font(DiaryFont.display(44))
            .foregroundStyle(day.palette.ink)
            .lineLimit(1)
            .minimumScaleFactor(0.5)
          Text("day streak")
            .font(DiaryFont.body(12, weight: .heavy))
            .foregroundStyle(day.palette.soft)
        }
        Spacer(minLength: 0)
        PalImage(name: day.palImage)
          .frame(width: 48, height: 51)
      }
      Spacer(minLength: 0)
      WeekDots(day: day)
    }
    .padding(EdgeInsets(top: 13, leading: 14, bottom: 14, trailing: 14))
  }
}

struct YourWeekMedium: View {
  let day: DiaryDay

  var body: some View {
    HStack(spacing: 14) {
      VStack(alignment: .leading, spacing: 0) {
        Eyebrow(text: "THIS WEEK", color: day.palette.soft)
        Text("\(day.streak)")
          .font(DiaryFont.display(44))
          .foregroundStyle(day.palette.ink)
          .lineLimit(1)
          .minimumScaleFactor(0.5)
          .padding(.top, 10)
        Text("day streak")
          .font(DiaryFont.body(12, weight: .heavy))
          .foregroundStyle(day.palette.soft)
          .padding(.top, 4)
        Spacer(minLength: 0)
      }
      .frame(width: 78, alignment: .leading)
      WeekFaces(day: day, size: 28)
    }
    .padding(EdgeInsets(top: 14, leading: 16, bottom: 14, trailing: 16))
  }
}

struct StreakCircular: View {
  let day: DiaryDay

  var body: some View {
    Gauge(value: Double(day.writtenThisWeek), in: 0...7) {
      Text("Week")
    } currentValueLabel: {
      Text("\(day.writtenThisWeek)")
    }
    .gaugeStyle(.accessoryCircularCapacity)
    .accessibilityLabel("\(day.writtenThisWeek) of 7 days this week")
  }
}

struct StreakRectangular: View {
  let day: DiaryDay

  var body: some View {
    VStack(alignment: .leading, spacing: 5) {
      Text(day.streakText)
        .font(.headline)
        .lineLimit(1)
      HStack(spacing: 6) {
        ForEach(day.week) { item in
          VStack(spacing: 2) {
            Circle()
              .fill(item.written ? Color.primary : Color.clear)
              .overlay(Circle().strokeBorder(Color.primary.opacity(0.6), lineWidth: 1.5))
              .frame(width: 13, height: 13)
            Text(item.letter)
              .font(.system(size: 9, weight: .semibold))
          }
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

// MARK: - Pal peek

struct PalPeekWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "pal-peek", provider: DiaryProvider()) { entry in
      PalPeekView(entry: entry)
    }
    .configurationDisplayName("Pal peek")
    .description("Your pal and one of their sayings.")
    .supportedFamilies([.systemSmall, .accessoryCircular])
    .contentMarginsDisabled()
  }
}

struct PalPeekView: View {
  @Environment(\.widgetFamily) private var family
  let entry: DiaryTimelineEntry

  var body: some View {
    let day = DiaryDay(date: entry.date, snapshot: entry.snapshot)
    Group {
      switch family {
      case .accessoryCircular:
        ZStack {
          AccessoryWidgetBackground()
          PalImage(name: day.palImage)
            .padding(7)
        }
      default:
        PalPeekSmall(day: day)
      }
    }
    .widgetURL(DiaryLink.pals)
    .diaryBackground(day.palette.chip, family: family)
  }
}

struct PalPeekSmall: View {
  let day: DiaryDay

  var body: some View {
    ZStack(alignment: .topLeading) {
      PalImage(name: day.palImage)
        .frame(width: 116, height: 123)
        .offset(y: 36)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
      SpeechBubble(text: day.saying, border: Color.white, size: 20)
        .frame(maxWidth: 134, alignment: .leading)
        .padding(12)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
  }
}

// MARK: - On this day

struct OnThisDayWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "on-this-day", provider: DiaryProvider()) { entry in
      OnThisDayView(entry: entry)
    }
    .configurationDisplayName("On this day")
    .description("A page from this date in past years. Words and photos stay hidden unless you allow them in Settings.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular])
    .contentMarginsDisabled()
  }
}

struct OnThisDayView: View {
  @Environment(\.widgetFamily) private var family
  let entry: DiaryTimelineEntry

  var body: some View {
    let day = DiaryDay(date: entry.date, snapshot: entry.snapshot)
    Group {
      switch family {
      case .systemMedium:
        MemoryMedium(day: day)
      case .systemLarge:
        MemoryLarge(day: day)
      case .accessoryRectangular:
        MemoryRectangular(day: day)
      default:
        MemorySmall(day: day)
      }
    }
    .widgetURL(day.memoryURL)
    .diaryBackground(day.palette.paper, family: family)
  }
}

struct MemoryMoodRow: View {
  let day: DiaryDay
  let memory: WidgetMemory
  var withDate = true

  var body: some View {
    HStack(spacing: 7) {
      MoodFace(mood: memory.mood, color: day.snapshot.moodColor(memory.mood), size: 22)
      Text(withDate ? "\(day.snapshot.moodLabel(memory.mood)) · \(day.memoryDate)" : day.snapshot.moodLabel(memory.mood))
        .font(DiaryFont.body(12, weight: .heavy))
        .foregroundStyle(day.palette.ink)
        .lineLimit(1)
        .minimumScaleFactor(0.8)
    }
  }
}

struct TapToRead: View {
  let day: DiaryDay

  var body: some View {
    Label("Tap to read", systemImage: "lock.fill")
      .font(DiaryFont.body(12, weight: .heavy))
      .foregroundStyle(day.palette.soft)
  }
}

struct EmptyMemory: View {
  let day: DiaryDay

  var body: some View {
    HStack(alignment: .bottom, spacing: 10) {
      VStack(alignment: .leading, spacing: 6) {
        Eyebrow(text: "ON THIS DAY", color: day.palette.soft)
        Text("Pages from past years show up here.")
          .font(DiaryFont.display(17))
          .foregroundStyle(day.palette.ink)
          .lineLimit(3)
        Spacer(minLength: 0)
      }
      PalImage(name: day.palImage)
        .frame(width: 70, height: 74)
    }
    .padding(14)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }
}

struct MemorySmall: View {
  let day: DiaryDay

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Eyebrow(text: day.memoryLabel, color: day.palette.soft)
      if let memory = day.memory {
        Text(day.memoryDate)
          .font(DiaryFont.display(19))
          .foregroundStyle(day.palette.ink)
          .lineLimit(1)
          .minimumScaleFactor(0.7)
          .padding(.top, 4)
        MemoryMoodRow(day: day, memory: memory, withDate: false)
          .padding(.top, 10)
        Spacer(minLength: 0)
        if let words = day.memoryWords {
          Text(words)
            .font(DiaryFont.script(15))
            .foregroundStyle(day.palette.ink)
            .lineLimit(2)
        } else {
          TapToRead(day: day)
        }
      } else {
        Text("Pages from past years show up here.")
          .font(DiaryFont.display(15))
          .foregroundStyle(day.palette.ink)
          .padding(.top, 6)
        Spacer(minLength: 0)
        PalImage(name: day.palImage)
          .frame(width: 48, height: 51)
          .frame(maxWidth: .infinity, alignment: .trailing)
      }
    }
    .padding(14)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }
}

struct MemoryMedium: View {
  let day: DiaryDay

  var body: some View {
    if let memory = day.memory {
      HStack(spacing: 14) {
        VStack(alignment: .leading, spacing: 0) {
          Eyebrow(text: day.memoryLabel, color: day.palette.soft)
          if let words = day.memoryWords {
            Text(words)
              .font(DiaryFont.script(20))
              .foregroundStyle(day.palette.ink)
              .lineLimit(3)
              .minimumScaleFactor(0.85)
              .padding(.top, 6)
            Spacer(minLength: 0)
            MemoryMoodRow(day: day, memory: memory)
          } else {
            Text(day.memoryDate)
              .font(DiaryFont.display(20))
              .foregroundStyle(day.palette.ink)
              .lineLimit(1)
              .minimumScaleFactor(0.7)
              .padding(.top, 4)
            Spacer(minLength: 0)
            MemoryMoodRow(day: day, memory: memory, withDate: false)
            TapToRead(day: day)
              .padding(.top, 6)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        if let photo = day.memoryPhoto {
          MemoryPhoto(image: photo)
            .frame(width: 118, height: 130)
        } else if day.memoryWords == nil {
          LockTile(palette: day.palette)
            .frame(width: 118, height: 130)
        }
      }
      .padding(14)
    } else {
      EmptyMemory(day: day)
    }
  }
}

struct MemoryLarge: View {
  let day: DiaryDay

  var body: some View {
    if let memory = day.memory {
      VStack(alignment: .leading, spacing: 0) {
        Group {
          if let photo = day.memoryPhoto {
            Image(uiImage: photo)
              .resizable()
              .scaledToFill()
          } else {
            ZStack {
              day.palette.chip
              if day.memoryWords == nil {
                Image(systemName: "lock.fill")
                  .font(.system(size: 30, weight: .semibold))
                  .foregroundStyle(day.palette.chipInk)
              } else {
                PalImage(name: day.palImage)
                  .frame(width: 110, height: 117)
              }
            }
          }
        }
        .frame(height: 170)
        .frame(maxWidth: .infinity)
        .clipped()
        VStack(alignment: .leading, spacing: 0) {
          Eyebrow(text: day.memoryLabel, color: day.palette.soft)
          if let words = day.memoryWords {
            Text(words)
              .font(DiaryFont.script(22))
              .foregroundStyle(day.palette.ink)
              .lineLimit(4)
              .minimumScaleFactor(0.85)
              .padding(.top, 6)
          } else {
            Text(day.memoryDate)
              .font(DiaryFont.display(22))
              .foregroundStyle(day.palette.ink)
              .padding(.top, 4)
            TapToRead(day: day)
              .padding(.top, 8)
          }
          Spacer(minLength: 0)
          MemoryMoodRow(day: day, memory: memory)
        }
        .padding(EdgeInsets(top: 14, leading: 18, bottom: 16, trailing: 18))
      }
    } else {
      EmptyMemory(day: day)
    }
  }
}

struct MemoryRectangular: View {
  let day: DiaryDay

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      if let memory = day.memory {
        Text(memory.yearsAgo == 1 ? "A year ago today" : "\(memory.yearsAgo) years ago today")
          .font(.headline)
          .lineLimit(1)
        Label("\(day.snapshot.moodLabel(memory.mood)) · \(day.memoryDate)", systemImage: "face.smiling")
          .font(.caption)
          .lineLimit(1)
      } else {
        Text("On this day")
          .font(.headline)
        Text("Nothing from past years yet")
          .font(.caption)
          .lineLimit(2)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

// MARK: - Today (large)

struct TodayWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "today", provider: DiaryProvider()) { entry in
      TodayView(entry: entry)
    }
    .configurationDisplayName("Today")
    .description("Today's prompt, your pal and your week in one.")
    .supportedFamilies([.systemLarge])
    .contentMarginsDisabled()
  }
}

struct TodayView: View {
  @Environment(\.widgetFamily) private var family
  let entry: DiaryTimelineEntry

  var body: some View {
    let day = DiaryDay(date: entry.date, snapshot: entry.snapshot)
    VStack(alignment: .leading, spacing: 0) {
      Link(destination: day.pageURL) {
        HStack(alignment: .top, spacing: 12) {
          VStack(alignment: .leading, spacing: 0) {
            Eyebrow(text: day.longLabel, color: day.palette.soft)
            Text(day.wroteToday ? "Today's page is written. Anything to add?" : day.prompt)
              .font(DiaryFont.display(19))
              .foregroundStyle(day.palette.ink)
              .lineLimit(4)
              .minimumScaleFactor(0.85)
              .padding(.top, 6)
            WritePill(title: day.wroteToday ? "Open page" : "Start writing", palette: day.palette)
              .padding(.top, 14)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          VStack(spacing: 8) {
            SpeechBubble(text: day.saying, border: day.palette.line, size: 18)
              .frame(width: 118)
            PalImage(name: day.palImage)
              .frame(width: 96, height: 102)
          }
          .frame(width: 118)
        }
      }
      Spacer(minLength: 0)
      Link(destination: DiaryLink.calendar) {
        VStack(alignment: .leading, spacing: 12) {
          Rectangle()
            .fill(day.palette.line)
            .frame(height: 1.5)
          HStack(alignment: .firstTextBaseline, spacing: 6) {
            Text("\(day.streak)")
              .font(DiaryFont.display(28))
              .foregroundStyle(day.palette.ink)
            Text("day streak")
              .font(DiaryFont.body(12, weight: .heavy))
              .foregroundStyle(day.palette.soft)
            Spacer(minLength: 0)
            Eyebrow(text: "THIS WEEK", color: day.palette.soft)
          }
          WeekFaces(day: day, size: 30)
        }
      }
    }
    .padding(18)
    .diaryBackground(day.palette.paper, family: family)
  }
}
