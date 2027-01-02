import AVFoundation
import Speech

/// Diktování česky přes rozpoznávání řeči od Applu.
@MainActor @Observable final class Dictation {
    var text = ""
    var running = false
    var problem: String?
    @ObservationIgnored private let engine = AVAudioEngine()
    @ObservationIgnored private var request: SFSpeechAudioBufferRecognitionRequest?
    @ObservationIgnored private var task: SFSpeechRecognitionTask?
    @ObservationIgnored private var before = ""

    func toggle() async { running ? stop() : await start() }

    func start() async {
        problem = nil
        let speech = await withCheckedContinuation { c in SFSpeechRecognizer.requestAuthorization { c.resume(returning: $0) } }
        guard speech == .authorized, await AVCaptureDevice.requestAccess(for: .audio) else { problem = "Povolte mikrofon a rozpoznávání řeči v Nastavení."; return }
        guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "cs-CZ")), recognizer.isAvailable else { problem = "Rozpoznávání češtiny teď není dostupné."; return }
        do {
            #if os(iOS)
            try AVAudioSession.sharedInstance().setCategory(.record, mode: .measurement, options: .duckOthers)
            try AVAudioSession.sharedInstance().setActive(true, options: .notifyOthersOnDeactivation)
            #endif
            let r = SFSpeechAudioBufferRecognitionRequest(); r.shouldReportPartialResults = true; r.addsPunctuation = true; request = r
            before = text.isEmpty ? "" : text + " "
            Self.tap(engine.inputNode, into: r); engine.prepare(); try engine.start(); running = true
            task = recognizer.recognitionTask(with: r) { [weak self] result, error in
                let said = result?.bestTranscription.formattedString, last = result?.isFinal == true || error != nil
                Task { @MainActor in guard let self, self.request === r else { return }; if let said, !said.isEmpty { self.text = self.before + said }; if last { self.close() } }
            }
        } catch { problem = "Mikrofon se nepodařilo spustit."; close() }
    }
    /// Konec mluvení. Poslední slova ještě dorazí, proto se úloha neruší.
    func stop() { guard running else { return }; engine.stop(); engine.inputNode.removeTap(onBus: 0); request?.endAudio(); running = false }
    func cancel() { task?.cancel(); close() }
    private func close() {
        if running { engine.stop(); engine.inputNode.removeTap(onBus: 0); running = false }
        request = nil; task = nil
        #if os(iOS)
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        #endif
    }
    /// Zvuk chodí mimo hlavní vlákno.
    nonisolated private static func tap(_ node: AVAudioInputNode, into r: SFSpeechAudioBufferRecognitionRequest) {
        node.installTap(onBus: 0, bufferSize: 1024, format: node.outputFormat(forBus: 0)) { buffer, _ in r.append(buffer) }
    }
}
