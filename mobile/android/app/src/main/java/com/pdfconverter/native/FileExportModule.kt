package com.pdfconverter.native

import android.content.ClipData
import android.content.Intent
import androidx.core.content.FileProvider
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File

class FileExportModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "FileExportModule"

    /**
     * Shares an output file strictly from filesDir/outputs via a FileProvider content:// URI
     * with temporary read permission (ACTION_SEND).
     */
    @ReactMethod
    fun shareFile(filePath: String, title: String, promise: Promise) {
        try {
            val cleanPath = if (filePath.startsWith("file://")) {
                filePath.removePrefix("file://")
            } else {
                filePath
            }

            val sourceFile = File(cleanPath).canonicalFile
            if (!sourceFile.exists() || !sourceFile.isFile) {
                promise.reject("ENOENT", "Output file no longer exists on device.")
                return
            }

            val allowedDir = File(reactContext.filesDir, "outputs").canonicalFile
            if (!sourceFile.toPath().startsWith(allowedDir.toPath())) {
                promise.reject(
                    "ACCESS_DENIED",
                    "Sharing is restricted to converted files in the outputs directory."
                )
                return
            }

            val authority = "${reactContext.packageName}.fileprovider"
            val contentUri = FileProvider.getUriForFile(reactContext, authority, sourceFile)
            val mimeType = inferMimeType(sourceFile.name)
            val safeTitle = title.ifBlank { "Share Converted Document" }

            val sendIntent = Intent(Intent.ACTION_SEND).apply {
                type = mimeType
                putExtra(Intent.EXTRA_STREAM, contentUri)
                putExtra(Intent.EXTRA_SUBJECT, safeTitle)
                clipData = ClipData.newRawUri(safeTitle, contentUri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }

            val chooser = Intent.createChooser(sendIntent, safeTitle).apply {
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }

            val activity = reactContext.currentActivity
            if (activity != null) {
                activity.startActivity(chooser)
            } else {
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                reactContext.startActivity(chooser)
            }

            promise.resolve(true)
        } catch (err: Exception) {
            promise.reject("SHARE_ERROR", err.message ?: "Unable to share output file.", err)
        }
    }

    private fun inferMimeType(filename: String): String {
        return when (filename.substringAfterLast('.', "").lowercase()) {
            "pdf" -> "application/pdf"
            "jpg", "jpeg" -> "image/jpeg"
            "png" -> "image/png"
            "txt" -> "text/plain"
            else -> "application/octet-stream"
        }
    }
}
