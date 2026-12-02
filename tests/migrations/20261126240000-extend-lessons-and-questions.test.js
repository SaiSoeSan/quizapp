const Sequelize = require("sequelize");
const migration = require("../../migrations/20261126240000-extend-lessons-and-questions");

const createQueryInterface = () => ({
  sequelize: {
    query: jest.fn().mockResolvedValue([]),
  },
  addColumn: jest.fn().mockResolvedValue(undefined),
  addConstraint: jest.fn().mockResolvedValue(undefined),
  changeColumn: jest.fn().mockResolvedValue(undefined),
  removeColumn: jest.fn().mockResolvedValue(undefined),
  removeConstraint: jest.fn().mockResolvedValue(undefined),
});

describe("extend lessons and questions migration", () => {
  it("adds fields and backfills existing questions", async () => {
    const queryInterface = createQueryInterface();

    await migration.up(queryInterface, Sequelize);

    expect(queryInterface.addColumn).toHaveBeenCalledWith(
      "lessons",
      "default_difficulty",
      expect.objectContaining({ allowNull: true }),
    );
    expect(queryInterface.addConstraint).toHaveBeenCalledWith(
      "lessons",
      expect.objectContaining({
        name: "lessons_created_by_fk",
        type: "foreign key",
      }),
    );
    expect(queryInterface.sequelize.query).toHaveBeenCalledWith(
      "UPDATE questions SET question_type = 'multiple_choice', source = 'manual', position = id",
    );
    expect(queryInterface.changeColumn).toHaveBeenLastCalledWith(
      "questions",
      "position",
      expect.objectContaining({ allowNull: false }),
    );
  });

  it("does not discard legacy true/false questions", async () => {
    const queryInterface = createQueryInterface();
    queryInterface.sequelize.query.mockResolvedValueOnce([{ id: 8 }]);

    await expect(migration.up(queryInterface, Sequelize)).rejects.toThrow(
      "Cannot remove true_false question types",
    );
    expect(queryInterface.addColumn).not.toHaveBeenCalled();
  });

  it("refuses rollback while free-text questions would lose their type", async () => {
    const queryInterface = createQueryInterface();
    queryInterface.sequelize.query.mockResolvedValueOnce([{ id: 12 }]);

    await expect(migration.down(queryInterface, Sequelize)).rejects.toThrow(
      "Cannot roll back while free_text questions exist",
    );
    expect(queryInterface.removeColumn).not.toHaveBeenCalled();
  });

  it("refuses rollback while added lesson or question fields contain data", async () => {
    const queryInterface = createQueryInterface();
    queryInterface.sequelize.query
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 1 }]);

    await expect(migration.down(queryInterface, Sequelize)).rejects.toThrow(
      "Cannot roll back while extended lesson or question data exists",
    );
    expect(queryInterface.removeColumn).not.toHaveBeenCalled();
  });

  it("removes the added schema when rollback is safe", async () => {
    const queryInterface = createQueryInterface();

    await migration.down(queryInterface, Sequelize);

    expect(queryInterface.removeConstraint).toHaveBeenCalledWith(
      "lessons",
      "lessons_created_by_fk",
    );
    expect(queryInterface.removeColumn).toHaveBeenCalledWith(
      "questions",
      "reference_answer",
    );
    expect(queryInterface.removeColumn).toHaveBeenCalledWith(
      "lessons",
      "topic",
    );
  });
});
