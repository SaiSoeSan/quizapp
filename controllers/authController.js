const bcrypt = require("bcrypt");
const { validationResult } = require("express-validator");
const authMiddleware = require("../middleware/auth");

const { User } = require("../models");

const serializeUser = (user) => {
  const serialized =
    typeof user.toJSON === "function" ? user.toJSON() : { ...user };
  delete serialized.password;
  return serialized;
};

/**
 * Register a new user
 */

const register = async (req, res) => {
  // Check validation results FIRST
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: errors.array(),
    });
  }

  try {
    const { email, phone, password, firstName, lastName, role } = req.body;

    // Check if user with the same email already exists
    const existingUser = await User.findByEmail(email);
    if (existingUser) {
      return res.status(400).json({ message: "Email already in use" });
    }
    // Hash the password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create a new user
    const newUser = await User.create({
      email,
      phone,
      password: hashedPassword,
      firstName: firstName,
      lastName: lastName,
      role: role || "student",
    });

    const token = authMiddleware.generateToken(newUser.id);

    res.status(201).json({
      success: true,
      message: "User registered successfully",
      user: serializeUser(newUser),
      token: token,
    });
  } catch (error) {
    console.error("Error in registration:", error);
    res.status(500).json({
      success: false,
      message: "Registration failed",
    });
  }
};

/**
 * Login an existing user
 */

const login = async (req, res) => {
  // Check validation results FIRST
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: errors.array(),
    });
  }

  try {
    const { email, password } = req.body;

    // Find user by email
    const user = await User.findByEmail(email);
    if (!user) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid email or password" });
    }

    // Compare passwords
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid email or password" });
    }

    const token = authMiddleware.generateToken(user.id);

    res.status(200).json({
      success: true,
      message: "Login successful",
      user: serializeUser(user),
      token: token,
    });
  } catch (error) {
    console.error("Error in login:", error);
    res.status(500).json({
      success: false,
      message: "Login failed",
    });
  }
};

const getCurrentUser = async (req, res) => {
  return res.status(200).json({
    success: true,
    user: serializeUser(req.user),
  });
};

const updateCurrentUser = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: errors.array(),
    });
  }

  const body = req.body ?? {};
  const updates = {};
  for (const field of ["firstName", "lastName", "phone"]) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      updates[field] = body[field];
    }
  }

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({
      success: false,
      message: "Provide at least one profile field to update",
    });
  }

  try {
    const updatedUser = await req.user.update(updates);
    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      user: serializeUser(updatedUser),
    });
  } catch (error) {
    console.error("Error updating profile:", error);
    return res.status(500).json({
      success: false,
      message: "Profile update failed",
    });
  }
};

module.exports = {
  register,
  login,
  getCurrentUser,
  updateCurrentUser,
};
