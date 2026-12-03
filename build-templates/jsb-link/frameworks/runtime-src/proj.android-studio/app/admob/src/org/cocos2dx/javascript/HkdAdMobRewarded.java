package org.cocos2dx.javascript;

import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import androidx.annotation.NonNull;

import com.google.android.libraries.ads.mobile.sdk.MobileAds;
import com.google.android.libraries.ads.mobile.sdk.common.AdRequest;
import com.google.android.libraries.ads.mobile.sdk.common.FullScreenContentError;
import com.google.android.libraries.ads.mobile.sdk.common.LoadAdError;
import com.google.android.libraries.ads.mobile.sdk.common.PreloadCallback;
import com.google.android.libraries.ads.mobile.sdk.common.PreloadConfiguration;
import com.google.android.libraries.ads.mobile.sdk.common.ResponseInfo;
import com.google.android.libraries.ads.mobile.sdk.initialization.InitializationConfig;
import com.google.android.libraries.ads.mobile.sdk.rewarded.RewardedAd;
import com.google.android.libraries.ads.mobile.sdk.rewarded.RewardedAdEventCallback;
import com.google.android.libraries.ads.mobile.sdk.rewarded.RewardedAdPreloader;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

import org.cocos2dx.lib.Cocos2dxActivity;
import org.cocos2dx.lib.Cocos2dxJavascriptJavaBridge;

import java.util.concurrent.atomic.AtomicBoolean;

public final class HkdAdMobRewarded {
    private static final String TAG = "HkdAdMob";
    private static final String APP_ID = "com.google.android.gms.ads.APPLICATION_ID";
    private static final String REWARDED_ID = "org.cocos2dx.javascript.ADMOB_REWARDED_UNIT_ID";
    private static final long LOAD_TIMEOUT_MS = 20_000;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    private static volatile Placement placement;
    // The main thread owns the request, consent, and preloader state.
    private static Request active;
    private static ConsentInformation consent;
    private static boolean consentUpdating;
    private static boolean consentChecked;
    private static boolean initializing;
    private static boolean initialized;
    private static boolean preloading;
    private static int preloadGeneration;

    private HkdAdMobRewarded() {}

    private static final class Placement {
        final String appId;
        final String unitId;
        final boolean demo;

        Placement(String appId, String unitId, boolean demo) {
            this.appId = appId;
            this.unitId = unitId;
            this.demo = demo;
        }
    }

    private static final class Request {
        final Cocos2dxActivity activity;
        final int id;
        final String placementId;
        final Placement placement;
        final AtomicBoolean earned = new AtomicBoolean();
        boolean ready;
        boolean showing;
        final Runnable timeout = () -> {
            if (active == this && !showing) {
                Log.w(TAG, "Rewarded ad timed out before show");
                finish(this, false);
            }
        };

        Request(Cocos2dxActivity activity, int id, String placementId, Placement placement) {
            this.activity = activity;
            this.id = id;
            this.placementId = placementId;
            this.placement = placement;
        }
    }

    private static Cocos2dxActivity activity() {
        Context context = Cocos2dxActivity.getContext();
        return context instanceof Cocos2dxActivity ? (Cocos2dxActivity) context : null;
    }

    private static Placement configuredPlacement(Cocos2dxActivity activity) {
        if (activity == null) return null;
        if (placement != null) return placement;
        boolean debug = (activity.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        boolean demo = activity.getPackageName().endsWith(".admobtest");
        if (debug != demo) return null;
        try {
            Bundle metadata = activity.getPackageManager()
                    .getApplicationInfo(activity.getPackageName(), PackageManager.GET_META_DATA).metaData;
            if (metadata == null) return null;
            String appId = metadata.getString(APP_ID);
            String unitId = metadata.getString(REWARDED_ID);
            if (appId != null && unitId != null) placement = new Placement(appId, unitId, demo);
            return placement;
        } catch (PackageManager.NameNotFoundException error) {
            Log.w(TAG, "Could not read the rewarded ad configuration", error);
            return null;
        }
    }

    public static String getRewardedAdMode() {
        Placement config = configuredPlacement(activity());
        if (config == null) return "";
        return config.demo ? "demo" : "live";
    }

    public static void preloadRewardedAd() {
        Cocos2dxActivity activity = activity();
        Placement config = configuredPlacement(activity);
        if (config != null) MAIN.post(() -> prepare(activity, config));
    }

    public static boolean showRewardedAd(int requestId, String placementId) {
        Cocos2dxActivity activity = activity();
        Placement config = configuredPlacement(activity);
        if (config == null || placementId == null || placementId.isEmpty()) return false;
        return MAIN.post(() -> start(new Request(activity, requestId, placementId, config)));
    }

    public static boolean presentRewardedAd(int requestId) {
        Cocos2dxActivity activity = activity();
        return activity != null && MAIN.post(() -> present(activity, requestId));
    }

    public static void cancelRewardedAd(int requestId) {
        MAIN.post(() -> {
            Request request = active;
            if (request != null && request.id == requestId && !request.showing) clear(request);
        });
    }

    private static void start(Request request) {
        if (active != null && active.activity.isDestroyed()) clear(active);
        if (active != null || request.activity.isFinishing() || request.activity.isDestroyed()) {
            send(request, "false");
            return;
        }
        active = request;
        MAIN.postDelayed(request.timeout, LOAD_TIMEOUT_MS);
        prepare(request.activity, request.placement);
    }

    private static boolean canRequestAds(Placement config) {
        return config.demo || !consentUpdating && consent != null && consent.canRequestAds();
    }

    private static void prepare(Cocos2dxActivity activity, Placement config) {
        if (!config.demo && !consentChecked) {
            refreshConsent(activity, config);
        } else {
            if (!config.demo) sendPrivacyStatus(activity);
            continueIfAllowed(activity, config);
        }
    }

    private static void refreshConsent(Cocos2dxActivity activity, Placement config) {
        if (consentUpdating) return;
        consentUpdating = true;
        try {
            consent = UserMessagingPlatform.getConsentInformation(activity.getApplicationContext());
            consent.requestConsentInfoUpdate(activity, new ConsentRequestParameters.Builder().build(),
                    () -> {
                        if (activity.isDestroyed() || activity.isFinishing()) {
                            consentFinished(activity, config, false);
                            return;
                        }
                        try {
                            UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity,
                                    error -> consentFinished(activity, config, error == null));
                        } catch (RuntimeException error) {
                            Log.w(TAG, "Could not show the ad consent form", error);
                            consentFinished(activity, config, false);
                        }
                    },
                    error -> consentFinished(activity, config, false));
        } catch (RuntimeException error) {
            Log.w(TAG, "Could not start the ad consent check", error);
            consentFinished(activity, config, false);
        }
    }

    private static void consentFinished(Cocos2dxActivity activity, Placement config, boolean updated) {
        consentUpdating = false;
        // UMP can retain a valid consent decision from an earlier session when the update fails.
        consentChecked = updated || canRequestAds(config);
        sendPrivacyStatus(activity);
        continueIfAllowed(activity, config);
    }

    private static void continueIfAllowed(Cocos2dxActivity activity, Placement config) {
        if (consentUpdating) return;
        if (canRequestAds(config)) {
            if (preloading) notifyIfReady();
            else preload(activity.getApplicationContext(), config);
        } else if (active != null) {
            finish(active, false);
        }
    }

    private static boolean privacyOptionsRequired() {
        return consent != null && consent.getPrivacyOptionsRequirementStatus()
                == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
    }

    public static void showPrivacyOptions() {
        Cocos2dxActivity activity = activity();
        Placement config = configuredPlacement(activity);
        if (config != null && !config.demo) MAIN.post(() -> openPrivacyOptions(activity, config));
    }

    private static void openPrivacyOptions(Cocos2dxActivity activity, Placement config) {
        if (consentUpdating || !privacyOptionsRequired() || !activity.hasWindowFocus()
                || activity.isFinishing() || activity.isDestroyed() || (active != null && active.showing)) return;
        consentUpdating = true;
        if (active != null) finish(active, false);
        try {
            if (preloading) {
                preloading = false;
                preloadGeneration++;
                RewardedAdPreloader.destroy(config.unitId);
            }
            UserMessagingPlatform.showPrivacyOptionsForm(activity, error -> {
                if (error != null) Log.w(TAG, "Could not show ad privacy options: " + error.getMessage());
                consentFinished(activity, config, error == null);
            });
        } catch (RuntimeException error) {
            Log.w(TAG, "Could not open ad privacy options", error);
            consentFinished(activity, config, false);
        }
    }

    private static void preload(Context context, Placement config) {
        if (preloading || initializing) return;
        if (initialized) {
            startPreloading(config);
            return;
        }
        initializing = true;
        new Thread(() -> {
            try {
                MobileAds.initialize(context, new InitializationConfig.Builder(config.appId).build(), status -> {});
                if (config.demo) MobileAds.setUserMutedApp(true);
                MAIN.post(() -> {
                    initializing = false;
                    initialized = true;
                    startPreloading(config);
                });
            } catch (RuntimeException | LinkageError error) {
                MAIN.post(() -> {
                    initializing = false;
                    Log.e(TAG, "AdMob initialization failed", error);
                    if (active != null) finish(active, false);
                });
            }
        }, "HKD-AdMob").start();
    }

    private static void startPreloading(Placement config) {
        if (!canRequestAds(config) || preloading) return;
        int generation = ++preloadGeneration;
        try {
            PreloadConfiguration ads = new PreloadConfiguration(new AdRequest.Builder(config.unitId).build(), 1);
            preloading = RewardedAdPreloader.start(config.unitId, ads, new PreloadCallback() {
                @Override public void onAdPreloaded(@NonNull String preloadId, @NonNull ResponseInfo responseInfo) {
                    MAIN.post(() -> {
                        if (generation != preloadGeneration) return;
                        Log.i(TAG, "Rewarded ad preloaded");
                        notifyIfReady();
                    });
                }

                @Override public void onAdFailedToPreload(@NonNull String preloadId, @NonNull LoadAdError error) {
                    MAIN.post(() -> {
                        if (generation != preloadGeneration) return;
                        Log.w(TAG, "Rewarded ad load failed: " + error.getMessage());
                        if (active != null && !active.ready) finish(active, false);
                    });
                }
            });
            if (preloading) notifyIfReady();
            else if (active != null) finish(active, false);
        } catch (RuntimeException | LinkageError error) {
            Log.e(TAG, "Rewarded ad preload failed", error);
            if (active != null) finish(active, false);
        }
    }

    private static void notifyIfReady() {
        Request request = active;
        if (request == null || request.ready || !canRequestAds(request.placement)) return;
        try {
            if (!RewardedAdPreloader.isAdAvailable(request.placement.unitId)) return;
            request.ready = true;
            // JS confirms the originating popup is still open before we consume the ad.
            send(request, "'ready'");
        } catch (RuntimeException error) {
            Log.e(TAG, "Could not check the preloaded rewarded ad", error);
            finish(request, false);
        }
    }

    private static void present(Cocos2dxActivity activity, int requestId) {
        Request request = active;
        if (request == null || request.activity != activity || request.id != requestId || !request.ready || request.showing) return;
        if (!canRequestAds(request.placement) || activity.isFinishing() || activity.isDestroyed() || !activity.hasWindowFocus()) {
            finish(request, false);
            return;
        }
        try {
            RewardedAd ad = RewardedAdPreloader.pollAd(request.placement.unitId);
            if (ad == null) {
                finish(request, false);
                return;
            }
            ad.setAdEventCallback(new RewardedAdEventCallback() {
                @Override public void onAdShowedFullScreenContent() {
                    Log.i(TAG, "Rewarded ad shown: " + request.placementId);
                }

                @Override public void onAdFailedToShowFullScreenContent(@NonNull FullScreenContentError error) {
                    MAIN.post(() -> {
                        Log.w(TAG, "Rewarded ad show failed: " + error.getMessage());
                        finish(request, false);
                    });
                }

                @Override public void onAdDismissedFullScreenContent() {
                    MAIN.post(() -> finish(request, request.earned.get()));
                }
            });
            request.showing = true;
            MAIN.removeCallbacks(request.timeout);
            ad.show(request.activity, reward -> request.earned.set(true));
        } catch (RuntimeException error) {
            Log.e(TAG, "Rewarded ad show failed", error);
            finish(request, false);
        }
    }

    private static void finish(Request request, boolean earned) {
        if (active != request) return;
        clear(request);
        Log.i(TAG, (earned ? "Rewarded ad earned: " : "Rewarded ad ended without reward: ") + request.placementId);
        send(request, String.valueOf(earned));
    }

    private static void clear(Request request) {
        MAIN.removeCallbacks(request.timeout);
        active = null;
    }

    private static void send(Request request, String result) {
        sendToGame(request.activity, "hkdOnAdMobRewardedResult", request.id + ", " + result);
    }

    private static void sendPrivacyStatus(Cocos2dxActivity activity) {
        sendToGame(activity, "hkdOnAdMobPrivacyOptionsChanged", String.valueOf(privacyOptionsRequired()));
    }

    private static void sendToGame(Cocos2dxActivity activity, String handler, String args) {
        if (activity.isDestroyed()) return;
        activity.runOnGLThread(() -> Cocos2dxJavascriptJavaBridge.evalString(
                "if (typeof window." + handler + " === 'function') { window." + handler + "(" + args + "); }"));
    }
}
