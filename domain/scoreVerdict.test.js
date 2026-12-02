const { scoreToVerdict } = require("./scoreVerdict");

describe("score to verdict mapping", () => {
  it.each([
    [0, "incorrect"],
    [39, "incorrect"],
    [40, "partially_correct"],
    [79, "partially_correct"],
    [80, "correct"],
    [100, "correct"],
  ])("maps score %i to %s", (score, verdict) => {
    expect(scoreToVerdict(score)).toBe(verdict);
  });

  it.each([-1, 101, 40.5, "80"])("rejects invalid score %p", (score) => {
    expect(() => scoreToVerdict(score)).toThrow(RangeError);
  });
});
