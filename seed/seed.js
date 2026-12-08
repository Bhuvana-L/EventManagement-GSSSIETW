require('dotenv').config();
const mongoose = require('mongoose');
const QRCode = require('qrcode');
const Admin = require('../models/Admin');
const Teacher = require('../models/Teacher');
const Student = require('../models/Student');
const Venue = require('../models/Venue');
const VenueBooking = require('../models/VenueBooking');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const Attendance = require('../models/Attendance');
const Issue = require('../models/Issue');

const seedData = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/gsssietw_event_db');
    console.log('Connected to MongoDB for seeding...');

    await Promise.all([
      Admin.deleteMany({}),
      Teacher.deleteMany({}),
      Student.deleteMany({}),
      Venue.deleteMany({}),
      VenueBooking.deleteMany({}),
      Event.deleteMany({}),
      Registration.deleteMany({}),
      Attendance.deleteMany({}),
      Issue.deleteMany({})
    ]);

    // ---- 1. Admin ----
    await Admin.create({
      name: 'GSSSIETW Administrator',
      email: 'admin@gsssietw.edu.in',
      password: 'Admin@123',
      phone: '9876543210'
    });
    console.log('✔  Admin created');

    // ---- 2. Teachers ----
    const teacher1 = await Teacher.create({
      teacherId: 'GSSST-1001',
      name: 'Dr. Vidya Shetty',
      email: 'vidya.shetty@gsssietw.edu.in',
      password: 'Teacher@123',
      department: 'Computer Science & Engineering',
      designation: 'Associate Professor',
      phone: '9876500001'
    });

    const teacher2 = await Teacher.create({
      teacherId: 'GSSST-1002',
      name: 'Prof. Kavitha Nagaraj',
      email: 'kavitha.nagaraj@gsssietw.edu.in',
      password: 'Teacher@123',
      department: 'Electronics & Communication Engineering',
      designation: 'Assistant Professor',
      phone: '9876500002'
    });

    const teacher3 = await Teacher.create({
      teacherId: 'GSSST-1003',
      name: 'Prof. Manjula Rao',
      email: 'manjula.rao@gsssietw.edu.in',
      password: 'Teacher@123',
      department: 'Information Science & Engineering',
      designation: 'Assistant Professor',
      phone: '9876500003'
    });

    console.log('✔  Teachers created');

    // ---- 3. Students ----
    const student1 = await Student.create({
      fullName: 'Bhavana K S',
      usn: '1GS22CS001',
      email: 'bhavana.1gs22cs001@gsssietw.edu.in',
      department: 'Computer Science & Engineering',
      semester: 6,
      phone: '9123456780',
      password: 'Student@123',
      isVerified: true
    });

    const student2 = await Student.create({
      fullName: 'Pooja Reddy',
      usn: '1GS22CS002',
      email: 'pooja.1gs22cs002@gsssietw.edu.in',
      department: 'Computer Science & Engineering',
      semester: 6,
      phone: '9123456781',
      password: 'Student@123',
      isVerified: true
    });

    const student3 = await Student.create({
      fullName: 'Deepika Nair',
      usn: '1GS22EC001',
      email: 'deepika.1gs22ec001@gsssietw.edu.in',
      department: 'Electronics & Communication Engineering',
      semester: 4,
      phone: '9123456782',
      password: 'Student@123',
      isVerified: true
    });

    console.log('✔  Students created');

    // ---- 4. Venues ----
    const v1 = await Venue.create({
      name: 'Main Auditorium',
      code: 'AUD-01',
      location: 'Ground Floor, Main Block',
      capacity: 500,
      facilities: ['Dolby Sound System', '4K Projector', 'Central AC', 'Green Room', 'Podium', 'Live Streaming'],
      description: 'The flagship auditorium of GSSSIETW — used for convocations, cultural fests, and major seminars.'
    });

    const v2 = await Venue.create({
      name: 'Seminar Hall – CSE Block',
      code: 'SEM-02',
      location: 'CSE Block, 2nd Floor',
      capacity: 150,
      facilities: ['Smart Interactive Board', 'Wi-Fi', 'AC', 'Wireless Mics', 'HD Projector'],
      description: 'Ideal for technical workshops, hackathons, and department seminars.'
    });

    const v3 = await Venue.create({
      name: 'Conference Hall – Admin Block',
      code: 'CONF-03',
      location: 'Admin Block, 1st Floor',
      capacity: 60,
      facilities: ['Video Conferencing', 'AC', 'Projector', 'Whiteboard'],
      description: 'Used for faculty meetings, committee reviews, and guest lectures.',
      requiresApproval: true
    });

    const v4 = await Venue.create({
      name: 'Innovation & Computing Lab',
      code: 'LAB-04',
      location: 'CSE Block, Ground Floor',
      capacity: 90,
      facilities: ['High-Speed LAN', 'Workstations (90)', 'Projector', 'UPS Backup'],
      description: 'Hands-on laboratory for coding competitions, hackathons, and technical trainings.'
    });

    console.log('✔  Venues created');

    // ---- 5. Events ----
    const futureDate  = new Date(Date.now() + 7  * 86400000).toISOString().split('T')[0];
    const future2Date = new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0];
    const pastDate    = new Date(Date.now() - 5  * 86400000).toISOString().split('T')[0];
    const regStart    = new Date(Date.now() - 10 * 86400000).toISOString().split('T')[0];

    // --- Upcoming Event 1: Hackathon ---
    const qr1 = await QRCode.toDataURL(JSON.stringify({ qrToken: 'GSSS-EVT-HACK2026', title: 'CodeHer National Hackathon 2026' }));
    const booking1 = await VenueBooking.create({
      venue: v1._id, teacher: teacher1._id,
      bookingDate: futureDate, startTime: '09:00', endTime: '17:00',
      purpose: 'CodeHer National Hackathon 2026', status: 'Approved'
    });
    const event1 = await Event.create({
      title: 'CodeHer National Hackathon 2026',
      description: 'An 8-hour intensive national-level hackathon exclusively for women engineers. Teams will prototype innovative solutions powered by AI, IoT, and cloud computing.',
      category: 'Hackathon',
      department: 'All Departments',
      eventDate: futureDate, startTime: '09:00', endTime: '17:00',
      venue: v1._id, venueBooking: booking1._id,
      createdBy: teacher1._id,
      organizerName: 'CSE Department & WIE Student Chapter',
      facultyCoordinator: 'Dr. Vidya Shetty',
      registrationStartDate: regStart, registrationDeadline: futureDate,
      maxParticipants: 300,
      eligibilityCriteria: 'Open to all B.E./B.Tech students of GSSSIETW. Teams of 2–4 members.',
      rules: '1. Each team must have 2–4 members.\n2. Bring your own laptops and chargers.\n3. All code must be written during the event window.\n4. Plagiarism leads to immediate disqualification.\n5. Decisions of the judging panel are final.',
      contactInfo: 'vidya.shetty@gsssietw.edu.in | +91-9876500001',
      status: 'Registration Open',
      qrToken: 'GSSS-EVT-HACK2026',
      qrCodeDataUrl: qr1
    });
    booking1.event = event1._id;
    await booking1.save();

    // --- Upcoming Event 2: Workshop ---
    const qr2 = await QRCode.toDataURL(JSON.stringify({ qrToken: 'GSSS-EVT-WEB2026', title: 'Full Stack Web Development Bootcamp' }));
    const booking2 = await VenueBooking.create({
      venue: v2._id, teacher: teacher2._id,
      bookingDate: future2Date, startTime: '10:00', endTime: '16:00',
      purpose: 'Full Stack Web Development Bootcamp', status: 'Approved'
    });
    const event2 = await Event.create({
      title: 'Full Stack Web Development Bootcamp',
      description: 'A hands-on 6-hour intensive bootcamp covering HTML5, CSS3, JavaScript, Node.js, Express.js, and MongoDB — the complete MERN-inspired stack.',
      category: 'Workshop',
      department: 'Computer Science & Engineering',
      eventDate: future2Date, startTime: '10:00', endTime: '16:00',
      venue: v2._id, venueBooking: booking2._id,
      createdBy: teacher2._id,
      organizerName: 'Web Dev Club – CSE Dept.',
      facultyCoordinator: 'Prof. Kavitha Nagaraj',
      registrationStartDate: regStart, registrationDeadline: future2Date,
      maxParticipants: 120,
      eligibilityCriteria: 'Open to all CSE, ISE, and ECE students (3rd semester onwards).',
      rules: '1. Participants must bring their own laptops.\n2. Prior knowledge of basic programming is recommended.\n3. 100% attendance required for participation certificate.',
      contactInfo: 'kavitha.nagaraj@gsssietw.edu.in',
      status: 'Published',
      qrToken: 'GSSS-EVT-WEB2026',
      qrCodeDataUrl: qr2
    });
    booking2.event = event2._id;
    await booking2.save();

    // --- Completed Event (for Feedback → Certificate unlock flow) ---
    const qr3 = await QRCode.toDataURL(JSON.stringify({ qrToken: 'GSSS-EVT-IOT2026', title: 'IoT & Smart Systems Seminar' }));
    const booking3 = await VenueBooking.create({
      venue: v2._id, teacher: teacher1._id,
      bookingDate: pastDate, startTime: '10:00', endTime: '14:00',
      purpose: 'IoT & Smart Systems Seminar', status: 'Approved'
    });
    const event3 = await Event.create({
      title: 'IoT & Smart Systems Seminar',
      description: 'An expert-led seminar on Internet of Things architecture, smart sensor systems, embedded programming with Arduino & Raspberry Pi, and industry use cases.',
      category: 'Seminar',
      department: 'Electronics & Communication Engineering',
      eventDate: pastDate, startTime: '10:00', endTime: '14:00',
      venue: v2._id, venueBooking: booking3._id,
      createdBy: teacher1._id,
      organizerName: 'ECE Department & IEEE Student Branch',
      facultyCoordinator: 'Dr. Vidya Shetty',
      registrationStartDate: regStart, registrationDeadline: pastDate,
      maxParticipants: 150,
      eligibilityCriteria: 'Open to all ECE, CSE, and ISE students',
      rules: '1. Register before the deadline.\n2. Carry your College ID card.\n3. Maintain discipline during the session.\n4. Submit post-event feedback to unlock certificate.',
      contactInfo: 'vidya.shetty@gsssietw.edu.in | +91-9876500001',
      status: 'Completed',
      feedbackEnabled: true,
      attendanceActive: false,
      qrToken: 'GSSS-EVT-IOT2026',
      qrCodeDataUrl: qr3
    });
    booking3.event = event3._id;
    await booking3.save();

    console.log('✔  Events created');

    // ---- 6. Registrations & Attendance (for completed event - seed the demo path) ----
    // Student1 registered & accepted for completed event3 (IoT Seminar) + marked Present
    await Registration.create({ event: event3._id, student: student1._id, status: 'Accepted' });
    await Attendance.create({ event: event3._id, student: student1._id, status: 'Present', method: 'QR' });

    // Student1 also shortlisted for upcoming hackathon
    await Registration.create({ event: event1._id, student: student1._id, status: 'Shortlisted' });

    // Student2 & student3 registered pending for hackathon
    await Registration.create({ event: event1._id, student: student2._id, status: 'Pending' });
    await Registration.create({ event: event1._id, student: student3._id, status: 'Pending' });

    console.log('✔  Registrations & Attendance seeded');

    // ---- 7. Sample Issue ----
    await Issue.create({
      submittedBy: student2._id,
      submitterRole: 'student',
      submitterName: student2.fullName,
      submitterEmail: student2.email,
      category: 'Event Registration',
      subject: 'Unable to register for CodeHer Hackathon 2026',
      description: 'I tried registering for the CodeHer Hackathon but I keep receiving an error message. Please check and confirm my registration.',
      status: 'Pending'
    });

    console.log('✔  Issue seeded');
    console.log('\n=============================================================');
    console.log('  GSSSIETW DATABASE SEED COMPLETED SUCCESSFULLY!');
    console.log('=============================================================');
    console.log('\n  LOGIN CREDENTIALS:');
    console.log('  Admin   : admin@gsssietw.edu.in         / Admin@123');
    console.log('  Teacher1: vidya.shetty@gsssietw.edu.in  / Teacher@123');
    console.log('  Teacher2: kavitha.nagaraj@gsssietw.edu.in / Teacher@123');
    console.log('  Student1: bhavana.1gs22cs001@gsssietw.edu.in / Student@123');
    console.log('            (Has completed event attendance — submit feedback to get certificate!)');
    console.log('  Student2: pooja.1gs22cs002@gsssietw.edu.in / Student@123');
    console.log('=============================================================\n');

    process.exit(0);
  } catch (err) {
    console.error('Seed Error:', err);
    process.exit(1);
  }
};

seedData();
