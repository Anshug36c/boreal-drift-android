# Keep WebView JS bridge interface
-keepclassmembers class com.boreal34.rally.MainActivity$NativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}
