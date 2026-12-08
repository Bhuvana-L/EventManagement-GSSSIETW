const mongoose = require('mongoose');

const teamMemberSchema = new mongoose.Schema({
  name:  { type: String, trim: true },
  usn:   { type: String, uppercase: true, trim: true },
  email: { type: String, lowercase: true, trim: true }
}, { _id: false });

const registrationSchema = new mongoose.Schema({
  event:   { type: mongoose.Schema.Types.ObjectId, ref: 'Event',   required: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  status: {
    type: String,
    enum: ['Pending','Shortlisted','Accepted','Rejected'],
    default: 'Pending'
  },
  remarks: { type: String, default: '' },
  // Team registration
  isTeamRegistration: { type: Boolean, default: false },
  teamName:           { type: String, default: '' },
  teamMembers:        [teamMemberSchema],
  // Dynamic form responses: { fieldLabel: answer } for team leader
  formResponses:      { type: Map, of: mongoose.Schema.Types.Mixed, default: {} },
  // All members' form data array
  membersFormData:    { type: Array, default: [] }
}, { timestamps: true });

registrationSchema.index({ event: 1, student: 1 }, { unique: true });
module.exports = mongoose.model('Registration', registrationSchema);
