package com.pdfconverter.native

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.Executors
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

class PdfRendererModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    companion object {
        private const val MAX_PDF_PAGES = 500
        private const val MAX_RENDER_EDGE_PX = 1800f
        private const val MAX_CANVAS_PIXELS = 3_240_000L
        private const val OPERATION_TIMEOUT_MS = 180_000L
    }

    private val executor = Executors.newSingleThreadExecutor()

    @Volatile
    private var isCancelled = false

    override fun getName(): String = "PdfRendererModule"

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
     * Renders PDF pages to PNG or JPG one page at a time using Android PdfRenderer.
     * Calls page.close() and bitmap.recycle() immediately after each page so 300+ page
     * PDFs do not trigger OutOfMemoryError on 3 GB RAM devices.
     */
    @ReactMethod
    fun renderPdfToImages(
        pdfPath: String,
        format: String,
        quality: Int,
        promise: Promise
    ) {
        isCancelled = false
        val jobId = UUID.randomUUID().toString()

        executor.execute {
            var fileDescriptor: ParcelFileDescriptor? = null
            var pdfRenderer: PdfRenderer? = null
            val outputPaths = mutableListOf<String>()

            try {
                fileDescriptor = openPdfDescriptor(pdfPath)
                val renderer = try {
                    PdfRenderer(fileDescriptor)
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

                val outputsDir = File(reactContext.filesDir, "outputs").apply {
                    if (!exists()) mkdirs()
                }
                val normalizedFormat =
                    if (format.equals("jpg", ignoreCase = true) || format.equals("jpeg", ignoreCase = true)) "jpg" else "png"
                val compressFormat =
                    if (normalizedFormat == "jpg") Bitmap.CompressFormat.JPEG else Bitmap.CompressFormat.PNG
                val clampedQuality = quality.coerceIn(10, 100)
                val timestamp = System.currentTimeMillis()
                val deadlineMs = System.currentTimeMillis() + OPERATION_TIMEOUT_MS

                for (pageIndex in 0 until pageCount) {
                    if (isCancelled) {
                        outputPaths.forEach { File(it).delete() }
                        promise.reject("CANCELLED", "Operation cancelled.")
                        return@execute
                    }
                    if (System.currentTimeMillis() > deadlineMs) {
                        outputPaths.forEach { File(it).delete() }
                        promise.reject("TIMEOUT", "Operation timed out while rendering PDF pages.")
                        return@execute
                    }

                    var page: PdfRenderer.Page? = null
                    var bitmap: Bitmap? = null
                    try {
                        page = renderer.openPage(pageIndex)
                        if (page.width <= 0 || page.height <= 0) {
                            throw IllegalArgumentException("Invalid PDF page dimensions.")
                        }
                        val baseScale = min(MAX_RENDER_EDGE_PX / max(page.width, page.height).toFloat(), 2.0f)
                        var width = max(1, floor(page.width * baseScale).toInt())
                        var height = max(1, floor(page.height * baseScale).toInt())
                        val area = width.toLong() * height.toLong()
                        if (area > MAX_CANVAS_PIXELS) {
                            val shrink = sqrt(MAX_CANVAS_PIXELS.toDouble() / area.toDouble())
                            width = max(1, floor(width * shrink).toInt())
                            height = max(1, floor(height * shrink).toInt())
                        }

                        val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
                        bitmap = bmp
                        bmp.eraseColor(Color.WHITE)
                        page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)

                        val outFile = File(outputsDir, "page_${timestamp}_${pageIndex + 1}.$normalizedFormat")
                        FileOutputStream(outFile).use { fos ->
                            bmp.compress(compressFormat, clampedQuality, fos)
                            fos.flush()
                        }
                        outputPaths.add(outFile.absolutePath)
                    } finally {
                        bitmap?.recycle()
                        page?.close()
                    }

                    val percent = ((pageIndex + 1) * 100) / pageCount
                    emitProgress(
                        jobId = jobId,
                        currentPage = pageIndex + 1,
                        totalPages = pageCount,
                        progress = percent,
                        phase = "Rendering page ${pageIndex + 1} of $pageCount"
                    )
                }

                val resultPaths = Arguments.createArray().apply {
                    outputPaths.forEach { pushString(it) }
                }
                val payload = Arguments.createMap().apply {
                    putArray("outputPaths", resultPaths)
                    putInt("pageCount", pageCount)
                }
                promise.resolve(payload)
            } catch (oom: OutOfMemoryError) {
                outputPaths.forEach { File(it).delete() }
                promise.reject("OOM_ERROR", "Insufficient device memory while rendering PDF.", oom)
            } catch (err: Exception) {
                outputPaths.forEach { File(it).delete() }
                promise.reject("IO_ERROR", err.message ?: "Unable to render PDF pages.", err)
            } finally {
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

    private fun openPdfDescriptor(pdfPath: String): ParcelFileDescriptor {
        return if (pdfPath.startsWith("content://")) {
            reactContext.contentResolver.openFileDescriptor(Uri.parse(pdfPath), "r")
                ?: throw IllegalStateException("Cannot open SAF PDF URI.")
        } else {
            val cleanPath = if (pdfPath.startsWith("file://")) pdfPath.removePrefix("file://") else pdfPath
            ParcelFileDescriptor.open(File(cleanPath), ParcelFileDescriptor.MODE_READ_ONLY)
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
