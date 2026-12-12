import { describe, expect, it } from "vitest";
import { averageDescriptor } from "../lib/face";
import { fmt, initials, minutesLeft, relative } from "../lib/format";

describe("format", () => {
  it("makes initials without titles", () => {
    expect(initials("Prof. Nandini Rao")).toBe("NR");
    expect(initials("Diya Patel")).toBe("DP");
    expect(initials("Madonna")).toBe("M");
  });

  it("describes relative times", () => {
    const now = Date.parse("2026-12-13T10:00:00Z");
    expect(relative("2026-12-13T09:58:00Z", now)).toBe("2 min ago");
    expect(relative("2026-12-13T13:00:00Z", now)).toBe("in 3 h");
    expect(relative("2026-12-10T10:00:00Z", now)).toBe("3 d ago");
    expect(relative("2026-12-13T10:00:20Z", now)).toBe("just now");
  });

  it("counts minutes left and never goes negative", () => {
    const now = Date.parse("2026-12-13T10:00:00Z");
    expect(minutesLeft("2026-12-13T10:30:00Z", now)).toBe(30);
    expect(minutesLeft("2026-12-13T09:00:00Z", now)).toBe(0);
  });

  it("formats distance and percent", () => {
    expect(fmt.metres(42.4)).toBe("42 m");
    expect(fmt.metres(1534)).toBe("1.5 km");
    expect(fmt.percent(72.2)).toBe("72%");
  });
});

describe("averageDescriptor", () => {
  it("averages element-wise", () => {
    const a = new Array(128).fill(0.1);
    const b = new Array(128).fill(0.3);
    const avg = averageDescriptor([a, b]);
    expect(avg).toHaveLength(128);
    expect(avg[0]).toBeCloseTo(0.2);
  });
});
