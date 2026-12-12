import { describe, expect, it } from "vitest";
import { fitWithin, isJpeg, isPhotoKind } from "./photos";

describe("photos", () => {
  it("shrinks to the longest edge and never enlarges", () => {
    expect(fitWithin(4032, 3024, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3024, 4032, 1600)).toEqual({ width: 1200, height: 1600 });
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });
  it("recognises JPEG bytes only", () => {
    expect(isJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(true);
    expect(isJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe(false);
  });
  it("accepts known kinds only", () => {
    expect(isPhotoKind("outdoor")).toBe(true);
    expect(isPhotoKind("selfie")).toBe(false);
  });
});
