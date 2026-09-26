// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { buildFaqPageSchema, FAQ_ITEMS } from "@/lib/faq";
import FAQ from "./FAQ";

afterEach(cleanup);

describe("visible FAQ and FAQPage JSON-LD", () => {
  it("renders all 10 shared questions and answers word for word", () => {
    render(createElement(FAQ));
    const schema = buildFaqPageSchema();
    expect(FAQ_ITEMS).toHaveLength(10);
    expect(schema.mainEntity).toHaveLength(FAQ_ITEMS.length);

    FAQ_ITEMS.forEach((item, index) => {
      expect(screen.getByText(item.question)).toBeTruthy();
      expect(screen.getByText(item.answer)).toBeTruthy();
      expect(schema.mainEntity[index].name).toBe(item.question);
      expect(schema.mainEntity[index].acceptedAnswer.text).toBe(item.answer);
    });
  });
});
