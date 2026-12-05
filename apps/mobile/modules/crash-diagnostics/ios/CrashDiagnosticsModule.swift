import ExpoModulesCore
import MetricKit

/**
 * Apple's own crash reporting, with no third-party SDK: iOS records each crash
 * and hang and hands the diagnostics to the app through MetricKit, usually on
 * the next launch. They're kept on disk until the app's JavaScript has sent
 * them to the API (see src/lib/crash-reports.ts).
 */
public class CrashDiagnosticsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CrashDiagnostics")

    OnCreate {
      DiagnosticsInbox.shared.start()
    }

    /// Stored payloads, oldest first, as { id, json } (MXDiagnosticPayload's own JSON).
    Function("pending") { () -> [[String: String]] in
      DiagnosticsInbox.shared.pending()
    }

    /// Forgets a payload once it has been sent.
    Function("remove") { (id: String) in
      DiagnosticsInbox.shared.remove(id)
    }
  }
}

final class DiagnosticsInbox: NSObject, MXMetricManagerSubscriber {
  static let shared = DiagnosticsInbox()
  /// More than this and the oldest go: a crash loop shouldn't fill the disk.
  private let limit = 20
  private let queue = DispatchQueue(label: "app.freemathcamp.crash-diagnostics")
  private var started = false

  private lazy var directory: URL = {
    let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    let dir = base.appendingPathComponent("CrashDiagnostics", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }()

  func start() {
    queue.sync {
      guard !started else { return }
      started = true
      MXMetricManager.shared.add(self)
    }
  }

  func didReceive(_ payloads: [MXDiagnosticPayload]) {
    queue.async {
      for payload in payloads {
        let name = "\(Int(Date().timeIntervalSince1970 * 1000))-\(UUID().uuidString).json"
        try? payload.jsonRepresentation().write(to: self.directory.appendingPathComponent(name), options: .atomic)
      }
      let files = self.files()
      for file in files.dropLast(self.limit) { try? FileManager.default.removeItem(at: file) }
    }
  }

  func pending() -> [[String: String]] {
    queue.sync {
      files().compactMap { file in
        guard let data = try? Data(contentsOf: file), let json = String(data: data, encoding: .utf8) else { return nil }
        return ["id": file.lastPathComponent, "json": json]
      }
    }
  }

  func remove(_ id: String) {
    queue.sync {
      // Only a bare file name from pending(), never a path.
      guard !id.contains("/") else { return }
      try? FileManager.default.removeItem(at: directory.appendingPathComponent(id))
    }
  }

  private func files() -> [URL] {
    let urls = (try? FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)) ?? []
    return urls.filter { $0.pathExtension == "json" }.sorted { $0.lastPathComponent < $1.lastPathComponent }
  }
}
