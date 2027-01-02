import SwiftUI

/// Společný vzhled seznamu: stažením se načte znovu, chyba je nahoře, plus otevře diktování.
private struct Page<Content: View>: View {
    @Environment(Store.self) private var store
    let title: String; let add: () -> Void; @ViewBuilder let content: Content
    var body: some View {
        NavigationStack {
            List { if let e = store.error { Text(e).foregroundStyle(.red) }; content }
                .refreshable { await store.load() }
                .navigationTitle(title)
                .navigationDestination(for: Link.self) { FirmCard(link: $0) }
                .navigationDestination(for: Interaction.self) { InteractionCard(item: $0) }
                .toolbar { ToolbarItem(placement: .primaryAction) { Button(action: add) { Label("Přidat", systemImage: "plus") } } }
        }
    }
}
struct Link: Hashable { let id: String; let name: String }

struct Tasks: View {
    @Environment(Store.self) private var store
    let add: (New) -> Void
    var body: some View {
        Page(title: "Úkoly", add: { add(New(kind: .task)) }) {
            if store.tasks.isEmpty, store.meta != nil { Text("Žádné otevřené úkoly.").foregroundStyle(.secondary) }
            ForEach(store.tasks) { t in NavigationLink(value: Link(id: t.company_id, name: t.company ?? "")) { TaskRow(task: t) }.done(t) }
        }
    }
}
struct TaskRow: View {
    @Environment(Store.self) private var store
    let task: Todo
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(task.title).font(.headline)
            HStack { if let c = task.company { Text(c).lineLimit(1) }; Spacer(); Text(Day.show(task.due_date)).foregroundStyle(task.due_date < (store.meta?.today ?? "") ? .red : .secondary) }.font(.subheadline).foregroundStyle(.secondary)
        }
    }
}
extension View {
    func done(_ t: Todo) -> some View { modifier(Finish(task: t)) }
}
private struct Finish: ViewModifier {
    @Environment(Store.self) private var store
    let task: Todo
    func body(content: Content) -> some View { content.swipeActions(edge: .leading, allowsFullSwipe: true) { Button { Task { await store.finish(task) } } label: { Label("Splněno", systemImage: "checkmark") }.tint(.green) } }
}

struct Interactions: View {
    @Environment(Store.self) private var store
    let add: (New) -> Void
    var body: some View {
        let now = Day.textTime(Date()), ahead = store.interactions.filter { $0.status == "planovano" && $0.starts_at > now }.sorted { $0.starts_at < $1.starts_at }, past = store.interactions.filter { !($0.status == "planovano" && $0.starts_at > now) }.sorted { $0.starts_at > $1.starts_at }
        Page(title: "Interakce", add: { add(New(kind: .interaction)) }) {
            if !ahead.isEmpty { Section("Chystá se") { ForEach(ahead.prefix(30)) { a in NavigationLink(value: a) { InteractionRow(item: a) } } } }
            if !past.isEmpty { Section("Proběhlo") { ForEach(past.prefix(60)) { a in NavigationLink(value: a) { InteractionRow(item: a) } } } }
        }
    }
}
struct InteractionRow: View {
    @Environment(Store.self) private var store
    let item: Interaction
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(item.topic).font(.headline)
            if let c = item.company { Text(c).font(.subheadline).lineLimit(1) }
            Text("\(Day.show(item.starts_at)) · \(store.label("activity_type", item.type))").font(.subheadline).foregroundStyle(.secondary)
        }
    }
}
struct InteractionCard: View {
    @Environment(Store.self) private var store
    let item: Interaction
    var body: some View {
        List {
            Section { InteractionRow(item: item); if let p = item.place, !p.isEmpty { Text(p) }; if let c = item.contact { Call(contact: c) } }
            if let o = item.outcome, !o.isEmpty { Section("Výsledek") { Text(o) } }
            if let c = item.company { NavigationLink("Karta firmy", value: Link(id: item.company_id, name: c)) }
        }.navigationTitle(item.topic)
    }
}

struct Firms: View {
    @Environment(Store.self) private var store
    @State private var query = ""
    let add: (New) -> Void
    var body: some View {
        let q = Listener.fold(query), shown = store.firms.filter { q.isEmpty || Listener.fold($0.name).contains(q) }
        Page(title: "Firmy", add: { add(New(kind: .interaction)) }) {
            ForEach(shown) { f in NavigationLink(value: Link(id: f.id, name: f.name)) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(f.name).font(.headline)
                    HStack { Text(store.label("status", f.status)); Spacer(); if let n = f.ours { Text("\(Int(n).formatted(.number.locale(Locale(identifier: "cs_CZ")))) zásilek/m") } }.font(.subheadline).foregroundStyle(.secondary)
                }
            } }
        }.searchable(text: $query, prompt: "Hledat firmu")
    }
}

/// Jméno, telefon a e-mail. Klepnutím se volá nebo píše.
struct Call: View {
    let contact: Contact
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(contact.name).font(.headline); if let p = contact.position { Text(p).font(.subheadline).foregroundStyle(.secondary) }
            if contact.do_not_contact == 1 { Text("Nepřeje si být kontaktována").font(.subheadline).foregroundStyle(.red) } else {
                ForEach(list(contact.telefon ?? contact.phone), id: \.self) { n in if let u = URL(string: "tel:" + n.filter { "+0123456789".contains($0) }) { SwiftUI.Link(destination: u) { Label(n, systemImage: "phone") } } }
                ForEach(list(contact.email), id: \.self) { m in if let u = URL(string: "mailto:" + m) { SwiftUI.Link(destination: u) { Label(m, systemImage: "envelope") } } }
            }
        }.buttonStyle(.borderless)
    }
    private func list(_ s: String?) -> [String] { (s ?? "").split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty } }
}

struct FirmCard: View {
    @Environment(Store.self) private var store
    let link: Link
    @State private var card: Card?
    @State private var adding: New?
    var body: some View {
        List {
            if let c = card {
                if let i = c.company.important, !i.isEmpty { Section("Důležité vědět") { Text(i) } }
                let people = c.contacts.filter { $0.former != 1 }; if !people.isEmpty { Section("Kontaktní osoby") { ForEach(people, id: \.self) { Call(contact: $0) } } }
                let open = c.tasks.filter { $0.status == "otevreny" }; Section("Otevřené úkoly") { if open.isEmpty { Text("Žádné").foregroundStyle(.secondary) }; ForEach(open) { TaskRow(task: $0).done($0) } }
                Section("Interakce") { ForEach(c.activities.filter { $0.status != "zruseno" }.prefix(25)) { a in NavigationLink(value: a) { InteractionRow(item: a) } } }
            } else { ProgressView() }
        }
        .navigationTitle(link.name)
        .toolbar { ToolbarItem(placement: .primaryAction) { Menu { Button("Nový úkol") { adding = New(kind: .task, firm: link.id) }; Button("Nová interakce") { adding = New(kind: .interaction, firm: link.id) } } label: { Label("Přidat", systemImage: "plus") } } }
        .task(id: store.tasks) { await load() }.refreshable { await load() }
        .sheet(item: $adding, onDismiss: { Task { await load() } }) { Create(new: $0) }
    }
    private func load() async { do { card = try await store.api.send("companies/" + link.id) } catch { store.fail(error) } }
}
