import bcrypt from 'bcryptjs';
import { timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import Stall from '../models/Stall.js';
import User from '../models/User.js';

const googleClient = new OAuth2Client();

function validBootstrapKey(candidate) {
  const expected = process.env.ADMIN_BOOTSTRAP_KEY;
  if (typeof candidate !== 'string' || !expected) return false;
  const suppliedBuffer = Buffer.from(candidate);
  const expectedBuffer = Buffer.from(expected);
  return expectedBuffer.length >= 32 &&
    suppliedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(suppliedBuffer, expectedBuffer);
}

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    accountType: user.accountType,
    course: user.course,
    staffRole: user.staffRole,
    approvalStatus: user.approvalStatus,
    stall: user.stall ? {
      id: user.stall._id,
      name: user.stall.name,
      building: user.stall.building,
      room: user.stall.room,
      approved: user.stall.approved
    } : null
  };
}

function issueSession(user, res) {
  const token = jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: '12h' });
  return res.json({ token, user: publicUser(user) });
}

function validateProfile({ name, role, accountType, idNumber, course, staffRole, stallName }) {
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) return 'Enter your full name (up to 100 characters).';
  if (!['customer', 'vendor'].includes(role)) return 'Choose customer or vendor access.';
  if (!['student', 'staff'].includes(accountType)) return 'Choose student or staff.';
  if (accountType === 'student' && (
    typeof idNumber !== 'string' || !idNumber.trim() ||
    typeof course !== 'string' || !course.trim()
  )) {
    return 'Student accounts require an ID number and course.';
  }
  if (accountType === 'staff' && (typeof staffRole !== 'string' || !staffRole.trim())) return 'Enter your staff role.';
  if (role === 'vendor' && (typeof stallName !== 'string' || !stallName.trim())) return 'Enter your stall or business name.';
  return null;
}

async function createAccount({ email, name, role, accountType, idNumber, course, staffRole, stallName, passwordHash, bootstrapKey }) {
  const firstAccount = await User.countDocuments() === 0;
  if (firstAccount && !validBootstrapKey(bootstrapKey)) {
    const error = new Error('A valid administrator bootstrap key is required to create the first account.');
    error.status = 403;
    throw error;
  }
  const user = await User.create({
    email,
    name: name.trim(),
    role: firstAccount ? 'admin' : role,
    accountType,
    idNumber: accountType === 'student' ? idNumber.trim() : undefined,
    course: accountType === 'student' ? course.trim() : '',
    staffRole: accountType === 'staff' ? staffRole.trim() : '',
    passwordHash,
    approvalStatus: firstAccount ? 'approved' : 'pending',
    bootstrapAdmin: firstAccount
  });
  if (user.role === 'vendor') {
    let stall;
    try {
      stall = await Stall.create({ name: stallName.trim(), owner: user.name, approved: false });
      user.stall = stall._id;
      await user.save();
    } catch (error) {
      if (stall) await Stall.findByIdAndDelete(stall._id);
      await User.findByIdAndDelete(user._id);
      throw error;
    }
  }
  return user;
}

export async function registrationStatus(req, res) {
  const hasUsers = (await User.countDocuments()) > 0;
  res.json({
    hasUsers,
    bootstrapAvailable: !hasUsers && Boolean(process.env.ADMIN_BOOTSTRAP_KEY),
    registrationEnabled: hasUsers || Boolean(process.env.ADMIN_BOOTSTRAP_KEY)
  });
}

export async function register(req, res) {
  const { email, password, name, role, accountType, idNumber, course, staffRole, stallName, bootstrapKey } = req.body || {};
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ message: 'Enter a valid email address.' });
  }
  const validationError = validateProfile({ name, role, accountType, idNumber, course, staffRole, stallName });
  if (validationError) return res.status(400).json({ message: validationError });
  if (typeof password !== 'string' || password.length < 12) {
    return res.status(400).json({ message: 'Password must be at least 12 characters.' });
  }
  const normalizedEmail = String(email).toLowerCase().trim();
  if (await User.exists({ email: normalizedEmail })) {
    return res.status(409).json({ message: 'An account with this email already exists.' });
  }
  try {
    const user = await createAccount({
      email: normalizedEmail,
      name,
      role,
      accountType,
      idNumber,
      course,
      staffRole,
      stallName,
      bootstrapKey,
      passwordHash: await bcrypt.hash(password, 12)
    });
    if (user.approvalStatus !== 'approved') {
      return res.status(202).json({ pending: true, message: 'Your account is awaiting administrator approval.' });
    }
    return issueSession(await user.populate('stall'), res);
  } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    if (error.code === 11000) {
      return res.status(409).json({ message: 'This email, student ID, or stall name is already in use.' });
    }
    throw error;
  }
}

export async function login(req, res) {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    return res.status(400).json({ message: 'Email and password are required.' });
  }
  const user = await User.findOne({ email: String(email).toLowerCase().trim() })
    .select('+passwordHash')
    .populate('stall');
  if (!user || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ message: 'Email or password is incorrect.' });
  }
  if (user.approvalStatus !== 'approved') {
    return res.status(403).json({
      message: user.approvalStatus === 'pending'
        ? 'Your account is awaiting administrator approval.'
        : 'Your account request was declined. Contact the administrator.'
    });
  }
  return issueSession(user, res);
}

export async function googleLogin(req, res) {
  const { credential, bootstrapKey, ...profile } = req.body || {};
  if (!process.env.GOOGLE_CLIENT_ID) {
    return res.status(503).json({ message: 'Google sign-in is not configured for this deployment.' });
  }
  if (!credential) return res.status(400).json({ message: 'Google credential is required.' });
  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID
    });
    payload = ticket.getPayload();
  } catch {
    return res.status(401).json({ message: 'Google sign-in could not be verified. Please try again.' });
  }
  if (!payload?.email || payload.email_verified !== true) {
    return res.status(401).json({ message: 'A verified Google email address is required.' });
  }

  let user = await User.findOne({ email: payload.email.toLowerCase() }).populate('stall');
  if (!user) {
    const validationError = validateProfile({ ...profile, name: profile.name || payload.name });
    if (validationError) return res.status(400).json({ message: validationError });
    try {
      user = await createAccount({
        ...profile,
        bootstrapKey,
        email: payload.email.toLowerCase(),
        name: profile.name || payload.name
      });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ message: error.message });
      if (error.code === 11000) {
        return res.status(409).json({ message: 'This Google account could not be registered. Please try signing in.' });
      }
      throw error;
    }
  }
  if (user.approvalStatus !== 'approved') {
    return res.status(403).json({
      message: user.approvalStatus === 'pending'
        ? 'Your account is awaiting administrator approval.'
        : 'Your account request was declined. Contact the administrator.'
    });
  }
  return issueSession(await user.populate('stall'), res);
}

export function getCurrentUser(req, res) {
  res.json({ user: publicUser(req.user) });
}

export async function listUsers(req, res) {
  const users = await User.find()
    .select('+idNumber')
    .populate('stall', 'name building room approved')
    .sort({ createdAt: -1 })
    .lean();
  res.json({
    users: users.map((user) => ({
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      accountType: user.accountType,
      idNumber: user.idNumber || '',
      course: user.course || '',
      staffRole: user.staffRole || '',
      approvalStatus: user.approvalStatus,
      stall: user.stall || null
    }))
  });
}

export async function updateUserApproval(req, res) {
  const { approvalStatus } = req.body;
  if (!['approved', 'rejected'].includes(approvalStatus)) {
    return res.status(400).json({ message: 'Approval status must be approved or rejected.' });
  }
  const user = await User.findById(req.params.id).populate('stall');
  if (!user) return res.status(404).json({ message: 'Account not found.' });
  if (user.bootstrapAdmin && approvalStatus !== 'approved') {
    return res.status(400).json({ message: 'The bootstrap administrator account cannot be deactivated.' });
  }
  if (user._id.equals(req.user._id) && approvalStatus !== 'approved') {
    return res.status(400).json({ message: 'You cannot deactivate your own administrator account.' });
  }
  if (user.role === 'admin' && user.approvalStatus === 'approved' && approvalStatus !== 'approved') {
    const admins = await User.countDocuments({ role: 'admin', approvalStatus: 'approved' });
    if (admins < 2) return res.status(400).json({ message: 'At least one approved administrator must remain.' });
  }
  user.approvalStatus = approvalStatus;
  await user.save();
  if (user.stall) {
    user.stall.approved = approvalStatus === 'approved' && user.role === 'vendor';
    await user.stall.save();
  }
  res.json({ user: publicUser(user) });
}

export async function updateUserRole(req, res) {
  const { role } = req.body;
  if (!['customer', 'vendor', 'admin'].includes(role)) {
    return res.status(400).json({ message: 'Choose a valid account role.' });
  }
  if (req.params.id === req.user._id.toString() && role !== 'admin') {
    return res.status(400).json({ message: 'You cannot remove your own administrator access.' });
  }
  const user = await User.findById(req.params.id).populate('stall');
  if (!user) return res.status(404).json({ message: 'Account not found.' });
  if (user.bootstrapAdmin && role !== 'admin') {
    return res.status(400).json({ message: 'The bootstrap administrator role cannot be changed.' });
  }
  if (user.role === 'admin' && role !== 'admin' && user.approvalStatus === 'approved') {
    const admins = await User.countDocuments({ role: 'admin', approvalStatus: 'approved' });
    if (admins < 2) return res.status(400).json({ message: 'At least one approved administrator must remain.' });
  }
  const previousRole = user.role;
  if (role === 'vendor' && !user.stall) {
    const stallName = `${user.name} Stall`.slice(0, 100);
    try {
      user.stall = await Stall.create({ name: stallName, owner: user.name, approved: false });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({ message: 'A stall with this name already exists. Ask the user to update its name.' });
      }
      throw error;
    }
  }
  user.role = role;
  await user.save();
  if (previousRole === 'vendor' && role !== 'vendor' && user.stall) {
    user.stall.approved = false;
    await user.stall.save();
  }
  res.json({ user: publicUser(await user.populate('stall')) });
}
