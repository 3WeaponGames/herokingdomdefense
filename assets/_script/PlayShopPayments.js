"use strict";

var bridge = "org/cocos2dx/javascript/HkdPlayBilling";
var pending = Object.create(null), requestId = 0;
var session = null, connecting = null, endpoint;

function verifierEndpoint() {
  if (typeof cc === "undefined" || !cc.sys || !cc.sys.isNative ||
      cc.sys.os !== cc.sys.OS_ANDROID || typeof window === "undefined" ||
      typeof jsb === "undefined" || !jsb.reflection) return "";
  if (endpoint === undefined) {
    try {
      endpoint = jsb.reflection.callStaticMethod(bridge, "getEndpoint", "()Ljava/lang/String;") || "";
      endpoint = /^https:\/\//.test(endpoint) ? endpoint.replace(/\/+$/, "") : "";
    } catch (error) {
      endpoint = "";
    }
  }
  return endpoint;
}

function nativeRequest(operation, input, timeout) {
  return new Promise(function (resolve, reject) {
    var id = ++requestId, timer = setTimeout(function () { settle(new Error("Play Billing request timed out")); }, timeout);
    function settle(error, value) {
      if (pending[id] !== reply) return;
      delete pending[id];
      clearTimeout(timer);
      if (error) reject(error); else resolve(value);
    }
    function reply(serialized) {
      try {
        var value = JSON.parse(serialized);
        if (!value || value.error) settle(new Error(value && value.error || "Invalid Play Billing response"));
        else settle(null, value);
      } catch (error) { settle(error); }
    }
    pending[id] = reply;
    window.hkdOnPlayBillingResult = function (index, replyJson) {
      if (pending[index]) pending[index](replyJson);
    };
    try {
      if (jsb.reflection.callStaticMethod(bridge, "request", "(ILjava/lang/String;Ljava/lang/String;)Z", id, operation, JSON.stringify(input)) !== true) {
        settle(new Error("Play Billing is unavailable"));
      }
    } catch (error) { settle(error); }
  });
}

function verifier(connection, operation, body) {
  return new Promise(function (resolve, reject) {
    var request = new XMLHttpRequest(), timer = setTimeout(function () { fail(); request.abort(); }, 15000);
    function fail() { clearTimeout(timer); reject(new Error("Purchase verification is unavailable")); }
    request.onerror = request.onabort = fail;
    request.onload = function () {
      clearTimeout(timer);
      if (request.status === 401 && session === connection) session = null;
      if (request.status < 200 || request.status >= 300) { fail(); return; }
      try { resolve(JSON.parse(request.responseText)); } catch (error) { fail(); }
    };
    try {
      request.open("POST", verifierEndpoint() + "/v1/" + operation, true);
      request.setRequestHeader("Content-Type", "application/json");
      request.setRequestHeader("Authorization", "Bearer " + connection.token);
      request.send(JSON.stringify(Object.assign({ installationId: connection.installationId }, body)));
    } catch (error) { fail(); }
  });
}

function connectAccount(player) {
  if (!verifierEndpoint()) return Promise.resolve({ ok: false, code: "paymentUnavailable" });
  if (validSession(player)) return Promise.resolve({ ok: true });
  if (connecting) return connecting;
  var user = player.udata, generation = user && user._cloudGeneration;
  if (!user || !user.data) return Promise.resolve({ ok: false, code: "paymentUnavailable" });
  var key = user.gameKey, next = { player: player, currentProfile: currentProfile };
  function currentProfile() { return player.udata === user && !!user.data && user.gameKey === key && user._cloudGeneration === generation; }
  function call(operation, body) {
    if (!currentProfile()) return Promise.reject(new Error("The game profile changed"));
    return verifier(next, operation, body).then(function (result) {
      if (!currentProfile()) throw new Error("The game profile changed");
      return result;
    });
  }
  function cancel(intent) { return call("cancel", { intentId: intent.intentId }); }
  function options(profile) {
    var id = profile.accountId, products = require("ShopCatalog").playProducts, appSku = Object.create(null);
    Object.keys(products).forEach(function (sku) { appSku[products[sku].playProductId] = sku; });
    function mapPurchase(row) {
      if (row && appSku[row.productId]) return Object.assign({}, row, { productId: appSku[row.productId] });
      if (row && row.status !== "purchased") return row;
      return { status: "pending" };
    }
    function observe(row) {
      if (row.status === "pending" && row.purchaseToken) return call("observe", { purchaseToken: row.purchaseToken }).catch(function () {});
      return Promise.resolve();
    }
    return {
      accountId: id,
      eligibility: profile.eligibility,
      timeoutMs: 35000,
      checkoutTimeoutMs: 230000,
      authorizePurchase: function (order) { return call("authorize", { productId: order.productId }); },
      cancelAuthorization: cancel,
      verifyPurchase: function (row) { return call("verify", { purchaseToken: row.purchaseToken }); },
      store: {
        getProducts: function (productIds) {
          var storeIds = productIds.filter(function (sku) { return !!products[sku]; }).map(function (sku) { return products[sku].playProductId; });
          return nativeRequest("products", { productIds: storeIds }, 17000).then(function (rows) {
            if (!Array.isArray(rows)) throw new Error("Invalid Play product list");
            return rows.filter(function (row) { return row && !!appSku[row.productId]; }).map(function (row) {
              return Object.assign({}, row, { productId: appSku[row.productId] });
            });
          });
        },
        purchase: function (productId, order) {
          var product = products[productId];
          if (!product) return Promise.resolve({ status: "failed" });
          return call("start", { intentId: order.intentId }).then(function (result) {
            if (!result || result.ok !== true || !currentProfile()) return { status: "failed" };
            return nativeRequest("checkout", { productId: product.playProductId, accountId: id, intentId: order.intentId,
              formattedPrice: order.formattedPrice, currency: order.currency }, 195000).then(function (transaction) {
              if (transaction.status === "cancelled" || transaction.status === "failed" || transaction.status === "quoteChanged") {
                return cancel(order).catch(function () {}).then(function () { return transaction; });
              }
              return observe(transaction).then(function () { return mapPurchase(transaction); });
            }, function () { return { status: "pending" }; });
          }, function () { return { status: "pending" }; });
        },
        getPendingPurchases: function () {
          return nativeRequest("purchases", { accountId: id }, 17000).then(function (rows) {
            if (!Array.isArray(rows)) throw new Error("Invalid Play purchase list");
            var owned = rows.filter(function (row) { return row && appSku[row.productId] && row.accountId === id && typeof row.intentId === "string"; }).map(mapPurchase);
            // Only report an absent order after Play has returned a complete purchase list.
            var reconcile = call("reconcile", { ownedIntents: owned.map(function (row) { return row.intentId; }) }).catch(function () {});
            return Promise.all(owned.map(observe).concat(reconcile)).then(function () { return owned; });
          });
        },
        finish: function (row) { return call("finish", { purchaseToken: row.purchaseToken }); }
      }
    };
  }
  connecting = nativeRequest("signIn", {}, 90000).then(function (credentials) {
    if (typeof credentials.idToken !== "string" || typeof credentials.installationId !== "string") throw new Error("Invalid Google sign-in response");
    next.token = credentials.idToken;
    next.installationId = credentials.installationId;
    return call("session", {});
  }).then(function (profile) {
    if (!profile || !/^[a-f0-9]{64}$/.test(profile.accountId) || !Number.isFinite(profile.expiresAt) ||
        profile.expiresAt <= Date.now() || !currentProfile()) throw new Error("Invalid game purchase account");
    var history = user.data.shopCommerce;
    if (history && history.accountId && history.accountId !== profile.accountId) return { ok: false, code: "accountMismatch" };
    var payments = require("ShopPayments");
    if (!payments.configure(options(profile))) throw new Error("Play payments could not be configured");
    next.expiresAt = profile.expiresAt;
    session = next;
    return { ok: true };
  }).catch(function () {
    return { ok: false, code: "paymentUnavailable" };
  }).then(function (result) {
    connecting = null;
    return result;
  });
  return connecting;
}

function validSession(player) {
  return !!session && session.player === player && session.currentProfile() && session.expiresAt > Date.now() + 30000;
}

exports.needsSignIn = function (player) { return !!verifierEndpoint() && !validSession(player); };
exports.connect = connectAccount;
