import Foundation
import PDFKit
import UIKit
import React

@objc(PdfNativeModule)
final class PdfNativeModule: RCTEventEmitter {
  private let maxPdfPages = 500
  private let maxEdgePx: CGFloat = 1800.0
  private let maxCanvasPixels: CGFloat = 3_240_000.0
  private let operationTimeoutSec: TimeInterval = 180.0

  private let workerQueue = DispatchQueue(label: "com.pdfconverter.ios.worker", qos: .userInitiated)
  private let lock = NSLock()
  private var isCancelledFlag = false
  private var hasListeners = false

  override static func requiresMainQueueSetup() -> Bool {
    return false
  }

  override func supportedEvents() -> [String]! {
    return ["onPdfProgress"]
  }

  override func startObserving() {
    lock.lock()
    hasListeners = true
    lock.unlock()
  }

  override func stopObserving() {
    lock.lock()
    hasListeners = false
    lock.unlock()
  }

  private func resetCancelFlag() {
    lock.lock()
    isCancelledFlag = false
    lock.unlock()
  }

  private func isCancelled() -> Bool {
    lock.lock()
    let cancelled = isCancelledFlag
    lock.unlock()
    return cancelled
  }

  private func emitProgress(
    jobId: String,
    currentPage: Int,
    totalPages: Int,
    progress: Int,
    phase: String
  ) {
    lock.lock()
    let listening = hasListeners
    lock.unlock()
    guard listening else { return }

    sendEvent(withName: "onPdfProgress", body: [
      "jobId": jobId,
      "currentPage": currentPage,
      "totalPages": totalPages,
      "progress": progress,
      "phase": phase
    ])
  }

  private func normalizeFileURL(_ pathOrUri: String) -> URL {
    if pathOrUri.hasPrefix("file://"), let url = URL(string: pathOrUri) {
      return url
    }
    return URL(fileURLWithPath: pathOrUri)
  }

  private func ensureOutputsDirectory() throws -> URL {
    let docsDir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first!
    let outputsDir = docsDir.appendingPathComponent("outputs", isDirectory: true)
    if !FileManager.default.fileExists(atPath: outputsDir.path) {
      try FileManager.default.createDirectory(at: outputsDir, withIntermediateDirectories: true)
    }
    return outputsDir
  }

  @objc(cancelCurrentJob:rejecter:)
  func cancelCurrentJob(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    lock.lock()
    isCancelledFlag = true
    lock.unlock()
    resolve(true)
  }

  /// Renders PDF pages to PNG or JPG files one page at a time inside autoreleasepool
  /// so large 300+ page documents never spike iOS memory.
  @objc(renderPdfToImages:format:quality:resolver:rejecter:)
  func renderPdfToImages(
    _ pdfPath: String,
    format: String,
    quality: NSNumber,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    resetCancelFlag()
    let jobId = UUID().uuidString

    workerQueue.async { [weak self] in
      guard let self = self else { return }

      let sourceURL = self.normalizeFileURL(pdfPath)
      guard let document = PDFDocument(url: sourceURL) else {
        reject("CORRUPTED_PDF", "Corrupted PDF file.", nil)
        return
      }

      if document.isEncrypted || document.isLocked {
        reject("PASSWORD_PROTECTED", "This PDF is password protected.", nil)
        return
      }

      let pageCount = document.pageCount
      guard pageCount > 0 else {
        reject("CORRUPTED_PDF", "Corrupted PDF file.", nil)
        return
      }
      guard pageCount <= self.maxPdfPages else {
        reject("LIMIT_EXCEEDED", "PDF has \(pageCount) pages, exceeding the \(self.maxPdfPages)-page safety limit.", nil)
        return
      }

      do {
        let outputsDir = try self.ensureOutputsDirectory()
        let normalizedFormat = format.lowercased() == "jpg" || format.lowercased() == "jpeg" ? "jpg" : "png"
        let jpegQuality = CGFloat(min(max(quality.doubleValue, 10.0), 100.0) / 100.0)
        var outputPaths: [String] = []
        let timestamp = Int(Date().timeIntervalSince1970 * 1000)
        let deadline = Date().addingTimeInterval(self.operationTimeoutSec)

        for pageIndex in 0..<pageCount {
          if self.isCancelled() {
            for createdPath in outputPaths {
              try? FileManager.default.removeItem(atPath: createdPath)
            }
            reject("CANCELLED", "Operation cancelled.", nil)
            return
          }
          if Date() > deadline {
            for createdPath in outputPaths {
              try? FileManager.default.removeItem(atPath: createdPath)
            }
            reject("TIMEOUT", "Operation timed out while rendering PDF pages.", nil)
            return
          }

          var renderedFilePath: String?
          var renderError: Error?

          autoreleasepool {
            guard let page = document.page(at: pageIndex) else { return }
            let mediaBounds = page.bounds(for: .mediaBox)
            let scale = min(self.maxEdgePx / max(mediaBounds.width, mediaBounds.height, 1.0), 2.0)
            var targetWidth = max(1.0, floor(mediaBounds.width * scale))
            var targetHeight = max(1.0, floor(mediaBounds.height * scale))
            let area = targetWidth * targetHeight
            if area > self.maxCanvasPixels {
              let shrink = sqrt(self.maxCanvasPixels / area)
              targetWidth = max(1.0, floor(targetWidth * shrink))
              targetHeight = max(1.0, floor(targetHeight * shrink))
            }
            let targetSize = CGSize(width: targetWidth, height: targetHeight)

            let image = page.thumbnail(of: targetSize, for: .mediaBox)
            let fileData: Data? = normalizedFormat == "jpg"
              ? image.jpegData(compressionQuality: jpegQuality)
              : image.pngData()

            guard let data = fileData else {
              renderError = NSError(
                domain: "PdfNativeModule",
                code: -1,
                userInfo: [NSLocalizedDescriptionKey: "Failed to encode rendered page image."]
              )
              return
            }

            let filename = "page_\(timestamp)_\(pageIndex + 1).\(normalizedFormat)"
            let outURL = outputsDir.appendingPathComponent(filename)
            do {
              try data.write(to: outURL, options: .atomic)
              renderedFilePath = outURL.path
            } catch {
              renderError = error
            }
          }

          if let err = renderError {
            for createdPath in outputPaths {
              try? FileManager.default.removeItem(atPath: createdPath)
            }
            reject("IO_ERROR", err.localizedDescription, err)
            return
          }

          if let path = renderedFilePath {
            outputPaths.append(path)
          }

          let percent = Int(round((Double(pageIndex + 1) / Double(pageCount)) * 100.0))
          self.emitProgress(
            jobId: jobId,
            currentPage: pageIndex + 1,
            totalPages: pageCount,
            progress: percent,
            phase: "Rendering page \(pageIndex + 1) of \(pageCount)"
          )
        }

        resolve([
          "outputPaths": outputPaths,
          "pageCount": pageCount
        ])
      } catch {
        reject("IO_ERROR", error.localizedDescription, error)
      }
    }
  }

  /// Downsamples and JPEG-recompresses each PDF page into a new UIGraphicsPDFRenderer
  /// document inside an autoreleasepool per page to keep memory bounded on 3 GB RAM devices.
  @objc(compressPdf:qualityLevel:resolver:rejecter:)
  func compressPdf(
    _ pdfPath: String,
    qualityLevel: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    resetCancelFlag()
    let jobId = UUID().uuidString

    workerQueue.async { [weak self] in
      guard let self = self else { return }

      let sourceURL = self.normalizeFileURL(pdfPath)
      guard let document = PDFDocument(url: sourceURL) else {
        reject("CORRUPTED_PDF", "Corrupted PDF file.", nil)
        return
      }

      if document.isEncrypted || document.isLocked {
        reject("PASSWORD_PROTECTED", "This PDF is password protected.", nil)
        return
      }

      let pageCount = document.pageCount
      guard pageCount > 0 else {
        reject("CORRUPTED_PDF", "Corrupted PDF file.", nil)
        return
      }
      guard pageCount <= self.maxPdfPages else {
        reject("LIMIT_EXCEEDED", "PDF has \(pageCount) pages, exceeding the \(self.maxPdfPages)-page safety limit.", nil)
        return
      }

      let originalAttrs = try? FileManager.default.attributesOfItem(atPath: sourceURL.path)
      let originalSizeBytes = (originalAttrs?[.size] as? NSNumber)?.intValue ?? 0

      let (jpegQuality, scaleFactor): (CGFloat, CGFloat)
      switch qualityLevel.lowercased() {
      case "high":
        jpegQuality = 0.35
        scaleFactor = 0.60
      case "low":
        jpegQuality = 0.80
        scaleFactor = 0.92
      default:
        jpegQuality = 0.60
        scaleFactor = 0.78
      }

      do {
        let outputsDir = try self.ensureOutputsDirectory()
        let outURL = outputsDir.appendingPathComponent("compressed_\(Int(Date().timeIntervalSince1970 * 1000)).pdf")
        let defaultBounds = document.page(at: 0)?.bounds(for: .mediaBox) ?? CGRect(x: 0, y: 0, width: 595.28, height: 841.89)
        let renderer = UIGraphicsPDFRenderer(bounds: defaultBounds)
        let deadline = Date().addingTimeInterval(self.operationTimeoutSec)

        var wasCancelled = false
        var wasTimedOut = false
        try renderer.writePDF(to: outURL) { context in
          for pageIndex in 0..<pageCount {
            if self.isCancelled() {
              wasCancelled = true
              return
            }
            if Date() > deadline {
              wasTimedOut = true
              return
            }

            autoreleasepool {
              guard let page = document.page(at: pageIndex) else { return }
              let pageBounds = page.bounds(for: .mediaBox)
              context.beginPage(withBounds: pageBounds, pageInfo: [:])

              let cappedScale = min(scaleFactor, self.maxEdgePx / max(pageBounds.width, pageBounds.height, 1.0))
              var targetWidth = max(1.0, floor(pageBounds.width * cappedScale))
              var targetHeight = max(1.0, floor(pageBounds.height * cappedScale))
              let area = targetWidth * targetHeight
              if area > self.maxCanvasPixels {
                let shrink = sqrt(self.maxCanvasPixels / area)
                targetWidth = max(1.0, floor(targetWidth * shrink))
                targetHeight = max(1.0, floor(targetHeight * shrink))
              }
              let targetSize = CGSize(width: targetWidth, height: targetHeight)
              let thumbnail = page.thumbnail(of: targetSize, for: .mediaBox)

              if let jpegData = thumbnail.jpegData(compressionQuality: jpegQuality),
                 let compressedImage = UIImage(data: jpegData) {
                compressedImage.draw(in: pageBounds)
              } else {
                thumbnail.draw(in: pageBounds)
              }
            }

            let percent = Int(round((Double(pageIndex + 1) / Double(pageCount)) * 100.0))
            self.emitProgress(
              jobId: jobId,
              currentPage: pageIndex + 1,
              totalPages: pageCount,
              progress: percent,
              phase: "Compressing page \(pageIndex + 1) of \(pageCount)"
            )
          }
        }

        if wasCancelled {
          try? FileManager.default.removeItem(at: outURL)
          reject("CANCELLED", "Operation cancelled.", nil)
          return
        }
        if wasTimedOut {
          try? FileManager.default.removeItem(at: outURL)
          reject("TIMEOUT", "Operation timed out while compressing PDF.", nil)
          return
        }

        let compressedAttrs = try FileManager.default.attributesOfItem(atPath: outURL.path)
        let compressedSizeBytes = (compressedAttrs[.size] as? NSNumber)?.intValue ?? 0

        resolve([
          "outputPath": outURL.path,
          "originalSizeBytes": originalSizeBytes,
          "compressedSizeBytes": compressedSizeBytes,
          "pageCount": pageCount
        ])
      } catch {
        reject("IO_ERROR", error.localizedDescription, error)
      }
    }
  }
}
