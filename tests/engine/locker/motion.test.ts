import { it, expect } from "vitest";
import { idle, select, still, sample } from "@/engine/locker/motion";
it("switches under full cover and reveals by 333ms", () => {
  const s = select(still("h"), "b", 0);
  expect(sample(s, 166).body).toBe("h");
  expect(sample(s, 167)).toMatchObject({ body: "b", cloth: "cover" });
  expect(sample(s, 333)).toMatchObject({ body: "b", cloth: "lap" });
  expect(sample(s, 1250).pose).toBe("rest");
});
it("retargets during reach and holds while covered", () => {
  const s = select(select(still("a"), "b", 0), "c", 100);
  expect(sample(s, 167)).toMatchObject({ body: "c", cloth: "cover" });
  const h = select(s, "d", 300);
  expect(sample(h, 549).cloth).toBe("cover");
  expect(sample(h, 550).cloth).toBe("lap");
  expect(sample(select(h, "a", 600), 600).cloth).toBe("cover");
});
it("one reveal over ten taps, last wins", () => {
  let s = still("a");
  for (let i = 0; i < 10; i++) {
    s = select(s, "abcd"[(i + 1) % 4]!, i * 200);
    expect(sample(s, i * 200 + 199).cloth).toBe("cover");
  }
  expect(sample(s, 2050)).toMatchObject({ body: "c", cloth: "lap" });
});
it("instant reduced motion and same-shirt pats", () => {
  const s = select(still("a"), "a", 50);
  expect(sample(s, 250)).toMatchObject({ pose: "pat", cloth: "folded" });
  expect(sample(select(s, "b", 300), 305, true)).toMatchObject({
    body: "b",
    pose: "rest",
    cloth: "folded",
  });
});
for (const bear of [true, false])
  it(
    "cycles all actions through rest with deterministic timing " + bear,
    () => {
      const seen = new Set<string>();
      let last = "",
        end = true;
      for (let i = 0; i < 1200; i++) {
        const f = idle((i * 1000) / 12, bear, 5);
        if (f.action && end) {
          expect(f.pose).toBe("rest");
          expect(f.action).not.toBe(last);
          last = f.action;
          seen.add(last);
        }
        end = !f.action;
      }
      expect(seen.size).toBe(3);
    },
  );
