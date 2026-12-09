import AppIntents
import SwiftUI
import UIKit
import WidgetKit

/// Faint diary rules behind a widget, in the book's line color.
struct RuledPaper: View {
  let line: Color
  var spacing: CGFloat = 26

  var body: some View {
    GeometryReader { geo in
      Path { path in
        var y = spacing
        while y < geo.size.height {
          path.move(to: CGPoint(x: 0, y: y))
          path.addLine(to: CGPoint(x: geo.size.width, y: y))
          y += spacing
        }
      }
      .stroke(line, lineWidth: 1)
    }
  }
}

struct PalImage: View {
  let name: String?

  var body: some View {
    if let name = name {
      Image(name)
        .resizable()
        .scaledToFit()
        .accessibilityHidden(true)
    } else {
      Color.clear
    }
  }
}

struct WritePill: View {
  let title: String
  let palette: Palette
  var size: CGFloat = 13

  var body: some View {
    HStack(spacing: 5) {
      Image(systemName: "pencil")
        .font(.system(size: size, weight: .bold))
      Text(title)
        .font(DiaryFont.body(size, weight: .heavy))
        .lineLimit(1)
    }
    .foregroundStyle(palette.accentInk)
    .padding(.horizontal, 12)
    .padding(.vertical, 7)
    .background(Capsule().fill(palette.accent))
  }
}

struct SpeechBubble: View {
  let text: String
  let border: Color
  var size: CGFloat = 19

  var body: some View {
    Text(text)
      .font(DiaryFont.script(size))
      .foregroundStyle(Color.faceInk)
      .lineLimit(3)
      .minimumScaleFactor(0.8)
      .padding(.horizontal, 9)
      .padding(.vertical, 5)
      .background(
        RoundedRectangle(cornerRadius: 14, style: .continuous)
          .fill(Color.white)
          .overlay(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
              .stroke(border, lineWidth: 1.5)
          )
      )
      .overlay(alignment: .bottom) {
        Rectangle()
          .fill(Color.white)
          .frame(width: 10, height: 10)
          .rotationEffect(.degrees(45))
          .offset(y: 4)
      }
  }
}

/// A mood as a colored circle with a small drawn face, like the mood picker in the app.
struct MoodFace: View {
  let mood: String
  let color: Color
  var size: CGFloat = 44

  var body: some View {
    ZStack {
      Circle().fill(color)
      FaceShape(mood: mood)
        .stroke(Color.faceInk, style: StrokeStyle(lineWidth: max(1.4, size * 0.05), lineCap: .round, lineJoin: .round))
        .frame(width: size * 0.6, height: size * 0.6)
    }
    .frame(width: size, height: size)
    .accessibilityHidden(true)
  }
}

struct FaceShape: Shape {
  let mood: String

  func path(in rect: CGRect) -> Path {
    let s = min(rect.width, rect.height) / 24
    let ox = rect.midX - 12 * s
    let oy = rect.midY - 12 * s
    func pt(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: ox + x * s, y: oy + y * s) }
    func dot(_ x: CGFloat, _ y: CGFloat) -> CGRect { CGRect(x: ox + (x - 0.8) * s, y: oy + (y - 0.8) * s, width: 1.6 * s, height: 1.6 * s) }

    var path = Path()
    switch mood {
    case "calm":
      path.move(to: pt(7.5, 10.2)); path.addQuadCurve(to: pt(10.5, 10.2), control: pt(9, 11.5))
      path.move(to: pt(13.5, 10.2)); path.addQuadCurve(to: pt(16.5, 10.2), control: pt(15, 11.5))
      path.move(to: pt(9.5, 15)); path.addQuadCurve(to: pt(14.5, 15), control: pt(12, 16.6))
    case "tired":
      path.move(to: pt(7.5, 10.5)); path.addLine(to: pt(10.5, 10.5))
      path.move(to: pt(13.5, 10.5)); path.addLine(to: pt(16.5, 10.5))
      path.addEllipse(in: CGRect(x: ox + 10.8 * s, y: oy + 14.3 * s, width: 2.4 * s, height: 2.4 * s))
    case "sad", "anxious":
      path.addEllipse(in: dot(9, 10)); path.addEllipse(in: dot(15, 10))
      path.move(to: pt(9, 16.5)); path.addQuadCurve(to: pt(15, 16.5), control: pt(12, 13.5))
    case "angry":
      path.move(to: pt(7.5, 8)); path.addLine(to: pt(10.5, 9.2))
      path.move(to: pt(16.5, 8)); path.addLine(to: pt(13.5, 9.2))
      path.addEllipse(in: dot(9, 11)); path.addEllipse(in: dot(15, 11))
      path.move(to: pt(9.5, 16)); path.addLine(to: pt(14.5, 16))
    case "excited", "fired":
      path.addEllipse(in: dot(9, 10)); path.addEllipse(in: dot(15, 10))
      path.move(to: pt(8, 13.5)); path.addLine(to: pt(16, 13.5))
      path.addQuadCurve(to: pt(8, 13.5), control: pt(12, 19.5))
      path.closeSubpath()
    case "loved", "grateful":
      path.move(to: pt(7.8, 10.6)); path.addQuadCurve(to: pt(10.2, 10.6), control: pt(9, 8.8))
      path.move(to: pt(13.8, 10.6)); path.addQuadCurve(to: pt(16.2, 10.6), control: pt(15, 8.8))
      path.move(to: pt(9, 14.2)); path.addQuadCurve(to: pt(15, 14.2), control: pt(12, 17.2))
    default:
      path.addEllipse(in: dot(9, 10)); path.addEllipse(in: dot(15, 10))
      path.move(to: pt(8.5, 14)); path.addQuadCurve(to: pt(15.5, 14), control: pt(12, 17.5))
    }
    return path
  }
}

/// Seven dots, oldest first: a check for days with a page, a ring for today, a small dot otherwise.
struct WeekDots: View {
  let day: DiaryDay

  var body: some View {
    HStack(spacing: 0) {
      ForEach(day.week) { item in
        VStack(spacing: 4) {
          Text(item.letter)
            .font(DiaryFont.body(10, weight: .heavy))
            .foregroundStyle(day.palette.soft)
          ZStack {
            if item.written {
              Circle().fill(day.palette.accent)
              Image(systemName: "checkmark")
                .font(.system(size: 8, weight: .black))
                .foregroundStyle(day.palette.accentInk)
            } else if item.isToday {
              Circle().strokeBorder(day.palette.ink, lineWidth: 2)
            } else {
              Circle().fill(day.palette.soft).frame(width: 6, height: 6)
            }
          }
          .frame(width: 16, height: 16)
        }
        .frame(maxWidth: .infinity)
      }
    }
  }
}

/// The week with each day's mood: a face when a mood was logged, a plus ring for today.
struct WeekFaces: View {
  let day: DiaryDay
  var size: CGFloat = 28

  var body: some View {
    HStack(spacing: 0) {
      ForEach(day.week) { item in
        VStack(spacing: 6) {
          Group {
            if let mood = item.mood {
              MoodFace(mood: mood, color: day.snapshot.moodColor(mood), size: size)
            } else if item.isToday {
              ZStack {
                Circle().strokeBorder(day.palette.ink, lineWidth: 2)
                Image(systemName: "plus")
                  .font(.system(size: size * 0.4, weight: .bold))
                  .foregroundStyle(day.palette.ink)
              }
              .frame(width: size, height: size)
            } else if item.written {
              ZStack {
                Circle().fill(day.palette.accent)
                Image(systemName: "checkmark")
                  .font(.system(size: size * 0.36, weight: .black))
                  .foregroundStyle(day.palette.accentInk)
              }
              .frame(width: size, height: size)
            } else {
              Circle().fill(day.palette.soft).frame(width: 6, height: 6).frame(width: size, height: size)
            }
          }
          Text(item.letter)
            .font(DiaryFont.body(11, weight: .heavy))
            .foregroundStyle(day.palette.soft)
        }
        .frame(maxWidth: .infinity)
      }
    }
  }
}

/// A mood face that logs the mood for today when tapped, without opening the app.
struct MoodButton: View {
  let mood: String
  let day: DiaryDay
  var size: CGFloat = 44

  var body: some View {
    Button(intent: LogMoodIntent(mood: mood, date: day.key)) {
      MoodFace(mood: mood, color: day.snapshot.moodColor(mood), size: size)
        .overlay(
          Circle()
            .strokeBorder(day.palette.ink, lineWidth: day.mood == mood ? 2.5 : 0)
            .padding(-5)
        )
    }
    .buttonStyle(.plain)
    .accessibilityLabel(day.snapshot.moodLabel(mood))
  }
}

struct LockTile: View {
  let palette: Palette

  var body: some View {
    RoundedRectangle(cornerRadius: 14, style: .continuous)
      .fill(palette.chip)
      .overlay(
        Image(systemName: "lock.fill")
          .font(.system(size: 24, weight: .semibold))
          .foregroundStyle(palette.chipInk)
      )
      .accessibilityLabel("Hidden")
  }
}

struct MemoryPhoto: View {
  let image: UIImage

  var body: some View {
    Image(uiImage: image)
      .resizable()
      .scaledToFill()
      .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
      .accessibilityLabel("Photo from that page")
  }
}

struct Eyebrow: View {
  let text: String
  let color: Color

  var body: some View {
    Text(text)
      .font(DiaryFont.body(11, weight: .heavy))
      .tracking(0.8)
      .foregroundStyle(color)
      .lineLimit(1)
      .minimumScaleFactor(0.8)
  }
}
