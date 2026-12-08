const mongoose = require('mongoose');

const issueSchema = new mongoose.Schema({
  submittedBy: { type: mongoose.Schema.Types.ObjectId, required: true },
  submitterRole: { type: String, enum: ['teacher', 'student'], required: true },
  submitterName: { type: String, required: true },
  submitterEmail: { type: String, required: true },
  category: {
    type: String,
    enum: ['Venue Issue', 'Event Registration', 'Certificate Issue', 'Technical Bug', 'Account Access', 'Other'],
    default: 'Other'
  },
  subject: { type: String, required: true, trim: true },
  description: { type: String, required: true },
  status: {
    type: String,
    enum: ['Pending', 'In Progress', 'Resolved'],
    default: 'Pending'
  },
  adminResponse: { type: String, default: '' },
  resolvedAt: { type: Date }
}, { timestamps: true });

module.exports = mongoose.model('Issue', issueSchema);
