import Foundation

@main
struct NativeTrainingTests {
    static func checkWeightWheels() {
        let blank = WeightWheels("", step: 5)
        precondition(blank.kilos == -1 && blank.setting(kilos: 0) == "0")
        let fine = WeightWheels("54,5", step: 5)
        precondition(fine.kilos == 54 && fine.fraction == "50" && fine.fractions.count == 20)
        precondition(fine.setting(fraction: "05") == "54,05")
        let coarse = WeightWheels("54.25", step: 10)
        precondition(coarse.fractions.contains("25") && coarse.setting(kilos: 55) == "55,25")
        precondition(WeightWheels("65.125", step: 5).setting(kilos: 66) == "66,125")
        precondition(WeightWheels("60", step: 10).fractions.count == 10)
        precondition(fine.setting(kilos: 2000) == "2000")
        precondition(blank.wholeRange == 0...200)
        for kg in [100, 199, 200, 250, 499, 999, 1950, 1999, 2000] {
            let range = WeightWheels(String(kg), step: 5).wholeRange
            precondition(range.contains(kg) && range.contains(min(2000, kg + 1)) && range.upperBound <= 2000)
        }
    }

    static func checkStartingWeights(_ initial: PhonePresentation, item: TrainingItem) throws {
        let calendar = initial.calendar
        let today = calendar.startOfDay(for: Date())
        func entry(_ id: String, _ seconds: TimeInterval, _ weight: Double, _ reps: Double, machine: String = "tm") -> WorkoutRecord {
            let stamp = ISO8601DateFormatter().string(from: today.addingTimeInterval(seconds))
            return WorkoutRecord(["id": .string(id), "machineId": .string(machine), "weight": .number(weight),
                                  "reps": .number(reps), "loggedAt": .string(stamp), "createdAt": .string(stamp)])
        }
        func presentation(_ entries: [WorkoutRecord]) throws -> PhonePresentation {
            var snapshot = initial.snapshot
            snapshot.records = snapshot.records.filter { $0.value.kind != "sets" }
            snapshot.chartMode = "volumeMax"
            for entry in entries { try snapshot.put(kind: "sets", record: entry) }
            return PhonePresentation(snapshot: snapshot)
        }
        let otherMachine = entry("other", -30, 200, 8, machine: "lm")
        let fresh = try presentation([otherMachine])
        precondition(fresh.setSuggestion(for: "tm", on: today) == nil)
        precondition(item.newSet(using: fresh).previousWeight == nil)

        // The middle set wins on e1RM, but not on weight, volume, recency or all-time best.
        let last = entry("back-off", -60, 55, 12)
        let best = entry("best", -120, 65.125, 9)
        let history = [otherMachine, last, entry("heavy", -180, 70, 4), best,
                       entry("older", -172800, 95, 10), entry("future", 172800, 130, 5)]
        let nextDay = try presentation(history)
        precondition(nextDay.setSuggestion(for: "tm", on: today.addingTimeInterval(-1))?.weight == 55)
        precondition(nextDay.setSuggestion(for: "tm", on: today)?.weight == 65.125)
        precondition(nextDay.setSuggestion(for: "tm", on: today)?.last.id == last.id)
        let prepared = item.prepared(using: nextDay)
        precondition(prepared.sets?.allSatisfy { $0.weight == 65.125 && $0.previousWeight == 55 && $0.reps == 12 } == true)
        let started = try initial.plans[0].started(using: nextDay)
        precondition(started.items[0].sets?.first?.weight == 65.125)

        let sameDay = try presentation(history + [entry("first", 1, 80, 8), entry("second", 2, 60.25, 6)])
        precondition(sameDay.setSuggestion(for: "tm", on: today)?.weight == 60.25)
        precondition(item.newSet(using: sameDay).weight == 60.25)
        let tied = try presentation([entry("a", -120, 60, 10), entry("b", -60, 75, 2)])
        precondition(tied.setSuggestion(for: "tm", on: today)?.weight == 75)
        let zero = try presentation([entry("zero", -60, 0, 0)])
        precondition(zero.setSuggestion(for: "tm", on: today)?.weight == 0)
        for count in [1001.0, 1e30] {
            let historical = entry("large", -60, 65.125, count)
            try historical.validate(kind: "sets")
            let suggestion = item.newSet(using: try presentation([historical]))
            precondition(suggestion.reps == 5 && suggestion.previousReps == nil && historical.number("reps") == count)
        }
    }

    static func main() async throws {
        checkWeightWheels()
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let url = directory.appendingPathComponent("phone.json")
        let repo = try PhoneRepository(url: url)
        _ = try await repo.migrate(Data("{\"backup\":{\"version\":1},\"journal\":[],\"owner\":\"\",\"chartMode\":\"e1rmMax\"}".utf8))
        let fixture = try Data(contentsOf: URL(fileURLWithPath: "tests/fixtures/training-backup-v2.json"))
        _ = try await repo.importBackup(fixture)
        let initial = await repo.presentation()
        precondition(initial.plans.count == 1 && initial.sessions.count == 1 && initial.sets.count == 2)
        let plan = initial.plans[0]
        let machine = initial.machinesByID["tm"]!
        precondition(TrainingItem(machine: machine, brand: "Technogym").setCount == 2)
        precondition(TrainingItem(machine: machine, brand: "Technogym", setCount: 5).setCount == 5)
        precondition(TrainingItem(machine: machine, brand: "Technogym", setCount: 0).setCount == 2)
        let newItem = TrainingItem(machine: machine, brand: "Technogym")
        precondition(newItem.repMin == 5 && newItem.repMax == 8)
        let customItem = TrainingItem(machine: machine, brand: "Technogym", repMin: 6, repMax: 10)
        precondition(customItem.repMin == 6 && customItem.repMax == 10)
        precondition(TrainingItem(machine: machine, brand: "Technogym", repMin: 10, repMax: 5).target == "5–8")
        precondition(plan.items[0].target == "8–12")
        try checkStartingWeights(initial, item: newItem)
        let session = try plan.started(using: initial)
        precondition(session.items[0].sets?.first?.weight == 60 && plan.items[0].sets == nil)
        _ = try await repo.save(kind: "sessions", record: session.record(), existing: false)
        let item = session.items[0], set = item.sets![0]
        try await repo.trainingSet(sessionID: session.id, itemID: item.id, setID: set.id, weight: 62.5, reps: 8, undo: false, restTimerEnabled: false)
        let noTimer = await repo.presentation()
        precondition(noTimer.sessions.first { $0.id == session.id }?.restUntil == nil)
        precondition(noTimer.setsByID[set.id]?.number("weight") == 62.5)
        let actualItem = noTimer.sessions.first { $0.id == session.id }!.items[0]
        precondition(actualItem.sets?.first?.weight == 62.5 && actualItem.sets?.first?.reps == 8)
        precondition(actualItem.newSet(using: noTimer).weight == 62.5)
        let savedOnDisk = try PhoneRepository(url: url)
        let reloaded = await savedOnDisk.presentation()
        precondition(reloaded.sessions.first { $0.id == session.id }?.items[0].sets?.first?.weight == 62.5)
        try await repo.trainingSet(sessionID: session.id, itemID: item.id, setID: set.id, weight: 62.5, reps: 8, undo: true)
        try await repo.trainingSet(sessionID: session.id, itemID: item.id, setID: set.id, weight: 62.5, reps: 8, undo: false)
        try await repo.trainingSet(sessionID: session.id, itemID: item.id, setID: set.id, weight: 62.5, reps: 8, undo: false)
        let saved = await repo.presentation()
        precondition(saved.sessions.first { $0.id == session.id }?.restUntil != nil)
        precondition(saved.setsBySession[session.id]?.count == 1 && saved.sets.count == 3)
        precondition(saved.plans[0] == plan)
        var swapped = saved.sessions.first { $0.id == session.id }!
        try swapped.replace(itemID: item.id, with: saved.machinesByID["lm"]!, brand: "Life Fitness", data: saved)
        precondition(swapped.items.count == 2 && swapped.items[0].sets?.count == 1)
        precondition(swapped.items[1].sets?.first?.weight == 45 && swapped.items[1].machineId == "lm")
        _ = try await repo.save(kind: "sessions", record: swapped.record(), existing: true)
        let reopened = try PhoneRepository(url: url)
        let resumed = await reopened.presentation()
        precondition(resumed.sessions.first { $0.id == session.id } == swapped)
        precondition(resumed.setsBySession[session.id]?.count == 1)
        let output = try await repo.exportBackup()
        let backup = try JSONDecoder().decode(PhoneBackup.self, from: output)
        precondition(backup.version == 2 && backup.plans.count == 1 && backup.sessions.count == 2)
        try output.write(to: URL(fileURLWithPath: "build/native-training-backup.json"))
        var invalid = backup
        invalid.sessions[0].fields["items"] = .array([])
        let before = await repo.read()
        do { _ = try await repo.importBackup(PhoneSnapshot.encoder().encode(invalid)); fatalError("Invalid training accepted") } catch {}
        let after = await repo.read(); precondition(before == after)
        var finished = swapped; finished.status = "completed"; finished.finishedAt = WatchSet.timestamp()
        _ = try await repo.save(kind: "sessions", record: finished.record(), existing: true)
        do { try await repo.trainingSet(sessionID: session.id, itemID: item.id, setID: set.id, weight: 20, reps: 8, undo: true); fatalError("Finished workout edited") } catch {}
        do { _ = try await repo.save(kind: "sessions", record: swapped.record(), existing: true); fatalError("Stale session reopened") } catch {}
        _ = try await repo.remove(kind: "plans", id: plan.id)
        let deleted = await repo.presentation(); precondition(deleted.sets.count == 3 && deleted.sessions.count == 2)
        var a = plan; a.id = "ordered-a"; a.name = "A schema"
        var z = plan; z.id = "ordered-z"; z.name = "Z schema"
        _ = try await repo.save(kind: "plans", record: a.record(), existing: false)
        _ = try await repo.save(kind: "plans", record: z.record(), existing: false)
        _ = try await repo.reorder(kind: "plans", ids: [z.id, a.id])
        let ordered = await repo.presentation(); precondition(ordered.plans.map(\.id) == [z.id, a.id])
        a.name = "Renamed"
        _ = try await repo.save(kind: "plans", record: a.record(preserving: ordered.planRecords[a.id]), existing: true)
        let afterEdit = await repo.presentation(); precondition(afterEdit.plans.map(\.id) == [z.id, a.id])
        print("Native training: branded history, immutable plans, idempotent sets, swap, restart, v2 backup and completed-session protection passed.")
    }
}
