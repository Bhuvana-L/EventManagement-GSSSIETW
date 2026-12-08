const mongoose = require('mongoose');

const venueBookingSchema = new mongoose.Schema({
  venue: { type: mongoose.Schema.Types.ObjectId, ref: 'Venue', required: true },
  teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', required: true },
  event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', default: null },
  bookingDate: { type: String, required: true }, // YYYY-MM-DD
  startTime: { type: String, required: true },   // HH:MM (24-hr)
  endTime: { type: String, required: true },     // HH:MM (24-hr)
  purpose: { type: String, required: true, trim: true },
  status: {
    type: String,
    enum: ['Pending', 'Approved', 'Rejected', 'Cancelled'],
    default: 'Approved'
  },
  adminRemarks: { type: String, default: '' }
}, { timestamps: true });

venueBookingSchema.index({ venue: 1, bookingDate: 1, status: 1 });

module.exports = mongoose.model('VenueBooking', venueBookingSchema);
