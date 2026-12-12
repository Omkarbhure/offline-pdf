import Foundation
import PDFKit
import UIKit
import WebKit
import React

@objc(PdfNativeModule)
final class PdfNativeModule: RCTEventEmitter, WKNavigationDelegate {
  private let workerQueue = DispatchQueue(label: "com.pdfconverter.ios.worker", qos: .userInitiated)
  private let lock = NSLock()
  private var isCancelledFlag = false
  private var hasListeners = false

  // Active headless HTML-to-PDF state (main thread only)
  private var activeWebView: WKWebView?
  private var pendingPrintOutputPath: String?
  private var pendingPrintResolve: RCTPromiseResolveBlock?
  private var pendingPrintReject: RCTPromiseRejectBlock?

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

      do {
        let outputsDir = try self.ensureOutputsDirectory()
        let normalizedFormat = format.lowercased() == "jpg" || format.lowercased() == "jpeg" ? "jpg" : "png"
        let jpegQuality = CGFloat(min(max(quality.doubleValue, 10.0), 100.0) / 100.0)
        var outputPaths: [String] = []
        let timestamp = Int(Date().timeIntervalSince1970 * 1000)

        for pageIndex in 0..<pageCount {
          if self.isCancelled() {
            for createdPath in outputPaths {
              try? FileManager.default.removeItem(atPath: createdPath)
            }
            reject("CANCELLED", "Operation cancelled.", nil)
            return
          }

          var renderedFilePath: String?
          var renderError: Error?

          autoreleasepool {
            guard let page = document.page(at: pageIndex) else { return }
            let mediaBounds = page.bounds(for: .mediaBox)
            let maxDimension: CGFloat = 1800.0
            let scale = min(maxDimension / max(mediaBounds.width, mediaBounds.height, 1.0), 2.0)
            let targetSize = CGSize(
              width: max(1, floor(mediaBounds.width * scale)),
              height: max(1, floor(mediaBounds.height * scale))
            )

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

        var wasCancelled = false
        try renderer.writePDF(to: outURL) { context in
          for pageIndex in 0..<pageCount {
            if self.isCancelled() {
              wasCancelled = true
              return
            }

            autoreleasepool {
              guard let page = document.page(at: pageIndex) else { return }
              let pageBounds = page.bounds(for: .mediaBox)
              context.beginPage(withBounds: pageBounds, pageInfo: [:])

              let targetSize = CGSize(
                width: max(1, floor(pageBounds.width * scaleFactor)),
                height: max(1, floor(pageBounds.height * scaleFactor))
              )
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

  /// Renders local HTML/CSS off-screen via WKWebView + UIPrintPageRenderer into a PDF file.
  @objc(printHtmlToPdf:outputFilename:resolver:rejecter:)
  func printHtmlToPdf(
    _ htmlContent: String,
    outputFilename: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async { [weak self] in
      guard let self = self else { return }

      do {
        let outputsDir = try self.ensureOutputsDirectory()
        let safeFilename = outputFilename.hasSuffix(".pdf") ? outputFilename : "\(outputFilename).pdf"
        let outURL = outputsDir.appendingPathComponent(safeFilename)

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()

        let webView = WKWebView(frame: CGRect(x: 0, y: 0, width: 595.28, height: 841.89), configuration: config)
        webView.navigationDelegate = self
        self.activeWebView = webView
        self.pendingPrintOutputPath = outURL.path
        self.pendingPrintResolve = resolve
        self.pendingPrintReject = reject

        webView.loadHTMLString(htmlContent, baseURL: nil)
      } catch {
        reject("IO_ERROR", error.localizedDescription, error)
      }
    }
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    guard let outPath = pendingPrintOutputPath,
          let resolve = pendingPrintResolve,
          let reject = pendingPrintReject else {
      return
    }

    let renderer = UIPrintPageRenderer()
    renderer.addPrintFormatter(webView.viewPrintFormatter(), startingAtPageAt: 0)

    let pageRect = CGRect(x: 0, y: 0, width: 595.28, height: 841.89)
    let printableRect = pageRect.insetBy(dx: 36, dy: 36)
    renderer.setValue(NSValue(cgRect: pageRect), forKey: "paperRect")
    renderer.setValue(NSValue(cgRect: printableRect), forKey: "printableRect")

    let pdfData = NSMutableData()
    renderer.prepare(forDrawingPages: NSRange(location: 0, length: renderer.numberOfPages))
    UIGraphicsBeginPDFContextToData(pdfData, pageRect, nil)
    for pageIndex in 0..<renderer.numberOfPages {
      UIGraphicsBeginPDFPage()
      renderer.drawPage(at: pageIndex, in: UIGraphicsGetPDFContextBounds())
    }
    UIGraphicsEndPDFContext()

    do {
      let outURL = URL(fileURLWithPath: outPath)
      try pdfData.write(to: outURL, options: .atomic)
      let attrs = try FileManager.default.attributesOfItem(atPath: outPath)
      let sizeBytes = (attrs[.size] as? NSNumber)?.intValue ?? pdfData.length

      cleanupPrintSession()
      resolve([
        "outputPath": outPath,
        "outputSizeBytes": sizeBytes,
        "pageCount": max(1, renderer.numberOfPages)
      ])
    } catch {
      cleanupPrintSession()
      reject("IO_ERROR", error.localizedDescription, error)
    }
  }

  func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
    let reject = pendingPrintReject
    cleanupPrintSession()
    reject?("PRINT_ERROR", error.localizedDescription, error)
  }

  func webView(
    _ webView: WKWebView,
    didFailProvisionalNavigation navigation: WKNavigation!,
    withError error: Error
  ) {
    let reject = pendingPrintReject
    cleanupPrintSession()
    reject?("PRINT_ERROR", error.localizedDescription, error)
  }

  private func cleanupPrintSession() {
    activeWebView?.navigationDelegate = nil
    activeWebView = nil
    pendingPrintOutputPath = nil
    pendingPrintResolve = nil
    pendingPrintReject = nil
  }
}
