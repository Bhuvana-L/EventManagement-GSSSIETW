const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { protect, authorize } = require('../middleware/auth');
const Teacher = require('../models/Teacher');
const Student = require('../models/Student');
const Venue = require('../models/Venue');
const VenueBooking = require('../models/VenueBooking');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const Attendance = require('../models/Attendance');
const Feedback = require('../models/Feedback');
const Issue = require('../models/Issue');
const { sendEmail } = require('../utils/emailService');
const { createNotification } = require('../utils/notify');

router.use(protect, authorize('admin'));

// Dashboard Overview & Chart Analytics
router.get('/overview', async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];

    const [
      totalVenues,
      availableVenues,
      totalBookings,
      currentlyBookedVenues,
      totalEventsCompleted,
      upcomingEvents,
      scheduledEvents,
      totalStudents,
      totalTeachers
    ] = await Promise.all([
      Venue.countDocuments(),
      Venue.countDocuments({ isAvailable: true }),
      VenueBooking.countDocuments(),
      VenueBooking.distinct('venue', { bookingDate: { $gte: today }, status: 'Approved' }).then(arr => arr.length),
      Event.countDocuments({ status: 'Completed' }),
      Event.countDocuments({ eventDate: { $gte: today }, status: { $in: ['Published', 'Registration Open', 'Registration Closed'] } }),
      Event.countDocuments({ status: { $ne: 'Draft' } }),
      Student.countDocuments(),
      Teacher.countDocuments()
    ]);

    // Chart 1: Monthly Events Conducted
    const allEvents = await Event.find({ status: { $ne: 'Draft' } });
    const monthlyEventsMap = {};
    allEvents.forEach(ev => {
      const month = ev.eventDate ? ev.eventDate.substring(0, 7) : 'Unknown';
      monthlyEventsMap[month] = (monthlyEventsMap[month] || 0) + 1;
    });

    // Chart 2: Venue Booking Status Breakdown
    const bookingStats = await VenueBooking.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);

    // Chart 3: Event Registrations by Event
    const regStats = await Registration.aggregate([
      { $group: { _id: '$event', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 6 },
      { $lookup: { from: 'events', localField: '_id', foreignField: '_id', as: 'eventInfo' } },
      { $unwind: '$eventInfo' },
      { $project: { title: '$eventInfo.title', count: 1 } }
    ]);

    // Chart 4: Most Frequently Used Venues
    const topVenues = await VenueBooking.aggregate([
      { $match: { status: 'Approved' } },
      { $group: { _id: '$venue', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 5 },
      { $lookup: { from: 'venues', localField: '_id', foreignField: '_id', as: 'venueInfo' } },
      { $unwind: '$venueInfo' },
      { $project: { name: '$venueInfo.name', count: 1 } }
    ]);

    res.json({
      success: true,
      cards: {
        totalVenues,
        totalBookings,
        currentlyBookedVenues,
        availableVenues,
        totalEventsCompleted,
        upcomingEvents,
        scheduledEvents,
        totalStudents,
        totalTeachers
      },
      charts: {
        monthlyEvents: monthlyEventsMap,
        bookingStats,
        regStats,
        topVenues
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ================= TEACHER MANAGEMENT =================
router.get('/teachers', async (req, res) => {
  const teachers = await Teacher.find().select('-password').sort({ createdAt: -1 });
  res.json({ success: true, teachers });
});

router.post('/teachers', async (req, res) => {
  try {
    const { name, email, department, designation, phone, teacherId, password } = req.body;
    const generatedId = teacherId || `TCH-${Math.floor(1000 + Math.random() * 9000)}`;
    const generatedPass = password || `Pass@${crypto.randomBytes(3).toString('hex')}`;

    const exists = await Teacher.findOne({ $or: [{ email: email.toLowerCase() }, { teacherId: generatedId.toUpperCase() }] });
    if (exists) {
      return res.status(400).json({ success: false, message: 'Teacher with this email or ID already exists' });
    }

    const teacher = await Teacher.create({
      teacherId: generatedId.toUpperCase(),
      name,
      email: email.toLowerCase(),
      password: generatedPass,
      department,
      designation: designation || 'Faculty',
      phone
    });

    await sendEmail({
      to: teacher.email,
      subject: 'Your Faculty Account Credentials - College Event Portal',
      html: `<h3>Welcome to the College Venue & Event Management System</h3>
             <p>Dear <b>${teacher.name}</b>,</p>
             <p>Your faculty account has been created by the Administrator. Use the credentials below to log in:</p>
             <ul>
               <li><b>Teacher ID:</b> ${teacher.teacherId}</li>
               <li><b>Login Email:</b> ${teacher.email}</li>
               <li><b>Temporary Password:</b> ${generatedPass}</li>
             </ul>
             <p>Please log in at <a href="${process.env.CLIENT_URL || 'http://localhost:5000'}">${process.env.CLIENT_URL || 'http://localhost:5000'}</a></p>`
    });

    const tObj = teacher.toObject();
    delete tObj.password;
    res.status(201).json({ success: true, teacher: tObj, generatedPassword: generatedPass });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/teachers/:id', async (req, res) => {
  try {
    const { name, email, department, designation, phone, isActive } = req.body;
    const teacher = await Teacher.findByIdAndUpdate(
      req.params.id,
      { name, email, department, designation, phone, isActive },
      { new: true }
    ).select('-password');
    res.json({ success: true, teacher });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ================= VENUE MANAGEMENT =================
router.get('/venues', async (req, res) => {
  const venues = await Venue.find().sort({ name: 1 });
  res.json({ success: true, venues });
});

router.post('/venues', async (req, res) => {
  try {
    const { name, code, location, capacity, facilities, description, isAvailable, requiresApproval } = req.body;
    const facilitiesArr = Array.isArray(facilities)
      ? facilities
      : String(facilities || '').split(',').map(f => f.trim()).filter(Boolean);

    const venue = await Venue.create({
      name,
      code: code.toUpperCase(),
      location,
      capacity: Number(capacity),
      facilities: facilitiesArr,
      description,
      isAvailable: isAvailable !== undefined ? isAvailable : true,
      requiresApproval: Boolean(requiresApproval)
    });
    res.status(201).json({ success: true, venue });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/venues/:id', async (req, res) => {
  try {
    const { name, code, location, capacity, facilities, description, isAvailable, requiresApproval } = req.body;
    const facilitiesArr = Array.isArray(facilities)
      ? facilities
      : String(facilities || '').split(',').map(f => f.trim()).filter(Boolean);

    const venue = await Venue.findByIdAndUpdate(
      req.params.id,
      { name, code, location, capacity: Number(capacity), facilities: facilitiesArr, description, isAvailable, requiresApproval },
      { new: true }
    );
    res.json({ success: true, venue });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/venues/:id', async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const activeBookings = await VenueBooking.countDocuments({
      venue: req.params.id,
      bookingDate: { $gte: today },
      status: { $in: ['Pending', 'Approved'] }
    });

    if (activeBookings > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete venue: ${activeBookings} active/upcoming booking(s) exist.`
      });
    }

    await Venue.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Venue deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ================= VENUE BOOKING MANAGEMENT =================
router.get('/bookings', async (req, res) => {
  const bookings = await VenueBooking.find()
    .populate('venue', 'name code location capacity')
    .populate('teacher', 'name teacherId department email')
    .populate('event', 'title status')
    .sort({ bookingDate: -1, startTime: 1 });
  res.json({ success: true, bookings });
});

router.put('/bookings/:id/status', async (req, res) => {
  try {
    const { status, adminRemarks } = req.body;
    const booking = await VenueBooking.findByIdAndUpdate(
      req.params.id,
      { status, adminRemarks: adminRemarks || '' },
      { new: true }
    ).populate('venue').populate('teacher');

    if (booking && booking.teacher) {
      await createNotification({
        recipientId: booking.teacher._id,
        recipientRole: 'teacher',
        title: `Venue Booking ${status}`,
        message: `Your booking for ${booking.venue.name} on ${booking.bookingDate} (${booking.startTime}-${booking.endTime}) is now ${status}.`,
        type: status === 'Approved' ? 'success' : 'warning'
      });
    }

    res.json({ success: true, booking });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ================= EVENT MONITORING =================
router.get('/events', async (req, res) => {
  try {
    const events = await Event.find()
      .populate('venue', 'name location')
      .populate('createdBy', 'name department email')
      .sort({ eventDate: -1 });

    const enriched = await Promise.all(events.map(async (ev) => {
      const [regCount, shortlistedCount, presentCount, feedbackCount] = await Promise.all([
        Registration.countDocuments({ event: ev._id }),
        Registration.countDocuments({ event: ev._id, status: { $in: ['Shortlisted', 'Accepted'] } }),
        Attendance.countDocuments({ event: ev._id, status: 'Present' }),
        Feedback.countDocuments({ event: ev._id })
      ]);
      return { ...ev.toObject(), stats: { regCount, shortlistedCount, presentCount, feedbackCount } };
    }));

    res.json({ success: true, events: enriched });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ================= STUDENT MANAGEMENT =================
router.get('/students', async (req, res) => {
  const students = await Student.find().select('-password').sort({ createdAt: -1 });
  res.json({ success: true, students });
});

router.put('/students/:id/toggle-status', async (req, res) => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    student.isActive = !student.isActive;
    await student.save();
    res.json({ success: true, isActive: student.isActive });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Admin: manually verify student email (useful on localhost)
router.put('/students/:id/verify-email', async (req, res) => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    student.isVerified = true;
    student.verificationToken = undefined;
    await student.save();
    res.json({ success: true, message: `${student.fullName} (${student.usn}) email verified.` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ================= ISSUE MANAGEMENT =================
router.get('/issues', async (req, res) => {
  const issues = await Issue.find().sort({ createdAt: -1 });
  res.json({ success: true, issues });
});

router.put('/issues/:id', async (req, res) => {
  try {
    const { status, category, adminResponse } = req.body;
    const update = { status, category, adminResponse };
    if (status === 'Resolved') update.resolvedAt = new Date();

    const issue = await Issue.findByIdAndUpdate(req.params.id, update, { new: true });

    if (issue) {
      await createNotification({
        recipientId: issue.submittedBy,
        recipientRole: issue.submitterRole,
        title: `Issue Update: ${issue.subject}`,
        message: `Status changed to ${status}. Admin Response: ${adminResponse || 'Reviewed'}`,
        type: status === 'Resolved' ? 'success' : 'info'
      });

      if (status === 'Resolved') {
        await sendEmail({
          to: issue.submitterEmail,
          subject: `Issue Resolved: ${issue.subject}`,
          html: `<p>Dear ${issue.submitterName},</p>
                 <p>Your reported issue (<b>${issue.subject}</b>) has been marked as <b>Resolved</b>.</p>
                 <p><b>Administrator Response:</b> ${adminResponse}</p>`
        });
      }
    }

    res.json({ success: true, issue });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
