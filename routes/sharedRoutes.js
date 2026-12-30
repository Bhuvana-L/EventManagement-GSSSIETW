const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const Event = require('../models/Event');
const Certificate = require('../models/Certificate');
const Notification = require('../models/Notification');
const Issue = require('../models/Issue');
const {
  generateEventPosterPDF,
  generateEventRulesPDF,
  generateEventRulesDOCX,
  generateCertificatePDF
} = require('../utils/docGenerators');

// ── PUBLIC QR SCAN PAGE (for mobile camera scan — no token needed) ──
// When a student scans the QR code with their phone camera, this opens in browser
// It shows a landing page directing them to log in and mark attendance
router.get('/qr/:token', async (req, res) => {
  try {
    const event = await Event.findOne({ qrToken: req.params.token.trim() });
    if (!event) {
      return res.send(`
        <div style="font-family:Inter,sans-serif;text-align:center;padding:40px 20px;max-width:400px;margin:auto;">
          <h2 style="color:#C62828;">Invalid QR Code</h2>
          <p style="color:#546E7A;">This QR code is not valid or has expired.</p>
        </div>`);
    }

    const clientUrl = process.env.CLIENT_URL || 'http://localhost:5000';

    res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Attendance — ${event.title}</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet"/>
  <style>
    body { font-family:Inter,sans-serif; background:linear-gradient(135deg,#4A148C,#7B1FA2); min-height:100vh; display:flex; align-items:center; justify-content:center; padding:20px; }
    .card { background:#fff; border-radius:16px; padding:32px 28px; max-width:380px; width:100%; box-shadow:0 20px 50px rgba(0,0,0,0.25); text-align:center; }
    .token-box { background:#EDE7F6; border:2px solid #7B1FA2; border-radius:10px; padding:16px; margin:18px 0; }
    .token { font-size:1.6rem; font-weight:900; color:#4A148C; letter-spacing:4px; word-break:break-all; }
    .btn-primary { background:#7B1FA2; border-color:#7B1FA2; padding:12px 24px; font-weight:700; border-radius:8px; width:100%; font-size:1rem; }
    .event-badge { background:#EDE7F6; color:#4A148C; padding:6px 14px; border-radius:999px; font-size:0.82rem; font-weight:600; display:inline-block; margin-bottom:12px; }
  </style>
</head>
<body>
  <div class="card">
    <div style="font-size:2.5rem; margin-bottom:8px;">📲</div>
    <div class="event-badge">${event.category}</div>
    <h3 style="color:#4A148C; font-weight:800; margin-bottom:4px;">${event.title}</h3>
    <p style="color:#9E9E9E; font-size:0.82rem; margin-bottom:18px;">${event.eventDate} &nbsp;|&nbsp; ${event.startTime} – ${event.endTime}</p>

    ${event.status === 'Cancelled' || event.status === 'Completed' || !event.attendanceActive ? `
      <div style="background:#FFEBEE; border-radius:8px; padding:14px; color:#C62828; font-weight:600; margin-bottom:16px;">
        Attendance is currently closed for this event.
      </div>
    ` : `
      <div class="token-box">
        <div style="font-size:0.75rem; color:#9E9E9E; font-weight:600; margin-bottom:6px; text-transform:uppercase; letter-spacing:1px;">Your QR Token</div>
        <div class="token">${event.qrToken}</div>
      </div>
      <p style="color:#546E7A; font-size:0.85rem; margin-bottom:18px;">
        Copy the token above, then log in to the portal and go to <strong>QR Code Attendance</strong> to mark your presence.
      </p>
      <a href="${clientUrl}" class="btn btn-primary text-white text-decoration-none d-block mb-3">
        Open Portal &amp; Mark Attendance
      </a>
    `}
    <p style="color:#BDBDBD; font-size:0.72rem; margin:0;">GSSSIETW Event Management Portal</p>
  </div>
</body>
</html>`);
  } catch (err) {
    res.status(500).send('<h3>Error loading event</h3>');
  }
});

// Download Automatic Event Poster (PDF)
router.get('/events/:id/poster', protect, async (req, res) => {
  try {
    const event = await Event.findById(req.params.id).populate('venue');
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });
    generateEventPosterPDF(event, event.venue, res);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Download Automatic Event Rules (PDF or DOCX)
router.get('/events/:id/rules', protect, async (req, res) => {
  try {
    const format = (req.query.format || 'pdf').toLowerCase();
    const event = await Event.findById(req.params.id).populate('venue');
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    if (format === 'docx') {
      await generateEventRulesDOCX(event, event.venue, res);
    } else {
      generateEventRulesPDF(event, event.venue, res);
    }
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Download Verified Student Certificate (PDF)
// Download Verified Student Certificate (PDF)
router.get('/certificates/:certId/download', protect, async (req, res) => {
  try {
    const cert = await Certificate.findOne({
      certificateId: req.params.certId
    }).populate('event');

    if (!cert) {
      return res.status(404).json({
        success: false,
        message: 'Certificate not found'
      });
    }

    if (
      req.userRole === 'student' &&
      String(cert.student) !== String(req.user._id)
    ) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized access to certificate'
      });
    }

    await generateCertificatePDF(cert, res);

    } catch (err) {
    console.error('Certificate download error:', err);

    if (res.headersSent || res.writableEnded) {
      return res.destroy(err);
    }

    return res.status(500).json({
      success: false,
      message: err.message
    });
  }
});
// In-App Notifications
router.get('/notifications', protect, async (req, res) => {
  const notifications = await Notification.find({
    recipientId: req.user._id,
    recipientRole: req.userRole
  }).sort({ createdAt: -1 }).limit(30);
  res.json({ success: true, notifications });
});

router.put('/notifications/mark-read', protect, async (req, res) => {
  await Notification.updateMany(
    { recipientId: req.user._id, recipientRole: req.userRole, isRead: false },
    { isRead: true }
  );
  res.json({ success: true });
});

// Issue / Complaint Submission (Teachers & Students)
router.post('/issues', protect, async (req, res) => {
  try {
    if (!['teacher', 'student'].includes(req.userRole)) {
      return res.status(403).json({ success: false, message: 'Only teachers and students submit issues' });
    }
    const { category, subject, description } = req.body;
    const issue = await Issue.create({
      submittedBy: req.user._id,
      submitterRole: req.userRole,
      submitterName: req.user.name || req.user.fullName,
      submitterEmail: req.user.email,
      category: category || 'Other',
      subject,
      description
    });
    res.status(201).json({ success: true, issue });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/my-issues', protect, async (req, res) => {
  const issues = await Issue.find({ submittedBy: req.user._id }).sort({ createdAt: -1 });
  res.json({ success: true, issues });
});

module.exports = router;
