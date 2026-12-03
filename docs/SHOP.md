# Shop

The lobby Shop contains Bundles, Chests, Relics and Resources. Its prefab is assigned to `KinghtFallUIHome.preShop`; this replaces the unavailable placeholder without changing the other four tabs' progression requirements.

## Daily deal and stock

The same free 500-Gold Daily Deal appears above every category. Claiming it once disables it everywhere until the next local calendar midnight. The countdown uses the next midnight rather than a fixed 24-hour duration, including daylight-saving changes.

Relic stock contains twelve distinct relics: two orange legendary, four blue rare and six green common. The authored relic quality numbers are respectively **1, 3 and 4**. Purple quality 2 relics are not part of this daily stock. Every slot can be purchased once per stock rotation. A sold slot retains its relic and position until the daily restock or a manual refresh.

Manual refresh replaces all twelve slots, makes them purchasable again and changes each slot's relic when alternatives are available. It does not reset the shared Daily Deal. A relic may appear in another slot or a later rotation. Automatic daily restocking does not consume a manual refresh.

| Manual refresh each day | Gem cost |
| --- | ---: |
| 1 | Free |
| 2 | 10 |
| 3 | 20 |
| 4 | 30 |
| 5 | 40 |
| 6 | 50 |
| 7 | 75 |
| 8 | 100 |
| 9 | 125 |
| 10 | 150 |

The maximum is ten manual refreshes per day, including the free refresh; all ten cost 600 Gems in total. Paid refreshes require confirmation. The next local daily reset restores the free refresh and quota. Moving the clock backwards does not rearm saved daily claims or refreshes.

## Offers and rewards

`assets/_script/ShopCatalog.js` defines all five paid bundles, eight Gem-priced chests and fourteen resource packs. Existing Goods IDs, relic unlocks, fragments and overflow conversions remain in use. Direct relic prices are all in Gems: common 150, rare 300, epic 600 and legendary 800. The daily stock keeps its two legendary, four rare and six common slots. Fully collected fixed relics display their configured Gold conversion before purchase, including a warning before paid bundle checkout.

Bundle cards use the selected featured layout: a large Kit chest with an equipment overlay, three framed contents previews, a contents action and a full-width price footer. Selecting the artwork opens the complete contents; selecting an included chest opens that chest's full reward and probability list. Every bundle has a permanent two-purchase limit, with a 0/2, 1/2 or sold-out 2/2 counter. Bundle Gem rewards never receive the separate Gem-pack first-purchase multiplier.

Shop typography opts into `_shopTypography` so localized font updates preserve clean body text and scaled, crisp Lilita One card outlines. Product cards use original GUI Pro Kit sliced surfaces, bevels and bottom shadows: Gold is Yellow, Gems Purple, Energy/Chests/Relics Blue, and Bundles Green. Bundle frames combine the kit's neutral tintable base and transparent border so headings float directly over an unbroken body, with only the purchase footer separated by color. Each relic retains its authored Goods `sprBg` rarity frame. Relic icons in stock, previews and contents open the existing `KinghtFallUITreasureInfo` panel with `readOnly=true`, exactly as Wall Defense rewards do. Inspection cannot buy, unlock or upgrade a relic. Both Shop and Gear scroll viewports meet the measured navigation footer edge, including after resizing.

Chest cards emphasize a large chest beside two framed reward highlights. Their footer separates the Gem price, owned-chest Open control and Sky View rewards button; tapping a highlight inspects it. The exact compact GUI Pro Gem and Gold glyphs include their baked lower-edge shadows; eligible Gem packs use the kit's orange first-purchase ribbon. The four categories share one navy strip with a white active caption and underline. Shop is a plain display heading with no yellow ribbon. The compact pinned Daily Deal uses the kit's blue panel, a red/gold gift, Sky claim button and a separate timer line. The actual kit Shop gradient covers the gameplay backdrop within this page. Short screens compress the pinned shop header independently of product proportions, and contents panels scale uniformly within the safe area. Their scroll cue occupies its own gutter and disappears at the end. Unconfigured checkout remains disabled on each paid offer without inserting a persistent banner above the products. `ShopViewCore.formatAmount` keeps digit grouping consistent in Browser and JSB.

Shop-owned overlays live under `UIMgr.uiRoot`, above the lobby HUD and footer, while higher Settings/recovery layers retain priority. Closing or hiding Shop destroys only its owned overlay. Confirmation copy, overflow conversion and actions use separate areas. Icon fitting respects trimmed artwork proportions. The shared relic inspector uses the generic `_uiTypography` override for a thin title and clean outside instruction; `_shopTypography` remains supported for existing Shop labels.

Squarer viewports constrain the product column by available height so the first bundle's contents and purchase control remain visible. Currency HUD clearance uses the original width scale independently; normal tall-phone dimensions retain nearly full-width columns with even side margins. Resource and relic grids use the selected compact card proportions; a maxed-relic conversion remains visible before purchase.

| Bundle | Reference USD price | Fixed relics (one copy each) | Chest tokens | Gems | Gold | Energy Drinks |
| --- | ---: | --- | --- | ---: | ---: | ---: |
| Archer Starter | 1.99 | Deadly Arrowhead, Farsight Scope | Wooden ×1 | 50 | 5,000 | 2 |
| Guard Kit | 4.99 | Guardian Shield, Windstride Boots | Iron ×1 | 250 | 10,000 | 3 |
| Royal Archer | 9.99 | Emblem of Wealth, Rapidfire Charm, Deadly Arrowhead | Silver ×2 | 500 | 25,000 | 5 |
| King's War Chest | 19.99 | Revive Token, Doubling Rune, Ancestral Pact | Knight ×3 | 1,200 | 60,000 | 8 |
| Crown Treasury | 49.99 | Slowing Charm, Emblem of Wealth, Doubling Rune | Epic ×3 | 3,500 | 200,000 | 16 |

Chest cards show two highest-tier **possible** rewards, not a guaranteed pair. Buying a chest with Gems opens it immediately. Chests included in bundles remain unopened inventory tokens, with a separate Open button and owned count. Opening one consumes one token without spending Gems. Its fixed rewards, randomized relics, Rune bonuses, quest progress and token debit share one recoverable transaction.

| Chest | Gems | Gold | Energy Drinks | Total base relic draws | Guaranteed rarity draws | Remaining draws: common/rare/epic/legendary |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| Wooden | 75 | 500 | 1 | 2 | None | 90/10/0/0% |
| Iron | 150 | 1,500 | 2 | 2 | 1 rare | 70/25/5/0% |
| Silver | 225 | 3,000 | 3 | 3 | 1 rare | 50/40/9/1% |
| Knight | 375 | 6,000 | 5 | 3 | 1 epic | 30/50/18/2% |
| Royal | 650 | 14,000 | 8 | 4 | 1 epic | 15/45/35/5% |
| Epic | 1,300 | 35,000 | 18 | 4 | 2 epic | 0/40/50/10% |
| Legendary | 2,100 | 60,000 | 30 | 5 | 1 legendary | 0/20/75/5% |
| Crown | 3,300 | 100,000 | 48 | 6 | 1 legendary | 0/0/90/10% |

Guaranteed rarity draws are included in the total base count. Remaining draws first choose a rarity by the listed percentages, then choose uniformly among that rarity's authored relics. The size of a rarity's collection does not change its total probability. Repeated results follow the existing fragment/overflow rules. Each base draw counts toward the existing draw quest. It grants the relic before checking the authored Doubling Rune bonus, so a Rune unlocked during the chest can enable a bonus immediately. Bonus copies do not add quest draws. Fixed bundle relics and direct relic purchases do not trigger this draw bonus. Legacy chest draws and pity counters are unchanged.

Gold packs cost 50/150/500/1,000 Gems for 5,000/15,000/50,000/100,000 Gold. Stored Energy packs cost 50/135/250/450 Gems for 1/3/6/12 Drinks. The repeatable Gold-to-Gem exchange has been removed from the shop.

| Gem pack | Reference USD price | Normal Gems | First purchase |
| --- | ---: | ---: | ---: |
| Gems 100 | 0.99 | 100 | 200 |
| Gems 550 | 4.99 | 550 | 1,100 |
| Gems 1,200 | 9.99 | 1,200 | 2,400 |
| Gems 2,600 | 19.99 | 2,600 | 5,200 |
| Gems 7,000 | 49.99 | 7,000 | 14,000 |
| Gems 15,000 | 99.99 | 15,000 | 30,000 |

The first purchase doubles the full normal amount once per SKU, independently of other packs. The badge and received amount update after verified fulfillment. A stale cross-device first-bonus quote is corrected before checkout can charge for a smaller award.

Goods 2033 (`EnergyItem`) is a banked consumable, separate from current Energy (2005). Shop awards increase the owned item count without refilling Energy immediately. The Energy+ popup shows that count and consumes one item for a full 20 Energy through `EnergyItems.js`, including above the natural regeneration cap. Consumption and the Energy credit are journaled together; repeated callbacks and stale inventory tokens cannot consume twice. The direct 50-Gem refill now grants 20 Energy, matching one Drink; the ad refill remains 15. Natural regeneration and its cap are unchanged.

Generic rewards, authored battle rewards (including the existing double-ad settlement) and explicit Testing-tool grants all support the same stored item. Testing status exposes its owned count separately from currencies; merely opening the panel does not grant or consume it. No existing campaign reward amounts were changed.

## Store integration

The Android release can use Google Play Billing 9.1.0. The checkout button uses Google Play's localized price and currency. Tapping a paid bundle opens the included chest's odds before the Google Play purchase screen. The shop offers Google sign-in when a player chooses to connect their purchase account. Browser, AdMob demo and unconfigured Android builds show the catalog with checkout disabled. Game Test Mode disables paid purchases.

### Play Console products

Register `com.herokingdomdefense.game` in Play Console and complete the merchant payments profile. Create and activate a one-time product with a **Buy** purchase option ID of `buy` for each entry below. Leave multi-quantity, alternative offers and out-of-app purchase surfaces disabled for this catalog. Set the regional availability and prices in Play Console. Use the IDs exactly as shown. [Merchant setup](https://support.google.com/googleplay/android-developer/answer/3092739) · [One-time products](https://support.google.com/googleplay/android-developer/answer/16430488)

| Product | Google Play product ID | USD reference |
| --- | --- | ---: |
| Archer Starter | `hkd.bundle.archer_starter` | $1.99 |
| Guard Kit | `hkd.bundle.guard_kit` | $4.99 |
| Royal Archer | `hkd.bundle.royal_archer` | $9.99 |
| King's War Chest | `hkd.bundle.kings_war_chest` | $19.99 |
| Crown Treasury | `hkd.bundle.crown_treasury` | $49.99 |
| 100 Gems | `hkd.gems.100` | $0.99 |
| 550 Gems | `hkd.gems.550` | $4.99 |
| 1,200 Gems | `hkd.gems.1200` | $9.99 |
| 2,600 Gems | `hkd.gems.2600` | $19.99 |
| 7,000 Gems | `hkd.gems.7000` | $49.99 |
| 15,000 Gems | `hkd.gems.15000` | $99.99 |

`ShopCatalog.playProducts` maps those Play IDs to existing game SKUs. The verifier limits each bundle to two purchases per connected account and assigns the first-purchase bonus separately for each Gem pack. The game independently journals each receipt and award in the player's save.

### Verification service and release build

1. Enable the Google Play Android Developer API and set up a Firestore database in Native mode. Give the verifier's runtime service account Firestore access (`roles/datastore.user`). In Play Console **Users and permissions**, invite that service account and grant access to this app with **View financial data, orders, and cancellation survey responses** and **Manage orders and subscriptions**. [Play Developer API access](https://developers.google.com/android-publisher/getting_started)
2. Create a Web OAuth client ID for the verifier and an Android OAuth client in the same project for the app's package and signing certificate SHA-1. Use the Play App Signing certificate for Play-installed builds. Register the signing certificate used by any sideloaded test build too. [Google sign-in](https://developer.android.com/identity/sign-in/credential-manager-siwg-implementation) · [Signing certificates](https://developers.google.com/android/guides/client-auth)
3. Build the image using `services/play-billing/Dockerfile` from the repository root and deploy it to an HTTPS host such as Cloud Run with the runtime service account. Set `HKD_PLAY_BILLING_CLIENT_ID` to the Web OAuth client ID and `HKD_PLAY_APPLICATION_ID` to the Play package if it differs from the default. The HTTPS endpoint must accept requests from Android and authenticates them using Google ID tokens. It uses the host's Application Default Credentials for Firestore and Play API calls.
4. For the Android release export, apply `app/admob.gradle` as described in [Native build setup](../tools/native/README.md#google-play-rewarded-ads). Pass `HKD_PLAY_BILLING_API_URL` with the verifier's HTTPS base URL and `HKD_PLAY_BILLING_CLIENT_ID` with the same Web OAuth client ID as Gradle properties. The release build includes billing when both values are present.
5. Leave `HKD_PLAY_BILLING_MODE=test` for initial verification. Use a Play **license tester**, their test payment methods and a separate test save. Google Play can charge regular accounts on a testing track. Check successful, declined and pending transactions, retry after reopening the app, and verify that rewards arrive once and Play shows the purchase as processed. Switch the production verifier to `live` after the license tests. The two modes have separate account IDs and ledgers. [Play Billing tests](https://developer.android.com/google/play/billing/test)

`PlayShopPayments.js` uses Google's store and the verifier through `ShopPayments.js`. The verifier reserves a purchase before checkout and reads its Google Play record to check the account, reserved purchase, product, quantity and completed payment state. The game commits the reward and receipt to its save before the verifier consumes the purchase. Opening or resuming the shop and pressing **Retry purchases** check for unfinished orders. Use the same Google account and game installation to recover an unfinished delivery. Already delivered rewards live in the game save.

For the Play submission, describe the Google sign-in and purchase records in the privacy policy and Data safety form. The verifier stores an opaque account ID, the purchase history and the purchase token while a transaction is unfinished. The account deletion request path and its web address need the developer's published support details before public checkout. [Play account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111)

## Persistence

`ShopCore.js` owns calendar rules, stock validation and rotation drafts. `ShopCommerce.js` owns optional lifetime counts, account binding, first-purchase records, receipt deduplication and chest inventory under `UserData.shopCommerce`, independently of the daily `shopState`. Reads use a virtual empty record for older saves and do not seed it. Malformed records fail closed and remain intact. `ShopRuntime.js` commits mutations through `KinghtFallPlayerMgr`'s existing durable reward journal. The old `shopInfo` relic-draw record retains its original purpose.

Normal reads, category switching and timer ticks do not reroll or save unchanged stock. Initial stock and a new day's stock are journaled before offers become actionable. Each action captures a quote token containing stock/commerce revisions, ownership and trusted store eligibility. Stale confirmations and repeated callbacks cannot consume a second chest, buy replacement stock or silently change a fixed relic into an unquoted Gold conversion. Daily restock and relic refresh never reset lifetime bundle counts, Gem bonuses or owned chests.

## Verification

Run `npm test` for maintained checks, including `shop-*.test.cjs` and `play-billing.test.cjs`. They cover the exact catalog, rarity guarantees, pre-checkout odds, Play SKU mappings, receipt validation, server preauthorization, bundle caps, Gem bonuses, pending approvals, out-of-order restores, account mismatch, durable-write interruption boundaries, failed acknowledgement, stale chest tokens, Rune ordering, daily restock, refresh caps and daylight-saving boundaries.

With Creator's preview running, `node tools/testing/verify-shop.cjs` adds a headless, muted, private-profile integration check. It checks the disabled browser checkout, then uses a simulated store to exercise every paid SKU through the actual journal and UI. Screenshots and results stay outside the repository. `COCOS_PREVIEW_URL`, `PLAYWRIGHT_MODULE` and `BROWSER_EXECUTABLE` select the preview and browser. Optional `--out` must name a fresh external artifact directory. The browser is closed after completion.
