import { describe, expect, it } from "vitest";
import { csv } from "./records";

describe("downloaded records", () => {
  it("keeps commas, quotes and new lines inside their own box", () => {
    expect(csv([["Smith, Jones", 'The "old" roof', "1 Hill\nTorquay", 12.5, null]])).toBe(
      '\uFEFF"Smith, Jones","The ""old"" roof","1 Hill\nTorquay",12.5,\r\n'
    );
  });
  it("makes spreadsheet formulas harmless, but leaves real numbers alone", () => {
    expect(csv([['=HYPERLINK("x")', "+44 7700", "@me", -5]])).toBe('\uFEFF"\'=HYPERLINK(""x"")",\'+44 7700,\'@me,-5\r\n');
  });
});
