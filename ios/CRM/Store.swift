import SwiftUI

/// Stav aplikace: kdo je přihlášený a naposledy načtené seznamy.
@MainActor @Observable final class Store {
    var api = API(key: Keychain.read(), user: UserDefaults.standard.string(forKey: "kdo"))
    var meta: Meta?
    var firms: [Firm] = []
    var tasks: [Todo] = []
    var interactions: [Interaction] = []
    var error: String?
    var open: Bool { api.key != nil }
    var me: Person? { meta?.users.first { $0.id == meta?.me } }
    func label(_ list: String, _ key: String) -> String { meta?.enums[list]?[key] ?? key }

    func unlock(_ password: String) async {
        struct Key: Decodable { let key: String }
        do { let k: Key = try await API().send("unlock", body: ["password": password]); Keychain.write(k.key); api.key = k.key; error = nil; await load() } catch { self.error = error.localizedDescription }
    }
    func lock() { Keychain.write(nil); api.key = nil; meta = nil; firms = []; tasks = []; interactions = [] }
    func act(as id: String) async { UserDefaults.standard.set(id, forKey: "kdo"); api.user = id; firms = []; tasks = []; interactions = []; await load() }

    func load() async {
        struct F: Decodable { let companies: [Firm] }; struct T: Decodable { let tasks: [Todo] }; struct A: Decodable { let activities: [Interaction] }
        guard open else { return }; let api = api
        do {
            async let m: Meta = api.send("meta"); async let f: F = api.send("companies"); async let t: T = api.send("tasks"); async let a: A = api.send("activities")
            let (meta, firms, tasks, acts) = try await (m, f, t, a)
            guard api.user == self.api.user, self.open else { return } // mezitím se přepnul uživatel
            self.meta = meta; self.firms = firms.companies.sorted { $0.name.localizedCompare($1.name) == .orderedAscending }; self.tasks = tasks.tasks.sorted { $0.due_date < $1.due_date }; interactions = acts.activities.filter { $0.status != "zruseno" }; error = nil
        } catch { fail(error) }
    }
    func fail(_ e: Error) { if e is CancellationError || (e as? URLError)?.code == .cancelled { return }; if (e as? Failure)?.status == 401 { lock() }; error = e.localizedDescription }

    func finish(_ t: Todo) async { do { let _: Done = try await api.send("e/tasks/\(t.id)", method: "PATCH", body: ["status": "splneny", "version": t.version]); await load() } catch { fail(error) } }
    /// Vrací text chyby, nebo nil, když je uloženo.
    func create(_ entity: String, _ body: [String: Any]) async -> String? { do { let _: Done = try await api.send("e/" + entity, body: body); await load(); return nil } catch { return error.localizedDescription } }
}
