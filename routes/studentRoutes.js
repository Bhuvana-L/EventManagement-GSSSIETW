const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { protect, authorize } = require('../middleware/auth');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const Attendance = require('../models/Attendance');
const Feedback = require('../models/Feedback');
const Certificate = require('../models/Certificate');
const { sendEmail } = require('../utils/emailService');
const { createNotification } = require('../utils/notify');

router.use(protect, authorize('student'));

// Student Dashboard Overview
router.get('/overview', async (req, res) => {
  try {
    const studentId = req.user._id;
    const today = new Date().toISOString().split('T')[0];

    const [
      upcomingEventsCount,
      registrations,
      attendanceHistory,
      certificates
    ] = await Promise.all([
      Event.countDocuments({ eventDate: { $gte: today }, status: { $in: ['Published', 'Registration Open'] } }),
      Registration.find({ student: studentId }).populate({ path: 'event', populate: { path: 'venue', select: 'name location' } }),
      Attendance.find({ student: studentId }).populate('event', 'title eventDate'),
      Certificate.find({ student: studentId }).sort({ issueDate: -1 })
    ]);

    const completedEvents = registrations.filter(r => r.event && r.event.status === 'Completed');
    const submittedFeedbacks = await Feedback.find({ student: studentId });
    const feedbackEventIds = new Set(submittedFeedbacks.map(f => String(f.event)));
    const presentEventIds = new Set(attendanceHistory.filter(a => a.status === 'Present').map(a => String(a.event._id || a.event)));

    // Pending feedback: Completed events where student was present & hasn't submitted feedback yet
    const pendingFeedbackEvents = completedEvents
      .filter(r => presentEventIds.has(String(r.event._id)) && !feedbackEventIds.has(String(r.event._id)))
      .map(r => r.event);

    res.json({
      success: true,
      stats: {
        availableUpcoming: upcomingEventsCount,
        registeredCount: registrations.length,
        shortlistedCount: registrations.filter(r => ['Shortlisted', 'Accepted'].includes(r.status)).length,
        completedCount: completedEvents.length,
        attendanceCount: attendanceHistory.filter(a => a.status === 'Present').length,
        certificatesCount: certificates.length,
        pendingFeedbackCount: pendingFeedbackEvents.length
      },
      registrations,
      attendanceHistory,
      certificates,
      pendingFeedbackEvents,
      deptStats: await (async () => {
        // All 7 departments — always show even if count is zero
        const ALL_DEPTS = [
          'Computer Science & Engineering',
          'Computer Science & Engineering (AI/ML)',
          'Information Science & Engineering',
          'Electronics & Communication Engineering',
          'Electrical & Electronics Engineering',
          'Artificial Intelligence & Data Science',
          'Artificial Intelligence & Machine Learning'
        ];
        // Start with zero for every department
        const map = {};
        ALL_DEPTS.forEach(d => { map[d] = 0; });
        // Fill in actual registration counts
        const allRegs = await Registration.find({}).populate('student', 'department');
        allRegs.forEach(r => {
          const d = r.student?.department;
          if (d && map.hasOwnProperty(d)) map[d] += 1;
          else if (d) map[d] = (map[d] || 0) + 1; // unknown dept — still show it
        });
        return map;
      })(),
      myDepartment: req.user.department
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Browse Published Events with Filters
router.get('/events', async (req, res) => {
  try {
    const { category, department, date, search, upcoming } = req.query;
    const query = { status: { $ne: 'Draft' } };

    if (category && category !== 'All') query.category = category;
    if (department && department !== 'All') query.department = new RegExp(department, 'i');
    if (date) query.eventDate = date;
    if (upcoming === 'true') {
      query.eventDate = { $gte: new Date().toISOString().split('T')[0] };
    }
    if (search) {
      query.$or = [
        { title: new RegExp(search, 'i') },
        { description: new RegExp(search, 'i') }
      ];
    }

    const events = await Event.find(query)
      .populate('venue', 'name location capacity')
      .sort({ eventDate: 1 });

    const myRegs = await Registration.find({ student: req.user._id });
    const regMap = {};
    myRegs.forEach(r => { regMap[String(r.event)] = r.status; });

    const enriched = await Promise.all(events.map(async (ev) => {
      const regCount = await Registration.countDocuments({ event: ev._id, status: { $ne: 'Rejected' } });
      return {
        ...ev.toObject(),
        registeredCount: regCount,
        availableSeats: Math.max(0, ev.maxParticipants - regCount),
        myRegistrationStatus: regMap[String(ev._id)] || null
      };
    }));

    res.json({ success: true, events: enriched });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Register for an Event (Solo or Team)
router.post('/events/:id/register', async (req, res) => {
  try {
    const event = await Event.findById(req.params.id).populate('venue');
    if (!event || ['Draft','Cancelled','Completed'].includes(event.status)) {
      return res.status(400).json({ success: false, message: 'Event is not open for registration.' });
    }

    const today = new Date().toISOString().split('T')[0];
    if (event.registrationDeadline && today > event.registrationDeadline) {
      return res.status(400).json({ success: false, message: 'Registration deadline has passed.' });
    }

    // Check if the registering student is already registered
    const existing = await Registration.findOne({ event: event._id, student: req.user._id });
    if (existing) {
      return res.status(400).json({ success: false, message: 'You have already registered for this event.' });
    }

    const currentCount = await Registration.countDocuments({ event: event._id, status: { $ne: 'Rejected' } });
    if (currentCount >= event.maxParticipants) {
      return res.status(400).json({ success: false, message: 'Maximum participant limit reached.' });
    }

    const Student = require('../models/Student');
    let teamMembers = [];
    let isTeamRegistration = false;
    let teamName = '';

    // ── TEAM EVENT VALIDATION ──
    if (event.teamEvent) {
      isTeamRegistration = true;
      teamName = (req.body.teamName || '').trim();
      const rawMembers = req.body.teamMembers || []; // array of { name, usn, email }

      const totalSize = 1 + rawMembers.length; // leader + members
      if (totalSize < event.teamMinSize) {
        return res.status(400).json({ success: false, message: `Minimum team size is ${event.teamMinSize}. Add more members.` });
      }
      if (totalSize > event.teamMaxSize) {
        return res.status(400).json({ success: false, message: `Maximum team size is ${event.teamMaxSize}. Remove some members.` });
      }

      // Validate each team member
      for (const m of rawMembers) {
        if (!m.usn || !m.email) {
          return res.status(400).json({ success: false, message: 'Each team member must have USN and email.' });
        }

        // Member must be a registered student
        const memberStudent = await Student.findOne({
          usn:   m.usn.toUpperCase(),
          email: m.email.toLowerCase()
        });
        if (!memberStudent) {
          return res.status(400).json({
            success: false,
            message: `No student found with USN "${m.usn}" and email "${m.email}". Only registered GSSSIETW students can join.`
          });
        }

        // Member cannot be the team leader
        if (String(memberStudent._id) === String(req.user._id)) {
          return res.status(400).json({ success: false, message: 'You cannot add yourself as a team member.' });
        }

        // Member cannot already be registered for this event
        const memberExisting = await Registration.findOne({ event: event._id, student: memberStudent._id });
        if (memberExisting) {
          return res.status(400).json({
            success: false,
            message: `${memberStudent.fullName} (${m.usn}) is already registered for this event.`
          });
        }

        // Check if member's USN appears in another team's members for this event
        const inAnotherTeam = await Registration.findOne({
          event: event._id,
          'teamMembers.usn': m.usn.toUpperCase()
        });
        if (inAnotherTeam) {
          return res.status(400).json({
            success: false,
            message: `${m.usn} is already part of another team for this event.`
          });
        }

        teamMembers.push({ name: memberStudent.fullName, usn: memberStudent.usn, email: memberStudent.email });
      }
    }

    const registration = await Registration.create({
      event:              event._id,
      student:            req.user._id,
      status:             'Pending',
      isTeamRegistration,
      teamName,
      teamMembers,
      formResponses:      req.body.formResponses || {},
      membersFormData:    req.body.membersFormData || []
    });

    await createNotification({
      recipientId:   req.user._id,
      recipientRole: 'student',
      title:         `Registered: ${event.title}`,
      message:       `Your registration for ${event.title} is confirmed (Status: Pending shortlisting).`,
      type: 'success'
    });

    const memberNames = teamMembers.length ? ` Team: ${teamName || 'Your team'} (${teamMembers.map(m => m.usn).join(', ')})` : '';
    await sendEmail({
      to:      req.user.email,
      subject: `Registration Confirmation: ${event.title}`,
      html: `<div style="font-family:Inter,sans-serif;max-width:520px;margin:auto;border:1px solid #E8D5F5;border-radius:12px;overflow:hidden;">
        <div style="background:#4A148C;padding:20px 24px;">
          <h2 style="color:#FFD54F;margin:0;font-size:1.2rem;">GSSSIETW Event Portal</h2>
          <p style="color:#CE93D8;margin:4px 0 0;font-size:0.82rem;">Registration Confirmation</p>
        </div>
        <div style="padding:24px;">
          <p>Dear <strong>${req.user.fullName}</strong> (${req.user.usn}),</p>
          <p>You have successfully registered for <strong>${event.title}</strong>.</p>
          ${memberNames ? `<p><strong>Team:</strong> ${memberNames}</p>` : ''}
          <div style="background:#EDE7F6;border-radius:8px;padding:14px;margin:16px 0;">
            <div><strong>Date:</strong> ${event.eventDate} &nbsp; ${event.startTime} – ${event.endTime}</div>
            <div><strong>Venue:</strong> ${event.venue?.name || 'Campus Venue'}</div>
            <div><strong>Status:</strong> Pending shortlisting — you will be notified once reviewed.</div>
          </div>
        </div>
      </div>`
    });

    res.status(201).json({ success: true, registration });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// QR Code Attendance Scan Verification
router.post('/attendance/scan', async (req, res) => {
  try {
    let { qrToken } = req.body;
    if (!qrToken) {
      return res.status(400).json({ success: false, message: 'QR token is required' });
    }

    // Handle JSON payload if scanned from old QR image format
    try {
      const parsed = JSON.parse(qrToken);
      if (parsed.qrToken) qrToken = parsed.qrToken;
    } catch (_) {}

    // Handle if full URL was pasted (e.g. http://localhost:5000/api/shared/qr/TOKEN)
    const urlMatch = qrToken.match(/\/qr\/([A-Z0-9\-]+)$/i);
    if (urlMatch) qrToken = urlMatch[1];

    const event = await Event.findOne({ qrToken: qrToken.trim() });
    if (!event) {
      return res.status(404).json({ success: false, message: 'Invalid Event QR Code' });
    }

    if (event.status === 'Cancelled' || event.status === 'Completed' || !event.attendanceActive) {
      return res.status(400).json({ success: false, message: 'Attendance session is currently closed for this event' });
    }

    // Verify student registration & approval status
    const reg = await Registration.findOne({ event: event._id, student: req.user._id });
    if (!reg || !['Shortlisted', 'Accepted'].includes(reg.status)) {
      return res.status(403).json({
        success: false,
        message: 'Attendance Denied: You must have a Shortlisted or Accepted registration for this event.'
      });
    }

    // Prevent duplicate attendance
    const existingAtt = await Attendance.findOne({ event: event._id, student: req.user._id });
    if (existingAtt && existingAtt.status === 'Present') {
      return res.status(400).json({
        success: false,
        message: `Attendance already recorded on ${new Date(existingAtt.markedAt).toLocaleString()}`
      });
    }

    const attendance = existingAtt
      ? await Attendance.findByIdAndUpdate(existingAtt._id, { status: 'Present', method: 'QR', markedAt: new Date() }, { new: true })
      : await Attendance.create({
          event: event._id,
          student: req.user._id,
          status: 'Present',
          method: 'QR'
        });

    res.json({
      success: true,
      message: `Attendance marked Present for ${event.title}!`,
      eventTitle: event.title,
      markedAt: attendance.markedAt
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Submit Feedback & Automatically Generate Certificate if All 4 Conditions Are Met
router.post('/events/:id/feedback', async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    // Condition 3: Event must be completed
    if (event.status !== 'Completed') {
      return res.status(400).json({ success: false, message: 'Feedback opens only after the event is marked Completed' });
    }

    // Condition 1: Eligible registration
    const reg = await Registration.findOne({
      event: event._id,
      student: req.user._id,
      status: { $in: ['Shortlisted', 'Accepted'] }
    });
    if (!reg) {
      return res.status(403).json({ success: false, message: 'Only eligible participants can submit feedback' });
    }

    // Condition 2: Marked Present
    const att = await Attendance.findOne({ event: event._id, student: req.user._id, status: 'Present' });
    if (!att) {
      return res.status(403).json({ success: false, message: 'Certificate & Feedback locked: You were not marked Present for this event.' });
    }

    // Prevent duplicate feedback
    const existingFb = await Feedback.findOne({ event: event._id, student: req.user._id });
    if (existingFb) {
      return res.status(400).json({ success: false, message: 'You have already submitted feedback for this event' });
    }

    const { overallRating, organizationRating, contentQuality, speakerRating, venueRating, suggestions, comments, formResponses } = req.body;
    const feedback = await Feedback.create({
      event: event._id,
      student: req.user._id,
      overallRating:      Number(overallRating)      || 5,
      organizationRating: Number(organizationRating) || 5,
      contentQuality:     Number(contentQuality)     || 5,
      speakerRating:      Number(speakerRating)      || 5,
      venueRating:        Number(venueRating)        || 5,
      suggestions,
      comments,
      formResponses: formResponses || {}
    });

    // Condition 4 Satisfied -> Automatically Generate Certificate for leader
    let certificate = await Certificate.findOne({ event: event._id, student: req.user._id });
    if (!certificate) {
      const certId = `CERT-${new Date().getFullYear()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      certificate = await Certificate.create({
        certificateId: certId,
        event: event._id,
        student: req.user._id,
        studentName: req.user.fullName,
        usn: req.user.usn,
        eventName: event.title,
        eventDate: event.eventDate,
        coordinatorName: event.facultyCoordinator
      });

      await createNotification({
        recipientId: req.user._id,
        recipientRole: 'student',
        title: 'Participation Certificate Generated!',
        message: `Your verified certificate (${certId}) for ${event.title} is now ready to download.`,
        type: 'success'
      });

      await sendEmail({
        to: req.user.email,
        subject: `Your Certificate is Ready - ${event.title}`,
        html: `<p>Dear <b>${req.user.fullName}</b>,</p>
               <p>Thank you for submitting your feedback for <b>${event.title}</b>.</p>
               <p>Your participation certificate (<b>ID: ${certId}</b>) has been generated and is available for download in your Student Dashboard.</p>`
      });
    }

    // Also generate certificates for all team members who were marked Present
    if (reg.isTeamRegistration && reg.teamMembers && reg.teamMembers.length) {
      const Student = require('../models/Student');
      for (const member of reg.teamMembers) {
        const memberStudent = await Student.findOne({ usn: member.usn.toUpperCase() });
        if (!memberStudent) continue;

        // Check member was marked present
        const memberAtt = await Attendance.findOne({ event: event._id, student: memberStudent._id, status: 'Present' });
        if (!memberAtt) continue;

        // Check not already issued
        const existing = await Certificate.findOne({ event: event._id, student: memberStudent._id });
        if (existing) continue;

        const mCertId = `CERT-${new Date().getFullYear()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        await Certificate.create({
          certificateId: mCertId,
          event: event._id,
          student: memberStudent._id,
          studentName: memberStudent.fullName,
          usn: memberStudent.usn,
          eventName: event.title,
          eventDate: event.eventDate,
          coordinatorName: event.facultyCoordinator
        });

        await createNotification({
          recipientId: memberStudent._id,
          recipientRole: 'student',
          title: 'Participation Certificate Generated!',
          message: `Your verified certificate (${mCertId}) for ${event.title} is now ready to download.`,
          type: 'success'
        });

        await sendEmail({
          to: memberStudent.email,
          subject: `Your Certificate is Ready - ${event.title}`,
          html: `<p>Dear <b>${memberStudent.fullName}</b>,</p>
                 <p>Your team participated in <b>${event.title}</b>.</p>
                 <p>Your participation certificate (<b>ID: ${mCertId}</b>) has been generated and is available for download in your Student Dashboard.</p>`
        });
      }
    }

    res.status(201).json({
      success: true,
      message: 'Feedback submitted! Your participation certificate has been unlocked.',
      feedback,
      certificate
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
