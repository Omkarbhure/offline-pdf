package com.pdfconverter.native

import android.graphics.pdf.PdfDocument
import android.os.Handler
import android.os.Looper
import android.view.View
import android.webkit.WebView
import android.webkit.WebViewClient
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.ceil
import kotlin.math.max

/**
 * Headless offline WebView + PdfDocument bridge for converting locally generated
 * HTML/CSS (DOCX/XLSX exports) to paginated A4 PDFs without network access.
 */
class OfficePrintModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "OfficePrintModule"

    @ReactMethod
    fun printHtmlToPdf(
        htmlContent: String,
        outputFilename: String,
        promise: Promise
    ) {
        Handler(Looper.getMainLooper()).post {
            val settled = AtomicBoolean(false)
            try {
                WebView.enableSlowWholeDocumentDraw()

                val outputsDir = File(reactContext.filesDir, "outputs").apply {
                    if (!exists()) mkdirs()
                }
                val safeName = if (outputFilename.endsWith(".pdf")) outputFilename else "$outputFilename.pdf"
                val outFile = File(outputsDir, safeName)

                val pageWidth = 595
                val pageHeight = 842

                val webView = WebView(reactContext).apply {
                    settings.javaScriptEnabled = false
                    settings.blockNetworkLoads = true
                    settings.allowFileAccess = false
                    settings.allowContentAccess = false
                }

                webView.webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView, url: String?) {
                        if (!settled.compareAndSet(false, true)) {
                            return
                        }
                        Handler(Looper.getMainLooper()).postDelayed({
                            val pdfDocument = PdfDocument()
                            try {
                                val widthSpec = View.MeasureSpec.makeMeasureSpec(pageWidth, View.MeasureSpec.EXACTLY)
                                val heightSpec = View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED)
                                view.measure(widthSpec, heightSpec)
                                val measuredHeight = max(pageHeight, view.measuredHeight)
                                view.layout(0, 0, pageWidth, measuredHeight)

                                val totalPages = max(1, ceil(measuredHeight.toDouble() / pageHeight.toDouble()).toInt())
                                for (pageIndex in 0 until totalPages) {
                                    val pageInfo = PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageIndex + 1).create()
                                    val page = pdfDocument.startPage(pageInfo)
                                    val canvas = page.canvas
                                    canvas.save()
                                    canvas.translate(0f, -(pageIndex * pageHeight).toFloat())
                                    view.draw(canvas)
                                    canvas.restore()
                                    pdfDocument.finishPage(page)
                                }

                                FileOutputStream(outFile).use { fos ->
                                    pdfDocument.writeTo(fos)
                                    fos.flush()
                                }

                                val result = Arguments.createMap().apply {
                                    putString("outputPath", outFile.absolutePath)
                                    putDouble("outputSizeBytes", outFile.length().toDouble())
                                    putInt("pageCount", totalPages)
                                }
                                promise.resolve(result)
                            } catch (err: Exception) {
                                outFile.delete()
                                promise.reject("PRINT_ERROR", err.message ?: "Unable to render HTML to PDF.", err)
                            } finally {
                                try {
                                    pdfDocument.close()
                                } catch (_: Exception) {
                                }
                                view.destroy()
                            }
                        }, 150L)
                    }
                }

                webView.loadDataWithBaseURL(null, htmlContent, "text/html", "UTF-8", null)
            } catch (err: Exception) {
                if (settled.compareAndSet(false, true)) {
                    promise.reject("PRINT_ERROR", err.message ?: "Unable to render HTML to PDF.", err)
                }
            }
        }
    }
}
