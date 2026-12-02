const Sequelize = require("sequelize");
const migration = require("../../migrations/20261126230500-rename-question-sets-to-lessons");

const createQueryInterface = () => ({
  sequelize: {
    query: jest.fn().mockResolvedValue([]),
  },
  renameTable: jest.fn().mockResolvedValue(undefined),
  renameColumn: jest.fn().mockResolvedValue(undefined),
  changeColumn: jest.fn().mockResolvedValue(undefined),
});

describe("rename question sets to lessons migration", () => {
  it("renames tables and columns, and maps active lessons to published", async () => {
    const queryInterface = createQueryInterface();

    await migration.up(queryInterface, Sequelize);

    expect(queryInterface.renameTable).toHaveBeenCalledWith(
      "question_sets",
      "lessons",
    );
    expect(queryInterface.renameColumn).toHaveBeenCalledWith(
      "questions",
      "question_set_id",
      "lesson_id",
    );
    expect(queryInterface.renameColumn).toHaveBeenCalledWith(
      "attempts",
      "question_set_id",
      "lesson_id",
    );
    expect(queryInterface.sequelize.query).toHaveBeenCalledWith(
      "UPDATE lessons SET status = 'published' WHERE status = 'active'",
    );
    expect(queryInterface.changeColumn).toHaveBeenLastCalledWith(
      "lessons",
      "status",
      expect.objectContaining({
        type: expect.any(Object),
        allowNull: false,
        defaultValue: "draft",
      }),
    );
  });

  it("maps published back to active before restoring old names", async () => {
    const queryInterface = createQueryInterface();

    await migration.down(queryInterface, Sequelize);

    expect(queryInterface.sequelize.query).toHaveBeenCalledWith(
      "UPDATE lessons SET status = 'active' WHERE status = 'published'",
    );
    expect(queryInterface.renameColumn).toHaveBeenCalledWith(
      "attempts",
      "lesson_id",
      "question_set_id",
    );
    expect(queryInterface.renameColumn).toHaveBeenCalledWith(
      "lessons",
      "video_url",
      "youtube_link",
    );
    expect(queryInterface.renameTable).toHaveBeenCalledWith(
      "lessons",
      "question_sets",
    );
  });
});
