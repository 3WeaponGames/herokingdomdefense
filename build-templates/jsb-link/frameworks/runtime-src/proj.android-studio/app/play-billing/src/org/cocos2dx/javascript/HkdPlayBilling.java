package org.cocos2dx.javascript;

import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.AtomicFile;

import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialException;

import com.android.billingclient.api.AccountIdentifiers;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

import org.cocos2dx.lib.Cocos2dxActivity;
import org.cocos2dx.lib.Cocos2dxJavascriptJavaBridge;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.function.Consumer;

public final class HkdPlayBilling {
    private static final String ENDPOINT = "org.cocos2dx.javascript.PLAY_BILLING_ENDPOINT";
    private static final String CLIENT_ID = "org.cocos2dx.javascript.PLAY_BILLING_CLIENT_ID";
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static final long CHECKOUT_TIMEOUT = 180_000;
    // All billing and checkout state belongs to the Android main thread.
    private static BillingClient billing;
    private static boolean connecting;
    private static final List<Consumer<Boolean>> waiters = new ArrayList<>();
    private static Checkout checkout;
    private static boolean signingIn;

    private HkdPlayBilling() {}

    private static Cocos2dxActivity activity() {
        Context context = Cocos2dxActivity.getContext();
        return context instanceof Cocos2dxActivity ? (Cocos2dxActivity) context : null;
    }

    private static Bundle settings(Cocos2dxActivity host) {
        if (host == null) return null;
        try {
            Bundle metadata = host.getPackageManager().getApplicationInfo(
                    host.getPackageName(), PackageManager.GET_META_DATA).metaData;
            if (metadata == null || !metadata.getString(ENDPOINT, "").startsWith("https://")
                    || metadata.getString(CLIENT_ID, "").isEmpty()) return null;
            return metadata;
        } catch (PackageManager.NameNotFoundException error) {
            return null;
        }
    }

    public static String getEndpoint() {
        Bundle metadata = settings(activity());
        return metadata == null ? "" : metadata.getString(ENDPOINT, "");
    }

    public static boolean request(int id, String operation, String arguments) {
        Cocos2dxActivity host = activity();
        Bundle metadata = settings(host);
        if (metadata == null || host.isDestroyed() || host.isFinishing()) return false;
        return MAIN.post(() -> {
            Request request = new Request(id, host);
            try {
                JSONObject input = new JSONObject(arguments);
                if ("signIn".equals(operation)) {
                    signIn(request, metadata.getString(CLIENT_ID));
                    return;
                }
                connect(host.getApplicationContext(), connected -> {
                    if (!connected) {
                        request.fail("paymentUnavailable");
                        return;
                    }
                    try {
                        switch (operation) {
                            case "products": showPrices(request, input.getJSONArray("productIds")); break;
                            case "checkout": beginCheckout(request, input); break;
                            case "purchases": unfinished(request, input.getString("accountId")); break;
                            default: request.fail("paymentUnavailable");
                        }
                    } catch (JSONException | RuntimeException error) {
                        request.fail("paymentUnavailable");
                    }
                });
            } catch (JSONException | RuntimeException error) {
                request.fail("paymentUnavailable");
            }
        });
    }

    private static final class Request {
        final int id;
        final Cocos2dxActivity host;
        boolean completed;

        Request(int id, Cocos2dxActivity host) {
            this.id = id;
            this.host = host;
        }

        void finish(Object value) {
            if (!completed) {
                completed = true;
                String payload = JSONObject.quote(value.toString()).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");
                if (!host.isDestroyed()) host.runOnGLThread(() -> Cocos2dxJavascriptJavaBridge.evalString(
                        "window.hkdOnPlayBillingResult && window.hkdOnPlayBillingResult(" + id + "," + payload + ");"));
            }
        }

        void fail(String code) {
            finish(object("error", code));
        }
    }

    private static final class Checkout {
        final Request request;
        final String productId;
        final String accountId;
        final String intentId;

        Checkout(Request request, JSONObject input) throws JSONException {
            this.request = request;
            productId = input.getString("productId");
            accountId = input.getString("accountId");
            intentId = input.getString("intentId");
        }

        boolean matches(JSONObject row) {
            return productId.equals(row.optString("productId")) && accountId.equals(row.optString("accountId"))
                    && intentId.equals(row.optString("intentId"));
        }
    }

    private static void signIn(Request request, String clientId) {
        if (signingIn) {
            request.fail("paymentPending");
            return;
        }
        signingIn = true;
        try {
            GetCredentialRequest input = new GetCredentialRequest.Builder()
                    .addCredentialOption(new GetSignInWithGoogleOption.Builder(clientId).build()).build();
            CredentialManager.create(request.host).getCredentialAsync(request.host, input, null, MAIN::post,
                    new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                        @Override public void onResult(GetCredentialResponse response) {
                            signingIn = false;
                            Credential credential = response.getCredential();
                            if (!(credential instanceof CustomCredential)
                                    || !GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                                request.fail("paymentUnavailable");
                                return;
                            }
                            try {
                                request.finish(object("idToken", GoogleIdTokenCredential.createFrom(credential.getData()).getIdToken(),
                                        "installationId", installation(request.host)));
                            } catch (RuntimeException error) {
                                request.fail("paymentUnavailable");
                            }
                        }

                        @Override public void onError(GetCredentialException error) {
                            signingIn = false;
                            request.fail("paymentUnavailable");
                        }
                    });
        } catch (RuntimeException error) {
            signingIn = false;
            request.fail("paymentUnavailable");
        }
    }

    private static String installation(Context context) {
        // A device backup must not copy the identity used to claim unfinished purchases.
        AtomicFile file = new AtomicFile(new File(context.getNoBackupFilesDir(), "play-purchase-installation"));
        FileOutputStream output = null;
        try {
            try {
                return UUID.fromString(new String(file.readFully(), StandardCharsets.UTF_8)).toString();
            } catch (FileNotFoundException missing) {
                String id = UUID.randomUUID().toString();
                output = file.startWrite();
                output.write(id.getBytes(StandardCharsets.UTF_8));
                file.finishWrite(output);
                output = null;
                if (!id.equals(new String(file.readFully(), StandardCharsets.UTF_8))) throw new IOException("Purchase profile was not saved");
                return id;
            }
        } catch (IOException error) {
            if (output != null) file.failWrite(output);
            throw new IllegalStateException("Cannot save the purchase profile", error);
        }
    }

    private static void connect(Context context, Consumer<Boolean> resume) {
        if (billing == null) {
            billing = BillingClient.newBuilder(context)
                    .setListener((result, rows) -> MAIN.post(() -> purchasesUpdated(result, rows)))
                    .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                    .enableAutoServiceReconnection().build();
        }
        if (billing.isReady()) {
            resume.accept(true);
            return;
        }
        waiters.add(resume);
        if (connecting) return;
        connecting = true;
        BillingClient client = billing;
        Runnable timeout = () -> {
            if (connecting && billing == client) {
                billing = null;
                client.endConnection();
                connected(false);
            }
        };
        MAIN.postDelayed(timeout, 12_000);
        try {
            client.startConnection(new BillingClientStateListener() {
                @Override public void onBillingSetupFinished(BillingResult result) {
                    MAIN.post(() -> {
                        MAIN.removeCallbacks(timeout);
                        if (billing == client && connecting) connected(ok(result));
                    });
                }
                @Override public void onBillingServiceDisconnected() {}
            });
        } catch (RuntimeException error) {
            MAIN.removeCallbacks(timeout);
            connected(false);
        }
    }

    private static void connected(boolean ready) {
        connecting = false;
        List<Consumer<Boolean>> batch = new ArrayList<>(waiters);
        waiters.clear();
        for (Consumer<Boolean> waiter : batch) waiter.accept(ready);
    }

    private static boolean ok(BillingResult result) {
        return result.getResponseCode() == BillingClient.BillingResponseCode.OK;
    }

    private static void products(List<String> ids, Request request, Consumer<List<ProductDetails>> done) {
        List<QueryProductDetailsParams.Product> list = new ArrayList<>();
        for (String id : ids) list.add(QueryProductDetailsParams.Product.newBuilder()
                .setProductId(id).setProductType(BillingClient.ProductType.INAPP).build());
        billing.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(list).build(),
                (result, details) -> MAIN.post(() -> {
                    if (ok(result)) done.accept(details.getProductDetailsList());
                    else request.fail("paymentUnavailable");
                }));
    }

    private static ProductDetails.OneTimePurchaseOfferDetails buyOption(ProductDetails item) {
        List<ProductDetails.OneTimePurchaseOfferDetails> offers = item.getOneTimePurchaseOfferDetailsList();
        if (offers == null || offers.isEmpty()) {
            offers = Collections.singletonList(item.getOneTimePurchaseOfferDetails());
        }
        for (ProductDetails.OneTimePurchaseOfferDetails offer : offers) {
            if (offer == null || offer.getRentalDetails() != null || offer.getPreorderDetails() != null
                    || offer.getOfferId() != null) continue;
            String option = offer.getPurchaseOptionId();
            if (option == null || "buy".equals(option)) return offer;
        }
        return null;
    }

    private static void showPrices(Request request, JSONArray productIds) throws JSONException {
        List<String> ids = new ArrayList<>();
        for (int i = 0; i < productIds.length(); ++i) ids.add(productIds.getString(i));
        if (ids.isEmpty()) {
            request.finish(new JSONArray());
            return;
        }
        products(ids, request, rows -> {
            JSONArray result = new JSONArray();
            for (ProductDetails row : rows) {
                ProductDetails.OneTimePurchaseOfferDetails option = buyOption(row);
                if (option != null) result.put(object("productId", row.getProductId(),
                        "formattedPrice", option.getFormattedPrice(), "currency", option.getPriceCurrencyCode()));
            }
            request.finish(result);
        });
    }

    private static void beginCheckout(Request request, JSONObject input) throws JSONException {
        Checkout expected = new Checkout(request, input);
        String price = input.getString("formattedPrice");
        String currency = input.getString("currency");
        products(Collections.singletonList(expected.productId), request, rows -> {
            if (checkout != null) {
                request.finish(object("status", "pending"));
                return;
            }
            if (rows.size() != 1 || !expected.productId.equals(rows.get(0).getProductId())) {
                request.finish(object("status", "failed"));
                return;
            }
            ProductDetails item = rows.get(0);
            ProductDetails.OneTimePurchaseOfferDetails option = buyOption(item);
            if (option == null || !price.equals(option.getFormattedPrice()) || !currency.equals(option.getPriceCurrencyCode())) {
                request.finish(object("status", "quoteChanged"));
                return;
            }
            if (request.host.isFinishing() || request.host.isDestroyed() || !request.host.hasWindowFocus()) {
                request.finish(object("status", "failed"));
                return;
            }
            try {
                BillingFlowParams.ProductDetailsParams.Builder product = BillingFlowParams.ProductDetailsParams.newBuilder()
                        .setProductDetails(item);
                String offerToken = option.getOfferToken();
                if (offerToken != null && !offerToken.isEmpty()) product.setOfferToken(offerToken);
                BillingFlowParams params = BillingFlowParams.newBuilder()
                        .setProductDetailsParamsList(Collections.singletonList(product.build()))
                        .setObfuscatedAccountId(expected.accountId).setObfuscatedProfileId(expected.intentId).build();
                checkout = expected;
                BillingResult result = billing.launchBillingFlow(request.host, params);
                if (!ok(result)) {
                    closeCheckout(expected, object("status", launchStatus(result)));
                    return;
                }
                MAIN.postDelayed(() -> closeCheckout(expected, object("status", "pending")), CHECKOUT_TIMEOUT);
            } catch (RuntimeException error) {
                if (checkout == expected) closeCheckout(expected, object("status", "pending"));
                else request.finish(object("status", "failed"));
            }
        });
    }

    private static String launchStatus(BillingResult result) {
        switch (result.getResponseCode()) {
            case BillingClient.BillingResponseCode.USER_CANCELED: return "cancelled";
            case BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED: return "pending";
            default: return "failed";
        }
    }

    private static void closeCheckout(Checkout expected, JSONObject result) {
        if (checkout == expected) {
            checkout = null;
            expected.request.finish(result);
        }
    }

    private static void purchasesUpdated(BillingResult result, List<Purchase> rows) {
        Checkout expected = checkout;
        if (expected == null) return; // Unfinished purchases are recovered by queryPurchasesAsync.
        if (ok(result) && rows != null) {
            for (Purchase purchase : rows) {
                JSONObject row = transaction(purchase);
                if (row != null && expected.matches(row)) {
                    closeCheckout(expected, row);
                    return;
                }
            }
            // A delayed callback from a different checkout cannot cancel this one.
        } else if (result.getResponseCode() == BillingClient.BillingResponseCode.USER_CANCELED) {
            closeCheckout(expected, object("status", "cancelled"));
        } else {
            closeCheckout(expected, object("status", "pending"));
        }
    }

    private static void unfinished(Request request, String accountId) {
        billing.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
                (result, purchases) -> MAIN.post(() -> {
                    if (!ok(result)) {
                        request.fail("paymentUnavailable");
                        return;
                    }
                    JSONArray rows = new JSONArray();
                    for (Purchase purchase : purchases) {
                        JSONObject row = transaction(purchase);
                        if (row != null && accountId.equals(row.optString("accountId"))) rows.put(row);
                    }
                    request.finish(rows);
                }));
    }

    private static JSONObject transaction(Purchase purchase) {
        AccountIdentifiers binding = purchase.getAccountIdentifiers();
        if (binding == null || purchase.getProducts().size() != 1 || purchase.getQuantity() != 1) return null;
        int state = purchase.getPurchaseState();
        if (state != Purchase.PurchaseState.PURCHASED && state != Purchase.PurchaseState.PENDING) return null;
        String token = purchase.getPurchaseToken();
        return object("status", state == Purchase.PurchaseState.PURCHASED ? "purchased" : "pending",
                "transactionId", digest(token), "purchaseToken", token, "productId", purchase.getProducts().get(0),
                "accountId", binding.getObfuscatedAccountId(), "intentId", binding.getObfuscatedProfileId());
    }

    private static String digest(String token) {
        try {
            byte[] bytes = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            StringBuilder encoded = new StringBuilder(64);
            for (byte value : bytes) encoded.append(Character.forDigit((value >>> 4) & 15, 16)).append(Character.forDigit(value & 15, 16));
            return encoded.toString();
        } catch (NoSuchAlgorithmException error) {
            throw new IllegalStateException(error);
        }
    }

    private static JSONObject object(String... fields) {
        JSONObject value = new JSONObject();
        try {
            for (int i = 0; i < fields.length; i += 2) value.put(fields[i], fields[i + 1]);
            return value;
        } catch (JSONException error) {
            throw new IllegalArgumentException(error);
        }
    }
}
