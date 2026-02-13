const mongoose = require("mongoose");
const User = require("../models/User");
const jwt = require("jsonwebtoken");
const bcryptjs = require("bcryptjs");

const getJwtSecret = () => process.env.JWT_SECRET || "your-secret-key";

const generateToken = (id, role) => {
  return jwt.sign({ id, role }, getJwtSecret(), {
    expiresIn: "7d",
  });
};

const ensureDBConnected = (res) => {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({
      message:
        "Database is temporarily unavailable. Please verify MONGO_URI and ensure your IP is whitelisted in MongoDB Atlas Network Access.",
    });
    return false;
  }
  return true;
};

const normalizeWardId = (wardId) => {
  if (wardId === "central" || wardId === 0 || wardId === "0") {
    return { numericWardId: 0, wardName: "Central Officer (All Delhi)" };
  }
  const parsed = parseInt(wardId, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return null;
  }
  return { numericWardId: parsed, wardName: `Ward ${parsed}` };
};

// Authority Sign Up
exports.authoritySignUp = async (req, res) => {
  if (!ensureDBConnected(res)) return;

  try {
    const { authorityId, name, email, wardId, password } = req.body;

    if (!authorityId || !name || !email || wardId === undefined || wardId === "" || !password) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const wardInfo = normalizeWardId(wardId);
    if (!wardInfo) {
      return res.status(400).json({ message: "Please select a valid ward" });
    }

    const normalizedAuthorityId = authorityId.trim().toUpperCase();
    const normalizedEmail = email.trim().toLowerCase();

    const existingAuthority = await User.AuthorityUser.findOne({
      authorityId: normalizedAuthorityId,
    });
    if (existingAuthority) {
      return res.status(400).json({ message: "Authority ID already exists" });
    }

    const existingEmail = await User.AuthorityUser.findOne({ email: normalizedEmail });
    if (existingEmail) {
      return res.status(400).json({ message: "Email already registered" });
    }

    const hashedPassword = await bcryptjs.hash(password, 10);

    const newAuthority = new User.AuthorityUser({
      authorityId: normalizedAuthorityId,
      name: name.trim(),
      email: normalizedEmail,
      wardId: wardInfo.numericWardId,
      wardName: wardInfo.wardName,
      password: hashedPassword,
      role: "authority",
    });

    await newAuthority.save();

    const token = generateToken(newAuthority._id, "authority");

    res.status(201).json({
      message: "Authority account created successfully",
      token,
      user: {
        id: newAuthority._id,
        authorityId: newAuthority.authorityId,
        name: newAuthority.name,
        email: newAuthority.email,
        wardId: newAuthority.wardId,
        wardName: newAuthority.wardName,
        role: "authority",
      },
    });
  } catch (error) {
    console.error("Authority signup error:", error);
    res.status(500).json({ message: "Error creating authority account", error: error.message });
  }
};

// Authority Sign In (accepts Authority ID or Email)
exports.authoritySignIn = async (req, res) => {
  if (!ensureDBConnected(res)) return;

  try {
    const { authorityId, email, password } = req.body;
    const identifier = (authorityId || email || "").trim();

    if (!identifier || !password) {
      return res.status(400).json({ message: "Authority ID (or email) and password are required" });
    }

    const query = identifier.includes("@")
      ? { email: identifier.toLowerCase() }
      : { authorityId: identifier.toUpperCase() };

    const authority = await User.AuthorityUser.findOne(query);
    if (!authority) {
      return res.status(401).json({ message: "Invalid Authority ID or password" });
    }

    const isPasswordValid = await bcryptjs.compare(password, authority.password);
    if (!isPasswordValid) {
      return res.status(401).json({ message: "Invalid Authority ID or password" });
    }

    authority.metadata = authority.metadata || {};
    authority.metadata.lastLogin = new Date();
    authority.metadata.loginCount = (authority.metadata.loginCount || 0) + 1;
    await authority.save();

    const token = generateToken(authority._id, "authority");

    res.status(200).json({
      message: "Sign in successful",
      token,
      user: {
        id: authority._id,
        authorityId: authority.authorityId,
        name: authority.name,
        email: authority.email,
        wardId: authority.wardId,
        wardName: authority.wardName,
        role: "authority",
      },
    });
  } catch (error) {
    console.error("Authority signin error:", error);
    res.status(500).json({ message: "Error signing in", error: error.message });
  }
};

// Verify Authority Token
exports.verifyAuthorityToken = async (req, res) => {
  if (!ensureDBConnected(res)) return;

  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) {
      return res.status(401).json({ message: "No token provided" });
    }

    const decoded = jwt.verify(token, getJwtSecret());
    if (decoded.role !== "authority") {
      return res.status(401).json({ message: "Invalid token role" });
    }

    const authority = await User.AuthorityUser.findById(decoded.id).select("-password");
    if (!authority) {
      return res.status(404).json({ message: "Authority not found" });
    }

    res.status(200).json({
      valid: true,
      user: {
        id: authority._id,
        authorityId: authority.authorityId,
        name: authority.name,
        email: authority.email,
        wardId: authority.wardId,
        wardName: authority.wardName,
        role: "authority",
      },
    });
  } catch (error) {
    console.error("Token verification error:", error.message);
    res.status(401).json({ message: "Invalid or expired token", error: error.message });
  }
};
