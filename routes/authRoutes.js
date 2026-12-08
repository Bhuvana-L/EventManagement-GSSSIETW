const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const Admin   = require('../models/Admin');
const Teacher = require('../models/Teacher');
const Student = require('../models/Student');
const { protect } = require('../middleware/auth');
const { sendEmail } = require('../utils/emailService');

const generateToken = (id, role) => {
  return jwt.sign(
    { id, role },
    process.env.JWT_SECRET || 'gsssietw_super_secret_jwt_key_2026',
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

// ── UNIFIED LOGIN ────────────────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { email, password, role } = req.body;
    if (!email || !password || !role)
      return res.status(400).json({ success: false, message: 'Email, password, and role are required.' });

    let user;
    if (role === 'admin') {
      user = await Admin.findOne({ email: email.toLowerCase() });
    } else if (role === 'teacher') {
      user = await Teacher.findOne({ email: email.toLowerCase() });
      if (user && !user.isActive)
        return res.status(403).json({ success: false, message: 'Your account has been deactivated. Contact Admin.' });
    } else if (role === 'student') {
      user = await Student.findOne({ email: email.toLowerCase() });
      if (user && !user.isActive)
        return res.status(403).json({ success: false, message: 'Your account has been suspended. Contact Admin.' });
      if (user && !user.isVerified)
        return res.status(403).json({ success: false, message: 'Please verify your email before logging in.', needsVerification: true });
    } else {
      return res.status(400).json({ success: false, message: 'Invalid role.' });
    }

    if (!user || !(await user.comparePassword(password)))
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });

    const token = generateToken(user._id, role);
    const userObj = user.toObject();
    delete userObj.password;
    res.json({ success: true, token, role, user: userObj });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── STUDENT SELF-REGISTRATION ────────────────────────────────────
router.post('/student/register', async (req, res) => {
  try {
    const { fullName, usn, email, department, semester, phone, password, confirmPassword } = req.body;

    if (!fullName || !usn || !email || !department || !semester || !phone || !password)
      return res.status(400).json({ success: false, message: 'All fields are required.' });
    if (password !== confirmPassword)
      return res.status(400).json({ success: false, message: 'Passwords do not match.' });
    if (await Student.findOne({ usn: usn.toUpperCase() }))
      return res.status(400).json({ success: false, message: 'A student with this USN already exists.' });
    if (await Student.findOne({ email: email.toLowerCase() }))
      return res.status(400).json({ success: false, message: 'This email is already registered.' });

    const verificationToken = crypto.randomBytes(20).toString('hex');
    const student = await Student.create({
      fullName, usn: usn.toUpperCase(), email: email.toLowerCase(),
      department, semester: Number(semester), phone, password,
      isVerified: false, verificationToken
    });

    const verifyUrl = `${process.env.CLIENT_URL || 'http://localhost:5000'}/api/auth/verify-email/${verificationToken}`;

    await sendEmail({
      to: student.email,
      subject: 'Verify Your Email — GSSSIETW Event Portal',
      html: `
        <div style="font-family:Inter,sans-serif;max-width:520px;margin:auto;border:1px solid #E8D5F5;border-radius:12px;overflow:hidden;">
          <div style="background:#4A148C;padding:24px 28px;">
            <h2 style="color:#FFD54F;margin:0;">GSSSIETW Event Portal</h2>
            <p style="color:#CE93D8;margin:4px 0 0;font-size:0.85rem;">Email Verification</p>
          </div>
          <div style="padding:28px;">
            <p>Dear <strong>${student.fullName}</strong> (${student.usn}),</p>
            <p>Welcome! Click the button below to verify your email and activate your account:</p>
            <div style="text-align:center;margin:24px 0;">
              <a href="${verifyUrl}" style="background:#7B1FA2;color:#fff;padding:12px 32px;border-radius:8px;text-decoration:none;font-weight:700;">
                Verify My Email
              </a>
            </div>
            <p style="color:#9E9E9E;font-size:0.82rem;">Or copy this link: <a href="${verifyUrl}">${verifyUrl}</a></p>
          </div>
          <div style="background:#F3E5F5;padding:12px 28px;font-size:0.75rem;color:#9E9E9E;">
            GSSSIETW — Institute of Engineering and Technology for Women, Mysuru
          </div>
        </div>
      `
    });

    res.status(201).json({
      success: true,
      message: 'Registration successful! A verification link has been sent to your email.'
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── EMAIL VERIFICATION ───────────────────────────────────────────
router.get('/verify-email/:token', async (req, res) => {
  try {
    const student = await Student.findOne({ verificationToken: req.params.token });
    if (!student)
      return res.status(400).send('<h3 style="font-family:sans-serif;color:red;">Invalid or expired verification link.</h3>');

    student.isVerified = true;
    student.verificationToken = undefined;
    await student.save();

    res.send(`
      <div style="font-family:sans-serif;text-align:center;margin-top:80px;">
        <h2 style="color:#4A148C;">✅ Email Verified Successfully!</h2>
        <p>Your GSSSIETW account (<strong>${student.usn}</strong>) is now active.</p>
        <a href="/" style="display:inline-block;margin-top:16px;padding:12px 28px;background:#7B1FA2;color:#fff;text-decoration:none;border-radius:8px;font-weight:700;">
          Go to Login
        </a>
      </div>
    `);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── FORGOT PASSWORD — Send 6-digit OTP ──────────────────────────
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email)
      return res.status(400).json({ success: false, message: 'Email is required.' });

    const student = await Student.findOne({ email: email.toLowerCase() });
    if (!student)
      return res.status(404).json({ success: false, message: 'No student account found with that email.' });

    // 6-digit OTP, valid for 10 minutes
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    student.resetPasswordToken   = otp;
    student.resetPasswordExpires = Date.now() + 10 * 60 * 1000;
    await student.save();

    await sendEmail({
      to: student.email,
      subject: 'Password Reset OTP — GSSSIETW Event Portal',
      html: `
        <div style="font-family:Inter,sans-serif;max-width:520px;margin:auto;border:1px solid #E8D5F5;border-radius:12px;overflow:hidden;">
          <div style="background:#4A148C;padding:24px 28px;">
            <h2 style="color:#FFD54F;margin:0;">GSSSIETW Event Portal</h2>
            <p style="color:#CE93D8;margin:4px 0 0;font-size:0.85rem;">Password Reset OTP</p>
          </div>
          <div style="padding:28px;">
            <p>Dear <strong>${student.fullName}</strong> (${student.usn}),</p>
            <p>Use the OTP below to reset your password. It expires in <strong>10 minutes</strong>.</p>
            <div style="background:#EDE7F6;border:2px solid #7B1FA2;border-radius:12px;padding:28px;text-align:center;margin:24px 0;">
              <div style="font-size:0.78rem;color:#7B1FA2;font-weight:700;letter-spacing:2px;margin-bottom:10px;">YOUR ONE-TIME PASSWORD (OTP)</div>
              <div style="font-size:3rem;font-weight:900;color:#4A148C;letter-spacing:12px;">${otp}</div>
            </div>
            <p>Enter this OTP in the <strong>Forgot Password</strong> form on the login page along with your new password.</p>
            <p style="color:#9E9E9E;font-size:0.82rem;">If you did not request this, ignore this email.</p>
          </div>
          <div style="background:#F3E5F5;padding:12px 28px;font-size:0.75rem;color:#9E9E9E;">
            GSSSIETW — Institute of Engineering and Technology for Women, Mysuru
          </div>
        </div>
      `
    });

    res.json({
      success: true,
      message: `A 6-digit OTP has been sent to ${student.email}. It expires in 10 minutes.`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── RESET PASSWORD WITH OTP ──────────────────────────────────────
router.post('/reset-password', async (req, res) => {
  try {
    const { token, newPassword } = req.body;
    if (!token || !newPassword)
      return res.status(400).json({ success: false, message: 'OTP and new password are required.' });

    const student = await Student.findOne({
      resetPasswordToken:   token,
      resetPasswordExpires: { $gt: Date.now() }
    });
    if (!student)
      return res.status(400).json({ success: false, message: 'Invalid or expired OTP. Please request a new one.' });

    student.password             = newPassword;
    student.resetPasswordToken   = undefined;
    student.resetPasswordExpires = undefined;
    await student.save();

    res.json({ success: true, message: 'Password updated successfully! You can now log in.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── CURRENT USER ─────────────────────────────────────────────────
router.get('/me', protect, async (req, res) => {
  res.json({ success: true, role: req.userRole, user: req.user });
});

// ── UPDATE STUDENT PROFILE ───────────────────────────────────────
router.put('/student/profile', protect, async (req, res) => {
  try {
    if (req.userRole !== 'student')
      return res.status(403).json({ success: false, message: 'Only students can update this profile.' });

    const { fullName, department, semester, phone } = req.body;
    const student = await Student.findByIdAndUpdate(
      req.user._id,
      { fullName, department, semester, phone },
      { new: true }
    ).select('-password');
    res.json({ success: true, user: student });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
