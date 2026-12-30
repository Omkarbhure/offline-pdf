package com.pdfconverter.native

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Rect
import android.graphics.pdf.PdfDocument
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.Executors
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

class PdfCompressorModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    companion object {
        private const val MAX_PDF_PAGES = 500
        private const val MAX_COMPRESS_EDGE_PX = 1800f
        private const val MAX_CANVAS_PIXELS = 3_240_000L
        private const val OPERATION_TIMEOUT_MS = 180_000L
    }

    private val executor = Executors.newSingleThreadExecutor()

    @Volatile
    private var isCancelled = false

    override fun getName(): String = "PdfCompressorModule"

    @ReactMethod
    fun addListener(eventName: String) {
        // Required by React Native NativeEventEmitter
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        // Required by React Native NativeEventEmitter
    }

    @ReactMethod
    fun cancelCurrentJob(promise: Promise) {
        isCancelled = true
        promise.resolve(true)
    }

    /**
     * Downsamples and re-encodes each PDF page bitmap as compressed JPEG
     * (High compression = 35, Medium = 60, Low = 80), drawing page-by-page into
     * a streaming PdfDocument and recycling every bitmap immediately.
     */
    @ReactMethod
    fun compressPdf(
        pdfPath: String,
        qualityLevel: String,
        promise: Promise
    ) {
        isCancelled = false
        val jobId = UUID.randomUUID().toString()

        executor.execute {
            var fileDescriptor: ParcelFileDescriptor? = null
            var pdfRenderer: PdfRenderer? = null
            var outputPdf: PdfDocument? = null
            var outFile: File? = null

            try {
                val (cleanPath, fd) = openPdfDescriptor(pdfPath)
                fileDescriptor = fd
                val originalSizeBytes = if (cleanPath != null) File(cleanPath).length() else fd.statSize

                val renderer = try {
                    PdfRenderer(fd)
                } catch (sec: SecurityException) {
                    promise.reject("PASSWORD_PROTECTED", "This PDF is password protected.", sec)
                    return@execute
                } catch (err: Exception) {
                    promise.reject("CORRUPTED_PDF", "Corrupted PDF file.", err)
                    return@execute
                }
                pdfRenderer = renderer

                val pageCount = renderer.pageCount
                if (pageCount <= 0) {
                    promise.reject("CORRUPTED_PDF", "Corrupted PDF file.")
                    return@execute
                }
                if (pageCount > MAX_PDF_PAGES) {
                    promise.reject(
                        "LIMIT_EXCEEDED",
                        "PDF has $pageCount pages, exceeding the $MAX_PDF_PAGES-page safety limit."
                    )
                    return@execute
                }

                val (jpegQuality, scaleFactor) = when (qualityLevel.lowercase()) {
                    "high" -> 35 to 0.60f
                    "low" -> 80 to 0.92f
                    else -> 60 to 0.78f
                }

                val outputsDir = File(reactContext.filesDir, "outputs").apply {
                    if (!exists()) mkdirs()
                }
                val destFile = File(outputsDir, "compressed_${System.currentTimeMillis()}.pdf")
                outFile = destFile
                val destPdf = PdfDocument()
                outputPdf = destPdf
                val deadlineMs = System.currentTimeMillis() + OPERATION_TIMEOUT_MS

                for (pageIndex in 0 until pageCount) {
                    if (isCancelled) {
                        destFile.delete()
                        promise.reject("CANCELLED", "Operation cancelled.")
                        return@execute
                    }
                    if (System.currentTimeMillis() > deadlineMs) {
                        destFile.delete()
                        promise.reject("TIMEOUT", "Operation timed out while compressing PDF.")
                        return@execute
                    }

                    var srcPage: PdfRenderer.Page? = null
                    var renderedBitmap: Bitmap? = null
                    var jpegBitmap: Bitmap? = null

                    try {
                        srcPage = renderer.openPage(pageIndex)
                        if (srcPage.width <= 0 || srcPage.height <= 0) {
                            throw IllegalArgumentException("Invalid PDF page dimensions.")
                        }
                        val pageWidth = max(1, srcPage.width)
                        val pageHeight = max(1, srcPage.height)

                        val cappedScale = min(scaleFactor, MAX_COMPRESS_EDGE_PX / max(pageWidth, pageHeight).toFloat())
                        var scaledW = max(1, floor(pageWidth * cappedScale).toInt())
                        var scaledH = max(1, floor(pageHeight * cappedScale).toInt())
                        val area = scaledW.toLong() * scaledH.toLong()
                        if (area > MAX_CANVAS_PIXELS) {
                            val shrink = sqrt(MAX_CANVAS_PIXELS.toDouble() / area.toDouble())
                            scaledW = max(1, floor(scaledW * shrink).toInt())
                            scaledH = max(1, floor(scaledH * shrink).toInt())
                        }

                        val bmp = Bitmap.createBitmap(scaledW, scaledH, Bitmap.Config.ARGB_8888)
                        renderedBitmap = bmp
                        bmp.eraseColor(Color.WHITE)
                        srcPage.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)

                        val jpegBytes = ByteArrayOutputStream().use { baos ->
                            bmp.compress(Bitmap.CompressFormat.JPEG, jpegQuality, baos)
                            baos.toByteArray()
                        }
                        bmp.recycle()
                        renderedBitmap = null

                        val compressedBmp = BitmapFactory.decodeByteArray(jpegBytes, 0, jpegBytes.size)
                        jpegBitmap = compressedBmp
                        val pageInfo = PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageIndex + 1).create()
                        val destPage = destPdf.startPage(pageInfo)

                        destPage.canvas.drawBitmap(
                            compressedBmp,
                            null,
                            Rect(0, 0, pageWidth, pageHeight),
                            null
                        )
                        destPdf.finishPage(destPage)
                    } finally {
                        jpegBitmap?.recycle()
                        renderedBitmap?.recycle()
                        srcPage?.close()
                    }

                    val percent = ((pageIndex + 1) * 100) / pageCount
                    emitProgress(
                        jobId = jobId,
                        currentPage = pageIndex + 1,
                        totalPages = pageCount,
                        progress = percent,
                        phase = "Compressing page ${pageIndex + 1} of $pageCount"
                    )
                }

                FileOutputStream(destFile).use { fos ->
                    destPdf.writeTo(fos)
                    fos.flush()
                }

                val payload = Arguments.createMap().apply {
                    putString("outputPath", destFile.absolutePath)
                    putDouble("originalSizeBytes", originalSizeBytes.toDouble())
                    putDouble("compressedSizeBytes", destFile.length().toDouble())
                    putInt("pageCount", pageCount)
                }
                promise.resolve(payload)
            } catch (oom: OutOfMemoryError) {
                outFile?.delete()
                promise.reject("OOM_ERROR", "Insufficient device memory while compressing PDF.", oom)
            } catch (err: Exception) {
                outFile?.delete()
                promise.reject("IO_ERROR", err.message ?: "Unable to compress PDF.", err)
            } finally {
                try {
                    outputPdf?.close()
                } catch (_: Exception) {
                }
                try {
                    pdfRenderer?.close()
                } catch (_: Exception) {
                }
                try {
                    fileDescriptor?.close()
                } catch (_: Exception) {
                }
            }
        }
    }

    private fun openPdfDescriptor(pdfPath: String): Pair<String?, ParcelFileDescriptor> {
        return if (pdfPath.startsWith("content://")) {
            val fd = reactContext.contentResolver.openFileDescriptor(Uri.parse(pdfPath), "r")
                ?: throw IllegalStateException("Cannot open SAF PDF URI.")
            null to fd
        } else {
            val cleanPath = if (pdfPath.startsWith("file://")) pdfPath.removePrefix("file://") else pdfPath
            cleanPath to ParcelFileDescriptor.open(File(cleanPath), ParcelFileDescriptor.MODE_READ_ONLY)
        }
    }

    private fun emitProgress(
        jobId: String,
        currentPage: Int,
        totalPages: Int,
        progress: Int,
        phase: String
    ) {
        val map = Arguments.createMap().apply {
            putString("jobId", jobId)
            putInt("currentPage", currentPage)
            putInt("totalPages", totalPages)
            putInt("progress", progress)
            putString("phase", phase)
        }
        reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("onPdfProgress", map)
    }
}
