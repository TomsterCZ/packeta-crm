// Zkouška bez iPhonu: čtení nadiktované věty a spojení s místním serverem (CRM_API, HESLO).
import Foundation
func check(_ ok: Bool, _ what: String) { print(ok ? "ok  " : "CHYBA", what); if !ok { exit(1) } }
let firms = [("a", "Albatros Media a.s."), ("m", "Megaknihy (Internet-Handel s.r.o.)"), ("g", "Grada Publishing")], sat = Day.calendar.date(from: DateComponents(year: 2027, month: 1, day: 2, hour: 9))!
func hear(_ t: String) -> Spoken { Listener.read(t, firms: firms, now: sat) }
let one = hear("zavolat Albatrosu zítra. Chtějí nový ceník do 15. ledna. A slevu.")
check(one.title == "Zavolat Albatrosu zítra" && one.rest == "Chtějí nový ceník do 15. ledna. A slevu." && one.firm == "a" && Day.text(one.day!) == "2027-01-03", "věta, firma a zítra")
check(Day.text(hear("poslat smlouvu Gradě v pondělí").day!) == "2027-01-04" && hear("poslat smlouvu Gradě v pondělí").firm == "g", "skloňování a den v týdnu")
check(Day.text(hear("v sobotu svoz").day!) == "2027-01-09", "stejný den znamená příští týden")
check(hear("Grada a Megaknihy").firm == nil && hear("nic").day == nil && hear("").title == "", "nejasnou firmu nevybere")
if let password = ProcessInfo.processInfo.environment["HESLO"] {
    struct Key: Decodable { let key: String }; struct F: Decodable { let companies: [Firm] }; struct T: Decodable { let tasks: [Todo] }; struct A: Decodable { let activities: [Interaction] }; struct Made: Decodable { let id: String }
    do { let _: Meta = try await API().send("meta"); check(false, "bez hesla") } catch { check((error as? Failure)?.status == 401, "bez hesla server nepustí") }
    let k: Key = try await API().send("unlock", body: ["password": password]), api = API(key: k.key, user: nil), meta: Meta = try await api.send("meta"), f: F = try await api.send("companies"), id = f.companies[0].id
    let _: Made = try await api.send("e/tasks", body: ["company_id": id, "title": "Zkouška z telefonu", "description": "", "kind": "aktivita", "assignee_id": meta.me, "due_date": meta.today])
    let t: T = try await api.send("tasks"); let mine = t.tasks.first { $0.title == "Zkouška z telefonu" }; check(mine != nil, "úkol se uložil")
    let _: Done = try await api.send("e/tasks/\(mine!.id)", method: "PATCH", body: ["status": "splneny", "version": mine!.version]); let after: T = try await api.send("tasks"); check(!after.tasks.contains { $0.id == mine!.id }, "úkol je splněný")
    let _: Made = try await api.send("e/activities", body: ["company_id": id, "topic": "Hovor z telefonu", "outcome": "Domluveno", "type": "telefon", "status": "probehlo", "starts_at": Day.textTime(Date()), "lead_id": meta.me, "department": "obchod"])
    let a: A = try await api.send("activities"), card: Card = try await api.send("companies/" + id); check(a.activities.contains { $0.topic == "Hovor z telefonu" } && card.activities.contains { $0.topic == "Hovor z telefonu" } && !card.contacts.isEmpty, "interakce se uložila a karta se načetla")
}
