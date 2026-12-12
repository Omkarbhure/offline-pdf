package com.pdfconverter.native

import android.content.Context
import android.net.Uri
import androidx.documentfile.provider.DocumentFile
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.util.concurrent.TimeUnit

/**
 * Offline WorkManager worker that scans a user-approved SAF directory for
 * newly added PDFs or images and queues pending metadata locally.
 */
class FolderWatcherWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val folderUriRaw = inputData.getString(KEY_FOLDER_URI) ?: return Result.failure()
        val treeUri = Uri.parse(folderUriRaw)
        val directory = DocumentFile.fromTreeUri(applicationContext, treeUri) ?: return Result.retry()

        val prefs = applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val seenSet = prefs.getStringSet(KEY_SEEN_URIS, emptySet())?.toMutableSet() ?: mutableSetOf()
        val pendingSet = prefs.getStringSet(KEY_PENDING_URIS, emptySet())?.toMutableSet() ?: mutableSetOf()

        for (doc in directory.listFiles()) {
            if (!doc.isFile) continue
            val name = doc.name?.lowercase() ?: continue
            val isSupported = name.endsWith(".pdf") || name.endsWith(".jpg") || name.endsWith(".jpeg") || name.endsWith(".png")
            val uriString = doc.uri.toString()

            if (isSupported && !seenSet.contains(uriString)) {
                pendingSet.add(uriString)
                seenSet.add(uriString)
            }
        }

        prefs.edit()
            .putStringSet(KEY_SEEN_URIS, seenSet)
            .putStringSet(KEY_PENDING_URIS, pendingSet)
            .apply()

        return Result.success()
    }

    companion object {
        const val WORK_NAME = "offline_pdf_folder_watcher"
        const val KEY_FOLDER_URI = "folder_uri"
        const val PREFS_NAME = "offline_pdf_watcher_prefs"
        const val KEY_SEEN_URIS = "seen_uris"
        const val KEY_PENDING_URIS = "pending_uris"
    }
}

class FolderWatcherModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "FolderWatcherModule"

    @ReactMethod
    fun scheduleBackgroundWatch(folderUri: String, intervalMinutes: Int, promise: Promise) {
        try {
            val safeInterval = maxOf(15L, intervalMinutes.toLong())
            val request = PeriodicWorkRequestBuilder<FolderWatcherWorker>(safeInterval, TimeUnit.MINUTES)
                .setInputData(workDataOf(FolderWatcherWorker.KEY_FOLDER_URI to folderUri))
                .build()

            WorkManager.getInstance(reactContext).enqueueUniquePeriodicWork(
                FolderWatcherWorker.WORK_NAME,
                ExistingPeriodicWorkPolicy.UPDATE,
                request
            )
            promise.resolve(true)
        } catch (err: Exception) {
            promise.reject("WORK_MANAGER_ERROR", err.message ?: "Unable to schedule folder watcher.", err)
        }
    }

    @ReactMethod
    fun cancelBackgroundWatch(promise: Promise) {
        try {
            WorkManager.getInstance(reactContext).cancelUniqueWork(FolderWatcherWorker.WORK_NAME)
            promise.resolve(true)
        } catch (err: Exception) {
            promise.reject("WORK_MANAGER_ERROR", err.message ?: "Unable to cancel folder watcher.", err)
        }
    }

    @ReactMethod
    fun consumePendingFiles(promise: Promise) {
        val prefs = reactContext.getSharedPreferences(FolderWatcherWorker.PREFS_NAME, Context.MODE_PRIVATE)
        val pending = prefs.getStringSet(FolderWatcherWorker.KEY_PENDING_URIS, emptySet())?.toList() ?: emptyList()
        prefs.edit().remove(FolderWatcherWorker.KEY_PENDING_URIS).apply()

        val result = Arguments.createArray().apply {
            pending.forEach { pushString(it) }
        }
        promise.resolve(result)
    }
}
