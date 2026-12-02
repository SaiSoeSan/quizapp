"use strict";

const toPlainObject = (value) =>
  value && typeof value.toJSON === "function" ? value.toJSON() : value;

const createLessonRepository = ({ Lesson }) => ({
  async findById(id, { transaction, lock = false } = {}) {
    const lesson = await Lesson.findByPk(id, {
      ...(transaction ? { transaction } : {}),
      ...(lock && transaction ? { lock: transaction.LOCK.UPDATE } : {}),
    });
    return toPlainObject(lesson);
  },
});

module.exports = { createLessonRepository };
