// Data a spojení se serverem. Aplikace používá stejné rozhraní a stejná pravidla jako web.
import Foundation
import Security

struct Contact: Codable, Hashable { var name: String; var position: String?; var phone: String?; var telefon: String?; var email: String?; var do_not_contact: Int?; var is_main: Int?; var former: Int? }
struct Perf: Codable, Hashable { var target: Double?; var actual: Double?; var value: Double? }
struct Firm: Codable, Identifiable, Hashable { let id: String; let name: String; let status: String; var owner_id: String?; var ours: Double?; var last_contact: String?; var next_meeting: String?; var open_tasks: Int?; var overdue_tasks: Int?; var contact: Contact?; var last: Perf? }
struct Todo: Codable, Identifiable, Hashable { let id: String; let company_id: String; var title: String; var description: String?; var due_date: String; var status: String; var version: Int; var company: String?; var contact: Contact? }
struct Interaction: Codable, Identifiable, Hashable { let id: String; let company_id: String; var type: String; var status: String; var starts_at: String; var place: String?; var topic: String; var outcome: String?; var company: String?; var contact: Contact? }
struct Person: Codable, Identifiable, Hashable { let id: String; let name: String; let role: String; let active: Int }
struct Meta: Codable { let me: String; let users: [Person]; let today: String; let enums: [String: [String: String]] }
struct Card: Codable { let company: Info; let contacts: [Contact]; let tasks: [Todo]; let activities: [Interaction]; struct Info: Codable { let name: String; var address: String?; var important: String? } }

struct Failure: LocalizedError { let status: Int; let text: String; var errorDescription: String? { text } }

struct API {
    static let base = URL(string: ProcessInfo.processInfo.environment["CRM_API"] ?? "https://nice2meet-crm.antidote2.workers.dev/api/")!
    var key: String?
    var user: String?

    func send<T: Decodable>(_ path: String, method: String? = nil, body: [String: Any]? = nil) async throws -> T {
        var r = URLRequest(url: URL(string: path, relativeTo: Self.base)!, timeoutInterval: 20)
        r.httpMethod = method ?? (body == nil ? "GET" : "POST")
        if let key { r.setValue(key, forHTTPHeaderField: "x-vstup") }
        if let user { r.setValue(user, forHTTPHeaderField: "x-user-id") }
        if let body { r.httpBody = try JSONSerialization.data(withJSONObject: body); r.setValue("application/json", forHTTPHeaderField: "content-type") }
        let (data, response) = try await URLSession.shared.data(for: r)
        let code = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(code) else {
            throw Failure(status: code, text: (try? JSONDecoder().decode(Message.self, from: data))?.error ?? "Server odpověděl chybou \(code).")
        }
        return try JSONDecoder().decode(T.self, from: data)
    }
}
struct Done: Decodable {}
private struct Message: Decodable { let error: String? }

/// Klíč od serveru je jen v klíčence telefonu. Heslo se nikam neukládá.
enum Keychain {
    private static let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "nice2meet-crm", kSecAttrAccount as String: "vstup"]
    static func read() -> String? {
        var q = query, out: AnyObject?; q[kSecReturnData as String] = true
        return SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess ? (out as? Data).flatMap { String(data: $0, encoding: .utf8) } : nil
    }
    static func write(_ text: String?) {
        SecItemDelete(query as CFDictionary); guard let text else { return }
        var q = query; q[kSecValueData as String] = Data(text.utf8); q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(q as CFDictionary, nil)
    }
}

// MARK: - Datum a čas: server ukládá pražský čas jako text
enum Day {
    static let calendar: Calendar = { var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "Europe/Prague")!; c.locale = Locale(identifier: "cs_CZ"); return c }()
    private static func format(_ f: String) -> DateFormatter { let d = DateFormatter(); d.calendar = calendar; d.timeZone = calendar.timeZone; d.locale = Locale(identifier: f.contains("'T'") || f == "yyyy-MM-dd" ? "en_US_POSIX" : "cs_CZ"); d.dateFormat = f; return d }
    private static let day = format("yyyy-MM-dd"), minute = format("yyyy-MM-dd'T'HH:mm"), nice = format("EEEEEE d. M."), niceTime = format("EEEEEE d. M. H:mm")
    static func text(_ d: Date) -> String { day.string(from: d) }
    static func textTime(_ d: Date) -> String { minute.string(from: d) }
    /// „po 4. 1.“ nebo „po 4. 1. 9:00“
    static func show(_ s: String?) -> String {
        guard let s else { return "–" }
        if s.count >= 16, let d = minute.date(from: String(s.prefix(16))) { return niceTime.string(from: d) }
        return day.date(from: String(s.prefix(10))).map(nice.string) ?? s
    }
}

// MARK: - Co z nadiktované věty poznáme samo
struct Spoken: Equatable { var title = ""; var rest = ""; var firm: String?; var day: Date? }
enum Listener {
    static func fold(_ s: String) -> String { s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "cs_CZ")) }
    private static func words(_ s: String) -> [String] { fold(s).split { !$0.isLetter && !$0.isNumber }.map(String.init) }
    /// Kmen slova, aby „s Albatrosem“ našlo „Albatros“.
    private static func stem(_ w: String) -> String { w.count > 4 ? String(w.dropLast(w.last.map { "aeiouy".contains($0) } == true ? 1 : 0)) : w }

    static func read(_ text: String, firms: [(id: String, name: String)], now: Date = Date()) -> Spoken {
        let clean = text.trimmingCharacters(in: .whitespacesAndNewlines), said = words(clean); var out = Spoken()
        // První věta je nadpis, zbytek podrobnosti. Tečka po číslovce (15. ledna) větu nekončí.
        var cut: String.Index?
        for i in clean.indices where ".!?\n".contains(clean[i]) {
            let next = clean.index(after: i); if next == clean.endIndex { break }
            if clean[i] == "\n" || (clean[next].isWhitespace && !(i > clean.startIndex && clean[clean.index(before: i)].isNumber)) { cut = i; break }
        }
        let first = cut.map { String(clean[..<$0]) } ?? clean
        out.title = String(first.trimmingCharacters(in: CharacterSet(charactersIn: " .")).prefix(200)); out.rest = cut.map { String(clean[clean.index(after: $0)...]).trimmingCharacters(in: .whitespacesAndNewlines) } ?? ""
        if let c = out.title.first { out.title = c.uppercased() + out.title.dropFirst() }
        // Firma: první slovo názvu. Když sedí na víc firem, raději žádnou.
        let hits = firms.filter { f in guard let w = words(f.name).first, w.count >= 3 else { return false }; let s = stem(w); return said.contains { $0 == w || (s.count >= 4 && $0.hasPrefix(s) && $0.count <= w.count + 3) } }
        if hits.count == 1 { out.firm = hits[0].id }
        let c = Day.calendar, today = c.startOfDay(for: now), plus = { (n: Int) in c.date(byAdding: .day, value: n, to: today) }
        if said.contains("pozitri") { out.day = plus(2) } else if said.contains("zitra") { out.day = plus(1) } else if said.contains("dnes") { out.day = today } else if said.contains("vcera") { out.day = plus(-1) } else {
            let names: [(String, Int)] = [("nedel", 1), ("pondel", 2), ("uter", 3), ("stred", 4), ("ctvrt", 5), ("patek", 6), ("patku", 6), ("sobot", 7)]
            let days = ["nedele", "nedeli", "pondeli", "pondelka", "utery", "uterka", "streda", "stredu", "stredy", "ctvrtek", "ctvrtka", "patek", "patku", "sobota", "sobotu", "soboty"]
            if let w = said.first(where: days.contains), let n = names.first(where: { w.hasPrefix($0.0) })?.1 { let ahead = (n - c.component(.weekday, from: today) + 7) % 7; out.day = plus(ahead == 0 ? 7 : ahead) }
        }
        return out
    }
}
