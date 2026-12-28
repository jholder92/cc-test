import SwiftUI
import UniformTypeIdentifiers

/// The first screen: your gyms, and a new one.
struct Front: View { @Environment(Game.self) private var game; @State private var name = ""; @State private var naming = false; @State private var drop: Shelf.Entry?; @State private var importing = false; @FocusState private var typing: Bool
    var body: some View { GeometryReader { g in let wide = g.size.width > g.size.height
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 0) { Text("Climbing Gym").font(.system(size: 40, weight: .heavy, design: .rounded)); Text("Tycoon").font(.system(size: 40, weight: .heavy, design: .rounded)).foregroundStyle(Ink.warn) }.shadow(color: .black.opacity(0.5), radius: 8, y: 2).accessibilityElement(children: .combine).accessibilityAddTraits(.isHeader)
            if !wide { Spacer(minLength: 0) }
            ScrollView { VStack(spacing: 10) {
                if naming { VStack(alignment: .leading, spacing: 10) { Text("What’s it called?").font(.headline); TextField("The Railway Arch", text: $name).font(.body).padding(12).background(Ink.deep, in: .rect(cornerRadius: 12)).focused($typing).submitLabel(.go).onSubmit { game.start(name: name) }.accessibilityIdentifier("name"); HStack { Button("Back") { naming = false }.buttonStyle(.push); Button("Open the doors") { game.start(name: name) }.buttonStyle(Push(fill: Ink.good, ink: Ink.deep, wide: true)).accessibilityIdentifier("open") } }.padding(14).card(Ink.panel.opacity(0.97)) }
                else { if let e = game.gyms.first { Button { game.resume(e) } label: { gym(e, first: true) }.buttonStyle(.plain).contextMenu { bin(e) }.accessibilityIdentifier("resume") }
                    Button { naming = true; typing = true } label: { HStack(spacing: 12) { Image(systemName: "plus").font(.title3.bold()).frame(width: 44, height: 44).background(Ink.good, in: .circle).foregroundStyle(Ink.deep); VStack(alignment: .leading) { Text("New gym").font(.headline); Text("The Railway Arch. Low ceiling, big plans.").small() }; Spacer() }.padding(12).card(Ink.panel.opacity(0.95)) }.buttonStyle(.plain).accessibilityIdentifier("new") 
                    ForEach(game.gyms.dropFirst()) { e in Button { game.resume(e) } label: { gym(e, first: false) }.buttonStyle(.plain).contextMenu { bin(e) } }
                    Button { importing = true } label: { Label("Open a gym someone sent you", systemImage: "square.and.arrow.down") }.buttonStyle(Push(fill: Ink.panel.opacity(0.9), wide: true)) }
            } }.scrollIndicators(.hidden).scrollBounceBehavior(.basedOnSize).frame(maxHeight: wide ? .infinity : naming ? 170 : min(CGFloat(150 + 78 * game.gyms.count), g.size.height * 0.5)).frame(maxWidth: 440)
        }.padding(18).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading).background(LinearGradient(colors: [Ink.deep.opacity(0.75), .clear, Ink.deep.opacity(wide ? 0.2 : 0.85)], startPoint: .top, endPoint: .bottom).ignoresSafeArea()) }.foregroundStyle(.white)
        .confirmationDialog("Delete \(drop?.name ?? "")?", isPresented: Binding(get: { drop != nil }, set: { if !$0 { drop = nil } }), titleVisibility: .visible) { Button("Delete this gym", role: .destructive) { if let d = drop { game.delete(d) }; drop = nil } } message: { Text("It can’t be brought back.") }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.data]) { if case let .success(u) = $0 { game.bring(u) } } }
    @ViewBuilder private func bin(_ e: Shelf.Entry) -> some View { Button("Delete", systemImage: "trash", role: .destructive) { drop = e } }
    private func gym(_ e: Shelf.Entry, first: Bool) -> some View { HStack(spacing: 12) { Image(systemName: first ? "play.fill" : "building.2.fill").font(.title3).frame(width: 44, height: 44).background(first ? Ink.accent : Ink.panel3, in: .circle); VStack(alignment: .leading, spacing: 1) { Text(e.name).font(.headline).lineLimit(1); Text("Day \(e.day) · \(e.members) members · \(pounds(e.money))").small() }; Spacer(minLength: 0); if e.stars > 0 { Label("\(e.stars)", systemImage: "star.fill").font(.subheadline.bold()).foregroundStyle(Ink.warn) } }.padding(12).card(Ink.panel.opacity(0.95)) }
}
