package org.cocos2dx.javascript;

import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import androidx.annotation.NonNull;

import com.google.android.libraries.ads.mobile.sdk.MobileAds;
import com.google.android.libraries.ads.mobile.sdk.common.AdLoadCallback;
import com.google.android.libraries.ads.mobile.sdk.common.AdRequest;
import com.google.android.libraries.ads.mobile.sdk.common.FullScreenContentError;
import com.google.android.libraries.ads.mobile.sdk.common.LoadAdError;
import com.google.android.libraries.ads.mobile.sdk.initialization.InitializationConfig;
import com.google.android.libraries.ads.mobile.sdk.rewarded.RewardedAd;
import com.google.android.libraries.ads.mobile.sdk.rewarded.RewardedAdEventCallback;

import org.cocos2dx.lib.Cocos2dxActivity;
import org.cocos2dx.lib.Cocos2dxJavascriptJavaBridge;

import java.util.concurrent.atomic.AtomicBoolean;

public final class HkdAdMobRewarded {
    private static final String TAG = "HkdAdMob";
    private static final String DEMO_APP_ID = "ca-app-pub-3940256099942544~3347511713";
    private static final String DEMO_REWARDED_ID = "ca-app-pub-3940256099942544/5224354917";
    private static final long LOAD_TIMEOUT_MS = 20_000;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    // The main thread owns the request and the SDK initialization state.
    private static Request active;
    private static boolean initializing;
    private static boolean initialized;

    private HkdAdMobRewarded() {}

    private static final class Request {
        final Cocos2dxActivity activity;
        final int id;
        final AtomicBoolean earned = new AtomicBoolean();
        boolean showing;

        Request(Cocos2dxActivity activity, int id) {
            this.activity = activity;
            this.id = id;
        }
    }

    public static boolean showEnergyRefill(int requestId) {
        Context context = Cocos2dxActivity.getContext();
        if (!(context instanceof Cocos2dxActivity)
                || !context.getPackageName().endsWith(".admobtest")
                || (context.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) == 0) {
            return false;
        }
        MAIN.post(() -> start(new Request((Cocos2dxActivity) context, requestId)));
        return true;
    }

    private static void start(Request request) {
        if (active != null && active.activity.isDestroyed()) active = null;
        if (active != null || request.activity.isFinishing() || request.activity.isDestroyed()) {
            sendResult(request, false);
            return;
        }
        active = request;
        MAIN.postDelayed(() -> {
            if (active == request && !request.showing) {
                Log.w(TAG, "Demo rewarded ad timed out before show");
                finish(request, false);
            }
        }, LOAD_TIMEOUT_MS);
        if (initialized) {
            load(request);
        } else if (!initializing) {
            initialize(request.activity.getApplicationContext());
        }
    }

    private static void initialize(Context context) {
        initializing = true;
        new Thread(() -> {
            try {
                MobileAds.initialize(context, new InitializationConfig.Builder(DEMO_APP_ID).build(), status -> {});
                MobileAds.setUserMutedApp(true);
                MAIN.post(() -> {
                    initialized = true;
                    initializing = false;
                    if (active != null) load(active);
                });
            } catch (RuntimeException | LinkageError error) {
                MAIN.post(() -> {
                    initializing = false;
                    Log.e(TAG, "Demo AdMob initialization failed", error);
                    if (active != null) finish(active, false);
                });
            }
        }, "HKD-AdMob").start();
    }

    private static void load(Request request) {
        try {
            RewardedAd.load(new AdRequest.Builder(DEMO_REWARDED_ID).build(), new AdLoadCallback<RewardedAd>() {
                @Override public void onAdLoaded(@NonNull RewardedAd ad) {
                    MAIN.post(() -> show(request, ad));
                }

                @Override public void onAdFailedToLoad(@NonNull LoadAdError error) {
                    MAIN.post(() -> {
                        Log.w(TAG, "Demo rewarded ad load failed: " + error.getMessage());
                        finish(request, false);
                    });
                }
            });
        } catch (RuntimeException error) {
            Log.e(TAG, "Demo rewarded ad load failed", error);
            finish(request, false);
        }
    }

    private static void show(Request request, RewardedAd ad) {
        if (active != request) return;
        if (request.activity.isFinishing() || request.activity.isDestroyed() || !request.activity.hasWindowFocus()) {
            finish(request, false);
            return;
        }
        try {
            ad.setAdEventCallback(new RewardedAdEventCallback() {
                @Override public void onAdShowedFullScreenContent() {
                    Log.i(TAG, "Demo rewarded ad shown");
                }

                @Override public void onAdFailedToShowFullScreenContent(@NonNull FullScreenContentError error) {
                    MAIN.post(() -> {
                        Log.w(TAG, "Demo rewarded ad show failed: " + error.getMessage());
                        finish(request, false);
                    });
                }

                @Override public void onAdDismissedFullScreenContent() {
                    MAIN.post(() -> finish(request, request.earned.get()));
                }
            });
            request.showing = true;
            ad.show(request.activity, reward -> request.earned.set(true));
        } catch (RuntimeException error) {
            Log.e(TAG, "Demo rewarded ad show failed", error);
            finish(request, false);
        }
    }

    private static void finish(Request request, boolean earned) {
        if (active != request) return;
        active = null;
        Log.i(TAG, earned ? "Demo rewarded ad earned" : "Demo rewarded ad ended without reward");
        sendResult(request, earned);
    }

    private static void sendResult(Request request, boolean earned) {
        if (request.activity.isDestroyed()) return;
        request.activity.runOnGLThread(() -> Cocos2dxJavascriptJavaBridge.evalString(
                "if (typeof window.hkdOnAdMobDemoResult === 'function') { window.hkdOnAdMobDemoResult("
                        + request.id + ", " + earned + "); }"));
    }
}
