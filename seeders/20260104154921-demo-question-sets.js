"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.bulkInsert("lessons", [
      {
        title: "JavaScript Basics",
        description: "Test your fundamental JavaScript knowledge",
        video_url: "https://www.youtube.com/watch?v=W6NZfCO5SIk",
        sort_order: 1,
        status: "published",
        created_at: new Date(),
        updated_at: new Date(),
      },
      {
        title: "Node.js Fundamentals",
        description: "Learn about Node.js core concepts",
        video_url: "https://www.youtube.com/watch?v=TlB_eWDSMt4",
        sort_order: 2,
        status: "published",
        created_at: new Date(),
        updated_at: new Date(),
      },
      {
        title: "SQL Basics",
        description: "Test your database knowledge",
        video_url: null,
        sort_order: 3,
        status: "published",
        created_at: new Date(),
        updated_at: new Date(),
      },
    ]);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete("lessons", null, {});
  },
};
