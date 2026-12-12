import BackgroundTasks
import Foundation
import React

@objc(FolderWatcherManager)
final class FolderWatcherManager: NSObject {
  static let taskIdentifier = "com.pdfconverter.folderwatch"
  private static let defaultsKey = "offline_pdf_watched_folder_uri"

  @objc static func requiresMainQueueSetup() -> Bool {
    return false
  }

  /// Registers the iOS BGAppRefreshTask handler during app launch in AppDelegate.
  @objc static func registerBackgroundTask(onRefresh: @escaping (String) -> Bool) {
    BGTaskScheduler.shared.register(forTaskWithIdentifier: taskIdentifier, using: nil) { task in
      guard let refreshTask = task as? BGAppRefreshTask else {
        task.setTaskCompleted(success: false)
        return
      }

      let folderUri = UserDefaults.standard.string(forKey: defaultsKey) ?? ""
      if !folderUri.isEmpty {
        scheduleNextRefresh(intervalMinutes: 15)
      }

      var cancelled = false
      refreshTask.expirationHandler = {
        cancelled = true
      }

      if cancelled || folderUri.isEmpty {
        refreshTask.setTaskCompleted(success: false)
        return
      }

      let succeeded = onRefresh(folderUri)
      refreshTask.setTaskCompleted(success: succeeded)
    }
  }

  private static func scheduleNextRefresh(intervalMinutes: Int) {
    let request = BGAppRefreshTaskRequest(identifier: taskIdentifier)
    request.earliestBeginDate = Date(timeIntervalSinceNow: TimeInterval(max(15, intervalMinutes) * 60))
    try? BGTaskScheduler.shared.submit(request)
  }

  @objc(scheduleBackgroundWatch:intervalMinutes:resolver:rejecter:)
  func scheduleBackgroundWatch(
    _ folderUri: String,
    intervalMinutes: NSNumber,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    UserDefaults.standard.set(folderUri, forKey: Self.defaultsKey)

    let request = BGAppRefreshTaskRequest(identifier: Self.taskIdentifier)
    request.earliestBeginDate = Date(timeIntervalSinceNow: TimeInterval(max(15, intervalMinutes.intValue) * 60))

    do {
      try BGTaskScheduler.shared.submit(request)
      resolve(true)
    } catch {
      reject("BG_TASK_ERROR", "Unable to schedule offline background watch.", error)
    }
  }

  @objc(cancelBackgroundWatch:rejecter:)
  func cancelBackgroundWatch(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    UserDefaults.standard.removeObject(forKey: Self.defaultsKey)
    BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: Self.taskIdentifier)
    resolve(true)
  }
}
