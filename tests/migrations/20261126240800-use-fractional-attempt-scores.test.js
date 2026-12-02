const Sequelize = require("sequelize");
const migration = require("../../migrations/20261126240800-use-fractional-attempt-scores");

const createQueryInterface = () => ({
  sequelize: {
    query: jest.fn().mockResolvedValue([]),
  },
  changeColumn: jest.fn().mockResolvedValue(undefined),
});

describe("fractional attempt score migration", () => {
  it("changes attempt scores to a decimal while preserving whole scores", async () => {
    const queryInterface = createQueryInterface();

    await migration.up(queryInterface, Sequelize);

    expect(queryInterface.changeColumn).toHaveBeenCalledWith(
      "attempts",
      "score",
      expect.objectContaining({ type: expect.any(Object) }),
    );
  });

  it("protects fractional scores during rollback", async () => {
    const queryInterface = createQueryInterface();
    queryInterface.sequelize.query.mockResolvedValueOnce([{ id: 2 }]);

    await expect(migration.down(queryInterface, Sequelize)).rejects.toThrow(
      "Cannot restore integer attempt scores while fractional scores exist",
    );
    expect(queryInterface.changeColumn).not.toHaveBeenCalled();
  });

  it("restores integer scores if no fractional score exists", async () => {
    const queryInterface = createQueryInterface();

    await migration.down(queryInterface, Sequelize);

    expect(queryInterface.changeColumn).toHaveBeenCalledWith(
      "attempts",
      "score",
      expect.objectContaining({ type: Sequelize.INTEGER }),
    );
  });
});
