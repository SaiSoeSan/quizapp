const jwt = require("jsonwebtoken");
const { User } = require("../models");

/**
 * Generate JWT token
 */
const generateToken = (userId) => {
  return jwt.sign({ userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });
};

const roleLabels = { admin: "Admins", student: "Students" };

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }
    const token = authHeader.split(" ")[1];
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findByPk(decoded.userId);
      if (!user) {
        return res.status(401).json({
          success: false,
          message: "Invalid token. User not found.",
        });
      }
      req.user = user;
      next();
    } catch (err) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token",
      });
    }
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

const requireRole = (role) => {
  const roleLabel = roleLabels[role] || role;
  const message = roleLabels[role]
    ? `Forbidden. ${roleLabel} only.`
    : `Forbidden. ${roleLabel} role required.`;

  return (req, res, next) => {
    if (req.user && req.user.role === role) {
      return next();
    }

    return res.status(403).json({
      success: false,
      message,
    });
  };
};

const adminOnly = requireRole("admin");
const studentOnly = requireRole("student");

module.exports = {
  generateToken,
  authenticate,
  requireRole,
  adminOnly,
  studentOnly,
};
