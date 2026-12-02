const Sequelize = require("sequelize");
const migration = require("../../migrations/20261126240600-add-option-position");

const createQueryInterface = () => ({
  sequelize: {
    query: jest.fn().mockResolvedValue([]),
  },
  addColumn: jest.fn().mockResolvedValue(undefined),
  addIndex: jest.fn().mockResolvedValue(undefined),
  removeIndex: jest.fn().mockResolvedValue(undefined),
  removeColumn: jest.fn().mockResolvedValue(undefined),
});

describe("add option position migration", () => {
  it("adds a position field and an ordering index", async () => {
    const queryInterface = createQueryInterface();

    await migration.up(queryInterface, Sequelize);

    expect(queryInterface.addColumn).toHaveBeenCalledWith(
      "options",
      "position",
      expect.objectContaining({ allowNull: false, defaultValue: 0 }),
    );
    expect(queryInterface.addIndex).toHaveBeenCalledWith(
      "options",
      ["question_id", "position"],
      { name: "options_question_position_idx" },
    );
  });

  it("refuses rollback when custom option order exists", async () => {
    const queryInterface = createQueryInterface();
    queryInterface.sequelize.query.mockResolvedValueOnce([{ id: 1 }]);

    await expect(migration.down(queryInterface, Sequelize)).rejects.toThrow(
      "Cannot remove option positions while ordered option data exists",
    );
    expect(queryInterface.removeColumn).not.toHaveBeenCalled();
  });

  it("removes the column when rollback is safe", async () => {
    const queryInterface = createQueryInterface();

    await migration.down(queryInterface, Sequelize);

    expect(queryInterface.removeIndex).toHaveBeenCalledWith(
      "options",
      "options_question_position_idx",
    );
    expect(queryInterface.removeColumn).toHaveBeenCalledWith(
      "options",
      "position",
    );
  });
});
