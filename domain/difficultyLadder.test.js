const {
  DIFFICULTY_LADDER,
  getAdjacentDifficulty,
} = require("./difficultyLadder");

describe("difficulty ladder", () => {
  it("moves one step within the ladder", () => {
    expect(getAdjacentDifficulty("beginner", 1)).toBe("intermediate");
    expect(getAdjacentDifficulty("advanced", -1)).toBe("intermediate");
  });

  it("returns null for invalid values and boundary overflow", () => {
    expect(getAdjacentDifficulty("beginner", -1)).toBeNull();
    expect(getAdjacentDifficulty("advanced", 1)).toBeNull();
    expect(getAdjacentDifficulty("expert", 1)).toBeNull();
    expect(getAdjacentDifficulty("beginner", 0.5)).toBeNull();
    expect(DIFFICULTY_LADDER).toEqual([
      "beginner",
      "intermediate",
      "advanced",
    ]);
  });
});
