# OfflinePDF Release ProGuard / R8 Rules
# Keeps React Native bridge methods, Kotlin native modules, SQLite, and ML Kit OCR intact
# while allowing R8 full-mode shrinking and obfuscation.

# 1. Custom Native Kotlin Modules & ReactPackage
-keep class com.pdfconverter.native.** { *; }
-keepclassmembers class com.pdfconverter.native.** {
    @com.facebook.react.bridge.ReactMethod <methods>;
}

# 2. React Native Core & Hermes / JSC Bridge
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
-keepclassmembers class * {
    @com.facebook.react.uimanager.annotations.ReactProp <methods>;
    @com.facebook.react.uimanager.annotations.ReactPropGroup <methods>;
}
-keep interface com.facebook.react.bridge.** { *; }
-keep class com.facebook.react.bridge.** { *; }

# 3. Google ML Kit Bundled On-Device Text Recognition (OCR)
-keep class com.google.mlkit.vision.text.** { *; }
-keep class com.google.android.gms.internal.mlkit_vision_text_common.** { *; }
-dontwarn com.google.mlkit.vision.common.**

# 4. SQLite Storage (react-native-sqlite-storage)
-keep class org.pgsqlite.** { *; }
-keep class io.liteglue.** { *; }

# 5. Document Picker, RNFS & WorkManager
-keep class com.reactnativedocumentpicker.** { *; }
-keep class com.rnfs.** { *; }
-keep class androidx.work.** { *; }
-keepclassmembers class * extends androidx.work.CoroutineWorker {
    public <init>(android.content.Context, androidx.work.WorkerParameters);
}

# 6. Strip debug logging in Release builds
-assumenosideeffects class android.util.Log {
    public static boolean isLoggable(java.lang.String, int);
    public static int v(...);
    public static int d(...);
    public static int i(...);
}
