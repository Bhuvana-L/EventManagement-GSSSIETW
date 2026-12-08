const mongoose = require('mongoose');

const auditEntrySchema = new mongoose.Schema({
  previousStatus: String,
  newStatus: String,
  changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher' },
  reason: String,
  changedAt: { type: Date, default: Date.now }
}, { _id: false });

const attendanceSchema = new mongoose.Schema({
  event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  status: {
    type: String,
    enum: ['Present', 'Absent'],
    default: 'Present'
  },
  method: {
    type: String,
    enum: ['QR', 'Manual'],
    default: 'QR'
  },
  markedAt: { type: Date, default: Date.now },
  markedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', default: null },
  auditLog: [auditEntrySchema]
}, { timestamps: true });

attendanceSchema.index({ event: 1, student: 1 }, { unique: true });

module.exports = mongoose.model('Attendance', attendanceSchema);
