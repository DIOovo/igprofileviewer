import { describe, expect, it } from "vitest";
import { buildFaqPageSchema, FAQ_ITEMS } from "./faq";

describe("FAQ data", () => {
  it("has exactly 10 visible FAQ items", () => {
    expect(FAQ_ITEMS).toHaveLength(10);
  });

  it("builds a FAQPage schema with 10 questions", () => {
    const schema = buildFaqPageSchema();
    expect(schema["@type"]).toBe("FAQPage");
    expect(schema.mainEntity).toHaveLength(10);
  });

  it("keeps visible FAQ and JSON-LD question/answer identical", () => {
    const schema = buildFaqPageSchema();
    FAQ_ITEMS.forEach((item, index) => {
      const entity = schema.mainEntity[index];
      expect(entity.name).toBe(item.question);
      expect(entity.acceptedAnswer.text).toBe(item.answer);
    });
  });
});