const mongoose = require('mongoose');

const venueSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true, trim: true },
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  location: { type: String, required: true, trim: true },
  capacity: { type: Number, required: true, min: 1 },
  facilities: [{ type: String, trim: true }],
  description: { type: String, default: '' },
  isAvailable: { type: Boolean, default: true },
  requiresApproval: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model('Venue', venueSchema);
