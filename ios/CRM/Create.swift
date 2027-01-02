import SwiftUI

struct New: Identifiable { enum Kind { case task, interaction }; let id = UUID(); let kind: Kind; var firm: String? = nil }

/// Nový úkol nebo interakce. Mikrofon se zapne hned; z věty se doplní název, firma a den, všechno jde opravit.
struct Create: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let new: New
    @State private var ear = Dictation()
    @State private var firm = ""
    @State private var title = ""
    @State private var rest = ""
    @State private var type = "telefon"
    @State private var day = Date()
    @State private var planned = false
    @State private var busy = false
    @State private var problem: String?
    private var task: Bool { new.kind == .task }
    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Button { Task { await ear.toggle() } } label: {
                        Label(ear.running ? "Poslouchám, klepnutím skončíte" : "Diktovat", systemImage: ear.running ? "waveform" : "mic.fill").font(.title3.bold()).frame(maxWidth: .infinity).padding(.vertical, 8)
                    }.buttonStyle(.borderedProminent).tint(ear.running ? .red : nil)
                    if !ear.text.isEmpty { Text(ear.text).foregroundStyle(.secondary) }
                    if let p = ear.problem { Text(p).foregroundStyle(.red) }
                }
                Section {
                    Picker("Firma", selection: $firm) { Text("Vyberte").tag(""); ForEach(store.firms) { Text($0.name).tag($0.id) } }
                    TextField(task ? "Co je potřeba udělat" : "Téma", text: $title, axis: .vertical)
                    if !task { Picker("Forma", selection: $type) { ForEach(["telefon", "osobni", "video", "email", "sms", "whatsapp"], id: \.self) { Text(store.label("activity_type", $0)).tag($0) } } }
                    DatePicker(task ? "Termín" : "Kdy", selection: $day, displayedComponents: task ? [.date] : [.date, .hourAndMinute]).environment(\.timeZone, Day.calendar.timeZone)
                    if !task { Toggle("Teprve se chystá", isOn: $planned) }
                    TextField(task ? "Podrobnosti" : "Výsledek", text: $rest, axis: .vertical).lineLimit(3...10)
                }
                if let problem { Text(problem).foregroundStyle(.red) }
            }
            .navigationTitle(task ? "Nový úkol" : "Nová interakce")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Zrušit") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Uložit", action: save).disabled(firm.isEmpty || title.trimmingCharacters(in: .whitespaces).isEmpty || busy) }
            }
        }
        .task { firm = new.firm ?? ""; await ear.start() }
        .onChange(of: ear.text) { _, text in fill(text) }
        .onDisappear { ear.cancel() }
    }
    private func fill(_ text: String) {
        let s = Listener.read(text, firms: store.firms.map { ($0.id, $0.name) }); title = s.title; rest = s.rest
        if new.firm == nil, let f = s.firm { firm = f }
        if let d = s.day { let c = Day.calendar, t = c.dateComponents([.hour, .minute], from: day); day = c.date(bySettingHour: t.hour!, minute: t.minute!, second: 0, of: d) ?? d; planned = day > Date() }
    }
    private func save() {
        ear.cancel(); busy = true; let me = store.meta?.me ?? ""
        var body: [String: Any] = ["company_id": firm]
        if task { body.merge(["title": title, "description": rest, "kind": "aktivita", "assignee_id": me, "due_date": Day.text(day)]) { $1 } }
        else { body.merge(["topic": title, "outcome": rest, "type": type, "status": planned ? "planovano" : "probehlo", "starts_at": Day.textTime(day), "lead_id": me, "department": "obchod"]) { $1 } }
        Task { problem = await store.create(task ? "tasks" : "activities", body); busy = false; if problem == nil { dismiss() } }
    }
}
