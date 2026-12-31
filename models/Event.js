const mongoose = require('mongoose');

const formFieldSchema = new mongoose.Schema({
  id:       { type: String, required: true },       // unique field id
  type:     { type: String, required: true,          // question type
    enum: ['short','paragraph','multiple_choice','checkbox','dropdown','date','time','number','email','file']
  },
  label:    { type: String, required: true },        // question text
  required: { type: Boolean, default: false },
  options:  [{ type: String }],                      // for mc/checkbox/dropdown
  order:    { type: Number, default: 0 }
}, { _id: false });

const coordinatorSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true }
}, { _id: false });

const eventSchema = new mongoose.Schema({
  title:               { type: String, required: true, trim: true },
  description:         { type: String, required: true, maxlength: 160 },
    category: {
    type: String,
    enum: ['Technical', 'Cultural', 'Workshop', 'Seminar', 'Sports', 'Hackathon', 'Guest Lecture', 'Bootcamp', 'Other'],
    default: 'Technical'
  },

  requiresShortlisting: {
    type: Boolean,
    default: function () {
      return !['Guest Lecture', 'Bootcamp', 'Workshop', 'Seminar'].includes(this.category);
    }
  },
  shortlistingFinalized: {
    type: Boolean,
    default: false
  },
  subtitle: { type: String, trim: true, default: '' },
  posterHighlight: { type: String, trim: true, default: '' },
  department:          { type: String, default: 'All Departments' },
  eventDate:           { type: String, required: true },
  startTime:           { type: String, required: true },
  endTime:             { type: String, required: true },
  venue:               { type: mongoose.Schema.Types.ObjectId, ref: 'Venue', required: true },
  venueBooking:        { type: mongoose.Schema.Types.ObjectId, ref: 'VenueBooking' },
  createdBy:           { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', required: true },
  organizerName:       { type: String, required: true },
  facultyCoordinator:  { type: String, required: true },
  coordinatorName:     { type: String, default: '' },
  coordinatorPhone:    { type: String, default: '' },
  facultyCoordinators: [coordinatorSchema],
  studentCoordinators: [coordinatorSchema],
  registrationStartDate: { type: String, required: true },
  registrationDeadline:  { type: String, required: true },
  maxParticipants: {
  type: Number,
  required: function () {
return !['Guest Lecture', 'Bootcamp', 'Workshop', 'Seminar'].includes(this.category);  },
  min: 1
},
minParticipants: {
  type: Number,
  default: 1,
  min: 1
},
  teamEvent:           { type: Boolean, default: false },
  teamMinSize:         { type: Number, default: 1, min: 1 },
  teamMaxSize:         { type: Number, default: 1, min: 1 },
  eligibilityCriteria: { type: String, default: 'Open to all registered students' },
  rules:               { type: String, required: true },
  reportingTime:       { type: String, default: '15 minutes before start time' },
  codeOfConduct:       { type: String, default: 'Maintain discipline, carry valid college ID card.' },
  contactInfo:         { type: String, required: true },
  whatsappLink:        { type: String, default: '' },   // optional WhatsApp group link
  bannerUrl:           { type: String, default: '' },
  posterUrl:           { type: String, default: '' },   // auto-generated poster PNG
  status: {
    type: String,
    enum: ['Draft','Published','Registration Open','Registration Closed','Ongoing','Completed','Cancelled'],
    default: 'Draft'
  },
  // Dynamic registration form fields (Google Forms style)
  registrationFormFields: [formFieldSchema],
  // Dynamic feedback form fields
  feedbackFormFields: [formFieldSchema],
  qrToken:          { type: String, unique: true, sparse: true },
  qrCodeDataUrl:    { type: String, default: '' },
  attendanceActive: { type: Boolean, default: true },
  feedbackEnabled:  { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model('Event', eventSchema);
