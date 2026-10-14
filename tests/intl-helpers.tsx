import en from "@/messages/en.json";
import { isValidElement, cloneElement, type ReactNode } from "react";

type TranslationParams = Record<string, string | number>;

function flattenTranslations(obj: Record<string, unknown>, prefix = ""): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") {
      result[fullKey] = value;
    } else if (typeof value === "object" && value !== null) {
      Object.assign(result, flattenTranslations(value as Record<string, unknown>, fullKey));
    }
  }
  return result;
}

/**
 * Creates a translation function for a given namespace, backed by the
 * English translations in messages/en.json.
 *
 * The returned function behaves like next-intl's `t()`: it looks up a key
 * in the namespace and performs `{param}` interpolation when params are
 * provided. Supports dot-notation for nested keys (e.g., "tool.label").
 */
export function getT(namespace: string) {
  const namespaceData = (en as Record<string, unknown>)[namespace];
  const translations: Record<string, string> =
    typeof namespaceData === "object" && namespaceData !== null
      ? flattenTranslations(namespaceData as Record<string, unknown>)
      : {};

  return (key: string, params?: TranslationParams): string => {
    const value = translations[key] ?? key;
    if (!params) return value;
    return Object.entries(params).reduce(
      (result, [k, v]) =>
        result.replace(new RegExp(`\\{${k}\\}`, "g"), String(v)),
      value,
    );
  };
}

/**
 * Recursively resolves async server components in a React element tree.
 *
 * Async server components return Promises when called. This helper walks
 * the tree, calls function components, and awaits any Promises. Client
 * components (which use hooks) are left as-is for React to render, because
 * calling them directly would trigger hook errors.
 *
 * Use this in tests to fully resolve an async component tree before passing
 * it to `render()` from @testing-library/react.
 */
export async function resolveAsyncTree(node: ReactNode): Promise<ReactNode> {
  if (node == null || typeof node !== "object") return node;

  if (Array.isArray(node)) {
    return Promise.all(node.map((child) => resolveAsyncTree(child)));
  }

  if (!isValidElement(node)) return node;

  const { type, props } = node as { type: unknown; props: Record<string, unknown> };

  if (typeof type === "function") {
    try {
      const result = (type as (props: unknown) => unknown)(props);
      if (result && typeof (result as Promise<unknown>).then === "function") {
        const resolved = await (result as Promise<ReactNode>);
        return resolveAsyncTree(resolved);
      }
    } catch {
      // Sync component that uses hooks — leave as-is for React to render
    }
    return node;
  }

  if (typeof type === "string" && props.children != null) {
    const children = Array.isArray(props.children)
      ? await Promise.all(
          (props.children as ReactNode[]).map((c) => resolveAsyncTree(c)),
        )
      : await resolveAsyncTree(props.children as ReactNode);
    return cloneElement(node as React.ReactElement, {
      ...props,
      children,
    } as Record<string, unknown>);
  }

  return node;
}
