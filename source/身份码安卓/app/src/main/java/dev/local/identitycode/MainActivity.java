package dev.local.identitycode;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net/identity/";
    private static final int PAPER = Color.rgb(246, 236, 223);
    private WebView web;
    private boolean foreground;
    private long lastLaunch;
    private OnBackInvokedCallback backCallback;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams layout = getWindow().getAttributes();
            layout.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(layout);
        }
        web = new WebView(this);
        web.setBackgroundColor(PAPER);
        web.setHorizontalScrollBarEnabled(false);
        web.setVerticalScrollBarEnabled(false);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setTextZoom(100);
        settings.setSupportZoom(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= 33) settings.setAlgorithmicDarkeningAllowed(false);
        else if (Build.VERSION.SDK_INT >= 29) settings.setForceDark(WebSettings.FORCE_DARK_OFF);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request.isForMainFrame()) openDestination(request.getUrl());
                return true;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, String address) {
                openDestination(Uri.parse(address));
                return true;
            }
            @Override public void onPageFinished(WebView view, String url) {
                // Very old system WebViews can parse the HTML but not the artwork renderer.
                view.evaluateJavascript("typeof ResizeObserver==='function' && typeof DOMMatrix==='function'"
                        + " && typeof prepareArt==='function' && typeof MotionApp==='function'", result -> {
                    if ("false".equals(result) && !isFinishing() && !isDestroyed()) {
                        message("请更新系统 WebView", "更新手机的 Android System WebView 或系统浏览器后，请重新打开身份码。");
                    }
                });
            }
        });
        setContentView(web);
        immersive();
        try {
            // Keep the approved HTML intact on disk. Add only the rendered lettering and
            // lifecycle hooks before its first paint. The HTTPS base gives localStorage
            // a stable origin. This load does not make an HTTP request.
            String preview = asset("index.html");
            int end = preview.lastIndexOf("</body>");
            if (end < 0) throw new IOException("Incomplete preview");
            String extra = "<script>\nconst referenceLettering=" + asset("lettering.json")
                    + ";\n" + asset("android.js") + "\n</script>";
            web.loadDataWithBaseURL(ORIGIN, preview.substring(0, end) + extra + preview.substring(end),
                    "text/html", "UTF-8", ORIGIN);
        } catch (IOException e) {
            message("无法加载身份码", "请重新安装此应用后再试。");
        }
        if (Build.VERSION.SDK_INT >= 33) {
            backCallback = this::back;
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, backCallback);
        }
    }

    private String asset(String name) throws IOException {
        try (InputStream in = getAssets().open(name); ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[16384];
            int count;
            while ((count = in.read(buffer)) != -1) bytes.write(buffer, 0, count);
            return bytes.toString(StandardCharsets.UTF_8.name());
        }
    }

    private void openDestination(Uri uri) {
        Merchant merchant = Merchant.forDestination(uri);
        if (merchant == null || !foreground || isFinishing()) return;
        long now = SystemClock.elapsedRealtime();
        if (lastLaunch != 0 && now - lastLaunch < 600) return;
        lastLaunch = now;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, merchant.destination).setPackage(merchant.packageName));
        } catch (ActivityNotFoundException | SecurityException e) {
            try {
                getPackageManager().getApplicationInfo(merchant.packageName, 0);
            } catch (PackageManager.NameNotFoundException missing) {
                feedback("请先安装" + merchant.label);
                return;
            }
            Intent home = getPackageManager().getLaunchIntentForPackage(merchant.packageName);
            if (home == null) {
                feedback("当前无法打开" + merchant.label);
                return;
            }
            web.evaluateJavascript("if(typeof motionApp!=='undefined' && motionApp)motionApp.hideFeedback()", null);
            new AlertDialog.Builder(this).setTitle(merchant.label + "身份码")
                    .setMessage("此版本的直达入口无法打开，可以进入" + merchant.label + "查找身份码。")
                    .setNegativeButton("取消", null).setPositiveButton("打开" + merchant.label, (dialog, which) -> {
                        try { startActivity(home); }
                        catch (ActivityNotFoundException | SecurityException unavailable) {
                            feedback("当前无法打开" + merchant.label);
                        }
                    }).show();
        }
    }

    private void feedback(String text) {
        web.evaluateJavascript("if(typeof motionApp!=='undefined' && motionApp)motionApp.tell("
                + JSONObject.quote(text) + ",3)", null);
    }

    private void message(String title, String text) {
        new AlertDialog.Builder(this).setTitle(title).setMessage(text).setPositiveButton("知道了", null).show();
    }

    private void immersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController bars = getWindow().getDecorView().getWindowInsetsController();
            if (bars != null) {
                bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                bars.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) immersive();
    }

    @Override protected void onResume() {
        super.onResume();
        foreground = true;
        if (web != null) {
            web.onResume();
            web.evaluateJavascript("if(window.identityHost)identityHost.resume()", null);
        }
    }

    @Override protected void onPause() {
        foreground = false;
        if (web != null) {
            web.evaluateJavascript("if(window.identityHost)identityHost.pause()", null);
            web.onPause();
        }
        super.onPause();
    }

    private void back() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("!!(window.identityHost && identityHost.back())", handled -> {
            if (!"true".equals(handled) && foreground && !isFinishing()) moveTaskToBack(true);
        });
    }

    @Override public void onBackPressed() { back(); }

    @Override protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= 33 && backCallback != null)
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(backCallback);
        if (web != null) {
            if (web.getParent() instanceof ViewGroup) ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
