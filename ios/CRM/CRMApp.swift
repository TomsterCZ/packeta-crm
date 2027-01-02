import SwiftUI

@main struct CRMApp: App {
    @State private var store = Store()
    var body: some Scene { WindowGroup { Root().environment(store).environment(\.locale, Locale(identifier: "cs_CZ")).tint(Color(red: 0.725, green: 0.212, blue: 0.082)) } }
}

struct Root: View {
    @Environment(Store.self) private var store
    @Environment(\.scenePhase) private var phase
    @State private var adding: New?
    var body: some View {
        if !store.open { Login() } else {
            TabView {
                Tasks(add: { adding = $0 }).tabItem { Label("Úkoly", systemImage: "checklist") }
                Interactions(add: { adding = $0 }).tabItem { Label("Interakce", systemImage: "bubble.left.and.bubble.right") }
                Firms(add: { adding = $0 }).tabItem { Label("Firmy", systemImage: "building.2") }
                Settings().tabItem { Label("Nastavení", systemImage: "gearshape") }
            }
            .task { await store.load() }
            .onChange(of: phase) { _, now in if now == .active { Task { await store.load() } } }
            .sheet(item: $adding) { Create(new: $0) }
        }
    }
}

struct Login: View {
    @Environment(Store.self) private var store
    @State private var password = ""
    @State private var busy = false
    var body: some View {
        VStack(spacing: 16) {
            Text("nice2meet.you").font(.largeTitle.bold())
            SecureField("Heslo", text: $password).textFieldStyle(.roundedBorder).submitLabel(.go).onSubmit(go)
            Button(action: go) { Text("Vstoupit").frame(maxWidth: .infinity) }.buttonStyle(.borderedProminent).controlSize(.large).disabled(password.isEmpty || busy)
            if let e = store.error { Text(e).foregroundStyle(.red).font(.callout) }
        }.padding(32).frame(maxWidth: 420)
    }
    private func go() { guard !password.isEmpty, !busy else { return }; busy = true; Task { await store.unlock(password); busy = false } }
}

struct Settings: View {
    @Environment(Store.self) private var store
    var body: some View {
        NavigationStack {
            Form {
                Picker("Pracujete jako", selection: Binding(get: { store.meta?.me ?? "" }, set: { id in Task { await store.act(as: id) } })) {
                    ForEach((store.meta?.users ?? []).filter { $0.active == 1 }) { Text("\($0.name) · \(store.label("role", $0.role))").tag($0.id) }
                }
                Button("Odhlásit", role: .destructive) { store.lock() }
            }.navigationTitle("Nastavení")
        }
    }
}
