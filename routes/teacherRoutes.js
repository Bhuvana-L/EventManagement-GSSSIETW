const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const QRCode = require('qrcode');
const { protect, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');
const Venue = require('../models/Venue');
const VenueBooking = require('../models/VenueBooking');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const Attendance = require('../models/Attendance');
const Feedback = require('../models/Feedback');
const { checkVenueConflict } = require('../utils/venueHelper');
const { sendEmail } = require('../utils/emailService');
const { createNotification } = require('../utils/notify');
const { generateFeedbackReportPDF } = require('../utils/docGenerators');
const { isEventStartReached } = require('../utils/eventTime');

router.use(protect, authorize('teacher'));

// Teacher Dashboard Overview
router.get('/overview', async (req, res) => {
  try {
    const teacherId = req.user._id;
    const myEvents = await Event.find({ createdBy: teacherId });
    const eventIds = myEvents.map(e => e._id);
    const today = new Date().toISOString().split('T')[0];

    const [totalRegistrations, totalShortlisted, totalAttendance] = await Promise.all([
      Registration.countDocuments({ event: { $in: eventIds } }),
      Registration.countDocuments({ event: { $in: eventIds }, status: { $in: ['Shortlisted', 'Accepted'] } }),
      Attendance.countDocuments({ event: { $in: eventIds }, status: 'Present' })
    ]);

    res.json({
      success: true,
      stats: {
        totalEvents: myEvents.length,
        upcomingEvents: myEvents.filter(e => e.eventDate >= today && e.status !== 'Cancelled' && e.status !== 'Completed').length,
        completedEvents: myEvents.filter(e => e.status === 'Completed').length,
        totalRegistrations,
        totalShortlisted,
        totalAttendance
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ================= VENUE BOOKING & REAL-TIME AVAILABILITY =================
router.get('/venues', async (req, res) => {
  const venues = await Venue.find({ isAvailable: true }).sort({ name: 1 });
  res.json({ success: true, venues });
});

// Real-time availability check for a specific date & time window
router.post('/venues/check-availability', async (req, res) => {
  try {
    const { bookingDate, startTime, endTime } = req.body;
    if (!bookingDate || !startTime || !endTime) {
      return res.status(400).json({ success: false, message: 'Date, start time, and end time are required' });
    }

    const venues = await Venue.find({ isAvailable: true });
    const results = await Promise.all(venues.map(async (v) => {
      const check = await checkVenueConflict({ venueId: v._id, bookingDate, startTime, endTime });
      return {
        venue: v,
        isAvailable: !check.conflict,
        conflictReason: check.reason || null,
        conflictingSlots: check.conflicts || []
      };
    }));

    res.json({ success: true, results });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Calendar bookings feed
router.get('/bookings', async (req, res) => {
  const bookings = await VenueBooking.find({ status: { $in: ['Pending', 'Approved'] } })
    .populate('venue', 'name code location capacity')
    .populate('teacher', 'name department')
    .populate('event', 'title');
  res.json({ success: true, bookings });
});

// Create Venue Booking
router.post('/bookings', async (req, res) => {
  try {
    const { venueId, bookingDate, startTime, endTime, purpose } = req.body;
    const venue = await Venue.findById(venueId);
    if (!venue || !venue.isAvailable) {
      return res.status(404).json({ success: false, message: 'Venue not found or inactive' });
    }

    const check = await checkVenueConflict({ venueId, bookingDate, startTime, endTime });
    if (check.conflict) {
      return res.status(409).json({ success: false, message: check.reason, conflicts: check.conflicts });
    }

    const booking = await VenueBooking.create({
      venue: venueId,
      teacher: req.user._id,
      bookingDate,
      startTime,
      endTime,
      purpose,
      status: venue.requiresApproval ? 'Pending' : 'Approved'
    });

    res.status(201).json({ success: true, booking });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ================= EVENT CREATION & MANAGEMENT =================
router.get('/events', async (req, res) => {
  try {
    const events = await Event.find({ createdBy: req.user._id })
      .populate('venue', 'name location capacity')
      .sort({ createdAt: -1 });
    res.json({ success: true, events });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/events', upload.single('banner'), async (req, res) => {
  try {
    const {
  title, description, category, department, eventDate, startTime, endTime,
  venueId, organizerName, facultyCoordinator, coordinatorName, coordinatorPhone,
  registrationStartDate, registrationDeadline,
  maxParticipants, minParticipants,
  teamEvent, teamMinSize, teamMaxSize,
  eligibilityCriteria, rules,
  reportingTime, codeOfConduct, contactInfo, whatsappLink, status,
  requiresShortlisting
} = req.body;
const isNonCompetitive = ['Guest Lecture', 'Bootcamp', 'Workshop', 'Seminar'].includes(category);
    // Verify venue availability & automatically reserve venue if no booking exists yet
    const check = await checkVenueConflict({ venueId, bookingDate: eventDate, startTime, endTime });
    if (check.conflict) {
      return res.status(409).json({ success: false, message: `Venue Conflict: ${check.reason}` });
    }

    const qrToken = `GSSS-EVT-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const qrPayload = `${process.env.CLIENT_URL || 'http://localhost:5000'}/api/shared/qr/${qrToken}`;
    const qrCodeDataUrl = await QRCode.toDataURL(qrPayload, { width: 300, margin: 2 });

    const booking = await VenueBooking.create({
      venue: venueId,
      teacher: req.user._id,
      bookingDate: eventDate,
      startTime,
      endTime,
      purpose: `Event: ${title}`,
      status: 'Approved'
    });

    const event = await Event.create({
      title, description,
      category: category || 'Technical',
requiresShortlisting: requiresShortlisting === 'true' || requiresShortlisting === true,
department: department || req.user.department,
      department: department || req.user.department,
      eventDate, startTime, endTime,
      venue: venueId,
      venueBooking: booking._id,
      createdBy: req.user._id,
      organizerName: organizerName || req.user.name,
      facultyCoordinator: facultyCoordinator || req.user.name,
      coordinatorName: coordinatorName || '',      
      coordinatorPhone: coordinatorPhone || '',
      registrationStartDate, registrationDeadline,
      maxParticipants: Number(maxParticipants),
minParticipants: Number(minParticipants) || 1,
teamEvent: teamEvent === 'true' || teamEvent === true,
teamMinSize: Number(teamMinSize) || 1,
teamMaxSize: Number(teamMaxSize) || 1,
      eligibilityCriteria,
      rules,
      reportingTime: reportingTime || '15 minutes prior to start',
      codeOfConduct: codeOfConduct || 'Carry valid college ID card. Maintain discipline.',
      contactInfo,
      whatsappLink: whatsappLink || '',
      bannerUrl: req.file ? `/uploads/${req.file.filename}` : '',
      status: status || 'Published',
      qrToken, qrCodeDataUrl,
      registrationFormFields: (() => {
        try {
          const raw = req.body.registrationFormFieldsJson;
          return raw ? JSON.parse(raw) : [];
        } catch (_) { return []; }
      })()
    });

    booking.event = event._id;
    await booking.save();

    res.status(201).json({ success: true, event });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Edit Event & Rules
router.put('/events/:id', async (req, res) => {
  try {
    const event = await Event.findOne({ _id: req.params.id, createdBy: req.user._id });
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    // Prevent manual attendance before the scheduled event start
if (!isEventStartReached(event)) {
  return res.status(400).json({
    success: false,
    message: `Attendance will be available from ${event.startTime} on ${event.eventDate}.`
  });
}

    const updatableFields = [
  'title', 'description', 'category', 'requiresShortlisting',
  'department', 'eventDate', 'startTime', 'endTime',
  'organizerName', 'facultyCoordinator', 'coordinatorName', 'coordinatorPhone',
  'registrationStartDate', 'registrationDeadline',
  'maxParticipants', 'minParticipants', 'teamEvent', 'teamMinSize', 'teamMaxSize',
  'eligibilityCriteria', 'rules', 'reportingTime', 'codeOfConduct',
  'contactInfo', 'whatsappLink', 'status', 'attendanceActive'
];

    updatableFields.forEach(field => {
      if (req.body[field] !== undefined) event[field] = req.body[field];
    });

    if (req.body.status === 'Completed') {
      event.feedbackEnabled = true;
      event.attendanceActive = false;
    }

    await event.save();

    // If marked Completed, send feedback email & notifications to present participants
    if (req.body.status === 'Completed') {
      const presentRecords = await Attendance.find({ event: event._id, status: 'Present' }).populate('student');
      const portalUrl = process.env.CLIENT_URL || 'http://localhost:5000';
      const certificateNotAllowed = ['Guest Lecture', 'Bootcamp'].includes(event.category);   
      for (const rec of presentRecords) {
        if (rec.student) {
          const notificationMessage = certificateNotAllowed
  ? `You attended "${event.title}". Please submit your feedback about the event on the portal.`
  : `You attended "${event.title}". Submit your feedback now to unlock your participation certificate!`;

const emailSubject = certificateNotAllowed
  ? `Submit Your Feedback — ${event.title}`
  : `Action Required: Submit Feedback to Get Your Certificate — ${event.title}`;

const emailContent = certificateNotAllowed
  ? `
      <p style="color:#37474F;">Thank you for attending <strong>${event.title}</strong>!</p>
      <p style="color:#37474F;">We would appreciate your feedback. Please log in to the GSSSIETW Event Portal and share your experience.</p>
    `
  : `
      <p style="color:#37474F;">Thank you for attending <strong>${event.title}</strong>!</p>
      <p style="color:#37474F;">Your participation certificate is ready to be generated. To unlock it, please submit your event feedback on the portal.</p>
      <div style="background:#FFF8E1;border:1px solid #FFE082;border-radius:8px;padding:14px;margin:18px 0;">
        <div style="font-weight:700;color:#E65100;margin-bottom:6px;">Steps to get your certificate:</div>
        <ol style="color:#37474F;margin:0;padding-left:18px;line-height:1.9;">
          <li>Log in to the GSSSIETW Event Portal</li>
          <li>Go to <strong>Feedback &amp; Certificates</strong></li>
          <li>Submit feedback for <strong>${event.title}</strong></li>
          <li>Your certificate will be instantly generated</li>
        </ol>
      </div>
    `;

await createNotification({
  recipientId: rec.student._id,
  recipientRole: 'student',
  title: `Submit Feedback — ${event.title}`,
  message: notificationMessage,
  type: 'warning'
});

await sendEmail({
  to: rec.student.email,
  subject: emailSubject,
  html: `
    <div style="font-family:Inter,sans-serif;max-width:560px;margin:auto;border:1px solid #E8D5F5;border-radius:12px;overflow:hidden;">
      <div style="background:#4A148C;padding:22px 28px;">
        <h2 style="color:#FFD54F;margin:0;font-size:1.2rem;">GSSSIETW Event Portal</h2>
        <p style="color:#CE93D8;margin:4px 0 0;font-size:0.82rem;">
          ${certificateNotAllowed ? 'Feedback Reminder' : 'Certificate Unlock — Action Required'}
        </p>
      </div>
      <div style="padding:26px;">
        <p style="color:#212121;">Dear <strong>${rec.student.fullName}</strong> (${rec.student.usn}),</p>
        ${emailContent}
        <div style="text-align:center;margin:20px 0;">
          <a href="${portalUrl}" style="background:#7B1FA2;color:#fff;padding:12px 32px;border-radius:8px;text-decoration:none;font-weight:700;font-size:1rem;">
            Open Portal &amp; Submit Feedback
          </a>
        </div>
        <p style="color:#9E9E9E;font-size:0.8rem;">This link takes you to ${portalUrl} — log in with your student credentials.</p>
      </div>
      <div style="background:#F3E5F5;padding:12px 28px;font-size:0.75rem;color:#9E9E9E;">
        GSSSIETW — Institute of Engineering and Technology for Women, Mysuru
      </div>
    </div>`
});
        }
      }
    }

    // If Cancelled, release venue booking & notify registered students
    if (req.body.status === 'Cancelled' && event.venueBooking) {
      await VenueBooking.findByIdAndUpdate(event.venueBooking, { status: 'Cancelled' });
      const regs = await Registration.find({ event: event._id }).populate('student');
      for (const r of regs) {
        if (r.student) {
          await createNotification({
            recipientId: r.student._id,
            recipientRole: 'student',
            title: `Event Cancelled: ${event.title}`,
            message: `We regret to inform you that ${event.title} scheduled on ${event.eventDate} has been cancelled.`,
            type: 'danger'
          });
        }
      }
    }

    res.json({ success: true, event });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ================= PARTICIPANT & SHORTLISTING MANAGEMENT =================

router.get('/events/:id/registrations', async (req, res) => {
  try {
    const event = await Event.findOne({
      _id: req.params.id,
      createdBy: req.user._id
    });

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    const registrations = await Registration.find({
      event: event._id
    })
      .populate('student', 'fullName usn department semester email phone')
      .sort({ createdAt: 1 });

    res.json({
      success: true,
      event: {
        _id: event._id,
        requiresShortlisting: event.requiresShortlisting,
        shortlistingFinalized: event.shortlistingFinalized
      },
      registrations
    });

  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});


// ================= ATTENDANCE MANAGEMENT =================
router.get('/events/:id/attendance', async (req, res) => {
  try {
    const event = await Event.findOne({ _id: req.params.id, createdBy: req.user._id });
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const eligibleRegs = await Registration.find({
      event: event._id,
      status: { $in: ['Shortlisted', 'Accepted'] }
    }).populate('student', 'fullName usn department semester email');

    const attendanceDocs = await Attendance.find({ event: event._id });
    const attMap = {};
    attendanceDocs.forEach(a => { attMap[String(a.student)] = a; });

    const list = eligibleRegs.map(r => ({
      student: r.student,
      registrationStatus: r.status,
      attendance: attMap[String(r.student._id)] || null
    }));

    res.json({ success: true, event, list });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Manual Attendance Marking & Audit Logging
router.post('/events/:id/attendance/manual', async (req, res) => {
  try {
    const { studentId, usn, status, reason } = req.body;
    const event = await Event.findOne({ _id: req.params.id, createdBy: req.user._id });
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    // Resolve student — either by ID or by USN (for team members)
    let resolvedStudentId = studentId;
    if (!resolvedStudentId && usn) {
      const Student = require('../models/Student');
      const memberStudent = await Student.findOne({ usn: usn.toUpperCase() });
      if (!memberStudent) return res.status(404).json({ success: false, message: `No student found with USN ${usn}` });
      resolvedStudentId = memberStudent._id;
    }
    if (!resolvedStudentId) return res.status(400).json({ success: false, message: 'studentId or usn required' });

    // For team members, check they belong to a shortlisted registration for this event
    const reg = await Registration.findOne({
      event: event._id,
      status: { $in: ['Shortlisted', 'Accepted'] },
      $or: [
        { student: resolvedStudentId },
        { 'teamMembers.usn': usn?.toUpperCase() }
      ]
    });
    if (!reg) {
      return res.status(400).json({ success: false, message: 'Only shortlisted participants can have attendance marked' });
    }

    let record = await Attendance.findOne({ event: event._id, student: resolvedStudentId });
    if (record) {
      const prev = record.status;
      record.status = status;
      record.method = 'Manual';
      record.markedBy = req.user._id;
      record.markedAt = new Date();
      record.auditLog.push({
        previousStatus: prev,
        newStatus: status,
        changedBy: req.user._id,
        reason: reason || 'Manual update by organizer'
      });
      await record.save();
    } else {
      record = await Attendance.create({
        event: event._id,
        student: resolvedStudentId,
        status,
        method: 'Manual',
        markedBy: req.user._id,
        auditLog: [{ previousStatus: 'Unmarked', newStatus: status, changedBy: req.user._id, reason: reason || 'Initial manual entry' }]
      });
    }

    res.json({ success: true, attendance: record });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Save Registration Form Fields (Google Form builder)
router.put('/events/:id/registration-form', async (req, res) => {
  try {
    const event = await Event.findOne({ _id: req.params.id, createdBy: req.user._id });
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });
    event.registrationFormFields = req.body.fields || [];
    await event.save();
    res.json({ success: true, message: 'Registration form saved.' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// Save Feedback Form Fields (Google Form builder)
router.put('/events/:id/feedback-form', async (req, res) => {
  try {
    const event = await Event.findOne({ _id: req.params.id, createdBy: req.user._id });
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });
    event.feedbackFormFields = req.body.fields || [];
    await event.save();
    res.json({ success: true, message: 'Feedback form saved.' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// Export Registrations as CSV (with team lead + members)
router.get('/events/:id/registrations/export', async (req, res) => {
  try {
    const event = await Event.findOne({ _id: req.params.id, createdBy: req.user._id });
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const filter = req.query.status
      ? { event: event._id, status: { $in: req.query.status.split(',') } }
      : { event: event._id };

    const registrations = await Registration.find(filter)
      .populate('student', 'fullName usn department semester email phone')
      .sort({ createdAt: 1 });

    const attendances = await Attendance.find({ event: event._id });
    const attMap = {};
    attendances.forEach(a => { attMap[String(a.student)] = a.status; });

    // Build CSV rows — one row per member (team leader + team members)
    const csvRows = [];
    csvRows.push([
      'SNo','Team Name','Role','Full Name','USN','Department','Semester','Email','Phone',
      'Reg Status','Attendance','Registered On'
    ].join(','));

    let sno = 1;
    registrations.forEach(r => {
      const s = r.student;
      if (!s) return;
      const att    = attMap[String(s._id)] || 'Not Marked';
      const regDate = new Date(r.createdAt).toLocaleDateString('en-IN');
      const teamName = r.isTeamRegistration ? (r.teamName || 'Team') : 'Individual';

      // Team leader row (from formResponses if available, else from student record)
      const leaderData = r.membersFormData?.[0] || {};
      csvRows.push([
        sno++,
        '"' + teamName + '"',
        r.isTeamRegistration ? 'Team Leader' : 'Individual',
        '"' + (leaderData['Full Name'] || s.fullName) + '"',
        leaderData['USN']   || s.usn,
        '"' + (leaderData['Department'] || s.department) + '"',
        leaderData['Semester'] || s.semester,
        leaderData['Email'] || s.email,
        leaderData['Phone'] || s.phone || '',
        r.status,
        att,
        regDate
      ].join(','));

      // Team member rows (from membersFormData)
      if (r.isTeamRegistration && r.membersFormData && r.membersFormData.length > 1) {
        r.membersFormData.slice(1).forEach((md, idx) => {
          csvRows.push([
            '',
            '"' + teamName + '"',
            'Member ' + (idx + 2),
            '"' + (md['Full Name'] || '') + '"',
            md['USN'] || '',
            '"' + (md['Department'] || '') + '"',
            md['Semester'] || '',
            md['Email'] || '',
            md['Phone'] || '',
            r.status,
            '',
            ''
          ].join(','));
        });
      } else if (r.isTeamRegistration && r.teamMembers?.length) {
        // Fallback: use teamMembers array
        r.teamMembers.forEach((tm, idx) => {
          csvRows.push([
            '',
            '"' + teamName + '"',
            'Member ' + (idx + 2),
            '"' + (tm.name || '') + '"',
            tm.usn || '',
            '', '', tm.email || '', '', r.status, '', ''
          ].join(','));
        });
      }
    });

    const csv = csvRows.join('\n');
    const filename = event.title.replace(/[^a-z0-9]/gi, '_') + '_' +
      (req.query.status || 'All') + '_Participants.csv';

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// Get Attended Students (marked Present)
router.get('/events/:id/attended', async (req, res) => {
  try {
    const event = await Event.findOne({ _id: req.params.id, createdBy: req.user._id });
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const attendances = await Attendance.find({ event: event._id, status: 'Present' })
      .populate('student', 'fullName usn department semester email phone')
      .sort({ markedAt: 1 });

    // Get registrations to fetch team info
    const studentIds = attendances.map(a => a.student?._id).filter(Boolean);
    const registrations = await Registration.find({ event: event._id, student: { $in: studentIds } });
    const regMap = {};
    registrations.forEach(r => { regMap[String(r.student)] = r; });

    const list = attendances.map(a => ({
      student:   a.student,
      method:    a.method,
      markedAt:  a.markedAt,
      reg:       regMap[String(a.student?._id)] || null
    }));

    res.json({ success: true, event, list, total: list.length });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ================= FEEDBACK REPORTS (STRICTLY ORGANIZER ONLY) =================
router.get('/events/:id/feedback', async (req, res) => {
  try {
    const event = await Event.findOne({ _id: req.params.id, createdBy: req.user._id });
    if (!event) {
      return res.status(403).json({ success: false, message: 'Access denied: You can only view feedback for events you organize.' });
    }

    const feedbacks = await Feedback.find({ event: event._id })
      .populate('student', 'fullName usn department semester')
      .sort({ createdAt: -1 });

    const count = feedbacks.length;
    const avg = (key) => count ? (feedbacks.reduce((acc, f) => acc + f[key], 0) / count).toFixed(2) : 0;

    res.json({
      success: true,
      summary: {
        totalResponses: count,
        overallRating: avg('overallRating'),
        organizationRating: avg('organizationRating'),
        contentQuality: avg('contentQuality'),
        speakerRating: avg('speakerRating'),
        venueRating: avg('venueRating')
      },
      feedbacks
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Feedback Report PDF export
router.get('/events/:id/feedback/pdf', async (req, res) => {
  try {
    const event = await Event.findOne({ _id: req.params.id, createdBy: req.user._id })
      .populate('venue', 'name location');
    if (!event) return res.status(403).json({ success: false, message: 'Access denied' });

    const feedbacks = await Feedback.find({ event: event._id })
      .populate('student', 'fullName usn department semester')
      .sort({ createdAt: -1 });

    const count = feedbacks.length;
    const avg = (key) => count
      ? parseFloat((feedbacks.reduce((acc, f) => acc + (f[key] || 0), 0) / count).toFixed(1))
      : 0;

    const summary = {
      totalResponses:     count,
      overallRating:      avg('overallRating'),
      organizationRating: avg('organizationRating'),
      contentQuality:     avg('contentQuality'),
      speakerRating:      avg('speakerRating'),
      venueRating:        avg('venueRating')
    };

    generateFeedbackReportPDF(event, feedbacks, summary, res);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Save Registration Form Fields (Google Form builder)
router.put('/events/:id/registration-form', async (req, res) => {
  try {
    const event = await Event.findOne({ _id: req.params.id, createdBy: req.user._id });
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });
    event.registrationFormFields = req.body.fields || [];
    await event.save();
    res.json({ success: true, message: 'Registration form saved.' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// Save Feedback Form Fields
router.put('/events/:id/feedback-form', async (req, res) => {
  try {
    const event = await Event.findOne({ _id: req.params.id, createdBy: req.user._id });
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });
    event.feedbackFormFields = req.body.fields || [];
    await event.save();
    res.json({ success: true, message: 'Feedback form saved.' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// Get single event (for form builder)
router.get('/events/:id/detail', async (req, res) => {
  try {
    const event = await Event.findOne({ _id: req.params.id, createdBy: req.user._id })
      .populate('venue', 'name location capacity');
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });
    res.json({ success: true, event });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});


// Bulk Shortlist / Remove Shortlist
router.put('/events/:id/registrations/bulk-shortlist', async (req, res) => {
  try {
    const event = await Event.findOne({
      _id: req.params.id,
      createdBy: req.user._id
    });

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    // Prevent changes after shortlisting is finalized.
    if (event.shortlistingFinalized) {
      return res.status(400).json({
        success: false,
        message: 'Shortlisting is finalized. Reopen it before making changes.'
      });
    }

    const { regIds, status } = req.body;

    if (!regIds || !regIds.length) {
      return res.status(400).json({
        success: false,
        message: 'No registrations selected'
      });
    }

    const validStatuses = ['Shortlisted', 'Pending', 'Rejected'];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status'
      });
    }

    const regs = await Registration.find({
      _id: { $in: regIds },
      event: event._id
    }).populate('student');

    // Shortlisting: notify only students who are newly shortlisted.
    if (status === 'Shortlisted') {
      let newlyShortlisted = 0;
      let alreadyShortlisted = 0;

      for (const reg of regs) {
        if (!reg.student) continue;

        if (['Shortlisted', 'Accepted'].includes(reg.status)) {
          alreadyShortlisted++;
          continue;
        }

        const updateResult = await Registration.updateOne(
          {
            _id: reg._id,
            event: event._id,
            status: { $nin: ['Shortlisted', 'Accepted'] }
          },
          { $set: { status: 'Shortlisted' } }
        );

        if (updateResult.modifiedCount === 0) {
          alreadyShortlisted++;
          continue;
        }

        newlyShortlisted++;

        await createNotification({
          recipientId: reg.student._id,
          recipientRole: 'student',
          title: `Shortlisted: ${event.title}`,
          message: `Congratulations! You have been shortlisted for ${event.title} on ${event.eventDate}.`,
          type: 'success'
        });

        await sendEmail({
          to: reg.student.email,
          subject: `Shortlisted: ${event.title}`,
          html: `<p>Dear <b>${reg.student.fullName}</b> (${reg.student.usn}),</p>
                 <p>Congratulations! You have been <b>shortlisted</b> for <b>${event.title}</b>.</p>
                 <ul>
                   <li><b>Date:</b> ${event.eventDate} (${event.startTime} – ${event.endTime})</li>
                   <li><b>Reporting:</b> ${event.reportingTime}</li>
                   <li>Carry your College ID and scan the QR code for attendance.</li>
                 </ul>`
        });
      }

      let message;

      if (newlyShortlisted === 0) {
        message = 'Selected students are already shortlisted or accepted. No new emails were sent.';
      } else {
        message = `${newlyShortlisted} student(s) newly shortlisted and notified. ${alreadyShortlisted} already shortlisted/accepted and skipped.`;
      }

      return res.json({
        success: true,
        message,
        newlyShortlisted,
        alreadyShortlisted
      });
    }

    // Pending or Rejected: update all selected registrations.
    const result = await Registration.updateMany(
      {
        _id: { $in: regIds },
        event: event._id
      },
      { $set: { status } }
    );

    res.json({
      success: true,
      message: `${result.modifiedCount} registration(s) updated to ${status}.`
    });

  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});


// Finalize shortlisting for an event
router.put('/events/:id/registrations/finalize-shortlisting', async (req, res) => {
  try {
    const event = await Event.findOne({
      _id: req.params.id,
      createdBy: req.user._id
    });

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    if (!event.requiresShortlisting) {
      return res.status(400).json({
        success: false,
        message: 'Shortlisting is disabled for this event.'
      });
    }

    if (event.shortlistingFinalized) {
      return res.status(400).json({
        success: false,
        message: 'Shortlisting is already finalized.'
      });
    }

    const result = await Registration.updateMany(
      {
        event: event._id,
        status: 'Pending'
      },
      {
        $set: { status: 'Not Shortlisted' }
      }
    );

    event.shortlistingFinalized = true;
    await event.save();

    res.json({
      success: true,
      message: `Shortlisting finalized. ${result.modifiedCount} pending registration(s) marked as Not Shortlisted.`,
      updatedCount: result.modifiedCount
    });

  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});


// Reopen shortlisting for an event
router.put('/events/:id/registrations/reopen-shortlisting', async (req, res) => {
  try {
    const event = await Event.findOne({
      _id: req.params.id,
      createdBy: req.user._id
    });

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    if (!event.requiresShortlisting) {
      return res.status(400).json({
        success: false,
        message: 'Shortlisting is disabled for this event.'
      });
    }

    if (!event.shortlistingFinalized) {
      return res.status(400).json({
        success: false,
        message: 'Shortlisting has not been finalized.'
      });
    }

    const result = await Registration.updateMany(
      {
        event: event._id,
        status: 'Not Shortlisted'
      },
      {
        $set: { status: 'Pending' }
      }
    );

    event.shortlistingFinalized = false;
    await event.save();

    res.json({
      success: true,
      message: `Shortlisting reopened. ${result.modifiedCount} registration(s) returned to Pending.`,
      updatedCount: result.modifiedCount
    });

  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});


// ================= STUDENT EVENT LOOKUP =================
// USN format: 4GW{YY}{BRANCH}{NUMBER}  e.g. 4GW24IS015
// YY = last 2 digits of join year, pass-out = join year + 4
// Correct branch codes: CS=CSE, CI=CSE-AIML, IS=ISE, EC=ECE, EE=EEE, AD=AIDS, AI=AIML
const BRANCH_TO_DEPT = {
  CS: 'Computer Science & Engineering',
  CI: 'Computer Science & Engineering (AI/ML)',
  IS: 'Information Science & Engineering',
  EC: 'Electronics & Communication Engineering',
  EE: 'Electrical & Electronics Engineering',
  AD: 'Artificial Intelligence & Data Science',
  AI: 'Artificial Intelligence & Machine Learning'
};

router.get('/student-lookup', async (req, res) => {
  try {
    const { dept, year, search } = req.query;

    // Build a single USN regex combining dept + year filters
    const branchPart = dept ? dept : '[A-Z]{2}';
    let yyPart = '\\d{2}';
    if (year) {
      const joinYear = parseInt(year) - 4;
      yyPart = String(joinYear).slice(-2).padStart(2, '0');
    }

    let query = {};
    if (dept || year) {
      query.usn = { $regex: new RegExp(`^4GW${yyPart}${branchPart}\\d+`, 'i') };
    }

    // Name or USN text search
    if (search && search.trim()) {
      const searchRegex = { $regex: search.trim(), $options: 'i' };
      const searchClause = { $or: [{ fullName: searchRegex }, { usn: searchRegex }] };
      query = Object.keys(query).length
        ? { $and: [query, searchClause] }
        : searchClause;
    }

    // Require at least one filter
    if (!Object.keys(query).length) {
      return res.json({ success: true, students: [] });
    }

    const Student  = require('../models/Student');
    const RegModel = require('../models/Registration');
    const AttModel = require('../models/Attendance');

    const students = await Student.find(query)
      .select('fullName usn department semester email phone')
      .sort({ usn: 1 })
      .limit(150);

    const result = await Promise.all(students.map(async (s) => {
      const regs = await RegModel.find({ student: s._id })
        .populate('event', 'title category eventDate startTime endTime status')
        .sort({ createdAt: -1 });

      const eventIds = regs.map(r => r.event?._id).filter(Boolean);
      const attRecords = await AttModel.find({ student: s._id, event: { $in: eventIds } });
      const attMap = {};
      attRecords.forEach(a => { attMap[String(a.event)] = a.status === 'Present'; });

      // Parse pass-out year: 4GW24IS015 -> yy=24 -> passOut=2028
      const usnMatch   = s.usn.match(/^4GW(\d{2})/i);
      const passOutYear = usnMatch ? (2000 + parseInt(usnMatch[1])) + 4 : null;

      // Parse branch code
      const branchMatch = s.usn.match(/^4GW\d{2}([A-Z]+)\d+/i);
      const branchCode  = branchMatch ? branchMatch[1].toUpperCase() : '';

      const events = regs
        .filter(r => r.event)
        .map(r => ({
          title:              r.event.title,
          category:           r.event.category,
          eventDate:          r.event.eventDate,
          startTime:          r.event.startTime,
          endTime:            r.event.endTime,
          eventStatus:        r.event.status,
          registrationStatus: r.status,
          attended:           attMap[String(r.event._id)] || false
        }));

      return {
        fullName:    s.fullName,
        usn:         s.usn,
        department:  s.department,
        branchCode,
        semester:    s.semester,
        email:       s.email,
        passOutYear,
        events
      };
    }));

    res.json({ success: true, students: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
