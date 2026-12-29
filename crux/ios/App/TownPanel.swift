import SwiftUI

enum TownTab: Hashable { case today, talk, sponsors, rules, rivals, regulars, photos }

/// The town around the gym: the weather, what people are saying, who'd like their name on your walls, and the competition.
struct TownPanel: View { @Environment(Game.self) private var game; @State private var said: String?
    private func done(_ no: String?, _ sound: String = "tap") { said = no; if no == nil { game.sound.play(sound); game.buzz(.success) } else { game.buzz(.error) }; game.beat += 1 }
    var body: some View { @Bindable var game = game; let g = game.gym
        PanelHead(title: "Town", sub: "\(Weather.season(g.day)), \(g.life.now.name.lowercased())")
        Chips(items: [(TownTab.today, "Today"), (.talk, "Talk"), (.sponsors, "Sponsors"), (.rules, "House rules"), (.rivals, "Other gyms"), (.regulars, "Regulars"), (.photos, "Photos")], pick: $game.townTab).padding(.horizontal, 14).padding(.bottom, 6).onChange(of: game.townTab) { said = nil }
        Scroller { if let t = said { Label(t, systemImage: "exclamationmark.triangle.fill").font(.uiFootnote.bold()).foregroundStyle(Ink.warn) }
            switch game.townTab { case .today: today(g); case .talk: talk(g); case .sponsors: sponsors(g); case .rules: rules(g); case .rivals: rivals(g); case .regulars: regulars(g); case .photos: Scrapbook() } }
    }

    // ---------------------------------------------------------------- today
    @ViewBuilder private func today(_ g: Gym) -> some View { let l = g.life
        if let c = l.choice { Button { game.ask() } label: { Label(c.title, systemImage: "hand.raised.fill") }.buttonStyle(Push(fill: Ink.warn, ink: Ink.deep, wide: true)) }
        if let k = l.leak { hole(g, k) }
        HStack(alignment: .top, spacing: 6) { ForEach(Array(l.weather.prefix(4).enumerated()), id: \.offset) { i, w in
            VStack(spacing: 6) { Text(i == 0 ? "Today" : weekdays[(g.day + i) % 7]).font(.uiCaption.bold()).foregroundStyle(Ink.text2); Sign(w.symbol).symbolRenderingMode(.multicolor).font(.uiTitle2).frame(height: 30); Text(w.name).font(.uiCaption).multilineTextAlignment(.center); Text(pull(w.demand)).font(.uiCaption.bold()).monospacedDigit().foregroundStyle(w.demand > 1.005 ? Ink.good : w.demand < 0.995 ? Ink.warn : Ink.text2) }
                .frame(maxWidth: .infinity).padding(.vertical, 10).card(i == 0 ? Ink.panel3 : Ink.panel2, r: 12).accessibilityElement(children: .combine) } }
        Text("\(Int(g.outside.rounded()))° outside. \(l.now.note) The percentages are how many people turn up, against an ordinary day.").small()
        VStack(alignment: .leading, spacing: 8) { HStack { Label(g.buzzing ? "The gym is buzzing" : "The buzz", systemImage: g.buzzing ? "party.popper.fill" : "waveform").font(.uiSubheadline.bold()); Spacer(); Text("\(Int(g.mood * 100))%").font(.uiFootnote.bold()).monospacedDigit().foregroundStyle(Ink.text2) }; Meter(value: g.mood, tint: g.buzzing ? Ink.c(0xff8fd0) : Ink.sky); Text(g.buzzing ? "Everybody climbs harder and enjoys it more until the mirrorball goes back up." : "People getting to the top fills it, and so does cheering for somebody who’s about to fall. Fill it up and the mirrorball comes down.").small(); if l.fun.shouts > 0 { Text("\(l.fun.shouts) cheer\(l.fun.shouts == 1 ? "" : "s"), \(l.fun.tops) of them all the way to the top").small() } }.padding(12).card(Ink.panel2)
        if let c = l.challenge { challenge(c, g) }
        let on = l.boosts.filter { $0.until > g.day }; if !on.isEmpty { Heading("Bringing people in"); VStack(spacing: 2) { ForEach(on) { b in Line(label: b.label, value: "\(pull(b.demand)), \(left(b.until - g.day))", tint: b.demand >= 1 ? Ink.good : Ink.warn) } }.padding(12).card(Ink.panel2) }
        if !l.past.isEmpty { Heading("Challenges so far"); ForEach(l.past.suffix(4).reversed()) { c in HStack { Sign(c.state == "won" ? "checkmark.circle.fill" : "xmark.circle").foregroundStyle(c.state == "won" ? Ink.good : Ink.text3); Text(ChallengeDef.of(c.kind).title).font(.uiSubheadline); Spacer(); Text(c.state == "won" ? pounds(c.money) : "Not this time").font(.uiFootnote.bold()).foregroundStyle(c.state == "won" ? Ink.good : Ink.text2) }.frame(minHeight: 28).accessibilityElement(children: .combine) } }
    }
    private func pull(_ k: Double) -> String { let n = Int(((k - 1) * 100).rounded()); return n > 0 ? "+\(n)%" : n < 0 ? "−\(-n)%" : "Usual" }
    private func left(_ n: Int) -> String { n <= 1 ? "last day" : "\(n) days left" }
    private func hole(_ g: Gym, _ k: Leak) -> some View { let c = g.roofCosts
        return VStack(alignment: .leading, spacing: 8) { Label("The roof is leaking", systemImage: "drop.fill").font(.uiSubheadline.bold()).foregroundStyle(Ink.sky); Text(k.bucket ? "There’s a bucket under it. It will get bigger every time it rains." : "There’s a puddle spreading across the floor.").small()
            Wrap { Button("Repair it, \(pounds(c.repair))") { done(game.sim.fixRoof("repair"), "build") }.buttonStyle(.go); Button("Patch it, \(pounds(c.patch))") { done(game.sim.fixRoof("patch"), "build") }.buttonStyle(.push); if !k.bucket { Button("Put a bucket under it") { done(game.sim.fixRoof("bucket")) }.buttonStyle(.push) } } }.padding(12).frame(maxWidth: .infinity, alignment: .leading).card(Ink.panel2)
    }
    private func challenge(_ c: Challenge, _ g: Gym) -> some View { let d = ChallengeDef.of(c.kind)
        return VStack(alignment: .leading, spacing: 8) {
            HStack { Label(d.title, systemImage: "flag.2.crossed.fill").font(.uiSubheadline.bold()).foregroundStyle(Ink.warn); Spacer(); Text(pounds(c.money)).font(.uiSubheadline.bold()).foregroundStyle(Ink.good) }
            Text(d.body(c.n, clock(c.minute))).small(); Text("\(d.goal(c.need)). You’d also earn a golden carabiner.").font(.uiFootnote.bold())
            if c.state == "offer" { HStack { Button("We’d love to") { game.sim.answer(challenge: true); done(nil, "goal") }.buttonStyle(.go).accessibilityIdentifier("challenge-yes"); Button("Not this time") { game.sim.answer(challenge: false); done(nil) }.buttonStyle(.push) } }
            else if c.state == "running" { Text("\(min(c.done, c.need)) of \(c.need)").font(.uiFootnote.bold()).monospacedDigit(); Meter(value: Double(c.done) / Double(max(1, c.need)), tint: Ink.warn) } else { Label(c.day == g.day ? "Today at \(clock(c.minute))" : "Tomorrow at \(clock(c.minute))", systemImage: "checkmark.circle.fill").font(.uiFootnote.bold()).foregroundStyle(Ink.good) }
        }.padding(12).frame(maxWidth: .infinity, alignment: .leading).card(Ink.panel2)
    }

    // ---------------------------------------------------------------- talk
    @ViewBuilder private func talk(_ g: Gym) -> some View {
        if g.life.feed.isEmpty { Text("Nobody has said anything yet. Give them a day or two.").small() } else { Text("What people are posting about you. A kind reply with a free coffee costs £15 and goes a long way.").small() }
        ForEach(g.life.feed.reversed()) { p in
            VStack(alignment: .leading, spacing: 5) { HStack { Text(p.who).font(.uiSubheadline.bold()); Spacer(); Text(p.day == g.day ? clock(p.minute) : p.day == g.day - 1 ? "Yesterday" : "Day \(p.day + 1)").font(.uiCaption).foregroundStyle(Ink.text3) }; Text(p.text).font(.uiSubheadline).fixedSize(horizontal: false, vertical: true)
                HStack { Label("\(p.likes)", systemImage: "heart.fill").font(.uiCaption).foregroundStyle(Ink.text2).accessibilityLabel("\(p.likes) likes"); Spacer(); if p.replied { Label("You replied", systemImage: "arrowshape.turn.up.left.fill").font(.uiCaption).foregroundStyle(Ink.good) } else if p.tone < 0 && p.person != nil { Button("Reply kindly, £15") { done(game.sim.reply(p.id)) }.buttonStyle(.push) } }.frame(minHeight: 24) }
                .padding(12).card(Ink.panel2).overlay(alignment: .leading) { if p.tone < 0 { Capsule().fill(Ink.warn).frame(width: 3).padding(.vertical, 12) } } }
    }

    // ---------------------------------------------------------------- sponsors
    @ViewBuilder private func sponsors(_ g: Gym) -> some View { let l = g.life
        Text("A sponsor pays you every day to have its name along the top of a wall. \(l.deals.count) of \(g.sponsorSlots) taken; you can have more as your gym moves up a grade.").small()
        if !l.offers.isEmpty { Heading("Would like to work with you"); ForEach(l.offers) { o in let b = Brand.of(o.brand)
            sponsor(b) { Text(b.quirk).small(); Line(label: "Signing fee", value: pounds(b.signing), tint: Ink.good); Line(label: "Every day", value: pounds(g.dailyPay(b)), tint: Ink.good); Line(label: "For", value: "\(b.days) days"); Line(label: "In return", value: b.wants); Text(b.perk).font(.uiFootnote.bold()).foregroundStyle(Ink.sky); Text("Offer ends in \(max(1, o.until - g.day)) day\(o.until - g.day > 1 ? "s" : "")").font(.uiCaption).foregroundStyle(Ink.text3)
                HStack { Button("Sign") { done(game.sim.sign(b.id), "till") }.buttonStyle(.go).disabled(l.deals.count >= g.sponsorSlots).accessibilityIdentifier("sign-\(b.id)"); Button("No, thank you") { game.sim.turnDown(b.id); done(nil) }.buttonStyle(.push) } } } }
        if !l.deals.isEmpty { Heading("On your walls"); ForEach(l.deals) { d in let b = Brand.of(d.brand), k = g.keeping(b, since: d.since), back = g.payBack(d)
            sponsor(b) { Line(label: "Every day", value: pounds(d.pay), tint: Ink.good); Label("\(b.wants)\(k.now.isEmpty ? "" : ". \(k.now)")", systemImage: k.ok ? "checkmark.circle.fill" : "exclamationmark.triangle.fill").font(.uiFootnote.bold()).foregroundStyle(k.ok ? Ink.good : Ink.warn); Text(b.perk).small(); Text("\(max(0, d.until - g.day)) days to go").font(.uiCaption).foregroundStyle(Ink.text3)
                Button(back > 0 ? "End it early and give back \(pounds(back))" : "End it early") { game.sim.drop(b.id); done(nil) }.buttonStyle(.risky) } } }
        if l.offers.isEmpty && l.deals.isEmpty { Text("Nobody has been in touch yet. Sponsors notice a gym as its reputation grows.").font(.uiSubheadline).padding(12).frame(maxWidth: .infinity, alignment: .leading).card(Ink.panel2) }
    }
    private func sponsor<C: View>(_ b: Brand, @ViewBuilder _ more: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 7) { Photo(name: "brand_" + b.id).aspectRatio(1056.0 / 240, contentMode: .fit).clipShape(.rect(cornerRadius: 8)); Text("\(b.name): \(b.makes)").font(.uiFootnote).foregroundStyle(Ink.text2); more() }.padding(12).frame(maxWidth: .infinity, alignment: .leading).card(Ink.panel2)
    }

    // ---------------------------------------------------------------- rules
    @ViewBuilder private func rules(_ g: Gym) -> some View { let used = g.life.rules.count, most = HouseRule.slots(g.grade)
        Text("Every rule pleases some people and costs you something. \(used) of \(most) in use.").small()
        ForEach(HouseRule.all) { r in let on = g.life.rule(r.id)
            Button { done(game.sim.toggleRule(r.id)) } label: { HStack(alignment: .top, spacing: 12) { Sign(on ? "checkmark.circle.fill" : "circle").font(.uiTitle3).foregroundStyle(on ? Ink.good : Ink.text3); VStack(alignment: .leading, spacing: 3) { Text(r.name).font(.uiSubheadline.bold()); Text(r.good).font(.uiCaption).foregroundStyle(Ink.good); Text(r.bad).font(.uiCaption).foregroundStyle(Ink.text2) }.multilineTextAlignment(.leading); Spacer(minLength: 0) }.padding(12).card(on ? Ink.panel3 : Ink.panel2).contentShape(.rect) }.buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : []).accessibilityIdentifier("rule-\(r.id)") }
        Heading("In the coffee"); larder(Larder.coffee, g.life.coffee) { game.sim.gym.life.coffee = $0 }; Heading("On the pizza"); larder(Larder.pizza, g.life.pizza) { game.sim.gym.life.pizza = $0 }
    }
    private func larder(_ l: [(String, Double, Double)], _ now: Int, _ set: @escaping (Int) -> Void) -> some View {
        VStack(alignment: .leading, spacing: 6) { Wrap { ForEach(Array(l.enumerated()), id: \.offset) { i, q in Button(q.0) { set(i); done(nil) }.buttonStyle(Push(fill: now == i ? Ink.accent : Ink.panel3)).accessibilityAddTraits(now == i ? .isSelected : []) } }
            Text(now == 0 ? "The ordinary kind. Nobody complains, nobody writes home." : "Costs you £\(String(format: "%.2f", l[now].1)) more each time, sells for \(now * 13)% more, and people notice.").small() }.padding(12).frame(maxWidth: .infinity, alignment: .leading).card(Ink.panel2)
    }

    // ---------------------------------------------------------------- the competition
    @ViewBuilder private func rivals(_ g: Gym) -> some View { let l = g.life, next = Papers.every - g.day % Papers.every
        Text("Better gyms nearby take a few of your visitors, unless you’re friends.\(g.threat > 0.005 ? " Right now that’s \(Int((min(0.12, g.threat) * 100).rounded()))%." : "")").small()
        VStack(spacing: 0) { ForEach(table(g), id: \.0) { r in HStack { Text(r.0).font(.uiSubheadline.weight(r.2 ? .bold : .regular)).foregroundStyle(r.2 ? Ink.sky : .white).lineLimit(1); Spacer(); Text("\(r.3) members").font(.uiCaption).foregroundStyle(Ink.text2); Stars(value: r.1) }.frame(minHeight: 32) } }.padding(.horizontal, 12).padding(.vertical, 6).card(Ink.panel2)
        ForEach(l.rivals) { r in let wait = 10 - (g.day - r.met)
            VStack(alignment: .leading, spacing: 6) { HStack { Text(r.name).font(.uiSubheadline.bold()); Spacer(); HStack(spacing: 3) { ForEach(0..<3, id: \.self) { Sign(r.friend > $0 ? "heart.fill" : "heart").foregroundStyle(r.friend > $0 ? Ink.bad : Ink.text3) } }.font(.uiCaption).accessibilityElement().accessibilityLabel("Friendship \(r.friend) of 3") }; Text("Day pass \(pounds(r.price)). “\(r.news)”").small()
                if r.friend < 3 { Button(wait > 0 ? "Again in \(wait) day\(wait == 1 ? "" : "s")" : "Invite them for a friendly evening, £400") { done(game.sim.meet(r.id), "cheer") }.buttonStyle(.push).disabled(wait > 0 || !game.sim.can(400)) } }.padding(12).frame(maxWidth: .infinity, alignment: .leading).card(Ink.panel2) }
        HStack(alignment: .firstTextBaseline) { Heading(Papers.name); Spacer(); Text("In \(next) day\(next == 1 ? "" : "s")").small() }
        if let n = l.awards.last { VStack(alignment: .leading, spacing: 6) { Text(n.season).font(.uiFootnote.bold()).foregroundStyle(Ink.text2); ForEach(n.results) { a in if let w = a.list.first { Line(label: Papers.awards.first { $0.id == a.id }?.name ?? "", value: w.name, tint: w.you ? Ink.warn : .white) } }; Button("Look back at the night") { game.sim.gym.life.show = true; game.shut() }.buttonStyle(.push) }.padding(12).frame(maxWidth: .infinity, alignment: .leading).card(Ink.panel2) } else { Text("Every other week the climbing press hands out five awards. Each one comes with money or a golden carabiner.").small() }
        if !l.reviews.isEmpty { Heading("Reviews"); ForEach(l.reviews.reversed()) { r in
            VStack(alignment: .leading, spacing: 6) { HStack { Text(r.mag).font(.uiSubheadline.bold()); Spacer(); Text("\(String(format: "%g", r.overall)) / 10").font(.uiHeadline).monospacedDigit().foregroundStyle(Ink.mood(r.overall / 10)) }; Text("“\(r.text)”").small(); ForEach(r.scores) { s in HStack(spacing: 10) { Text(s.name).font(.uiCaption).foregroundStyle(Ink.text2).frame(width: 78, alignment: .leading); Meter(value: s.value / 10, tint: Ink.mood(s.value / 10)); Text(String(format: "%g", s.value)).font(.uiCaption.bold()).monospacedDigit().frame(width: 28, alignment: .trailing) }.accessibilityElement(children: .combine) } }.padding(12).card(Ink.panel2) } }
    }
    private func table(_ g: Gym) -> [(String, Double, Bool, Int)] { var l: [(String, Double, Bool, Int)] = g.life.rivals.map { ($0.name, $0.rep, false, $0.members) }; l.append((g.name, g.rep, true, g.members)); return l.sorted { $0.1 > $1.1 } }

    // ---------------------------------------------------------------- regulars
    @ViewBuilder private func regulars(_ g: Gym) -> some View { let all = g.life.regulars, now = all.filter { $0.done == nil }, past = all.filter { $0.done != nil }
        Text("Members with something they’d love to do. Help one get there and you’ll earn a golden carabiner, and a very loyal regular.").small()
        if now.isEmpty { Text("Nobody has told you their goal yet. They will once they’ve been a few times.").font(.uiSubheadline).padding(12).frame(maxWidth: .infinity, alignment: .leading).card(Ink.panel2) }
        ForEach(now) { r in HStack(alignment: .top, spacing: 12) { if let p = g.people.first(where: { $0.id == r.id }) { Face(look: p.look) }; VStack(alignment: .leading, spacing: 5) { HStack { Text(r.name).font(.uiSubheadline.bold()); Spacer(); if let a = game.sim.agents.first(where: { $0.person == r.id && !$0.hidden }) { Button("Here now") { game.panel = nil; game.pick = .person(a.id); game.world.orbit.x = a.x; game.world.orbit.z = a.z; game.world.orbit.radius = min(12, game.world.orbit.radius); game.tap() }.buttonStyle(.push) } }; Text(r.line).small(); RegularMeter(r: r) } }.padding(12).card(Ink.panel2) }
        if !past.isEmpty { Heading("Got there"); ForEach(past.reversed()) { r in Label(r.name, systemImage: "checkmark.seal.fill").font(.uiSubheadline).foregroundStyle(Ink.good) } }
    }
}
struct RegularMeter: View { var r: Regular
    private var words: String { switch r.goal { case "grade": "Finish a \(Grade.label(Double(r.target)))"; case "people": "\(min(r.n, r.target)) of \(r.target) friends made"; case "lead": "\(min(r.n, r.target)) of \(r.target) steps towards leading"; default: "\(min(r.n, r.target)) of \(r.target) good visits" } }
    var body: some View { VStack(alignment: .leading, spacing: 4) { Text(words).font(.uiFootnote.bold()).foregroundStyle(Ink.warn); if r.goal != "grade" { Meter(value: Double(r.n) / Double(max(1, r.target)), tint: Ink.warn) } }.accessibilityElement(children: .combine) } }

/// The sky, and the way into town. The number is how many things there would like an answer.
struct TownChip: View { @Environment(Game.self) private var game
    var body: some View { let g = game.gym, l = g.life, n = l.offers.count + (l.challenge?.state == "offer" ? 1 : 0) + (l.leak != nil ? 1 : 0)
        return Button { game.panel = .town; game.pick = nil; if l.leak == nil && l.challenge?.state != "offer" && !l.offers.isEmpty { game.townTab = .sponsors } else if n > 0 { game.townTab = .today }; game.tap() } label: {
            HStack(spacing: 6) { Sign(l.now.symbol).symbolRenderingMode(.multicolor).font(.uiBody); VStack(alignment: .leading, spacing: 0) { Text("Town").font(.uiSubheadline.bold()); Text("\(Int(g.outside.rounded()))°").font(.uiCaption).monospacedDigit().foregroundStyle(Ink.text2) } }.padding(.horizontal, 12).frame(minHeight: 48).card(Ink.panel.opacity(0.94)).overlay(alignment: .topTrailing) { if n > 0 { Text("\(n)").font(.uiCaption2.bold()).foregroundStyle(Ink.deep).frame(minWidth: 19, minHeight: 19).background(Ink.warn, in: .circle).offset(x: 5, y: -5) } }
        }.buttonStyle(.plain).accessibilityLabel("Town. \(l.now.name), \(Int(g.outside.rounded())) degrees\(n > 0 ? ", \(n) waiting" : "")").accessibilityIdentifier("town") }
}

/// Something has happened. It waits here until you have a moment.
struct Asking: View { @Environment(Game.self) private var game
    var body: some View { if let c = game.gym.life.choice { Button { game.ask() } label: { HStack(spacing: 10) { Sign("hand.raised.fill"); VStack(alignment: .leading, spacing: 0) { Text(c.title).font(.uiSubheadline.bold()).multilineTextAlignment(.leading); Text("What would you like to do?").font(.uiCaption).opacity(0.8) } }.foregroundStyle(Ink.deep).padding(.horizontal, 14).padding(.vertical, 7).frame(minHeight: 48).background(Ink.warn, in: .rect(cornerRadius: 16)).shadow(color: .black.opacity(0.3), radius: 6, y: 2) }.buttonStyle(.plain).accessibilityIdentifier("asking").transition(.scale(scale: 0.8).combined(with: .opacity)) } }
}
/// The question itself. The gym waits while you think, and "Later" is always a fair answer.
struct ChoiceCard: View { @Environment(Game.self) private var game; var choice: Choice
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top) { Text(choice.title).font(.uiTitle2.bold()).fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader); Spacer(minLength: 8); Button { game.asking = false; game.tap() } label: { Label("Later", systemImage: "xmark").font(.uiSubheadline.bold()).foregroundStyle(Ink.deep).padding(.horizontal, 14).frame(minHeight: 44).background(.white, in: .capsule) }.buttonStyle(.plain).accessibilityIdentifier("later") }
            if !choice.brand.isEmpty { Photo(name: "brand_" + choice.brand).aspectRatio(1056.0 / 240, contentMode: .fit).clipShape(.rect(cornerRadius: 8)) }
            Text(choice.body).font(.uiSubheadline).foregroundStyle(Ink.text2).fixedSize(horizontal: false, vertical: true)
            VStack(spacing: 8) { ForEach(choice.options) { o in Button { game.decide(o.key) } label: { VStack(alignment: .leading, spacing: 2) { Text(o.label).font(.uiSubheadline.bold()); if !o.detail.isEmpty { Text(o.detail).font(.uiCaption).foregroundStyle(Ink.text2) } }.multilineTextAlignment(.leading).frame(maxWidth: .infinity, minHeight: 52, alignment: .leading).padding(.horizontal, 14).padding(.vertical, 4).card(Ink.panel3, r: 14).contentShape(.rect) }.buttonStyle(.plain).accessibilityIdentifier("option-\(o.key)") } }
            Text(choice.until - game.gym.day <= 1 ? "This is the last day to decide." : "You have \(choice.until - game.gym.day) days to decide.").font(.uiCaption).foregroundStyle(Ink.text3)
        }.padding(20).frame(maxWidth: 400).card(Ink.panel, r: 24).shadow(radius: 24).padding(14).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.black.opacity(0.35)) }
}
struct AwardsSheet: View { @Environment(Game.self) private var game; var night: AwardNight
    var body: some View {
        VStack(spacing: 14) { Sign("trophy.fill").font(.system(size: 42)).foregroundStyle(Ink.warn); Text(Papers.name).font(.uiTitle2.bold()); Text("\(night.season). \(night.won == 0 ? "A lovely evening, and no speech to give this time." : night.won == 1 ? "One of these is yours." : "\(night.won) of these are yours.")").small().multilineTextAlignment(.center)
            ScrollView { VStack(spacing: 8) { ForEach(night.results) { a in award(a) } } }.scrollBounceBehavior(.basedOnSize)
            if night.biners > 0 || night.money > 0 { HStack(spacing: 16) { if night.money > 0 { Text("+" + pounds(night.money)).foregroundStyle(Ink.good) }; if night.biners > 0 { Label("+\(night.biners)", systemImage: "link").foregroundStyle(Ink.warn).accessibilityLabel("\(night.biners) golden carabiners") } }.font(.uiHeadline) }
            Button(night.won > 0 ? "Thank you, everybody" : "There’s always next time") { game.sim.gym.life.show = false; game.beat += 1; game.tap() }.buttonStyle(Push(fill: Ink.accent, wide: true)).accessibilityIdentifier("awards-done")
        }.padding(20).frame(maxWidth: 380, maxHeight: 620).card(Ink.panel, r: 24).padding(14).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.black.opacity(0.35)) }
    private func award(_ a: Award) -> some View { let what = Papers.awards.first { $0.id == a.id }, first = a.list.first, mine = a.list.firstIndex { $0.you }
        return HStack(spacing: 10) { Sign(first?.you == true ? "medal.fill" : "medal").foregroundStyle(first?.you == true ? Ink.warn : Ink.text3).font(.uiTitle3); VStack(alignment: .leading, spacing: 1) { Text(what?.name ?? "").font(.uiCaption).foregroundStyle(Ink.text2); Text(first?.name ?? "").font(.uiSubheadline.bold()).foregroundStyle(first?.you == true ? Ink.warn : .white) }; Spacer(); if let m = mine, m > 0 { Text("You came \(["first", "second", "third", "fourth", "fifth"][min(4, m)])").font(.uiCaption).foregroundStyle(Ink.text2) } }.padding(12).card(Ink.panel2, r: 14).accessibilityElement(children: .combine) }
}
/// What the loudspeaker just said.
struct Speaker: View { @Environment(Game.self) private var game
    var body: some View { if let s = game.said { HStack(alignment: .top, spacing: 8) { Sign("speaker.wave.2.fill").foregroundStyle(Ink.sky); Text(s).font(.uiFootnote.weight(.semibold)).fixedSize(horizontal: false, vertical: true) }.padding(.horizontal, 12).padding(.vertical, 9).frame(maxWidth: 340, alignment: .leading).card(Ink.panel.opacity(0.92), r: 14).frame(maxWidth: .infinity, alignment: .leading).allowsHitTesting(false).transition(.move(edge: .leading).combined(with: .opacity)) } }
}
/// Quick treats that cost golden carabiners.
extension GoalsPanel {
    @ViewBuilder func perks(_ g: Gym) -> some View {
        Heading("Treats"); ForEach(Perk.all) { p in let no = game.sim.why(p); HStack(spacing: 12) { VStack(alignment: .leading, spacing: 2) { Text(p.name).font(.uiSubheadline.bold()); Text(p.desc).font(.uiCaption).foregroundStyle(Ink.text2) }; Spacer(minLength: 0); VStack(spacing: 3) { Button("Swap \(p.cost)") { if game.sim.treat(p) { game.buzz(.success); game.sound.play("goal") } else { game.buzz(.error) }; game.beat += 1 }.buttonStyle(.go).disabled(no != nil).accessibilityIdentifier("perk-\(p.id)"); if let no { Text(no).font(.uiCaption2).foregroundStyle(Ink.text3) } } }.padding(12).card(Ink.panel2) }
    }
}
