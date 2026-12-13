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
  const venues = await Venue.find().sort({ block: 1, floor: 1, code: 1 });
  res.json({ success: true, venues });
});

router.post('/venues', async (req, res) => {
  try {
    const { name, code, block, floor, location, capacity, facilities, description, isAvailable, requiresApproval } = req.body;
    const facilitiesArr = Array.isArray(facilities)
      ? facilities
      : String(facilities || '').split(',').map(f => f.trim()).filter(Boolean);

    const venue = await Venue.create({
      name,
      code: code.toUpperCase(),
      block: block || '',
      floor: floor || '',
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

// Delete old venues (not in Block A, B, or D)
router.delete('/venues/delete-old', async (req, res) => {
  try {
    const result = await Venue.deleteMany({ block: { $nin: ['A','B','D'] } });
    res.json({ success: true, message: `${result.deletedCount} old venue(s) removed.` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ===== SEED ALL GSSSIETW ROOMS =====
router.post('/venues/seed', async (req, res) => {
  try {
    const rooms = [
      // ---- BLOCK A ----
      { code:'A-003',  name:'A-003',                                      block:'A', floor:'Ground Floor', location:'Block A, Ground Floor', capacity:40 },
      { code:'A-004',  name:'A-004 – Lab',                                block:'A', floor:'Ground Floor', location:'Block A, Ground Floor', capacity:30, facilities:['Lab'] },
      { code:'A-006',  name:'A-006 – ECE Class Room',                     block:'A', floor:'Ground Floor', location:'Block A, Ground Floor', capacity:60, facilities:['Classroom'] },
      { code:'A-007',  name:'A-007 – ECE Class Room',                     block:'A', floor:'Ground Floor', location:'Block A, Ground Floor', capacity:60, facilities:['Classroom'] },
      { code:'A-013',  name:'A-013 – M. Anandarao Memorial Library',      block:'A', floor:'Ground Floor', location:'Block A, Ground Floor', capacity:100, facilities:['Library'] },
      { code:'A-014',  name:'A-014 – EEE Lab',                            block:'A', floor:'Ground Floor', location:'Block A, Ground Floor', capacity:30, facilities:['Lab'] },
      { code:'A-013A', name:'A-013A – Computer Centre',                   block:'A', floor:'Ground Floor', location:'Block A, Ground Floor', capacity:50, facilities:['Computers','Lab'] },
      { code:'A-114',  name:'A-114 – EEE Lab',                            block:'A', floor:'1st Floor',    location:'Block A, 1st Floor',    capacity:30, facilities:['Lab'] },
      { code:'A-AUD',  name:'Auditorium',                                  block:'A', floor:'1st Floor',    location:'Block A, 1st Floor',    capacity:500, facilities:['Projector','Sound System','AC','Stage'] },
      { code:'A-112',  name:'A-112 – Physics Lab',                        block:'A', floor:'1st Floor',    location:'Block A, 1st Floor',    capacity:30, facilities:['Lab'] },
      { code:'A-108',  name:'A-108 – CAD Lab',                            block:'A', floor:'1st Floor',    location:'Block A, 1st Floor',    capacity:40, facilities:['Computers','Lab'] },
      { code:'A-107',  name:'A-107 – ECE Class Room',                     block:'A', floor:'1st Floor',    location:'Block A, 1st Floor',    capacity:60, facilities:['Classroom'] },
      { code:'A-106',  name:'A-106 – ECE Class Room',                     block:'A', floor:'1st Floor',    location:'Block A, 1st Floor',    capacity:60, facilities:['Classroom'] },
      { code:'A-104',  name:'A-104 – ECE Lab',                            block:'A', floor:'1st Floor',    location:'Block A, 1st Floor',    capacity:30, facilities:['Lab'] },
      { code:'A-103',  name:'A-103',                                       block:'A', floor:'1st Floor',    location:'Block A, 1st Floor',    capacity:40 },
      { code:'A-102',  name:'A-102',                                       block:'A', floor:'1st Floor',    location:'Block A, 1st Floor',    capacity:40 },
      { code:'A-101',  name:'A-101',                                       block:'A', floor:'1st Floor',    location:'Block A, 1st Floor',    capacity:40 },
      { code:'A-122',  name:'A-122 – CSE Lab',                            block:'A', floor:'1st Floor',    location:'Block A, 1st Floor',    capacity:40, facilities:['Computers','Lab'] },
      { code:'A-118',  name:'A-118',                                       block:'A', floor:'1st Floor',    location:'Block A, 1st Floor',    capacity:40 },
      { code:'A-117',  name:'A-117 – Lab',                                 block:'A', floor:'1st Floor',    location:'Block A, 1st Floor',    capacity:30, facilities:['Lab'] },
      { code:'A-218',  name:'A-218 – ISE Lab',                            block:'A', floor:'2nd Floor',    location:'Block A, 2nd Floor',    capacity:40, facilities:['Lab'] },
      { code:'A-2SEM', name:'A-2nd Floor Seminar Hall',                   block:'A', floor:'2nd Floor',    location:'Block A, 2nd Floor',    capacity:100, facilities:['Projector','AC'] },
      { code:'A-201',  name:'A-201 – CSE Class Room',                     block:'A', floor:'2nd Floor',    location:'Block A, 2nd Floor',    capacity:60, facilities:['Classroom'] },
      { code:'A-202',  name:'A-202 – CSE Class Room',                     block:'A', floor:'2nd Floor',    location:'Block A, 2nd Floor',    capacity:60, facilities:['Classroom'] },
      { code:'A-203',  name:'A-203 – CSE Class Room',                     block:'A', floor:'2nd Floor',    location:'Block A, 2nd Floor',    capacity:60, facilities:['Classroom'] },
      { code:'A-204',  name:'A-204 – ECE Lab',                            block:'A', floor:'2nd Floor',    location:'Block A, 2nd Floor',    capacity:30, facilities:['Lab'] },
      { code:'A-206',  name:'A-206 – ECE Class Room',                     block:'A', floor:'2nd Floor',    location:'Block A, 2nd Floor',    capacity:60, facilities:['Classroom'] },
      { code:'A-207',  name:'A-207 – ECE Class Room',                     block:'A', floor:'2nd Floor',    location:'Block A, 2nd Floor',    capacity:60, facilities:['Classroom'] },
      { code:'A-212',  name:'A-212 – Digital Communication and Networking Lab', block:'A', floor:'2nd Floor', location:'Block A, 2nd Floor', capacity:40, facilities:['Lab','Computers'] },
      { code:'A-216',  name:'A-216',                                       block:'A', floor:'2nd Floor',    location:'Block A, 2nd Floor',    capacity:40 },
      { code:'A-215',  name:'A-215',                                       block:'A', floor:'2nd Floor',    location:'Block A, 2nd Floor',    capacity:40 },
      { code:'A-213',  name:'A-213 – EEE Lab',                            block:'A', floor:'2nd Floor',    location:'Block A, 2nd Floor',    capacity:30, facilities:['Lab'] },
      { code:'A-313',  name:'A-313 – EEE Skill Lab',                      block:'A', floor:'3rd Floor',    location:'Block A, 3rd Floor',    capacity:30, facilities:['Lab'] },
      { code:'A-312',  name:'A-312 – ECE Skill Lab',                      block:'A', floor:'3rd Floor',    location:'Block A, 3rd Floor',    capacity:30, facilities:['Lab'] },
      { code:'A-316',  name:'A-316 – Lab',                                 block:'A', floor:'3rd Floor',    location:'Block A, 3rd Floor',    capacity:30, facilities:['Lab'] },
      { code:'A-318',  name:'A-318 – Lab',                                 block:'A', floor:'3rd Floor',    location:'Block A, 3rd Floor',    capacity:30, facilities:['Lab'] },
      { code:'A-317',  name:'A-317 – Meditation Hall',                    block:'A', floor:'3rd Floor',    location:'Block A, 3rd Floor',    capacity:50 },
      { code:'A-301',  name:'A-301 – ISE Class Room',                     block:'A', floor:'3rd Floor',    location:'Block A, 3rd Floor',    capacity:60, facilities:['Classroom'] },
      { code:'A-302',  name:'A-302 – ISE Class Room',                     block:'A', floor:'3rd Floor',    location:'Block A, 3rd Floor',    capacity:60, facilities:['Classroom'] },
      { code:'A-303',  name:'A-303 – ISE Class Room',                     block:'A', floor:'3rd Floor',    location:'Block A, 3rd Floor',    capacity:60, facilities:['Classroom'] },
      { code:'A-304',  name:'A-304 – ECE Lab',                            block:'A', floor:'3rd Floor',    location:'Block A, 3rd Floor',    capacity:30, facilities:['Lab'] },
      { code:'A-306',  name:'A-306 – ECE Class Room',                     block:'A', floor:'3rd Floor',    location:'Block A, 3rd Floor',    capacity:60, facilities:['Classroom'] },
      { code:'A-307',  name:'A-307 – ECE Class Room',                     block:'A', floor:'3rd Floor',    location:'Block A, 3rd Floor',    capacity:60, facilities:['Classroom'] },
      // ---- BLOCK B ----
      { code:'B-001',  name:'B-001 – I Year ECE A Section Classroom',     block:'B', floor:'Ground Floor', location:'Block B, Ground Floor', capacity:60, facilities:['Classroom'] },
      { code:'B-002',  name:'B-002 – I Year ECE B Section Classroom',     block:'B', floor:'Ground Floor', location:'Block B, Ground Floor', capacity:60, facilities:['Classroom'] },
      { code:'B-004',  name:'B-004 – I Year ECE C Section Classroom',     block:'B', floor:'Ground Floor', location:'Block B, Ground Floor', capacity:60, facilities:['Classroom'] },
      { code:'B-005',  name:'B-005 – Main Electrical Room & DG Room',     block:'B', floor:'Ground Floor', location:'Block B, Ground Floor', capacity:5 },
      { code:'B-101',  name:'B-101 – I Year CSE D Section Classroom',     block:'B', floor:'1st Floor',    location:'Block B, 1st Floor',    capacity:60, facilities:['Classroom'] },
      { code:'B-102',  name:'B-102 – I Year CSE E Section Classroom',     block:'B', floor:'1st Floor',    location:'Block B, 1st Floor',    capacity:60, facilities:['Classroom'] },
      { code:'B-103',  name:'B-103 – I Year ISE F Section Classroom',     block:'B', floor:'1st Floor',    location:'Block B, 1st Floor',    capacity:60, facilities:['Classroom'] },
      { code:'B-104',  name:'B-104 – I Year EEE G Section Classroom',     block:'B', floor:'1st Floor',    location:'Block B, 1st Floor',    capacity:60, facilities:['Classroom'] },
      { code:'B-105',  name:'B-105 – I Year AI&ML H Section Classroom',   block:'B', floor:'1st Floor',    location:'Block B, 1st Floor',    capacity:60, facilities:['Classroom'] },
      // ---- BLOCK D ----
      { code:'D-001',  name:'D-001 – CSE Research Centre & Smart Systems and IoT Laboratory', block:'D', floor:'Ground Floor', location:'Block D, Ground Floor', capacity:40, facilities:['Lab','Computers'] },
      { code:'D-002',  name:'D-002 – MBA Classroom 1',                    block:'D', floor:'Ground Floor', location:'Block D, Ground Floor', capacity:60, facilities:['Classroom'] },
      { code:'D-003',  name:'D-003 – MBA Classroom 2',                    block:'D', floor:'Ground Floor', location:'Block D, Ground Floor', capacity:60, facilities:['Classroom'] },
      { code:'D-008',  name:'D-008 – Seminar Hall AI&DS',                 block:'D', floor:'Ground Floor', location:'Block D, Ground Floor', capacity:100, facilities:['Projector','AC'] },
      { code:'D-012',  name:'D-012 – CSE (AI&ML) Skill Lab',              block:'D', floor:'Ground Floor', location:'Block D, Ground Floor', capacity:40, facilities:['Lab','Computers'] },
      { code:'D-013',  name:'D-013 – EMS/QPDS Section',                   block:'D', floor:'Ground Floor', location:'Block D, Ground Floor', capacity:20 },
      { code:'D-015',  name:'D-015 – MBA Seminar Hall 1',                 block:'D', floor:'Ground Floor', location:'Block D, Ground Floor', capacity:80, facilities:['Projector','AC'] },
      { code:'D-101',  name:'D-101 – MBA Placement Office',               block:'D', floor:'1st Floor',    location:'Block D, 1st Floor – MBA Dept', capacity:20 },
      { code:'D-102',  name:'D-102 – Computer Lab 1',                     block:'D', floor:'1st Floor',    location:'Block D, 1st Floor – MBA Dept', capacity:40, facilities:['Computers','Lab'] },
      { code:'D-103',  name:'D-103 – MBA Classroom 3',                    block:'D', floor:'1st Floor',    location:'Block D, 1st Floor – MBA Dept', capacity:60, facilities:['Classroom'] },
      { code:'D-104',  name:'D-104 – MBA Classroom 4',                    block:'D', floor:'1st Floor',    location:'Block D, 1st Floor – MBA Dept', capacity:60, facilities:['Classroom'] },
      { code:'D-109',  name:'D-109 – MBA Seminar Hall 2',                 block:'D', floor:'1st Floor',    location:'Block D, 1st Floor – MBA Dept', capacity:80, facilities:['Projector','AC'] },
      { code:'D-113',  name:'D-113 – MBA Research Centre',                block:'D', floor:'1st Floor',    location:'Block D, 1st Floor – MBA Dept', capacity:30 },
      { code:'D-114',  name:'D-114 – MBA Department Board Room',          block:'D', floor:'1st Floor',    location:'Block D, 1st Floor – MBA Dept', capacity:20 },
      { code:'D-116',  name:'D-116 – MBA Seminar Hall 3',                 block:'D', floor:'1st Floor',    location:'Block D, 1st Floor – MBA Dept', capacity:80, facilities:['Projector','AC'] },
      { code:'D-202',  name:'D-202 – CSE (AI&ML) Lab 1',                 block:'D', floor:'2nd Floor',    location:'Block D, 2nd Floor – CSE (AI&ML) Dept', capacity:40, facilities:['Computers','Lab'] },
      { code:'D-203',  name:'D-203 – CSE (AI&ML) Lab 2',                 block:'D', floor:'2nd Floor',    location:'Block D, 2nd Floor – CSE (AI&ML) Dept', capacity:40, facilities:['Computers','Lab'] },
      { code:'D-204',  name:'D-204 – CSE (AI&ML) Lab 3',                 block:'D', floor:'2nd Floor',    location:'Block D, 2nd Floor – CSE (AI&ML) Dept', capacity:40, facilities:['Computers','Lab'] },
      { code:'D-206',  name:'D-206 – Samsung Innovation Campus Lab',      block:'D', floor:'2nd Floor',    location:'Block D, 2nd Floor – CSE (AI&ML) Dept', capacity:40, facilities:['Computers','Lab'] },
      { code:'D-209',  name:'D-209 – Classroom 1',                        block:'D', floor:'2nd Floor',    location:'Block D, 2nd Floor – CSE (AI&ML) Dept', capacity:60, facilities:['Classroom'] },
      { code:'D-210',  name:'D-210 – Classroom 2',                        block:'D', floor:'2nd Floor',    location:'Block D, 2nd Floor – CSE (AI&ML) Dept', capacity:60, facilities:['Classroom'] },
      { code:'D-213',  name:'D-213 – Classroom 3',                        block:'D', floor:'2nd Floor',    location:'Block D, 2nd Floor – CSE (AI&ML) Dept', capacity:60, facilities:['Classroom'] },
      { code:'D-216',  name:'D-216 – Seminar Hall',                       block:'D', floor:'2nd Floor',    location:'Block D, 2nd Floor – CSE (AI&ML) Dept', capacity:100, facilities:['Projector','AC'] },
      { code:'D-302',  name:'D-302 – Classroom 1',                        block:'D', floor:'3rd Floor',    location:'Block D, 3rd Floor – AI&DS Dept', capacity:60, facilities:['Classroom'] },
      { code:'D-303',  name:'D-303 – Classroom 2',                        block:'D', floor:'3rd Floor',    location:'Block D, 3rd Floor – AI&DS Dept', capacity:60, facilities:['Classroom'] },
      { code:'D-304',  name:'D-304 – Classroom 3',                        block:'D', floor:'3rd Floor',    location:'Block D, 3rd Floor – AI&DS Dept', capacity:60, facilities:['Classroom'] },
      { code:'D-306',  name:'D-306 – Seminar Hall',                       block:'D', floor:'3rd Floor',    location:'Block D, 3rd Floor – AI&DS Dept', capacity:100, facilities:['Projector','AC'] },
      { code:'D-309',  name:'D-309 – Tutorial Room',                      block:'D', floor:'3rd Floor',    location:'Block D, 3rd Floor – AI&DS Dept', capacity:30 },
      { code:'D-315',  name:'D-315 – AI&DS Lab 1',                        block:'D', floor:'3rd Floor',    location:'Block D, 3rd Floor – AI&DS Dept', capacity:40, facilities:['Computers','Lab'] },
      { code:'D-317',  name:'D-317 – AI&DS Lab 2',                        block:'D', floor:'3rd Floor',    location:'Block D, 3rd Floor – AI&DS Dept', capacity:40, facilities:['Computers','Lab'] },
      { code:'D-318',  name:'D-318 – AI&DS Lab 3',                        block:'D', floor:'3rd Floor',    location:'Block D, 3rd Floor – AI&DS Dept', capacity:40, facilities:['Computers','Lab'] },
      { code:'D-320',  name:'D-320 – AI&DS Lab 4',                        block:'D', floor:'3rd Floor',    location:'Block D, 3rd Floor – AI&DS Dept', capacity:40, facilities:['Computers','Lab'] },
    ];

    let inserted = 0, skipped = 0;
    for (const r of rooms) {
      const exists = await Venue.findOne({ code: r.code.toUpperCase() });
      if (exists) { skipped++; continue; }
      await Venue.create({
        name: r.name, code: r.code.toUpperCase(),
        block: r.block || '', floor: r.floor || '',
        location: r.location, capacity: r.capacity || 40,
        facilities: r.facilities || [], description: '',
        isAvailable: true, requiresApproval: false
      });
      inserted++;
    }
    res.json({ success: true, message: `${inserted} rooms added, ${skipped} already existed.` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
