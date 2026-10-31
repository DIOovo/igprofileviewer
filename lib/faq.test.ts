import { describe, expect, it } from "vitest";
import { buildFaqPageSchema, FAQ_ITEMS, FREE_TIER_FAQ_ANSWER } from "./faq";

const ONLINE_FREE_ANSWER =
  "Yes. ScanInsta is a browser-based Instagram profile viewer with a free tier — 1 free lookup per tool per UTC day after signing in. Paid plans start at $9/month.";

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

  it("uses the required freemium wording for FAQ 5 and FAQ 9", () => {
    expect(FAQ_ITEMS[4]).toEqual({
      question: "Is ScanInsta free?",
      answer: FREE_TIER_FAQ_ANSWER,
    });
    expect(FAQ_ITEMS[8]).toEqual({
      question: "Can I use this Instagram profile viewer online for free?",
      answer: ONLINE_FREE_ANSWER,
    });
    const schema = buildFaqPageSchema();
    expect(schema.mainEntity[4].acceptedAnswer.text).toBe(FREE_TIER_FAQ_ANSWER);
    expect(schema.mainEntity[8].acceptedAnswer.text).toBe(ONLINE_FREE_ANSWER);
  });
});
