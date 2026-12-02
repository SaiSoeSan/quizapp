const Sequelize = require("sequelize");
const migration = require("../../migrations/20261126220000-extend-attempt-history");

const createQueryInterface = () => ({
  sequelize: {
    query: jest.fn().mockResolvedValue([]),
  },
  addColumn: jest.fn().mockResolvedValue(undefined),
  changeColumn: jest.fn().mockResolvedValue(undefined),
  addIndex: jest.fn().mockResolvedValue(undefined),
  removeIndex: jest.fn().mockResolvedValue(undefined),
  removeColumn: jest.fn().mockResolvedValue(undefined),
});

describe("extend attempt history migration", () => {
  it("extends existing tables and checks duplicates before schema changes", async () => {
    const queryInterface = createQueryInterface();

    await migration.up(queryInterface, Sequelize);

    expect(queryInterface.sequelize.query).toHaveBeenCalledTimes(3);
    expect(queryInterface.sequelize.query.mock.calls[0][0]).toContain(
      "HAVING COUNT(*) > 1",
    );
    expect(queryInterface.addColumn).toHaveBeenCalledWith(
      "attempts",
      "total_questions",
      expect.objectContaining({ allowNull: true }),
    );
    expect(queryInterface.addColumn).toHaveBeenCalledWith(
      "attempt_answers",
      "hints_used",
      expect.objectContaining({ defaultValue: 0 }),
    );
    expect(queryInterface.addIndex).toHaveBeenCalledWith(
      "attempt_answers",
      ["attempt_id", "question_id"],
      expect.objectContaining({ unique: true }),
    );
  });

  it("stops without changing schema when duplicate legacy answers exist", async () => {
    const queryInterface = createQueryInterface();
    queryInterface.sequelize.query.mockResolvedValueOnce([
      { attempt_id: 7, question_id: 12, answer_count: 2 },
    ]);

    await expect(migration.up(queryInterface, Sequelize)).rejects.toThrow(
      "duplicate attempt/question answers exist",
    );

    expect(queryInterface.addColumn).not.toHaveBeenCalled();
    expect(queryInterface.addIndex).not.toHaveBeenCalled();
  });
});
