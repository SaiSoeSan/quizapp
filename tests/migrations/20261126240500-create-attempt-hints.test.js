const Sequelize = require("sequelize");
const migration = require("../../migrations/20261126240500-create-attempt-hints");

const createQueryInterface = () => ({
  sequelize: {
    query: jest.fn().mockResolvedValue([]),
  },
  createTable: jest.fn().mockResolvedValue(undefined),
  addIndex: jest.fn().mockResolvedValue(undefined),
  removeIndex: jest.fn().mockResolvedValue(undefined),
  dropTable: jest.fn().mockResolvedValue(undefined),
});

describe("create attempt hints migration", () => {
  it("creates the hint table with one row per attempt and question", async () => {
    const queryInterface = createQueryInterface();

    await migration.up(queryInterface, Sequelize);

    expect(queryInterface.createTable).toHaveBeenCalledWith(
      "attempt_hints",
      expect.objectContaining({
        attempt_id: expect.objectContaining({
          references: { model: "attempts", key: "id" },
        }),
        question_id: expect.objectContaining({
          references: { model: "questions", key: "id" },
        }),
      }),
    );
    expect(queryInterface.addIndex).toHaveBeenCalledWith(
      "attempt_hints",
      ["attempt_id", "question_id"],
      { unique: true, name: "attempt_hints_attempt_question_unique" },
    );
  });

  it("refuses to drop stored hint counts during rollback", async () => {
    const queryInterface = createQueryInterface();
    queryInterface.sequelize.query.mockResolvedValueOnce([{ id: 1 }]);

    await expect(migration.down(queryInterface, Sequelize)).rejects.toThrow(
      "Cannot roll back while attempt hint data exists",
    );
    expect(queryInterface.dropTable).not.toHaveBeenCalled();
  });

  it("drops the new table when rollback is safe", async () => {
    const queryInterface = createQueryInterface();

    await migration.down(queryInterface, Sequelize);

    expect(queryInterface.removeIndex).toHaveBeenCalledWith(
      "attempt_hints",
      "attempt_hints_attempt_question_unique",
    );
    expect(queryInterface.dropTable).toHaveBeenCalledWith("attempt_hints");
  });
});
