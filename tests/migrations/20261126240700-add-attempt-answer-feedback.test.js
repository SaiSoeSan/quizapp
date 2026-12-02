const Sequelize = require("sequelize");
const migration = require("../../migrations/20261126240700-add-attempt-answer-feedback");

const createQueryInterface = () => ({
  sequelize: {
    query: jest.fn().mockResolvedValue([]),
  },
  addColumn: jest.fn().mockResolvedValue(undefined),
  removeColumn: jest.fn().mockResolvedValue(undefined),
});

describe("add attempt answer feedback migration", () => {
  it("adds nullable feedback to attempt answers", async () => {
    const queryInterface = createQueryInterface();

    await migration.up(queryInterface, Sequelize);

    expect(queryInterface.addColumn).toHaveBeenCalledWith(
      "attempt_answers",
      "feedback",
      expect.objectContaining({ allowNull: true }),
    );
  });

  it("protects persisted feedback during rollback", async () => {
    const queryInterface = createQueryInterface();
    queryInterface.sequelize.query.mockResolvedValueOnce([{ id: 1 }]);

    await expect(migration.down(queryInterface, Sequelize)).rejects.toThrow(
      "Cannot remove attempt answer feedback while saved feedback exists",
    );
    expect(queryInterface.removeColumn).not.toHaveBeenCalled();
  });

  it("removes the column when no feedback has been saved", async () => {
    const queryInterface = createQueryInterface();

    await migration.down(queryInterface, Sequelize);

    expect(queryInterface.removeColumn).toHaveBeenCalledWith(
      "attempt_answers",
      "feedback",
    );
  });
});
