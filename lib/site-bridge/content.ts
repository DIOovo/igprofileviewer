import { revalidatePath } from "next/cache";
import { locales } from "@/i18n/config";
import { getBlogDatabase } from "@/lib/blog/store";
import { site } from "@/lib/site";
import { changePost, createPost, getPost, hasOnly, isObject, listPosts, postManifestFields, purgeTestPost } from "./posts";
import { failure, sha256, type BridgeReply } from "./protocol";

function manifest(writable: boolean) {
  const textField = { type: "text", writable: false };
  return {
    protocol: 1,
    bridge_version: writable ? "1.1.0" : "1.0.0",
    software: "ScanInsta (Next.js)",
    languages: locales,
    types: [{
      type: "post", label: "Blog post", content_format: "html",
      ops: writable ? ["list", "get", "create", "update", "trash", "restore"] : ["list", "get"],
      statuses: writable ? ["draft", "published"] : ["published"],
      fields: Object.fromEntries(Object.entries(postManifestFields).map(([key, field]) => [key, { ...field, writable }])),
    }],
    site_info: { ops: ["get"], fields: { title: textField, description: textField } },
    cache_purge: writable,
    test_cleanup: writable,
  };
}

const readOnly = () => failure("not_supported", "The requested operation is unavailable.");

export async function dispatchBridgeOperation(payload: unknown, signal: AbortSignal): Promise<BridgeReply> {
  if (!isObject(payload) || !hasOnly(payload, ["op", "input"])
    || typeof payload.op !== "string" || !isObject(payload.input)) {
    return failure("bad_args", "Provide an operation name and an input object.");
  }
  const db = getBlogDatabase();
  switch (payload.op) {
    case "manifest":
      return Object.keys(payload.input).length === 0
        ? { ok: true, data: manifest(Boolean(db)) }
        : failure("bad_args", "Manifest takes no arguments.");
    case "content_list":
      return listPosts(db, payload.input);
    case "content_get":
      return getPost(db, payload.input);
    case "site_get": {
      if (Object.keys(payload.input).length) return failure("bad_args", "Site info takes no arguments.");
      const data = { title: site.title, description: site.description };
      return { ok: true, data: { ...data, rev: sha256(JSON.stringify(data)) } };
    }
    case "content_create":
      return db ? createPost(db, payload.input, signal) : readOnly();
    case "content_update":
    case "content_trash":
    case "content_restore":
      return db ? changePost(db, payload.op, payload.input, signal) : readOnly();
    case "content_purge_test":
      return db ? purgeTestPost(db, payload.input, signal) : readOnly();
    case "cache_purge":
      if (!db) return readOnly();
      if (Object.keys(payload.input).length) return failure("bad_args", "Cache purge takes no arguments.");
      revalidatePath("/[locale]/blog", "page");
      revalidatePath("/[locale]/blog/[slug]", "page");
      revalidatePath("/sitemap.xml");
      return { ok: true, data: {} };
    case "site_update":
      return readOnly();
    default:
      return failure("unknown_op", "The requested Site Bridge operation is unknown.");
  }
}
