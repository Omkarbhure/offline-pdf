package com.pdfconverter.native

import android.app.Activity
import android.content.ClipData
import android.content.Intent
import androidx.core.content.FileProvider
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.util.concurrent.Executors

class FileExportModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    companion object {
        private const val SAVE_DOCUMENT_REQUEST_CODE = 42071
    }

    private val executor = Executors.newSingleThreadExecutor()

    @Volatile
    private var pendingSavePromise: Promise? = null

    @Volatile
    private var pendingSaveSourceFile: File? = null

    @Volatile
    private var pendingSaveFilename: String? = null

    private val activityEventListener = object : BaseActivityEventListener() {
        override fun onActivityResult(
            activity: Activity,
            requestCode: Int,
            resultCode: Int,
            data: Intent?
        ) {
            if (requestCode != SAVE_DOCUMENT_REQUEST_CODE) {
                return
            }

            val promise = pendingSavePromise
            val sourceFile = pendingSaveSourceFile
            val filename = pendingSaveFilename
            pendingSavePromise = null
            pendingSaveSourceFile = null
            pendingSaveFilename = null

            if (promise == null) {
                return
            }

            val destUri = data?.data
            if (resultCode != Activity.RESULT_OK || destUri == null || sourceFile == null) {
                val cancelledMap = Arguments.createMap().apply {
                    putBoolean("cancelled", true)
                    putNull("savedUri")
                    putNull("filename")
                }
                promise.resolve(cancelledMap)
                return
            }

            executor.execute {
                try {
                    val outStream = reactContext.contentResolver.openOutputStream(destUri)
                        ?: throw IllegalStateException("Unable to open chosen save destination.")
                    outStream.use { output ->
                        sourceFile.inputStream().use { input ->
                            input.copyTo(output, bufferSize = 64 * 1024)
                        }
                        output.flush()
                    }

                    val resultMap = Arguments.createMap().apply {
                        putBoolean("cancelled", false)
                        putString("savedUri", destUri.toString())
                        putString("filename", filename ?: sourceFile.name)
                    }
                    promise.resolve(resultMap)
                } catch (err: Exception) {
                    promise.reject("SAVE_ERROR", err.message ?: "Failed to save file.", err)
                }
            }
        }
    }

    init {
        reactContext.addActivityEventListener(activityEventListener)
    }

    override fun getName(): String = "FileExportModule"

    override fun onCatalystInstanceDestroy() {
        reactContext.removeActivityEventListener(activityEventListener)
        executor.shutdownNow()
        super.onCatalystInstanceDestroy()
    }

    /**
     * Shares an output file strictly from filesDir/outputs via a FileProvider content:// URI
     * with temporary read permission (ACTION_SEND).
     */
    @ReactMethod
    fun shareFile(filePath: String, title: String, promise: Promise) {
        try {
            val sourceFile = resolveAllowedOutputFile(filePath)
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
        } catch (sec: SecurityException) {
            promise.reject("ACCESS_DENIED", sec.message ?: "Access denied.", sec)
        } catch (err: NoSuchFileException) {
            promise.reject("ENOENT", err.message ?: "Output file no longer exists on device.", err)
        } catch (err: Exception) {
            promise.reject("SHARE_ERROR", err.message ?: "Unable to share output file.", err)
        }
    }

    /**
     * Opens Android's Storage Access Framework ACTION_CREATE_DOCUMENT picker so the user
     * chooses the destination safely without broad filesystem permissions.
     */
    @ReactMethod
    fun saveDocument(sourcePath: String, targetFilename: String, promise: Promise) {
        if (pendingSavePromise != null) {
            promise.reject("BUSY", "Another save dialog is already active.")
            return
        }

        try {
            val sourceFile = resolveAllowedOutputFile(sourcePath)
            val activity = reactContext.currentActivity
            if (activity == null) {
                promise.reject("NO_ACTIVITY", "Cannot open file save dialog without an active screen.")
                return
            }

            val sanitizedFilename = sanitizeFilename(targetFilename, sourceFile.name)
            val mimeType = inferMimeType(sanitizedFilename.ifBlank { sourceFile.name })

            val createIntent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = mimeType
                putExtra(Intent.EXTRA_TITLE, sanitizedFilename)
            }

            pendingSavePromise = promise
            pendingSaveSourceFile = sourceFile
            pendingSaveFilename = sanitizedFilename

            activity.startActivityForResult(createIntent, SAVE_DOCUMENT_REQUEST_CODE)
        } catch (sec: SecurityException) {
            pendingSavePromise = null
            pendingSaveSourceFile = null
            pendingSaveFilename = null
            promise.reject("ACCESS_DENIED", sec.message ?: "Access denied.", sec)
        } catch (err: NoSuchFileException) {
            pendingSavePromise = null
            pendingSaveSourceFile = null
            pendingSaveFilename = null
            promise.reject("ENOENT", err.message ?: "Output file no longer exists on device.", err)
        } catch (err: Exception) {
            pendingSavePromise = null
            pendingSaveSourceFile = null
            pendingSaveFilename = null
            promise.reject("SAVE_ERROR", err.message ?: "Unable to open save picker.", err)
        }
    }

    private fun resolveAllowedOutputFile(filePath: String): File {
        val cleanPath = if (filePath.startsWith("file://")) {
            filePath.removePrefix("file://")
        } else {
            filePath
        }
        val sourceFile = File(cleanPath).canonicalFile
        if (!sourceFile.exists() || !sourceFile.isFile) {
            throw NoSuchFileException(sourceFile, reason = "Output file no longer exists on device.")
        }
        val allowedDir = File(reactContext.filesDir, "outputs").canonicalFile
        if (!sourceFile.toPath().startsWith(allowedDir.toPath())) {
            throw SecurityException("Access is restricted to converted files in the outputs directory.")
        }
        return sourceFile
    }

    private fun sanitizeFilename(rawName: String, fallbackName: String): String {
        val baseOnly = rawName
            .replace('\\', '/')
            .substringAfterLast('/')
            .replace(Regex("[\\u0000-\\u001F\\u007F<>:\"/\\\\|?*]"), "_")
            .replace(Regex("\\.\\.+"), "_")
            .trim()
            .trimStart('.')
        return if (baseOnly.isBlank() || baseOnly.matches(Regex("^[_\\.\\s]+$"))) {
            fallbackName
        } else {
            baseOnly.take(120)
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
