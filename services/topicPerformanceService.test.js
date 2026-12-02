const {
  classifyTopics,
  getPracticeDifficulty,
} = require("./topicPerformanceService");

describe("topic performance classification", () => {
  it("classifies only topics with enough answers at the configured thresholds", () => {
    const stats = [
      { topic: "Weak", accuracy: 0.59, questionsAnswered: 3 },
      { topic: "Too few", accuracy: 0.2, questionsAnswered: 2 },
      { topic: "Strong", accuracy: 0.8, questionsAnswered: 10 },
      { topic: "Middle", accuracy: 0.7, questionsAnswered: 5 },
    ];

    expect(classifyTopics(stats)).toEqual({
      weakTopics: [stats[0]],
      strongTopics: [stats[2]],
    });
  });

  it.each([
    [0.39, "beginner"],
    [0.4, "intermediate"],
    [0.69, "intermediate"],
    [0.7, "advanced"],
  ])("selects %s accuracy as %s practice difficulty", (accuracy, expected) => {
    expect(getPracticeDifficulty(accuracy)).toBe(expected);
  });
});
