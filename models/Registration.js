
const mongoose = require('mongoose');

const teamMemberSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student',
    default: null
  },
  name: { type: String, trim: true },
  usn: { type: String, uppercase: true, trim: true },
  email: { type: String, lowercase: true, trim: true },

  invitationStatus: {
    type: String,
    enum: ['Pending', 'Accepted', 'Declined'],
    default: 'Pending'
  },

  respondedAt: {
    type: Date,
    default: null
  }
});

const registrationSchema = new mongoose.Schema({
  event: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event',
    required: true
  },

  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student',
    required: true
  },

  status: {
    type: String,
    enum: ['Pending', 'Shortlisted', 'Accepted', 'Rejected'],
    default: 'Pending'
  },

  remarks: { type: String, default: '' },

  // Team registration
  isTeamRegistration: { type: Boolean, default: false },
  teamName: { type: String, default: '' },
  teamMembers: [teamMemberSchema],

  // Team confirmation workflow
  teamStatus: {
    type: String,
    enum: [
      'InvitationsPending',
      'AwaitingLeaderConfirmation',
      'NeedsReplacement',
      'Confirmed'
    ],
    default: 'InvitationsPending'
  },

  leaderDecision: {
    type: String,
    enum: ['Pending', 'Continue', 'Replace'],
    default: 'Pending'
  },

  // Dynamic form responses
  formResponses: {
    type: Map,
    of: mongoose.Schema.Types.Mixed,
    default: {}
  },

  membersFormData: {
    type: Array,
    default: []
  }

}, { timestamps: true });

registrationSchema.index(
  { event: 1, student: 1 },
  { unique: true }
);

module.exports = mongoose.model('Registration', registrationSchema);
