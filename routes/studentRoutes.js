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
const { isEventStartReached } = require('../utils/eventTime');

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
  certificates,
  teamInvitations,
  teamMemberships
] = await Promise.all([
  Event.countDocuments({
    eventDate: { $gte: today },
    status: { $in: ['Published', 'Registration Open'] }
  }),

  Registration.find({ student: studentId }).populate({
    path: 'event',
    populate: { path: 'venue', select: 'name location' }
  }),

  Attendance.find({ student: studentId })
    .populate('event', 'title eventDate'),

  Certificate.find({ student: studentId }).sort({ issueDate: -1 }),

  // Pending invitations received by this student
  Registration.find({
    isTeamRegistration: true,
    teamMembers: {
      $elemMatch: {
        student: studentId,
        invitationStatus: 'Pending'
      }
    }
  })
    .populate('student', 'fullName usn')
    .populate({
      path: 'event',
      populate: { path: 'venue', select: 'name location' }
    }),

  // Confirmed team registrations where this student is an accepted member
  Registration.find({
    isTeamRegistration: true,
    teamStatus: 'Confirmed',
    status: { $ne: 'Rejected' },
    teamMembers: {
      $elemMatch: {
        student: studentId,
        invitationStatus: 'Accepted'
      }
    }
  })
    .populate('student', 'fullName usn')
    .populate({
      path: 'event',
      populate: { path: 'venue', select: 'name location' }
    })
]);

    
// Completed events from individual registrations and confirmed team memberships
const completedEvents = [
  ...registrations
    .filter(r => r.event && r.event.status === 'Completed')
    .map(r => r.event),

  ...teamMemberships
    .filter(r => r.event && r.event.status === 'Completed')
    .map(r => r.event)
];

// Remove duplicate events, if any
const uniqueCompletedEvents = completedEvents.filter(
  (event, index, events) =>
    events.findIndex(e => String(e._id) === String(event._id)) === index
);

const submittedFeedbacks = await Feedback.find({
  student: studentId
});

const feedbackEventIds = new Set(
  submittedFeedbacks.map(f => String(f.event))
);

const presentEventIds = new Set(
  attendanceHistory
    .filter(a => a.status === 'Present')
    .map(a => String(a.event._id || a.event))
);

// Show feedback for completed events where this student was present
// and has not yet submitted feedback.
const pendingFeedbackEvents = uniqueCompletedEvents.filter(
  event =>
    presentEventIds.has(String(event._id)) &&
    !feedbackEventIds.has(String(event._id))
);


    res.json({
      success: true,
      stats: {
        availableUpcoming: upcomingEventsCount,
registeredCount: registrations.length + teamMemberships.length,        shortlistedCount: registrations.filter(r => ['Shortlisted', 'Accepted'].includes(r.status)).length,
completedCount: uniqueCompletedEvents.length,
        attendanceCount: attendanceHistory.filter(a => a.status === 'Present').length,
        certificatesCount: certificates.length,
        pendingFeedbackCount: pendingFeedbackEvents.length
      },
      registrations,
teamInvitations,
teamMemberships,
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


// Team Leader: Continue or Request Replacement
router.post('/team-invitations/:registrationId/leader-decision', async (req, res) => {
  try {
    const { decision } = req.body;
    const studentId = req.user._id;

    if (!['Continue', 'Replace'].includes(decision)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid team decision.'
      });
    }

    // Only the team leader can make this decision
    const registration = await Registration.findOne({
      _id: req.params.registrationId,
      student: studentId,
      isTeamRegistration: true
    });

    if (!registration) {
      return res.status(404).json({
        success: false,
        message: 'Team registration not found.'
      });
    }

    const event = await Event.findById(registration.event);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found.'
      });
    }

    const pendingCount = registration.teamMembers.filter(
      m => m.invitationStatus === 'Pending'
    ).length;

    const acceptedCount = 1 + registration.teamMembers.filter(
      m => m.invitationStatus === 'Accepted'
    ).length;

    if (pendingCount > 0) {
      return res.status(400).json({
        success: false,
        message: 'Wait until all invited members respond.'
      });
    }

    if (decision === 'Continue') {
      if (acceptedCount < event.teamMinSize) {
        return res.status(400).json({
          success: false,
          message: `Your team needs at least ${event.teamMinSize} members. Please add replacements.`
        });
      }

      if (acceptedCount > event.teamMaxSize) {
        return res.status(400).json({
          success: false,
          message: 'Your team exceeds the maximum allowed size.'
        });
      }

      registration.teamStatus = 'Confirmed';
      registration.leaderDecision = 'Continue';

      await registration.save();

      return res.json({
        success: true,
        message: 'Your team has been confirmed!',
        teamStatus: registration.teamStatus,
        acceptedCount
      });
    }

    // Leader chooses to add replacement members
    if (acceptedCount >= event.teamMaxSize) {
      return res.status(400).json({
        success: false,
        message: 'Your team is already at maximum capacity.'
      });
    }

    registration.teamStatus = 'NeedsReplacement';
    registration.leaderDecision = 'Replace';

    await registration.save();

    res.json({
      success: true,
      message: 'You can now add replacement team members.',
      teamStatus: registration.teamStatus,
      acceptedCount,
      availableSlots: event.teamMaxSize - acceptedCount
    });

  } catch (err) {
    console.error('Team leader decision error:', err);

    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

// Add Replacement Team Member
router.post('/team-invitations/:registrationId/replacement', async (req, res) => {
  try {
    const { usn, email } = req.body;
    const studentId = req.user._id;

    if (!usn || !email) {
      return res.status(400).json({
        success: false,
        message: 'USN and email are required.'
      });
    }

    // Only the team leader can add replacements
    const registration = await Registration.findOne({
      _id: req.params.registrationId,
      student: studentId,
      isTeamRegistration: true
    });

    if (!registration) {
      return res.status(404).json({
        success: false,
        message: 'Team registration not found.'
      });
    }

    if (
      registration.teamStatus !== 'NeedsReplacement' ||
      registration.leaderDecision !== 'Replace'
    ) {
      return res.status(400).json({
        success: false,
        message: 'Choose Add Replacement before inviting another member.'
      });
    }

    const event = await Event.findById(registration.event);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found.'
      });
    }

    // Count leader + accepted + pending members.
    // Declined members do not occupy a team slot.
    const activeCount = 1 + registration.teamMembers.filter(
      m => ['Accepted', 'Pending'].includes(m.invitationStatus)
    ).length;

    if (activeCount >= event.teamMaxSize) {
      return res.status(400).json({
        success: false,
        message: 'Your team has reached its maximum size.'
      });
    }

    const Student = require('../models/Student');

    const normalizedUSN = usn.trim().toUpperCase();
    const normalizedEmail = email.trim().toLowerCase();

    const memberStudent = await Student.findOne({
      usn: normalizedUSN,
      email: normalizedEmail,
      isActive: true
    });

    if (!memberStudent) {
      return res.status(404).json({
        success: false,
        message: 'No active student found with the provided USN and email.'
      });
    }

    if (String(memberStudent._id) === String(studentId)) {
      return res.status(400).json({
        success: false,
        message: 'You cannot invite yourself.'
      });
    }

    // Prevent inviting someone already registered individually
    const existingRegistration = await Registration.findOne({
      event: event._id,
      student: memberStudent._id
    });

    if (existingRegistration) {
      return res.status(400).json({
        success: false,
        message: `${memberStudent.fullName} is already registered for this event.`
      });
    }

    // Check whether this student was previously invited to this same team
const previousInvitation = registration.teamMembers.find(
  m => String(m.student) === String(memberStudent._id)
);

if (previousInvitation) {
  if (previousInvitation.invitationStatus === 'Declined') {
    return res.status(400).json({
      success: false,
      message: 'This student has already declined your team invitation. Please invite another participant.'
    });
  }

  return res.status(400).json({
    success: false,
    message: 'This student has already been invited to or joined your team.'
  });
}

// Check whether the student has an active invitation or membership
// in a DIFFERENT team for this event.
const existingTeam = await Registration.findOne({
  _id: { $ne: registration._id },
  event: event._id,
  isTeamRegistration: true,
  status: { $ne: 'Rejected' },
  teamMembers: {
    $elemMatch: {
      student: memberStudent._id,
      invitationStatus: { $in: ['Pending', 'Accepted'] }
    }
  }
});

if (existingTeam) {
  return res.status(400).json({
    success: false,
    message: 'This student is already invited to or part of another active team for this event. Please invite another participant.'
  });
}

    // Add replacement as a new pending invitation
    registration.teamMembers.push({
      student: memberStudent._id,
      name: memberStudent.fullName,
      usn: memberStudent.usn,
      email: memberStudent.email,
      invitationStatus: 'Pending',
      respondedAt: null
    });

    registration.teamStatus = 'InvitationsPending';
    registration.leaderDecision = 'Pending';

    await registration.save();

    // Notify the invited student
    await createNotification({
      recipientId: memberStudent._id,
      recipientRole: 'student',
      title: 'Team Registration Invitation',
      message: `${req.user.fullName} has invited you to join "${registration.teamName || event.title}" for "${event.title}". Please accept or decline from your dashboard.`,
      type: 'info'
    });

    res.status(201).json({
      success: true,
      message: `Invitation sent to ${memberStudent.fullName}.`,
      teamStatus: registration.teamStatus
    });

  } catch (err) {
    console.error('Replacement invitation error:', err);

    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

// Browse Published Events with Filters

router.get('/events', async (req, res) => {
  try {
    const { category, department, date, search, upcoming } = req.query;
    const studentId = req.user._id;

    const query = { status: { $ne: 'Draft' } };

    if (category && category !== 'All') query.category = category;
    if (department && department !== 'All') {
      query.department = new RegExp(department, 'i');
    }
    if (date) query.eventDate = date;

    if (upcoming === 'true') {
      query.eventDate = {
        $gte: new Date().toISOString().split('T')[0]
      };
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

    // Get the student's individual registrations
    const myRegs = await Registration.find({
      student: studentId
    });

    const regMap = {};

    myRegs.forEach(r => {
      regMap[String(r.event)] = r.status;
    });

    // Find confirmed teams where this student accepted the invitation
    const teamRegs = await Registration.find({
      isTeamRegistration: true,
      teamStatus: 'Confirmed',
      status: { $ne: 'Rejected' },
      teamMembers: {
        $elemMatch: {
          student: studentId,
          invitationStatus: 'Accepted'
        }
      }
    }).select('event');

    const teamEventIds = new Set(
      teamRegs.map(r => String(r.event))
    );

    const enriched = await Promise.all(events.map(async (ev) => {
      const eventId = String(ev._id);

      const regCount = await Registration.countDocuments({
        event: ev._id,
        status: { $ne: 'Rejected' }
      });

      // Individual registration takes priority.
      // Otherwise, show Registered for confirmed team members.
      const myRegistrationStatus =
        regMap[eventId] ||
        (teamEventIds.has(eventId) ? 'Registered' : null);

      return {
        ...ev.toObject(),
        registeredCount: regCount,
        availableSeats: Math.max(0, ev.maxParticipants - regCount),
        myRegistrationStatus
      };
    }));

    res.json({
      success: true,
      events: enriched
    });

  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});


// Respond to Team Registration Invitation
router.post('/team-invitations/:registrationId/respond', async (req, res) => {
  try {
    const { action } = req.body;
    const studentId = req.user._id;

    if (!['Accept', 'Decline'].includes(action)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid invitation response.'
      });
    }

    const registration = await Registration.findOne({
      _id: req.params.registrationId,
      isTeamRegistration: true,
      'teamMembers.student': studentId
    });

    if (!registration) {
      return res.status(404).json({
        success: false,
        message: 'Team invitation not found.'
      });
    }

    const member = registration.teamMembers.find(
      m => String(m.student) === String(studentId)
    );

    if (!member || member.invitationStatus !== 'Pending') {
      return res.status(400).json({
        success: false,
        message: 'Invitation not found or you have already responded.'
      });
    }

    // Save student's response
    member.invitationStatus =
      action === 'Accept' ? 'Accepted' : 'Declined';

    member.respondedAt = new Date();

    // Check remaining invitations
    const pendingMembers = registration.teamMembers.filter(
      m => m.invitationStatus === 'Pending'
    );

    const acceptedCount =
      1 + registration.teamMembers.filter(
        m => m.invitationStatus === 'Accepted'
      ).length;

    const event = await Event.findById(registration.event);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found.'
      });
    }

    if (pendingMembers.length > 0) {
      registration.teamStatus = 'InvitationsPending';
    } else if (acceptedCount >= event.teamMinSize) {
      registration.teamStatus = 'AwaitingLeaderConfirmation';
    } else {
      registration.teamStatus = 'NeedsReplacement';
    }

    await registration.save();

    // Notify team leader
    await createNotification({
      recipientId: registration.student,
      recipientRole: 'student',
      title: action === 'Accept'
        ? 'Team Invitation Accepted'
        : 'Team Invitation Declined',
      message: `${req.user.fullName} has ${
        action === 'Accept' ? 'accepted' : 'declined'
      } your invitation for "${event.title}".`,
      type: action === 'Accept' ? 'success' : 'info'
    });

    res.json({
      success: true,
      message: action === 'Accept'
        ? 'You have accepted the team invitation.'
        : 'You have declined the team invitation.',
      invitationStatus: member.invitationStatus,
      teamStatus: registration.teamStatus
    });

  } catch (err) {
    console.error('Team invitation response error:', err);

    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});


// Register for an Event (Solo or Team)
router.post('/events/:id/register', async (req, res) => {
  try {
    const event = await Event.findById(req.params.id).populate('venue');

    if (!event || ['Draft', 'Cancelled', 'Completed'].includes(event.status)) {
      return res.status(400).json({
        success: false,
        message: 'Event is not open for registration.'
      });
    }

    // Categories that do not require shortlisting, team settings or participant limits
    const isNonCompetitive = [
      'Guest Lecture',
      'Bootcamp',
      'Workshop',
      'Seminar'
    ].includes(event.category);

    const today = new Date().toISOString().split('T')[0];

    if (event.registrationDeadline && today > event.registrationDeadline) {
      return res.status(400).json({
        success: false,
        message: 'Registration deadline has passed.'
      });
    }

    // Check if the student is already registered
    const existing = await Registration.findOne({
      event: event._id,
      student: req.user._id
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'You have already registered for this event.'
      });
    }

    // Participant limit validation (competitive events only)
    if (!isNonCompetitive) {
      const currentCount = await Registration.countDocuments({
        event: event._id,
        status: { $ne: 'Rejected' }
      });

      if (currentCount >= event.maxParticipants) {
        return res.status(400).json({
          success: false,
          message: 'Maximum participant limit reached.'
        });
      }
    }

    const Student = require('../models/Student');

    let teamMembers = [];
    let isTeamRegistration = false;
    let teamName = '';

    // Team validation (competitive team events only)
    if (event.teamEvent && !isNonCompetitive) {
      isTeamRegistration = true;
      teamName = (req.body.teamName || '').trim();

      const rawMembers = req.body.teamMembers || [];

      const totalSize = 1 + rawMembers.length;

      if (totalSize < event.teamMinSize) {
        return res.status(400).json({
          success: false,
          message: `Minimum team size is ${event.teamMinSize}. Add more members.`
        });
      }

      if (totalSize > event.teamMaxSize) {
        return res.status(400).json({
          success: false,
          message: `Maximum team size is ${event.teamMaxSize}. Remove some members.`
        });
      }

      // Validate each team member
      for (const m of rawMembers) {
        if (!m.usn || !m.email) {
          return res.status(400).json({
            success: false,
            message: 'Each team member must have USN and email.'
          });
        }

        const memberStudent = await Student.findOne({
          usn: m.usn.toUpperCase(),
          email: m.email.toLowerCase()
        });

        if (!memberStudent) {
          return res.status(400).json({
            success: false,
            message: `No student found with USN "${m.usn}" and email "${m.email}". Only registered GSSSIETW students can join.`
          });
        }

        if (String(memberStudent._id) === String(req.user._id)) {
          return res.status(400).json({
            success: false,
            message: 'You cannot add yourself as a team member.'
          });
        }

        const memberExisting = await Registration.findOne({
          event: event._id,
          student: memberStudent._id
        });

        if (memberExisting) {
          return res.status(400).json({
            success: false,
            message: `${memberStudent.fullName} (${m.usn}) is already registered for this event.`
          });
        }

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

        teamMembers.push({
  student: memberStudent._id,
  name: memberStudent.fullName,
  usn: memberStudent.usn,
  email: memberStudent.email,
  invitationStatus: 'Pending',
  respondedAt: null
});
      }
    }

    // Create registration
    const registration = await Registration.create({
      event: event._id,
      student: req.user._id,
      status: event.requiresShortlisting ? 'Pending' : 'Accepted',
      isTeamRegistration,
      teamName,
      teamMembers,
      formResponses: req.body.formResponses || {},
      membersFormData: req.body.membersFormData || []
    });

    // Notify every invited team member
for (const member of teamMembers) {
  await createNotification({
    recipientId: member.student,
    recipientRole: 'student',
    title: 'Team Registration Invitation',
    message: `${req.user.fullName} has invited you to join "${teamName || event.title}" for the event "${event.title}". Please accept or decline the invitation from your dashboard.`,
    type: 'info'
  });
}

    // Send notification
    await createNotification({
      recipientId: req.user._id,
      recipientRole: 'student',
      title: `Registered: ${event.title}`,
      message: event.requiresShortlisting
  ? `Your registration for ${event.title} is confirmed. Your application is pending teacher shortlisting.`
  : `Your registration for ${event.title} is confirmed. You are accepted!`,
      type: 'success'
    });

    // Send confirmation email
    const memberNames = teamMembers.length
      ? ` Team: ${teamName || 'Your team'} (${teamMembers.map(m => m.usn).join(', ')})`
      : '';

    await sendEmail({
      to: req.user.email,
      subject: `Registration Confirmation: ${event.title}`,
      html: `
        <div style="font-family:Inter,sans-serif;max-width:520px;margin:auto;border:1px solid #E8D5F5;border-radius:12px;overflow:hidden;">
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
              <div><strong>Status:</strong> ${event.requiresShortlisting
  ? 'Pending shortlisting — you will be notified once reviewed.'
  : 'Accepted — your registration is confirmed.'
}</div>
            </div>
          </div>
        </div>
      `
    });

    res.status(201).json({
      success: true,
      registration
    });

  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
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

    // Prevent QR attendance before the scheduled event start
if (!isEventStartReached(event)) {
  return res.status(400).json({
    success: false,
    message: `Attendance will be available from ${event.startTime} on ${event.eventDate}.`
  });
}

    if (event.status === 'Cancelled' || event.status === 'Completed' || !event.attendanceActive) {
      return res.status(400).json({ success: false, message: 'Attendance session is currently closed for this event' });
    }

    // Verify individual or confirmed team registration
let reg = await Registration.findOne({
  event: event._id,
  student: req.user._id,
  status: { $in: ['Shortlisted', 'Accepted'] }
});

// Team leaders must confirm their team first
if (reg && reg.isTeamRegistration && reg.teamStatus !== 'Confirmed') {
  return res.status(403).json({
    success: false,
    message: 'Attendance is available after your team is confirmed.'
  });
}

// If no individual registration, check confirmed team membership
if (!reg) {
  reg = await Registration.findOne({
    event: event._id,
    isTeamRegistration: true,
    teamStatus: 'Confirmed',
    status: { $in: ['Shortlisted', 'Accepted'] },
    teamMembers: {
      $elemMatch: {
        student: req.user._id,
        invitationStatus: 'Accepted'
      }
    }
  });
}

if (!reg) {
  return res.status(403).json({
    success: false,
    message: 'Attendance Denied: You must have an eligible individual registration or confirmed team membership.'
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

    // Condition 1: Eligible individual or confirmed team registration
let reg = await Registration.findOne({
  event: event._id,
  student: req.user._id,
  status: { $in: ['Shortlisted', 'Accepted'] }
});

// Team leader must confirm the team first
if (reg && reg.isTeamRegistration && reg.teamStatus !== 'Confirmed') {
  return res.status(403).json({
    success: false,
    message: 'Feedback is available after your team is confirmed.'
  });
}

// Check whether this student is an accepted member of a confirmed team
if (!reg) {
  reg = await Registration.findOne({
    event: event._id,
    isTeamRegistration: true,
    teamStatus: 'Confirmed',
    status: { $in: ['Shortlisted', 'Accepted'] },
    teamMembers: {
      $elemMatch: {
        student: req.user._id,
        invitationStatus: 'Accepted'
      }
    }
  });
}

if (!reg) {
  return res.status(403).json({
    success: false,
    message: 'Only eligible individual participants and confirmed team members can submit feedback.'
  });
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

    // Guest Lecture and Bootcamp events do not generate certificates
const eventCategory = String(event.category || '').trim().toLowerCase();

const certificateNotAllowed =
  ['guest lecture', 'bootcamp'].includes(eventCategory);

if (certificateNotAllowed) {
  return res.status(201).json({
    success: true,
    message: 'Feedback submitted successfully! Certificates are not issued for this event category.',
    feedback,
    certificate: null
  });
}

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
