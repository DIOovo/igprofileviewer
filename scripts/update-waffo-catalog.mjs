// One-off Waffo catalog metadata update: rename ScanInsta's 8 products
// (display names only). Store is intentionally left unchanged. Run read-only
// dry-run by default; pass `--apply` to perform update + publish. Never prints
// the private key.
//
//   node --env-file=.env.local scripts/update-waffo-catalog.mjs          # dry-run
//   node --env-file=.env.local scripts/update-waffo-catalog.mjs --apply  # real update

import { WaffoPancake } from "@waffo/pancake-ts";

const STORE_ID = process.env.WAFFO_STORE_ID ?? "";

// Exact target names must match the confirmed production copy (em dash U+2014).
const PRODUCTS = [
  { id: "PROD_3O6gXglAzDRwyyh1SXv2xF", kind: "subscription", nameTo: "ScanInsta Plus — Monthly" },
  { id: "PROD_05Rc1F63o4TpLo3HDypd47", kind: "subscription", nameTo: "ScanInsta Plus — Yearly" },
  { id: "PROD_2JOvadxJBTw0EqD2CGjg6B", kind: "subscription", nameTo: "ScanInsta Pro — Monthly" },
  { id: "PROD_2cyVMZFgqQ3WLscEym6oDc", kind: "subscription", nameTo: "ScanInsta Pro — Yearly" },
  { id: "PROD_3SdM6WBC6U7uR52YuMdIAQ", kind: "subscription", nameTo: "ScanInsta Team — Monthly" },
  { id: "PROD_1pKkcRvL7RoR7jYfTxHNC1", kind: "subscription", nameTo: "ScanInsta Team — Yearly" },
  { id: "PROD_4iP85k6BcPJmBttdIOrlY8", kind: "onetime", nameTo: "ScanInsta 1,000 Credit Pack" },
  { id: "PROD_5rA3yEIYNYas5O3z60HYcl", kind: "onetime", nameTo: "ScanInsta 2,500 Credit Pack" },
];

const APPLY = process.argv.includes("--apply");

const merchantId = process.env.WAFFO_MERCHANT_ID ?? "";
const privateKey = process.env.WAFFO_PRIVATE_KEY ?? "";

if (!STORE_ID || !merchantId || !privateKey) {
  console.error(
    "Missing env var:",
    !STORE_ID ? "WAFFO_STORE_ID" : !merchantId ? "WAFFO_MERCHANT_ID" : "WAFFO_PRIVATE_KEY",
  );
  process.exit(1);
}

const client = new WaffoPancake({ merchantId, privateKey });

function errSummary(err) {
  const status = err && typeof err === "object" && "status" in err ? err.status : undefined;
  const errors = err && typeof err === "object" && Array.isArray(err.errors) ? err.errors : undefined;
  const message =
    err && typeof err === "object" && "message" in err && typeof err.message === "string"
      ? err.message
      : undefined;
  return { status, errors, message };
}

async function gql(queryStr, variables) {
  const res = await client.graphql.query({ query: queryStr, variables });
  if (res.errors && res.errors.length) {
    throw Object.assign(new Error("GraphQL error"), { errors: res.errors, status: 400 });
  }
  return res.data;
}

async function fetchStore() {
  return gql(
    `query ($id: String!) { store(id: $id) { id name slug status } }`,
    { id: STORE_ID },
  );
}

async function fetchProducts() {
  const [onetime, subscription] = await Promise.all([
    gql(
      `query ($storeId: String!) {
        onetimeProducts(storeId: $storeId) {
          id name status hasProdVersion
          prices { currency priceInfo { amount taxCategory } }
        }
      }`,
      { storeId: STORE_ID },
    ),
    gql(
      `query ($storeId: String!) {
        subscriptionProducts(storeId: $storeId) {
          id name billingPeriod status
          prices { currency priceInfo { amount taxCategory } }
        }
      }`,
      { storeId: STORE_ID },
    ),
  ]);
  return [
    ...(onetime.onetimeProducts ?? []),
    ...(subscription.subscriptionProducts ?? []),
  ];
}

function priceSummary(prices) {
  if (!Array.isArray(prices)) return null;
  return prices.map((p) => `${p.currency}:${p.priceInfo?.amount ?? "?"}`).join(",");
}

async function main() {
  console.log("=== WAFFO PRODUCT RENAME (store unchanged) —", APPLY ? "APPLY" : "DRY-RUN (read-only)", "===\n");

  const storeData = await fetchStore();
  const store = storeData.store;
  if (!store) {
    console.error("Store not found for ID:", STORE_ID);
    process.exit(1);
  }
  console.log("[store] id:", store.id);
  console.log("[store] name:", JSON.stringify(store.name), "(unchanged — not renaming)");
  console.log("[store] slug:", store.slug, "| status:", store.status, "\n");

  const products = await fetchProducts();
  console.log("[products] found", products.length, "products for store\n");

  for (const p of PRODUCTS) {
    const found = products.find((x) => x.id === p.id) ?? null;
    if (!found) {
      console.log(`[product] ${p.id} — NOT FOUND via GraphQL (ABORT before apply)`);
      process.exit(1);
    }
    const kindOk = p.kind === "subscription" ? "billingPeriod" in found : !("billingPeriod" in found);
    if (!kindOk) {
      console.log(`[product] ${p.id} — kind MISMATCH (expected ${p.kind})`);
      process.exit(1);
    }
    console.log(`[product] ${found.id} (${p.kind})`);
    console.log(`   billingPeriod=${found.billingPeriod ?? "n/a"} | status=${found.status} | hasProdVersion=${found.hasProdVersion ?? "n/a"}`);
    console.log(`   prices=[${priceSummary(found.prices)}]`);
    console.log(`   current: ${JSON.stringify(found.name)}`);
    console.log(`   target : ${JSON.stringify(p.nameTo)}\n`);
  }

  console.log("=== PLAN (8 products only; store untouched) ===");
  for (const p of PRODUCTS) {
    console.log(`${p.id}\n  -> ${JSON.stringify(p.nameTo)}`);
  }

  if (!APPLY) {
    console.log("\nDRY-RUN complete. No writes performed. Re-run with --apply to update.");
    return;
  }

  // NOTE: this key is a production key, so `update()` creates the production
  // version directly. `publish()` only applies to test-environment keys
  // (promotes test -> prod), which is why it returns "No test version found".
  console.log("\n=== APPLYING (update only — prod key writes production version) ===");
  for (const p of PRODUCTS) {
    const resource = p.kind === "subscription" ? client.subscriptionProducts : client.onetimeProducts;
    const updated = await resource.update({ id: p.id, name: p.nameTo });
    console.log(`[${p.kind}] update ${p.id} -> ${JSON.stringify(updated.product?.name)}`);
  }

  console.log("\n=== VERIFY (re-retrieve) ===");
  const verifyStore = await fetchStore();
  console.log(`[store] name=${JSON.stringify(verifyStore.store?.name)} (must stay igfollowerexporter)`);
  const verifyProducts = await fetchProducts();
  let okCount = 0;
  for (const p of PRODUCTS) {
    const found = verifyProducts.find((x) => x.id === p.id) ?? null;
    const ok = found?.name === p.nameTo;
    if (ok) okCount += 1;
    console.log(`[product] ${p.id} -> ${JSON.stringify(found?.name)} ${ok ? "OK" : "MISMATCH"}`);
  }
  console.log(`\n${okCount}/${PRODUCTS.length} products verified.`);
}

main().catch((err) => {
  console.error("FATAL:", JSON.stringify(errSummary(err), null, 2));
  process.exit(1);
});
