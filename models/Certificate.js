const mongoose = require('mongoose');

const certificateSchema = new mongoose.Schema({
  certificateId: { type: String, required: true, unique: true },
  event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  studentName: { type: String, required: true },
  usn: { type: String, required: true },
  eventName: { type: String, required: true },
  eventDate: { type: String, required: true },
  coordinatorName: { type: String, required: true },
  issueDate: { type: Date, default: Date.now }
}, { timestamps: true });

certificateSchema.index({ event: 1, student: 1 }, { unique: true });

module.exports = mongoose.model('Certificate', certificateSchema);
